#ifndef SMARTGUARD_COMM_H
#define SMARTGUARD_COMM_H

#include <Arduino.h>
#include <SoftwareSerial.h>
#include <SmartGuardSensors.h>

/*
 * ============================================================================
 * SmartGuardComm — Standalone OOP ESP-01 AT-Command HTTP/Wi-Fi Library
 *
 * Drives an ESP-01 (ESP8266) running factory AT firmware at 9600 baud
 * (AT+UART_DEF=9600,8,1,0,0) directly from the Arduino over SoftwareSerial:
 *   - 100% Non-Blocking millis() state machine (zero delay() calls!)
 *   - Connects to 2.4 GHz Wi-Fi via AT+CWMODE=1 / AT+CIPMUX=0 / AT+CWJAP
 *   - Sends HTTP/1.0 telemetry, command ACKs, sensor checks, and sleep events
 *     to http://smartguard.xzynetic.engineer:80 with Bearer authentication
 *   - Polls /api/device/<code >/pending-command automatically for web controls
 *   - Stores all static strings in AVR Flash PROGMEM for minimal SRAM footprint
 * ============================================================================
 */

// --- Wi-Fi & SmartGuard Server Credentials (Stored in Flash PROGMEM) ---
#define SG_WIFI_SSID      "GlobeAtHome_797c0_2.4"
#define SG_WIFI_PASS      "a7ejKHfg"
#define SG_SERVER_HOST    "smartguard.xzynetic.engineer"
#define SG_SERVER_PORT    80
#define SG_DEVICE_CODE    "SG-458357"
#define SG_DEVICE_TOKEN   "sgd_e436bd429a15a75935b378a73cfd9e730a3dbb496deaefac30e830637209c51e"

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

struct IncomingCommand {
  char cmdId[38];
  char command[22];
  char value[12];
};

struct IncomingConfig {
  float    overVoltageV;
  float    underVoltageV;
  float    overCurrentA;
  float    overTempC;
  uint16_t logIntervalSec;
};

struct NetworkStatus {
  bool     wifiConnected;
  bool     cloudOnline;
  int16_t  lastHttpCode;
  uint32_t lastUpdateMs;
};

class SmartGuardComm {
public:
  SmartGuardComm(uint8_t rxPin, uint8_t txPin);

  void begin(uint32_t baud = 9600, Stream* debugSerial = NULL);
  void poll();

  // True while an AT/HTTP transfer is actively using SoftwareSerial
  // (caller can briefly pause 1-Wire sensor reads to prevent RX bit jitter)
  bool isBusy() const;
  bool isEspResponding() const;
  bool isWifiConnected() const;
  bool isCloudOnline() const;
  void triggerCommandPoll() { _lastPollCmdMs = 0; }
  void setPollHoldMs(uint16_t holdMs) {
    _pollHoldMs      = (holdMs > 30000U) ? 30000U : holdMs;
    _autoPollEnabled = (_pollHoldMs > 0);
  }
  bool startSleepLongPoll(uint16_t holdMs);
  bool isSleepPollArmed() const;
  void cancelIdlePoll();
  void abortPendingTransaction();
  bool hasSerialData() { return _serial.available() > 0; }
  bool wasLastHttpOk() const { return _lastHttpOk; }

  bool hasCommand() const;
  bool readCommand(IncomingCommand& outCmd);

  bool hasNetworkUpdate() const;
  bool readNetworkStatus(NetworkStatus& outNet);
  const NetworkStatus& getNetworkStatus() const;

  bool sendTelemetry(
    const SensorReadings& readings,
    bool relayOn,
    bool buzzerOn,
    LedColor ledColor,
    uint8_t ledBrightness,
    SystemMode mode,
    SafetyState safety,
    bool isScheduledLog,
    uint32_t uptimeSec
  );

  bool sendCommandAck(
    const char* cmdId,
    bool accepted,
    SystemMode mode,
    bool relayOn,
    bool buzzerOn,
    LedColor ledColor,
    uint8_t ledBrightness,
    bool isSleeping,
    SafetyState safety,
    const __FlashStringHelper* message
  );

  void sendSensorCheckAck(
    const char* cmdId,
    const SensorReadings& readings,
    SystemMode mode,
    bool relayOn,
    bool buzzerOn,
    LedColor ledColor,
    uint8_t ledBrightness,
    SafetyState safety
  );

  bool sendSleepEvent(bool enteringSleep, bool relayOn, const __FlashStringHelper* source);
  bool sendModeEvent(
    SystemMode mode,
    bool relayOn,
    bool buzzerOn,
    LedColor ledColor,
    uint8_t ledBrightness,
    SafetyState safety,
    const __FlashStringHelper* source
  );

  static const char* modeToFlash(SystemMode mode);
  static const char* safetyToFlash(SafetyState safety);
  static const char* ledToFlash(LedColor color);

  static const __FlashStringHelper* modeToStr(SystemMode mode);
  static const __FlashStringHelper* safetyToStr(SafetyState safety);
  static const __FlashStringHelper* ledToStr(LedColor color);

private:
  enum AtState : uint8_t {
    AT_BOOT_SETTLE = 0,
    AT_SEND_AT,
    AT_WAIT_AT,
    AT_SEND_ATE0,
    AT_WAIT_ATE0,
    AT_SEND_CWMODE,
    AT_WAIT_CWMODE,
    AT_SEND_CIPMUX,
    AT_WAIT_CIPMUX,
    AT_SEND_CWJAP_Q,
    AT_WAIT_CWJAP_Q,
    AT_SEND_CWJAP,
    AT_WAIT_CWJAP,
    AT_RETRY_WAIT,
    AT_IDLE,
    AT_TCP_START,
    AT_WAIT_TCP_START,
    AT_TCP_SEND_LEN,
    AT_WAIT_SEND_PROMPT,
    AT_WAIT_HTTP_RESP,
    AT_TCP_CLOSE,
    AT_WAIT_TCP_CLOSE
  };

  enum HttpEndpoint : uint8_t {
    EP_NONE = 0,
    EP_POLL_CMD,
    EP_TELEMETRY,
    EP_CMD_ACK,
    EP_SLEEP_EVENT
  };

  SoftwareSerial _serial;
  Stream*        _dbg;

  static const uint16_t RX_BUF_SIZE  = 224;
  static const uint16_t JSON_BUF_MAX = 104;
  static const uint16_t TX_BODY_MAX  = 304;

  char     _rxBuf[RX_BUF_SIZE];
  uint16_t _rxPos;

  char     _jsonBuf[JSON_BUF_MAX];
  uint8_t  _jsonPos;
  int8_t   _jsonDepth;
  bool     _inHttpBody;
  bool     _gotCompleteBody;

  char         _txBody[TX_BODY_MAX];
  uint16_t     _txBodyLen;
  HttpEndpoint _activeEndpoint;
  bool         _activeIsPost;

  AtState  _state;
  uint32_t _stateEnterMs;
  uint32_t _lastRxByteMs;
  uint32_t _lastPollCmdMs;
  uint32_t _retryWaitMs;
  uint16_t _pollHoldMs;
  bool     _autoPollEnabled;

  bool     _espAtAlive;
  bool     _cwjapMatched;
  bool     _sawClosed;
  bool     _sawSendOk;
  bool     _lastHttpOk;
  int16_t  _httpCode;
  uint8_t  _consecFails;
  uint8_t  _txRetries;

  bool            _cmdReady;
  IncomingCommand _pendingCmd;
  char            _lastCmdId[38];
  uint32_t        _lastCmdHandledMs;

  bool           _netReady;
  NetworkStatus  _netStatus;

  void _enterState(AtState next);
  void _flushSerialRx();
  void _processLine(char* line);
  void _handleHttpResponseLine(const char* line);
  void _parseCommandJson(const char* json);
  bool _extractJsonField(const char* json, const char* keyPgm, char* out, size_t outSize);
  void _startHttpTransaction(HttpEndpoint ep, bool isPost);
  uint16_t _computeHttpRequestLen() const;
  void _writeHttpRequest();
  void _finishHttpTransaction(bool ok);
  void _markNetworkChanged(bool wifiOk, bool cloudOk, int16_t httpCode);
  const char* _endpointPathPgm(HttpEndpoint ep) const;
};

#endif // SMARTGUARD_COMM_H
