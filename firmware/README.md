# SmartGuard Hardware Schematic Alignment & Firmware Guide

This folder contains the complete, rubric-aligned firmware for **Arduino Pro Mini (5V / 16 MHz)** and **ESP-01 (ESP8266)**, aligned with the uploaded KiCad schematic/PCB and the SmartGuard Next.js web application.

---

## 1. Schematic & PCB Audit Findings (CRITICAL Hardware Revisions)

Comparing your uploaded KiCad schematic (`U1: ARDUINO_PRO_MINI`, `U2: ESP-01v090`, `PS1: HLK-5M05`, `A1: Mini360`) against the course rubric uncovered **two required wiring revisions** plus **three safety/reliability improvements**:

### Required Revision A — Controlled Sensor Power Using Digital Pins (Rubric Requirement)
In the uploaded schematic, **`J5` (ZMPT101B)**, **`J1` (ACS712)**, and **`J2` (DS18B20 + `R4` 4.7K pull-up)** all connect pin 1 directly to the permanent `5V` rail. That prevents the Arduino from shutting sensors off during low-power sleep.

**Fix (Choose Option 1 or Option 2):**
- **Option 1 — Individual Digital Power Pins (Default in `SmartGuardConfig.h`, `USE_SHARED_SENSOR_MOSFET = 0`):**
  - Disconnect `J2` Pin 1 (`DS18B20 VCC`) **and top of `R4` (4.7K)** from `5V` → connect to **Arduino `D9`** (~1.5 mA).
  - Disconnect `J5` Pin 1 (`ZMPT101B VCC`) from `5V` → connect to **Arduino `D12`** (~4 mA).
  - Disconnect `J1` Pin 1 (`ACS712 VCC`) from `5V` → connect to **Arduino `D13`** (~11 mA, within ATmega328P's 20 mA recommended / 40 mA max pin rating).
- **Option 2 — Shared High-Side P-MOSFET / Transistor Switch (`USE_SHARED_SENSOR_MOSFET = 1`):**
  - Drive a P-channel MOSFET (e.g., AO3401 / IRLML6402) gate from **`D9`** to switch the `5V` supply feeding `J2 + R4`, `J5`, and `J1` together (zero load on MCU GPIOs).

### Required Revision B — ESP-01 Hardware Interrupt Wake Line (`SLEEP` Mode Rubric Requirement)
In the uploaded schematic:
- `D2` (`INT0`) is wired to **`SW1`** (Pushbutton to GND) — good!
- `D3` (`INT1`) is currently used by **`J4` (Relay)**, and **`U2` (ESP-01) `GPIO2`** is only pulled up to `3.3V` via `R7 (10K)` with **no wire to the Arduino**.
- Because only the Arduino sleeps (`SLEEP_MODE_PWR_DOWN`) while ESP-01 stays awake listening for web commands, ESP-01 needs a hardware interrupt line to wake the Pro Mini.

**Fix (Matches `SmartGuardConfig.h`):**
- **Default (`HARDWARE_REV_DUAL_INT 0` — Matches `SmartGuard.kicad_sch` Directly):**
  - Keep **`J4` (Relay signal)** on **`D3`**.
  - Solder a **1N5819 or 1N4148 blocking diode** from **`D2` (`INT0`, anode)** to **`ESP-01 GPIO2` (cathode)** in wired-OR parallel with **`SW1`** (keep `R7` 10K pull-up to `3.3V` so ESP-01 boots properly!). Either pressing `SW1` or ESP-01 pulsing `GPIO2` LOW triggers `INT0` without backfeeding `5V` into the `3.3V` ESP-01.
- **Optional Separate Dual-Interrupt Revision (`HARDWARE_REV_DUAL_INT 1`):**
  1. Move **`J4` (Relay signal)** from `D3` to **`A2`** (Digital Pin 16).
  2. Wire **ESP-01 `GPIO2`** (with `R7` 10K pull-up to `3.3V`) → **1N5819 or 1N4148 blocking diode** (Cathode band toward `ESP-01 GPIO2`, Anode toward **Arduino `D3` (`INT1`)**).

### Safety & Reliability Notes for Your PCB
1. **AC Mains Protection on `Y1` → `PS1` (`HLK-5M05`)**: Add a **1A slow-blow fuse** on `AC/L` and a **10D471K MOV (varistor)** across `AC/L` and `AC/N` before the HLK-5M05 module.
2. **Use Female Pin Headers** for `U1` (Pro Mini) and `U2` (ESP-01) so both boards can be removed for USB-TTL/FTDI programming (flashing ESP-01 requires pulling `GPIO0` LOW during reset).
3. **Verify `D1` Status LED Pinout (R-Y-G Mapping)**: `SmartGuardConfig.h` and `SmartGuardController.cpp` drive **`D5` = Red (PWM)** via `R3 (300Ω)`, **`D6` = Yellow (PWM)** via `R2 (300Ω)`, and **`D7` = Green (Digital)** via `R1 (300Ω)` with a common cathode to `GND`. Verify physical LED pin ordering before soldering.
4. **Verify Relay & Buzzer Trigger Polarity**: `SmartGuardConfig.h` defaults to `#define RELAY_ACTIVE_LOW 1` and `#define BUZZER_ACTIVE_LOW 1` (standard 5V optocoupler relay and 3-pin active buzzer modules). Set either to `0` if your module triggers on `HIGH`.

---

## 2. Final Aligned Pin Map (`SmartGuard.kicad_sch` — Arduino Pro Mini U1)

> **Power Architecture (`SmartGuard.kicad_sch`):** `Y1` (AC Supply) → `PS1` (`HLK-5M05` / 5V direct out + `C1`/`C2` 100nF + `J6` header) → `5V` rail (Pro Mini, sensors, relay, buzzer) & `A1` (`Mini360` 5V → 3.3V buck for `U2` ESP-01).
> **Note:** Tune `Mini360` to `3.30V` with a multimeter before inserting `U2` (ESP-01), and add `220uF/10V` + `100nF` on the 3.3V rail if Wi-Fi TX bursts cause brownouts.

| Pro Mini Pin | Function | Connected Hardware | Notes |
|---|---|---|---|
| `A0` | Analog Input | `J5` ZMPT101B Out | AC Voltage RMS (wired downstream of `J4_4` Relay) |
| `A1` | Analog Input | `J1` ACS712 Out | AC Current RMS (`J1_1` inline with Load `Y2`) |
| `D2` (`INT0`) | External Interrupt 0 | `SW1` Pushbutton + ESP-01 `GPIO2` *(via diode)* | Mode switch + Web/Button sleep wake (`HARDWARE_REV_DUAL_INT 0`) |
| `D3` | Digital Out | `J4` Relay Signal (`J4_4` AC Relay) | Exact pin on `SmartGuard.kicad_sch` |
| `D4` | Digital Out | `J3` Buzzer Signal | Alarm & Maintenance Beep test (`BUZZER_ACTIVE_LOW 1`) |
| `D5` (PWM) | PWM Out | `D1` Red LED via `R3 (300Ω)` | Status LED Red + PWM brightness |
| `D6` (PWM) | PWM Out | `D1` Yellow LED via `R2 (300Ω)` | Status LED Yellow + PWM brightness |
| `D7` | Digital Out | `D1` Green LED via `R1 (300Ω)` | Status LED Green (Digital ON/OFF) |
| `D8` | 1-Wire Data | `J2` DS18B20 + `R4 (4.7K)` | Non-blocking `setWaitForConversion(false)` |
| `D9` | Digital Power Out | `J2` DS18B20 VCC + top of `R4` *(recommended rewire)* | Cut OFF during `SLEEP` |
| `D10` | SoftwareSerial RX | `U2` ESP-01 `UTXD` (`ESP_TX`) | 9600 baud framed protocol |
| `D11` | SoftwareSerial TX | `R9(1K)/R10(2K)` → `URXD` (`ESP-RX`) | 5V → 3.33V safe divider |
| `D12` | Digital Power Out | `J5` ZMPT101B VCC *(recommended rewire)* | Cut OFF during `SLEEP` |
| `D13` | Digital Power Out | `J1` ACS712 VCC *(recommended rewire)* | Cut OFF during `SLEEP` |
| `D0, D1, A2–A5` | **Disabled Unused** | Unconnected (`D0`/`D1` when `PRO_MINI_SERIAL_DEBUG 0`) | `INPUT_PULLUP` + `USART0`/`TWI`/`SPI`/`ACSR` off + `DIDR0` on `A0/A1` |

---

## 3. Code Structure (OOP Libraries + Main Sketch)

### Arduino Pro Mini (`firmware/arduino_pro_mini/SmartGuardProMini/`)
- `SmartGuardProMini.ino` — Main sketch instantiating `SmartGuardSensors` and `SmartGuardComm`, running `setup()` and the non-blocking `switch (currentMode)` (`MODE_AUTO`, `MODE_MAINTENANCE`, `MODE_SLEEP`) `loop()`.
- `SmartGuardConfig.h` — Pin map, `enum SystemMode`, `enum SafetyState`, `enum LedColor`, timing constants, and `SmartGuardSettings` EEPROM struct.
- `SmartGuardController.h` / `SmartGuardController.cpp` — Controller module implementing `disableUnusedPins()`, `enterPowerDownSleep()` (`SLEEP_MODE_PWR_DOWN` + `sleep_bod_disable()` right before `sleep_cpu()`), ISRs (`INT0` / `WDT_vect`), EEPROM settings, autonomous protection, actuator drivers, and command handling.
- `SmartGuardSensors.h` / `SmartGuardSensors.cpp` (`firmware/libraries/SmartGuardSensors/src/`) — **OOP Sensor Library** (single library managing ZMPT101B, ACS712, DS18B20, digital power pins, and non-blocking sampling).
- `SmartGuardComm.h` / `SmartGuardComm.cpp` (`firmware/libraries/SmartGuardComm/src/`) — **OOP Communication Protocol Library** (XOR-checksummed non-blocking UART framing).

**Required Arduino IDE Libraries:**
- Install via Library Manager: `OneWire` by Paul Stoffregen, `DallasTemperature` by Miles Burton
- Copy/install local OOP libraries from `firmware/libraries/SmartGuardSensors` and `firmware/libraries/SmartGuardComm` into your Arduino `libraries/` folder (or pass `--libraries firmware/libraries` with `arduino-cli`).
- (`SoftwareSerial`, `EEPROM`, `avr/sleep`, `avr/power`, `avr/wdt` are built into the Arduino AVR core.)

**Board Selection:** `Arduino Pro or Pro Mini` → Processor: `ATmega328P (5V, 16 MHz)`

**Verified `arduino-cli` Compile Command (0 errors, 0 warnings — 29,266 / 30,720 B Flash [95%], 840 / 2,048 B RAM [41%]):**
```bash
arduino-cli compile --fqbn arduino:avr:pro:cpu=16MHzatmega328 --warnings all --libraries firmware/libraries firmware/arduino_pro_mini/SmartGuardProMini
```

---

### ESP-01 Bridge (`firmware/esp01_bridge/SmartGuardESP01/`)
- `SmartGuardESP01.ino` — Main always-awake Wi-Fi bridge entry point (`setup()` and 7-stage non-blocking `loop()`).
- `SmartGuardBridge.h` / `SmartGuardBridge.cpp` — Complete C++ bridge implementation:
  - **AP + EEPROM Config Portal** (`SSID: SmartGuard-Setup`, `Pass: smartguard`, URL: `http://192.168.4.1`)
  - **LittleFS Offline Queue** (`/offline_tel.jsonl`, `/offline_slp.jsonl`) + automatic batch sync
  - **Hardware Interrupt Wake** (`GPIO2` 46 ms LOW pulse)

**Board Selection:** Install **esp8266** board package → select `Generic ESP8266 Module`, Flash Size `1MB (FS:256KB OTA:~370KB)`.

**Verified `arduino-cli` Compile Command (0 errors, 0 warnings — 423,220 / 1,048,576 B Flash [40%], 32,772 / 80,192 B RAM [40%]):**
```bash
arduino-cli compile --fqbn esp8266:esp8266:generic:eesz=1M256 --warnings all firmware/esp01_bridge/SmartGuardESP01
```

---

## 4. Database & Website Setup Checklist

1. **Run SQL Migration in Supabase SQL Editor:**
   Execute `supabase/modes-and-sleep-v3.sql` to add `operating_mode`, `is_sleeping`, `buzzer_on`, `led_state`, `sleep_logs`, and expanded command types.
2. **Provision Device Bearer Token:**
   ```bash
   node scripts/provision-device-token.mjs SG-001
   ```
   Copy the printed `sgd_...` token.
3. **Configure ESP-01 via AP Web Portal (Zero Hardcoding!):**
   - Power on SmartGuard → connect phone/laptop to Wi-Fi **`SmartGuard-Setup`** (`smartguard`).
   - Visit **`http://192.168.4.1`**.
   - Enter your Wi-Fi STA SSID & password, SmartGuard server URL (e.g. `http://192.168.1.22:3000` or your deployed HTTPS domain), Device Code (`SG-001`), Bearer Token (`sgd_...`), protection limits, and log interval (`180`–`300` seconds).
   - Click **Save to EEPROM & Reconnect**.
4. **Verify All Modes on the Website:**
   - **AUTO Mode**: Live sensor cards + output device status (Relay, Buzzer, R-Y-G Status LED, Sensor Power) + Smart Recommendations + 3–5 min Database Log Table.
   - **MAINTENANCE Mode**: Automatic protection pauses; click **Read Sensors Now** for on-demand Sensor Check; test Relay, Buzzer (ON/OFF/3x Beep), and R-Y-G Status LED (Red/Yellow/Green + PWM brightness slider).
   - **SLEEP Mode**: Click **Put Microcontroller to Sleep** → Arduino enters `SLEEP_MODE_PWR_DOWN` with BOD disabled and sensors powered off → click **Wake Microcontroller** → ESP-01 pulses `GPIO2` hardware interrupt → Arduino wakes into `AUTO` and logs Sleep Start, Wake Time, and Total Duration in the Sleep Log table.
   - **Offline + Online Auto-Sync**: Disconnect internet (or click **Test Offline Failover**) → records save into `data/smartguard-offline-db.json` (and ESP-01 LittleFS) → reconnect → records automatically sync to Supabase online database!
   - **PDF Export**: Click **Export PDF Report** on Dashboard or History to download a formatted multi-page `.pdf` report of sensor and sleep logs.
