/*
 * ============================================================================
 * SMARTGUARD — ARDUINO UNO R3 MAIN SYSTEM FIRMWARE
 * Microcontroller: ATmega328P (Arduino Uno R3, 5V / 16 MHz) + ESP-01
 *
 * Features:
 *  - Low-Power Techniques:
 *      1. Unused pins disabled (D13 forced OUTPUT LOW so Uno's onboard L LED
 *         stays OFF; A3-A5 set INPUT_PULLUP; TWI, SPI, Analog Comparator off)
 *      2. Sensor power controlled via digital pins (D9 DS18B20, D12 ZMPT, A2 ACS)
 *      3. SLEEP_MODE_PWR_DOWN with sleep_bod_disable() called right before sleep_cpu()
 *  - Operating Modes:
 *      enum SystemMode { MODE_SLEEP, MODE_AUTO, MODE_MAINTENANCE } + switch-case
 *  - Non-Blocking Code:
 *      millis() timing everywhere; zero delay() calls > 50 ms
 *  - Hardware Interrupts:
 *      INT0 (D2, SW1 pushbutton + ESP-01 GPIO2 wired-OR via diode)
 *  - OOP Separate Libraries:
 *      SmartGuardSensors (all sensors) + SmartGuardComm (UART protocol)
 *  - Built-in USB Serial Monitor Test Console (115200 baud):
 *      Test modes, relay, buzzer, RGB LED, sensor check & sleep over USB!
 * ============================================================================
 */

#include <avr/sleep.h>
#include <avr/power.h>
#include <avr/wdt.h>
#include <EEPROM.h>
#include <string.h>

#include "SmartGuardConfig.h"
#include <SmartGuardSensors.h> // Standalone OOP Sensor Library (all sensors)
#include <SmartGuardComm.h>    // Standalone OOP Communication Protocol Library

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
 * GLOBAL RUNTIME STATE
 * ============================================================================ */

SmartGuardSettings settings;
SystemMode         currentMode  = MODE_AUTO;
SafetyState        safetyState  = SAFETY_NORMAL;

bool     relayOn       = true;
bool     buzzerOn      = false;
LedColor ledColor      = LED_GREEN;
uint8_t  ledBrightness = 100;

// Non-blocking timers
uint32_t lastLiveTelemetryMs = 0;
uint32_t lastDbLogMs         = 0;
uint32_t lastButtonHandledMs = 0;
uint32_t lastBlinkMs         = 0;
uint32_t protectionReadyMs   = 0;
uint32_t lastEvalSampleMs    = 0;
uint8_t  faultConfirmCount   = 0;
bool     blinkPhase          = false;

// Non-blocking buzzer 3x beep & R-Y-G startup/wake flash state machine
uint8_t  beepRemainingSteps  = 0;
uint32_t beepLastStepMs      = 0;
bool     beepOutputHigh      = false;
bool     beepFlashRyg        = false;

// Deferred Maintenance Sensor Check command
bool     pendingSensorCheck      = false;
char     pendingSensorCheckId[40] = {0};
uint32_t sensorCheckRequestedMs   = 0;

// Hardware Interrupt Flags
volatile bool isrButtonTriggered  = false;
volatile bool isrEspWakeTriggered = false;
volatile bool isSleepingNow       = false;

char pendingSleepTrigger[12] = "WEB";

/* ============================================================================
 * HARDWARE INTERRUPT SERVICE ROUTINES (ISRs)
 * ============================================================================ */

void isrModeButton() {
  if (isSleepingNow) {
    detachInterrupt(digitalPinToInterrupt(PIN_SW_MODE));
  }
  isrButtonTriggered = true;
}

#if HARDWARE_REV_DUAL_INT == 1
void isrEspWake() {
  if (isSleepingNow) {
    detachInterrupt(digitalPinToInterrupt(PIN_ESP_WAKE_INT));
  }
  isrEspWakeTriggered = true;
}
#endif

/* ============================================================================
 * LOW-POWER HELPER: DISABLE UNUSED PINS & PERIPHERALS (UNO R3 SPECIFIC)
 * ============================================================================ */

void disableUnusedPins() {
  // On Arduino Uno R3, D13 drives an LMV358 op-amp feeding the onboard 'L' LED.
  // Driving D13 OUTPUT LOW ensures the onboard LED stays OFF (saves ~3 mA).
  pinMode(13, OUTPUT);
  digitalWrite(13, LOW);

  // Pull up remaining unused analog/digital pins so CMOS inputs never float
#if HARDWARE_REV_DUAL_INT == 1
  const uint8_t unusedPins[] = { A4, A5 };
#else
  const uint8_t unusedPins[] = { A3, A4, A5 };
#endif

  for (uint8_t i = 0; i < sizeof(unusedPins); i++) {
    pinMode(unusedPins[i], INPUT_PULLUP);
  }

#if USE_SHARED_SENSOR_MOSFET == 1
  pinMode(PIN_PWR_ZMPT, INPUT_PULLUP);
  pinMode(PIN_PWR_ACS,  INPUT_PULLUP);
#endif

  // Disable digital input buffers on analog-only channels A0 & A1
  DIDR0 |= (1 << ADC0D) | (1 << ADC1D);

  // Disable unused on-chip peripherals
  ACSR |= (1 << ACD);   // Analog Comparator OFF
  power_twi_disable();  // I2C / TWI OFF
  power_spi_disable();  // SPI OFF
}

/* ============================================================================
 * EEPROM PERSISTENCE
 * ============================================================================ */

uint16_t computeSettingsChecksum(const SmartGuardSettings& s) {
  const uint8_t* ptr = (const uint8_t*)&s;
  uint16_t sum = 0;
  size_t len = sizeof(SmartGuardSettings) - sizeof(s.checksum);
  for (size_t i = 0; i < len; i++) {
    sum = (uint16_t)((sum << 5) - sum + ptr[i]);
  }
  return sum;
}

void loadDefaultSettings() {
  settings.magic             = EEPROM_MAGIC_SIGNATURE;
  settings.overVoltageV      = 250.0f;
  settings.underVoltageV     = 190.0f;
  settings.warnOverVoltageV  = 242.0f;
  settings.warnUnderVoltageV = 205.0f;
  settings.overCurrentA      = 10.0f;
  settings.overTempC         = 60.0f;
  settings.warnTempC         = 45.0f;
  settings.zmptScale         = 580.0f;
  settings.acsSensitivityMvA = 100.0f; // ACS712-20A default
  settings.logIntervalSec    = DEFAULT_LOG_INTERVAL_SEC;
  settings.checksum          = computeSettingsChecksum(settings);
}

void saveSettingsToEeprom() {
  settings.magic    = EEPROM_MAGIC_SIGNATURE;
  settings.checksum = computeSettingsChecksum(settings);
  EEPROM.put(EEPROM_SETTINGS_ADDR, settings);
}

void loadSettingsFromEeprom() {
  SmartGuardSettings stored;
  EEPROM.get(EEPROM_SETTINGS_ADDR, stored);
  if (stored.magic == EEPROM_MAGIC_SIGNATURE &&
      stored.checksum == computeSettingsChecksum(stored) &&
      stored.logIntervalSec >= MIN_LOG_INTERVAL_SEC &&
      stored.logIntervalSec <= MAX_LOG_INTERVAL_SEC) {
    settings = stored;
  } else {
    loadDefaultSettings();
    saveSettingsToEeprom();
  }
}

/* ============================================================================
 * ACTUATOR DRIVERS (RELAY J4, BUZZER J3, RGB LED D1)
 * ============================================================================ */

void applyRelay(bool on) {
  relayOn = on;
  pinMode(PIN_RELAY, OUTPUT);
#if RELAY_ACTIVE_LOW == 1
  digitalWrite(PIN_RELAY, on ? LOW : HIGH);
#else
  digitalWrite(PIN_RELAY, on ? HIGH : LOW);
#endif
}

void applyBuzzer(bool on) {
  buzzerOn = on;
#if BUZZER_ACTIVE_LOW == 1
  digitalWrite(PIN_BUZZER, on ? LOW : HIGH);
#else
  digitalWrite(PIN_BUZZER, on ? HIGH : LOW);
#endif
}

void applyRgbLed(LedColor color, uint8_t brightnessPct) {
  ledColor      = color;
  ledBrightness = (brightnessPct > 100) ? 100 : brightnessPct;
  uint8_t pwm   = (uint8_t)(((uint16_t)ledBrightness * 255U) / 100U);

  switch (color) {
    case LED_RED:
      analogWrite(PIN_LED_RED, pwm);
      analogWrite(PIN_LED_GREEN, 0);
      digitalWrite(PIN_LED_BLUE, LOW);
      break;
    case LED_GREEN:
      analogWrite(PIN_LED_RED, 0);
      analogWrite(PIN_LED_GREEN, pwm);
      digitalWrite(PIN_LED_BLUE, LOW);
      break;
    case LED_BLUE:
      analogWrite(PIN_LED_RED, 0);
      analogWrite(PIN_LED_GREEN, 0);
      digitalWrite(PIN_LED_BLUE, (ledBrightness > 0) ? HIGH : LOW);
      break;
    case LED_YELLOW:
      analogWrite(PIN_LED_RED, pwm);
      analogWrite(PIN_LED_GREEN, pwm);
      digitalWrite(PIN_LED_BLUE, LOW);
      break;
    case LED_OFF:
    default:
      analogWrite(PIN_LED_RED, 0);
      analogWrite(PIN_LED_GREEN, 0);
      digitalWrite(PIN_LED_BLUE, LOW);
      break;
  }
}

void startBuzzerBeepTest() {
  beepRemainingSteps = 6;
  beepOutputHigh     = true;
  beepFlashRyg       = false;
  beepLastStepMs     = millis();
  applyBuzzer(true);
}

void startStartupRygBeepSequence() {
  // Non-blocking 3-beep sequence synced with RGB flash: Red -> Yellow -> Green
  beepRemainingSteps = 6;
  beepOutputHigh     = true;
  beepFlashRyg       = true;
  beepLastStepMs     = millis();
  applyRgbLed(LED_RED, 100);
  applyBuzzer(true);
}

void updateNonBlockingBuzzerPattern() {
  if (beepRemainingSteps == 0) return;

  uint32_t now = millis();
  if (now - beepLastStepMs >= 150UL) {
    beepLastStepMs = now;
    beepRemainingSteps--;
    if (beepRemainingSteps == 0) {
      beepOutputHigh = false;
      applyBuzzer(false);
      if (beepFlashRyg) {
        beepFlashRyg = false;
        if (currentMode == MODE_MAINTENANCE) {
          applyRgbLed(LED_BLUE, 100);
        } else if (safetyState == SAFETY_TRIPPED) {
          applyRgbLed(LED_RED, 100);
        } else {
          applyRgbLed(LED_GREEN, 100);
        }
      }
    } else {
      beepOutputHigh = !beepOutputHigh;
      applyBuzzer(beepOutputHigh);
      if (beepFlashRyg) {
        if (!beepOutputHigh) {
          applyRgbLed(LED_OFF, 0);
        } else if (beepRemainingSteps == 4) {
          applyRgbLed(LED_YELLOW, 100); // Beep 2: Yellow
        } else if (beepRemainingSteps == 2) {
          applyRgbLed(LED_GREEN, 100);  // Beep 3: Green
        }
      }
    }
  }
}

/* ============================================================================
 * MODE TRANSITION & LOW-POWER SLEEP (POWER-DOWN WITH BOD DISABLED)
 * ============================================================================ */

void attachAwakeInterrupts() {
  attachInterrupt(digitalPinToInterrupt(PIN_SW_MODE), isrModeButton, FALLING);
#if HARDWARE_REV_DUAL_INT == 1
  attachInterrupt(digitalPinToInterrupt(PIN_ESP_WAKE_INT), isrEspWake, FALLING);
#endif
}

void switchToMode(SystemMode nextMode, const char* source, bool notifyEsp) {
  currentMode = nextMode;

  if (nextMode == MODE_AUTO) {
    sensors.powerOn();
    if (safetyState != SAFETY_TRIPPED) {
      applyRgbLed(LED_GREEN, 100);
      applyBuzzer(false);
    } else {
      applyRgbLed(LED_RED, 100);
    }
    lastLiveTelemetryMs = 0;
  } else if (nextMode == MODE_MAINTENANCE) {
    sensors.powerOn();
    beepRemainingSteps = 0;
    applyBuzzer(false);
    applyRgbLed(LED_BLUE, 100);
  } else if (nextMode == MODE_SLEEP) {
    strncpy(pendingSleepTrigger, source ? source : "HARDWARE", sizeof(pendingSleepTrigger) - 1);
    pendingSleepTrigger[sizeof(pendingSleepTrigger) - 1] = '\0';
  }

#if UNO_SERIAL_DEBUG == 1
  Serial.print(F("[MODE] -> "));
  Serial.print(SmartGuardComm::modeToStr(nextMode));
  Serial.print(F(" (src="));
  Serial.print(source ? source : "SYS");
  Serial.println(')');
#endif

  if (notifyEsp && nextMode != MODE_SLEEP) {
    comm.sendModeEvent(nextMode, source);
  }
}

void enterPowerDownSleep() {
#if UNO_SERIAL_DEBUG == 1
  Serial.println(F("[SLEEP] Cutting sensors/actuators & entering SLEEP_MODE_PWR_DOWN (BOD disabled)..."));
  Serial.flush();
#endif

  comm.sendSleepEvent(true, pendingSleepTrigger);
  delay(25); // <= 50 ms allowed by rubric; flushes UART frame cleanly

  sensors.powerOff();
  beepRemainingSteps = 0;
  applyBuzzer(false);
  applyRgbLed(LED_OFF, 0);
  applyRelay(false);

  // Disable ADC (~230 uA saved)
  ADCSRA &= ~(1 << ADEN);

  isrButtonTriggered  = false;
  isrEspWakeTriggered = false;
  isSleepingNow       = true;

  detachInterrupt(digitalPinToInterrupt(PIN_SW_MODE));
#if HARDWARE_REV_DUAL_INT == 1
  detachInterrupt(digitalPinToInterrupt(PIN_ESP_WAKE_INT));
#endif

  EIFR = bit(INTF0) | bit(INTF1);

  attachInterrupt(digitalPinToInterrupt(PIN_SW_MODE), isrModeButton, LOW);
#if HARDWARE_REV_DUAL_INT == 1
  attachInterrupt(digitalPinToInterrupt(PIN_ESP_WAKE_INT), isrEspWake, LOW);
#endif

  // Textbook ATmega328P Power-Down Sleep with BOD disabled right before sleep_cpu()
  set_sleep_mode(SLEEP_MODE_PWR_DOWN);
  noInterrupts();
  sleep_enable();
  sleep_bod_disable(); // MUST be called immediately before sleep_cpu()!
  interrupts();
  sleep_cpu();         // CPU halts here until hardware interrupt fires!

  // ---- WOKE UP VIA HARDWARE INTERRUPT ----
  sleep_disable();
  isSleepingNow = false;

  ADCSRA |= (1 << ADEN);
  attachAwakeInterrupts();

  const char* wakeSource = isrEspWakeTriggered ? "WEB_INTERRUPT" : "BUTTON_INTERRUPT";
  isrButtonTriggered     = false;
  isrEspWakeTriggered    = false;
  lastButtonHandledMs    = millis();

  currentMode = MODE_AUTO;
  sensors.powerOn();
  if (safetyState != SAFETY_TRIPPED) {
    applyRelay(true);
    applyRgbLed(LED_GREEN, 100);
  } else {
    applyRgbLed(LED_RED, 100);
  }
  lastLiveTelemetryMs = 0;
  protectionReadyMs   = millis() + 3000UL;
  faultConfirmCount   = 0;

  comm.sendSleepEvent(false, wakeSource);
  startStartupRygBeepSequence(); // 3 non-blocking beeps + R-Y-G flash on wake

#if UNO_SERIAL_DEBUG == 1
  Serial.print(F("[WAKE] Resumed AUTO mode via "));
  Serial.println(wakeSource);
#endif
}

/* ============================================================================
 * AUTONOMOUS PROTECTION LOGIC (RUNS ONLY IN MODE_AUTO)
 * ============================================================================ */

void evaluateAutoProtection() {
  const SensorReadings& r = sensors.getReadings();
  uint32_t now = millis();

  if (r.validSample && (int32_t)(now - protectionReadyMs) >= 0 && r.lastUpdateMs != lastEvalSampleMs) {
    lastEvalSampleMs = r.lastUpdateMs;

    bool criticalFault = false;
    bool warningActive = false;

    // J5_5 (ZMPT101B) is wired downstream of J4_4 (Relay) in SmartGuard.kicad_sch,
    // so only evaluate undervoltage while relayOn == true.
    if (r.voltageV >= settings.overVoltageV) {
      criticalFault = true;
    } else if (relayOn && r.voltageV >= 60.0f && r.voltageV <= settings.underVoltageV) {
      criticalFault = true;
    } else if (r.currentA >= settings.overCurrentA) {
      criticalFault = true;
    } else if (r.tempC >= settings.overTempC) {
      criticalFault = true;
    }

    if (!criticalFault) {
      faultConfirmCount = 0;
      if (r.voltageV >= settings.warnOverVoltageV ||
          (relayOn && r.voltageV >= 60.0f && r.voltageV <= settings.warnUnderVoltageV) ||
          r.currentA >= (settings.overCurrentA * 0.8f) ||
          r.tempC >= settings.warnTempC) {
        warningActive = true;
      }
    } else {
      if (faultConfirmCount < 3) faultConfirmCount++;
    }

    if (faultConfirmCount >= 3) {
      safetyState = SAFETY_TRIPPED;
      applyRelay(false);
    } else if (safetyState != SAFETY_TRIPPED) {
      safetyState = warningActive ? SAFETY_WARNING : SAFETY_NORMAL;
    }
  }

  if (safetyState == SAFETY_TRIPPED) {
    if (now - lastBlinkMs >= 300UL) {
      lastBlinkMs = now;
      blinkPhase  = !blinkPhase;
      applyRgbLed(blinkPhase ? LED_RED : LED_OFF, 100);
      applyBuzzer(blinkPhase);
    }
  } else if (safetyState == SAFETY_WARNING) {
    if (now - lastBlinkMs >= 1000UL) {
      lastBlinkMs = now;
      blinkPhase  = !blinkPhase;
      applyRgbLed(LED_YELLOW, 100);
      applyBuzzer(blinkPhase);
    }
  } else {
    if (beepRemainingSteps == 0) {
      if (ledColor != LED_GREEN) applyRgbLed(LED_GREEN, 100);
      if (buzzerOn) applyBuzzer(false);
    }
  }
}

/* ============================================================================
 * ESP-01 COMMAND & CONFIG HANDLERS
 * ============================================================================ */

void handleIncomingCommand(const IncomingCommand& cmd) {
  bool accepted = true;
  const __FlashStringHelper* msg = F("Executed");

  if (strcmp_P(cmd.command, PSTR("SET_MODE_AUTO")) == 0) {
    switchToMode(MODE_AUTO, "WEB", false);
    msg = F("AUTO mode active");
  } else if (strcmp_P(cmd.command, PSTR("SET_MODE_MAINTENANCE")) == 0) {
    switchToMode(MODE_MAINTENANCE, "WEB", false);
    msg = F("MAINTENANCE active");
  } else if (strcmp_P(cmd.command, PSTR("SLEEP_CMD")) == 0) {
    comm.sendCommandAck(
      cmd.cmdId, true, MODE_SLEEP, false, false, LED_OFF, 0, true, safetyState,
      F("Entering PWR_DOWN (BOD off)")
    );
    switchToMode(MODE_SLEEP, "WEB", false);
    return;
  } else if (strcmp_P(cmd.command, PSTR("WAKE_CMD")) == 0) {
    switchToMode(MODE_AUTO, "WEB", false);
    startStartupRygBeepSequence(); // 3 non-blocking beeps + R-Y-G flash on wake
    msg = F("Woke to AUTO");
  } else if (strcmp_P(cmd.command, PSTR("TURN_ON")) == 0) {
    if (currentMode == MODE_MAINTENANCE || safetyState == SAFETY_NORMAL) {
      applyRelay(true);
      msg = F("Relay ON");
    } else {
      accepted = false;
      msg = F("Blocked: unsafe state");
    }
  } else if (strcmp_P(cmd.command, PSTR("TURN_OFF")) == 0) {
    applyRelay(false);
    msg = F("Relay OFF");
  } else if (strcmp_P(cmd.command, PSTR("RESET_TRIP")) == 0) {
    safetyState = SAFETY_NORMAL;
    faultConfirmCount = 0;
    applyBuzzer(false);
    applyRgbLed(currentMode == MODE_MAINTENANCE ? LED_BLUE : LED_GREEN, 100);
    msg = F("Trip cleared");
  } else if (strcmp_P(cmd.command, PSTR("READ_SENSORS")) == 0) {
    sensors.triggerImmediateRead();
    strncpy(pendingSensorCheckId, cmd.cmdId, sizeof(pendingSensorCheckId) - 1);
    pendingSensorCheckId[sizeof(pendingSensorCheckId) - 1] = '\0';
    pendingSensorCheck     = true;
    sensorCheckRequestedMs = millis();
    return;
  } else if (strcmp_P(cmd.command, PSTR("TEST_BUZZER_ON")) == 0) {
    beepRemainingSteps = 0;
    applyBuzzer(true);
    msg = F("Buzzer ON");
  } else if (strcmp_P(cmd.command, PSTR("TEST_BUZZER_OFF")) == 0) {
    beepRemainingSteps = 0;
    applyBuzzer(false);
    msg = F("Buzzer OFF");
  } else if (strcmp_P(cmd.command, PSTR("TEST_BUZZER_BEEP")) == 0) {
    startBuzzerBeepTest();
    msg = F("Buzzer 3x beep");
  } else if (strcmp_P(cmd.command, PSTR("TEST_LED_OFF")) == 0) {
    applyRgbLed(LED_OFF, 0);
    msg = F("LED OFF");
  } else if (strcmp_P(cmd.command, PSTR("TEST_LED_RED")) == 0) {
    applyRgbLed(LED_RED, ledBrightness > 0 ? ledBrightness : 100);
    msg = F("LED Red");
  } else if (strcmp_P(cmd.command, PSTR("TEST_LED_GREEN")) == 0) {
    applyRgbLed(LED_GREEN, ledBrightness > 0 ? ledBrightness : 100);
    msg = F("LED Green");
  } else if (strcmp_P(cmd.command, PSTR("TEST_LED_BLUE")) == 0) {
    applyRgbLed(LED_BLUE, ledBrightness > 0 ? ledBrightness : 100);
    msg = F("LED Blue");
  } else if (strcmp_P(cmd.command, PSTR("TEST_LED_YELLOW")) == 0) {
    applyRgbLed(LED_YELLOW, ledBrightness > 0 ? ledBrightness : 100);
    msg = F("LED Yellow");
  } else if (strcmp_P(cmd.command, PSTR("TEST_LED_PWM")) == 0) {
    int pct = atoi(cmd.value);
    if (pct < 0) pct = 0;
    if (pct > 100) pct = 100;
    LedColor target = (ledColor == LED_OFF && pct > 0) ? LED_GREEN : ledColor;
    applyRgbLed(target, (uint8_t)pct);
    msg = F("LED PWM set");
  } else if (strcmp_P(cmd.command, PSTR("SET_LOG_INTERVAL")) == 0) {
    uint16_t sec = (uint16_t)atoi(cmd.value);
    if (sec >= MIN_LOG_INTERVAL_SEC && sec <= MAX_LOG_INTERVAL_SEC) {
      settings.logIntervalSec = sec;
      saveSettingsToEeprom();
      msg = F("Log interval saved");
    } else {
      accepted = false;
      msg = F("Range 180-300s");
    }
  } else {
    accepted = false;
    msg = F("Unknown cmd");
  }

  comm.sendCommandAck(
    cmd.cmdId, accepted, currentMode, relayOn, buzzerOn,
    ledColor, ledBrightness, false, safetyState, msg
  );
}

void handleIncomingConfig(const IncomingConfig& cfg) {
  if (cfg.overVoltageV >= 220.0f && cfg.overVoltageV <= 280.0f) {
    settings.overVoltageV = cfg.overVoltageV;
  }
  if (cfg.underVoltageV >= 150.0f && cfg.underVoltageV <= 215.0f) {
    settings.underVoltageV = cfg.underVoltageV;
  }
  if (cfg.overCurrentA >= 1.0f && cfg.overCurrentA <= 30.0f) {
    settings.overCurrentA = cfg.overCurrentA;
  }
  if (cfg.overTempC >= 35.0f && cfg.overTempC <= 95.0f) {
    settings.overTempC = cfg.overTempC;
  }
  if (cfg.logIntervalSec >= MIN_LOG_INTERVAL_SEC &&
      cfg.logIntervalSec <= MAX_LOG_INTERVAL_SEC) {
    settings.logIntervalSec = cfg.logIntervalSec;
  }
  saveSettingsToEeprom();
}

/* ============================================================================
 * ARDUINO UNO USB SERIAL MONITOR INTERACTIVE TEST CONSOLE
 * ============================================================================ */

#if UNO_SERIAL_DEBUG == 1
void printDebugStatus() {
  const SensorReadings& r = sensors.getReadings();
  Serial.print(F("[STATUS] Mode="));
  Serial.print(SmartGuardComm::modeToStr(currentMode));
  Serial.print(F(" Safety="));
  Serial.print(SmartGuardComm::safetyToStr(safetyState));
  Serial.print(F(" | V="));
  Serial.print(r.voltageV, 1);
  Serial.print(F("V I="));
  Serial.print(r.currentA, 3);
  Serial.print(F("A P="));
  Serial.print(r.powerW, 1);
  Serial.print(F("W T="));
  Serial.print(r.tempC, 1);
  Serial.print(F("C | Relay="));
  Serial.print(relayOn ? F("ON") : F("OFF"));
  Serial.print(F(" Buzz="));
  Serial.print(buzzerOn ? F("ON") : F("OFF"));
  Serial.print(F(" LED="));
  Serial.print(SmartGuardComm::ledToStr(ledColor));
  Serial.print(F(" SensPwr="));
  Serial.println(r.sensorsPowered ? F("ON") : F("OFF"));
}

void pollUsbDebugConsole() {
  if (!Serial.available()) return;
  char key = (char)Serial.read();
  if (key == '\r' || key == '\n' || key == ' ') return;

  switch (key) {
    case 'a': case 'A':
      switchToMode(MODE_AUTO, "USB", true);
      break;
    case 'm': case 'M':
      switchToMode(MODE_MAINTENANCE, "USB", true);
      break;
    case 's': case 'S':
      switchToMode(MODE_SLEEP, "USB", true);
      break;
    case 'r': case 'R':
      applyRelay(!relayOn);
      Serial.print(F("[TEST] Relay -> "));
      Serial.println(relayOn ? F("ON") : F("OFF"));
      break;
    case 'b': case 'B':
      startBuzzerBeepTest();
      Serial.println(F("[TEST] Buzzer 3x beep started"));
      break;
    case 'l': case 'L': {
      LedColor next = (LedColor)(((uint8_t)ledColor + 1) % 5);
      applyRgbLed(next, 100);
      Serial.print(F("[TEST] RGB LED -> "));
      Serial.println(SmartGuardComm::ledToStr(next));
      break;
    }
    case 'c': case 'C':
      sensors.triggerImmediateRead();
      printDebugStatus();
      break;
    case 'h': case 'H':
    default:
      Serial.println(F("Commands: [a]UTO [m]AINT [s]LEEP [r]elay [b]uzzer [l]ed [c]heck"));
      break;
  }
}
#endif

/* ============================================================================
 * SETUP
 * ============================================================================ */

void setup() {
  wdt_disable();

#if UNO_SERIAL_DEBUG == 1
  Serial.begin(USB_DEBUG_BAUD);
  Serial.println(F("\n=== SmartGuard Arduino Uno R3 Booting ==="));
  Serial.println(F("USB Test Keys: [a]UTO [m]AINT [s]LEEP [r]elay [b]uzzer [l]ed [c]heck"));
#endif

  disableUnusedPins();
  loadSettingsFromEeprom();

  pinMode(PIN_RELAY, OUTPUT);
  pinMode(PIN_BUZZER, OUTPUT);
  pinMode(PIN_LED_RED, OUTPUT);
  pinMode(PIN_LED_GREEN, OUTPUT);
  pinMode(PIN_LED_BLUE, OUTPUT);

  applyRelay(true);
  applyBuzzer(false);
  applyRgbLed(LED_GREEN, 100);

  pinMode(PIN_SW_MODE, INPUT_PULLUP);
#if HARDWARE_REV_DUAL_INT == 1
  pinMode(PIN_ESP_WAKE_INT, INPUT_PULLUP);
#endif
  attachAwakeInterrupts();

  sensors.begin(settings.zmptScale, settings.acsSensitivityMvA);
  sensors.powerOn();
#if UNO_SERIAL_DEBUG == 1
  comm.begin(ESP_UART_BAUD, &Serial);
#else
  comm.begin(ESP_UART_BAUD, NULL);
#endif

  lastLiveTelemetryMs = millis();
  lastDbLogMs         = millis();
  protectionReadyMs   = millis() + 3000UL;
  faultConfirmCount   = 0;

  // 3 non-blocking startup beeps synced with R-Y-G RGB flash
  startStartupRygBeepSequence();

#if UNO_SERIAL_DEBUG == 1
  Serial.println(F("[SmartGuard Uno] Ready in AUTO mode."));
#endif
}

/* ============================================================================
 * MAIN NON-BLOCKING LOOP — switch-case OVER enum SystemMode
 * ============================================================================ */

void loop() {
  uint32_t now = millis();

#if UNO_SERIAL_DEBUG == 1
  pollUsbDebugConsole();
#endif

  // 1. Handle physical SW1 hardware interrupt mode cycling (debounced via millis)
  if (isrButtonTriggered) {
    isrButtonTriggered = false;
    if (now - lastButtonHandledMs >= BUTTON_DEBOUNCE_MS) {
      lastButtonHandledMs = now;
      if (currentMode == MODE_AUTO) {
        switchToMode(MODE_MAINTENANCE, "BUTTON", true);
      } else if (currentMode == MODE_MAINTENANCE) {
        switchToMode(MODE_SLEEP, "BUTTON", true);
      } else {
        switchToMode(MODE_AUTO, "BUTTON", true);
      }
    }
  }

  if (isrEspWakeTriggered) {
    isrEspWakeTriggered = false;
  }

  // 2. Non-blocking UART poll from ESP-01
  comm.poll();

  if (comm.hasConfigUpdate()) {
    IncomingConfig cfg;
    if (comm.readConfigUpdate(cfg)) {
      handleIncomingConfig(cfg);
    }
  }

  if (comm.hasCommand()) {
    IncomingCommand cmd;
    if (comm.readCommand(cmd)) {
      handleIncomingCommand(cmd);
    }
  }

  // 3. Non-blocking buzzer test pattern & deferred sensor check
  updateNonBlockingBuzzerPattern();

  if (pendingSensorCheck && currentMode != MODE_SLEEP &&
      !comm.isBusy() && (now - sensorCheckRequestedMs >= 950UL)) {
    pendingSensorCheck = false;
    comm.sendSensorCheckAck(
      pendingSensorCheckId,
      sensors.getReadings(),
      currentMode,
      relayOn,
      buzzerOn,
      ledColor,
      ledBrightness,
      safetyState
    );
  }

  // 4. Operating Mode State Machine (switch-case + enum)
  switch (currentMode) {
    case MODE_AUTO: {
      if (!comm.isBusy()) {
        sensors.update();
      }
      evaluateAutoProtection();

      uint32_t logIntervalMs = (uint32_t)settings.logIntervalSec * 1000UL;
      bool dueForDbLog       = (now - lastDbLogMs >= logIntervalMs);
      bool dueForLivePush    = (lastLiveTelemetryMs == 0) ||
                               (now - lastLiveTelemetryMs >= LIVE_TELEMETRY_INTERVAL_MS);

      if ((dueForDbLog || dueForLivePush) &&
          sensors.getReadings().validSample &&
          !comm.isBusy() &&
          comm.isWifiConnected()) {
        if (dueForDbLog) {
          lastDbLogMs = now;
        }
        lastLiveTelemetryMs = now;

        comm.sendTelemetry(
          sensors.getReadings(),
          relayOn,
          buzzerOn,
          ledColor,
          ledBrightness,
          currentMode,
          safetyState,
          dueForDbLog,
          now / 1000UL
        );

#if UNO_SERIAL_DEBUG == 1
        printDebugStatus();
#endif
      }
      break;
    }

    case MODE_MAINTENANCE: {
      // Automatic protection & scheduled DB logging paused in MAINTENANCE
      if (!comm.isBusy()) {
        sensors.update();
      }
      break;
    }

    case MODE_SLEEP: {
      enterPowerDownSleep();
      break;
    }
  }
}
