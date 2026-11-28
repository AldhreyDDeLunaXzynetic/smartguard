# SMARTGUARD: IoT-Based Smart Plug Monitoring and Protection System

**PAMPANGA STATE UNIVERSITY**  
Villa de Bacolor, Pampanga  
**COLLEGE OF ENGINEERING AND ARCHITECTURE**  
Department of Computer Engineering  

**Course:** CpE 414 – Embedded Systems (3 Lec. Hrs. / 3 Lab. Hrs.)  
**Assessment:** Final Examination – System Development  
**Instructor:** Engr. Jhester John M. De Leon, CpE  
**Evaluated By:** Asil Kastle S. Dela Cruz, PCpE, MIT (Chairperson, CpE Department)  
**Approved By:** Jun P. Flores, PECE, Ph.D (Dean, CEA)  

**Project Team Members:**
- Aldhrey De Luna
- Hannah Abesamis
- Ivan Yalung
- Louise Espiritu
- Reymark Laxa

---

## Table of Contents

- **Chapter 1** – Project Overview
- **Chapter 2** – Components
- **Chapter 3** – Schematic and PCB Layout
- **Chapter 4** – Low-Power Implementation
- **Chapter 5** – Hardware Setup Instructions
- **Chapter 6** – Web Interface Guide
- **Chapter 7** – Database
- **Chapter 8** – Additional Features
- **Chapter 9** – Testing Documentation
- **Chapter 10** – Code and Repository
- **Chapter 11** – Weekly Progress

---

## Chapter 1 – Project Overview

SmartGuard is a low-power, IoT-based smart plug electrical monitoring, protection, and remote control system built around an **Arduino Pro Mini (ATmega328P, 5V / 16 MHz)** paired with an **ESP-01 (ESP8266)** Wi-Fi module. It continuously monitors AC line voltage, load current, active power, accumulated energy, and enclosure temperature for standard Philippine household AC mains (220–230 V, 60 Hz), automatically disconnecting the outlet relay if an electrical or thermal hazard occurs.

The system integrates three operating modes (**AUTO**, **MAINTENANCE**, and **SLEEP**) managed through both a physical hardware interrupt pushbutton (`SW1`) and a full-stack Next.js web interface backed by a dual-database architecture (online Supabase PostgreSQL plus an automatic-failover local offline database and ESP-01 LittleFS flash buffer).

### Core Objectives
1. **Autonomous Electrical & Thermal Protection:** Detect overvoltage, undervoltage, overcurrent, and overheating in real time and trip the AC relay automatically.
2. **Low-Power Embedded Optimization:** Minimize microcontroller energy draw using unused pin disabling, digital-pin sensor power switching, peripheral shutdown, and `SLEEP_MODE_PWR_DOWN` with Brown-Out Detector (BOD) disabled while keeping only the ESP-01 awake for remote interrupt wake-up.
3. **Resilient Dual-Database Logging:** Log sensor readings at 3-minute intervals (configurable 3–5 minutes) and record every microcontroller sleep session with offline storage and automatic cloud synchronization.
4. **Modular OOP Firmware:** Structure microcontroller code into two standalone, reusable Arduino OOP libraries (`SmartGuardSensors` and `SmartGuardComm`) imported into a non-blocking `millis()` and `switch-case` main `.ino` sketch.

---

## Chapter 2 – Components

### 2.1 Hardware Component List and Specifications

**Table 1. SmartGuard Hardware Components, Specifications, and System Purpose**

| Module / Component | Key Specifications | Purpose in SmartGuard |
|---|---|---|
| **Arduino Pro Mini (U1)** | ATmega328P, 5 V / 16 MHz, 32 KB Flash, 2 KB SRAM, 1 KB EEPROM, INT0/INT1 | Primary low-power controller: reads sensors, runs protection logic, manages modes, enters `SLEEP_MODE_PWR_DOWN` (BOD off). |
| **ESP-01 / ESP8266 (U2)** | 3.3 V, 80 MHz Tensilica, 1 MB Flash (256 KB LittleFS), 802.11 b/g/n Wi-Fi | Always-awake Wi-Fi bridge: forwards telemetry/logs, polls commands, wakes Pro Mini via `GPIO2` interrupt, hosts AP/EEPROM config portal. |
| **ZMPT101B AC Voltage Sensor (J5)** | 0–250 VAC isolation transformer + LM358 op-amp, 5 V supply, analog output | Measures switched AC outlet RMS voltage (`A0`); power-controlled via digital pin `D12`. |
| **ACS712 Current Sensor (J1)** | Hall-effect AC/DC sensor (20 A default, 100 mV/A), 5 V supply, analog output | Measures inline AC appliance load current (`A1`); power-controlled via digital pin `D13` (Uno: `A2`). |
| **DS18B20 Temperature Sensor (J2)** | 1-Wire digital sensor, −55 °C to +125 °C (±0.5 °C), 12-bit, 4.7 kΩ pull-up `R4` | Monitors plug/relay enclosure temperature (`D8`) non-blockingly; power-controlled via `D9`. |
| **5V Relay Module (J4 / J4_4)** | 5 V coil (optocoupled), 10 A / 250 VAC contact rating, Active-LOW trigger | Connects or disconnects AC live line (`Y1` → `Y2`) for automatic protection trips and remote/maintenance control (`D3`). |
| **Active Buzzer Module (J3)** | 5 V, 3-pin signal/VCC/GND | Audible warning chirp on threshold warning, rapid alarm on trip, and 3x beep test in Maintenance (`D4`). |
| **RGB Status LED (D1 `LED_KRBG`)** | Common-cathode RGB LED + `R1/R2/R3` (300 Ω) | Visual mode/safety indicator: Green (AUTO Normal), Yellow (Warning), Flashing Red (Tripped), Blue (Maintenance), OFF (Sleep); PWM brightness on `D5/D6`. |
| **Mode Pushbutton (SW1)** | Momentary SPST tactile switch to GND | Hardware interrupt `INT0` (`D2`): cycles `AUTO → MAINTENANCE → SLEEP` and wakes Pro Mini from Power-Down sleep locally. |
| **HLK-5M05 AC-DC Module (PS1)** | 100–240 VAC input, 5 VDC / 1 A (5 W) isolated output | Steps down mains AC (`Y1`) directly to regulated 5 VDC rail (with `C1`/`C2` 100 nF decoupling & `J6` header) for Arduino Pro Mini, relay, buzzer, LED, and sensor circuits. |
| **Mini360 Buck Converter (A1)** | 5 V input → 3.3 V step-down output | Provides high-efficiency 3.3 V rail for ESP-01 Wi-Fi TX peak current (~250 mA). |
| **Level Divider & Pull-ups (R5–R10)** | `R9=1 kΩ`, `R10=2 kΩ` (5V→3.33V RX divider); `R5–R8=10 kΩ` pull-ups; 1N5819 diode | Protects 3.3 V ESP-01 `URXD` and `GPIO2` wake line from 5 V Pro Mini signals; ensures reliable ESP boot. |

*(Note: Insert 2D component photographs for each physical module from your hardware kit alongside Table 1 before final printing.)*

### 2.2 Threshold Readings and System Interpretations

**Table 2. Sensor Normal Ranges, Thresholds, Hardware Responses, and Web Recommendations**

| Sensor / Parameter | Normal Operating Range | Warning Threshold | Critical Trip Threshold | System Response & Web Recommendation |
|---|---|---|---|---|
| **ZMPT101B AC Voltage** | 205.0 – 242.0 VAC (PH 230 V, 60 Hz) | < 205.0 V or > 242.0 V *(only while Relay ON)* | <= 190.0 V (Undervoltage) or >= 250.0 V (Overvoltage) | **Warning:** Yellow LED + intermittent buzzer + web AVR/brownout advisory. **Critical:** Relay trips OFF, flashing Red LED + alarm, alert logged, web recommends unplugging sensitive loads. |
| **ACS712 Load Current** | 0.00 – 80% of rated current (0 – 8.0 A default) | >= 80% rated current (>= 8.0 A) | >= 100% rated current (>= 10.0 A) | **Warning:** High load advisory on dashboard. **Critical:** Overcurrent trip opens relay immediately; user advised to reduce load before Reset Trip. |
| **DS18B20 Temperature** | 20.0 – 44.9 °C | >= 45.0 °C | >= 60.0 °C | **Warning:** Yellow LED + web suggestion to inspect ventilation & plug contacts. **Critical:** Thermal shutdown opens relay until enclosure cools and fault is reset. |
| **Computed Active Power** | 18 – 2,000 W (active load) | > 2,000 W (Peak) / 1.5–18 W (Standby) | Derived from V × I fault limits | **Standby (1.5–18 W):** Info recommendation suggesting Relay OFF or SLEEP mode to eliminate phantom load. **Peak (> 2,000 W):** High wattage circuit advisory. |

---

## Chapter 3 – Schematic and PCB Layout

### 3.1 Schematic Diagram (`SmartGuard.kicad_sch`)

![Figure 1. SmartGuard Complete KiCad Schematic Diagram](assets/smartguard-schematic.jpg)  
**Figure 1.** Complete SmartGuard Schematic Diagram showing Arduino Pro Mini (`U1`), ESP-01 (`U2`), AC-DC power supply (`PS1` `HLK-5M05` 5 V direct & `A1` `Mini360` 3.3 V), AC relay/sensor terminal blocks (`J4_4`, `J5_5`, `J1_1`), sensors (`J5`, `J1`, `J2`), actuators (`J4`, `J3`, `D1`), and hardware interrupt switch (`SW1`).

### 3.2 PCB Layout

![Figure 2. SmartGuard PCB Layout with Grouped Sensor Sockets and Labeled Silkscreen](assets/smartguard-pcb.jpg)  
**Figure 2.** SmartGuard PCB Layout featuring grouped 3-pin sensor/actuator sockets (`J1` ACS712, `J2` DS18B20, `J3` Buzzer, `J4` Relay, `J5` ZMPT101B), silkscreen pin & component labels, and minimized jumper traces.

### 3.3 Complete Microcontroller Pin Assignment

**Table 3. Arduino Pro Mini (U1) Complete Pin Assignment and Grouping**

| Pin | Mode / Role | Signal / Module | Schematic Group |
|---|---|---|---|
| `A0` | Analog Input (`DIDR0` disabled) | `J5` ZMPT101B Output | Voltage Sensor Group |
| `A1` | Analog Input (`DIDR0` disabled) | `J1` ACS712 Output | Current Sensor Group |
| `D2` (`INT0`) | External Interrupt (`INPUT_PULLUP`) | `SW1` Mode Switch + ESP-01 `GPIO2` (via diode) | Mode & Wake Interrupt |
| `D3` | Digital Output | `J4` Relay Signal (`J4_4` AC Relay) | Relay Output Group |
| `D4` | Digital Output | `J3` Buzzer Signal | Buzzer Output Group |
| `D5` (PWM) | PWM Output | `D1` Red Anode via `R3` (300 Ω) | RGB LED Group |
| `D6` (PWM) | PWM Output | `D1` Green Anode via `R2` (300 Ω) | RGB LED Group |
| `D7` | Digital Output | `D1` Blue Anode via `R1` (300 Ω) | RGB LED Group |
| `D8` | 1-Wire Digital I/O | `J2` DS18B20 Data + `R4` (4.7 kΩ) | Temp Sensor Group |
| `D9` | Digital Power Control Output | `J2` DS18B20 VCC + top of `R4` | Sensor Power Control |
| `D10` | SoftwareSerial RX (9600 baud) | `U2` ESP-01 `UTXD` (`ESP_TX`) | ESP-01 UART Group |
| `D11` | SoftwareSerial TX (9600 baud) | `R9(1k)/R10(2k)` → `U2` `URXD` (`ESP-RX`) | ESP-01 UART Group |
| `D12` | Digital Power Control Output | `J5` ZMPT101B VCC | Sensor Power Control |
| `D13` | Digital Power Control Output | `J1` ACS712 VCC *(Uno uses `A2`)* | Sensor Power Control |
| `D0, D1, A2–A5` | **Disabled Unused (`INPUT_PULLUP`)** | Unconnected in production (`USART0/TWI/SPI` off) | Low-Power Disabled |

---

## Chapter 4 – Low-Power Implementation

### 4.1 Microcontroller Selection
SmartGuard uses the **Arduino Pro Mini (ATmega328P, 5 V / 16 MHz) + ESP-01 (ESP8266)** pair. Unlike an Arduino Uno or Nano, the Pro Mini omits a permanent USB-to-serial bridge IC, allowing the MCU rail to drop to microamp-level current during Power-Down sleep.

### 4.2 Disabling Unused Pins and On-Chip Peripherals
On boot, `disableUnusedPins()` eliminates floating CMOS gate leakage and powers down unused hardware blocks:
- **6 Disabled Digital Pins (`INPUT_PULLUP`):** `D0` (`RXI`), `D1` (`TXO`), `A2`, `A3`, `A4`, and `A5` (when `PRO_MINI_SERIAL_DEBUG == 0`, default for production PCB; plus `D12` and `D13` if using a shared MOSFET).
- **Analog Input Digital Buffer Disable:** `DIDR0 |= (1 << ADC0D) | (1 << ADC1D)` disconnects digital input buffers on `A0` and `A1`.
- **Unused Peripherals Powered Down:** Analog Comparator (`ACSR |= (1 << ACD)`), `power_usart0_disable()`, `power_twi_disable()`, and `power_spi_disable()`.
- **ADC Shutdown During Sleep:** `ADCSRA &= ~(1 << ADEN)` disables the ADC before sleep (~230 µA saved) and re-enables it on wake.

### 4.3 Controlled Sensor Power via Digital Pins
The `SmartGuardSensors` OOP library controls power to all three sensors via MCU digital pins (`D9` → DS18B20 + `R4`, `D12` → ZMPT101B, `D13` → ACS712). Before turning `D9` LOW during `SLEEP`, `powerOff()` first switches `D8` to `INPUT` / `LOW` to prevent parasitic current leaking into the DS18B20 through the 1-Wire data line.

### 4.4 Power-Down Sleep with BOD Disabled & ESP-01 Interrupt Wake
Only the **Arduino Pro Mini sleeps**; the **ESP-01 remains awake** to poll `/api/device/<code >/pending-command`. When `MODE_SLEEP` runs:
1. Arduino transmits `$EVT,SLEEP_START,<source>*HH` to ESP-01 (with a 25 ms UART flush, strictly <= 50 ms), cuts sensor power, turns off LED/buzzer/relay, disables the ADC, clears `EIFR`, and attaches `LOW`-level interrupt `INT0` on `D2`.
2. Arduino executes the exact AVR-libc Power-Down + BOD disable sequence:
   ```cpp
   set_sleep_mode(SLEEP_MODE_PWR_DOWN);
   noInterrupts();
   sleep_enable();
   sleep_bod_disable(); // Called immediately before sleep_cpu()
   interrupts();
   sleep_cpu();         // CPU halts completely until INT0 fires
   sleep_disable();
   ```
3. **Remote Wake via Website:** When the user clicks **Wake Microcontroller** on the website, the awake ESP-01 receives `WAKE_CMD` and drives **`GPIO2` LOW for 35 ms** (non-blocking `millis()` timer). Through the 1N5819/1N4148 blocking diode (cathode → `GPIO2`, anode → `D2`), this pulls `INT0` (`D2`) LOW without exposing 3.3 V `GPIO2` to 5 V. The Pro Mini wakes instantly, re-enables the ADC and sensors, returns to `MODE_AUTO`, sends `$EVT,WAKE`, and the ESP-01 closes the `sleep_logs` entry in the database.

---

## Chapter 5 – Hardware Setup Instructions

1. **Inspect & Populate PCB:** Install female headers for `U1` (Pro Mini) and `U2` (ESP-01) so both can be removed for programming. Confirm `PS1` (`HLK-5M05`) regulated 5.0 V output (`C1`/`C2` 100 nF) and tune `A1` (`Mini360`) to 3.30 V output before inserting microcontrollers.
2. **Sensor Power & Wake Wiring:** Ensure `J2` Pin 1 + top of `R4` connect to `D9`, `J5` Pin 1 to `D12`, `J1` Pin 1 to `D13`, and solder the 1N5819/1N4148 diode from Arduino `D2` (anode) to ESP-01 `GPIO2` (cathode).
3. **AC Mains Safety Wiring:** Disconnect mains power completely. Wire AC input (`Y1`) through a 1 A slow-blow fuse and 10D471K MOV into `PS1` (`HLK-5M05`). Route AC Live through `J4_4` (Relay COM/NO) → `J5_5` (ZMPT101B) → `J1_1` (ACS712) → load outlet (`Y2`).
4. **Flash Arduino Pro Mini:** Open `firmware/arduino_pro_mini/SmartGuardProMini/SmartGuardProMini.ino` in Arduino IDE (`OneWire`, `DallasTemperature`, `SmartGuardSensors`, and `SmartGuardComm` installed). Select `Arduino Pro or Pro Mini` → `ATmega328P (5V, 16 MHz)` and upload via 5 V FTDI adapter.
5. **Flash ESP-01:** Using a 3.3 V USB-TTL programmer with `GPIO0` tied to `GND` at boot, open `firmware/esp01_bridge/SmartGuardESP01/SmartGuardESP01.ino`, select `Generic ESP8266 Module` (`1MB FS:256KB`), and upload. Remove `GPIO0` from `GND` and seat ESP-01 into `U2`.
6. **Provision & Configure Wi-Fi via AP Portal:** Run `node scripts/provision-device-token.mjs SG-001` to obtain the Bearer token. Connect a phone/laptop to Wi-Fi **`SmartGuard-Setup`** (`smartguard`), open **`http://192.168.4.1`**, enter Wi-Fi STA credentials, server URL, device code, Bearer token, thresholds, and 180 s log interval, and click **Save to EEPROM & Reconnect**.

---

## Chapter 6 – Web Interface Guide

### 6.1 Operating Modes Overview
- **AUTO Mode:** Autonomous safety monitoring with live sensor cards (Voltage, Current, Power, Temp, Energy), live output device pills (Relay, Buzzer, RGB LED, Sensor Power), Smart Recommendations, Power Consumption chart, and 3–5 minute Database Sensor Log table.
- **MAINTENANCE Mode:** Pauses automatic trip logic and scheduled logging so users can run **On-Demand Sensor Check** (`Read Sensors Now`) and test every hardware output (**Relay**, **Buzzer**, **RGB LED color + PWM brightness slider**).
- **SLEEP Mode:** Displays **Awake / Asleep** status, last state-change timestamp, live sleep timer, **Put Microcontroller to Sleep** (`SLEEP_CMD`) and **Wake Microcontroller** (`WAKE_CMD`) buttons, frozen sensor dashboard & logs, and the database-backed **Sleep Session Log Table**.

### 6.2 Reference of Every Page, Display, Button, and Clickable Element

**Table 4. Complete Web Interface Element Guide**

| Page / Section | Element / Control | Type | Function & Behavior |
|---|---|---|---|
| **Sidebar Navigation** | Dashboard, Devices, Inbox, Live Monitoring, Alerts, History, 36h Testing, Commands, Profile, Settings, Logout | Navigation Links / Button | Switches between authenticated views; displays live unread badges on Alerts & Inbox; Logout ends Supabase session. |
| **Dashboard Header** | Active Device Selector (`<select>`) | Dropdown | Switches all dashboard readings, modes, charts, and logs to the selected SmartGuard unit. |
| **Dashboard Header** | `Refresh` / `Sync View` | Button | Forces immediate reload of telemetry, device state, alerts, sleep logs, and offline sync status. |
| **Dashboard Summary** | Total Devices, Online Devices, Active Alerts, Protection State, Realtime Badge | Status Displays | Real-time KPI summary cards and WebSocket/fallback connectivity badge. |
| **Live Measurements** | Voltage (V), Current (A), Power (W), Temperature (°C), Energy (Wh) | Live Sensor Cards | Auto-updating live readings from ZMPT101B, ACS712, DS18B20, and computed power/energy. |
| **Mode Control Hub** | `AUTO Mode`, `MAINTENANCE Mode`, `SLEEP Mode` Tabs | Mode Selector Cards | Selects operating mode view and shows `Active on MCU` badge on whichever mode the Arduino currently reports. |
| **Output Devices Strip** | Relay (`J4 · D3`), Buzzer (`J3 · D4`), RGB LED (`D1 · D5–D7`), Sensor Power (`D9/D12/D13`) | Output Status Displays | Shows real-time ON/OFF, color, PWM %, and power state of every physical output on the PCB. |
| **Dual-DB Sync Bar** | Online DB Badge, Local Offline DB Count, Pending Sync Count, `Test Offline Failover`, `Sync Now` | Status & Action Controls | Displays live dual-DB sync state, allows manual sync trigger, and supports testing offline failover → automatic online sync. |
| **AUTO Panel** | Smart Recommendations Card | Diagnostic Display | Automatically generates OK/INFO/WARNING/CRITICAL suggestions whenever Voltage, Current, Temp, or Power crosses thresholds. |
| **AUTO Panel** | `3m` / `4m` / `5m` Log Interval Buttons, `Scheduled Logs Only` Toggle, Data Log Table, `Export PDF Report` | Controls & Table | Updates hardware EEPROM log interval (`SET_LOG_INTERVAL`), filters database logs, and downloads formatted PDF report. |
| **MAINTENANCE Panel** | `Enter MAINTENANCE Mode` / `Resume AUTO Mode` | Mode Action Buttons | Sends `SET_MODE_MAINTENANCE` (pauses auto protection) or `SET_MODE_AUTO`. |
| **MAINTENANCE Panel** | `Read Sensors Now` & Sensor Check Rows | Button & Display | Queues `READ_SENSORS`; displays hardware-acknowledged ZMPT101B, ACS712, DS18B20, and Power readings with `OK/WAIT` badges. |
| **MAINTENANCE Panel** | Relay (`ON`/`OFF`/`Reset Trip`), Buzzer (`3x Beep`/`ON`/`OFF`), RGB LED (`Red`/`Green`/`Blue`/`Yellow`/`OFF` + `0–100% PWM Slider` + `Apply Level`) | Actuator Controls | Sends direct hardware test commands to verify each physical actuator responds accurately. |
| **SLEEP Panel** | `Put Microcontroller to Sleep` (`SLEEP_CMD`), `Wake Microcontroller` (`WAKE_CMD`), Status & Live Sleep Timer, Sleep Session Log Table | Controls, Display & Table | Puts Arduino into `SLEEP_MODE_PWR_DOWN` (BOD off), wakes via ESP-01 hardware interrupt, displays Awake/Asleep + last change, and lists DB sleep logs (start, wake, duration, trigger, wake source). |
| **History Page** | Device Filter, Range Buttons (`24h`/`7d`/`30d`/`All`), Power Chart, Telemetry Table, `Export PDF Report`, `Export loaded CSV` | Analytics & Export | Displays aggregated historical metrics/charts and exports full multi-page PDF or CSV logs. |
| **36h Testing Page** | Progress Bar, Rubric Score Card, `Start/Stop Live Session`, Manual Session Form, Sessions Table, `Export Testing PDF Report` | Testing Tracker | Records multi-session 36-hour system testing dates/times, computes CpE 414 rubric score, and exports complete testing PDF. |
| **Devices & Inbox** | `Pair Device`, Device Settings, `Share / Invite Member`, Accept/Reject Invitations, Role Management | Management Controls | Pairs 6-digit devices securely, manages Owner/Viewer roles, transfers Primary Owner, and views system notifications. |
| **Commands / Alerts / Settings** | Relay Commands, `Acknowledge Alert`, Light/Dark Theme Toggle, Profile Avatar Upload | Utility Controls | Audits command queue/acknowledgements, acknowledges electrical alerts, and configures light/dark glass UI preferences. |

---

## Chapter 7 – Database

SmartGuard uses a **three-tier Offline + Online Database Architecture** ensuring zero data loss during internet or server outages:

1. **Online Cloud Database (Supabase PostgreSQL):**
   - `public.profiles`, `public.devices`, `public.user_devices`, `public.device_api_credentials`
   - `public.telemetry` (stores voltage, current, power, temperature, energy, relay/buzzer/LED states, operating mode, `is_scheduled_log`, `sync_source`, and unique `client_record_id`)
   - `public.sleep_logs` (stores `started_at`, `woke_at`, `duration_s`, `trigger_source`, `wake_source`, `status`, and unique `client_record_id`)
   - `public.commands`, `public.alerts`, `public.testing_sessions`, `public.device_invitations`, `public.inbox_messages`
   - Secured with Row-Level Security (RLS) so authenticated users can only query their assigned devices.
2. **Local Offline Server Database (`data/smartguard-offline-db.json` via `lib/offline-db.ts`):**
   - Atomic write-ahead file store (up to **50,000 telemetry rows** = >100 days at 3-minute logging, 5,000 sleep logs, 5,000 alerts, plus cached SHA-256 device auth tokens).
   - Whenever Supabase is unreachable, `/api/device/[deviceCode]/telemetry` and `/sleep-event` seamlessly save incoming data locally (`synced: false`, HTTP `202 Accepted`) and serve merged online+offline rows to the UI.
3. **Hardware Offline Flash Buffer — No SD Card Required (ESP-01 Onboard 256 KB LittleFS):**
   - SmartGuard does **not** require an external microSD module on the PCB. Instead, the ESP-01's built-in 1 MB SPI Flash is partitioned with a **256 KB LittleFS filesystem** (`1MB (FS:256KB OTA:~370KB)`).
   - If Wi-Fi or the local server goes down, the ESP-01 automatically logs scheduled 3–5 minute readings into `/offline_tel.jsonl` (up to **750 rows = 37.5 hours** at 3-minute intervals, rate-limited so 5-second live updates never flood flash) and offline sleep/wake transitions into `/offline_slp.jsonl` (up to **100 events**).
   - Each flash entry records its queue uptime so that upon Wi-Fi reconnection, the ESP-01 injects exact `ageSeconds` and batch-uploads everything to `/api/device/[deviceCode]/telemetry` and `/sleep-event`, reconstructing accurate historical timestamps with zero data loss.
4. **Automatic Synchronization (`syncOfflineDatabaseToSupabase()` & `/api/sync`):**
   - Triggered automatically whenever connectivity returns (ESP-01 15-second flush loop, every successful API call, browser `online` event, dashboard poll, or manual **Sync Now** click).
   - Uploads all `synced: false` telemetry, sleep logs, alerts, and testing sessions in chunks and deduplicates via non-partial `UNIQUE` `client_record_id` indexes so zero duplicate records occur.

---

## Chapter 8 – Additional Features

**Table 5. Implemented Extra Credit & Value-Added Features**

| Feature | Rubric Category | Description & How to Use |
|---|---|---|
| **1. Authentication & Login System** | Login Page (+2) | Secure Supabase email/password Login (`/login`), Signup (`/signup`), Forgot/Update Password, and Next.js `proxy.ts` route protection. |
| **2. EEPROM + AP Web Config Portal** | EEPROM + AP Web (+5) | ESP-01 hosts Wi-Fi AP **`SmartGuard-Setup`** (`http://192.168.4.1`) allowing users to modify STA Wi-Fi SSID/password, Server URL, Device Code, Bearer Token, trip thresholds, and 3–5 min log interval. Persists to ESP8266 EEPROM and pushes `$CFG` updates to Arduino Pro Mini EEPROM. |
| **3. Multi-Page PDF Log Generator** | PDF Log Generation (+3) | Pure-TypeScript PDF 1.4 generator (`lib/pdf-report.ts`) available on Dashboard, History, and 36h Testing pages; downloads formatted multi-page PDF reports with KPIs, sensor log tables, sleep duration logs, and testing sessions. |
| **4. 36-Hour Testing Session Tracker** | Proposed Feature | Dedicated `/testing` page with live timer, manual session entry, cumulative 36-hour progress bar, live CpE 414 rubric score calculation, and PDF export. |
| **5. Multi-User Device Sharing & Inbox** | Proposed Feature | 6-digit cryptographic device pairing, Primary Owner / Shared Owner / Viewer RBAC permissions, invitation workflow, and system Inbox (`/devices`, `/inbox`). |
| **6. Live Multi-Device Comparison & PWA** | Proposed Feature | Real-time side-by-side multi-device telemetry comparison (`/monitoring`), Service Worker PWA, and instant Light/Dark glass UI theme (`/settings`). |

---

## Chapter 9 – Testing Documentation

> **Status:** System hardware implementation and 36-hour multi-session testing are pending field execution. The tables below are formatted per CpE 414 guidelines (target: **>= 36 total hours** at a **3-minute log interval** for full 20/20 points) and will be populated directly from SmartGuard's **36h Testing Tracker (`/testing`)** and **Export PDF Report** tool upon completion of hardware runs.

### 9.1 Testing Session Schedule Log

**Table 6. 36-Hour System Testing Session Record (Log Interval: 3 Minutes)**

| Session # | Date | Start Time | End Time | Duration (Hours) | Log Interval | Appliance / Load Tested | Remarks |
|---|---|---|---|---|---|---|---|
| 1 | *[YYYY-MM-DD]* | *[HH:MM]* | *[HH:MM]* | *[e.g., 6.0]* | 3 mins | *[To be filled]* | *[To be filled]* |
| 2 | *[YYYY-MM-DD]* | *[HH:MM]* | *[HH:MM]* | *[e.g., 6.0]* | 3 mins | *[To be filled]* | *[To be filled]* |
| 3 | *[YYYY-MM-DD]* | *[HH:MM]* | *[HH:MM]* | *[e.g., 6.0]* | 3 mins | *[To be filled]* | *[To be filled]* |
| 4 | *[YYYY-MM-DD]* | *[HH:MM]* | *[HH:MM]* | *[e.g., 6.0]* | 3 mins | *[To be filled]* | *[To be filled]* |
| 5 | *[YYYY-MM-DD]* | *[HH:MM]* | *[HH:MM]* | *[e.g., 6.0]* | 3 mins | *[To be filled]* | *[To be filled]* |
| 6 | *[YYYY-MM-DD]* | *[HH:MM]* | *[HH:MM]* | *[e.g., 6.0]* | 3 mins | *[To be filled]* | *[To be filled]* |
| **TOTAL** | — | — | — | **[Target: >= 36.0 hrs]** | **3 mins** | — | — |

### 9.2 Sensor Data Logs (3-Minute Interval Database Export)
*[Attach or paste exported 3-minute interval sensor data log PDF/table from Dashboard → Export PDF Report or History → Export PDF Report after testing.]*

### 9.3 Microcontroller Sleep Duration Logs
*[Attach or paste exported sleep session logs (Start Time, Wake Time, Total Sleep Duration, Trigger/Wake Interrupt Source) from SLEEP Mode → Export PDF Report after testing.]*

---

## Chapter 10 – Code and Repository

### 10.1 Firmware OOP Architecture & Compiler Verification
All microcontroller code is cleanly separated into standalone Arduino OOP libraries imported into the main `.ino` sketch (`#include <SmartGuardSensors.h>` and `#include <SmartGuardComm.h>`), using `enum SystemMode` (`MODE_SLEEP`, `MODE_AUTO`, `MODE_MAINTENANCE`), `switch-case` dispatching, hardware interrupts, and non-blocking `millis()` timing (zero `delay() > 50 ms`).

**Table 7. Verified Firmware Build Summary (`arduino-cli`)**

| Target Firmware | Board FQBN | Flash Usage | SRAM / RAM Usage | Build Status |
|---|---|---|---|---|
| **Arduino Pro Mini (Production)** | `arduino:avr:pro:cpu=16MHzatmega328` | 20,798 / 30,720 B (**67%**) | 662 / 2,048 B (**32%**, 1,386 B free) | **PASS (0 errors)** |
| **Arduino Uno R3 (Prototype)** | `arduino:avr:uno` | 23,660 / 32,256 B (**73%**) | 853 / 2,048 B (**41%**, 1,195 B free) | **PASS (0 errors)** |
| **ESP-01 Wi-Fi Bridge** | `esp8266:esp8266:generic:eesz=1M256` | 420,868 / 1,048,576 B (**40%**) | 32,568 / 80,192 B (**40%**) | **PASS (0 errors)** |

### 10.2 Project Repository Structure
- **Repository Link:** *[Insert your GitHub repository URL here]*
- **Standalone OOP Libraries:** `firmware/libraries/SmartGuardSensors/` & `firmware/libraries/SmartGuardComm/`
- **Arduino Pro Mini Main Sketch:** `firmware/arduino_pro_mini/SmartGuardProMini/SmartGuardProMini.ino`
- **Arduino Uno Prototype Sketch:** `firmware/arduino_uno/SmartGuardUno/SmartGuardUno.ino`
- **ESP-01 Bridge & AP/EEPROM Portal:** `firmware/esp01_bridge/SmartGuardESP01/SmartGuardESP01.ino`
- **Next.js Web App & APIs:** `app/`, `components/`, `lib/offline-db.ts`, `lib/recommendations.ts`, `lib/pdf-report.ts`
- **Supabase SQL Migrations:** `supabase/schema.sql`, `supabase/device-access-v2.sql`, `supabase/modes-and-sleep-v3.sql`

---

## Chapter 11 – Weekly Progress

**Table 8. Three-Week Project Development Progress and Member Contributions**

| Week | Key Milestones Completed | Evidence / Proof | Member Contributions |
|---|---|---|---|
| **Week 1** | System architecture, KiCad schematic (`SmartGuard.kicad_sch`) and PCB layout design, power rail (`HLK-5M05` 5 V + `Mini360` 3.3 V), Supabase schema & authentication foundation. | KiCad schematic & PCB exports, initial git commits, database SQL scripts. | *Aldhrey De Luna, Hannah Abesamis, Ivan Yalung, Louise Espiritu, Reymark Laxa — [Insert exact task split & commit links]* |
| **Week 2** | OOP Arduino libraries (`SmartGuardSensors`, `SmartGuardComm`), Pro Mini & Uno non-blocking firmware with low-power `SLEEP_MODE_PWR_DOWN` + `sleep_bod_disable()`, ESP-01 AP/EEPROM portal & LittleFS offline queue, web 3-mode dashboard (`AUTO`, `MAINTENANCE`, `SLEEP`), offline-to-online sync, and PDF export. | `arduino-cli` passing builds (Pro Mini/Uno/ESP-01), Next.js `npm run build` pass, live dashboard screenshots, git commits. | *Aldhrey De Luna, Hannah Abesamis, Ivan Yalung, Louise Espiritu, Reymark Laxa — [Insert exact task split & commit links]* |
| **Week 3** | Physical PCB soldering & bench bring-up, 36-hour multi-session load testing at 3-minute log intervals, sleep/wake interrupt verification, offline-to-online failover verification, final documentation packaging. | 36-hour testing PDF export, hardware photos, sleep log screenshots, final repository release tag. | *Aldhrey De Luna, Hannah Abesamis, Ivan Yalung, Louise Espiritu, Reymark Laxa — [Insert exact task split & commit links]* |
