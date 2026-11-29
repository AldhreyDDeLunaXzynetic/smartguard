/*
 * ============================================================================
 * SMARTGUARD — ESP32 ALWAYS-AWAKE WI-FI BRIDGE & AP/EEPROM PORTAL
 *
 * Drop-in Wi-Fi bridge replacement for the ESP-01, wired to Arduino Pro Mini:
 *   - ESP32 GPIO17 (TX2) -> Pro Mini D10 (RX)  [direct 3.3V -> 5V input OK]
 *   - ESP32 GPIO16 (RX2) <- R9(1K)/R10(2K) divider <- Pro Mini D11 (TX)
 *   - ESP32 GND          -> Common PCB GND (shared with Pro Mini GND!)
 *   - ESP32 5V / VIN     <- 5V supply (or USB during bench testing)
 *   - ESP32 GPIO4        <- cathode of 1N5819/1N4148 diode <- Pro Mini D2 (SW1)
 *                           (optional: enables remote WAKE from website)
 *
 * Key Advantages Over ESP-01:
 *   1. Dedicated Hardware Serial2 (GPIO16/17) for Pro Mini UART at 9600 baud
 *   2. USB Serial Monitor stays FREE at 115200 baud for live debug logs!
 *   3. Onboard Blue LED (GPIO2) shows Wi-Fi & Website status at a glance
 *   4. Sends live $NET heartbeats to Pro Mini so Pro Mini R-Y-G LEDs show status
 *   5. Same AP Setup Portal (SSID: SmartGuard-Setup / pass: smartguard @ 192.168.4.1)
 *      and 37.5+ hour LittleFS offline flash buffer (no SD card required!)
 *
 * Arduino IDE Board Settings:
 *   Board: ESP32 Dev Module (or DOIT ESP32 DEVKIT V1)
 *   Upload Speed: 115200 (or 921600)
 *   Serial Monitor: 115200 baud
 * ============================================================================
 */

#include <WiFi.h>
#include <WebServer.h>
#include <HTTPClient.h>
#include <WiFiClient.h>
#include <WiFiClientSecure.h>
#include <EEPROM.h>
#include <LittleFS.h>

/* ============================================================================
 * HARDWARE PINS & TIMING CONSTANTS
 * ============================================================================ */

#define PIN_ARDUINO_RX2          16       // ESP32 RX2 <- 1K/2K divider <- Pro Mini D11 (TX)
#define PIN_ARDUINO_TX2          17       // ESP32 TX2 -> Pro Mini D10 (RX)
#define PIN_WAKE_ARDUINO         4        // ESP32 GPIO4 <- diode cathode <- Pro Mini D2 (SW1)
#define PIN_STATUS_LED           2        // ESP32 onboard blue LED

#define ARDUINO_UART_BAUD        9600
#define USB_DEBUG_BAUD           115200
#define EEPROM_TOTAL_BYTES       512
#define EEPROM_MAGIC             0x53473332UL // "SG32"

#define AP_SSID                  "SmartGuard-Setup"
#define AP_PASS                  "smartguard"

#define POLL_CMD_INTERVAL_MS     2500UL
#define NET_STATUS_INTERVAL_MS   3000UL
#define WIFI_RETRY_INTERVAL_MS   15000UL
#define OFFLINE_SYNC_INTERVAL_MS 15000UL
#define WAKE_PULSE_DURATION_MS   35UL     // <= 50 ms non-blocking interrupt pulse
#define MAX_OFFLINE_QUEUE_LINES  750      // 750 x 3 min = 37.5 hours in LittleFS
#define MAX_OFFLINE_SLEEP_LINES  100      // Stores 100 offline sleep/wake events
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
  char     deviceToken[84];   // sgd_...
  float    overVoltageV;
  float    underVoltageV;
  float    overCurrentA;
  float    overTempC;
  uint16_t logIntervalSec;    // 180..300 seconds (3-5 min)
  uint16_t checksum;
};

EspConfig cfg;
WebServer webServer(80);

/* ============================================================================
 * RUNTIME STATE (NON-BLOCKING)
 * ============================================================================ */

char    uartBuf[160];
uint8_t uartPos     = 0;
bool    uartInFrame = false;

uint32_t lastCmdPollMs       = 0;
uint32_t lastWifiAttemptMs   = 0;
uint32_t lastOfflineSyncMs   = 0;
uint32_t lastNetStatusPushMs = 0;
uint32_t lastCloudOkMs       = 0;
uint32_t lastLedBlinkMs      = 0;
bool     statusLedState      = false;
int      lastHttpCode        = 0;
bool     lastSentWifiOk      = false;
bool     lastSentCloudOk     = false;
uint32_t arduinoFramesRx     = 0;

bool     wakePulseActive     = false;
uint32_t wakePulseStartMs    = 0;

bool     arduinoSleeping     = false;
String   pendingWakeCmdId    = "";
String   lastHandledCmdId    = "";
uint32_t lastHandledCmdMs    = 0;
uint32_t bootNonce           = 0;
uint32_t telemetrySeq        = 0;
uint32_t lastOfflineTelMs    = 0;
uint32_t offlineQueuedCount  = 0;
uint32_t offlineSleepCount   = 0;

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
  cfg.underVoltageV  = 190.0f;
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
 * ARDUINO FRAMED UART PROTOCOL HELPERS (OVER Serial2: GPIO16 RX2 / GPIO17 TX2)
 * ============================================================================ */

uint8_t computeXor(const char* payload) {
  uint8_t chk = 0;
  while (*payload) chk ^= (uint8_t)(*payload++);
  return chk;
}

void sendFrameToArduino(const String& payload) {
  uint8_t chk = computeXor(payload.c_str());
  Serial2.print('$');
  Serial2.print(payload);
  Serial2.print('*');
  if (chk < 0x10) Serial2.print('0');
  Serial2.println(chk, HEX);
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
  uint32_t now = millis();
  bool wifiOk  = (WiFi.status() == WL_CONNECTED);
  bool cloudOk = wifiOk && (lastCloudOkMs > 0) && ((now - lastCloudOkMs) < 20000UL);

  if (force ||
      wifiOk != lastSentWifiOk ||
      cloudOk != lastSentCloudOk ||
      (now - lastNetStatusPushMs >= NET_STATUS_INTERVAL_MS)) {
    bool changed = (wifiOk != lastSentWifiOk || cloudOk != lastSentCloudOk);
    lastSentWifiOk      = wifiOk;
    lastSentCloudOk     = cloudOk;
    lastNetStatusPushMs = now;

    String payload = String("NET,") +
                     (wifiOk ? "1" : "0") + "," +
                     (cloudOk ? "1" : "0") + "," +
                     String(lastHttpCode);
    sendFrameToArduino(payload);

    if (changed) {
      Serial.print(F("[ESP32] Network state -> Wi-Fi: "));
      Serial.print(wifiOk ? WiFi.localIP().toString() : String("DISCONNECTED"));
      Serial.print(F(" | Website: "));
      Serial.print(cloudOk ? F("ONLINE") : F("OFFLINE"));
      Serial.print(F(" (HTTP "));
      Serial.print(lastHttpCode);
      Serial.println(F(")"));
    }
  }
}

void updateStatusLed() {
  uint32_t now = millis();
  bool wifiOk  = (WiFi.status() == WL_CONNECTED);
  bool cloudOk = wifiOk && (lastCloudOkMs > 0) && ((now - lastCloudOkMs) < 20000UL);

  if (cloudOk) {
    if (!statusLedState) {
      statusLedState = true;
      digitalWrite(PIN_STATUS_LED, HIGH); // Solid ON = Website ONLINE
    }
  } else if (wifiOk) {
    if (now - lastLedBlinkMs >= 200UL) {
      lastLedBlinkMs = now;
      statusLedState = !statusLedState;
      digitalWrite(PIN_STATUS_LED, statusLedState ? HIGH : LOW); // Fast blink = Wi-Fi OK
    }
  } else {
    if (now - lastLedBlinkMs >= 700UL) {
      lastLedBlinkMs = now;
      statusLedState = !statusLedState;
      digitalWrite(PIN_STATUS_LED, statusLedState ? HIGH : LOW); // Slow blink = Connecting Wi-Fi
    }
  }
}

/* ============================================================================
 * NON-BLOCKING HARDWARE INTERRUPT WAKE PULSE ON GPIO4
 * ============================================================================ */

void triggerArduinoWakeInterrupt() {
  // Pull GPIO4 LOW briefly -> diode conducts -> pulls Pro Mini D2 (INT0) LOW -> WAKE!
  pinMode(PIN_WAKE_ARDUINO, OUTPUT);
  digitalWrite(PIN_WAKE_ARDUINO, LOW);
  wakePulseActive  = true;
  wakePulseStartMs = millis();
  Serial.println(F("[ESP32] Triggered Pro Mini hardware wake pulse on GPIO4"));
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
    WiFiClientSecure client;
    client.setInsecure();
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
  } else {
    Serial.print(F("[ESP32] POST "));
    Serial.print(path);
    Serial.print(F(" -> HTTP "));
    Serial.println(code);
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
    WiFiClientSecure client;
    client.setInsecure();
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
  } else {
    Serial.print(F("[ESP32] GET "));
    Serial.print(path);
    Serial.print(F(" -> HTTP "));
    Serial.println(code);
  }
  return code;
}

/* ============================================================================
 * LITTLEFS OFFLINE QUEUE + AUTOMATIC SYNC (37.5+ HOURS — NO SD CARD NEEDED!)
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
  json.remove(json.length() - 1);
  if (qMs > 0 && nowMs >= qMs) {
    uint32_t ageSec = (nowMs - qMs) / 1000UL;
    if (ageSec < 604800UL) {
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
  if (offlineQueuedCount >= MAX_OFFLINE_QUEUE_LINES) return;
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
  if (offlineSleepCount >= MAX_OFFLINE_SLEEP_LINES) return;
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
 * SIMPLE FLAT JSON FIELD EXTRACTOR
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
 * HANDLE FRAMES RECEIVED FROM ARDUINO PRO MINI (OVER Serial2)
 * ============================================================================ */

void handleArduinoLine(char* line) {
  char* star = strchr(line, '*');
  if (star != NULL) {
    *star = '\0';
    uint8_t expected = (uint8_t)strtoul(star + 1, NULL, 16);
    if (expected != computeXor(line)) {
      Serial.println(F("[ESP32] Dropped UART frame (bad XOR checksum)"));
      return;
    }
  }

  char* type = strtok(line, ",");
  if (!type) return;
  arduinoFramesRx++;

  if (strcmp(type, "TEL") == 0) {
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
    String clientRecId = String("esp32_") + cfg.deviceCode + "_" +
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
    body += "\"sensorsPowered\":true,";
    body += "\"operatingMode\":\"" + String(modeStr) + "\",";
    body += "\"safetyState\":\"" + String(safeStr) + "\",";
    body += "\"isScheduledLog\":" + String(atoi(logStr) ? "true" : "false") + ",";
    body += "\"uptimeS\":" + String(upStr) + ",";
    body += "\"clientRecordId\":\"" + clientRecId + "\"";
    body += "}";

    String resp;
    String path = String("/api/device/") + cfg.deviceCode + "/telemetry";
    int code = httpPostJson(path, body, resp);
    Serial.print(F("[ESP32] TEL -> V="));
    Serial.print(vStr);
    Serial.print(F(" I="));
    Serial.print(iStr);
    Serial.print(F(" T="));
    Serial.print(tStr);
    Serial.print(F(" mode="));
    Serial.print(modeStr);
    Serial.print(F(" -> HTTP "));
    Serial.println(code);

    if (code < 200 || code >= 300) {
      bool isSched = (atoi(logStr) != 0);
      uint32_t minGapMs = (uint32_t)cfg.logIntervalSec * 1000UL;
      if (isSched || lastOfflineTelMs == 0 || (millis() - lastOfflineTelMs >= minGapMs)) {
        enqueueOfflineTelemetry(body);
      }
    }
  } else if (strcmp(type, "ACK") == 0) {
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
    int code = httpPostJson(String("/api/device/") + cfg.deviceCode + "/command-ack", body, resp);
    Serial.print(F("[ESP32] ACK cmd="));
    Serial.print(idStr);
    Serial.print(F(" -> HTTP "));
    Serial.println(code);
  } else if (strcmp(type, "CHK") == 0) {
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
      Serial.println(F("[ESP32] Pro Mini entered SLEEP"));
      if (arg1 && strcmp(arg1, "WEB") != 0) {
        telemetrySeq++;
        String slpId = String("espslp_") + cfg.deviceCode + "_" +
                       String(bootNonce, HEX) + "_" + String(telemetrySeq);
        String body = String("{\"event\":\"SLEEP_START\",\"triggerSource\":\"") + arg1 +
                      "\",\"clientRecordId\":\"" + slpId + "\"}";
        String resp;
        int code = httpPostJson(String("/api/device/") + cfg.deviceCode + "/sleep-event", body, resp);
        if (code < 200 || code >= 300) {
          enqueueOfflineSleepEvent(body);
        }
      }
    } else if (strcmp(evType, "WAKE") == 0) {
      arduinoSleeping = false;
      Serial.println(F("[ESP32] Pro Mini WOKE UP"));
      if (pendingWakeCmdId.length() > 0) {
        String body = "{";
        body += "\"commandId\":\"" + pendingWakeCmdId + "\",";
        body += "\"status\":\"ACKNOWLEDGED\",";
        body += "\"operatingMode\":\"AUTO\",";
        body += "\"isSleeping\":false,";
        body += "\"sensorsPowered\":true,";
        body += "\"ledState\":\"GREEN\",";
        body += "\"message\":\"Arduino woke via ESP32 hardware interrupt\"";
        body += "}";
        pendingWakeCmdId = "";
        String resp;
        httpPostJson(String("/api/device/") + cfg.deviceCode + "/command-ack", body, resp);
      } else {
        String wakeSrc = arg1 ? String(arg1) : String("BUTTON_INTERRUPT");
        telemetrySeq++;
        String slpId = String("espslp_") + cfg.deviceCode + "_" +
                       String(bootNonce, HEX) + "_" + String(telemetrySeq);
        String body = "{\"event\":\"WAKE\",\"wakeSource\":\"" + wakeSrc +
                      "\",\"clientRecordId\":\"" + slpId + "\"}";
        String resp;
        int code = httpPostJson(String("/api/device/") + cfg.deviceCode + "/sleep-event", body, resp);
        if (code < 200 || code >= 300) {
          enqueueOfflineSleepEvent(body);
        }
      }
    } else if (strcmp(evType, "MODE") == 0 && arg1) {
      String body = "{\"operatingMode\":\"" + String(arg1) + "\",\"syncSource\":\"HARDWARE_BUTTON\"}";
      String resp;
      httpPostJson(String("/api/device/") + cfg.deviceCode + "/telemetry", body, resp);
      Serial.print(F("[ESP32] Pro Mini hardware button mode -> "));
      Serial.println(arg1);
      (void)arg2;
    }
  }
}

void pollArduinoUart() {
  uint8_t count = 0;
  while (Serial2.available() > 0 && count < 64) {
    char c = (char)Serial2.read();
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

  String cmdId   = extractJsonString(resp, "id");
  String cmdType = extractJsonString(resp, "type");
  String cmdVal  = extractJsonString(resp, "value");

  if (cmdId.length() == 0 || cmdType.length() == 0) return;
  if (cmdId == lastHandledCmdId && (millis() - lastHandledCmdMs < 15000UL)) return;
  lastHandledCmdId = cmdId;
  lastHandledCmdMs = millis();

  Serial.print(F("[ESP32] Website command -> "));
  Serial.print(cmdType);
  if (cmdVal.length() > 0) {
    Serial.print('=');
    Serial.print(cmdVal);
  }
  Serial.println();

  if (cmdType == "WAKE_CMD") {
    if (arduinoSleeping) {
      pendingWakeCmdId = cmdId;
      triggerArduinoWakeInterrupt();
    } else {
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

  sendFrameToArduino("CMD," + cmdId + "," + cmdType + "," + cmdVal);
}

/* ============================================================================
 * AP WEB PORTAL FOR EEPROM CONFIGURATION (http://192.168.4.1)
 * ============================================================================ */

void handlePortalRoot() {
  String html = F(
    "<!DOCTYPE html><html><head><meta name='viewport' content='width=device-width,initial-scale=1'>"
    "<title>SmartGuard ESP32 Setup</title>"
    "<style>body{font-family:system-ui,sans-serif;background:#f4f7f6;color:#17211d;margin:0;padding:18px}"
    ".card{max-width:460px;margin:auto;background:#fff;border:1px solid #d9e1de;border-radius:14px;padding:20px}"
    "h1{margin:0 0 6px;font-size:20px;color:#007a58}p{font-size:12px;color:#53615c;margin:0 0 14px}"
    "label{display:block;font-size:11px;font-weight:600;margin:10px 0 4px;color:#33413c}"
    "input{width:100%;box-sizing:border-box;padding:9px;border:1px solid #cfd8d5;border-radius:8px;font-size:13px}"
    "button{margin-top:16px;width:100%;padding:11px;background:#007a58;color:#fff;border:0;border-radius:9px;font-weight:700;cursor:pointer}"
    ".badge{display:inline-block;padding:6px 10px;border-radius:10px;font-size:11px;font-weight:600;background:#ecfdf7;color:#007a58;margin-bottom:10px;line-height:1.5}"
    ".grid{display:grid;grid-template-columns:1fr 1fr;gap:10px}</style></head><body><div class='card'>"
    "<h1>SmartGuard ESP32 Wi-Fi Portal</h1>"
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
  html += "<label>SmartGuard Server URL</label><input name='url' value='" + String(cfg.serverUrl) + "' placeholder='http://smartguard.xzynetic.engineer' required>";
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
      "<p>SmartGuard ESP32 is reconnecting to Wi-Fi STA and syncing thresholds to the Arduino Pro Mini.</p>"
      "<a href='/'>Back to Setup</a></body></html>")
  );

  WiFi.begin(cfg.wifiSsid, cfg.wifiPass);
  lastWifiAttemptMs = millis();
}

/* ============================================================================
 * SETUP & NON-BLOCKING LOOP
 * ============================================================================ */

void setup() {
  pinMode(PIN_STATUS_LED, OUTPUT);
  digitalWrite(PIN_STATUS_LED, LOW);

  // Keep wake interrupt line idle HIGH
  pinMode(PIN_WAKE_ARDUINO, OUTPUT);
  digitalWrite(PIN_WAKE_ARDUINO, HIGH);

  Serial.begin(USB_DEBUG_BAUD);
  Serial2.begin(ARDUINO_UART_BAUD, SERIAL_8N1, PIN_ARDUINO_RX2, PIN_ARDUINO_TX2);

  delay(50);
  Serial.println(F("\n=== SmartGuard ESP32 Wi-Fi Bridge Booting ==="));

  bootNonce = esp_random() ^ (uint32_t)(ESP.getEfuseMac() & 0xFFFFFFFFULL);
  if (LittleFS.begin(true)) {
    recountOfflineQueue();
  }
  loadConfigFromEeprom();

  WiFi.persistent(false);
  WiFi.setAutoReconnect(true);
  WiFi.mode(WIFI_AP_STA);
  WiFi.softAP(AP_SSID, AP_PASS);

  Serial.print(F("[ESP32] AP Portal: "));
  Serial.print(AP_SSID);
  Serial.print(F(" @ http://"));
  Serial.println(WiFi.softAPIP());

  if (strlen(cfg.wifiSsid) > 0 && strcmp(cfg.wifiSsid, "YOUR_WIFI_SSID") != 0) {
    Serial.print(F("[ESP32] Connecting to Wi-Fi STA: "));
    Serial.println(cfg.wifiSsid);
    WiFi.begin(cfg.wifiSsid, cfg.wifiPass);
  }
  lastWifiAttemptMs = millis();

  webServer.on("/", HTTP_GET, handlePortalRoot);
  webServer.on("/save", HTTP_POST, handlePortalSave);
  webServer.begin();

  pushThresholdsToArduino();
  sendNetworkStatusToArduino(true);
}

void loop() {
  uint32_t now = millis();

  // 1. Handle AP configuration web server requests
  webServer.handleClient();

  // 2. Finish active 35 ms wake interrupt pulse non-blockingly
  updateWakePulse();

  // 3. Read incoming telemetry / ack / sleep events from Arduino Pro Mini (Serial2)
  pollArduinoUart();

  // 4. Push live Wi-Fi / Website status ($NET) to Pro Mini & update ESP32 LED
  sendNetworkStatusToArduino(false);
  updateStatusLed();

  // 5. Reconnect STA non-blockingly if Wi-Fi drops
  if (WiFi.status() != WL_CONNECTED &&
      strlen(cfg.wifiSsid) > 0 &&
      strcmp(cfg.wifiSsid, "YOUR_WIFI_SSID") != 0 &&
      (now - lastWifiAttemptMs >= WIFI_RETRY_INTERVAL_MS)) {
    lastWifiAttemptMs = now;
    Serial.print(F("[ESP32] Retrying Wi-Fi STA: "));
    Serial.println(cfg.wifiSsid);
    WiFi.begin(cfg.wifiSsid, cfg.wifiPass);
  }

  // 6. Poll website for pending commands (ESP32 stays awake even during Arduino SLEEP!)
  if (now - lastCmdPollMs >= POLL_CMD_INTERVAL_MS) {
    lastCmdPollMs = now;
    pollWebsiteCommands();
  }

  // 7. Auto-sync any LittleFS offline queued telemetry & sleep logs once online
  if ((offlineQueuedCount > 0 || offlineSleepCount > 0) &&
      (now - lastOfflineSyncMs >= OFFLINE_SYNC_INTERVAL_MS)) {
    lastOfflineSyncMs = now;
    flushOfflineQueueIfOnline();
  }
}
