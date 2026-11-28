/*
 * ============================================================================
 * SmartGuard - Simple Component Test Sketch (Arduino Pro Mini 5V / 16 MHz)
 * ============================================================================
 * Tests:
 *   - Pushbutton (SW1)  -> D2 (Active-LOW, internal pull-up)
 *   - Relay (J4)        -> D3 (Active-LOW by default)
 *   - Active Buzzer(J3) -> D4 (Active-HIGH by default)
 *   - RYG LEDs (D1)     -> D5 = RED, D6 = YELLOW, D7 = GREEN  (NOT RGB!)
 *
 * How to use:
 *   1. Upload to Arduino Pro Mini (Board: Arduino Pro or Pro Mini,
 *      Processor: ATmega328P (5V, 16 MHz)).
 *   2. Optional: Open Serial Monitor at 9600 baud to see live pin labels.
 *   3. On Power-On / Reset, an automatic test runs:
 *        RED (D5) + Beep 1 -> YELLOW (D6) + Beep 2 -> GREEN (D7) + Beep 3
 *        -> Relay ON (click) -> Relay OFF (click)
 *   4. After startup, press the button (D2) to step through each component:
 *        Step 1: RED (D5) ON
 *        Step 2: YELLOW (D6) ON
 *        Step 3: GREEN (D7) ON
 *        Step 4: ALL R+Y+G ON + RELAY (D3) ON
 *        Step 5: ALL OFF + RELAY (D3) OFF
 * ============================================================================
 */

// --- Pin Definitions (Matches SmartGuard Pro Mini PCB) ---
const uint8_t PIN_BUTTON     = 2;  // SW1 pushbutton to GND
const uint8_t PIN_RELAY      = 3;  // J4 relay IN pin
const uint8_t PIN_BUZZER     = 4;  // J3 active buzzer signal (middle pin)
const uint8_t PIN_LED_RED    = 5;  // D5 -> Red LED
const uint8_t PIN_LED_YELLOW = 6;  // D6 -> Yellow LED
const uint8_t PIN_LED_GREEN  = 7;  // D7 -> Green LED

// --- Polarity Settings (Flip 0 <-> 1 if your module is opposite) ---
#define RELAY_ACTIVE_LOW   1       // 1 = LOW turns Relay ON (standard 5V relay module)
#define BUZZER_ACTIVE_LOW  1      // 0 = HIGH beeps; change to 1 if buzzer stays ON constantly

// --- Button Debounce State ---
uint8_t       testStep          = 0;
bool          lastReading       = HIGH;
bool          stableButtonState = HIGH;
unsigned long lastDebounceMs    = 0;
const unsigned long DEBOUNCE_MS = 50UL;

// --- Hardware Helpers ---
void setBuzzer(bool on) {
#if BUZZER_ACTIVE_LOW
  digitalWrite(PIN_BUZZER, on ? LOW : HIGH);
#else
  digitalWrite(PIN_BUZZER, on ? HIGH : LOW);
#endif
}

void setRelay(bool on) {
#if RELAY_ACTIVE_LOW
  digitalWrite(PIN_RELAY, on ? LOW : HIGH);
#else
  digitalWrite(PIN_RELAY, on ? HIGH : LOW);
#endif
}

void setRYG(bool redOn, bool yellowOn, bool greenOn) {
  digitalWrite(PIN_LED_RED,    redOn    ? HIGH : LOW);
  digitalWrite(PIN_LED_YELLOW, yellowOn ? HIGH : LOW);
  digitalWrite(PIN_LED_GREEN,  greenOn  ? HIGH : LOW);
}

void beep(uint16_t durationMs) {
  setBuzzer(true);
  delay(durationMs);
  setBuzzer(false);
}

void runPowerOnTest() {
  Serial.println(F("\n=== SmartGuard Component Test (RYG + Buzzer + Button + Relay) ==="));

  // 1. Red (D5) + Beep 1
  Serial.println(F("[Boot 1/4] RED LED (D5) + Beep 1"));
  setRYG(true, false, false);
  beep(150);
  delay(550);

  // 2. Yellow (D6) + Beep 2
  Serial.println(F("[Boot 2/4] YELLOW LED (D6) + Beep 2"));
  setRYG(false, true, false);
  beep(150);
  delay(550);

  // 3. Green (D7) + Beep 3
  Serial.println(F("[Boot 3/4] GREEN LED (D7) + Beep 3"));
  setRYG(false, false, true);
  beep(150);
  delay(550);

  // 4. All R+Y+G + Relay click test
  Serial.println(F("[Boot 4/4] ALL RYG ON + RELAY (D3) ON -> OFF"));
  setRYG(true, true, true);
  setRelay(true);
  delay(1000);

  setRelay(false);
  setRYG(false, false, false);
  Serial.println(F("Startup test done! Press SW1 button (D2) to cycle test modes.\n"));
}

void applyTestStep(uint8_t step) {
  switch (step) {
    case 1:
      setRYG(true, false, false);
      setRelay(false);
      beep(80);
      Serial.println(F("Button Press -> Step 1: RED (D5) ON | Relay OFF"));
      break;

    case 2:
      setRYG(false, true, false);
      setRelay(false);
      beep(80);
      Serial.println(F("Button Press -> Step 2: YELLOW (D6) ON | Relay OFF"));
      break;

    case 3:
      setRYG(false, false, true);
      setRelay(false);
      beep(80);
      Serial.println(F("Button Press -> Step 3: GREEN (D7) ON | Relay OFF"));
      break;

    case 4:
      setRYG(true, true, true);
      setRelay(true);
      beep(80);
      delay(80);
      beep(80);
      Serial.println(F("Button Press -> Step 4: ALL R+Y+G ON | RELAY (D3) ON"));
      break;

    default: // case 0 / 5
      setRYG(false, false, false);
      setRelay(false);
      beep(80);
      Serial.println(F("Button Press -> Step 5: ALL LEDs OFF | RELAY (D3) OFF"));
      break;
  }
}

void setup() {
  Serial.begin(9600);

  // Set safe OFF states before enabling outputs (prevents startup click/beep)
  setRelay(false);
  setBuzzer(false);
  setRYG(false, false, false);

  pinMode(PIN_BUTTON,     INPUT_PULLUP);
  pinMode(PIN_RELAY,      OUTPUT);
  pinMode(PIN_BUZZER,     OUTPUT);
  pinMode(PIN_LED_RED,    OUTPUT);
  pinMode(PIN_LED_YELLOW, OUTPUT);
  pinMode(PIN_LED_GREEN,  OUTPUT);

  // Re-assert OFF states after setting OUTPUT mode
  setRelay(false);
  setBuzzer(false);
  setRYG(false, false, false);

  delay(200);
  runPowerOnTest();
}

void loop() {
  bool reading = digitalRead(PIN_BUTTON);

  if (reading != lastReading) {
    lastDebounceMs = millis();
  }

  if ((millis() - lastDebounceMs) > DEBOUNCE_MS) {
    if (reading != stableButtonState) {
      stableButtonState = reading;

      // Active-LOW button pressed (connected to GND)
      if (stableButtonState == LOW) {
        testStep++;
        if (testStep > 5) {
          testStep = 1;
        }
        applyTestStep(testStep);
      }
    }
  }

  lastReading = reading;
}
