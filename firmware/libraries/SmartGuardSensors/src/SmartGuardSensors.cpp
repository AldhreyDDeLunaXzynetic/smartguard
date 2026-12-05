#include "SmartGuardSensors.h"
#include <math.h>
#include <string.h>

static const uint32_t SG_SENSOR_WARMUP_MS      = 120UL;   // Non-blocking power-on settle
static const uint32_t AC_BIN_STEP_US           = 520UL;   // 32 bins * 520 us = 16,640 us (~1 exact 60Hz cycle)
static const uint32_t AC_SAMPLE_INTERVAL_MS    = 250UL;   // Pause between finished 18-cycle coherent captures
static const uint8_t  AC_V_CYCLES              = 2U;      // 2 phase-locked voltage cycles (6 reads/bin)
static const uint8_t  AC_I_CYCLES              = 16U;     // 16 phase-locked current cycles (48 reads/bin -> 4x lower noise)
static const uint8_t  AC_BIN_OVERSAMPLE        = 3U;      // 3 consecutive ADC reads per bin (~336 us < 520 us)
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
    _zmptScale(496.0f),
    _acsSensitivityMvA(63.5f),
    _vRef(5.0f),
    _acsRmsMvEma(0.0f),
    _acsEmaInit(false),
    _powered(false),
    _powerOnMs(0),
    _acStage(0),
    _acCycleIdx(0),
    _vCyclesDone(0),
    _iCyclesDone(0),
    _floatCheckDiv(0),
    _vDcEst(512),
    _acHasSync(false),
    _vConnAcc(false),
    _iConnAcc(false),
    _acLastWindowMs(0),
    _dallasInitialized(false),
    _tempConversionPending(false),
    _tempRequestMs(0),
    _tempLastReadMs(0),
    _lastEnergyCalcMs(0)
{
  memset(_vBins, 0, sizeof(_vBins));
  memset(_iBins, 0, sizeof(_iBins));

  _readings.voltageV         = 0.0f;
  _readings.currentA         = 0.0f;
  _readings.powerW           = 0.0f;
  _readings.tempC            = 25.0f;
  _readings.energyWh         = 0.0f;
  _readings.sensorsPowered   = false;
  _readings.validSample      = false;
  _readings.voltageConnected = false;
  _readings.currentConnected = false;
  _readings.tempConnected    = false;
  _readings.lastUpdateMs     = 0;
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
  _acStage                 = 0;
  _acCycleIdx              = 0;
  _floatCheckDiv           = 0;
  _acsEmaInit              = false;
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
  _acStage                 = 0;
  _acCycleIdx              = 0;
  _acsEmaInit              = false;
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
  _acStage        = 0;
  _acCycleIdx     = 0;
  _acLastWindowMs = 0;
  _floatCheckDiv  = 0;
  _tempLastReadMs = 0;
  _acsEmaInit     = false;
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

bool SmartGuardSensors::_isPinFloating(uint8_t pin) {
  // Briefly enable internal ~35k pull-up across a full 60 Hz cycle (~16 ms total, <= 50 ms)
  // so 100 nF filter caps charge and open-circuit 60 Hz hum averages out:
  //   - Connected ZMPT101B / ACS712 (<100 ohm op-amp output): holds ~512 (~2.5 V)
  //   - Disconnected / open-circuit pin: averages >= 860 (~4.2-5.0 V) or <= 120 (shorted)
  pinMode(pin, INPUT_PULLUP);
  delay(4);
  (void)analogRead(pin);
  uint16_t sum = 0;
  for (uint8_t k = 0; k < 4; k++) {
    sum += (uint16_t)analogRead(pin);
    if (k < 3) delay(4);
  }
  pinMode(pin, INPUT);
  uint16_t avgVal = sum / 4U;

  return (avgVal >= 860 || avgVal <= 120);
}

bool SmartGuardSensors::_waitForRisingZeroCross(uint32_t& outCrossUs) {
  // Settle ADC sample-and-hold on ZMPT101B before watching for zero crossing
  (void)analogRead(_zmptPin);
  (void)analogRead(_zmptPin);

  uint32_t startUs   = micros();
  bool     armed     = false;
  int16_t  lowThresh = _vDcEst - 18; // ~88 mV below midpoint (~31 Vrms minimum)

  // Wait up to 22 ms (> 1.3 full 60 Hz cycles) for negative half-cycle then rising cross
  while ((micros() - startUs) < 22000UL) {
    int16_t val = (int16_t)analogRead(_zmptPin);
    if (!armed) {
      if (val <= lowThresh) {
        armed = true;
      }
    } else if (val >= _vDcEst) {
      outCrossUs = micros();
      return true;
    }
  }

  outCrossUs = micros();
  return false; // No live AC sine wave present (relay OFF / mains absent)
}

bool SmartGuardSensors::_accumulateCycle(
  uint8_t   pin,
  uint16_t* bins,
  bool      useZeroCross,
  uint32_t& outMeanSum
) {
  uint32_t crossUs = 0;
  if (useZeroCross) {
    if (!_waitForRisingZeroCross(crossUs)) {
      return false;
    }
  } else {
    crossUs = micros();
  }

  // Switch ADC MUX to target pin and discard 2 reads (~224 us) -> zero channel crosstalk
  (void)analogRead(pin);
  (void)analogRead(pin);

  // Start bin 0 at identical +350 us phase offset for BOTH V and I -> zero relative phase skew
  uint32_t baseUs  = crossUs + 350UL;
  uint32_t meanAcc = 0;

  for (uint8_t k = 0; k < AC_BINS; k++) {
    uint32_t targetUs = baseUs + ((uint32_t)k * AC_BIN_STEP_US);
    while ((int32_t)(micros() - targetUs) < 0) {
      // Exact phase slot alignment
    }
    uint16_t acc = (uint16_t)analogRead(pin);
    acc += (uint16_t)analogRead(pin);
    acc += (uint16_t)analogRead(pin);
    bins[k] += acc;
    meanAcc += acc;
  }

  outMeanSum = meanAcc;
  return true;
}

void SmartGuardSensors::_finalizeAcCapture() {
  uint32_t nowMs = millis();

  _readings.voltageConnected = _vConnAcc;
  _readings.currentConnected = _iConnAcc;

  float vAc[AC_BINS];
  float calcVoltage = 0.0f;
  float vMean       = (float)_vDcEst;

  if (_vConnAcc && _vCyclesDone > 0) {
    float vDiv = (float)(_vCyclesDone * AC_BIN_OVERSAMPLE);
    float vSum = 0.0f;
    for (uint8_t k = 0; k < AC_BINS; k++) {
      vAc[k] = (float)_vBins[k] / vDiv;
      vSum  += vAc[k];
    }
    vMean = vSum / (float)AC_BINS;
    if (vMean >= 350.0f && vMean <= 670.0f) {
      _vDcEst = (int16_t)(vMean + 0.5f);
    }

    float vSumSq = 0.0f;
    for (uint8_t k = 0; k < AC_BINS; k++) {
      vAc[k] -= vMean;
      vSumSq += (vAc[k] * vAc[k]);
    }
    float vRmsAdc      = sqrt(vSumSq / (float)AC_BINS);
    float zmptRmsVolts = (vRmsAdc / 1023.0f) * _vRef;
    calcVoltage        = zmptRmsVolts * _zmptScale;
    if (calcVoltage < 35.0f) {
      calcVoltage = 0.0f;
    }
  } else {
    for (uint8_t k = 0; k < AC_BINS; k++) {
      vAc[k] = 0.0f;
    }
  }

  float calcCurrent = 0.0f;
  float viDotAdc    = 0.0f;

  if (_iConnAcc && _iCyclesDone > 0) {
    float iDiv = (float)(_iCyclesDone * AC_BIN_OVERSAMPLE);
    float iSum = 0.0f;
    for (uint8_t k = 0; k < AC_BINS; k++) {
      iSum += ((float)_iBins[k] / iDiv);
    }
    float iMean  = iSum / (float)AC_BINS;
    float iSumSq = 0.0f;
    float viSum  = 0.0f;

    for (uint8_t k = 0; k < AC_BINS; k++) {
      float di = ((float)_iBins[k] / iDiv) - iMean;
      iSumSq  += (di * di);
      viSum   += (vAc[k] * di);
    }

    viDotAdc = viSum / (float)AC_BINS;
    float iRmsAdc  = sqrt(iSumSq / (float)AC_BINS);
    float acsRmsMv = (iRmsAdc / 1023.0f) * _vRef * 1000.0f;

    if (_acHasSync && _iCyclesDone >= AC_I_CYCLES && calcVoltage > 0.0f) {
      // 16-cycle phase-locked comb averaging drops wideband ADC/ACS712 noise ~4x (7.2 -> ~1.8-2.2 mV)
      // while preserving 100% of 60 Hz & SMPS harmonic current pulses (detects down to ~40-67 mA!).
      if (!_acsEmaInit || acsRmsMv >= 12.0f) {
        _acsRmsMvEma = acsRmsMv;
        _acsEmaInit  = true;
      } else {
        _acsRmsMvEma = (_acsRmsMvEma * 0.55f) + (acsRmsMv * 0.45f);
      }

      const float ACS_COHERENT_NOISE_MV = 2.2f;
      if (_acsRmsMvEma > 3.2f) {
        float sqMv = (_acsRmsMvEma * _acsRmsMvEma) -
                     (ACS_COHERENT_NOISE_MV * ACS_COHERENT_NOISE_MV);
        calcCurrent = (sqMv > 0.0f) ? (sqrt(sqMv) / _acsSensitivityMvA) : 0.0f;
      }
      if (calcCurrent < 0.036f) {
        calcCurrent = 0.0f;
      }
    } else if (!_vConnAcc) {
      // Fallback if ZMPT is unplugged: single-cycle unsynced RMS with standard 7.2 mV noise floor
      _acsEmaInit = false;
      const float ACS_UNSYNCED_NOISE_MV = 7.2f;
      if (acsRmsMv > 9.5f) {
        float sqMv = (acsRmsMv * acsRmsMv) -
                     (ACS_UNSYNCED_NOISE_MV * ACS_UNSYNCED_NOISE_MV);
        calcCurrent = (sqMv > 0.0f) ? (sqrt(sqMv) / _acsSensitivityMvA) : 0.0f;
      }
      if (calcCurrent < 0.050f) {
        calcCurrent = 0.0f;
      }
    } else {
      // Mains voltage is 0 V (< 35 V) -> real AC load current cannot flow
      _acsEmaInit = false;
      calcCurrent = 0.0f;
    }
  } else {
    _acsEmaInit  = false;
    _acsRmsMvEma = 0.0f;
  }

  // True Real Power P = |(1/N) * sum(v_ac * i_ac)| automatically accounts for Power Factor
  // (both SMPS harmonic distortion on phone chargers and inductive phase shift on fans/motors!).
  float calcPower = 0.0f;
  if (calcVoltage > 0.0f && calcCurrent > 0.0f) {
    float apparentW = calcVoltage * calcCurrent;
    if (_acHasSync && _vConnAcc && _iConnAcc) {
      float vAdcToVolts = (_vRef / 1023.0f) * _zmptScale;
      float iAdcToAmps  = ((_vRef / 1023.0f) * 1000.0f) / _acsSensitivityMvA;
      float realW       = fabs(viDotAdc) * vAdcToVolts * iAdcToAmps;
      if (realW > apparentW) {
        realW = apparentW;
      }
      calcPower = realW;
    } else {
      calcPower = apparentW;
    }
  }

  // Gentle steady-state smoothing while still snapping instantly on relay ON/OFF or large steps
  if (_readings.validSample && calcVoltage > 0.0f && _readings.voltageV > 0.0f &&
      fabs(calcVoltage - _readings.voltageV) < 20.0f) {
    calcVoltage = (_readings.voltageV * 0.70f) + (calcVoltage * 0.30f);
  }
  if (_readings.validSample && calcCurrent > 0.0f && _readings.currentA > 0.0f &&
      fabs(calcCurrent - _readings.currentA) < 0.5f) {
    calcCurrent = (_readings.currentA * 0.55f) + (calcCurrent * 0.45f);
  }
  if (_readings.validSample && calcPower > 0.0f && _readings.powerW > 0.0f &&
      fabs(calcPower - _readings.powerW) < 120.0f) {
    calcPower = (_readings.powerW * 0.55f) + (calcPower * 0.45f);
  }

  _readings.voltageV = calcVoltage;
  _readings.currentA = calcCurrent;
  _readings.powerW   = calcPower;

  if (_lastEnergyCalcMs > 0) {
    uint32_t dtMs = nowMs - _lastEnergyCalcMs;
    if (dtMs > 0 && dtMs < 60000UL) {
      _readings.energyWh += (_readings.powerW * ((float)dtMs / 3600000.0f));
    }
  }
  _lastEnergyCalcMs      = nowMs;
  _readings.validSample  = true;
  _readings.lastUpdateMs = nowMs;
  _acLastWindowMs        = nowMs;
  _acStage               = 0;
}

void SmartGuardSensors::_stepAcSampling() {
  uint32_t nowMs = millis();

  if (_acStage == 0) {
    if (_acLastWindowMs != 0 && (nowMs - _acLastWindowMs < AC_SAMPLE_INTERVAL_MS)) {
      return;
    }

    memset(_vBins, 0, sizeof(_vBins));
    memset(_iBins, 0, sizeof(_iBins));
    _acCycleIdx  = 0;
    _vCyclesDone = 0;
    _iCyclesDone = 0;
    _acHasSync   = false;

    // Run open-circuit pull-up probe periodically (every 4th capture / boot) BEFORE voltage cycles
    // so A1 has >= 35 ms to completely discharge back to 2.5 V before any current reads begin.
    if (_floatCheckDiv == 0 || !_vConnAcc || !_iConnAcc) {
      _vConnAcc = !_isPinFloating(_zmptPin);
      _iConnAcc = !_isPinFloating(_acsPin);
    }
    _floatCheckDiv = (_floatCheckDiv + 1U) & 0x03U;

    _acStage = 1;
    return;
  }

  if (_acStage == 1) {
    if (!_vConnAcc) {
      _acHasSync  = false;
      _acCycleIdx = 0;
      _acStage    = 2;
      return;
    }

    uint32_t meanSum = 0;
    bool synced = false;
    if (_acCycleIdx == 0) {
      // First voltage cycle detects whether live 60 Hz mains is present
      synced = _accumulateCycle(_zmptPin, _vBins, true, meanSum);
      if (!synced) {
        // Mains absent (< 35 V) -> finish 1 free-running cycle to confirm DC bias & 0 V
        _accumulateCycle(_zmptPin, _vBins, false, meanSum);
        _acHasSync = false;
      } else {
        _acHasSync = true;
      }
    } else {
      synced = _accumulateCycle(_zmptPin, _vBins, _acHasSync, meanSum);
      if (_acHasSync && !synced) {
        // Mains vanished mid-capture -> restart cleanly for instant 0 V response
        _acStage        = 0;
        _acLastWindowMs = 0;
        return;
      }
    }

    float cycleMean = (float)meanSum / (float)(AC_BINS * AC_BIN_OVERSAMPLE);
    if (cycleMean < 120.0f || cycleMean > 900.0f) {
      _vConnAcc = false;
      _acHasSync = false;
    } else {
      _vCyclesDone++;
    }

    _acCycleIdx++;
    uint8_t targetVCycles = (_acHasSync && _vConnAcc) ? AC_V_CYCLES : 1U;
    if (_acCycleIdx >= targetVCycles) {
      _acCycleIdx = 0;
      _acStage    = 2;
    }
    return;
  }

  if (_acStage == 2) {
    if (!_iConnAcc) {
      _acStage = 3;
      return;
    }

    uint32_t meanSum = 0;
    bool ok = _accumulateCycle(_acsPin, _iBins, _acHasSync, meanSum);
    if (_acHasSync && !ok) {
      // Mains vanished mid-capture -> restart cleanly so relay trip/unplug updates immediately
      _acStage        = 0;
      _acLastWindowMs = 0;
      return;
    }

    float cycleMean = (float)meanSum / (float)(AC_BINS * AC_BIN_OVERSAMPLE);
    if (cycleMean < 120.0f || cycleMean > 900.0f) {
      _iConnAcc = false;
      _acStage  = 3;
      return;
    }

    _iCyclesDone++;
    _acCycleIdx++;
    uint8_t targetICycles = _acHasSync ? AC_I_CYCLES : 1U;
    if (_acCycleIdx >= targetICycles) {
      _acStage = 3;
    }
    return;
  }

  // _acStage == 3: Finalize coherent Vrms, Irms, and True Real Power P_real
  _finalizeAcCapture();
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
    // Ignore DS18B20 power-on reset default (85.0 C), report disconnect (-127 C) via tempConnected
    if (c != DEVICE_DISCONNECTED_C && c > -40.0f && c < 125.0f && fabs(c - 85.0f) > 0.05f) {
      _readings.tempC         = c;
      _readings.tempConnected = true;
      _readings.lastUpdateMs  = nowMs;
    } else if (c == DEVICE_DISCONNECTED_C || c <= -40.0f) {
      _readings.tempConnected = false;
      _dallasInitialized      = false; // Re-enumerate 1-Wire bus on next tick for hot-plug recovery
      _readings.lastUpdateMs  = nowMs;
    }
  }
}
