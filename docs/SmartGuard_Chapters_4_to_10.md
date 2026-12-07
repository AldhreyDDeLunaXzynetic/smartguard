# SMARTGUARD: Project Documentation (Chapters 4 – 10)

**Project:** SmartGuard — IoT-Based Smart Plug Monitoring and Protection System  
**Course:** CpE 414 – Embedded Systems (Pampanga State University, CEA – Department of Computer Engineering)  
**Hardware Platform:** Arduino Pro Mini (ATmega328P, 5 V / 16 MHz) + ESP-01 (ESP8266) on Modular Socketed PCB  
**Web & Cloud Platform:** Next.js 16.3.4 (App Router) + Supabase PostgreSQL + Dual-Tier Offline Failover  
**Repository:** https://github.com/AldhreyDDeLunaXzynetic/smartguard.git (`main`)

---

## Chapter 4 – Low-Power Implementation

### 4.1 Dual-Controller Low-Power Architecture

SmartGuard separates real-time electrical sensing and protection from continuous Wi-Fi networking across two specialized controllers powered from a single isolated AC-DC rail (`PS1: HLK-5M05` 5 V / 1 A with `C2 = 100 nF` decoupling, feeding `A1: AMS1117` 3.3 V for the radio):

1. **Arduino Pro Mini (`U1`, ATmega328P, 5 V / 16 MHz):** Selected over an Arduino Uno or Nano because it eliminates the onboard USB-to-serial bridge IC, allowing the microcontroller rail to drop into microamp-level sleep current during `SLEEP_MODE_PWR_DOWN`.
2. **ESP-01 (`U2`, ESP8266, 3.3 V):** Remains awake during `MODE_SLEEP` to maintain Wi-Fi connectivity, buffer offline records in its 256 KB LittleFS flash, poll `/api/device/<deviceCode>/pending-command`, and wake the sleeping Pro Mini remotely via hardware interrupt (`GPIO2` / UART `PCINT2`).

> **How to strengthen Chapter 4 in your final submission:** Include a side-by-side table or multimeter photo comparing the Pro Mini 5 V current draw (`J6` test header or series ammeter on `U1 VCC`) during **AUTO Active Mode** vs. **SLEEP Mode (`SLEEP_MODE_PWR_DOWN`, BOD off, ADC off, LEDs/sensors off)** to prove the power reduction empirically.

### 4.2 Disabling Unused Pins and On-Chip Peripherals

Immediately on boot inside `setup()`, `disableUnusedPins()` in `SmartGuardProMini.ino` eliminates floating CMOS input leakage current and powers down every unused ATmega328P peripheral:

- **Unused Digital/Analog Pins Pulled High (`INPUT_PULLUP`):**
  - `A2`, `A3`, `A4`, and `A5` are explicitly configured as `INPUT_PULLUP` so unconnected CMOS input buffers cannot float near mid-rail and draw shoot-through current.
  - When `PRO_MINI_SERIAL_DEBUG == 0` (production PCB default with the FTDI adapter removed), hardware UART pins `D0` (`RXI`) and `D1` (`TXO`) are also set to `INPUT_PULLUP`, bringing the count to **6 disabled unused pins**.
- **Analog Channel Digital Buffer Shutdown:**
  - `DIDR0 |= (1 << ADC0D) | (1 << ADC1D);` disconnects the digital input buffers on analog sensor channels `A0` (`ZMPT101B`) and `A1` (`ACS712`), eliminating digital switching leakage as the 60 Hz AC waveforms cross mid-rail.
- **Unused On-Chip Peripheral Clock Gating (`<avr/power.h>`):**
  - `ACSR |= (1 << ACD);` disables the internal Analog Comparator (~70 µA saved).
  - `power_usart0_disable();` shuts down `USART0` when FTDI debug is disabled.
  - `power_twi_disable();` shuts down unused I²C/TWI hardware.
  - `power_spi_disable();` shuts down unused SPI hardware.
- **Dynamic ADC Shutdown During Sleep:**
  - Inside `enterPowerDownSleep()`, `ADCSRA &= ~(1 << ADEN);` disables the 10-bit ADC (~230 µA saved) right before entering `SLEEP_MODE_PWR_DOWN`, and `ADCSRA |= (1 << ADEN);` re-enables it only when waking for scheduled readings or returning to `MODE_AUTO`.

```cpp
void disableUnusedPins() {
  const uint8_t unusedPins[] = { A2, A3, A4, A5 };
  for (uint8_t i = 0; i < sizeof(unusedPins); i++) {
    pinMode(unusedPins[i], INPUT_PULLUP);
  }
#if PRO_MINI_SERIAL_DEBUG == 0
  pinMode(0, INPUT_PULLUP);
  pinMode(1, INPUT_PULLUP);
  power_usart0_disable();
#endif
  DIDR0 |= (1 << ADC0D) | (1 << ADC1D); // Disable digital input buffers on A0 & A1
  ACSR  |= (1 << ACD);                  // Disable Analog Comparator
  power_twi_disable();                  // Disable unused I2C/TWI
  power_spi_disable();                  // Disable unused SPI
}
```

### 4.3 Controlled Sensor Power Switching

The standalone `SmartGuardSensors` OOP library exposes `powerOn()` and `powerOff()` to cut quiescent sensor current during sleep:

- **Individual Digital-Pin Power Control (`USE_SHARED_SENSOR_MOSFET == 0`):** Firmware drives `D9` (`PIN_PWR_DS18B20`), `D12` (`PIN_PWR_ZMPT`), and `D13` (`PIN_PWR_ACS`) HIGH during active/scheduled sampling windows and LOW during `MODE_SLEEP`.
- **Parasitic 1-Wire Backfeed Prevention:** Before pulling `D9` LOW, `SmartGuardSensors::powerOff()` first reconfigures `D8` (`PIN_DS18B20_DATA`) to `INPUT` / `LOW` so current cannot leak parasitically through the 4.7 kΩ pull-up (`R4`) into the DS18B20 data pin.
- **Modular PCB Compatibility:** Because the final PCB uses female pin headers for `J1` (ACS712), `J2` (DS18B20), `J5` (ZMPT101B), and `U1` (Pro Mini), sensor modules can either plug directly into the regulated `5 V` bus headers shown on `SmartGuard.kicad_sch` or have their VCC header pins jumpered to `D9`/`D12`/`D13` (or a shared high-side P-MOSFET when `USE_SHARED_SENSOR_MOSFET == 1`, freeing `D12`/`D13` as additional `INPUT_PULLUP` disabled pins).

### 4.4 Duty-Cycled `SLEEP_MODE_PWR_DOWN` with BOD Disabled & Interrupt Wake

When entering `MODE_SLEEP` (via physical pushbutton `SW1` or website `SLEEP_CMD`), `enterPowerDownSleep()` executes a strict low-power sequence:

1. Flushes the final `$EVT,SLEEP_START` or `$ACK` frame to the ESP-01 (25 ms guard, strictly `<= 50 ms`).
2. Cuts sensor power (`sensors.powerOff()`), disables the buzzer (`D4`), turns off all RGB indicator LEDs (`D5–D7`), disables the ADC (`ADCSRA &= ~(1 << ADEN)`), and clears pending interrupt flags (`EIFR = bit(INTF0) | bit(INTF1)`).
3. Enters AVR **`SLEEP_MODE_PWR_DOWN`** with **Brown-Out Detector (BOD) disabled** immediately prior to halting the CPU:

```cpp
noInterrupts();
if (!isrWdtTriggered) {
  set_sleep_mode(SLEEP_MODE_PWR_DOWN);
  sleep_enable();
  sleep_bod_disable(); // Timed AVR sequence: MUST run right before sleep_cpu()
  interrupts();
  sleep_cpu();         // ATmega328P halts completely until INT0, PCINT2, or 8s WDT
  sleep_disable();
} else {
  interrupts();
}
```

4. **Three Hardware Wake Sources:**
   - **Local Pushbutton (`SW1` → `D2` / `INT0` LOW-Level Interrupt):** Hardware RC debounce capacitor `C3` (`100 nF` across `SW1`) paired with firmware `confirmSw1Low24ms()` filters 60 Hz AC/EMI impulses while waking immediately on a genuine human press.
   - **Remote Web Wake (`WAKE_CMD`):** The awake ESP-01 pulses `GPIO2` LOW for 46 ms (wired-OR via a blocking diode to `D2`/`INT0` so 5 V never backfeeds 3.3 V `GPIO2`) and/or transmits `$CMD,<id>,WAKE_CMD` over UART to trigger `SoftwareSerial` `PCINT2` (`D10`) wake.
   - **Scheduled 3-Minute Watchdog Wake (`ISR(WDT_vect)`):** The Watchdog Timer runs in **Interrupt-Only mode** (`WDIE = 1, WDE = 0`, 8 s prescaler, ~9.1 s actual RC period). Every ~20 ticks (~182 s = 3 minutes), the Pro Mini wakes briefly, powers sensors on, captures one stabilized reading + DS18B20 conversion, transmits a scheduled log (`isScheduledLog = true`) to the ESP-01, and immediately returns to `SLEEP_MODE_PWR_DOWN`.

**Table 4.1. SmartGuard Operating Power States and Active Subsystems**

| Operating State | ATmega328P Core | ADC / Peripherals | RGB LED & Buzzer | ESP-01 Wi-Fi Bridge | Wake Mechanism |
|---|---|---|---|---|---|
| **AUTO Mode (Active)** | 16 MHz Active | ADC ON; TWI/SPI/AC/USART0 OFF | Green LED ON (Warning/Trip active) | Awake (`WIFI_AP_STA`, `WIFI_NONE_SLEEP`) | Running continuously |
| **MAINTENANCE Mode** | 16 MHz Active | ADC ON; auto-trip paused | Yellow LED (or manual PWM test) | Awake; handles on-demand `$CMD` | Running continuously |
| **SLEEP Mode (Deep)** | `SLEEP_MODE_PWR_DOWN` (BOD OFF) | ADC OFF (`ADEN=0`); sensors OFF | All OFF (`0%`) | Awake; polls `/pending-command` | `INT0` (`SW1`/`GPIO2`), `PCINT2` (UART), or 8 s WDT |
| **SLEEP Scheduled Tick** | Brief wake (~1.7 s every 3 min) | ADC + sensors ON briefly | All OFF | Receives `$TEL` & posts to server | Automatically re-enters `SLEEP_MODE_PWR_DOWN` |

---

## Chapter 5 – Hardware Setup Instructions

### 5.1 Final Schematic and Modular PCB Architecture

SmartGuard uses a **modular, service-friendly PCB architecture**: all passive components (`R1–R10`, `C2`, `C3`), top-side jumper links (`R`), tactile switch (`SW1`), indicator LED (`D1`), and high-voltage AC screw terminal blocks are **permanently soldered** onto the PCB, while every active module—**Arduino Pro Mini (`U1`)**, **ESP-01 (`U2`)**, **HLK-5M05 (`PS1`)**, **AMS1117 (`A1`)**, and all **sensor/actuator breakout boards (`J1–J5`)**—mounts into **female pin header sockets**.

![Figure 5.1. Final SmartGuard KiCad Schematic Diagram (SmartGuard.kicad_sch)](assets/smartguard-final-schematic.jpg)  
**Figure 5.1.** Final SmartGuard KiCad Schematic (`SmartGuard.kicad_sch`) illustrating the isolated AC mains path (`J7/J8 → PS1`, `J4_4`, `J5_5`, `J1_1 → J9/J10`), dual DC power rails (`HLK-5M05` 5 V + `AMS1117` 3.3 V), `R9/R10` UART level shifter, `SW1/C3` debounced interrupt switch, and modular headers for `U1`, `U2`, and `J1–J6`.

![Figure 5.2. Final SmartGuard PCB Layout Showing AC High-Voltage Region vs. DC Region (5V)](assets/smartguard-final-pcb.jpg)  
**Figure 5.2.** Final SmartGuard PCB Layout showing physical spatial isolation between the high-voltage wide-trace AC section (left: `J7`, `J8`, `J9`, `J10`, `J4_4`, `J5_5`, `J1_1`, `PS1` AC input) and the low-voltage **`DC REGION (5V)`** (right: `PS1` DC output, `C2`, `A1 ams1117`, `U2 ESP-01v090`, `U1 ARDUINO_PRO_MINI`, `SW1/C3`, `D1`, and `J1–J6` female headers).

#### Advantages of the Modular Female-Header PCB Design
1. **Zero Thermal Stress on ICs:** Active boards (`U1`, `U2`, `PS1`, `A1`, sensors) are never exposed to soldering iron heat.
2. **Off-Board Programming:** `U1` (Pro Mini) and `U2` (ESP-01) unplug cleanly from their female sockets for FTDI / 3.3 V USB-TTL flashing without UART contention or accidental mains exposure.
3. **Rapid Fault Isolation & Replacement:** Individual sensor breakouts (`ZMPT101B`, `ACS712`, `DS18B20`) or the relay module can be tested or swapped in seconds without desoldering.

### 5.2 Soldered Passives vs. Pluggable Modular Assemblies

**Table 5.1. PCB Assembly Classification (Soldered vs. Socketed Female Pin Headers)**

| Assembly Type | RefDes | Component & Value / Specification | Function on Final PCB |
|---|---|---|---|
| **Soldered Passive** | `R1, R2, R3` | `300 Ω` (¼ W resistors) | Current-limiting resistors for `D1` indicator LED (`D7`, `D6`, `D5`) |
| **Soldered Passive** | `R4` | `4.7 kΩ` (¼ W resistor) | 1-Wire bus pull-up resistor for `J2` DS18B20 data pin (`D8`) |
| **Soldered Passive** | `R5, R6, R7, R8` | `10 kΩ` (¼ W resistors) | ESP-01 boot/enable pull-ups (`CH_PD`, `GPIO0`, `GPIO2`, `RST` → `3.3 V`) |
| **Soldered Passive** | `R9, R10` | `1 kΩ` (series) & `2 kΩ` (to GND) | Resistive voltage divider shifting Pro Mini `D11` (5 V) → ESP-01 `URXD` (3.33 V) |
| **Soldered Passive** | `C2` | `100 nF` ceramic capacitor | High-frequency decoupling capacitor across `HLK-5M05` `+5 V` / `GND` rail |
| **Soldered Passive** | `C3` | `100 nF` ceramic capacitor | Hardware RC debounce & EMI filter capacitor across `SW1` (`D2` – `GND`) |
| **Soldered Hardware** | `SW1`, `D1`, `R` jumpers | Tactile push switch, common-cathode LED, top copper wire jumpers | Physical mode/wake button, status indicator, and single-sided bridge jumpers |
| **Soldered Terminals** | `J7, J8, J9, J10`, `J4_4, J5_5, J1_1` | 2-pin & 3-pin 250 VAC screw terminal blocks | High-voltage AC input (`J7/J8`), relay/sensor AC loops, and switched outlet (`J9/J10`) |
| **Modular Socket (Female Header)** | `U1` | Arduino Pro Mini (ATmega328P, 5 V / 16 MHz) | Main low-power MCU seated in dual 1×12 female pin headers |
| **Modular Socket (Female Header)** | `U2` | ESP-01v090 (ESP8266, 3.3 V, 1 MB Flash) | Wi-Fi bridge seated in a 2×4 female pin header socket |
| **Modular Socket (Female Header)** | `PS1` | HLK-5M05 (100–240 VAC → 5 VDC / 1 A) | Isolated AC-DC power supply seated in female receptacle pins |
| **Modular Socket (Female Header)** | `A1` | AMS1117-3.3 Regulator Module (`IN+/IN-`, `OUT+/OUT-`) | 5 V → 3.3 V regulator supplying `U2` ESP-01 via female headers |
| **Modular Sockets (Female Headers)** | `J1, J2, J3, J4, J5, J6` | ACS712-20A (`J1`), DS18B20 (`J2`), Buzzer (`J3`), Relay (`J4`), ZMPT101B (`J5`), 5 V Test (`J6`) | Grouped low-voltage sensor, actuator, and 5 V rail headers |

### 5.3 Step-by-Step Hardware Assembly and Bring-Up Procedure

> **High-Voltage AC Safety Rule:** Never connect 220–240 VAC mains while soldering, inserting/removing modular boards, or probing near the left AC region of the PCB. Perform all DC power-rail and firmware checks with mains unplugged first.

#### Step 1: Bare PCB Inspection & AC/DC Isolation Check
1. Inspect the etched/fabricated PCB under light for hair-line copper bridges—especially between the thick left-side AC traces and the right-side **`DC REGION (5V)`** across the vertical yellow isolation boundary.
2. Using a digital multimeter in continuity/resistance mode, verify **infinite resistance (OL)** between `J7`/`J8` (AC Neutral/Live) and the DC `5V`/`GND` bus (`J6`).

#### Step 2: Solder All Permanent Passives, Jumpers, Terminals, and Female Headers
1. **Lowest-profile parts first:** Solder the short red top-layer jumper wires (`R`), resistors `R1–R10`, and capacitors `C2` (`100 nF`) and `C3` (`100 nF`). Double-check `R9 = 1 kΩ` (series) and `R10 = 2 kΩ` (to GND) before proceeding—swapping them would expose ESP-01 `URXD` to excessive voltage.
2. **Switch & LED:** Solder `SW1` and `D1` (aligning Pin 1 common cathode to `GND`).
3. **Female Pin Headers & AC Screw Terminals:** Solder female header strips for `U1`, `U2` (2×4), `PS1`, `A1`, and `J1–J6`, followed by the high-voltage AC terminal blocks (`J7`, `J8`, `J9`, `J10`, `J4_4`, `J5_5`, `J1_1`). Use an inserted dummy male header strip while soldering female headers to keep pins perfectly vertical.

#### Step 3: DC Power Rail Verification (Before Inserting `U1` or `U2`)
1. Leave `U1` (Pro Mini) and `U2` (ESP-01) **unplugged** from their sockets.
2. Seat `A1` (`AMS1117` 3.3 V module) and supply regulated 5.0 V to `J6` (bench PSU) or carefully test `PS1` (`HLK-5M05`) inside an insulated enclosure.
3. Verify with a multimeter:
   - **`J6` (`5V` to `GND`):** `4.85 – 5.15 V DC`.
   - **`U2` Socket Pin 7 (`VCC` to Pin 2 `GND`):** `3.25 – 3.35 V DC`.
   - **`U2` Socket Pins 3 (`CH_PD`), 4 (`GPIO2`), 5 (`RST`), 6 (`GPIO0`):** All pulled up to `~3.3 V` via `R5–R8` (`10 kΩ`).
   - **UART Divider Check:** Applying `5.0 V` temporarily to `U1` Pin `D11` (`ESP-RX`) should measure **`~3.33 V`** at `U2` Pin 8 (`URXD`).

#### Step 4: Off-Board Firmware Programming (Pro Mini & ESP-01)
1. **Arduino Pro Mini (`U1`):**
   - Install `OneWire` and `DallasTemperature` via Arduino Library Manager, and copy `firmware/libraries/SmartGuardSensors` and `firmware/libraries/SmartGuardComm` into `Documents/Arduino/libraries/`.
   - Connect a **5 V FTDI USB-to-TTL adapter** to the Pro Mini programming header (`DTR`, `TXO`, `RXI`, `VCC`, `GND`).
   - Open `firmware/arduino_pro_mini/SmartGuardProMini/SmartGuardProMini.ino`, select **Board:** `Arduino Pro or Pro Mini`, **Processor:** `ATmega328P (5V, 16 MHz)`, and click **Upload**.
2. **ESP-01 (`U2`):**
   - Plug the ESP-01 into a **3.3 V ESP-01 USB programmer** (with `GPIO0` shorted to `GND` during reset to enter flash mode).
   - Open `firmware/esp01_bridge/SmartGuardESP01/SmartGuardESP01.ino`, select **Board:** `Generic ESP8266 Module`, **Flash Size:** `1MB (FS:256KB OTA:~370KB)`, and click **Upload**.
   - Disconnect `GPIO0` from `GND` so the ESP-01 boots normally from flash.

#### Step 5: Seat Modular Boards & Wire High-Voltage AC Terminals
1. Disconnect all power. Firmly seat `U1` (Pro Mini), `U2` (ESP-01), `PS1` (`HLK-5M05`), `A1` (`AMS1117`), and plug the modular sensor/actuator connectors into `J1` (ACS712), `J2` (DS18B20), `J3` (Buzzer), `J4` (Relay), and `J5` (ZMPT101B), checking `VCC`/`SIG`/`GND` pin alignment on every header.
2. Wire the **AC High-Voltage Region (left side)** using 16–18 AWG insulated wire (adding an inline fuse/MOV for extra surge protection):
   - **AC Mains Live → `J8` (`LIVE`):** Feeds `PS1` Pin 1 (`AC/L`) and `J4_4` (`TERMINALBLOCK RELAY` `COM`).
   - **Relay Output (`J4_4` `NO`) → Switched Live Bus:** Connects in parallel to `J5_5` (`ZMPT101B` Live input) and in series through `J1_1` (`ACS712` IP+ → IP−) → **`J10` (`Live Socket`)**.
   - **AC Mains Neutral → `J7` (`NEUTRAL`):** Feeds `PS1` Pin 2 (`AC/N`), `J5_5` (`ZMPT101B` Neutral), and **`J9` (`Neutral Socket`)**.

#### Step 6: Wi-Fi Provisioning & Sensor Verification
1. Power on SmartGuard inside its insulated enclosure. Three startup beeps and an R-Y-G LED flash confirm the Pro Mini booted.
2. Connect a phone or laptop to the ESP-01 SoftAP **`SmartGuard-Setup`** (password: `smartguard`) and open **`http://192.168.4.1`**.
3. Enter your 2.4 GHz Wi-Fi SSID/password, SmartGuard server URL (e.g., `http://smartguard.xzynetic.engineer` or local LAN IP), Device Code (`SG-458357`), provisioned Bearer token (`sgd_...`), protection thresholds (`OV: 250 V`, `UV: 210 V`, `OC: 10 A`, `OT: 60 °C`), and log interval (`180 s`), then click **Save to EEPROM & Reconnect**.
4. Verify the status LED turns solid **Green** (AUTO mode, online) and live Voltage, Current, Power, and Temperature appear on `/dashboard`.

### 5.4 Complete Microcontroller Pin Mapping Reference

**Table 5.2. Arduino Pro Mini (`U1`) Pin Assignment Aligned with `SmartGuard.kicad_sch`**

| Pro Mini Pin | Header Pin | Signal / Net | Connected Module / Circuit |
|---|---|---|---|
| `A0` | `JP6.8` | `A0` | `J5` ZMPT101B analog AC voltage output (`DIDR0` disabled) |
| `A1` | `JP6.7` | `A1` | `J1` ACS712-20A analog AC current output (`DIDR0` disabled) |
| `D2` (`INT0`) | `JP7.8` | `D2` | `SW1` tactile mode/wake button + `C3` (`100 nF`) debounce to `GND` |
| `D3` | `JP7.7` | `D3` | `J4` 5 V Relay signal (Active-LOW controls `J4_4` AC live line) |
| `D4` | `JP7.6` | `D4` | `J3` Active Buzzer signal (Active-LOW alarm & startup chirp) |
| `D5` (PWM) | `JP7.5` | `D5` | `R3` (`300 Ω`) → `D1` Red LED channel (PWM brightness supported) |
| `D6` (PWM) | `JP7.4` | `D6` | `R2` (`300 Ω`) → `D1` Yellow/Green LED channel (PWM brightness supported) |
| `D7` | `JP7.3` | `D7` | `R1` (`300 Ω`) → `D1` Green/Blue LED channel |
| `D8` | `JP7.2` | `D8` | `J2` DS18B20 1-Wire data + `R4` (`4.7 kΩ`) pull-up |
| `D10` | `JP6.12` | `ESP_TX` | `SoftwareSerial` RX (9600 baud) ← `U2` ESP-01 Pin 1 (`UTXD`) |
| `D11` | `JP6.11` | `ESP-RX` | `SoftwareSerial` TX (9600 baud) → `R9 (1 kΩ)` / `R10 (2 kΩ)` → `U2` Pin 8 (`URXD`) |
| `D9, D12, D13` | `JP7.1, JP6.10, JP6.9` | Optional Sensor PWR | Firmware digital-pin sensor VCC control (`PIN_PWR_DS18B20`, `PIN_PWR_ZMPT`, `PIN_PWR_ACS`) |
| `D0, D1, A2–A5` | `JP1.2–3, JP6.5–6, JP2.1–2` | Disabled Unused | Configured `INPUT_PULLUP` + `USART0/TWI/SPI` disabled in `disableUnusedPins()` |

---

## Chapter 6 – Web Interface Guide

### 6.1 Web Application Architecture

The SmartGuard web dashboard is built with **Next.js 16.3.4 (App Router)**, **React 19**, **Tailwind CSS v4**, and **Recharts**, connected to Supabase Authentication/Realtime plus a low-latency **Server-Sent Events (SSE)** stream (`/api/devices/[deviceId]/stream`). Incoming ESP-01 telemetry is published directly to live memory (`lib/live-telemetry-store.ts`) so the browser updates in `< 1 ms` while PostgreSQL writes execute asynchronously in the background.

### 6.2 Operating Mode Workflows

1. **AUTO Mode (Default):** Autonomous safety protection is active on the Pro Mini. Displays live telemetry cards, Smart Recommendations, power trend charts, output-state pills, and scheduled 3–5 minute database logs. If an electrical or thermal fault triggers `TRIPPED`, a red protection banner appears with the exact triggering cause and a one-click **Reset Trip** button (which re-closes the relay and waits 5 seconds for stabilized 220–240 V readings before re-arming protection).
2. **MAINTENANCE Mode (Diagnostics & Actuator Test):** Pauses automatic trips and scheduled 3-minute logging so technicians can test hardware safely. Includes **Read Sensors Now** (`READ_SENSORS`) for on-demand channel verification (`ZMPT101B`, `ACS712`, `DS18B20`, `Computed Active Power`) alongside direct controls for **Relay**, **Buzzer** (`3x Beep`, `ON`, `OFF`), and **RGB LED** (color presets + `0–100%` PWM brightness slider).
3. **SLEEP Mode (Low-Power Control & Logging):** Displays live **Awake / Asleep** state, last state-change timestamp, elapsed sleep timer, **Put Microcontroller to Sleep** (`SLEEP_CMD`), **Wake Microcontroller** (`WAKE_CMD`), and the persistent **Sleep Session Log Table** showing start time, wake time, duration, trigger source, and wake interrupt source.

### 6.3 Complete Page-by-Page Interface Reference

**Table 6.1. Complete SmartGuard Web Interface Pages, Displays, and Interactive Controls**

| Route / Page | Section / UI Element | Type | Behavior & Purpose |
|---|---|---|---|
| `/login`, `/signup`, `/forgot-password`, `/update-password` | Email/Password Form, Sign Up, Reset Flow | Auth Forms | Authenticates users via Supabase Auth; Next.js `proxy.ts` redirects unauthenticated visitors from protected routes. |
| **Sidebar Navigation** | Dashboard, Devices, Inbox, Live Monitoring, Alerts, History, Endurance & Runtime Logs, Commands, Profile, Settings, Logout | Navigation Links & Button | Navigates across authenticated views; shows live unread alert/inbox badge counts; Logout ends session cleanly. |
| `/dashboard` | Device Selector, `Refresh` Button, Realtime/SSE Status Pill | Header Controls | Switches active hardware unit (`SG-458357`), forces immediate refresh, and displays live streaming health. |
| `/dashboard` | Live Sensor Cards (`Voltage`, `Current`, `Power`, `Temperature`, `Energy`) | Metric Cards | Real-time calibrated readings with 30 s active / 4 min sleep sensor-health watchdog (`evaluateDeviceSensorHealth`). |
| `/dashboard` | Protection Trip Banner & `Reset Trip` Button | Alert & Action | Appears automatically only when `safety_state` is `TRIPPED`/`FAULT`, displaying exact triggering values; clears once reset. |
| `/dashboard` | Mode Control Hub (`AUTO`, `MAINTENANCE`, `SLEEP` Tabs) | Tabbed Control Panel | Switches mode views, highlights `Active on MCU`, manages `3m/4m/5m` log intervals, actuator tests, sleep/wake commands, and PDF export. |
| `/dashboard` | Dual-DB Sync Bar (`Online DB`, `Offline Queue`, `Test Offline Failover`, `Sync Now`) | Status & Controls | Shows cloud vs. local failover database status and triggers manual or simulated offline-to-online synchronization. |
| `/monitoring` | Multi-Device Selector, Live Metric Cards, Comparative Charts | Live Analytics | Side-by-side real-time telemetry comparison across multiple paired SmartGuard units. |
| `/history` | Device Filter, Range (`24h`/`7d`/`30d`/`All`), Trend Chart, Telemetry & Sleep Tables, `Export PDF`, `Export CSV` | Historical Analytics | Reviews stored database logs (including preserved trip-cause rows) and exports CSV or multi-page PDF reports. |
| `/testing` | 36-Hour Progress Bar, Target Device Dropdown (`Online`/`Offline`), `Start`/`Stop Live Session`, Manual Session Form, Sessions Table, `Export PDF Report` | Endurance Tracker | Tracks multi-session 36-hour runs, defaults to active online hardware, and exports session-scoped 3-min PDF reports. |
| `/alerts` | Severity Filters (`INFO`/`WARNING`/`CRITICAL`), Alert Feed, `Acknowledge` Button | Incident Log | Lists threshold warnings and protection trips (with triggering readings) and tracks operator acknowledgement. |
| `/commands` | Quick Relay/Mode/Actuator Controls & Command Audit Table | Control & Audit | Queues commands to hardware and logs full lifecycle (`PENDING` → `ACKNOWLEDGED` / `REJECTED`) with timestamps and ACK payloads. |
| `/devices` & `/inbox` | `Pair Device` (6-Digit ID), Appliance Image Picker, `Share / Invite Member`, Accept/Reject Invitations | Fleet & RBAC | Pairs hardware units, customizes appliance icons/photos, manages Primary Owner / Owner / Viewer roles, and delivers notifications. |
| `/profile` & `/settings` | Profile Name & Avatar Upload, Theme Toggle (`Light`/`Dark`) | User Preferences | Updates user account profile metadata and UI glass theme preferences. |

---

## Chapter 7 – Database

### 7.1 Three-Tier Resilient Database Architecture

SmartGuard implements a **three-tier Offline + Online Database Pipeline** so electrical logs and sleep records are never lost during Wi-Fi dropouts, router restarts, or cloud outages:

```mermaid
flowchart LR
    MCU["Arduino Pro Mini (U1) - 16-Cycle RMS and Real Power"] -->|"9600 baud Framed UART"| ESP["ESP-01 Bridge (U2)"]
    ESP -->|"Wi-Fi Down"| LFS["Tier 1: ESP-01 256 KB LittleFS (750 rows / 37.5h)"]
    LFS -->|"Auto-Flush + ageSeconds"| API["Next.js Device API (/api/device/code/telemetry)"]
    ESP -->|"Wi-Fi Online (HTTP POST)"| API
    API -->|"Sub-1ms Push"| SSE["Live Memory Store + SSE"]
    SSE --> UI["Browser Dashboard"]
    API -->|"Supabase Offline (HTTP 202)"| LOCAL["Tier 2: Server Offline DB (smartguard-offline-db.json)"]
    LOCAL -->|"Auto Sync /api/sync"| SUPA["Tier 3: Supabase PostgreSQL + Realtime + RLS"]
    API -->|"Async Write-Behind"| SUPA
```

1. **Tier 1 — Hardware Flash Buffer (`ESP-01` 256 KB LittleFS, Zero SD Card Needed):** When Wi-Fi or the server is unreachable, the ESP-01 appends scheduled 3–5 minute readings to `/offline_tel.jsonl` (up to 750 rows = **37.5 hours** at 3-minute intervals) and sleep transitions to `/offline_slp.jsonl` (up to 100 events), recording local queue uptime so exact `ageSeconds` reconstructs true historical timestamps on reconnect.
2. **Tier 2 — Server Local Failover Database (`data/smartguard-offline-db.json` via `lib/offline-db.ts`):** Atomic write-ahead file store holding up to **50,000 telemetry rows**, 5,000 sleep logs, 5,000 alerts, testing sessions, and cached SHA-256 device token hashes. If Supabase is offline, device endpoints store locally (`synced: false`, HTTP `202`) and merge online + offline records transparently for the UI.
3. **Tier 3 — Online Cloud Database (Supabase PostgreSQL):** Primary multi-user relational store secured with Row-Level Security (RLS), Realtime subscriptions, and unique non-partial `client_record_id` indexes so retried offline sync batches never create duplicate rows.

### 7.2 Entity-Relationship Schema Overview

**Table 7.1. SmartGuard PostgreSQL Tables (`schema.sql`, `device-access-v2.sql`, `modes-and-sleep-v3.sql`)**

| Table Name | Primary Key | Key Columns | Purpose |
|---|---|---|---|
| `public.profiles` | `id (uuid)` | `full_name`, `avatar_path`, `role` (`admin`/`user`) | User profiles linked 1:1 to `auth.users` |
| `public.devices` | `id (uuid)` | `device_code`, `pairing_id`, `operating_mode`, `is_sleeping`, `relay_on`, `buzzer_on`, `led_state`, `led_brightness`, `sensors_powered`, `log_interval_s`, `safety_state`, `trip_reason`, `last_seen` | Authoritative hardware unit state, pairing config, and actuator telemetry |
| `public.user_devices` | `(user_id, device_id)` | `access_role` (`owner`/`viewer`), `is_primary_owner` | Multi-user RBAC ownership & sharing junction table |
| `public.device_api_credentials` | `device_id (uuid)` | `token_hash` (SHA-256), `is_active`, `last_used_at` | Hardware Bearer token authentication (service-role only, revoked from `anon`/`authenticated`) |
| `public.telemetry` | `id (bigint)` | `device_id`, `ts`, `voltage_v`, `current_a`, `power_w`, `temp_c`, `energy_wh`, `relay_on`, `buzzer_on`, `led_state`, `operating_mode`, `safety_state`, `is_scheduled_log`, `sync_source`, `client_record_id` | Time-series live & 3-minute scheduled sensor readings with idempotent sync key |
| `public.sleep_logs` | `id (uuid)` | `device_id`, `started_at`, `woke_at`, `duration_s`, `trigger_source`, `wake_source`, `status`, `sync_source`, `client_record_id` | Complete audit trail of every microcontroller `SLEEP_MODE_PWR_DOWN` session |
| `public.commands` | `id (uuid)` | `device_id`, `user_id`, `command` (18 allowed types), `value`, `status`, `delivered_at`, `delivery_count`, `executed_at`, `hardware_message`, `ack_payload` | Bidirectional command queue & hardware acknowledgement log |
| `public.alerts` | `id (bigint)` | `device_id`, `ts`, `severity` (`INFO`/`WARNING`/`CRITICAL`), `alert_type`, `message`, `acknowledged_by`, `acknowledged_at`, `client_record_id` | Electrical/thermal warning and protection trip alert records |
| `public.testing_sessions` | `id (uuid)` | `device_id`, `user_id`, `started_at`, `ended_at`, `duration_minutes`, `log_interval_min` (`3–5`), `notes`, `status`, `client_record_id` | Multi-session 36-hour endurance testing log tracker |
| `public.device_invitations` & `inbox_messages` | `id (uuid)` | Inviter/invitee IDs, status, read flags, message payloads | Device sharing invitation workflow and user notification center |

### 7.3 Indexing, Security, and Automatic Synchronization

- **Composite Indexes for Fast Queries:** `idx_telemetry_device_ts (device_id, ts desc)`, `idx_telemetry_device_scheduled_ts (device_id, is_scheduled_log, ts desc)`, `idx_sleep_logs_device_started (device_id, started_at desc)`, and unique `client_record_id` indexes on `telemetry`, `sleep_logs`, `alerts`, and `testing_sessions`.
- **Row-Level Security (RLS):** Every table enables PostgreSQL RLS so authenticated browser clients can only read rows for devices present in `public.user_devices` for `auth.uid()`. Device ingestion endpoints authenticate hardware via SHA-256 hashed Bearer tokens (`lib/device-auth.ts`) and write via server-side Supabase service-role clients.
- **Automatic Cloud Sync (`/api/sync`):** Triggered automatically on browser `online` events, dashboard polling, ESP-01 15-second LittleFS flushes, or clicking **Sync Now**.

---

## Chapter 8 – Additional Features

**Table 8.1. Value-Added and Extra-Credit Features Implemented in SmartGuard**

| # | Feature | Rubric Alignment | Technical Implementation & User Benefit |
|---|---|---|---|
| 1 | **Authentication & Route Protection** | Login Page (+2) | Full Supabase email/password auth (`/login`, `/signup`, `/forgot-password`, `/update-password`) guarded by Next.js `proxy.ts` middleware. |
| 2 | **ESP-01 SoftAP Web Portal + Dual EEPROM Sync** | EEPROM + AP Web (+5) | ESP-01 runs concurrent `WIFI_AP_STA` hosting **`SmartGuard-Setup`** (`http://192.168.4.1`). Users update Wi-Fi credentials, Server URL, Device Code, Bearer Token, trip thresholds (`OV/UV/OC/OT`), and log interval (`180–300 s`) without recompiling; values save to ESP8266 EEPROM and push `$CFG` frames to Arduino Pro Mini EEPROM (`EEPROM_MAGIC_SIGNATURE = 0x53473336UL`). |
| 3 | **Zero-Dependency Multi-Page PDF 1.4 Export** | PDF Log Generation (+3) | Pure-TypeScript PDF 1.4 generator (`lib/pdf-report.ts`) embedded on `/dashboard`, `/history`, and `/testing` (strictly scoped to recorded testing sessions on `/testing`), exporting KPI strips, paginated sensor tables, sleep logs, and session summaries. |
| 4 | **16-Cycle Phase-Locked Coherent RMS & True Real Power DSP** | Advanced Signal Processing | `SmartGuardSensors` locks 2 voltage cycles + 16 current cycles (48 ADC reads per phase bin) to the `A0` rising zero-crossing, cutting wideband ADC/ACS712 noise ~4× (`7.2 mV → ~2.2 mV`) so `67 mA / 7.6 W` phone chargers register reliably and computing true real power `P = |(1/32) * sum(v_ac[k] * i_ac[k])|` instead of apparent VA. |
| 5 | **Pre-Cutoff Trip-Cause Snapshot Latching** | Protection Diagnostics | On transition to `SAFETY_TRIPPED`, the Pro Mini latches `tripCauseReadings` before opening the relay and dispatches it immediately so `/history`, `/alerts`, and the Dashboard banner record the exact triggering reading rather than `0 V / 0 A / 0 W`. |
| 6 | **Display-First SSE Streaming & Command Piggybacking** | Low-Latency IoT | Incoming telemetry pushes to connected browsers in `< 1 ms` via SSE (`/api/devices/[deviceId]/stream`) while pending commands piggyback inside the `POST /telemetry` HTTP `200` response—cutting ESP-01 HTTP traffic in half. |
| 7 | **36-Hour Endurance Tracker & Multi-User Fleet Sharing** | Proposed Features | Dedicated `/testing` tracker with online-first device selection, 6-digit pairing (`/devices`), Primary Owner / Viewer invitations (`/inbox`), multi-device comparison (`/monitoring`), and installable PWA + Light/Dark theme (`public/sw.js`, `/settings`). |

---

## Chapter 9 – Testing Documentation

### 9.1 Sensor Calibration and Reference Meter Verification

Hardware readings from production unit **`SG-458357`** ("SmartGuard Plug") were benchmarked against a calibrated reference power meter across no-load, low-power non-PFC SMPS (phone charger), and active-PFC medium load (laptop charger) conditions.

**Table 9.1. Sensor Calibration Benchmark vs. Calibrated Reference Meter (`SG-458357`)**

| Test Load | Calibrated Reference Meter | SmartGuard Before Calibration (`SG35`) | SmartGuard After Coherent DSP & Calibration (`SG36`: `zmpt=496.0`, `acs=63.5 mV/A`) | Verification Result |
|---|---|---|---|---|
| **No Load (Relay ON)** | `235.0 V`, `0.000 A`, `0.0 W` | `238.6 V`, `0.000 A` (triggered false `"No response"` after 30 s) | `232–235 V`, `0.000 A`, `0.0 W` (clean `0.000 A` display, zero flicker) | **PASS** |
| **Phone Charger (Non-PFC SMPS)** | `235.0 V`, `67 mA` (`0.067 A`), `7.6 W` (`PF ≈ 0.48`) | `238.1 V`, `0.000 A`, `0.0 W` (buried under `7.2 mV` single-cycle noise) | `232.2–233.0 V`, `0.043–0.063 A`, `4.6–11.5 W` (tracks real watts across active charging & battery taper) | **PASS** |
| **Laptop Charger (Active PFC)** | `235.0 V`, `457 mA` (`0.457 A`), `100.0 W` (`PF ≈ 0.93`) | `237.40 V`, `0.4266 A`, `101.27 VA` (84-sample avg; apparent power) | Calibrated to `235.0 V` (`-1.0%` scale), `457 mA` (`63.5 mV/A`), and true real power `~100 W` | **PASS** |

### 9.2 Functional, Protection, Maintenance, and Failover Test Matrix

**Table 9.2. System Functional Verification Matrix**

| Test Case | Procedure | Expected Behavior | Observed Result | Status |
|---|---|---|---|---|
| **Overvoltage / Undervoltage Auto-Trip** | Trigger `V >= 250 V` or `V <= 210 V` in `AUTO` mode (`3` consecutive sample confirms) | Relay opens (`J4`), flashing Red LED, alarm buzzer, trip-cause reading preserved in `telemetry` & `alerts` | Confirmed (`V = 255.2 V`, `192.9 V`, `204.3 V` trips logged with `relay = false`, `TRIPPED`, and `CRITICAL` alert) | **PASS** |
| **Remote Reset Trip & 5 s Stabilization** | Click **Reset Trip** on Dashboard after fault clears | Relay re-closes, waits 5 s for AC stabilization before re-arming protection, trip banner disappears | Confirmed (`RESET_TRIP` `ACKNOWLEDGED`, `relayOn: true`, `safetyState: NORMAL`) | **PASS** |
| **MAINTENANCE Diagnostics** | Switch to `MAINTENANCE`, run `READ_SENSORS`, toggle Relay/Buzzer/LED PWM | Auto-trip pauses; hardware ACKs sensor check and actuator commands | Confirmed (`SET_MODE_MAINTENANCE`, `READ_SENSORS`, `SET_MODE_AUTO` `ACKNOWLEDGED`) | **PASS** |
| **Low-Power Sleep & Interrupt Wake** | Trigger `MODE_SLEEP` via `SW1` or web `SLEEP_CMD`; wake via `SW1` / `WAKE_CMD` | MCU halts in `SLEEP_MODE_PWR_DOWN` (BOD off), logs `sleep_logs` with duration and wake source | Confirmed across `428` recorded sleep sessions (including 13 h 21 m uninterrupted sleep) | **PASS** |
| **3-Minute Scheduled DB Logging** | Operate continuously with `logIntervalSec = 180` | `is_scheduled_log = true` row stored every 3 minutes | Confirmed (`728` scheduled logs at exact 3-minute intervals in Supabase) | **PASS** |
| **Offline Failover & Cloud Auto-Sync** | Disconnect internet/Supabase, continue logging, restore link | ESP-01 LittleFS / local server DB buffers data; auto-syncs with zero duplicates via `client_record_id` | Confirmed via `/api/sync` and `ESP_LITTLEFS_SYNC` pipeline | **PASS** |

### 9.3 Multi-Session 36-Hour Endurance Run Summary (Live Database Records)

As of **December 6, 2026 (11:23 PM PHT)**, production device **`SG-458357`** has logged **`22,164` total telemetry rows**, **`728` scheduled 3-minute interval logs (~36.4 cumulative hours)**, **`428` sleep session logs**, and **`241` alerts** in Supabase PostgreSQL.

**Table 9.3. Multi-Day 3-Minute Scheduled Logging Summary (Observed from Supabase `telemetry` where `is_scheduled_log = true`)**

| Session Window (Asia/Manila Date) | First Scheduled Log (PHT) | Last Scheduled Log (PHT) | 3-Min Scheduled Logs | Approx. Logged Hours | Appliance / Load Notes |
|---|---|---|---|---|---|
| **2026-11-29** | 02:41:10 AM | 08:28:49 AM | 34 | ~1.70 h | Initial hardware bring-up & endurance check |
| **2026-11-30 – 12-03** | Multi-session bench runs | Multi-session bench runs | 22 | ~1.10 h | Calibration, sleep/wake, & trip tests |
| **2026-12-04** | 06:49:26 AM | 01:28:08 PM | 21 | ~1.05 h | Laptop charger (100 W) & phone charger (8 W) calibration |
| **2026-12-05** | 12:23:20 PM | 11:57:44 PM | 182 | ~9.10 h | Continuous mixed appliance + overnight sleep start |
| **2026-12-06** | 12:00:42 AM | 11:23:26 PM | 469 | ~23.45 h | Continuous 24-hour endurance + low-power sleep & active load |
| **CUMULATIVE TOTAL** | **Nov 29, 2026** | **Dec 6, 2026** | **728 logs** | **~36.40 h** | **3-minute interval target achieved (>= 36 h)** |

### 9.4 Sample 3-Minute Interval Sensor Data Log Excerpt (Live Dec 6, 2026 Run)

**Table 9.4. Excerpt of Consecutive 3-Minute Scheduled Telemetry Logs (`SG-458357`, Dec 6, 2026, PHT)**

| Timestamp (PHT) | Voltage (V) | Current (A) | Real Power (W) | Temp (°C) | Relay | Mode | Safety State |
|---|---|---|---|---|---|---|---|
| 2026-12-06 22:56:26 | 232.86 V | 0.046 A | 5.27 W | 30.88 °C | ON | AUTO | NORMAL |
| 2026-12-06 22:59:26 | 232.54 V | 0.046 A | 4.60 W | 30.88 °C | ON | AUTO | NORMAL |
| 2026-12-06 23:02:26 | 233.00 V | 0.045 A | 5.59 W | 30.81 °C | ON | AUTO | NORMAL |
| 2026-12-06 23:05:26 | 232.94 V | 0.043 A | 4.96 W | 30.81 °C | ON | AUTO | NORMAL |
| 2026-12-06 23:08:26 | 232.20 V | 0.043 A | 4.91 W | 30.88 °C | ON | AUTO | NORMAL |
| 2026-12-06 23:11:26 | 232.24 V | 0.045 A | 5.35 W | 30.63 °C | ON | AUTO | NORMAL |
| 2026-12-06 23:14:38 | 232.74 V | 0.045 A | 5.33 W | 30.44 °C | ON | AUTO | NORMAL |
| 2026-12-06 23:17:26 | 232.48 V | 0.046 A | 5.05 W | 30.44 °C | ON | AUTO | NORMAL |
| 2026-12-06 23:20:26 | 232.65 V | 0.047 A | 5.24 W | 30.44 °C | ON | AUTO | NORMAL |
| 2026-12-06 23:23:26 | 232.58 V | 0.046 A | 5.51 W | 30.44 °C | ON | AUTO | NORMAL |

### 9.5 Sample Microcontroller Sleep Duration Log Excerpt (`public.sleep_logs`)

**Table 9.5. Excerpt of Verified Sleep Sessions Logged by `SG-458357` (Converted to PHT)**

| Sleep Start (PHT) | Wake Time (PHT) | Duration | Trigger Source | Wake Source | Status |
|---|---|---|---|---|---|
| 2026-12-05 23:25:07 | 2026-12-05 23:25:19 | 12 s | `BUTTON` | `BUTTON_INTERRUPT` | `COMPLETED` |
| 2026-12-05 23:26:45 | 2026-12-05 23:27:34 | 50 s | `BUTTON` | `BUTTON_INTERRUPT` | `COMPLETED` |
| 2026-12-05 23:27:44 | 2026-12-05 23:27:53 | 9 s | `BUTTON` | `BUTTON_INTERRUPT` | `COMPLETED` |
| **2026-12-05 23:27:57** | **2026-12-06 12:49:07** | **13 h 21 m 09 s (`48,069 s`)** | `BUTTON` | `HARDWARE` | `COMPLETED` |

---

## Chapter 10 – Code and Repository

### 10.1 GitHub Repository Reference

- **GitHub URL:** https://github.com/AldhreyDDeLunaXzynetic/smartguard.git
- **Default Branch:** `main`
- **Firmware Toolchain:** Arduino IDE / `arduino-cli` (`arduino:avr` + `esp8266:esp8266`)
- **Web Stack:** Next.js `16.3.4`, React `19.2.8`, TypeScript `5`, Tailwind CSS `v4`, Supabase JS `2.112.4`, Recharts `3.10.1`, Zod `4.5.4`

### 10.2 Modular Firmware OOP Architecture

All embedded C++ logic is decomposed into **two standalone Arduino OOP libraries** imported into the main non-blocking `.ino` sketch (`enum SystemMode`, `switch-case` state machine, hardware interrupts, and `millis()` scheduling):

1. **`SmartGuardSensors` (`firmware/libraries/SmartGuardSensors/src/`):**
   - Encapsulates `ZMPT101B` (`A0`), `ACS712-20A` (`A1`), and `DS18B20` (`D8`) behind one clean class interface (`begin()`, `powerOn()`, `powerOff()`, `setCalibration()`, `update()`, `triggerImmediateRead()`, `getReadings()`).
   - Implements non-blocking 16-cycle zero-cross coherent RMS, true real power calculation, open-circuit floating pin detection (`_isPinFloating`), and asynchronous 12-bit DS18B20 temperature polling.
2. **`SmartGuardComm` (`firmware/libraries/SmartGuardComm/src/`):**
   - Encapsulates framed, XOR-checksummed 9600-baud UART messaging (`$TEL`, `$ACK`, `$CHK`, `$EVT`, `$CMD`, `$CFG`, `$NET`) over `SoftwareSerial` (`D10`/`D11`) so the main sketch never parses raw serial strings manually.
3. **`SmartGuardProMini` (`firmware/arduino_pro_mini/SmartGuardProMini/`):**
   - `SmartGuardConfig.h`: Pin assignments, protection timing constants, `SystemMode`/`SafetyState` enums, and `EEPROM_MAGIC_SIGNATURE` (`0x53473336UL`).
   - `SmartGuardProMini.ino`: `disableUnusedPins()`, EEPROM persistence, autonomous protection + `tripCauseReadings` snapshot latching, `enterPowerDownSleep()`, non-blocking startup/alarm buzzer patterns, and `switch-case` mode execution.
4. **`SmartGuardESP01` (`firmware/esp01_bridge/SmartGuardESP01/SmartGuardESP01.ino`):**
   - Concurrent `WIFI_AP_STA` (`WIFI_NONE_SLEEP`, 18.5 dBm RF), HTTP/HTTPS client with command piggybacking, `GPIO2` non-blocking wake interrupt pulse, LittleFS offline queues (`/offline_tel.jsonl`, `/offline_slp.jsonl`), and EEPROM Web Configuration Portal (`http://192.168.4.1`).

### 10.3 Verified Build and Compilation Summary

**Table 10.1. Verified Firmware & Web Application Build Metrics**

| Build Target | Compiler / Tool | Storage / Flash Usage | Dynamic Memory (RAM) | Status |
|---|---|---|---|---|
| **Arduino Pro Mini (Production)** | `arduino-cli` (`arduino:avr:pro:cpu=16MHzatmega328`) | 29,228 / 30,720 B (**95%**) | 840 / 2,048 B (**41%**, 1,208 B free) | **PASS (0 errors, 0 warnings)** |
| **ESP-01 Wi-Fi Bridge** | `arduino-cli` (`esp8266:esp8266:generic`, 1M FS:256KB) | 423,076 B (**40%**) | 32,772 B (**40%**) | **PASS (0 errors)** |
| **SmartGuard Web App** | `npx tsc --noEmit`, `npm run lint`, `npm run build` (`next build --webpack`) | 44 routes compiled | Node.js / Next.js 16.3.4 | **PASS (0 errors)** |

### 10.4 Repository Directory Structure

```text
smartguard/
├── app/
│   ├── api/
│   │   ├── device/[deviceCode]/    # Hardware endpoints: telemetry, pending-command, command-ack, sleep-event
│   │   ├── devices/[deviceId]/     # Web endpoints: operations, stream (SSE), members, invitations, image
│   │   ├── commands/               # Command queueing & validation
│   │   ├── sync/                   # Offline-to-online database reconciliation
│   │   └── testing-sessions/       # 36-hour endurance testing session CRUD
│   ├── dashboard/                  # Main live monitoring & 3-mode control hub
│   ├── monitoring/                 # Multi-device live comparison
│   ├── history/                    # Historical telemetry, sleep logs, CSV/PDF export
│   ├── testing/                    # Endurance & Runtime Logs (36-hour tracker)
│   ├── alerts/, commands/, devices/, inbox/, profile/, settings/
│   └── login/, signup/, forgot-password/, update-password/
├── components/                     # Modular React client UI components per page
├── lib/
│   ├── live-telemetry-store.ts     # In-memory display-first cache & SSE pub/sub
│   ├── offline-db.ts               # Server-side JSON write-ahead failover store & Supabase sync
│   ├── sensor-health.ts            # Sensor timeout & disconnect health evaluator
│   ├── recommendations.ts          # Automated electrical/thermal advisory engine
│   ├── pdf-report.ts               # Zero-dependency multi-page PDF 1.4 generator
│   ├── command-bus.ts              # Low-latency RAM command delivery bus
│   └── device-auth.ts              # SHA-256 Bearer token verification
├── firmware/
│   ├── libraries/SmartGuardSensors/ # Standalone OOP sensor & 16-cycle coherent DSP library
│   ├── libraries/SmartGuardComm/    # Standalone OOP framed UART protocol library
│   ├── arduino_pro_mini/SmartGuardProMini/ # Production ATmega328P low-power firmware
│   └── esp01_bridge/SmartGuardESP01/       # ESP8266 Wi-Fi bridge, LittleFS queue & AP portal
├── supabase/
│   ├── schema.sql                  # Core tables, triggers, and RLS policies
│   ├── device-access-v2.sql        # 6-digit pairing, sharing, RBAC, and inbox
│   └── modes-and-sleep-v3.sql      # Operating modes, sleep_logs, testing_sessions, Realtime
├── scripts/
│   ├── provision-device-token.mjs  # Generates & hashes sgd_... Bearer tokens
│   ├── generate-docx-manual.mjs    # Automated CpE 414 .docx builder
│   └── verify-all-functions.mjs    # End-to-end verification script
└── docs/                           # Project documentation & KiCad schematic/PCB assets
```

### 10.5 Local Setup & Deployment Quick Commands

```bash
# 1. Clone repository and install dependencies
git clone https://github.com/AldhreyDDeLunaXzynetic/smartguard.git
cd smartguard
npm install

# 2. Configure .env.local with NEXT_PUBLIC_SUPABASE_URL, NEXT_PUBLIC_SUPABASE_ANON_KEY,
#    and SUPABASE_SERVICE_ROLE_KEY, then run supabase/schema.sql, device-access-v2.sql,
#    and modes-and-sleep-v3.sql in Supabase SQL Editor.

# 3. Provision a hardware Bearer API token for a device
node scripts/provision-device-token.mjs SG-458357

# 4. Run development or production server
npm run dev
# or:
npm run build && npm run start
```
