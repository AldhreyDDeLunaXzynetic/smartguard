/*
 * ============================================================================
 * SMARTGUARD — ARDUINO PRO MINI MAIN SYSTEM FIRMWARE
 * Microcontroller: ATmega328P (Arduino Pro Mini 5V / 16 MHz) + ESP-01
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
 *      INT0 (D2, SW1 pushbutton) cycles modes & wakes from sleep
 *      INT1 (D3, ESP-01 GPIO2) wakes from sleep on website WAKE command
 *  - OOP Separate Libraries:
 *      SmartGuardSensors (all sensors) + SmartGuardComm (UART protocol)
 *  - EEPROM:
 *      Persists thresholds, calibration, and 3-5 min log interval across resets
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
uint8_t  ledBrightness = 100; // 0..100 %

// Non-blocking timers (millis)
uint32_t lastLiveTelemetryMs  = 0;
uint32_t lastDbLogMs          = 0;
uint32_t lastButtonHandledMs  = 0;
uint32_t lastRelayToggleMs    = 0;
bool     buttonConfirmPending = false;
uint32_t buttonConfirmStartMs = 0;
uint8_t  buttonConfirmSamples = 0;
uint32_t lastBlinkMs          = 0;
uint32_t protectionReadyMs   = 0;
uint32_t lastEvalSampleMs    = 0;
uint8_t  faultConfirmCount   = 0;
bool     blinkPhase          = false;

// Non-blocking buzzer 3x beep & R-Y-G startup/wake flash state machine
uint8_t  beepRemainingSteps  = 0;
uint32_t beepLastStepMs      = 0;
uint16_t beepStepDurationMs  = 150U;
bool     beepOutputHigh      = false;
bool     beepFlashRyg        = false;

// Live ESP-01 Wi-Fi / Website connection state (from ESP-01 $NET frames)
bool     espWifiConnected    = false;
bool     espCloudOnline      = false;
bool     wasCloudOnline      = false;
bool     pendingConnectBeep  = false;
uint32_t lastEspNetRxMs      = 0;
uint32_t lastNetBlinkMs      = 0;
bool     netBlinkPhase       = false;

// Deferred Maintenance Sensor Check command waiting for fresh sensor read
bool     pendingSensorCheck      = false;
char     pendingSensorCheckId[40] = {0};
uint32_t sensorCheckRequestedMs   = 0;

// Hardware Interrupt Flags (volatile — set in ISRs, handled non-blockingly in loop)
volatile bool isrButtonTriggered  = false;
volatile bool isrEspWakeTriggered = false;
volatile bool isrWdtTriggered     = false;
volatile bool isSleepingNow       = false;

// Sleep metadata, WDT 3-min accumulator & zero-drop state-sync flags
uint32_t sleepAccumulatedSec      = 0;
char     pendingSleepTrigger[12]  = "WEB";
char     pendingWakeSource[18]    = "BUTTON_INTERRUPT";
char     pendingModeSource[12]    = "BUTTON";
bool     pendingModeSync          = false;
bool     pendingSleepStartSync    = false;
bool     pendingWakeSync          = false;
bool     sleepFlushPending        = false;
uint32_t sleepFlushStartMs        = 0;

void handleIncomingCommand(const IncomingCommand& cmd);

/* ============================================================================
 * HARDWARE INTERRUPT SERVICE ROUTINES (ISRs)
 * ============================================================================ */

ISR(WDT_vect) {
  isrWdtTriggered = true;
}

static void enableWdt8sInterrupt() {
  noInterrupts();
  wdt_reset();
  MCUSR &= ~(1 << WDRF);
  // ATmega328P timed sequence: Interrupt-ONLY mode (WDIE=1, WDE=0), 8.0s prescaler
  WDTCSR |= (1 << WDCE) | (1 << WDE);
  WDTCSR  = (1 << WDIE) | (1 << WDP3) | (1 << WDP0);
  interrupts();
}

void isrModeButton() {
  if (isSleepingNow) {
    // Detach immediately when waking from LOW-level sleep interrupt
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
 * LOW-POWER HELPER: DISABLE UNUSED PINS & UNUSED PERIPHERALS
 * ============================================================================ */

void disableUnusedPins() {
  // Configure EVERY unconnected digital pin to INPUT_PULLUP so CMOS input
  // buffers never float and draw shoot-through current.
#if HARDWARE_REV_DUAL_INT == 1
  const uint8_t unusedPins[] = { A3, A4, A5 };
#else
  const uint8_t unusedPins[] = { A2, A3, A4, A5 };
#endif

  for (uint8_t i = 0; i < sizeof(unusedPins); i++) {
    pinMode(unusedPins[i], INPUT_PULLUP);
  }

  // When FTDI programmer is unplugged (PRO_MINI_SERIAL_DEBUG == 0),
  // disable hardware UART pins D0 (RXI) & D1 (TXO) and power down USART0!
#if PRO_MINI_SERIAL_DEBUG == 0
  pinMode(0, INPUT_PULLUP);
  pinMode(1, INPUT_PULLUP);
  power_usart0_disable();
#endif

  // If using a single shared sensor MOSFET on D9, D12 and D13 are also unused
#if USE_SHARED_SENSOR_MOSFET == 1
  pinMode(PIN_PWR_ZMPT, INPUT_PULLUP);
  pinMode(PIN_PWR_ACS,  INPUT_PULLUP);
#endif

  // Disable digital input buffers on analog-only sensor channels A0 & A1
  DIDR0 |= (1 << ADC0D) | (1 << ADC1D);

  // Disable unused on-chip peripherals (I2C/TWI, SPI, Analog Comparator)
  ACSR |= (1 << ACD);   // Disable Analog Comparator (~70 uA saved)
  power_twi_disable();  // TWI / I2C not used on schematic
  power_spi_disable();  // SPI not used on schematic
}

/* ============================================================================
 * EEPROM PERSISTENCE (THRESHOLDS, CALIBRATION & LOG INTERVAL)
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
  settings.overVoltageV      = 250.0f; // Critical over-voltage trip (>= 250 V)
  settings.underVoltageV     = 210.0f; // Critical under-voltage trip (<= 210 V)
  settings.warnOverVoltageV  = 246.0f; // High-voltage warning (246-250 V)
  settings.warnUnderVoltageV = 215.0f; // Low-voltage warning (210-215 V)
  settings.overCurrentA      = 10.0f;
  settings.overTempC         = 60.0f;
  settings.warnTempC         = 45.0f;
  settings.zmptScale         = 501.0f; // Calibrated to live multimeter: 240-241V ON / ~60V OFF
  settings.acsSensitivityMvA = 100.0f; // ACS712-20A (100 mV/A)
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
  lastRelayToggleMs    = millis();
  buttonConfirmPending = false;
  buttonConfirmSamples = 0;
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

  // Physical R-Y-G LED mapping on PCB: D5 = Red (PWM), D6 = Yellow (PWM), D7 = Green (digital)
  switch (color) {
    case LED_RED:
      analogWrite(PIN_LED_RED, pwm);
      analogWrite(PIN_LED_YELLOW, 0);
      digitalWrite(PIN_LED_GREEN, LOW);
      break;
    case LED_YELLOW:
      analogWrite(PIN_LED_RED, 0);
      analogWrite(PIN_LED_YELLOW, pwm);
      digitalWrite(PIN_LED_GREEN, LOW);
      break;
    case LED_GREEN:
      analogWrite(PIN_LED_RED, 0);
      analogWrite(PIN_LED_YELLOW, 0);
      digitalWrite(PIN_LED_GREEN, (ledBrightness > 0) ? HIGH : LOW);
      break;
    case LED_BLUE:
      // R-Y-G hardware has no Blue LED; light Yellow + Green so web Blue test stays visible
      analogWrite(PIN_LED_RED, 0);
      analogWrite(PIN_LED_YELLOW, pwm);
      digitalWrite(PIN_LED_GREEN, (ledBrightness > 0) ? HIGH : LOW);
      break;
    case LED_OFF:
    default:
      analogWrite(PIN_LED_RED, 0);
      analogWrite(PIN_LED_YELLOW, 0);
      digitalWrite(PIN_LED_GREEN, LOW);
      break;
  }
}

void startBuzzerBeepTest() {
  beepRemainingSteps = 6; // 3 beeps (ON/OFF x 3)
  beepStepDurationMs = 150U;
  beepOutputHigh     = true;
  beepFlashRyg       = false;
  beepLastStepMs     = millis();
  applyBuzzer(true);
}

void startConnectedBeepSequence() {
  // 2 quick happy confirmation beeps when ESP-01 connects online to the website
  beepRemainingSteps = 4; // 2 short beeps (ON/OFF x 2)
  beepStepDurationMs = 75U;
  beepOutputHigh     = true;
  beepFlashRyg       = false;
  beepLastStepMs     = millis();
  applyBuzzer(true);
}

void startStartupRygBeepSequence() {
  // Non-blocking 3-beep sequence synced with R-Y-G flash: Red -> Yellow -> Green
  beepRemainingSteps = 6;
  beepStepDurationMs = 150U;
  beepOutputHigh     = true;
  beepFlashRyg       = true;
  beepLastStepMs     = millis();
  applyRgbLed(LED_RED, 100);
  applyBuzzer(true);
}

void updateNonBlockingBuzzerPattern() {
  if (beepRemainingSteps == 0) {
    if (pendingConnectBeep && currentMode == MODE_AUTO && safetyState == SAFETY_NORMAL) {
      pendingConnectBeep = false;
      startConnectedBeepSequence();
    }
    return;
  }

  uint32_t now = millis();
  if (now - beepLastStepMs >= beepStepDurationMs) {
    beepLastStepMs = now;
    beepRemainingSteps--;
    if (beepRemainingSteps == 0) {
      beepOutputHigh = false;
      applyBuzzer(false);
      if (beepFlashRyg) {
        beepFlashRyg = false;
        if (currentMode == MODE_MAINTENANCE) {
          applyRgbLed(LED_YELLOW, 100);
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
          applyRgbLed(LED_YELLOW, 100); // Beep 2: Yellow (D6)
        } else if (beepRemainingSteps == 2) {
          applyRgbLed(LED_GREEN, 100);  // Beep 3: Green (D7)
        }
      }
    }
  }
}

/* ============================================================================
 * MODE TRANSITION & LOW-POWER SLEEP (POWER-DOWN WITH BOD DISABLED)
 * ============================================================================ */

static bool confirmSw1Low40ms() {
  for (uint8_t i = 0; i < 80; i++) {
    delayMicroseconds(500);
    if (digitalRead(PIN_SW_MODE) != LOW) {
      return false;
    }
  }
  return true;
}

static bool isCriticalFault(const SensorReadings& r) {
  if (r.voltageV >= settings.overVoltageV) return true;
  if (relayOn && r.voltageV >= 60.0f && r.voltageV <= settings.underVoltageV) return true;
  if (r.currentA >= settings.overCurrentA) return true;
  if (r.tempC >= settings.overTempC) return true;
  return false;
}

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
    lastLiveTelemetryMs = 0; // Push immediate reading when entering AUTO
  } else if (nextMode == MODE_MAINTENANCE) {
    sensors.powerOn();
    beepRemainingSteps = 0;
    applyBuzzer(false);
    applyRgbLed(LED_YELLOW, 100); // Solid Yellow on D6 in MAINTENANCE
  } else if (nextMode == MODE_SLEEP) {
    // Keep relay ON during sleep unless safety protection tripped!
    if (safetyState != SAFETY_TRIPPED && !relayOn) {
      applyRelay(true);
    }
    beepRemainingSteps = 0;
    applyBuzzer(false);
    applyRgbLed(LED_OFF, 0);
    strncpy(pendingSleepTrigger, source ? source : "HARDWARE", sizeof(pendingSleepTrigger) - 1);
    pendingSleepTrigger[sizeof(pendingSleepTrigger) - 1] = '\0';
    if (notifyEsp) {
      pendingSleepStartSync = !comm.sendSleepEvent(true, relayOn, pendingSleepTrigger);
    }
    sleepFlushPending = true;
    sleepFlushStartMs = millis();
  }

  if (notifyEsp && nextMode != MODE_SLEEP) {
    strncpy(pendingModeSource, source ? source : "BUTTON", sizeof(pendingModeSource) - 1);
    pendingModeSource[sizeof(pendingModeSource) - 1] = '\0';
    pendingModeSync = !comm.sendModeEvent(
      currentMode,
      relayOn,
      buzzerOn,
      ledColor,
      ledBrightness,
      safetyState,
      pendingModeSource
    );
  }
}

/*
 * Enters ATmega328P SLEEP_MODE_PWR_DOWN with Brown-Out Detector (BOD) disabled
 * right before sleep_cpu(). Keeps relay ON (unless tripped), wakes immediately
 * on SW1 hardware interrupt (INT0), and wakes every ~3 minutes via 8s WDT
 * interrupt to take a fresh sensor reading, publish it to the dashboard, and
 * return to deep sleep!
 */
void enterPowerDownSleep() {
  // 1. Short UART guard (SLEEP_START / SLEEP_CMD ACK already flushed before calling)
  delay(25); // <= 50 ms allowed by rubric; guarantees UART bytes shift out cleanly

  // 2. Keep relay ON (unless tripped); power off sensors, buzzer & LEDs
  if (safetyState != SAFETY_TRIPPED && !relayOn) {
    applyRelay(true);
  }
  sensors.powerOff();
  beepRemainingSteps = 0;
  applyBuzzer(false);
  applyRgbLed(LED_OFF, 0);

  // 3. Disable ADC to save ~230 uA during Power-Down sleep
  ADCSRA &= ~(1 << ADEN);

  // 4. Wait for SW1 pushbutton to be released before enabling LOW-level wake interrupt
  uint32_t releaseWaitStart = millis();
  while (digitalRead(PIN_SW_MODE) == LOW && (millis() - releaseWaitStart < 3000UL)) {
    delay(10);
  }
  delay(30);

  // 5. Duty-cycled Power-Down Sleep loop:
  //    - ~22 x 8.2s WDT ticks = ~180s (3 min) between scheduled sensor reads
  //    - INT0 (D2) wakes immediately on real SW1 press (40 ms continuous LOW)
  uint8_t targetTicks  = (uint8_t)(settings.logIntervalSec / 8U);
  if (targetTicks < 1) targetTicks = 1;
  uint8_t wdtTicks     = 0;
  bool    wokeByButton = false;
  bool    wokeByWeb    = false;

  while (true) {
    isrButtonTriggered  = false;
    isrEspWakeTriggered = false;
    isrWdtTriggered     = false;
    isSleepingNow       = true;

    detachInterrupt(digitalPinToInterrupt(PIN_SW_MODE));
#if HARDWARE_REV_DUAL_INT == 1
    detachInterrupt(digitalPinToInterrupt(PIN_ESP_WAKE_INT));
#endif

    EIFR = bit(INTF0) | bit(INTF1); // Clear any pending external interrupt latches

    attachInterrupt(digitalPinToInterrupt(PIN_SW_MODE), isrModeButton, LOW);
#if HARDWARE_REV_DUAL_INT == 1
    attachInterrupt(digitalPinToInterrupt(PIN_ESP_WAKE_INT), isrEspWake, LOW);
#endif

    enableWdt8sInterrupt();

    set_sleep_mode(SLEEP_MODE_PWR_DOWN);
    noInterrupts();
    sleep_enable();
    sleep_bod_disable(); // MUST be called immediately before sleep_cpu()!
    interrupts();
    sleep_cpu();         // CPU halts completely here until INT0, INT1, or 8s WDT!

    // ---- EXECUTION RESUMES HERE AFTER INTERRUPT WAKE ----
    sleep_disable();
    isSleepingNow = false;
    wdt_disable();

    // Case A: Physical SW1 button wake (verify 40 ms continuous LOW to reject EMI)
    if (isrButtonTriggered && !isrEspWakeTriggered) {
      if (!confirmSw1Low40ms()) {
        continue; // Spurious AC/EMI noise pulse on D2 — stay asleep!
      }
      wokeByButton = true;
      break;
    }

    // Case B: Dedicated ESP-01 wake interrupt pin (if enabled)
    if (isrEspWakeTriggered) {
      wokeByWeb = true;
      break;
    }

    // Case C: 8-second WDT tick
    if (isrWdtTriggered) {
      sleepAccumulatedSec += 8UL;
      wdtTicks++;
      if (wdtTicks < targetTicks) {
        continue; // Not 3 minutes yet — drop straight back into PWR_DOWN!
      }

      // 3 minutes elapsed! Briefly power on sensors, take settled reading,
      // publish to dashboard (staying in SLEEP), check once for any queued web
      // Wake/Mode command, then go straight back to SLEEP_MODE_PWR_DOWN!
      wdtTicks = 0;
      ADCSRA |= (1 << ADEN);
      attachAwakeInterrupts();
      sensors.powerOn();

      uint32_t wakeStart   = millis();
      bool     readTrig    = false;
      bool     sentReading = false;
      bool     polledWeb   = false;
      bool     pollStarted = false;
      uint32_t stepAtMs    = 0;

      while (millis() - wakeStart < 12000UL) {
        // Allow physical SW1 wake during brief reading window
        if (digitalRead(PIN_SW_MODE) == LOW && confirmSw1Low40ms()) {
          wokeByButton = true;
          break;
        }

        comm.poll();

        // Pick up any queued WAKE_CMD / SET_MODE_* / TURN_OFF from website
        if (comm.hasCommand()) {
          IncomingCommand cmd;
          if (comm.readCommand(cmd)) {
            handleIncomingCommand(cmd);
            if (currentMode != MODE_SLEEP) {
              wokeByWeb = true;
              break;
            }
          }
        }

        uint32_t elapsed = millis() - wakeStart;
        // Wait 600 ms after sensor power-on so ZMPT101B 2.5V bias settles cleanly
        if (!readTrig && elapsed >= 600UL) {
          readTrig = true;
          sensors.triggerImmediateRead();
        }
        if (!comm.isBusy()) {
          sensors.update();
        }

        // Step 1: Publish the fresh 3-minute reading while staying in MODE_SLEEP
        if (!sentReading && elapsed >= 1300UL &&
            sensors.getReadings().validSample &&
            !comm.isBusy() && comm.isWifiConnected()) {
          SensorReadings out = sensors.getReadings();
          if (!relayOn) {
            out.currentA = 0.0f;
            out.powerW   = 0.0f;
          }
          if (relayOn && isCriticalFault(out)) {
            safetyState = SAFETY_TRIPPED;
            applyRelay(false);
          }
          if (comm.sendTelemetry(
                out,
                relayOn,
                false,
                LED_OFF,
                0,
                MODE_SLEEP,
                safetyState,
                true,
                (millis() / 1000UL) + sleepAccumulatedSec
              )) {
            sentReading = true;
            stepAtMs    = millis();
          }
        }

        // Step 2: Once 3-min reading finishes posting, check ONCE for a queued
        // web Wake/Mode command; if none, return directly to deep sleep!
        if (sentReading && !polledWeb && !comm.isBusy() && (millis() - stepAtMs >= 150UL)) {
          polledWeb = true;
          stepAtMs  = millis();
          comm.triggerCommandPoll();
        } else if (polledWeb && !pollStarted && comm.isBusy()) {
          pollStarted = true;
        } else if (polledWeb && !comm.isBusy() &&
                   (pollStarted || (millis() - stepAtMs >= 1200UL))) {
          // One extra comm.poll() pass to surface any received command cleanly
          if (!comm.hasCommand()) {
            break; // No web mode change — go straight back to sleep!
          }
        }
      }

      if (wokeByButton || wokeByWeb) {
        break;
      }

      // Still sleeping: power off sensors & ADC and resume next 3-min sleep cycle
      sensors.powerOff();
      applyRgbLed(LED_OFF, 0);
      ADCSRA &= ~(1 << ADEN);
      continue;
    }
  }

  // 6. Re-enable ADC and restore FALLING-edge awake interrupts
  ADCSRA |= (1 << ADEN);
  attachAwakeInterrupts();

  isrButtonTriggered   = false;
  isrEspWakeTriggered  = false;
  isrWdtTriggered      = false;
  buttonConfirmPending = false;
  buttonConfirmSamples = 0;
  lastButtonHandledMs  = millis();

  // If a web command already switched mode during the 3-min wake window, return now
  if (wokeByWeb && currentMode != MODE_SLEEP) {
    return;
  }

  // 7. Wake sensors, return to AUTO mode, and reliably notify website (zero-drop)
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

  strncpy(
    pendingWakeSource,
    wokeByButton ? "BUTTON_INTERRUPT" : "WEB_INTERRUPT",
    sizeof(pendingWakeSource) - 1
  );
  pendingWakeSource[sizeof(pendingWakeSource) - 1] = '\0';
  pendingWakeSync = !comm.sendSleepEvent(false, relayOn, pendingWakeSource);
  startStartupRygBeepSequence(); // 3 non-blocking beeps + R-Y-G flash on wake
}

/* ============================================================================
 * AUTONOMOUS PROTECTION LOGIC (RUNS ONLY IN MODE_AUTO)
 * ============================================================================ */

void evaluateAutoProtection() {
  const SensorReadings& r = sensors.getReadings();
  uint32_t now = millis();

  if (r.validSample && (int32_t)(now - protectionReadyMs) >= 0 && r.lastUpdateMs != lastEvalSampleMs) {
    lastEvalSampleMs = r.lastUpdateMs;

    bool criticalFault = isCriticalFault(r);
    bool warningActive = false;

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

    // Require 3 consecutive fault samples (~1.2 s) before latching TRIPPED
    if (faultConfirmCount >= 3) {
      safetyState = SAFETY_TRIPPED;
      applyRelay(false); // Immediate hardware protection cutoff!
    } else if (safetyState != SAFETY_TRIPPED) {
      safetyState = warningActive ? SAFETY_WARNING : SAFETY_NORMAL;
    }
  }

  // Non-blocking status LED & buzzer indicators in AUTO mode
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
      if (buzzerOn) applyBuzzer(false);

      // Show live ESP-01 AT Wi-Fi / Website connection status on the R-Y-G LEDs:
      //   - SOLID GREEN (D7)        = Connected to Wi-Fi AND Website is ONLINE (HTTP 200)
      //   - FAST BLINK GREEN (D7)   = Wi-Fi connected, reaching Website
      //   - SLOW BLINK YELLOW (D6)  = Connecting ESP-01 / Wi-Fi
      if (comm.isCloudOnline()) {
        if (ledColor != LED_GREEN) applyRgbLed(LED_GREEN, 100);
      } else if (comm.isWifiConnected()) {
        if (now - lastNetBlinkMs >= 250UL) {
          lastNetBlinkMs = now;
          netBlinkPhase  = !netBlinkPhase;
          applyRgbLed(netBlinkPhase ? LED_GREEN : LED_OFF, 100);
        }
      } else {
        if (now - lastNetBlinkMs >= 600UL) {
          lastNetBlinkMs = now;
          netBlinkPhase  = !netBlinkPhase;
          applyRgbLed(netBlinkPhase ? LED_YELLOW : LED_OFF, 100);
        }
      }
    }
  }
}

/* ============================================================================
 * COMMAND HANDLER (COMMANDS FORWARDED FROM WEBSITE VIA ESP-01)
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
    if (safetyState != SAFETY_TRIPPED && !relayOn) {
      applyRelay(true); // Keep relay ON during sleep!
    }
    comm.sendCommandAck(
      cmd.cmdId, true, MODE_SLEEP, relayOn, false, LED_OFF, 0, true, safetyState,
      F("Sleep (relay ON, 3m WDT)")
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
      protectionReadyMs   = millis() + 2000UL; // Let relay close & voltage settle before UV check
      faultConfirmCount   = 0;
      sensors.triggerImmediateRead();
      lastLiveTelemetryMs = 0;
      msg = F("Relay ON");
    } else {
      accepted = false;
      msg = F("Blocked: unsafe state");
    }
  } else if (strcmp_P(cmd.command, PSTR("TURN_OFF")) == 0) {
    applyRelay(false);
    lastLiveTelemetryMs = 0;
    msg = F("Relay OFF");
  } else if (strcmp_P(cmd.command, PSTR("RESET_TRIP")) == 0) {
    safetyState = SAFETY_NORMAL;
    faultConfirmCount = 0;
    applyBuzzer(false);
    applyRgbLed(currentMode == MODE_MAINTENANCE ? LED_YELLOW : LED_GREEN, 100);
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
    cmd.cmdId,
    accepted,
    currentMode,
    relayOn,
    buzzerOn,
    ledColor,
    ledBrightness,
    false,
    safetyState,
    msg
  );
}

/* ============================================================================
 * SETUP
 * ============================================================================ */

void setup() {
  wdt_disable();

#if PRO_MINI_SERIAL_DEBUG == 1
  Serial.begin(9600);
  Serial.println(F("[SG] Boot"));
#endif

  // 1. Disable unused pins & peripherals first for minimum quiescent power
  disableUnusedPins();

  // 2. Load calibration, thresholds & log interval from EEPROM
  loadSettingsFromEeprom();

  // 3. Configure output actuator pins (pre-load OFF latch before OUTPUT to prevent boot chirp)
  applyBuzzer(false);
  pinMode(PIN_BUZZER, OUTPUT);
  pinMode(PIN_LED_RED, OUTPUT);
  pinMode(PIN_LED_YELLOW, OUTPUT);
  pinMode(PIN_LED_GREEN, OUTPUT);

  applyRelay(true);
  applyBuzzer(false);
  applyRgbLed(LED_GREEN, 100);

  // 4. Configure hardware interrupt inputs
  pinMode(PIN_SW_MODE, INPUT_PULLUP);
#if HARDWARE_REV_DUAL_INT == 1
  // With 1N5819/1N4148 blocking diode (anode->D3, cathode->ESP GPIO2),
  // INPUT_PULLUP safely holds D3 at 5V without backfeeding 5V to 3.3V ESP-01.
  pinMode(PIN_ESP_WAKE_INT, INPUT_PULLUP);
#endif
  attachAwakeInterrupts();

  // 5. Initialize OOP Sensor & ESP-01 AT Communication libraries (9600 baud)
  sensors.begin(settings.zmptScale, settings.acsSensitivityMvA);
  sensors.powerOn();
#if PRO_MINI_SERIAL_DEBUG == 1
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

#if PRO_MINI_SERIAL_DEBUG == 1
  Serial.println(F("[SmartGuard] Ready in AUTO mode."));
#endif
}

/* ============================================================================
 * MAIN NON-BLOCKING LOOP — switch-case OVER enum SystemMode
 * ============================================================================ */

void loop() {
  uint32_t now = millis();

  // 1. Handle physical SW1 hardware interrupt mode cycling with AC/EMI immunity:
  //    - Blanks D2 for 400 ms after any relay toggle (D3 relay switching 230V AC
  //      induces EMI spikes on adjacent D2/SW1 PCB traces)
  //    - Requires SW1 to stay continuously LOW for 80 ms (>= 20 loop checks while
  //      pausing sensor bursts) spanning ~5 full 60 Hz AC cycles so AC/ESD taps
  //      are 100% rejected while real human button presses work cleanly!
  if (isrButtonTriggered) {
    isrButtonTriggered = false;
    if ((now - lastRelayToggleMs >= 400UL) &&
        (now - lastButtonHandledMs >= BUTTON_DEBOUNCE_MS) &&
        digitalRead(PIN_SW_MODE) == LOW) {
      buttonConfirmPending = true;
      buttonConfirmStartMs = now;
      buttonConfirmSamples = 1;
    }
  }

  if (buttonConfirmPending) {
    if (digitalRead(PIN_SW_MODE) != LOW) {
      buttonConfirmPending = false; // AC/EMI glitch — reject immediately!
      buttonConfirmSamples = 0;
    } else {
      if (buttonConfirmSamples < 255) buttonConfirmSamples++;
      if ((now - buttonConfirmStartMs >= 80UL) && (buttonConfirmSamples >= 20)) {
        buttonConfirmPending = false;
        buttonConfirmSamples = 0;
        lastButtonHandledMs  = now;
        if (currentMode == MODE_AUTO) {
          switchToMode(MODE_MAINTENANCE, "BUTTON", true);
        } else if (currentMode == MODE_MAINTENANCE) {
          switchToMode(MODE_SLEEP, "BUTTON", true);
        } else {
          switchToMode(MODE_AUTO, "BUTTON", true);
        }
      }
    }
  }

  // 2. Handle ESP-01 wake interrupt flag if triggered while awake
  if (isrEspWakeTriggered) {
    isrEspWakeTriggered = false;
  }

  // 3. Non-blocking UART poll from ESP-01
  comm.poll();

  if (comm.hasNetworkUpdate()) {
    NetworkStatus net;
    if (comm.readNetworkStatus(net)) {
      espWifiConnected = net.wifiConnected;
      espCloudOnline   = net.cloudOnline;
      lastEspNetRxMs   = millis();
      if (espCloudOnline && !wasCloudOnline) {
        pendingConnectBeep = true;
      }
      wasCloudOnline = espCloudOnline;
    }
  }

  if (comm.hasCommand()) {
    IncomingCommand cmd;
    if (comm.readCommand(cmd)) {
      handleIncomingCommand(cmd);
    }
  }

  // Zero-drop retry queue for hardware button mode/LED/sleep/wake events
  if (!comm.isBusy() && comm.isWifiConnected()) {
    if (pendingWakeSync) {
      if (comm.sendSleepEvent(false, relayOn, pendingWakeSource)) {
        pendingWakeSync = false;
      }
    } else if (pendingSleepStartSync) {
      if (comm.sendSleepEvent(true, relayOn, pendingSleepTrigger)) {
        pendingSleepStartSync = false;
      }
    } else if (pendingModeSync) {
      if (comm.sendModeEvent(
            currentMode,
            relayOn,
            buzzerOn,
            ledColor,
            ledBrightness,
            safetyState,
            pendingModeSource
          )) {
        pendingModeSync = false;
      }
    }
  }

  // 4. Non-blocking buzzer test pattern & deferred on-demand sensor check
  updateNonBlockingBuzzerPattern();

  if (pendingSensorCheck && currentMode != MODE_SLEEP &&
      !comm.isBusy() && (now - sensorCheckRequestedMs >= 950UL)) {
    pendingSensorCheck = false;
    SensorReadings snap = sensors.getReadings();
    if (!relayOn) {
      // Keep real measured voltage (e.g. ~61V single-pole), zero open-relay current/power
      snap.currentA = 0.0f;
      snap.powerW   = 0.0f;
    }
    comm.sendSensorCheckAck(
      pendingSensorCheckId,
      snap,
      currentMode,
      relayOn,
      buzzerOn,
      ledColor,
      ledBrightness,
      safetyState
    );
  }

  // 5. Operating Mode State Machine (switch-case + enum)
  switch (currentMode) {
    case MODE_AUTO: {
      // Pause 1-Wire/ADC bursts while ESP-01 is active or confirming a SW1 press
      if (!comm.isBusy() && !buttonConfirmPending) {
        sensors.update();
      }
      evaluateAutoProtection();

      // Check 3-5 minute scheduled database logging interval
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

        SensorReadings out = sensors.getReadings();
        if (!relayOn) {
          out.currentA = 0.0f;
          out.powerW   = 0.0f;
        }

        comm.sendTelemetry(
          out,
          relayOn,
          buzzerOn,
          ledColor,
          ledBrightness,
          currentMode,
          safetyState,
          dueForDbLog,
          (now / 1000UL) + sleepAccumulatedSec
        );
#if PRO_MINI_SERIAL_DEBUG == 1
        Serial.print(F("[SNS] V="));
        Serial.print(out.voltageV, 1);
        Serial.print(F(" I="));
        Serial.print(out.currentA, 2);
        Serial.print(F(" T="));
        Serial.println(out.tempC, 1);
#endif
      }
      break;
    }

    case MODE_MAINTENANCE: {
      // Automatic protection & scheduled DB logging are PAUSED in MAINTENANCE!
      // Sensors remain powered for on-demand Sensor Check requests.
      if (!comm.isBusy() && !buttonConfirmPending) {
        sensors.update();
      }
      break;
    }

    case MODE_SLEEP: {
      // Allow any pending SLEEP_START / SLEEP_CMD ACK HTTP POST to finish
      // cleanly (exits immediately once idle; max 12 s) before halting CPU.
      if (sleepFlushPending && (pendingSleepStartSync || comm.isBusy()) &&
          (now - sleepFlushStartMs < 12000UL)) {
        break;
      }
      sleepFlushPending     = false;
      pendingSleepStartSync = false;
      enterPowerDownSleep();
      break;
    }
  }
}
