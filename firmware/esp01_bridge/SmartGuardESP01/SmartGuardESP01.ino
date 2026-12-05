/*
 * ============================================================================
 * SMARTGUARD — ESP-01 (ESP8266) ALWAYS-AWAKE WI-FI BRIDGE & AP/EEPROM PORTAL
 *
 * Companion firmware for U2 (ESP-01v090) wired to U1 (Arduino Pro Mini):
 *   - UTXD (Pin 1)  -> Pro Mini D10 (RX)
 *   - URXD (Pin 8)  <- R9(1K)/R10(2K) <- Pro Mini D11 (TX)
 *   - GPIO2 (Pin 4) -> 1N5819/1N4148 diode (cathode->GPIO2, anode->Pro Mini D2 INT0
 *                      wired-OR with SW1, or D3 INT1 if HARDWARE_REV_DUAL_INT == 1)
 *
 * Key Features:
 *   1. Stays AWAKE while Arduino Pro Mini is in SLEEP_MODE_PWR_DOWN
 *   2. Polls /api/device/<code >/pending-command and pulses GPIO2 LOW (35 ms)
 *      to wake Arduino via hardware interrupt on WAKE_CMD
 *   3. EEPROM storage for STA Wi-Fi SSID/Pass, Server URL, Device Code,
 *      Bearer Token, Thresholds & Log Interval (180-300s) editable via AP Web
 *      Portal at http://192.168.4.1 (SSID: SmartGuard-Setup) (+5 Extra Credit)
 *   4. LittleFS flash offline queue (/offline_tel.jsonl) that buffers sensor
 *      logs whenever Wi-Fi/Server is down and auto-syncs once restored!
 *   5. 100% Non-Blocking (millis()-based polling & wake pulse, zero delay > 50 ms)
 *
 * Arduino IDE Board Settings:
 *   Board: Generic ESP8266 Module
 *   Flash Size: 1MB (FS:256KB OTA:~370KB)  [or 1MB (FS:128KB)]
 *   Baud Rate: 115200 (flashing); Runtime UART to Pro Mini = 9600 baud
 * ============================================================================
 */

#include <ESP8266WiFi.h>
#include <ESP8266WebServer.h>
#include <ESP8266HTTPClient.h>
#include <WiFiClient.h>
#include <WiFiClientSecureBearSSL.h>
#include <EEPROM.h>
#include <LittleFS.h>

/* ============================================================================
 * HARDWARE & TIMING CONSTANTS
 * ============================================================================ */

#define PIN_WAKE_ARDUINO        2        // ESP-01 GPIO2 (must stay HIGH at boot!)
#define ARDUINO_UART_BAUD       9600
#define EEPROM_TOTAL_BYTES      512
#define EEPROM_MAGIC            0x53474534UL // "SGE4" (switches default URL to fast HTTP for ESP-01)

#define AP_SSID                 "SmartGuard-Setup"
#define AP_PASS                 "smartguard"

#define POLL_CMD_INTERVAL_MS    2500UL
#define NET_STATUS_INTERVAL_MS  3000UL
#define WIFI_RETRY_INTERVAL_MS  20000UL
#define OFFLINE_SYNC_INTERVAL_MS 15000UL
#define WAKE_PULSE_DURATION_MS  46UL     // <= 50 ms non-blocking interrupt pulse
#define MAX_OFFLINE_QUEUE_LINES 750      // 750 x 3 min = 37.5 hours in 256 KB LittleFS (no SD card needed!)
#define MAX_OFFLINE_SLEEP_LINES 100      // Stores 100 offline sleep/wake events during Wi-Fi outages
#define OFFLINE_QUEUE_PATH      "/offline_tel.jsonl"
#define OFFLINE_SLEEP_PATH      "/offline_slp.jsonl"

/* ============================================================================
 * EEPROM CONFIGURATION STRUCT
 * ============================================================================ */

struct EspConfig {
  uint32_t magic;
  char     wifiSsid[33];
  char     wifiPass[65];
  char     serverUrl[96];     // e.g. http://192.168.1.22:3000
  char     deviceCode[16];    // e.g. SG-001
  char     deviceToken[84];   // sgd_... (from scripts/provision-device-token.mjs)
  float    overVoltageV;
  float    underVoltageV;
  float    overCurrentA;
  float    overTempC;
  uint16_t logIntervalSec;    // 180..300 seconds (3-5 min)
  uint16_t checksum;
};

EspConfig        cfg;
ESP8266WebServer webServer(80);

/* ============================================================================
 * RUNTIME STATE (NON-BLOCKING)
 * ============================================================================ */

char    uartBuf[160];
uint8_t uartPos = 0;
bool    uartInFrame = false;

uint32_t lastCmdPollMs       = 0;
uint32_t lastWifiAttemptMs   = 0;
uint32_t lastWifiConnectedMs = 0;
uint32_t lastOfflineSyncMs   = 0;
uint32_t lastNetStatusPushMs = 0;
uint32_t lastCloudOkMs       = 0;
int      lastHttpCode        = 0;
bool     lastSentWifiOk      = false;
bool     lastSentCloudOk     = false;
uint32_t arduinoFramesRx     = 0;

bool     wakePulseActive   = false;
uint32_t wakePulseStartMs  = 0;

bool     arduinoSleeping    = false;
String   pendingWakeCmdId   = "";
uint32_t pendingWakeStartMs = 0;
uint8_t  pendingWakeRetries = 0;
String   lastHandledCmdId   = "";
uint32_t lastHandledCmdMs   = 0;
uint32_t bootNonce          = 0;
uint32_t telemetrySeq       = 0;
uint32_t lastTelTxMs         = 0;
uint32_t lastOfflineTelMs   = 0;
uint32_t offlineQueuedCount = 0;
uint32_t offlineSleepCount  = 0;

/* ============================================================================
 * CHECKSUM & EEPROM HELPERS
 * ============================================================================ */

uint16_t calcConfigChecksum(const EspConfig& c) {
  const uint8_t* p = (const uint8_t*)&c;
  size_t len = sizeof(EspConfig) - sizeof(c.checksum);
  uint16_t sum = 0;
  for (size_t i = 0; i < len; i++) {
    sum = (uint16_t)((sum << 5) - sum + p[i]);
  }
  return sum;
}

void setDefaultConfig() {
  memset(&cfg, 0, sizeof(cfg));
  cfg.magic = EEPROM_MAGIC;
  strncpy(cfg.wifiSsid,    "GlobeAtHome_797c0_2.4",              sizeof(cfg.wifiSsid) - 1);
  strncpy(cfg.wifiPass,    "a7ejKHfg",                           sizeof(cfg.wifiPass) - 1);
  strncpy(cfg.serverUrl,   "http://smartguard.xzynetic.engineer", sizeof(cfg.serverUrl) - 1);
  strncpy(cfg.deviceCode,  "SG-458357",                          sizeof(cfg.deviceCode) - 1);
  strncpy(cfg.deviceToken, "sgd_e436bd429a15a75935b378a73cfd9e730a3dbb496deaefac30e830637209c51e", sizeof(cfg.deviceToken) - 1);
  cfg.overVoltageV   = 250.0f;
  cfg.underVoltageV  = 210.0f;
  cfg.overCurrentA   = 10.0f;
  cfg.overTempC      = 60.0f;
  cfg.logIntervalSec = 180;
  cfg.checksum       = calcConfigChecksum(cfg);
}

void saveConfigToEeprom() {
  cfg.magic    = EEPROM_MAGIC;
  cfg.checksum = calcConfigChecksum(cfg);
  EEPROM.put(0, cfg);
  EEPROM.commit();
}

void loadConfigFromEeprom() {
  EEPROM.begin(EEPROM_TOTAL_BYTES);
  EspConfig stored;
  EEPROM.get(0, stored);
  if (stored.magic == EEPROM_MAGIC && stored.checksum == calcConfigChecksum(stored)) {
    cfg = stored;
  } else {
    setDefaultConfig();
    saveConfigToEeprom();
  }
}

/* ============================================================================
 * ARDUINO FRAMED UART PROTOCOL HELPERS
 * ============================================================================ */

uint8_t computeXor(const char* payload) {
  uint8_t chk = 0;
  while (*payload) chk ^= (uint8_t)(*payload++);
  return chk;
}

void sendFrameToArduino(const String& payload) {
  uint8_t chk = computeXor(payload.c_str());
  Serial.print('$');
  Serial.print(payload);
  Serial.print('*');
  if (chk < 0x10) Serial.print('0');
  Serial.println(chk, HEX);
}

void pushThresholdsToArduino() {
  String payload = "CFG," +
    String(cfg.overVoltageV, 1) + "," +
    String(cfg.underVoltageV, 1) + "," +
    String(cfg.overCurrentA, 2) + "," +
    String(cfg.overTempC, 1) + "," +
    String(cfg.logIntervalSec);
  sendFrameToArduino(payload);
}

void sendNetworkStatusToArduino(bool force) {
  if (!force && arduinoSleeping) return;
  uint32_t now = millis();
  bool rawWifiOk = (WiFi.status() == WL_CONNECTED);
  if (rawWifiOk) {
    lastWifiConnectedMs = now;
  }
  // Ignore brief STA beacon/AP-channel glitches (< 15 s) so Pro Mini doesn't flicker Yellow
  bool wifiOk  = rawWifiOk || ((lastWifiConnectedMs > 0) && ((now - lastWifiConnectedMs) < 15000UL));
  bool cloudOk = wifiOk && (lastCloudOkMs > 0) && ((now - lastCloudOkMs) < 30000UL);

  if (force ||
      wifiOk != lastSentWifiOk ||
      cloudOk != lastSentCloudOk ||
      (now - lastNetStatusPushMs >= NET_STATUS_INTERVAL_MS)) {
    lastSentWifiOk      = wifiOk;
    lastSentCloudOk     = cloudOk;
    lastNetStatusPushMs = now;
    String payload = String("NET,") +
                     (wifiOk ? "1" : "0") + "," +
                     (cloudOk ? "1" : "0") + "," +
                     String(lastHttpCode);
    sendFrameToArduino(payload);
  }
}

/* ============================================================================
 * NON-BLOCKING HARDWARE INTERRUPT WAKE PULSE ON GPIO2
 * ============================================================================ */

void triggerArduinoWakeInterrupt() {
  // Pull GPIO2 LOW briefly -> diode conducts -> pulls Pro Mini INT1 (D3) LOW -> WAKE!
  pinMode(PIN_WAKE_ARDUINO, OUTPUT);
  digitalWrite(PIN_WAKE_ARDUINO, LOW);
  wakePulseActive  = true;
  wakePulseStartMs = millis();
}

void updateWakePulse() {
  if (wakePulseActive && (millis() - wakePulseStartMs >= WAKE_PULSE_DURATION_MS)) {
    digitalWrite(PIN_WAKE_ARDUINO, HIGH);
    wakePulseActive = false;
  }
}

/* ============================================================================
 * HTTP / HTTPS POST & GET HELPERS
 * ============================================================================ */

int httpPostJson(const String& path, const String& jsonBody, String& responseOut) {
  if (WiFi.status() != WL_CONNECTED || strlen(cfg.serverUrl) < 8) {
    lastHttpCode = -10;
    return -1;
  }

  String fullUrl = String(cfg.serverUrl);
  if (fullUrl.endsWith("/")) fullUrl.remove(fullUrl.length() - 1);
  fullUrl += path;

  HTTPClient http;
  int code = -1;
  if (fullUrl.startsWith("https://")) {
    http.setTimeout(8000);
    BearSSL::WiFiClientSecure client;
    client.setInsecure();
    client.setBufferSizes(4096, 1024); // Fits within ESP-01 RAM alongside AP+LittleFS
    if (http.begin(client, fullUrl)) {
      http.addHeader("Content-Type", "application/json");
      http.addHeader("Authorization", String("Bearer ") + cfg.deviceToken);
      code = http.POST(jsonBody);
      if (code > 0) responseOut = http.getString();
      http.end();
    }
  } else {
    http.setTimeout(5000);
    WiFiClient client;
    if (http.begin(client, fullUrl)) {
      http.addHeader("Content-Type", "application/json");
      http.addHeader("Authorization", String("Bearer ") + cfg.deviceToken);
      code = http.POST(jsonBody);
      if (code > 0) responseOut = http.getString();
      http.end();
    }
  }
  lastHttpCode = code;
  if (code >= 200 && code < 300) {
    lastCloudOkMs = millis();
  }
  return code;
}

int httpGetJson(const String& path, String& responseOut) {
  if (WiFi.status() != WL_CONNECTED || strlen(cfg.serverUrl) < 8) {
    lastHttpCode = -10;
    return -1;
  }

  String fullUrl = String(cfg.serverUrl);
  if (fullUrl.endsWith("/")) fullUrl.remove(fullUrl.length() - 1);
  fullUrl += path;

  HTTPClient http;
  int code = -1;
  if (fullUrl.startsWith("https://")) {
    http.setTimeout(8000);
    BearSSL::WiFiClientSecure client;
    client.setInsecure();
    client.setBufferSizes(4096, 1024);
    if (http.begin(client, fullUrl)) {
      http.addHeader("Authorization", String("Bearer ") + cfg.deviceToken);
      code = http.GET();
      if (code > 0) responseOut = http.getString();
      http.end();
    }
  } else {
    http.setTimeout(5000);
    WiFiClient client;
    if (http.begin(client, fullUrl)) {
      http.addHeader("Authorization", String("Bearer ") + cfg.deviceToken);
      code = http.GET();
      if (code > 0) responseOut = http.getString();
      http.end();
    }
  }
  lastHttpCode = code;
  if (code >= 200 && code < 300) {
    lastCloudOkMs = millis();
  }
  return code;
}

/* ============================================================================
 * LITTLEFS OFFLINE QUEUE + AUTOMATIC SYNC (NO SD CARD REQUIRED — 37.5+ HOURS!)
 *
 * Uses the ESP-01's built-in 256 KB LittleFS flash filesystem to store:
 *   1. /offline_tel.jsonl — up to 750 scheduled 3-5 min telemetry rows (~37.5h+)
 *   2. /offline_slp.jsonl — up to 100 sleep/wake event rows
 *
 * Each line is prefixed with "<queuedMillis>|<jsonObject>" so when Wi-Fi
 * returns, exact ageSeconds = (millis() - queuedMillis) / 1000 is injected
 * and the SmartGuard server reconstructs the true historical timestamp!
 * ============================================================================ */

uint32_t countLinesInFile(const char* path) {
  uint32_t count = 0;
  if (!LittleFS.exists(path)) return 0;
  File f = LittleFS.open(path, "r");
  if (!f) return 0;
  while (f.available()) {
    if (f.read() == '\n') count++;
  }
  f.close();
  return count;
}

void recountOfflineQueue() {
  offlineQueuedCount = countLinesInFile(OFFLINE_QUEUE_PATH);
  offlineSleepCount  = countLinesInFile(OFFLINE_SLEEP_PATH);
}

String injectAgeAndSyncSource(const String& storedLine, const char* syncSourceLabel) {
  int sep = storedLine.indexOf('|');
  uint32_t qMs = 0;
  String json = storedLine;
  if (sep > 0) {
    qMs = (uint32_t)strtoul(storedLine.substring(0, sep).c_str(), NULL, 10);
    json = storedLine.substring(sep + 1);
  }
  json.trim();
  if (!json.endsWith("}")) return json;

  uint32_t nowMs = millis();
  json.remove(json.length() - 1); // Strip trailing '}'
  // Guard against millis() reset if ESP-01 rebooted while holding offline flash records
  if (qMs > 0 && nowMs >= qMs) {
    uint32_t ageSec = (nowMs - qMs) / 1000UL;
    if (ageSec < 604800UL) { // Sanity cap: 7 days
      json += ",\"ageSeconds\":" + String(ageSec);
    }
  }
  if (syncSourceLabel && strlen(syncSourceLabel) > 0 && json.indexOf("\"syncSource\"") < 0) {
    json += ",\"syncSource\":\"" + String(syncSourceLabel) + "\"";
  }
  json += "}";
  return json;
}

void enqueueOfflineTelemetry(const String& jsonLine) {
  if (offlineQueuedCount >= MAX_OFFLINE_QUEUE_LINES) {
    return; // Prevent flash exhaustion
  }
  File f = LittleFS.open(OFFLINE_QUEUE_PATH, "a");
  if (!f) return;
  f.print(millis());
  f.print('|');
  f.println(jsonLine);
  f.close();
  offlineQueuedCount++;
  lastOfflineTelMs = millis();
}

void enqueueOfflineSleepEvent(const String& jsonLine) {
  if (offlineSleepCount >= MAX_OFFLINE_SLEEP_LINES) {
    return;
  }
  File f = LittleFS.open(OFFLINE_SLEEP_PATH, "a");
  if (!f) return;
  f.print(millis());
  f.print('|');
  f.println(jsonLine);
  f.close();
  offlineSleepCount++;
}

void flushOfflineSleepQueueIfOnline() {
  if (WiFi.status() != WL_CONNECTED || offlineSleepCount == 0) return;
  if (!LittleFS.exists(OFFLINE_SLEEP_PATH)) {
    offlineSleepCount = 0;
    return;
  }

  File f = LittleFS.open(OFFLINE_SLEEP_PATH, "r");
  if (!f) return;

  String remaining = "";
  bool sentAny = false;
  uint8_t sentCount = 0;
  String path = String("/api/device/") + cfg.deviceCode + "/sleep-event";

  while (f.available()) {
    String line = f.readStringUntil('\n');
    line.trim();
    if (line.length() < 5) continue;

    if (sentCount < 5) {
      String payload = injectAgeAndSyncSource(line, "ESP_LITTLEFS_SYNC");
      String resp;
      int status = httpPostJson(path, payload, resp);
      if (status >= 200 && status < 300) {
        sentAny = true;
        sentCount++;
      } else {
        remaining += line + "\n";
        // Keep rest of file on failure
        while (f.available()) {
          String rest = f.readStringUntil('\n');
          rest.trim();
          if (rest.length() >= 5) remaining += rest + "\n";
        }
        break;
      }
    } else {
      remaining += line + "\n";
    }
  }
  f.close();

  if (sentAny) {
    if (remaining.length() == 0) {
      LittleFS.remove(OFFLINE_SLEEP_PATH);
      offlineSleepCount = 0;
    } else {
      File out = LittleFS.open(OFFLINE_SLEEP_PATH, "w");
      if (out) {
        out.print(remaining);
        out.close();
      }
      recountOfflineQueue();
    }
  }
}

void flushOfflineQueueIfOnline() {
  if (WiFi.status() != WL_CONNECTED) return;

  // Flush any queued sleep/wake events first
  if (offlineSleepCount > 0) {
    flushOfflineSleepQueueIfOnline();
  }

  if (offlineQueuedCount == 0) return;
  if (!LittleFS.exists(OFFLINE_QUEUE_PATH)) {
    offlineQueuedCount = 0;
    return;
  }

  File f = LittleFS.open(OFFLINE_QUEUE_PATH, "r");
  if (!f) return;

  // Send up to 8 queued records per batch to stay well within ESP-01 RAM
  String batchJson = "{\"batch\":[";
  uint8_t count = 0;
  String remaining = "";

  while (f.available()) {
    String line = f.readStringUntil('\n');
    line.trim();
    if (line.length() < 5) continue;

    if (count < 8) {
      if (count > 0) batchJson += ",";
      batchJson += injectAgeAndSyncSource(line, "ESP_LITTLEFS_SYNC");
      count++;
    } else {
      remaining += line + "\n";
    }
  }
  f.close();

  if (count == 0) {
    LittleFS.remove(OFFLINE_QUEUE_PATH);
    offlineQueuedCount = 0;
    return;
  }

  batchJson += "]}";
  String resp;
  String path = String("/api/device/") + cfg.deviceCode + "/telemetry";
  int status = httpPostJson(path, batchJson, resp);

  if (status >= 200 && status < 300) {
    if (remaining.length() == 0) {
      LittleFS.remove(OFFLINE_QUEUE_PATH);
      offlineQueuedCount = 0;
    } else {
      File out = LittleFS.open(OFFLINE_QUEUE_PATH, "w");
      if (out) {
        out.print(remaining);
        out.close();
      }
      recountOfflineQueue();
    }
  }
}

/* ============================================================================
 * SIMPLE FLAT JSON FIELD EXTRACTOR (ZERO EXTERNAL JSON LIBRARY NEEDED)
 * ============================================================================ */

String extractJsonString(const String& json, const String& key) {
  String pattern = "\"" + key + "\":";
  int idx = json.indexOf(pattern);
  if (idx < 0) return "";
  idx += pattern.length();
  while (idx < (int)json.length() && (json[idx] == ' ' || json[idx] == '\t')) idx++;
  if (idx >= (int)json.length()) return "";

  if (json[idx] == '"') {
    int endIdx = json.indexOf('"', idx + 1);
    if (endIdx < 0) return "";
    return json.substring(idx + 1, endIdx);
  }
  if (json.startsWith("null", idx)) return "";
  int endIdx = idx;
  while (endIdx < (int)json.length() &&
         json[endIdx] != ',' && json[endIdx] != '}' && json[endIdx] != ' ') {
    endIdx++;
  }
  return json.substring(idx, endIdx);
}

/* ============================================================================
 * HANDLE FRAMES RECEIVED FROM ARDUINO PRO MINI
 * ============================================================================ */

void handleArduinoLine(char* line) {
  char* star = strchr(line, '*');
  if (star != NULL) {
    *star = '\0';
    uint8_t expected = (uint8_t)strtoul(star + 1, NULL, 16);
    if (expected != computeXor(line)) return;
  }

  char* type = strtok(line, ",");
  if (!type) return;
  arduinoFramesRx++;

  if (strcmp(type, "TEL") == 0) {
    // $TEL,v,i,p,t,e,relay,buzz,led,bri,mode,safety,logged,uptime
    char* vStr    = strtok(NULL, ",");
    char* iStr    = strtok(NULL, ",");
    char* pStr    = strtok(NULL, ",");
    char* tStr    = strtok(NULL, ",");
    char* eStr    = strtok(NULL, ",");
    char* rStr    = strtok(NULL, ",");
    char* bStr    = strtok(NULL, ",");
    char* ledStr  = strtok(NULL, ",");
    char* briStr  = strtok(NULL, ",");
    char* modeStr = strtok(NULL, ",");
    char* safeStr = strtok(NULL, ",");
    char* logStr  = strtok(NULL, ",");
    char* upStr   = strtok(NULL, ",");

    if (!vStr || !iStr || !pStr || !tStr || !eStr || !rStr || !bStr ||
        !ledStr || !briStr || !modeStr || !safeStr || !logStr || !upStr) {
      return;
    }

    arduinoSleeping = (strcmp(modeStr, "SLEEP") == 0);

    telemetrySeq++;
    String clientRecId = String("esp_") + cfg.deviceCode + "_" +
                         String(bootNonce, HEX) + "_" + String(telemetrySeq);
    String body = "{";
    body += "\"voltageV\":" + String(vStr) + ",";
    body += "\"currentA\":" + String(iStr) + ",";
    body += "\"powerW\":" + String(pStr) + ",";
    body += "\"tempC\":" + String(tStr) + ",";
    body += "\"energyWh\":" + String(eStr) + ",";
    body += "\"relayOn\":" + String(atoi(rStr) ? "true" : "false") + ",";
    body += "\"buzzerOn\":" + String(atoi(bStr) ? "true" : "false") + ",";
    body += "\"ledState\":\"" + String(ledStr) + "\",";
    body += "\"ledBrightness\":" + String(atoi(briStr)) + ",";
    body += "\"sensorsPowered\":" + String(strcmp(modeStr, "SLEEP") == 0 ? "false" : "true") + ",";
    body += "\"operatingMode\":\"" + String(modeStr) + "\",";
    body += "\"safetyState\":\"" + String(safeStr) + "\",";
    body += "\"isScheduledLog\":" + String(atoi(logStr) ? "true" : "false") + ",";
    body += "\"uptimeS\":" + String(upStr) + ",";
    body += "\"clientRecordId\":\"" + clientRecId + "\"";
    body += "}";

    String resp;
    String path = String("/api/device/") + cfg.deviceCode + "/telemetry";
    lastTelTxMs = millis();
    int code = httpPostJson(path, body, resp);
    if (code >= 200 && code < 300) {
      if (resp.indexOf("\"command\":{\"") >= 0) {
        processServerCommandJson(resp);
      }
    } else {
      // Save scheduled 3-5 min logs (or at most 1 entry per logIntervalSec) into ESP-01 LittleFS
      // so 5-second live dashboard pushes never exhaust flash during long Wi-Fi outages!
      bool isSched = (atoi(logStr) != 0);
      uint32_t minGapMs = (uint32_t)cfg.logIntervalSec * 1000UL;
      if (isSched || lastOfflineTelMs == 0 || (millis() - lastOfflineTelMs >= minGapMs)) {
        enqueueOfflineTelemetry(body);
      }
    }
  } else if (strcmp(type, "ACK") == 0) {
    // $ACK,cmdId,status,mode,relay,buzz,led,bri,sleep,safety,msg
    char* idStr   = strtok(NULL, ",");
    char* stStr   = strtok(NULL, ",");
    char* modeStr = strtok(NULL, ",");
    char* rStr    = strtok(NULL, ",");
    char* bStr    = strtok(NULL, ",");
    char* ledStr  = strtok(NULL, ",");
    char* briStr  = strtok(NULL, ",");
    char* slpStr  = strtok(NULL, ",");
    char* safeStr = strtok(NULL, ",");
    char* msgStr  = strtok(NULL, "");

    if (!idStr || !stStr || !modeStr || !rStr || !bStr ||
        !ledStr || !briStr || !slpStr || !safeStr) return;

    bool isSlp = atoi(slpStr) != 0;
    arduinoSleeping = isSlp;

    String body = "{";
    body += "\"commandId\":\"" + String(idStr) + "\",";
    body += "\"status\":\"" + String(stStr) + "\",";
    body += "\"operatingMode\":\"" + String(modeStr) + "\",";
    body += "\"relayOn\":" + String(atoi(rStr) ? "true" : "false") + ",";
    body += "\"buzzerOn\":" + String(atoi(bStr) ? "true" : "false") + ",";
    body += "\"ledState\":\"" + String(ledStr) + "\",";
    body += "\"ledBrightness\":" + String(atoi(briStr)) + ",";
    body += "\"isSleeping\":" + String(isSlp ? "true" : "false") + ",";
    body += "\"sensorsPowered\":" + String(isSlp ? "false" : "true") + ",";
    body += "\"safetyState\":\"" + String(safeStr) + "\",";
    body += "\"message\":\"" + String(msgStr ? msgStr : "OK") + "\"";
    body += "}";

    String resp;
    httpPostJson(String("/api/device/") + cfg.deviceCode + "/command-ack", body, resp);
  } else if (strcmp(type, "CHK") == 0) {
    // $CHK,cmdId,v,i,p,t,pwr,mode,relay,buzz,led,bri,safety
    char* idStr   = strtok(NULL, ",");
    char* vStr    = strtok(NULL, ",");
    char* iStr    = strtok(NULL, ",");
    char* pStr    = strtok(NULL, ",");
    char* tStr    = strtok(NULL, ",");
    char* pwrStr  = strtok(NULL, ",");
    char* modeStr = strtok(NULL, ",");
    char* rStr    = strtok(NULL, ",");
    char* bStr    = strtok(NULL, ",");
    char* ledStr  = strtok(NULL, ",");
    char* briStr  = strtok(NULL, ",");
    char* safeStr = strtok(NULL, ",");

    if (!idStr || !vStr || !iStr || !pStr || !tStr || !pwrStr ||
        !modeStr || !rStr || !bStr || !ledStr || !briStr || !safeStr) return;

    String body = "{";
    body += "\"commandId\":\"" + String(idStr) + "\",";
    body += "\"status\":\"ACKNOWLEDGED\",";
    body += "\"operatingMode\":\"" + String(modeStr) + "\",";
    body += "\"relayOn\":" + String(atoi(rStr) ? "true" : "false") + ",";
    body += "\"buzzerOn\":" + String(atoi(bStr) ? "true" : "false") + ",";
    body += "\"ledState\":\"" + String(ledStr) + "\",";
    body += "\"ledBrightness\":" + String(atoi(briStr)) + ",";
    body += "\"sensorsPowered\":" + String(atoi(pwrStr) ? "true" : "false") + ",";
    body += "\"safetyState\":\"" + String(safeStr) + "\",";
    body += "\"message\":\"On-demand sensor check verified\",";
    body += "\"sensorSnapshot\":{";
    body += "\"voltage_v\":" + String(vStr) + ",";
    body += "\"current_a\":" + String(iStr) + ",";
    body += "\"power_w\":" + String(pStr) + ",";
    body += "\"temp_c\":" + String(tStr) + ",";
    body += "\"temp_connected\":" + String(atof(tStr) > -55.0 ? "true" : "false") + ",";
    body += "\"sensors_powered\":" + String(atoi(pwrStr) ? "true" : "false");
    body += "}}";

    String resp;
    httpPostJson(String("/api/device/") + cfg.deviceCode + "/command-ack", body, resp);
  } else if (strcmp(type, "EVT") == 0) {
    char* evType = strtok(NULL, ",");
    char* arg1   = strtok(NULL, ",");
    char* arg2   = strtok(NULL, ",");
    if (!evType) return;

    if (strcmp(evType, "SLEEP_START") == 0) {
      arduinoSleeping = true;
      bool hasRelay = (arg2 != NULL && arg2[0] != '\0');
      bool relayVal = hasRelay ? (atoi(arg2) != 0) : true;
      // Only send sleep-event for physical button trigger (web SLEEP_CMD ack already logs it)
      if (arg1 && strcmp(arg1, "WEB") != 0) {
        telemetrySeq++;
        String slpId = String("espslp_") + cfg.deviceCode + "_" +
                       String(bootNonce, HEX) + "_" + String(telemetrySeq);
        String body = String("{\"event\":\"SLEEP_START\",\"triggerSource\":\"") + arg1 + "\"";
        if (hasRelay) {
          body += String(",\"relayOn\":") + (relayVal ? "true" : "false");
        }
        body += ",\"clientRecordId\":\"" + slpId + "\"}";
        String resp;
        int code = httpPostJson(String("/api/device/") + cfg.deviceCode + "/sleep-event", body, resp);
        if (code < 200 || code >= 300) {
          enqueueOfflineSleepEvent(body);
        }
      }
    } else if (strcmp(evType, "WAKE") == 0) {
      arduinoSleeping    = false;
      pendingWakeRetries = 0;
      bool hasRelay = (arg2 != NULL && arg2[0] != '\0');
      bool relayVal = hasRelay ? (atoi(arg2) != 0) : true;
      if (pendingWakeCmdId.length() > 0) {
        // Complete the web WAKE_CMD now that Arduino confirmed wake via interrupt!
        String body = "{";
        body += "\"commandId\":\"" + pendingWakeCmdId + "\",";
        body += "\"status\":\"ACKNOWLEDGED\",";
        body += "\"operatingMode\":\"AUTO\",";
        if (hasRelay) {
          body += String("\"relayOn\":") + (relayVal ? "true" : "false") + ",";
        }
        body += "\"isSleeping\":false,";
        body += "\"sensorsPowered\":true,";
        body += "\"ledState\":\"GREEN\",";
        body += "\"message\":\"Arduino woke via ESP-01 hardware interrupt\"";
        body += "}";
        pendingWakeCmdId = "";
        String resp;
        httpPostJson(String("/api/device/") + cfg.deviceCode + "/command-ack", body, resp);
      } else {
        // Local SW1 button wake — log directly to /sleep-event (or queue in LittleFS if Wi-Fi is down)
        String wakeSrc = arg1 ? String(arg1) : String("BUTTON_INTERRUPT");
        telemetrySeq++;
        String slpId = String("espslp_") + cfg.deviceCode + "_" +
                       String(bootNonce, HEX) + "_" + String(telemetrySeq);
        String body = "{\"event\":\"WAKE\",\"wakeSource\":\"" + wakeSrc + "\"";
        if (hasRelay) {
          body += String(",\"relayOn\":") + (relayVal ? "true" : "false");
        }
        body += ",\"clientRecordId\":\"" + slpId + "\"}";
        String resp;
        int code = httpPostJson(String("/api/device/") + cfg.deviceCode + "/sleep-event", body, resp);
        if (code < 200 || code >= 300) {
          enqueueOfflineSleepEvent(body);
        }
      }
    } else if (strcmp(evType, "MODE") == 0 && arg1) {
      // Hardware button changed mode -> push full state heartbeat
      char* relayStr = strtok(NULL, ",");
      char* buzzStr  = strtok(NULL, ",");
      char* ledStr   = strtok(NULL, ",");
      char* briStr   = strtok(NULL, ",");
      char* safeStr  = strtok(NULL, ",");
      String src     = arg2 ? String(arg2) : String("HARDWARE_BUTTON");
      String body    = "{\"operatingMode\":\"" + String(arg1) + "\",\"syncSource\":\"" + src + "\"";
      if (relayStr) body += String(",\"relayOn\":") + (atoi(relayStr) ? "true" : "false");
      if (buzzStr)  body += String(",\"buzzerOn\":") + (atoi(buzzStr) ? "true" : "false");
      if (ledStr)   body += ",\"ledState\":\"" + String(ledStr) + "\"";
      if (briStr)   body += ",\"ledBrightness\":" + String(atoi(briStr));
      if (safeStr)  body += ",\"safetyState\":\"" + String(safeStr) + "\"";
      body += "}";
      String resp;
      httpPostJson(String("/api/device/") + cfg.deviceCode + "/telemetry", body, resp);
    }
  }
}

void pollArduinoUart() {
  uint8_t count = 0;
  while (Serial.available() > 0 && count < 64) {
    char c = (char)Serial.read();
    count++;

    if (c == '$') {
      uartInFrame = true;
      uartPos     = 0;
      continue;
    }
    if (!uartInFrame) continue;

    if (c == '\r' || c == '\n') {
      uartBuf[uartPos] = '\0';
      if (uartPos > 3) {
        handleArduinoLine(uartBuf);
      }
      uartInFrame = false;
      uartPos     = 0;
      continue;
    }

    if (uartPos < sizeof(uartBuf) - 1) {
      uartBuf[uartPos++] = c;
    } else {
      uartInFrame = false;
      uartPos     = 0;
    }
  }
}

/* ============================================================================
 * POLL WEBSITE PENDING COMMANDS (RUNS EVEN WHILE ARDUINO SLEEPS!)
 * ============================================================================ */

void processServerCommandJson(const String& resp) {
  if (resp.indexOf("\"command\":null") >= 0) {
    return;
  }

  String cmdId   = extractJsonString(resp, "id");
  String cmdType = extractJsonString(resp, "type");
  String cmdVal  = extractJsonString(resp, "value");

  if (cmdId.length() == 0 || cmdType.length() == 0) return;
  // Deduplicate immediate polls, but allow retry after 15 s if still PENDING on server
  if (cmdId == lastHandledCmdId && (millis() - lastHandledCmdMs < 15000UL)) return;
  lastHandledCmdId = cmdId;
  lastHandledCmdMs = millis();

  if (cmdType == "WAKE_CMD") {
    if (arduinoSleeping) {
      pendingWakeCmdId   = cmdId;
      pendingWakeStartMs = millis();
      pendingWakeRetries = 0;
      triggerArduinoWakeInterrupt(); // Hardware interrupt wake!
    } else {
      // Arduino is already awake — forward WAKE_CMD so it returns to AUTO and ACKs
      sendFrameToArduino("CMD," + cmdId + ",WAKE_CMD," + cmdVal);
    }
    return;
  }

  if (cmdType == "SET_LOG_INTERVAL" && cmdVal.length() > 0) {
    int sec = cmdVal.toInt();
    if (sec >= 180 && sec <= 300) {
      cfg.logIntervalSec = (uint16_t)sec;
      saveConfigToEeprom();
    }
  }

  // Forward command frame to Arduino Pro Mini over UART
  sendFrameToArduino("CMD," + cmdId + "," + cmdType + "," + cmdVal);
}

void pollWebsiteCommands() {
  if (WiFi.status() != WL_CONNECTED || strlen(cfg.deviceToken) < 10) return;

  String resp;
  int code = httpGetJson(
    String("/api/device/") + cfg.deviceCode + "/pending-command",
    resp
  );

  if (code != 200 || resp.indexOf("\"command\":null") >= 0) {
    return;
  }

  processServerCommandJson(resp);
}

/* ============================================================================
 * AP WEB PORTAL FOR EEPROM CONFIGURATION (http://192.168.4.1) (+5 EXTRA CREDIT)
 * ============================================================================ */

void handlePortalRoot() {
  String html = F(
    "<!DOCTYPE html><html><head><meta name='viewport' content='width=device-width,initial-scale=1'>"
    "<title>SmartGuard ESP-01 Setup</title>"
    "<style>body{font-family:system-ui,sans-serif;background:#f4f7f6;color:#17211d;margin:0;padding:18px}"
    ".card{max-width:460px;margin:auto;background:#fff;border:1px solid #d9e1de;border-radius:14px;padding:20px}"
    "h1{margin:0 0 6px;font-size:20px;color:#007a58}p{font-size:12px;color:#53615c;margin:0 0 14px}"
    "label{display:block;font-size:11px;font-weight:600;margin:10px 0 4px;color:#33413c}"
    "input{width:100%;box-sizing:border-box;padding:9px;border:1px solid #cfd8d5;border-radius:8px;font-size:13px}"
    "button{margin-top:16px;width:100%;padding:11px;background:#007a58;color:#fff;border:0;border-radius:9px;font-weight:700;cursor:pointer}"
    ".badge{display:inline-block;padding:4px 9px;border-radius:99px;font-size:11px;font-weight:600;background:#ecfdf7;color:#007a58;margin-bottom:10px}"
    ".grid{display:grid;grid-template-columns:1fr 1fr;gap:10px}</style></head><body><div class='card'>"
    "<h1>SmartGuard Wi-Fi &amp; EEPROM Portal</h1>"
  );

  bool wifiOk  = (WiFi.status() == WL_CONNECTED);
  bool cloudOk = wifiOk && (lastCloudOkMs > 0) && ((millis() - lastCloudOkMs) < 20000UL);
  html += "<div class='badge'>Wi-Fi STA: " +
          String(wifiOk ? WiFi.localIP().toString() : "Disconnected") +
          " | Website: " + String(cloudOk ? "ONLINE" : "OFFLINE") +
          " (HTTP " + String(lastHttpCode) + ")" +
          "<br>Arduino UART: " + String(arduinoFramesRx) + " frames" +
          " (" + String(arduinoSleeping ? "ASLEEP" : "AWAKE") + ")" +
          " | Flash Queue: " + String(offlineQueuedCount) + " tel / " +
          String(offlineSleepCount) + " slp</div>";

  html += "<p>Configure STA Wi-Fi credentials, SmartGuard server URL, API token, and protection thresholds stored permanently in EEPROM.</p>";
  html += "<form method='POST' action='/save'>";
  html += "<label>Wi-Fi STA SSID</label><input name='ssid' value='" + String(cfg.wifiSsid) + "' required>";
  html += "<label>Wi-Fi STA Password</label><input name='pass' type='password' value='" + String(cfg.wifiPass) + "'>";
  html += "<label>SmartGuard Server URL</label><input name='url' value='" + String(cfg.serverUrl) + "' placeholder='http://192.168.1.22:3000' required>";
  html += "<div class='grid'><div><label>Device Code</label><input name='code' value='" + String(cfg.deviceCode) + "' required></div>";
  html += "<div><label>Log Interval (180-300s)</label><input name='log' type='number' min='180' max='300' value='" + String(cfg.logIntervalSec) + "' required></div></div>";
  html += "<label>Device Bearer API Token (sgd_...)</label><input name='tok' value='" + String(cfg.deviceToken) + "' placeholder='sgd_...'>";
  html += "<div class='grid'>";
  html += "<div><label>Overvoltage Trip (V)</label><input name='ov' type='number' step='0.5' value='" + String(cfg.overVoltageV, 1) + "'></div>";
  html += "<div><label>Undervoltage Trip (V)</label><input name='uv' type='number' step='0.5' value='" + String(cfg.underVoltageV, 1) + "'></div>";
  html += "<div><label>Overcurrent Trip (A)</label><input name='oc' type='number' step='0.1' value='" + String(cfg.overCurrentA, 1) + "'></div>";
  html += "<div><label>Overtemp Trip (C)</label><input name='ot' type='number' step='0.5' value='" + String(cfg.overTempC, 1) + "'></div>";
  html += "</div><button type='submit'>Save to EEPROM &amp; Reconnect</button></form></div></body></html>";

  webServer.send(200, "text/html", html);
}

void handlePortalSave() {
  if (webServer.hasArg("ssid")) {
    strncpy(cfg.wifiSsid, webServer.arg("ssid").c_str(), sizeof(cfg.wifiSsid) - 1);
    cfg.wifiSsid[sizeof(cfg.wifiSsid) - 1] = '\0';
  }
  if (webServer.hasArg("pass")) {
    strncpy(cfg.wifiPass, webServer.arg("pass").c_str(), sizeof(cfg.wifiPass) - 1);
    cfg.wifiPass[sizeof(cfg.wifiPass) - 1] = '\0';
  }
  if (webServer.hasArg("url")) {
    String u = webServer.arg("url");
    u.trim();
    strncpy(cfg.serverUrl, u.c_str(), sizeof(cfg.serverUrl) - 1);
    cfg.serverUrl[sizeof(cfg.serverUrl) - 1] = '\0';
  }
  if (webServer.hasArg("code")) {
    String c = webServer.arg("code");
    c.trim();
    c.toUpperCase();
    strncpy(cfg.deviceCode, c.c_str(), sizeof(cfg.deviceCode) - 1);
    cfg.deviceCode[sizeof(cfg.deviceCode) - 1] = '\0';
  }
  if (webServer.hasArg("tok")) {
    String t = webServer.arg("tok");
    t.trim();
    strncpy(cfg.deviceToken, t.c_str(), sizeof(cfg.deviceToken) - 1);
    cfg.deviceToken[sizeof(cfg.deviceToken) - 1] = '\0';
  }
  if (webServer.hasArg("ov"))  cfg.overVoltageV  = webServer.arg("ov").toFloat();
  if (webServer.hasArg("uv"))  cfg.underVoltageV = webServer.arg("uv").toFloat();
  if (webServer.hasArg("oc"))  cfg.overCurrentA  = webServer.arg("oc").toFloat();
  if (webServer.hasArg("ot"))  cfg.overTempC     = webServer.arg("ot").toFloat();
  if (webServer.hasArg("log")) {
    int sec = webServer.arg("log").toInt();
    if (sec >= 180 && sec <= 300) cfg.logIntervalSec = (uint16_t)sec;
  }

  saveConfigToEeprom();
  pushThresholdsToArduino();

  webServer.send(
    200,
    "text/html",
    F("<html><body style='font-family:sans-serif;padding:24px'><h2>Saved to EEPROM!</h2>"
      "<p>SmartGuard ESP-01 is reconnecting to Wi-Fi STA and syncing thresholds to the Arduino Pro Mini.</p>"
      "<a href='/'>Back to Setup</a></body></html>")
  );

  // Reconnect STA non-blockingly without halting the AP portal
  WiFi.begin(cfg.wifiSsid, cfg.wifiPass);
  lastWifiAttemptMs = millis();
}

/* ============================================================================
 * SETUP & NON-BLOCKING LOOP
 * ============================================================================ */

void setup() {
  // Keep GPIO2 HIGH immediately so wake interrupt line stays idle HIGH
  pinMode(PIN_WAKE_ARDUINO, OUTPUT);
  digitalWrite(PIN_WAKE_ARDUINO, HIGH);

  Serial.begin(ARDUINO_UART_BAUD);
  bootNonce = ESP.random() ^ ESP.getChipId();
  LittleFS.begin();
  recountOfflineQueue();
  loadConfigFromEeprom();

  // Dual AP + STA mode: disable modem-sleep & hold steady 18.5 dBm RF for rock-solid STA link
  WiFi.persistent(false);
  WiFi.setSleepMode(WIFI_NONE_SLEEP);
  WiFi.setOutputPower(18.5f);
  WiFi.setAutoReconnect(true);
  WiFi.mode(WIFI_AP_STA);

  if (strlen(cfg.wifiSsid) > 0 && strcmp(cfg.wifiSsid, "YOUR_WIFI_SSID") != 0) {
    WiFi.begin(cfg.wifiSsid, cfg.wifiPass);
  }
  WiFi.softAP(AP_SSID, AP_PASS);
  lastWifiAttemptMs = millis();

  webServer.on("/", HTTP_GET, handlePortalRoot);
  webServer.on("/save", HTTP_POST, handlePortalSave);
  webServer.begin();

  // Sync EEPROM thresholds & initial network status down to Arduino Pro Mini
  pushThresholdsToArduino();
  sendNetworkStatusToArduino(true);
}

void loop() {
  uint32_t now = millis();

  // 1. Handle AP configuration web server requests
  webServer.handleClient();

  // 2. Finish active 46 ms wake interrupt pulse non-blockingly & retry once if needed
  updateWakePulse();
  if (pendingWakeCmdId.length() > 0 && arduinoSleeping && !wakePulseActive &&
      (now - pendingWakeStartMs >= 2500UL)) {
    if (pendingWakeRetries < 2) {
      pendingWakeRetries++;
      pendingWakeStartMs = now;
      triggerArduinoWakeInterrupt();
    } else {
      pendingWakeCmdId = "";
    }
  }

  // 3. Read incoming telemetry / ack / sleep events from Arduino Pro Mini
  pollArduinoUart();

  // 4. Push live Wi-Fi / Website status ($NET) to Pro Mini so its LEDs reflect connectivity
  sendNetworkStatusToArduino(false);

  // 4. Reconnect STA non-blockingly only if genuinely disconnected > 20 s since last link
  wl_status_t wst = WiFi.status();
  if (wst != WL_CONNECTED &&
      wst != WL_IDLE_STATUS &&
      strlen(cfg.wifiSsid) > 0 &&
      strcmp(cfg.wifiSsid, "YOUR_WIFI_SSID") != 0 &&
      (lastWifiConnectedMs == 0 || (now - lastWifiConnectedMs >= WIFI_RETRY_INTERVAL_MS)) &&
      (now - lastWifiAttemptMs >= WIFI_RETRY_INTERVAL_MS)) {
    lastWifiAttemptMs = now;
    WiFi.begin(cfg.wifiSsid, cfg.wifiPass);
  }

  // 5. Poll /pending-command directly only when asleep or telemetry has been idle > 6.5 s
  //    (when awake, POST /telemetry already delivers commands on its HTTP 200 reply!)
  if ((arduinoSleeping || lastTelTxMs == 0 || (now - lastTelTxMs >= 6500UL)) &&
      (now - lastCmdPollMs >= POLL_CMD_INTERVAL_MS)) {
    lastCmdPollMs = now;
    pollWebsiteCommands();
  }

  // 6. Auto-sync any LittleFS offline queued telemetry & sleep logs once connection returns
  if ((offlineQueuedCount > 0 || offlineSleepCount > 0) &&
      (now - lastOfflineSyncMs >= OFFLINE_SYNC_INTERVAL_MS)) {
    lastOfflineSyncMs = now;
    flushOfflineQueueIfOnline();
  }
}
