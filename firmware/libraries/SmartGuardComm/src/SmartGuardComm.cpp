#include "SmartGuardComm.h"
#include <avr/pgmspace.h>
#include <stdlib.h>
#include <string.h>

static const uint32_t AT_POLL_CMD_INTERVAL_MS = 140UL;

static const char PROGMEM TOK_TRUE[]         = "true";
static const char PROGMEM TOK_FALSE[]        = "false";

static const char* boolToFlash(bool v) {
  return v ? TOK_TRUE : TOK_FALSE;
}

static const char PROGMEM STR_WIFI_SSID[]    = SG_WIFI_SSID;
static const char PROGMEM STR_WIFI_PASS[]    = SG_WIFI_PASS;
static const char PROGMEM STR_SERVER_HOST[]  = SG_SERVER_HOST;
static const char PROGMEM STR_DEVICE_CODE[]  = SG_DEVICE_CODE;
static const char PROGMEM STR_DEVICE_TOKEN[] = SG_DEVICE_TOKEN;

static const char PROGMEM PATH_POLL_CMD[]    = "/api/device/" SG_DEVICE_CODE "/pending-command?wait=";
static const char PROGMEM PATH_TELEMETRY[]   = "/api/device/" SG_DEVICE_CODE "/telemetry";
static const char PROGMEM PATH_CMD_ACK[]     = "/api/device/" SG_DEVICE_CODE "/command-ack";
static const char PROGMEM PATH_SLEEP_EVENT[] = "/api/device/" SG_DEVICE_CODE "/sleep-event";

static const char PROGMEM HDR_HTTP_VER[]     = " HTTP/1.0\r\nHost: " SG_SERVER_HOST "\r\nAuthorization: Bearer " SG_DEVICE_TOKEN "\r\n";
static const char PROGMEM HDR_GET_END[]      = "Connection: close\r\n\r\n";
static const char PROGMEM HDR_POST_CT[]      = "Content-Type: application/json\r\nConnection: close\r\nContent-Length: ";
static const char PROGMEM HDR_CRLF2[]        = "\r\n\r\n";
static const char PROGMEM TOK_OK[]           = "OK";
static const char PROGMEM TOK_ERR[]          = "ERROR";
static const char PROGMEM TOK_CLOSED[]       = "CLOSED";

SmartGuardComm::SmartGuardComm(uint8_t rxPin, uint8_t txPin)
  : _serial(rxPin, txPin),
    _dbg(NULL),
    _rxPos(0),
    _jsonPos(0),
    _jsonDepth(0),
    _inHttpBody(false),
    _gotCompleteBody(false),
    _txBodyLen(0),
    _activeEndpoint(EP_NONE),
    _activeIsPost(false),
    _state(AT_BOOT_SETTLE),
    _stateEnterMs(0),
    _lastRxByteMs(0),
    _lastPollCmdMs(0),
    _retryWaitMs(2000UL),
    _pollHoldMs(1200U),
    _autoPollEnabled(true),
    _espAtAlive(false),
    _cwjapMatched(false),
    _sawClosed(false),
    _sawSendOk(false),
    _lastHttpOk(false),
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
  char numBuf[8];
  len += _activeIsPost ? 5U : 4U; // "POST " or "GET "
  len += strlen_P(_endpointPathPgm(_activeEndpoint));
  if (_activeEndpoint == EP_POLL_CMD) {
    utoa(_pollHoldMs, numBuf, 10);
    len += strlen(numBuf);
  }
  len += strlen_P(HDR_HTTP_VER);
  if (_activeIsPost) {
    len += strlen_P(HDR_POST_CT);
    utoa(_txBodyLen, numBuf, 10);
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
  if (_activeEndpoint == EP_POLL_CMD) {
    _serial.print(_pollHoldMs);
  }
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
  _activeEndpoint  = ep;
  _activeIsPost    = isPost;
  _httpCode        = 0;
  _sawClosed       = false;
  _sawSendOk       = false;
  _lastHttpOk      = false;
  _txRetries       = 0;
  _jsonPos         = 0;
  _jsonDepth       = 0;
  _jsonBuf[0]      = '\0';
  _inHttpBody      = false;
  _gotCompleteBody = false;
  _enterState(AT_TCP_START);
}

void SmartGuardComm::_finishHttpTransaction(bool ok) {
  // Parse reassembled JSON body from /pending-command OR piggybacked on /telemetry!
  if ((_activeEndpoint == EP_POLL_CMD || _activeEndpoint == EP_TELEMETRY) && _jsonPos > 0) {
    _jsonBuf[_jsonPos] = '\0';
    _parseCommandJson(_jsonBuf);
  }
  _jsonPos         = 0;
  _jsonDepth       = 0;
  _inHttpBody      = false;
  _gotCompleteBody = false;

  bool httpOk = ok && (_httpCode >= 200 && _httpCode < 300);
  _lastHttpOk = httpOk;

  // Auto-retry failed command ACKs, sleep events & scheduled telemetry cleanly
  if (!httpOk && _txBodyLen > 0 && _txRetries < 2 &&
      _activeEndpoint != EP_POLL_CMD) {
    _txRetries++;
    _httpCode  = 0;
    bool wasClosed = _sawClosed;
    _sawClosed = false;
    _enterState(wasClosed ? AT_TCP_START : AT_TCP_CLOSE);
    return;
  }

  if (httpOk) {
    _consecFails = 0;
    _markNetworkChanged(true, true, _httpCode);
  } else {
    if (_consecFails < 255) _consecFails++;
    if (_consecFails >= 4) {
      _markNetworkChanged(_netStatus.wifiConnected, false, _httpCode);
    }
  }

  // Start the next command-poll cooldown AFTER a poll or piggybacked telemetry finishes!
  if (_activeEndpoint == EP_POLL_CMD || (_activeEndpoint == EP_TELEMETRY && httpOk)) {
    _lastPollCmdMs = millis();
  }

  _activeEndpoint = EP_NONE;
  _activeIsPost   = false;
  _txBodyLen      = 0;

  // If 5 consecutive TCP/HTTP requests failed, re-verify Wi-Fi association
  if (_consecFails >= 5) {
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

  const char* closedPos = strstr_P(p, TOK_CLOSED);

  // Track balanced JSON braces inside HTTP body (instant exit without 200 ms stall!)
  if (_inHttpBody) {
    for (const char* q = p; *q && q != closedPos; q++) {
      if (*q == '{') {
        _jsonDepth++;
      } else if (*q == '}' && _jsonDepth > 0 && --_jsonDepth == 0) {
        _gotCompleteBody = true;
      }
    }
  }

  // Reassemble JSON body across arbitrary ESP-01 +IPD splits for BOTH
  // /pending-command AND piggybacked /telemetry responses!
  if (_activeEndpoint == EP_POLL_CMD || _activeEndpoint == EP_TELEMETRY) {
    if (_jsonPos == 0) {
      const char* cmdStart = strstr_P(p, PSTR("\"command\":"));
      if (cmdStart != NULL) {
        p = cmdStart;
      } else if (!(_inHttpBody && p[0] == '{')) {
        return;
      }
    }
    while (*p && p != closedPos && _jsonPos < (JSON_BUF_MAX - 1)) {
      _jsonBuf[_jsonPos++] = *p++;
    }
    _jsonBuf[_jsonPos] = '\0';
  }
}

void SmartGuardComm::_processLine(char* line) {
  if (!line || line[0] == '\0') return;

  // Handle unsolicited Wi-Fi drop anywhere
  if (strstr_P(line, PSTR("WIFI DISCONNECT")) != NULL) {
    _markNetworkChanged(false, false, -10);
    if (_state == AT_IDLE) {
      _enterState(AT_SEND_CWJAP);
    }
    return;
  }

  switch (_state) {
    case AT_WAIT_AT:
      if (strstr_P(line, TOK_OK) != NULL) {
        _espAtAlive = true;
        _enterState(AT_SEND_ATE0);
      }
      break;

    case AT_WAIT_ATE0:
      if (strstr_P(line, TOK_OK) != NULL || strstr_P(line, TOK_ERR) != NULL) {
        _enterState(AT_SEND_CWMODE);
      }
      break;

    case AT_WAIT_CWMODE:
      if (strstr_P(line, TOK_OK) != NULL || strstr_P(line, PSTR("no change")) != NULL) {
        _enterState(AT_SEND_CIPMUX);
      }
      break;

    case AT_WAIT_CIPMUX:
      if (strstr_P(line, TOK_OK) != NULL) {
        _enterState(AT_SEND_CWJAP_Q);
      }
      break;

    case AT_WAIT_CWJAP_Q:
      if (strstr_P(line, PSTR("+CWJAP:")) != NULL &&
          strstr_P(line, STR_WIFI_SSID) != NULL) {
        _cwjapMatched = true;
      } else if (strstr_P(line, TOK_OK) != NULL) {
        if (_cwjapMatched) {
          _markNetworkChanged(true, _netStatus.cloudOnline, _netStatus.lastHttpCode);
          _lastPollCmdMs = 0; // Immediately ping website so dashboard flips ONLINE
          _enterState(AT_IDLE);
        } else {
          _markNetworkChanged(false, false, 0);
          _enterState(AT_SEND_CWJAP);
        }
      } else if (strstr_P(line, TOK_ERR) != NULL) {
        _markNetworkChanged(false, false, 0);
        _enterState(AT_SEND_CWJAP);
      }
      break;

    case AT_WAIT_CWJAP:
      if (strstr_P(line, TOK_OK) != NULL) {
        _markNetworkChanged(true, false, 0);
        _lastPollCmdMs = 0; // Immediate ping to website
        _enterState(AT_IDLE);
      } else if (strstr_P(line, PSTR("busy")) != NULL) {
        _retryWaitMs = 2000UL;
        _enterState(AT_RETRY_WAIT);
      } else if (strstr_P(line, PSTR("FAIL")) != NULL ||
                 strstr_P(line, TOK_ERR) != NULL) {
        _markNetworkChanged(false, false, -1);
        _retryWaitMs = 5000UL;
        _enterState(AT_RETRY_WAIT);
      }
      break;

    case AT_WAIT_TCP_START:
      if (strstr_P(line, TOK_OK) != NULL) {
        _enterState(_activeEndpoint == EP_NONE ? AT_TCP_CLOSE : AT_TCP_SEND_LEN);
      } else if (strstr_P(line, PSTR("ALREADY CONNECTED")) != NULL) {
        _sawClosed = false;
        _finishHttpTransaction(false);
      } else if (strstr_P(line, TOK_ERR) != NULL ||
                 strstr_P(line, TOK_CLOSED) != NULL ||
                 strstr_P(line, PSTR("busy")) != NULL ||
                 strstr_P(line, PSTR("DNS Fail")) != NULL ||
                 strstr_P(line, PSTR("FAIL")) != NULL) {
        _sawClosed = true;
        _finishHttpTransaction(false);
      }
      break;

    case AT_WAIT_SEND_PROMPT:
      if (strstr_P(line, TOK_ERR) != NULL ||
          strstr_P(line, TOK_CLOSED) != NULL ||
          strstr_P(line, PSTR("busy")) != NULL ||
          strstr_P(line, PSTR("link is not valid")) != NULL) {
        _sawClosed = true;
        _finishHttpTransaction(false);
      }
      break;

    case AT_WAIT_HTTP_RESP:
      if (!_sawSendOk && strstr_P(line, PSTR("SEND OK")) != NULL) {
        _sawSendOk = true;
      }
      _handleHttpResponseLine(line);
      if (strstr_P(line, TOK_CLOSED) != NULL) {
        _sawClosed = true;
        _finishHttpTransaction(_httpCode >= 200 && _httpCode < 300);
      } else if (strstr_P(line, PSTR("SEND FAIL")) != NULL ||
                 strstr_P(line, PSTR("link is not valid")) != NULL) {
        _finishHttpTransaction(false);
      }
      break;

    case AT_WAIT_TCP_CLOSE:
      if (strstr_P(line, TOK_CLOSED) != NULL) {
        _sawClosed = true; // Wait for trailing OK/ERROR from AT+CIPCLOSE before next CIPSTART
      }
      if (strcmp_P(line, TOK_OK) == 0 ||
          strstr_P(line, TOK_ERR) != NULL) {
        _sawClosed = false;
        _enterState((_activeEndpoint != EP_NONE && _txBodyLen > 0) ? AT_TCP_START : AT_IDLE);
      }
      break;

    default:
      break;
  }
}

void SmartGuardComm::poll() {
  uint32_t now = millis();

  // 1. Drain incoming SoftwareSerial bytes continuously (non-blocking)
  uint8_t budget = 250;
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
      if (!_netStatus.wifiConnected) {
        _enterState(AT_SEND_CWJAP_Q);
        break;
      }
      // Periodically poll /pending-command (disabled in SLEEP mode via _autoPollEnabled = false)
      if (!_cmdReady && _autoPollEnabled && _pollHoldMs > 0 && _netStatus.wifiConnected &&
          (_lastPollCmdMs == 0 || (now - _lastPollCmdMs >= AT_POLL_CMD_INTERVAL_MS))) {
        _lastPollCmdMs = now;
        _txBody[0]     = '\0';
        _txBodyLen     = 0;
        _startHttpTransaction(EP_POLL_CMD, false);
      }
      break;

    case AT_TCP_START: {
      // Wait 180 ms (or 500 ms on retry) after socket close so ESP8266 LWIP clears busy state
      uint32_t tcpGapMs = (_txRetries > 0) ? 500UL : 180UL;
      if (elapsed < tcpGapMs) {
        break;
      }
      _flushSerialRx();
      _serial.print(F("AT+CIPSTART=\"TCP\",\""));
      _serial.print(reinterpret_cast<const __FlashStringHelper*>(STR_SERVER_HOST));
      _serial.print(F("\","));
      _serial.println(SG_SERVER_PORT);
      _enterState(AT_WAIT_TCP_START);
      break;
    }

    case AT_WAIT_TCP_START:
      if (elapsed >= 3500UL) {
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
      if (elapsed >= 2200UL) {
        _finishHttpTransaction(false);
      }
      break;

    case AT_WAIT_HTTP_RESP: {
      // Allow 220 ms after closing brace '}' for natural Connection: close FIN/CLOSED before AT+CIPCLOSE
      uint32_t quietLimit = _gotCompleteBody ? 220UL : 1400UL;
      uint32_t respTimeoutMs = (_activeEndpoint == EP_POLL_CMD)
                                 ? ((uint32_t)_pollHoldMs + 5000UL)
                                 : 10000UL;
      if ((_httpCode > 0 && (now - _lastRxByteMs >= quietLimit)) ||
          (elapsed >= respTimeoutMs)) {
        if (_rxPos > 0) {
          _rxBuf[_rxPos] = '\0';
          _handleHttpResponseLine(_rxBuf);
          _rxPos = 0;
        }
        _finishHttpTransaction(_httpCode >= 200 && _httpCode < 300);
      }
      break;
    }

    case AT_TCP_CLOSE:
      _flushSerialRx();
      _serial.println(F("AT+CIPCLOSE"));
      _enterState(AT_WAIT_TCP_CLOSE);
      break;

    case AT_WAIT_TCP_CLOSE:
      if (elapsed >= 250UL) {
        _sawClosed = false;
        _enterState((_activeEndpoint != EP_NONE && _txBodyLen > 0) ? AT_TCP_START : AT_IDLE);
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
  outCmd      = _pendingCmd;
  _cmdReady   = false;
  _lastHttpOk = false; // Never let prior poll HTTP 200 satisfy a command's ACK check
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

bool SmartGuardComm::startSleepLongPoll(uint16_t holdMs) {
  if (_state != AT_IDLE || _cmdReady || !_netStatus.wifiConnected) {
    return false;
  }
  _pollHoldMs      = (holdMs > 30000U) ? 30000U : holdMs;
  _autoPollEnabled = false; // Never let AT_IDLE auto-rearm a 24s poll during Case C or 3-min wake!
  _txBody[0]       = '\0';
  _txBodyLen       = 0;
  _startHttpTransaction(EP_POLL_CMD, false);
  return true;
}

bool SmartGuardComm::isSleepPollArmed() const {
  return (_state == AT_WAIT_HTTP_RESP &&
          _activeEndpoint == EP_POLL_CMD &&
          _sawSendOk &&
          _httpCode == 0 &&
          _rxPos == 0 &&
          ((millis() - _lastRxByteMs) >= 80UL));
}

void SmartGuardComm::cancelIdlePoll() {
  if (_activeEndpoint == EP_POLL_CMD) {
    abortPendingTransaction();
  }
}

void SmartGuardComm::abortPendingTransaction() {
  if (_state <= AT_IDLE || _state == AT_WAIT_SEND_PROMPT || _state >= AT_TCP_CLOSE) {
    // Never disturb idle/Wi-Fi bringup or cut off AT+CIPSEND before '>' / active AT_TCP_CLOSE
    return;
  }
  _activeEndpoint = EP_NONE;
  _activeIsPost   = false;
  _txBodyLen      = 0;
  if (_state == AT_TCP_START || _state == AT_TCP_SEND_LEN) {
    _enterState(AT_IDLE);
  } else {
    // AT_WAIT_TCP_START or AT_WAIT_HTTP_RESP
    _enterState(_sawClosed ? AT_IDLE : AT_TCP_CLOSE);
  }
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
    relayOn ? TOK_TRUE : TOK_FALSE,
    buzzerOn ? TOK_TRUE : TOK_FALSE,
    ledToFlash(ledColor),
    ledBrightness,
    boolToFlash(mode != MODE_SLEEP),
    modeToFlash(mode),
    safetyToFlash(safety),
    boolToFlash(isScheduledLog),
    (unsigned long)uptimeSec
  );

  if (n > 0 && n < (int)sizeof(_txBody)) {
    _txBodyLen = (uint16_t)n;
    _startHttpTransaction(EP_TELEMETRY, true);
    return true;
  }
  return false;
}

bool SmartGuardComm::sendCommandAck(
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
  _lastHttpOk = false;
  if (_state != AT_IDLE || !_netStatus.wifiConnected || !cmdId || !cmdId[0]) {
    return false;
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
    boolToFlash(relayOn),
    boolToFlash(buzzerOn),
    ledToFlash(ledColor),
    ledBrightness,
    boolToFlash(isSleeping),
    boolToFlash(!isSleeping),
    safetyToFlash(safety),
    message ? reinterpret_cast<const char*>(message) : PSTR("OK")
  );

  if (n > 0 && n < (int)sizeof(_txBody)) {
    _txBodyLen = (uint16_t)n;
    _startHttpTransaction(EP_CMD_ACK, true);
    return true;
  }
  return false;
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
    boolToFlash(relayOn),
    boolToFlash(buzzerOn),
    ledToFlash(ledColor),
    ledBrightness,
    boolToFlash(readings.sensorsPowered),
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

bool SmartGuardComm::sendSleepEvent(bool enteringSleep, bool relayOn, const __FlashStringHelper* source) {
  if (_state != AT_IDLE || !_netStatus.wifiConnected) {
    return false;
  }

  int n = snprintf_P(
    _txBody,
    sizeof(_txBody),
    enteringSleep
      ? PSTR("{\"event\":\"SLEEP_START\",\"triggerSource\":\"%S\",\"relayOn\":%S}")
      : PSTR("{\"event\":\"WAKE\",\"wakeSource\":\"%S\",\"relayOn\":%S}"),
    source ? reinterpret_cast<const char*>(source) : PSTR("HARDWARE"),
    boolToFlash(relayOn)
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
  const __FlashStringHelper* source
) {
  if (_state != AT_IDLE || !_netStatus.wifiConnected) {
    return false;
  }

  int n = snprintf_P(
    _txBody,
    sizeof(_txBody),
    PSTR("{\"operatingMode\":\"%S\",\"relayOn\":%S,\"buzzerOn\":%S,"
         "\"ledState\":\"%S\",\"ledBrightness\":%u,\"safetyState\":\"%S\","
         "\"syncSource\":\"%S\"}"),
    modeToFlash(mode),
    boolToFlash(relayOn),
    boolToFlash(buzzerOn),
    ledToFlash(ledColor),
    ledBrightness,
    safetyToFlash(safety),
    source ? reinterpret_cast<const char*>(source) : PSTR("HARDWARE_BUTTON")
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
