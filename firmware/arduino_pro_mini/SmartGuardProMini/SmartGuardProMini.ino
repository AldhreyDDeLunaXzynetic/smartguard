/*
 * ============================================================================
 * SMARTGUARD — ARDUINO PRO MINI MAIN SYSTEM SKETCH (.ino + .h + .cpp)
 * Microcontroller: ATmega328P (Arduino Pro Mini 5V / 16 MHz) + ESP-01
 *
 * Modular Sketch Architecture:
 *   - SmartGuardProMini.ino    : Main setup() & switch-case operating loop()
 *   - SmartGuardConfig.h       : Schematic pin map, enums & EEPROM struct
 *   - SmartGuardController.h   : System controller interface declarations
 *   - SmartGuardController.cpp : Low-power sleep, ISRs, protection & actuators
 *   - <SmartGuardSensors.h>    : Standalone OOP Sensor Library (.h / .cpp)
 *   - <SmartGuardComm.h>       : Standalone OOP UART Protocol Library (.h / .cpp)
 *
 * Rubric Alignment:
 *  - Low-Power Techniques:
 *      1. Unused pins explicitly disabled (INPUT_PULLUP + unused peripherals off)
 *      2. Sensor power controlled via digital pins (D9, D12, D13 / MOSFET)
 *      3. SLEEP_MODE_PWR_DOWN with sleep_bod_disable() called right before sleep_cpu()
 *  - Operating Modes:
 *      enum SystemMode { MODE_SLEEP, MODE_AUTO, MODE_MAINTENANCE } + switch-case
 *  - Non-Blocking Code:
 *      millis() timing everywhere; zero delay() calls > 50 ms
 *  - Hardware Interrupts:
 *      INT0 (D2, SW1 pushbutton + ESP-01 wake) & 8s WDT periodic wake
 *  - EEPROM:
 *      Persists thresholds, calibration, and 3-5 min log interval across resets
 * ============================================================================
 */

#include "SmartGuardConfig.h"
#include "SmartGuardController.h"
#include <SmartGuardSensors.h> // Standalone OOP Sensor Library (.h / .cpp)
#include <SmartGuardComm.h>    // Standalone OOP Communication Library (.h / .cpp)

/* ============================================================================
 * OOP LIBRARY INSTANCES
 * ============================================================================ */

SmartGuardSensors sensors(
  PIN_ZMPT101B,
  PIN_ACS712,
  PIN_DS18B20_DATA,
  PIN_PWR_DS18B20,
  PIN_PWR_ZMPT,
  PIN_PWR_ACS,
  (USE_SHARED_SENSOR_MOSFET == 1),
  (SENSOR_MOSFET_ACTIVE_LOW == 1)
);

SmartGuardComm comm(PIN_ESP_RX, PIN_ESP_TX);

/* ============================================================================
 * SETUP
 * ============================================================================ */

void setup() {
  SmartGuardController::begin();
}

/* ============================================================================
 * MAIN NON-BLOCKING LOOP — switch-case OVER enum SystemMode
 * ============================================================================ */

void loop() {
  uint32_t now = millis();

  // 1. Handle physical SW1 hardware interrupt mode cycling (AC/EMI-filtered)
  SmartGuardController::processButtonInterrupt(now);

  // 2. Non-blocking UART poll, $NET status, $CFG EEPROM sync, and $CMD dispatch
  SmartGuardController::pollEspCommunication();

  // 3. Refresh timestamp after UART/command processing to prevent unsigned underflow
  now = millis();
  SmartGuardController::syncPendingEventsAndSensorCheck(now);

  // 4. Operating Mode State Machine (switch-case over enum SystemMode)
  now = millis();
  switch (currentMode) {
    case MODE_AUTO:
      SmartGuardController::stepAutoMode(now);
      break;

    case MODE_MAINTENANCE:
      SmartGuardController::stepMaintenanceMode(now);
      break;

    case MODE_SLEEP:
      SmartGuardController::stepSleepMode(now);
      break;
  }
}
