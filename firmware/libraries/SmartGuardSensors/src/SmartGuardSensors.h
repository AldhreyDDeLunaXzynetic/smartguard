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
 *   1. ZMPT101B AC Voltage Sensor (Analog, 60 Hz RMS)
 *   2. ACS712 AC Current Sensor   (Analog, 60 Hz RMS)
 *   3. DS18B20 Temperature Sensor (1-Wire Digital)
 *   4. Low-Power Digital-Pin Sensor Power Control (Individual Pins or MOSFET)
 *
 * 100% Non-Blocking:
 *   - Incremental ADC RMS accumulation (zero delay() loops)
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
  uint32_t lastUpdateMs;
};

class SmartGuardSensors {
public:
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

  void begin(float zmptScale = 580.0f, float acsSensitivityMvA = 100.0f);

  // Low-power sensor power control via MCU digital pins
  void powerOn();
  void powerOff();
  bool isPowered() const;
  bool isReady() const;

  void setCalibration(float zmptScale, float acsSensitivityMvA);

  // Call every loop() iteration — strictly non-blocking (< 2 ms per tick)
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

  float _zmptScale;
  float _acsSensitivityMvA;
  float _vRef;

  bool     _powered;
  uint32_t _powerOnMs;

  // Non-blocking incremental AC RMS accumulator (~2 cycles at 60 Hz = 33.3 ms)
  bool     _acWindowActive;
  uint32_t _acWindowStartUs;
  uint32_t _acLastWindowMs;
  uint16_t _acSampleCount;
  double   _zmptSum;
  double   _acsSum;
  double   _zmptSumSq;
  double   _acsSumSq;

  // Non-blocking DS18B20 conversion state machine
  bool     _dallasInitialized;
  bool     _tempConversionPending;
  uint32_t _tempRequestMs;
  uint32_t _tempLastReadMs;

  uint32_t _lastEnergyCalcMs;

  SensorReadings _readings;

  void  _startAcWindow();
  bool  _isPinFloating(uint8_t pin);
  float _sampleChannelRmsVolts(uint8_t pin, uint8_t oversample);
  void  _stepAcSampling();
  void  _stepTemperature();
  void  _writePowerPin(uint8_t pin, bool on);
};

#endif // SMARTGUARD_SENSORS_H
