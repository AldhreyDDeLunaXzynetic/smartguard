#include "SmartGuardSensors.h"
#include <math.h>

static const uint32_t SG_SENSOR_WARMUP_MS      = 120UL;   // Non-blocking power-on settle
static const uint32_t AC_WINDOW_DURATION_US    = 33333UL; // 2 full 60Hz cycles
static const uint32_t AC_SAMPLE_INTERVAL_MS    = 400UL;   // Recompute RMS every 400 ms
static const uint32_t DS18B20_CONVERSION_MS    = 780UL;   // 12-bit conversion max 750 ms
static const uint32_t DS18B20_READ_INTERVAL_MS = 2000UL;  // Poll temperature every 2 s
static const uint8_t  ADC_SAMPLES_PER_TICK     = 4;       // ~450 us per loop() call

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

void SmartGuardSensors::_stepAcSampling() {
  uint32_t nowMs = millis();

  if (!_acWindowActive) {
    if (_acLastWindowMs == 0 || (nowMs - _acLastWindowMs >= AC_SAMPLE_INTERVAL_MS)) {
      _startAcWindow();
    } else {
      return;
    }
  }

  for (uint8_t i = 0; i < ADC_SAMPLES_PER_TICK; i++) {
    double rawV = (double)analogRead(_zmptPin);
    double rawI = (double)analogRead(_acsPin);

    _zmptSum   += rawV;
    _acsSum    += rawI;
    _zmptSumSq += (rawV * rawV);
    _acsSumSq  += (rawI * rawI);
    _acSampleCount++;
  }

  if ((micros() - _acWindowStartUs) >= AC_WINDOW_DURATION_US && _acSampleCount > 1) {
    _acWindowActive = false;
    _acLastWindowMs = nowMs;

    // Exact DC-removed True AC RMS: sqrt(E[x^2] - E[x]^2)
    // Eliminates startup false spikes regardless of actual sensor DC offset!
    double n     = (double)_acSampleCount;
    double meanV = _zmptSum / n;
    double meanI = _acsSum  / n;
    double varV  = (_zmptSumSq / n) - (meanV * meanV);
    double varI  = (_acsSumSq  / n) - (meanI * meanI);
    if (varV < 0.0) varV = 0.0;
    if (varI < 0.0) varI = 0.0;

    float rmsAdcV = sqrt((float)varV);
    float rmsAdcI = sqrt((float)varI);

    float zmptRmsVolts = (rmsAdcV / 1023.0f) * _vRef;
    float acsRmsVolts  = (rmsAdcI / 1023.0f) * _vRef;

    float calcVoltage = zmptRmsVolts * _zmptScale;
    float calcCurrent = (acsRmsVolts * 1000.0f) / _acsSensitivityMvA;

    // Noise floor gate: ignore PSU ripple / ADC jitter when AC mains or load is disconnected
    if (calcVoltage < 35.0f) calcVoltage = 0.0f;
    if (calcCurrent < 0.08f) calcCurrent = 0.0f;

    _readings.voltageV = calcVoltage;
    _readings.currentA = calcCurrent;
    _readings.powerW   = calcVoltage * calcCurrent;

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
