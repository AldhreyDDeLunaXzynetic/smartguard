#include "SmartGuardSensors.h"
#include <math.h>

static const uint32_t SG_SENSOR_WARMUP_MS      = 120UL;   // Non-blocking power-on settle
static const uint32_t AC_CYCLE_DURATION_US     = 16667UL; // 1 exact 60Hz cycle per channel (~33.3 ms total)
static const uint32_t AC_SAMPLE_INTERVAL_MS    = 500UL;   // Recompute True RMS every 500 ms
static const uint32_t DS18B20_CONVERSION_MS    = 780UL;   // 12-bit conversion max 750 ms
static const uint32_t DS18B20_READ_INTERVAL_MS = 2000UL;  // Poll temperature every 2 s

SmartGuardSensors::SmartGuardSensors(
  uint8_t zmptPin,
  uint8_t acsPin,
  uint8_t ds18b20Pin,
  uint8_t pwrDsPin,
  uint8_t pwrZmptPin,
  uint8_t pwrAcsPin,
  bool    useSharedMosfet,
  bool    mosfetActiveLow
)
  : _zmptPin(zmptPin),
    _acsPin(acsPin),
    _ds18b20Pin(ds18b20Pin),
    _pwrDsPin(pwrDsPin),
    _pwrZmptPin(pwrZmptPin),
    _pwrAcsPin(pwrAcsPin),
    _useSharedMosfet(useSharedMosfet),
    _mosfetActiveLow(mosfetActiveLow),
    _oneWire(ds18b20Pin),
    _dallas(&_oneWire),
    _zmptScale(580.0f),
    _acsSensitivityMvA(100.0f),
    _vRef(5.0f),
    _powered(false),
    _powerOnMs(0),
    _acWindowActive(false),
    _acWindowStartUs(0),
    _acLastWindowMs(0),
    _acSampleCount(0),
    _zmptSum(0.0),
    _acsSum(0.0),
    _zmptSumSq(0.0),
    _acsSumSq(0.0),
    _dallasInitialized(false),
    _tempConversionPending(false),
    _tempRequestMs(0),
    _tempLastReadMs(0),
    _lastEnergyCalcMs(0)
{
  _readings.voltageV       = 0.0f;
  _readings.currentA       = 0.0f;
  _readings.powerW         = 0.0f;
  _readings.tempC          = 25.0f;
  _readings.energyWh       = 0.0f;
  _readings.sensorsPowered = false;
  _readings.validSample    = false;
  _readings.lastUpdateMs   = 0;
}

void SmartGuardSensors::begin(float zmptScale, float acsSensitivityMvA) {
  _zmptScale         = zmptScale;
  _acsSensitivityMvA = acsSensitivityMvA;

  pinMode(_zmptPin, INPUT);
  pinMode(_acsPin, INPUT);

  pinMode(_pwrDsPin, OUTPUT);
  if (!_useSharedMosfet) {
    pinMode(_pwrZmptPin, OUTPUT);
    pinMode(_pwrAcsPin, OUTPUT);
  }

  powerOff();
}

void SmartGuardSensors::setCalibration(float zmptScale, float acsSensitivityMvA) {
  if (zmptScale > 10.0f && zmptScale < 2000.0f) {
    _zmptScale = zmptScale;
  }
  if (acsSensitivityMvA >= 20.0f && acsSensitivityMvA <= 250.0f) {
    _acsSensitivityMvA = acsSensitivityMvA;
  }
}

void SmartGuardSensors::_writePowerPin(uint8_t pin, bool on) {
  if (_useSharedMosfet && _mosfetActiveLow) {
    digitalWrite(pin, on ? LOW : HIGH);
  } else {
    digitalWrite(pin, on ? HIGH : LOW);
  }
}

void SmartGuardSensors::powerOn() {
  if (_powered) {
    return;
  }

  _writePowerPin(_pwrDsPin, true);
  if (!_useSharedMosfet) {
    _writePowerPin(_pwrZmptPin, true);
    _writePowerPin(_pwrAcsPin, true);
  }

  _powered                 = true;
  _powerOnMs               = millis();
  _readings.sensorsPowered = true;
  _acWindowActive          = false;
  _dallasInitialized       = false;
  _tempConversionPending   = false;
  _lastEnergyCalcMs        = _powerOnMs;
}

void SmartGuardSensors::powerOff() {
  // Prevent parasitic phantom current through the 1-Wire data pin before cutting VCC
  pinMode(_ds18b20Pin, INPUT);
  digitalWrite(_ds18b20Pin, LOW);

  _writePowerPin(_pwrDsPin, false);
  if (!_useSharedMosfet) {
    _writePowerPin(_pwrZmptPin, false);
    _writePowerPin(_pwrAcsPin, false);
  }

  _powered                 = false;
  _readings.sensorsPowered = false;
  _acWindowActive          = false;
  _dallasInitialized       = false;
  _tempConversionPending   = false;
}

bool SmartGuardSensors::isPowered() const {
  return _powered;
}

bool SmartGuardSensors::isReady() const {
  return _powered && (millis() - _powerOnMs >= SG_SENSOR_WARMUP_MS);
}

void SmartGuardSensors::triggerImmediateRead() {
  if (!_powered) {
    powerOn();
  }
  _acLastWindowMs = 0;
  _tempLastReadMs = 0;
}

const SensorReadings& SmartGuardSensors::getReadings() const {
  return _readings;
}

void SmartGuardSensors::resetEnergyCounter() {
  _readings.energyWh = 0.0f;
}

void SmartGuardSensors::update() {
  if (!isReady()) {
    return;
  }

  // Defer DS18B20 1-Wire enumeration until after 120 ms non-blocking VCC warmup
  if (!_dallasInitialized) {
    _dallas.begin();
    _dallas.setResolution(12);
    _dallas.setWaitForConversion(false);
    _dallasInitialized = true;
  }

  _stepAcSampling();
  _stepTemperature();
}

void SmartGuardSensors::_startAcWindow() {
  _acWindowActive  = true;
  _acWindowStartUs = micros();
  _acSampleCount   = 0;
  _zmptSum         = 0.0;
  _acsSum          = 0.0;
  _zmptSumSq       = 0.0;
  _acsSumSq        = 0.0;
}

bool SmartGuardSensors::_isPinFloating(uint8_t pin) {
  // Briefly enable internal ~35k pull-up for 500 us (0.12 mA max into an active
  // sensor's 2.5V op-amp — completely safe!).
  //   - Connected ZMPT101B / ACS712 (<100 ohm output): stays near ~512 (< 880)
  //   - Disconnected / open-circuit pin: pulls straight up to >= 930 (~4.6-5.0V)
  // Uses absolute threshold only (no delta check that could false-trigger on
  // sharp laptop-charger SMPS current spikes!).
  pinMode(pin, INPUT_PULLUP);
  delayMicroseconds(500);
  (void)analogRead(pin);
  int pullVal = analogRead(pin);
  pinMode(pin, INPUT);

  return (pullVal >= 930);
}

float SmartGuardSensors::_sampleChannelRmsVolts(uint8_t pin, uint8_t oversample) {
  if (_isPinFloating(pin)) {
    return 0.0f;
  }

  // Two dummy reads let the ATmega328P single-ADC S/H capacitor settle cleanly
  // on this channel with zero crosstalk from the previous analog channel.
  (void)analogRead(pin);
  (void)analogRead(pin);

  uint8_t  avgN    = (oversample < 1) ? 1 : oversample;
  uint16_t minCnt  = (avgN > 1) ? 16 : 40;
  uint32_t startUs = micros();
  uint16_t count   = 0;
  double   sum     = 0.0;
  double   sumSq   = 0.0;

  while ((micros() - startUs) < AC_CYCLE_DURATION_US) {
    uint16_t acc = 0;
    for (uint8_t k = 0; k < avgN; k++) {
      acc += (uint16_t)analogRead(pin);
    }
    double raw = (double)acc / (double)avgN;
    sum   += raw;
    sumSq += (raw * raw);
    count++;
  }

  uint32_t actualUs = micros() - startUs;
  if (count < minCnt || actualUs > 30000UL) {
    return -1.0f; // Disturbed window
  }

  // Exact DC-removed True AC RMS: sqrt(E[x^2] - E[x]^2)
  double n    = (double)count;
  double mean = sum / n;
  // Unpowered or shorted-to-GND sensor sits far outside the 2.5V (~512) midpoint
  if (mean < 120.0 || mean > 900.0) {
    return 0.0f;
  }

  double var = (sumSq / n) - (mean * mean);
  if (var < 0.0) var = 0.0;

  float rmsAdc = sqrt((float)var);
  return (rmsAdc / 1023.0f) * _vRef;
}

void SmartGuardSensors::_stepAcSampling() {
  uint32_t nowMs = millis();

  if (_acLastWindowMs != 0 && (nowMs - _acLastWindowMs < AC_SAMPLE_INTERVAL_MS)) {
    return;
  }

  // Sample A0 (ZMPT101B, 1x = ~145 pts) and A1 (ACS712, 4x oversampled = ~37 avg pts)
  // in SEPARATE uninterrupted 1-cycle bursts (~16.67 ms each = ~33.3 ms total, < 50 ms).
  // 4x oversampling cuts ACS712 white Hall/ADC noise in half so small loads (e.g.
  // 20-65W laptop chargers) register cleanly without ADC mux crosstalk!
  float zmptRmsVolts = _sampleChannelRmsVolts(_zmptPin, 1);
  float acsRmsVolts  = _sampleChannelRmsVolts(_acsPin,  4);

  _acWindowActive = false;
  _acLastWindowMs = millis();

  if (zmptRmsVolts < 0.0f || acsRmsVolts < 0.0f) {
    return; // Disturbed window; keep last valid sample
  }

  float calcVoltage = zmptRmsVolts * _zmptScale;
  float rawCurrent  = (acsRmsVolts * 1000.0f) / _acsSensitivityMvA;

  // Quadrature baseline noise removal after 4x oversampling (~0.075A Hall/ADC noise):
  // detects small loads down to ~0.05A (~12W) such as laptop chargers and fans!
  const float ACS_BASELINE_NOISE_A = 0.075f;
  float calcCurrent = 0.0f;
  if (rawCurrent > 0.090f) {
    float sq = (rawCurrent * rawCurrent) - (ACS_BASELINE_NOISE_A * ACS_BASELINE_NOISE_A);
    calcCurrent = (sq > 0.0f) ? sqrt(sq) : 0.0f;
  }

  // Noise floor gate: ignore tiny ripple when AC mains or load is disconnected
  if (calcVoltage < 35.0f) calcVoltage = 0.0f;
  if (calcCurrent < 0.04f) calcCurrent = 0.0f;

  // Steady-state voltage smoothing (0.75/0.25) cuts 1-cycle ADC jitter so 240-241V
  // mains stays rock-steady while still snapping instantly on relay ON/OFF steps (>20V).
  if (_readings.validSample && calcVoltage > 0.0f && _readings.voltageV > 0.0f &&
      fabs(calcVoltage - _readings.voltageV) < 20.0f) {
    calcVoltage = (_readings.voltageV * 0.75f) + (calcVoltage * 0.25f);
  }
  if (_readings.validSample && calcCurrent > 0.0f && _readings.currentA > 0.0f &&
      fabs(calcCurrent - _readings.currentA) < 1.0f) {
    calcCurrent = (_readings.currentA * 0.6f) + (calcCurrent * 0.4f);
  }

  _readings.voltageV = calcVoltage;
  _readings.currentA = calcCurrent;
  _readings.powerW   = calcVoltage * calcCurrent;

  nowMs = _acLastWindowMs;
  if (_lastEnergyCalcMs > 0) {
    uint32_t dtMs = nowMs - _lastEnergyCalcMs;
    if (dtMs > 0 && dtMs < 60000UL) {
      _readings.energyWh += (_readings.powerW * ((float)dtMs / 3600000.0f));
    }
  }
  _lastEnergyCalcMs      = nowMs;
  _readings.validSample  = true;
  _readings.lastUpdateMs = nowMs;
}

void SmartGuardSensors::_stepTemperature() {
  uint32_t nowMs = millis();

  if (!_tempConversionPending) {
    if (_tempLastReadMs == 0 || (nowMs - _tempLastReadMs >= DS18B20_READ_INTERVAL_MS)) {
      _dallas.requestTemperatures(); // Non-blocking because waitForConversion == false
      _tempConversionPending = true;
      _tempRequestMs         = nowMs;
    }
    return;
  }

  if (nowMs - _tempRequestMs >= DS18B20_CONVERSION_MS) {
    _tempConversionPending = false;
    _tempLastReadMs        = nowMs;

    float c = _dallas.getTempCByIndex(0);
    // Ignore disconnected (-127 C) and DS18B20 power-on reset default (85.0 C)
    if (c != DEVICE_DISCONNECTED_C && c > -40.0f && c < 125.0f && fabs(c - 85.0f) > 0.05f) {
      _readings.tempC        = c;
      _readings.lastUpdateMs = nowMs;
    }
  }
}
