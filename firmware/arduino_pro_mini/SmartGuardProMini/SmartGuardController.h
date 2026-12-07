#ifndef SMARTGUARD_CONTROLLER_H
#define SMARTGUARD_CONTROLLER_H

#include <Arduino.h>
#include "SmartGuardConfig.h"
#include <SmartGuardSensors.h>
#include <SmartGuardComm.h>

/*
 * ============================================================================
 * SmartGuardController — Pro Mini System Controller Interface (.h / .cpp)
 *
 * Modular C++ separation for Arduino Pro Mini (ATmega328P, 5V / 16 MHz):
 *   - SmartGuardConfig.h      : Hardware pins, enums, timing & EEPROM structs
 *   - SmartGuardController.h  : Controller declarations & shared state externs
 *   - SmartGuardController.cpp: Low-power sleep, ISRs, EEPROM, protection & I/O
 *   - SmartGuardProMini.ino   : Main setup() & non-blocking switch-case loop()
 *
 * Uses static controller methods so AVR ATmega328P incurs zero 'this'-pointer
 * flash/SRAM overhead while maintaining clean .ino / .h / .cpp architecture.
 * ============================================================================
 */

// OOP library instances owned by SmartGuardProMini.ino
extern SmartGuardSensors sensors;
extern SmartGuardComm    comm;

// Core system runtime state owned by SmartGuardController.cpp
extern SmartGuardSettings settings;
extern SystemMode         currentMode;
extern SafetyState        safetyState;
extern bool               relayOn;
extern bool               buzzerOn;
extern LedColor           ledColor;
extern uint8_t            ledBrightness;

class SmartGuardController {
public:
  // System startup & low-power pin/peripheral shutdown
  static void begin();
  static void disableUnusedPins();
  static void attachAwakeInterrupts();

  // Persistent EEPROM configuration (thresholds, calibration, 3-5 min interval)
  static uint16_t computeSettingsChecksum(const SmartGuardSettings& s);
  static void     loadDefaultSettings();
  static void     saveSettingsToEeprom();
  static void     loadSettingsFromEeprom();

  // Hardware actuator drivers & non-blocking audible/LED feedback
  static void applyRelay(bool on);
  static void applyBuzzer(bool on);
  static void applyRgbLed(LedColor color, uint8_t brightnessPct);
  static void startBuzzerBeepTest();
  static void startConnectedBeepSequence();
  static void startStartupRygBeepSequence();
  static void updateNonBlockingBuzzerPattern();

  // Operating modes, ATmega328P Power-Down Sleep (BOD disabled), protection & UART commands
  static void switchToMode(SystemMode nextMode, const __FlashStringHelper* source, bool notifyEsp);
  static void enterPowerDownSleep();
  static void evaluateAutoProtection();
  static void handleIncomingCommand(const IncomingCommand& cmd);

  // Non-blocking loop() pipeline stages
  static void processButtonInterrupt(uint32_t now);
  static void pollEspCommunication();
  static void syncPendingEventsAndSensorCheck(uint32_t now);
  static void stepAutoMode(uint32_t now);
  static void stepMaintenanceMode(uint32_t now);
  static void stepSleepMode(uint32_t now);
};

// Hardware external interrupt service routines (attached via attachInterrupt)
void isrModeButton();
#if HARDWARE_REV_DUAL_INT == 1
void isrEspWake();
#endif

#endif // SMARTGUARD_CONTROLLER_H
