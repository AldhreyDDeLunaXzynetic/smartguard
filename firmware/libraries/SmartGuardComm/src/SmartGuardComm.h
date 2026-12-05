#ifndef SMARTGUARD_COMM_H
#define SMARTGUARD_COMM_H

#include <Arduino.h>
#include <SoftwareSerial.h>
#include <SmartGuardSensors.h>

/*
 * ============================================================================
 * SmartGuardComm — Standalone OOP Communication Protocol Library
 *
 * Framed, XOR-checksummed non-blocking ASCII UART protocol between
 * ATmega328P (Arduino Pro Mini / Uno) and the always-awake ESP-01 bridge
 * (SmartGuardESP01.ino):
 *   - 100% Non-Blocking millis() polling (zero delay() calls)
 *   - Receives $CMD, $CFG (EEPROM sync from AP portal), and $NET frames
 *   - Sends $TEL, $ACK, $CHK, and $EVT (SLEEP_START / WAKE / MODE) frames
 *   - Uses AVR Flash PROGMEM for minimal SRAM footprint
 * ============================================================================
 */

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
  char cmdId[40];
  char command[24];
  char value[16];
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

  bool isBusy() const { return _inFrame; }
  bool isEspResponding() const { return _netStatus.lastUpdateMs > 0; }
  bool isWifiConnected() const { return _netStatus.wifiConnected; }
  bool isCloudOnline() const { return _netStatus.cloudOnline; }
  void triggerCommandPoll() {}
  void setPollHoldMs(uint16_t /*holdMs*/) {}
  bool startSleepLongPoll(uint16_t /*holdMs*/) { return false; }
  bool isSleepPollArmed() const { return false; }
  void cancelIdlePoll() { _inFrame = false; _rxPos = 0; }
  void abortPendingTransaction() { _inFrame = false; _rxPos = 0; }
  bool hasSerialData() { return _serial.available() > 0; }
  bool wasLastHttpOk() const { return _netStatus.cloudOnline || _netStatus.wifiConnected; }

  bool hasCommand() const;
  bool readCommand(IncomingCommand& outCmd);

  bool hasConfigUpdate() const;
  bool readConfigUpdate(IncomingConfig& outCfg);

  bool hasNetworkUpdate() const;
  bool readNetworkStatus(NetworkStatus& outNet);
  const NetworkStatus& getNetworkStatus() const { return _netStatus; }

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
  void sendSleepEvent(bool enteringSleep, const char* source);

  bool sendModeEvent(
    SystemMode mode,
    bool relayOn,
    bool buzzerOn,
    LedColor ledColor,
    uint8_t ledBrightness,
    SafetyState safety,
    const __FlashStringHelper* source
  );
  void sendModeEvent(SystemMode mode, const char* source);

  static const char* modeToFlash(SystemMode mode);
  static const char* safetyToFlash(SafetyState safety);
  static const char* ledToFlash(LedColor color);

  static const __FlashStringHelper* modeToStr(SystemMode mode);
  static const __FlashStringHelper* safetyToStr(SafetyState safety);
  static const __FlashStringHelper* ledToStr(LedColor color);

private:
  SoftwareSerial _serial;
  Stream*        _dbg;

  static const uint8_t RX_BUF_SIZE = 104;
  char     _rxBuf[RX_BUF_SIZE];
  uint8_t  _rxPos;
  bool     _inFrame;

  bool            _cmdReady;
  IncomingCommand _pendingCmd;

  bool           _cfgReady;
  IncomingConfig _pendingCfg;

  bool          _netReady;
  NetworkStatus _netStatus;

  void    _processLine(char* line);
  uint8_t _computeXor(const char* payload) const;
  void    _sendFramed(const char* payload);
};

#endif // SMARTGUARD_COMM_H
