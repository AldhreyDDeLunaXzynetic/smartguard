#ifndef SMARTGUARD_SENSORS_H
#define SMARTGUARD_SENSORS_H

#include <Arduino.h>
#include <OneWire.h>
#include <DallasTemperature.h>

/*
 * ============================================================================
 * SmartGuardSensors — Standalone OOP Sensor Library (All Sensors in 1 Library)
 *
 * Encapsulates:
 *   1. ZMPT101B AC Voltage Sensor (Analog, 60 Hz Zero-Cross Phase-Locked RMS)
 *   2. ACS712 AC Current Sensor   (Analog, 16-Cycle Coherent Waveform RMS)
 *   3. True Real Power Engine     (Phase-Synchronized P = (1/N) * sum(v * i))
 *   4. DS18B20 Temperature Sensor (1-Wire Digital)
 *   5. Low-Power Digital-Pin Sensor Power Control (Individual Pins or MOSFET)
 *
 * Non-Blocking:
 *   - Captures 1 AC cycle (~17-33 ms) per update() call so UART & buttons stay fluid
 *   - Asynchronous DallasTemperature setWaitForConversion(false) + millis()
 * ============================================================================
 */

struct SensorReadings {
  float    voltageV;
  float    currentA;
  float    powerW;
  float    tempC;
  float    energyWh;
  bool     sensorsPowered;
  bool     validSample;
  bool     voltageConnected;
  bool     currentConnected;
  bool     tempConnected;
  uint32_t lastUpdateMs;
};

class SmartGuardSensors {
public:
  static const uint8_t AC_BINS = 32;

  SmartGuardSensors(
    uint8_t zmptPin,
    uint8_t acsPin,
    uint8_t ds18b20Pin,
    uint8_t pwrDsPin,
    uint8_t pwrZmptPin,
    uint8_t pwrAcsPin,
    bool    useSharedMosfet  = false,
    bool    mosfetActiveLow  = false
  );

  void begin(float zmptScale = 496.0f, float acsSensitivityMvA = 63.5f);

  // Low-power sensor power control via MCU digital pins
  void powerOn();
  void powerOff();
  bool isPowered() const;
  bool isReady() const;

  void setCalibration(float zmptScale, float acsSensitivityMvA);

  // Call every loop() iteration — advances at most 1 AC cycle (~17-33 ms max)
  void update();

  // Trigger an immediate fresh sampling cycle (MAINTENANCE Sensor Check)
  void triggerImmediateRead();

  const SensorReadings& getReadings() const;
  void resetEnergyCounter();

private:
  uint8_t _zmptPin;
  uint8_t _acsPin;
  uint8_t _ds18b20Pin;
  uint8_t _pwrDsPin;
  uint8_t _pwrZmptPin;
  uint8_t _pwrAcsPin;
  bool    _useSharedMosfet;
  bool    _mosfetActiveLow;

  OneWire           _oneWire;
  DallasTemperature _dallas;

  float    _zmptScale;
  float    _acsSensitivityMvA;
  float    _vRef;
  float    _acsRmsMvEma;
  bool     _acsEmaInit;

  bool     _powered;
  uint32_t _powerOnMs;

  // Non-blocking phase-locked multi-cycle coherent waveform capture (1 cycle per update)
  uint8_t  _acStage;         // 0=idle, 1=voltage cycles, 2=current cycles, 3=finalize
  uint8_t  _acCycleIdx;
  uint8_t  _vCyclesDone;
  uint8_t  _iCyclesDone;
  uint8_t  _floatCheckDiv;
  int16_t  _vDcEst;
  bool     _acHasSync;
  bool     _vConnAcc;
  bool     _iConnAcc;
  uint32_t _acLastWindowMs;
  uint16_t _vBins[AC_BINS];
  uint16_t _iBins[AC_BINS];

  // Non-blocking DS18B20 conversion state machine
  bool     _dallasInitialized;
  bool     _tempConversionPending;
  uint32_t _tempRequestMs;
  uint32_t _tempLastReadMs;

  uint32_t _lastEnergyCalcMs;

  SensorReadings _readings;

  bool _isPinFloating(uint8_t pin);
  bool _waitForRisingZeroCross(uint32_t& outCrossUs);
  bool _accumulateCycle(uint8_t pin, uint16_t* bins, bool useZeroCross, uint32_t& outMeanSum);
  void _finalizeAcCapture();
  void _stepAcSampling();
  void _stepTemperature();
  void _writePowerPin(uint8_t pin, bool on);
};

#endif // SMARTGUARD_SENSORS_H
