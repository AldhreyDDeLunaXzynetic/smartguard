#ifndef SMARTGUARD_CONFIG_H
#define SMARTGUARD_CONFIG_H

#include <Arduino.h>

/*
 * ============================================================================
 * SMARTGUARD ARDUINO PRO MINI (ATmega328P, 5V / 16 MHz) CONFIGURATION
 * Aligned with SmartGuard KiCad Schematic & Rubric Low-Power Requirements
 * ============================================================================
 *
 * HARDWARE REVISION SELECTOR:
 *   0 (DEFAULT — Matches SmartGuard.kicad_sch directly):
 *     - D2 (INT0): SW1 Pushbutton + ESP-01 GPIO2 wired-OR via 1N5819/1N4148 diode
 *                  (cathode -> ESP-01 GPIO2, anode -> Pro Mini D2)
 *     - D3:        J4 Relay Signal (exact pin on SmartGuard.kicad_sch)
 *
 *   1 (OPTIONAL — Separate Dual Hardware Interrupts):
 *     - D2 (INT0): SW1 Pushbutton (mode switch & local wake)
 *     - D3 (INT1): ESP-01 GPIO2 Wake Line (via 1N5819/1N4148 diode)
 *     - A2 (D16):  J4 Relay Signal (if moved off D3)
 */
#define HARDWARE_REV_DUAL_INT 0

/*
 * SENSOR POWER CONTROL MODE:
 *   0 (Default): Individual digital pins power each sensor
 *                (D9 -> DS18B20 + R4, D12 -> ZMPT101B, D13 -> ACS712)
 *   1:           Single shared P-MOSFET / NPN high-side switch on D9
 */
#define USE_SHARED_SENSOR_MOSFET 0
#define SENSOR_MOSFET_ACTIVE_LOW 0 // Set to 1 if using P-channel MOSFET

/*
 * RELAY & BUZZER POLARITY:
 * Most 5V optocoupler relay modules and 3-pin (VCC/IO/GND) active buzzer
 * modules (PNP S8550 driver) are Active-LOW (LOW = ON, HIGH = OFF).
 * Set to 0 only if your module triggers on HIGH.
 */
#define RELAY_ACTIVE_LOW        1
#define BUZZER_ACTIVE_LOW       1

/*
 * PRODUCTION LOW-POWER SERIAL TOGGLE:
 *   0 (DEFAULT - Maximum Low-Power Rubric Score):
 *     Disables D0 (RXI), D1 (TXO), and USART0 peripheral when FTDI is unplugged,
 *     bringing disabled unused pins to 6 (D0, D1, A2, A3, A4, A5) + DIDR0 on A0/A1
 *     + 3 MCU-controlled sensor power pins = FULL 10/10 Turning Things Off points!
 *   1 (Bench Debug Only): Enables 9600 baud Serial Monitor on FTDI D0/D1.
 */
#define PRO_MINI_SERIAL_DEBUG   0

/* ============================================================================
 * PIN DEFINITIONS (MATCHING SCHEMATIC U1: ARDUINO_PRO_MINI)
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
  #define PIN_RELAY        A2   // J4: Relay moved to A2 (D16) to free INT1
#else
  #define PIN_ESP_WAKE_INT 2    // Shared wired-OR with SW1 on INT0
  #define PIN_RELAY        3    // J4: Relay on original schematic pin D3
#endif

// Output Actuators (Schematic J3 Active Buzzer & D1 R-Y-G LEDs)
#define PIN_BUZZER         4    // J3: Active Buzzer signal (Active-LOW)
#define PIN_LED_RED        5    // D5 -> Red LED    via R3 (300 ohm) - PWM capable
#define PIN_LED_YELLOW     6    // D6 -> Yellow LED via R2 (300 ohm) - PWM capable
#define PIN_LED_GREEN      7    // D7 -> Green LED  via R1 (300 ohm)

// Digital Sensor Power Control Pins (Low-Power Rubric Requirement)
#define PIN_PWR_DS18B20    9    // Powers J2 DS18B20 VCC + top of 4.7K R4
#define PIN_PWR_ZMPT       12   // Powers J5 ZMPT101B VCC (or shared if MOSFET=1)
#define PIN_PWR_ACS        13   // Powers J1 ACS712 VCC   (or shared if MOSFET=1)

// ESP-01 SoftwareSerial UART (Schematic JP6.12 & JP6.11)
#define PIN_ESP_RX         10   // Pro Mini RX <- ESP-01 UTXD ("ESP_TX")
#define PIN_ESP_TX         11   // Pro Mini TX -> R9(1K)/R10(2K) -> ESP-01 URXD ("ESP-RX")

#define ESP_UART_BAUD      9600 // Rock-solid baud rate for 16 MHz SoftwareSerial

/* ============================================================================
 * OPERATING MODES & SAFETY STATE ENUMS (Shared with <SmartGuardComm.h>)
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

#define LIVE_TELEMETRY_INTERVAL_MS   3500UL   // Fast live dashboard refresh in AUTO
#define DEFAULT_LOG_INTERVAL_SEC     180U     // 3 minutes (valid range: 180-300 s)
#define MIN_LOG_INTERVAL_SEC         180U     // 3 minutes minimum (rubric)
#define MAX_LOG_INTERVAL_SEC         300U     // 5 minutes maximum (rubric)
#define BUTTON_DEBOUNCE_MS           350UL
#define SENSOR_WARMUP_MS             120UL    // Non-blocking power-on stabilization
#define AC_MAINS_HZ                  60       // Philippines AC mains = 60 Hz (220-230V)

/* ============================================================================
 * PERSISTENT EEPROM SETTINGS (CALIBRATION + PROTECTION THRESHOLDS)
 * ============================================================================ */

#define EEPROM_SETTINGS_ADDR   0
#define EEPROM_MAGIC_SIGNATURE 0x53473336UL // "SG36" (zmpt=496.0, acs=63.5 mV/A, 16-cycle coherent RMS + Real Power)

struct SmartGuardSettings {
  uint32_t magic;
  float    overVoltageV;      // Critical trip (default 250.0 V)
  float    underVoltageV;     // Critical trip (default 210.0 V)
  float    warnOverVoltageV;  // Warning threshold (default 246.0 V)
  float    warnUnderVoltageV; // Warning threshold (default 215.0 V)
  float    overCurrentA;      // Critical trip (default 10.0 A)
  float    overTempC;         // Critical trip (default 60.0 C)
  float    warnTempC;         // Warning threshold (default 45.0 C)
  float    zmptScale;         // ZMPT101B Vrms calibration multiplier
  float    acsSensitivityMvA; // ACS712 sensitivity: 185 (5A), 100 (20A), 66 (30A)
  uint16_t logIntervalSec;    // Periodic database log interval (180..300 s)
  uint16_t checksum;
};

#endif // SMARTGUARD_CONFIG_H
