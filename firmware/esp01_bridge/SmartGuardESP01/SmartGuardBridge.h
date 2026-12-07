#ifndef SMARTGUARD_BRIDGE_H
#define SMARTGUARD_BRIDGE_H

#include <Arduino.h>
#include <ESP8266WiFi.h>
#include <ESP8266WebServer.h>

/*
 * ============================================================================
 * SmartGuardBridge — ESP-01 (ESP8266) Wi-Fi Bridge Interface (.h / .cpp)
 *
 * Modular C++ separation for U2 (ESP-01v090):
 *   - SmartGuardBridge.h   : Hardware constants, EspConfig struct & class API
 *   - SmartGuardBridge.cpp : EEPROM, UART protocol, HTTP/S, LittleFS & AP Portal
 *   - SmartGuardESP01.ino  : Main setup() & non-blocking loop() entry point
 *
 * Board Settings:
 *   Board      : Generic ESP8266 Module
 *   Flash Size : 1MB (FS:256KB OTA:~370KB)
 *   UART Baud  : 9600 baud (runtime link to Arduino Pro Mini)
 * ============================================================================
 */

/* ============================================================================
 * HARDWARE & TIMING CONSTANTS
 * ============================================================================ */

#define PIN_WAKE_ARDUINO         2        // ESP-01 GPIO2 (must stay HIGH at boot!)
#define ARDUINO_UART_BAUD        9600
#define EEPROM_TOTAL_BYTES       512
#define EEPROM_MAGIC             0x53474534UL // "SGE4" (fast HTTP default for ESP-01)

#define AP_SSID                  "SmartGuard-Setup"
#define AP_PASS                  "smartguard"

#define POLL_CMD_INTERVAL_MS     2500UL
#define NET_STATUS_INTERVAL_MS   3000UL
#define WIFI_RETRY_INTERVAL_MS   20000UL
#define OFFLINE_SYNC_INTERVAL_MS 15000UL
#define WAKE_PULSE_DURATION_MS   46UL     // <= 50 ms non-blocking interrupt pulse
#define MAX_OFFLINE_QUEUE_LINES  750      // 750 x 3 min = 37.5 hours in 256 KB LittleFS
#define MAX_OFFLINE_SLEEP_LINES  100      // Stores 100 offline sleep/wake events during outages
#define OFFLINE_QUEUE_PATH       "/offline_tel.jsonl"
#define OFFLINE_SLEEP_PATH       "/offline_slp.jsonl"

/* ============================================================================
 * EEPROM CONFIGURATION STRUCT
 * ============================================================================ */

struct EspConfig {
  uint32_t magic;
  char     wifiSsid[33];
  char     wifiPass[65];
  char     serverUrl[96];     // e.g. http://smartguard.xzynetic.engineer
  char     deviceCode[16];    // e.g. SG-458357
  char     deviceToken[84];   // sgd_... (from scripts/provision-device-token.mjs)
  float    overVoltageV;
  float    underVoltageV;
  float    overCurrentA;
  float    overTempC;
  uint16_t logIntervalSec;    // 180..300 seconds (3-5 min)
  uint16_t checksum;
};

// Shared configuration & AP portal server owned by SmartGuardBridge.cpp
extern EspConfig        cfg;
extern ESP8266WebServer webServer;

class SmartGuardBridge {
public:
  // Startup initialization
  static void begin();

  // Non-blocking loop() pipeline stages
  static void handlePortalClient();
  static void serviceWakeInterruptPulse(uint32_t now);
  static void pollArduinoUart();
  static void sendNetworkStatusToArduino(bool force);
  static void serviceWifiReconnect(uint32_t now);
  static void serviceCommandPolling(uint32_t now);
  static void serviceOfflineQueueSync(uint32_t now);

  // EEPROM configuration persistence
  static uint16_t calcConfigChecksum(const EspConfig& c);
  static void     setDefaultConfig();
  static void     saveConfigToEeprom();
  static void     loadConfigFromEeprom();

  // Arduino framed UART protocol & wake interrupt
  static uint8_t computeXor(const char* payload);
  static void    sendFrameToArduino(const String& payload);
  static void    pushThresholdsToArduino();
  static void    triggerArduinoWakeInterrupt();
  static void    updateWakePulse();

  // HTTP / HTTPS client helpers
  static int httpPostJson(const String& path, const String& jsonBody, String& responseOut);
  static int httpGetJson(const String& path, String& responseOut);

  // LittleFS offline flash queue & automatic cloud sync
  static uint32_t countLinesInFile(const char* path);
  static void     recountOfflineQueue();
  static String   injectAgeAndSyncSource(const String& storedLine, const char* syncSourceLabel);
  static void     enqueueOfflineTelemetry(const String& jsonLine);
  static void     enqueueOfflineSleepEvent(const String& jsonLine);
  static void     flushOfflineSleepQueueIfOnline();
  static void     flushOfflineQueueIfOnline();

  // JSON extraction, UART frame handler & command polling
  static String extractJsonString(const String& json, const String& key);
  static void   handleArduinoLine(char* line);
  static void   processServerCommandJson(const String& resp);
  static void   pollWebsiteCommands();

  // SoftAP EEPROM setup portal handlers (http://192.168.4.1)
  static void handlePortalRoot();
  static void handlePortalSave();
};

#endif // SMARTGUARD_BRIDGE_H
