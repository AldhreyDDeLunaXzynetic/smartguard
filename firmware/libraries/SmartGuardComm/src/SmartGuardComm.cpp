#include "SmartGuardComm.h"
#include <avr/pgmspace.h>
#include <stdlib.h>
#include <string.h>

static const uint32_t AT_POLL_CMD_INTERVAL_MS = 1500UL;

static const char PROGMEM STR_WIFI_SSID[]    = SG_WIFI_SSID;
static const char PROGMEM STR_WIFI_PASS[]    = SG_WIFI_PASS;
static const char PROGMEM STR_SERVER_HOST[]  = SG_SERVER_HOST;
static const char PROGMEM STR_DEVICE_CODE[]  = SG_DEVICE_CODE;
static const char PROGMEM STR_DEVICE_TOKEN[] = SG_DEVICE_TOKEN;

static const char PROGMEM PATH_POLL_CMD[]    = "/api/device/" SG_DEVICE_CODE "/pending-command";
static const char PROGMEM PATH_TELEMETRY[]   = "/api/device/" SG_DEVICE_CODE "/telemetry";
static const char PROGMEM PATH_CMD_ACK[]     = "/api/device/" SG_DEVICE_CODE "/command-ack";
static const char PROGMEM PATH_SLEEP_EVENT[] = "/api/device/" SG_DEVICE_CODE "/sleep-event";

static const char PROGMEM HDR_HTTP_VER[]     = " HTTP/1.0\r\nHost: " SG_SERVER_HOST "\r\nAuthorization: Bearer " SG_DEVICE_TOKEN "\r\n";
static const char PROGMEM HDR_GET_END[]      = "Connection: close\r\n\r\n";
static const char PROGMEM HDR_POST_CT[]      = "Content-Type: application/json\r\nConnection: close\r\nContent-Length: ";
static const char PROGMEM HDR_CRLF2[]        = "\r\n\r\n";

SmartGuardComm::SmartGuardComm(uint8_t rxPin, uint8_t txPin)
  : _serial(rxPin, txPin),
    _dbg(NULL),
    _rxPos(0),
    _jsonPos(0),
    _inHttpBody(false),
    _txBodyLen(0),
    _activeEndpoint(EP_NONE),
    _activeIsPost(false),
    _state(AT_BOOT_SETTLE),
    _stateEnterMs(0),
    _lastRxByteMs(0),
    _lastPollCmdMs(0),
    _retryWaitMs(2000UL),
    _espAtAlive(false),
    _cwjapMatched(false),
    _sawClosed(false),
    _httpCode(0),
    _consecFails(0),
    _txRetries(0),
    _cmdReady(false),
    _lastCmdHandledMs(0),
    _netReady(false)
{
  memset(_rxBuf,       0, sizeof(_rxBuf));
  memset(_jsonBuf,     0, sizeof(_jsonBuf));
  memset(_txBody,      0, sizeof(_txBody));
  memset(&_pendingCmd, 0, sizeof(_pendingCmd));
  memset(_lastCmdId,   0, sizeof(_lastCmdId));
  memset(&_netStatus,  0, sizeof(_netStatus));
}

void SmartGuardComm::begin(uint32_t baud, Stream* debugSerial) {
  _dbg = debugSerial;
  _serial.begin(baud);
  _serial.listen();
  _enterState(AT_BOOT_SETTLE);
  if (_dbg) {
    _dbg->println(F("[AT] SmartGuard ESP-01 AT client ready (9600 baud)"));
  }
}

bool SmartGuardComm::isBusy() const {
  return (_state != AT_IDLE && _state != AT_RETRY_WAIT && _state != AT_BOOT_SETTLE);
}

bool SmartGuardComm::isEspResponding() const {
  return _espAtAlive;
}

bool SmartGuardComm::isWifiConnected() const {
  return _netStatus.wifiConnected;
}

bool SmartGuardComm::isCloudOnline() const {
  return _netStatus.cloudOnline;
}

void SmartGuardComm::_enterState(AtState next) {
  _state        = next;
  _stateEnterMs = millis();
  _lastRxByteMs = _stateEnterMs;
}

void SmartGuardComm::_flushSerialRx() {
  while (_serial.available() > 0) {
    (void)_serial.read();
  }
  _rxPos = 0;
  _rxBuf[0] = '\0';
}

void SmartGuardComm::_markNetworkChanged(bool wifiOk, bool cloudOk, int16_t httpCode) {
  _netStatus.wifiConnected = wifiOk;
  _netStatus.cloudOnline   = cloudOk;
  _netStatus.lastHttpCode  = httpCode;
  _netStatus.lastUpdateMs  = millis();
  _netReady                = true;
}

const char* SmartGuardComm::_endpointPathPgm(HttpEndpoint ep) const {
  switch (ep) {
    case EP_TELEMETRY:   return PATH_TELEMETRY;
    case EP_CMD_ACK:     return PATH_CMD_ACK;
    case EP_SLEEP_EVENT: return PATH_SLEEP_EVENT;
    case EP_POLL_CMD:
    default:             return PATH_POLL_CMD;
  }
}

uint16_t SmartGuardComm::_computeHttpRequestLen() const {
  uint16_t len = 0;
  len += _activeIsPost ? 5U : 4U; // "POST " or "GET "
  len += strlen_P(_endpointPathPgm(_activeEndpoint));
  len += strlen_P(HDR_HTTP_VER);
  if (_activeIsPost) {
    len += strlen_P(HDR_POST_CT);
    char numBuf[8];
    itoa((int)_txBodyLen, numBuf, 10);
    len += strlen(numBuf);
    len += strlen_P(HDR_CRLF2);
    len += _txBodyLen;
  } else {
    len += strlen_P(HDR_GET_END);
  }
  return len;
}

void SmartGuardComm::_writeHttpRequest() {
  if (_activeIsPost) {
    _serial.print(F("POST "));
  } else {
    _serial.print(F("GET "));
  }
  _serial.print(reinterpret_cast<const __FlashStringHelper*>(_endpointPathPgm(_activeEndpoint)));
  _serial.print(reinterpret_cast<const __FlashStringHelper*>(HDR_HTTP_VER));
  if (_activeIsPost) {
    _serial.print(reinterpret_cast<const __FlashStringHelper*>(HDR_POST_CT));
    _serial.print(_txBodyLen);
    _serial.print(reinterpret_cast<const __FlashStringHelper*>(HDR_CRLF2));
    _serial.print(_txBody);
  } else {
    _serial.print(reinterpret_cast<const __FlashStringHelper*>(HDR_GET_END));
  }
}

void SmartGuardComm::_startHttpTransaction(HttpEndpoint ep, bool isPost) {
  _activeEndpoint = ep;
  _activeIsPost   = isPost;
  _httpCode       = 0;
  _sawClosed      = false;
  _txRetries      = 0;
  _jsonPos        = 0;
  _jsonBuf[0]     = '\0';
  _inHttpBody     = false;
  _enterState(AT_TCP_START);
}

void SmartGuardComm::_finishHttpTransaction(bool ok) {
  // Parse reassembled JSON body (immune to ESP-01 +IPD chunk splits!)
  if (_activeEndpoint == EP_POLL_CMD && _jsonPos > 0) {
    _jsonBuf[_jsonPos] = '\0';
    _parseCommandJson(_jsonBuf);
  }
  _jsonPos    = 0;
  _inHttpBody = false;

  bool httpOk = ok && (_httpCode >= 200 && _httpCode < 300);

  // Auto-retry failed command ACKs / sleep events immediately (no 15s wait!)
  if (!httpOk && _txBodyLen > 0 && _txRetries < 2 &&
      (_activeEndpoint == EP_CMD_ACK || _activeEndpoint == EP_SLEEP_EVENT)) {
    _txRetries++;
    _httpCode  = 0;
    _sawClosed = false;
    _enterState(AT_TCP_START);
    return;
  }

  if (httpOk) {
    _consecFails = 0;
    _markNetworkChanged(true, true, _httpCode);
    if (_dbg) {
      _dbg->print(F("[AT] "));
      _dbg->println(_httpCode);
    }
  } else {
    if (_consecFails < 255) _consecFails++;
    if (_dbg) {
      _dbg->print(F("[AT] err="));
      _dbg->println(_httpCode);
    }
    if (_consecFails >= 3) {
      _markNetworkChanged(_netStatus.wifiConnected, false, _httpCode);
    }
  }

  // Start the next command-poll cooldown AFTER the poll finishes so slow HTTP
  // replies never starve sendTelemetry() or pending hardware button syncs!
  if (_activeEndpoint == EP_POLL_CMD) {
    _lastPollCmdMs = millis();
  }

  _activeEndpoint = EP_NONE;
  _activeIsPost   = false;
  _txBodyLen      = 0;

  // If 3 consecutive TCP/HTTP requests failed, re-verify Wi-Fi association
  if (_consecFails >= 3) {
    _consecFails = 0;
    _enterState(AT_SEND_CWJAP_Q);
    return;
  }

  if (!_sawClosed) {
    _enterState(AT_TCP_CLOSE);
  } else {
    _enterState(AT_IDLE);
  }
}

bool SmartGuardComm::_extractJsonField(
  const char* json,
  const char* keyPgm,
  char* out,
  size_t outSize
) {
  if (!json || !keyPgm || !out || outSize == 0) return false;
  out[0] = '\0';

  char pattern[20];
  snprintf_P(pattern, sizeof(pattern), PSTR("\"%S\":"), keyPgm);
  const char* p = strstr(json, pattern);
  if (!p) return false;
  p += strlen(pattern);
  while (*p == ' ' || *p == '\t') p++;

  if (*p == '"') {
    p++;
    size_t i = 0;
    while (*p && *p != '"' && i < (outSize - 1)) {
      out[i++] = *p++;
    }
    out[i] = '\0';
    return (i > 0);
  }

  if (strncmp_P(p, PSTR("null"), 4) == 0) {
    return false;
  }

  size_t i = 0;
  while (*p && *p != ',' && *p != '}' && *p != ' ' && i < (outSize - 1)) {
    out[i++] = *p++;
  }
  out[i] = '\0';
  return (i > 0);
}

void SmartGuardComm::_parseCommandJson(const char* json) {
  if (!json || !json[0]) return;
  if (_httpCode == 0 && strstr_P(json, PSTR("\"command\":")) != NULL) {
    _httpCode = 200;
  }
  const char* cmdObj = strstr_P(json, PSTR("\"command\":{"));
  if (cmdObj == NULL) return;

  char idBuf[40];
  char typeBuf[24];
  char valBuf[16];
  bool hasId   = _extractJsonField(cmdObj, PSTR("id"),    idBuf,   sizeof(idBuf));
  bool hasType = _extractJsonField(cmdObj, PSTR("type"),  typeBuf, sizeof(typeBuf));
  _extractJsonField(cmdObj, PSTR("value"), valBuf, sizeof(valBuf));

  if (hasId && hasType) {
    uint32_t now = millis();
    bool isDup = (strcmp(idBuf, _lastCmdId) == 0) && ((now - _lastCmdHandledMs) < 6000UL);
    if (!isDup) {
      strncpy(_pendingCmd.cmdId,   idBuf,   sizeof(_pendingCmd.cmdId) - 1);
      _pendingCmd.cmdId[sizeof(_pendingCmd.cmdId) - 1] = '\0';

      strncpy(_pendingCmd.command, typeBuf, sizeof(_pendingCmd.command) - 1);
      _pendingCmd.command[sizeof(_pendingCmd.command) - 1] = '\0';

      strncpy(_pendingCmd.value,   valBuf,  sizeof(_pendingCmd.value) - 1);
      _pendingCmd.value[sizeof(_pendingCmd.value) - 1] = '\0';

      strncpy(_lastCmdId, idBuf, sizeof(_lastCmdId) - 1);
      _lastCmdId[sizeof(_lastCmdId) - 1] = '\0';
      _lastCmdHandledMs = now;
      _cmdReady         = true;

      if (_dbg) {
        _dbg->print(F("[AT] CMD: "));
        _dbg->println(_pendingCmd.command);
      }
    }
  }
}

void SmartGuardComm::_handleHttpResponseLine(const char* line) {
  // Strip any leading ESP-01 "+IPD,<len>:" framing prefix
  const char* p = line;
  if (strncmp_P(p, PSTR("+IPD,"), 5) == 0) {
    const char* col = strchr(p, ':');
    if (col != NULL) {
      p = col + 1;
    }
  }

  // Match HTTP status line
  const char* hp = strstr_P(p, PSTR("HTTP/1."));
  if (hp != NULL) {
    const char* sp = strchr(hp, ' ');
    if (sp != NULL) {
      int code = atoi(sp + 1);
      if (code >= 100 && code <= 599) {
        _httpCode = (int16_t)code;
      }
    }
  }

  // Fallback: recognize valid SmartGuard JSON response even if status line missed
  if (_httpCode == 0 &&
      (strstr_P(p, PSTR("\"command\":")) != NULL ||
       strstr_P(p, PSTR("\"success\":true")) != NULL)) {
    _httpCode = 200;
  }

  // Reassemble /pending-command JSON body across arbitrary ESP-01 +IPD splits
  // (ignore Report-To / Nel headers by requiring blank-line _inHttpBody + leading '{')
  if (_activeEndpoint == EP_POLL_CMD) {
    if (_jsonPos == 0) {
      const char* cmdStart = strstr_P(p, PSTR("{\"command\":"));
      if (cmdStart != NULL) {
        p = cmdStart;
      } else if (_inHttpBody && p[0] == '{') {
        // Starts JSON body cleanly after HTTP \r\n\r\n (even if split inside "command")
      } else {
        return;
      }
    }
    const char* closedPos = strstr_P(p, PSTR("CLOSED"));
    while (*p && p != closedPos && _jsonPos < (JSON_BUF_MAX - 1)) {
      _jsonBuf[_jsonPos++] = *p++;
    }
    _jsonBuf[_jsonPos] = '\0';
  }
}

void SmartGuardComm::_processLine(char* line) {
  if (!line || line[0] == '\0') return;

  // Echo raw AT lines ONLY during init / Wi-Fi setup (never during TCP/HTTP RX
  // so 9600-baud debug output never overflows SoftwareSerial's 64-byte RX buffer!)
  if (_dbg && _state < AT_TCP_START) {
    _dbg->print(F("[ESP<] "));
    _dbg->println(line);
  }

  // Handle unsolicited Wi-Fi drop anywhere
  if (strstr_P(line, PSTR("WIFI DISCONNECT")) != NULL) {
    _markNetworkChanged(false, false, -10);
    if (_dbg) _dbg->println(F("[AT] Wi-Fi disconnected"));
    if (_state == AT_IDLE) {
      _enterState(AT_SEND_CWJAP);
    }
    return;
  }

  switch (_state) {
    case AT_WAIT_AT:
      if (strstr_P(line, PSTR("OK")) != NULL) {
        _espAtAlive = true;
        _enterState(AT_SEND_ATE0);
      }
      break;

    case AT_WAIT_ATE0:
      if (strstr_P(line, PSTR("OK")) != NULL || strstr_P(line, PSTR("ERROR")) != NULL) {
        _enterState(AT_SEND_CWMODE);
      }
      break;

    case AT_WAIT_CWMODE:
      if (strstr_P(line, PSTR("OK")) != NULL || strstr_P(line, PSTR("no change")) != NULL) {
        _enterState(AT_SEND_CIPMUX);
      }
      break;

    case AT_WAIT_CIPMUX:
      if (strstr_P(line, PSTR("OK")) != NULL) {
        _enterState(AT_SEND_CWJAP_Q);
      }
      break;

    case AT_WAIT_CWJAP_Q:
      if (strstr_P(line, PSTR("+CWJAP:")) != NULL &&
          strstr_P(line, STR_WIFI_SSID) != NULL) {
        _cwjapMatched = true;
      } else if (strstr_P(line, PSTR("OK")) != NULL) {
        if (_cwjapMatched) {
          _markNetworkChanged(true, _netStatus.cloudOnline, _netStatus.lastHttpCode);
          if (_dbg) _dbg->println(F("[AT] Wi-Fi already connected!"));
          _lastPollCmdMs = 0; // Immediately ping website so dashboard flips ONLINE
          _enterState(AT_IDLE);
        } else {
          _markNetworkChanged(false, false, 0);
          _enterState(AT_SEND_CWJAP);
        }
      } else if (strstr_P(line, PSTR("ERROR")) != NULL) {
        _markNetworkChanged(false, false, 0);
        _enterState(AT_SEND_CWJAP);
      }
      break;

    case AT_WAIT_CWJAP:
      if (strstr_P(line, PSTR("OK")) != NULL) {
        _markNetworkChanged(true, false, 0);
        if (_dbg) _dbg->println(F("[AT] Wi-Fi connected!"));
        _lastPollCmdMs = 0; // Immediate ping to website
        _enterState(AT_IDLE);
      } else if (strstr_P(line, PSTR("busy")) != NULL) {
        _retryWaitMs = 2000UL;
        _enterState(AT_RETRY_WAIT);
      } else if (strstr_P(line, PSTR("FAIL")) != NULL ||
                 strstr_P(line, PSTR("ERROR")) != NULL) {
        _markNetworkChanged(false, false, -1);
        if (_dbg) _dbg->println(F("[AT] WiFi fail"));
        _retryWaitMs = 5000UL;
        _enterState(AT_RETRY_WAIT);
      }
      break;

    case AT_WAIT_TCP_START:
      if (strstr_P(line, PSTR("OK")) != NULL ||
          strstr_P(line, PSTR("ALREADY CONNECTED")) != NULL) {
        _enterState(AT_TCP_SEND_LEN);
      } else if (strstr_P(line, PSTR("ERROR")) != NULL ||
                 strstr_P(line, PSTR("CLOSED")) != NULL ||
                 strstr_P(line, PSTR("busy")) != NULL ||
                 strstr_P(line, PSTR("DNS Fail")) != NULL ||
                 strstr_P(line, PSTR("FAIL")) != NULL) {
        _sawClosed = true;
        _finishHttpTransaction(false);
      }
      break;

    case AT_WAIT_SEND_PROMPT:
      if (strstr_P(line, PSTR("ERROR")) != NULL ||
          strstr_P(line, PSTR("CLOSED")) != NULL ||
          strstr_P(line, PSTR("link is not valid")) != NULL) {
        _sawClosed = true;
        _finishHttpTransaction(false);
      }
      break;

    case AT_WAIT_HTTP_RESP:
      _handleHttpResponseLine(line);
      if (strstr_P(line, PSTR("CLOSED")) != NULL) {
        _sawClosed = true;
        _finishHttpTransaction(_httpCode >= 200 && _httpCode < 300);
      } else if (strstr_P(line, PSTR("SEND FAIL")) != NULL) {
        _finishHttpTransaction(false);
      }
      break;

    case AT_WAIT_TCP_CLOSE:
      if (strcmp_P(line, PSTR("OK")) == 0 ||
          strstr_P(line, PSTR("ERROR")) != NULL ||
          strstr_P(line, PSTR("CLOSED")) != NULL) {
        _enterState(AT_IDLE);
      }
      break;

    default:
      break;
  }
}

void SmartGuardComm::poll() {
  uint32_t now = millis();

  // 1. Drain incoming SoftwareSerial bytes continuously (non-blocking)
  uint8_t budget = (_state == AT_WAIT_HTTP_RESP) ? 128 : 64;
  while (_serial.available() > 0 && budget > 0) {
    char c = (char)_serial.read();
    budget--;
    _lastRxByteMs = millis();

    // Catch ESP-01's '>' send prompt immediately (no trailing newline!)
    if (_state == AT_WAIT_SEND_PROMPT && c == '>') {
      _rxPos = 0;
      _rxBuf[0] = '\0';
      _writeHttpRequest();
      _enterState(AT_WAIT_HTTP_RESP);
      return; // Re-enter poll() cleanly on next loop() with fresh millis()
    }

    if (c == '\r') {
      continue; // Ignore CR; LF terminates every HTTP/AT line and marks true blank line
    }
    if (c == '\n') {
      if (_rxPos > 0) {
        _rxBuf[_rxPos] = '\0';
        _processLine(_rxBuf);
        _rxPos = 0;
        _rxBuf[0] = '\0';
      } else if (_state == AT_WAIT_HTTP_RESP && _httpCode > 0) {
        _inHttpBody = true; // True HTTP \r\n\r\n blank line -> JSON body starts
      }
    } else if (_rxPos < (RX_BUF_SIZE - 1)) {
      _rxBuf[_rxPos++] = c;
    }
  }

  // 2. Refresh `now` AFTER any state transition inside the RX loop so
  //    `now - _stateEnterMs` can NEVER underflow!
  now = millis();
  uint32_t elapsed = now - _stateEnterMs;

  switch (_state) {
    case AT_BOOT_SETTLE:
      if (elapsed >= 600UL) {
        _flushSerialRx();
        _enterState(AT_SEND_AT);
      }
      break;

    case AT_SEND_AT:
      _flushSerialRx();
      if (_dbg) _dbg->println(F("[ESP>] AT"));
      _serial.println(F("AT"));
      _enterState(AT_WAIT_AT);
      break;

    case AT_WAIT_AT:
      if (elapsed >= 2000UL) {
        _espAtAlive = false;
        if (_dbg) _dbg->println(F("[AT] No AT"));
        _markNetworkChanged(false, false, -10);
        _enterState(AT_SEND_AT);
      }
      break;

    case AT_SEND_ATE0:
      _flushSerialRx();
      _serial.println(F("ATE0"));
      _enterState(AT_WAIT_ATE0);
      break;

    case AT_WAIT_ATE0:
      if (elapsed >= 1500UL) {
        _enterState(AT_SEND_CWMODE);
      }
      break;

    case AT_SEND_CWMODE:
      _flushSerialRx();
      _serial.println(F("AT+CWMODE=1"));
      _enterState(AT_WAIT_CWMODE);
      break;

    case AT_WAIT_CWMODE:
      if (elapsed >= 2000UL) {
        _enterState(AT_SEND_CIPMUX);
      }
      break;

    case AT_SEND_CIPMUX:
      _flushSerialRx();
      _serial.println(F("AT+CIPMUX=0"));
      _enterState(AT_WAIT_CIPMUX);
      break;

    case AT_WAIT_CIPMUX:
      if (elapsed >= 2000UL) {
        _enterState(AT_SEND_CWJAP_Q);
      }
      break;

    case AT_SEND_CWJAP_Q:
      _flushSerialRx();
      _cwjapMatched = false;
      _serial.println(F("AT+CWJAP?"));
      _enterState(AT_WAIT_CWJAP_Q);
      break;

    case AT_WAIT_CWJAP_Q:
      if (elapsed >= 2500UL) {
        _enterState(AT_SEND_CWJAP);
      }
      break;

    case AT_SEND_CWJAP:
      _flushSerialRx();
      if (_dbg) {
        _dbg->print(F("[AT] Joining Wi-Fi: "));
        _dbg->println(reinterpret_cast<const __FlashStringHelper*>(STR_WIFI_SSID));
      }
      _serial.print(F("AT+CWJAP=\""));
      _serial.print(reinterpret_cast<const __FlashStringHelper*>(STR_WIFI_SSID));
      _serial.print(F("\",\""));
      _serial.print(reinterpret_cast<const __FlashStringHelper*>(STR_WIFI_PASS));
      _serial.println(F("\""));
      _enterState(AT_WAIT_CWJAP);
      break;

    case AT_WAIT_CWJAP:
      if (elapsed >= 18000UL) {
        _markNetworkChanged(false, false, -2);
        _retryWaitMs = 5000UL;
        _enterState(AT_RETRY_WAIT);
      }
      break;

    case AT_RETRY_WAIT:
      if (elapsed >= _retryWaitMs) {
        _enterState(AT_SEND_AT);
      }
      break;

    case AT_IDLE:
      // Periodically poll /pending-command (wait if a command is already buffered for loop())
      if (!_cmdReady && _netStatus.wifiConnected &&
          (_lastPollCmdMs == 0 || (now - _lastPollCmdMs >= AT_POLL_CMD_INTERVAL_MS))) {
        _lastPollCmdMs = now;
        _txBody[0]     = '\0';
        _txBodyLen     = 0;
        _startHttpTransaction(EP_POLL_CMD, false);
      }
      break;

    case AT_TCP_START:
      // Wait 250 ms after previous socket CLOSED so ESP8266 LWIP never replies "busy p..."
      if (elapsed < 250UL) {
        break;
      }
      _flushSerialRx();
      _serial.print(F("AT+CIPSTART=\"TCP\",\""));
      _serial.print(reinterpret_cast<const __FlashStringHelper*>(STR_SERVER_HOST));
      _serial.print(F("\","));
      _serial.println(SG_SERVER_PORT);
      _enterState(AT_WAIT_TCP_START);
      break;

    case AT_WAIT_TCP_START:
      if (elapsed >= 6500UL) {
        _sawClosed = false;
        _finishHttpTransaction(false);
      }
      break;

    case AT_TCP_SEND_LEN: {
      _flushSerialRx();
      uint16_t totalLen = _computeHttpRequestLen();
      _serial.print(F("AT+CIPSEND="));
      _serial.println(totalLen);
      _enterState(AT_WAIT_SEND_PROMPT);
      break;
    }

    case AT_WAIT_SEND_PROMPT:
      if (elapsed >= 3000UL) {
        _finishHttpTransaction(false);
      }
      break;

    case AT_WAIT_HTTP_RESP:
      // If we already got a valid HTTP status and stream went quiet for 550 ms, flush & finish
      if (_httpCode > 0 && (now - _lastRxByteMs >= 550UL)) {
        if (_rxPos > 0) {
          _rxBuf[_rxPos] = '\0';
          _handleHttpResponseLine(_rxBuf);
          _rxPos = 0;
        }
        _finishHttpTransaction(_httpCode >= 200 && _httpCode < 300);
      } else if (elapsed >= 8000UL) {
        if (_rxPos > 0) {
          _rxBuf[_rxPos] = '\0';
          _handleHttpResponseLine(_rxBuf);
          _rxPos = 0;
        }
        _finishHttpTransaction(_httpCode >= 200 && _httpCode < 300);
      }
      break;

    case AT_TCP_CLOSE:
      _flushSerialRx();
      _serial.println(F("AT+CIPCLOSE"));
      _enterState(AT_WAIT_TCP_CLOSE);
      break;

    case AT_WAIT_TCP_CLOSE:
      if (elapsed >= 1000UL) {
        _enterState(AT_IDLE);
      }
      break;
  }
}

bool SmartGuardComm::hasCommand() const {
  // Only expose a received command once the HTTP GET TCP session is completely
  // back in AT_IDLE so handleIncomingCommand() -> sendCommandAck() NEVER drops!
  return _cmdReady && (_state == AT_IDLE);
}

bool SmartGuardComm::readCommand(IncomingCommand& outCmd) {
  if (!_cmdReady) return false;
  outCmd    = _pendingCmd;
  _cmdReady = false;
  return true;
}

bool SmartGuardComm::hasNetworkUpdate() const {
  return _netReady;
}

bool SmartGuardComm::readNetworkStatus(NetworkStatus& outNet) {
  if (!_netReady) return false;
  outNet    = _netStatus;
  _netReady = false;
  return true;
}

const NetworkStatus& SmartGuardComm::getNetworkStatus() const {
  return _netStatus;
}

bool SmartGuardComm::sendTelemetry(
  const SensorReadings& readings,
  bool relayOn,
  bool buzzerOn,
  LedColor ledColor,
  uint8_t ledBrightness,
  SystemMode mode,
  SafetyState safety,
  bool isScheduledLog,
  uint32_t uptimeSec
) {
  if (_state != AT_IDLE || !_netStatus.wifiConnected) {
    return false;
  }

  char vStr[10], iStr[10], pStr[10], tStr[10], eStr[12];
  dtostrf(readings.voltageV, 1, 2, vStr);
  dtostrf(readings.currentA, 1, 3, iStr);
  dtostrf(readings.powerW,   1, 2, pStr);
  dtostrf(readings.tempC,    1, 2, tStr);
  dtostrf(readings.energyWh, 1, 2, eStr);

  int n = snprintf_P(
    _txBody,
    sizeof(_txBody),
    PSTR("{\"voltageV\":%s,\"currentA\":%s,\"powerW\":%s,\"tempC\":%s,\"energyWh\":%s,"
         "\"relayOn\":%S,\"buzzerOn\":%S,\"ledState\":\"%S\",\"ledBrightness\":%u,"
         "\"sensorsPowered\":%S,\"operatingMode\":\"%S\",\"safetyState\":\"%S\","
         "\"isScheduledLog\":%S,\"uptimeS\":%lu}"),
    vStr,
    iStr,
    pStr,
    tStr,
    eStr,
    relayOn ? PSTR("true") : PSTR("false"),
    buzzerOn ? PSTR("true") : PSTR("false"),
    ledToFlash(ledColor),
    ledBrightness,
    (mode != MODE_SLEEP) ? PSTR("true") : PSTR("false"),
    modeToFlash(mode),
    safetyToFlash(safety),
    isScheduledLog ? PSTR("true") : PSTR("false"),
    (unsigned long)uptimeSec
  );

  if (n > 0 && n < (int)sizeof(_txBody)) {
    _txBodyLen = (uint16_t)n;
    _startHttpTransaction(EP_TELEMETRY, true);
    return true;
  }
  return false;
}

void SmartGuardComm::sendCommandAck(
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
) {
  if (_state != AT_IDLE || !_netStatus.wifiConnected || !cmdId || !cmdId[0]) {
    return;
  }

  int n = snprintf_P(
    _txBody,
    sizeof(_txBody),
    PSTR("{\"commandId\":\"%s\",\"status\":\"%S\",\"operatingMode\":\"%S\","
         "\"relayOn\":%S,\"buzzerOn\":%S,\"ledState\":\"%S\",\"ledBrightness\":%u,"
         "\"isSleeping\":%S,\"sensorsPowered\":%S,\"safetyState\":\"%S\",\"message\":\"%S\"}"),
    cmdId,
    accepted ? PSTR("ACKNOWLEDGED") : PSTR("REJECTED"),
    modeToFlash(mode),
    relayOn ? PSTR("true") : PSTR("false"),
    buzzerOn ? PSTR("true") : PSTR("false"),
    ledToFlash(ledColor),
    ledBrightness,
    isSleeping ? PSTR("true") : PSTR("false"),
    isSleeping ? PSTR("false") : PSTR("true"),
    safetyToFlash(safety),
    message ? reinterpret_cast<const char*>(message) : PSTR("OK")
  );

  if (n > 0 && n < (int)sizeof(_txBody)) {
    _txBodyLen = (uint16_t)n;
    _startHttpTransaction(EP_CMD_ACK, true);
  }
}

void SmartGuardComm::sendSensorCheckAck(
  const char* cmdId,
  const SensorReadings& readings,
  SystemMode mode,
  bool relayOn,
  bool buzzerOn,
  LedColor ledColor,
  uint8_t ledBrightness,
  SafetyState safety
) {
  if (_state != AT_IDLE || !_netStatus.wifiConnected || !cmdId || !cmdId[0]) {
    return;
  }

  char vStr[10], iStr[10], pStr[10], tStr[10];
  dtostrf(readings.voltageV, 1, 2, vStr);
  dtostrf(readings.currentA, 1, 3, iStr);
  dtostrf(readings.powerW,   1, 2, pStr);
  dtostrf(readings.tempC,    1, 2, tStr);

  int n = snprintf_P(
    _txBody,
    sizeof(_txBody),
    PSTR("{\"commandId\":\"%s\",\"status\":\"ACKNOWLEDGED\",\"operatingMode\":\"%S\","
         "\"relayOn\":%S,\"buzzerOn\":%S,\"ledState\":\"%S\",\"ledBrightness\":%u,"
         "\"sensorsPowered\":%S,\"safetyState\":\"%S\",\"message\":\"OK\","
         "\"sensorSnapshot\":{\"voltage_v\":%s,\"current_a\":%s,\"power_w\":%s,\"temp_c\":%s}}"),
    cmdId,
    modeToFlash(mode),
    relayOn ? PSTR("true") : PSTR("false"),
    buzzerOn ? PSTR("true") : PSTR("false"),
    ledToFlash(ledColor),
    ledBrightness,
    readings.sensorsPowered ? PSTR("true") : PSTR("false"),
    safetyToFlash(safety),
    vStr,
    iStr,
    pStr,
    tStr
  );

  if (n > 0 && n < (int)sizeof(_txBody)) {
    _txBodyLen = (uint16_t)n;
    _startHttpTransaction(EP_CMD_ACK, true);
  }
}

bool SmartGuardComm::sendSleepEvent(bool enteringSleep, bool relayOn, const char* source) {
  if (_state != AT_IDLE || !_netStatus.wifiConnected) {
    return false;
  }

  int n = snprintf_P(
    _txBody,
    sizeof(_txBody),
    enteringSleep
      ? PSTR("{\"event\":\"SLEEP_START\",\"triggerSource\":\"%s\",\"relayOn\":%S}")
      : PSTR("{\"event\":\"WAKE\",\"wakeSource\":\"%s\",\"relayOn\":%S}"),
    source ? source : "HARDWARE",
    relayOn ? PSTR("true") : PSTR("false")
  );

  if (n > 0 && n < (int)sizeof(_txBody)) {
    _txBodyLen = (uint16_t)n;
    _startHttpTransaction(EP_SLEEP_EVENT, true);
    return true;
  }
  return false;
}

bool SmartGuardComm::sendModeEvent(
  SystemMode mode,
  bool relayOn,
  bool buzzerOn,
  LedColor ledColor,
  uint8_t ledBrightness,
  SafetyState safety,
  const char* source
) {
  if (_state != AT_IDLE || !_netStatus.wifiConnected) {
    return false;
  }

  int n = snprintf_P(
    _txBody,
    sizeof(_txBody),
    PSTR("{\"operatingMode\":\"%S\",\"relayOn\":%S,\"buzzerOn\":%S,"
         "\"ledState\":\"%S\",\"ledBrightness\":%u,\"safetyState\":\"%S\","
         "\"syncSource\":\"%s\"}"),
    modeToFlash(mode),
    relayOn ? PSTR("true") : PSTR("false"),
    buzzerOn ? PSTR("true") : PSTR("false"),
    ledToFlash(ledColor),
    ledBrightness,
    safetyToFlash(safety),
    source ? source : "HARDWARE_BUTTON"
  );

  if (n > 0 && n < (int)sizeof(_txBody)) {
    _txBodyLen = (uint16_t)n;
    _startHttpTransaction(EP_TELEMETRY, true);
    return true;
  }
  return false;
}

const char* SmartGuardComm::modeToFlash(SystemMode mode) {
  switch (mode) {
    case MODE_SLEEP:       return PSTR("SLEEP");
    case MODE_MAINTENANCE: return PSTR("MAINTENANCE");
    case MODE_AUTO:
    default:               return PSTR("AUTO");
  }
}

const char* SmartGuardComm::safetyToFlash(SafetyState safety) {
  switch (safety) {
    case SAFETY_WARNING: return PSTR("WARNING");
    case SAFETY_TRIPPED: return PSTR("TRIPPED");
    case SAFETY_NORMAL:
    default:             return PSTR("NORMAL");
  }
}

const char* SmartGuardComm::ledToFlash(LedColor color) {
  switch (color) {
    case LED_RED:    return PSTR("RED");
    case LED_GREEN:  return PSTR("GREEN");
    case LED_BLUE:   return PSTR("BLUE");
    case LED_YELLOW: return PSTR("YELLOW");
    case LED_OFF:
    default:         return PSTR("OFF");
  }
}

const __FlashStringHelper* SmartGuardComm::modeToStr(SystemMode mode) {
  return reinterpret_cast<const __FlashStringHelper*>(modeToFlash(mode));
}

const __FlashStringHelper* SmartGuardComm::safetyToStr(SafetyState safety) {
  return reinterpret_cast<const __FlashStringHelper*>(safetyToFlash(safety));
}

const __FlashStringHelper* SmartGuardComm::ledToStr(LedColor color) {
  return reinterpret_cast<const __FlashStringHelper*>(ledToFlash(color));
}
