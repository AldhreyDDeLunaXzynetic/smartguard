/*
 * ============================================================================
 * SMARTGUARD — ESP-01 (ESP8266) ALWAYS-AWAKE WI-FI BRIDGE (.ino + .h + .cpp)
 *
 * Modular Sketch Architecture:
 *   - SmartGuardESP01.ino  : Main setup() & non-blocking loop() pipeline
 *   - SmartGuardBridge.h   : Hardware constants, EspConfig struct & class API
 *   - SmartGuardBridge.cpp : EEPROM, UART bridge, HTTP/S, LittleFS & AP Portal
 *
 * Companion firmware for U2 (ESP-01v090) wired to U1 (Arduino Pro Mini):
 *   - UTXD (Pin 1)  -> Pro Mini D10 (RX)
 *   - URXD (Pin 8)  <- R9(1K)/R10(2K) <- Pro Mini D11 (TX)
 *   - GPIO2 (Pin 4) -> Blocking diode -> Pro Mini D2 (INT0) / D3 (INT1)
 *
 * Arduino IDE Board Settings:
 *   Board      : Generic ESP8266 Module
 *   Flash Size : 1MB (FS:256KB OTA:~370KB)
 *   Baud Rate  : 115200 (flashing); Runtime UART to Pro Mini = 9600 baud
 * ============================================================================
 */

#include "SmartGuardBridge.h"

void setup() {
  SmartGuardBridge::begin();
}

void loop() {
  uint32_t now = millis();

  // 1. Handle SoftAP EEPROM setup portal (http://192.168.4.1)
  SmartGuardBridge::handlePortalClient();

  // 2. Finish active 46 ms GPIO2 wake interrupt pulse non-blockingly & retry if needed
  SmartGuardBridge::serviceWakeInterruptPulse(now);

  // 3. Read incoming $TEL / $ACK / $CHK / $EVT frames from Arduino Pro Mini
  SmartGuardBridge::pollArduinoUart();

  // 4. Push live Wi-Fi / Website status ($NET) to Pro Mini for R-Y-G LED indicator
  SmartGuardBridge::sendNetworkStatusToArduino(false);

  // 5. Reconnect Wi-Fi STA non-blockingly if genuinely disconnected > 20 s
  SmartGuardBridge::serviceWifiReconnect(now);

  // 6. Poll /pending-command directly while Arduino sleeps or telemetry is idle
  SmartGuardBridge::serviceCommandPolling(now);

  // 7. Auto-sync LittleFS offline telemetry & sleep logs once connection returns
  SmartGuardBridge::serviceOfflineQueueSync(now);
}
