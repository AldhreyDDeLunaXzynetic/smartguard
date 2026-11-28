#include "SmartGuardComm.h"
#include <avr/pgmspace.h>
#include <stdlib.h>
#include <string.h>

SmartGuardComm::SmartGuardComm(uint8_t rxPin, uint8_t txPin)
  : _serial(rxPin, txPin),
    _rxPos(0),
    _inFrame(false),
    _cmdReady(false),
    _cfgReady(false),
    _netReady(false)
{
  memset(_rxBuf, 0, sizeof(_rxBuf));
  memset(&_pendingCmd, 0, sizeof(_pendingCmd));
  memset(&_pendingCfg, 0, sizeof(_pendingCfg));
  memset(&_netStatus,  0, sizeof(_netStatus));
}

void SmartGuardComm::begin(uint32_t baud) {
  _serial.begin(baud);
  _serial.listen();
}

void SmartGuardComm::poll() {
  uint8_t bytesHandled = 0;
  while (_serial.available() > 0 && bytesHandled < 32) {
    char c = (char)_serial.read();
    bytesHandled++;

    if (c == '$') {
      _inFrame = true;
      _rxPos   = 0;
      continue;
    }

    if (!_inFrame) {
      continue;
    }

    if (c == '\r' || c == '\n') {
      _rxBuf[_rxPos] = '\0';
      if (_rxPos > 3) {
        _processLine(_rxBuf);
      }
      _inFrame = false;
      _rxPos   = 0;
      continue;
    }

    if (_rxPos < (RX_BUF_SIZE - 1)) {
      _rxBuf[_rxPos++] = c;
    } else {
      _inFrame = false;
      _rxPos   = 0;
    }
  }
}

void SmartGuardComm::_processLine(char* line) {
  char* star = strchr(line, '*');
  if (star != NULL) {
    *star = '\0';
    uint8_t expected = (uint8_t)strtoul(star + 1, NULL, 16);
    uint8_t actual   = _computeXor(line);
    if (expected != actual) {
      return;
    }
  }

  char* token = strtok(line, ",");
  if (token == NULL) return;

  if (strcmp_P(token, PSTR("CMD")) == 0) {
    char* idTok  = strtok(NULL, ",");
    char* cmdTok = strtok(NULL, ",");
    char* valTok = strtok(NULL, ",");

    if (idTok != NULL && cmdTok != NULL) {
      strncpy(_pendingCmd.cmdId, idTok, sizeof(_pendingCmd.cmdId) - 1);
      _pendingCmd.cmdId[sizeof(_pendingCmd.cmdId) - 1] = '\0';

      strncpy(_pendingCmd.command, cmdTok, sizeof(_pendingCmd.command) - 1);
      _pendingCmd.command[sizeof(_pendingCmd.command) - 1] = '\0';

      if (valTok != NULL) {
        strncpy(_pendingCmd.value, valTok, sizeof(_pendingCmd.value) - 1);
        _pendingCmd.value[sizeof(_pendingCmd.value) - 1] = '\0';
      } else {
        _pendingCmd.value[0] = '\0';
      }
      _cmdReady = true;
    }
  } else if (strcmp_P(token, PSTR("CFG")) == 0) {
    char* ovTok = strtok(NULL, ",");
    char* uvTok = strtok(NULL, ",");
    char* ocTok = strtok(NULL, ",");
    char* otTok = strtok(NULL, ",");
    char* lgTok = strtok(NULL, ",");

    if (ovTok && uvTok && ocTok && otTok && lgTok) {
      _pendingCfg.overVoltageV   = (float)atof(ovTok);
      _pendingCfg.underVoltageV  = (float)atof(uvTok);
      _pendingCfg.overCurrentA   = (float)atof(ocTok);
      _pendingCfg.overTempC      = (float)atof(otTok);
      _pendingCfg.logIntervalSec = (uint16_t)atoi(lgTok);
      _cfgReady = true;
    }
  } else if (strcmp_P(token, PSTR("NET")) == 0) {
    char* wifiTok  = strtok(NULL, ",");
    char* cloudTok = strtok(NULL, ",");
    char* codeTok  = strtok(NULL, ",");

    if (wifiTok && cloudTok) {
      _netStatus.wifiConnected = (atoi(wifiTok) != 0);
      _netStatus.cloudOnline   = (atoi(cloudTok) != 0);
      _netStatus.lastHttpCode  = codeTok ? (int16_t)atoi(codeTok) : 0;
      _netStatus.lastUpdateMs  = millis();
      _netReady = true;
    }
  }
}

bool SmartGuardComm::hasCommand() const {
  return _cmdReady;
}

bool SmartGuardComm::readCommand(IncomingCommand& outCmd) {
  if (!_cmdReady) return false;
  outCmd    = _pendingCmd;
  _cmdReady = false;
  return true;
}

bool SmartGuardComm::hasConfigUpdate() const {
  return _cfgReady;
}

bool SmartGuardComm::readConfigUpdate(IncomingConfig& outCfg) {
  if (!_cfgReady) return false;
  outCfg    = _pendingCfg;
  _cfgReady = false;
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

uint8_t SmartGuardComm::_computeXor(const char* payload) const {
  uint8_t chk = 0;
  while (*payload) {
    chk ^= (uint8_t)(*payload++);
  }
  return chk;
}

void SmartGuardComm::_sendFramed(const char* payload) {
  uint8_t chk = _computeXor(payload);
  _serial.print('$');
  _serial.print(payload);
  _serial.print('*');
  if (chk < 0x10) {
    _serial.print('0');
  }
  _serial.println(chk, HEX);
}

void SmartGuardComm::sendTelemetry(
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
  char vStr[10], iStr[10], pStr[10], tStr[10], eStr[12];
  dtostrf(readings.voltageV, 1, 2, vStr);
  dtostrf(readings.currentA, 1, 3, iStr);
  dtostrf(readings.powerW,   1, 2, pStr);
  dtostrf(readings.tempC,    1, 2, tStr);
  dtostrf(readings.energyWh, 1, 2, eStr);

  char buf[120];
  snprintf_P(
    buf,
    sizeof(buf),
    PSTR("TEL,%s,%s,%s,%s,%s,%u,%u,%S,%u,%S,%S,%u,%lu"),
    vStr,
    iStr,
    pStr,
    tStr,
    eStr,
    relayOn ? 1 : 0,
    buzzerOn ? 1 : 0,
    ledToFlash(ledColor),
    ledBrightness,
    modeToFlash(mode),
    safetyToFlash(safety),
    isScheduledLog ? 1 : 0,
    (unsigned long)uptimeSec
  );
  _sendFramed(buf);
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
  char buf[128];
  snprintf_P(
    buf,
    sizeof(buf),
    PSTR("ACK,%s,%S,%S,%u,%u,%S,%u,%u,%S,%S"),
    cmdId,
    accepted ? PSTR("ACKNOWLEDGED") : PSTR("REJECTED"),
    modeToFlash(mode),
    relayOn ? 1 : 0,
    buzzerOn ? 1 : 0,
    ledToFlash(ledColor),
    ledBrightness,
    isSleeping ? 1 : 0,
    safetyToFlash(safety),
    message ? reinterpret_cast<const char*>(message) : PSTR("OK")
  );
  _sendFramed(buf);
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
  char vStr[10], iStr[10], pStr[10], tStr[10];
  dtostrf(readings.voltageV, 1, 2, vStr);
  dtostrf(readings.currentA, 1, 3, iStr);
  dtostrf(readings.powerW,   1, 2, pStr);
  dtostrf(readings.tempC,    1, 2, tStr);

  char buf[124];
  snprintf_P(
    buf,
    sizeof(buf),
    PSTR("CHK,%s,%s,%s,%s,%s,%u,%S,%u,%u,%S,%u,%S"),
    cmdId,
    vStr,
    iStr,
    pStr,
    tStr,
    readings.sensorsPowered ? 1 : 0,
    modeToFlash(mode),
    relayOn ? 1 : 0,
    buzzerOn ? 1 : 0,
    ledToFlash(ledColor),
    ledBrightness,
    safetyToFlash(safety)
  );
  _sendFramed(buf);
}

void SmartGuardComm::sendSleepEvent(bool enteringSleep, const char* source) {
  char buf[48];
  snprintf_P(
    buf,
    sizeof(buf),
    PSTR("EVT,%S,%s"),
    enteringSleep ? PSTR("SLEEP_START") : PSTR("WAKE"),
    source ? source : "HW"
  );
  _sendFramed(buf);
}

void SmartGuardComm::sendModeEvent(SystemMode mode, const char* source) {
  char buf[48];
  snprintf_P(
    buf,
    sizeof(buf),
    PSTR("EVT,MODE,%S,%s"),
    modeToFlash(mode),
    source ? source : "BTN"
  );
  _sendFramed(buf);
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
