#ifndef SMARTGUARD_UNO_CONFIG_H
#define SMARTGUARD_UNO_CONFIG_H

#include <Arduino.h>

/*
 * ============================================================================
 * SMARTGUARD ARDUINO UNO (ATmega328P, 5V / 16 MHz) CONFIGURATION
 * Aligned with SmartGuard.kicad_sch & Low-Power Rubric Requirements
 *
 * Designed for breadboard prototyping & verification on Arduino Uno R3,
 * sharing the exact same ATmega328P architecture and ESP-01 protocol as
 * the Arduino Pro Mini production PCB.
 * ============================================================================
 *
 * HARDWARE INTERRUPT MODE:
 *   0 (DEFAULT — Matches SmartGuard.kicad_sch directly):
 *     - D2 (INT0): SW1 Pushbutton + ESP-01 GPIO2 wired-OR via 1N5819/1N4148 diode
 *                  (cathode -> ESP-01 GPIO2, anode -> Uno D2)
 *     - D3:        J4 Relay Signal (exact pin on SmartGuard.kicad_sch)
 *
 *   1 (OPTIONAL — Separate Dual Hardware Interrupts):
 *     - D2 (INT0): SW1 Pushbutton (mode switch & local wake)
 *     - D3 (INT1): ESP-01 GPIO2 Wake Line (via 1N5819/1N4148 diode)
 *     - A3 (D17):  J4 Relay Signal (moved off D3)
 */
#define HARDWARE_REV_DUAL_INT 0

/*
 * SENSOR POWER CONTROL MODE:
 *   0 (Default): Individual digital pins power each sensor:
 *                - D9  -> J2 DS18B20 VCC + top of 4.7K R4 (~1.5 mA)
 *                - D12 -> J5 ZMPT101B VCC                 (~4 mA)
 *                - A2  -> J1 ACS712 VCC                   (~11 mA)
 *                (Uses A2 instead of D13 on Uno R3 so Optiboot doesn't blink
 *                 sensor power on reset and onboard LED_BUILTIN D13 stays OFF!)
 *   1:           Single shared P-MOSFET / NPN high-side switch on D9
 */
#define USE_SHARED_SENSOR_MOSFET 0
#define SENSOR_MOSFET_ACTIVE_LOW 0

/*
 * RELAY & BUZZER POLARITY:
 * Most 5V optocoupler relay modules and 3-pin (VCC/IO/GND) active buzzer
 * modules (PNP S8550 driver) are Active-LOW (LOW = ON, HIGH = OFF).
 * Set to 0 only if your module triggers on HIGH.
 */
#define RELAY_ACTIVE_LOW  1
#define BUZZER_ACTIVE_LOW 1

/*
 * USB SERIAL MONITOR INTERACTIVE DEBUGGER (Arduino Uno USB Port, D0/D1)
 * Set to 1 to view live readings and type single-key test commands:
 *   a = AUTO | m = MAINTENANCE | s = SLEEP | r = Toggle Relay
 *   b = 3x Buzzer Beep | l = Cycle RGB LED | c = Sensor Check | h = Help
 */
#define UNO_SERIAL_DEBUG  1
#define USB_DEBUG_BAUD    115200

/* ============================================================================
 * PIN DEFINITIONS (ARDUINO UNO R3 — MATCHING SmartGuard.kicad_sch)
 * ============================================================================ */

// Analog Sensor Inputs
#define PIN_ZMPT101B       A0   // J5: AC Voltage Sensor output
#define PIN_ACS712         A1   // J1: AC Current Sensor output

// Digital 1-Wire Temperature Sensor
#define PIN_DS18B20_DATA   8    // J2: DS18B20 Data (with 4.7K pull-up R4)

// Hardware Interrupt Pins
#define PIN_SW_MODE        2    // SW1: Pushbutton to GND (INT0)

#if HARDWARE_REV_DUAL_INT == 1
  #define PIN_ESP_WAKE_INT 3    // U2 ESP-01 GPIO2 -> INT1 (via diode)
  #define PIN_RELAY        A3   // J4: Relay moved to A3 (D17) to free INT1
#else
  #define PIN_ESP_WAKE_INT 2    // Shared wired-OR with SW1 on INT0
  #define PIN_RELAY        3    // J4: Relay on original schematic pin D3
#endif

// Output Actuators (Schematic J3 & D1 LED_KRBG)
#define PIN_BUZZER         4    // J3: Buzzer signal
#define PIN_LED_RED        5    // D1 Pin 2 (R) via R3 (300 ohm) - PWM capable
#define PIN_LED_GREEN      6    // D1 Pin 4 (G) via R2 (300 ohm) - PWM capable
#define PIN_LED_BLUE       7    // D1 Pin 3 (B) via R1 (300 ohm)

// Digital Sensor Power Control Pins (Low-Power Rubric Requirement)
#define PIN_PWR_DS18B20    9    // Powers J2 DS18B20 VCC + top of 4.7K R4
#define PIN_PWR_ZMPT       12   // Powers J5 ZMPT101B VCC
#define PIN_PWR_ACS        A2   // Powers J1 ACS712 VCC (avoids Uno D13 LED/boot blink)

// ESP-01 SoftwareSerial UART (AT Firmware @ 9600 baud)
// Set UNO_ESP_ON_D2_D3 to 1 if testing Uno with SoftwareSerial esp(2, 3)
// Set to 0 (default) for full SmartGuard circuit (D10=RX, D11=TX)
#define UNO_ESP_ON_D2_D3   0
#if UNO_ESP_ON_D2_D3 == 1
  #define PIN_ESP_RX       2    // Uno D2 <- ESP-01 TX
  #define PIN_ESP_TX       3    // Uno D3 -> 1K/2K divider -> ESP-01 RX
#else
  #define PIN_ESP_RX       10   // Uno RX <- ESP-01 UTXD ("ESP_TX")
  #define PIN_ESP_TX       11   // Uno TX -> R9(1K)/R10(2K) -> ESP-01 URXD ("ESP-RX")
#endif

#define ESP_UART_BAUD      9600 // Matches AT+UART_DEF=9600,8,1,0,0

/* ============================================================================
 * OPERATING MODES & SAFETY STATE ENUMS
 * ============================================================================ */

#ifndef SMARTGUARD_ENUMS_DEFINED
#define SMARTGUARD_ENUMS_DEFINED
enum SystemMode : uint8_t {
  MODE_SLEEP       = 0,
  MODE_AUTO        = 1,
  MODE_MAINTENANCE = 2
};

enum SafetyState : uint8_t {
  SAFETY_NORMAL  = 0,
  SAFETY_WARNING = 1,
  SAFETY_TRIPPED = 2
};

enum LedColor : uint8_t {
  LED_OFF    = 0,
  LED_RED    = 1,
  LED_GREEN  = 2,
  LED_BLUE   = 3,
  LED_YELLOW = 4
};
#endif

/* ============================================================================
 * TIMING CONSTANTS (ALL NON-BLOCKING VIA millis())
 * ============================================================================ */

#define LIVE_TELEMETRY_INTERVAL_MS   5000UL   // Live dashboard refresh every 5s in AUTO
#define DEFAULT_LOG_INTERVAL_SEC     180U     // 3 minutes (valid range: 180-300 s)
#define MIN_LOG_INTERVAL_SEC         180U     // 3 minutes minimum (rubric)
#define MAX_LOG_INTERVAL_SEC         300U     // 5 minutes maximum (rubric)
#define BUTTON_DEBOUNCE_MS           250UL
#define SENSOR_WARMUP_MS             120UL    // Non-blocking power-on stabilization
#define AC_MAINS_HZ                  60       // Philippines AC mains = 60 Hz (220-230V)

/* ============================================================================
 * PERSISTENT EEPROM SETTINGS (CALIBRATION + PROTECTION THRESHOLDS)
 * ============================================================================ */

#define EEPROM_SETTINGS_ADDR   0
#define EEPROM_MAGIC_SIGNATURE 0x53475531UL // "SGU1"

struct SmartGuardSettings {
  uint32_t magic;
  float    overVoltageV;      // Critical trip (default 250.0 V)
  float    underVoltageV;     // Critical trip (default 190.0 V)
  float    warnOverVoltageV;  // Warning threshold (default 242.0 V)
  float    warnUnderVoltageV; // Warning threshold (default 205.0 V)
  float    overCurrentA;      // Critical trip (default 10.0 A)
  float    overTempC;         // Critical trip (default 60.0 C)
  float    warnTempC;         // Warning threshold (default 45.0 C)
  float    zmptScale;         // ZMPT101B Vrms calibration multiplier
  float    acsSensitivityMvA; // ACS712 sensitivity: 185 (5A), 100 (20A), 66 (30A)
  uint16_t logIntervalSec;    // Periodic database log interval (180..300 s)
  uint16_t checksum;
};

#endif // SMARTGUARD_UNO_CONFIG_H
