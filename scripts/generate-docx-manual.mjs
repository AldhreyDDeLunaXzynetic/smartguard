/**
 * ============================================================
 * SMARTGUARD CpE 414 FORMAL .DOCX GENERATOR
 *
 * Generates docs/SmartGuard_CpE414_Documentation.docx matching
 * Pampanga State University CpE 414 Page 6 formatting rules:
 *   - Paper: Long Bond (8.5" x 13" = 12240 x 18720 twips)
 *   - Margins: 1 inch (1440 twips) all sides
 *   - Font: Calisto MT (11 pt body, 13 pt bold chapter titles)
 *   - Spacing: 1.0 single line spacing
 *   - Numbered Figures & Tables with captions (embeds real Schematic & PCB)
 *   - Page Numbers: Bottom left
 *   - Exact Title Page, TOC, and Chapters 1 through 11
 *
 * Zero external npm dependencies (uses Node.js + PowerShell ZipFile).
 * ============================================================
 */

import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";

const ROOT = process.cwd();
const DOCS_DIR = path.join(ROOT, "docs");
const ASSETS_DIR = path.join(DOCS_DIR, "assets");
const BUILD_DIR = path.join(DOCS_DIR, "_docx_tmp");
const OUTPUT_DOCX = path.join(DOCS_DIR, "SmartGuard_CpE414_Documentation.docx");

const SCHEMATIC_IMG = path.join(ASSETS_DIR, "smartguard-schematic.jpg");
const PCB_IMG = path.join(ASSETS_DIR, "smartguard-pcb.jpg");

function esc(text) {
    return String(text)
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;")
        .replace(/'/g, "&apos;");
}

function rPr({ size = 22, bold = false, italic = false, color = "000000", font = "Calisto MT" } = {}) {
    return `<w:rPr><w:rFonts w:ascii="${font}" w:hAnsi="${font}" w:cs="${font}"/>${bold ? "<w:b/>" : ""}${italic ? "<w:i/>" : ""}<w:color w:val="${color}"/><w:sz w:val="${size}"/><w:szCs w:val="${size}"/></w:rPr>`;
}

function para(text, opts = {}) {
    const {
        size = 22, // 11 pt
        bold = false,
        italic = false,
        align = "left",
        spaceBefore = 0,
        spaceAfter = 100,
        color = "000000",
        pageBreakBefore = false,
        font = "Calisto MT",
    } = opts;
    return `<w:p><w:pPr>${pageBreakBefore ? "<w:pageBreakBefore/>" : ""}<w:spacing w:before="${spaceBefore}" w:after="${spaceAfter}" w:line="240" w:lineRule="auto"/><w:jc w:val="${align}"/></w:pPr><w:r>${rPr({ size, bold, italic, color, font })}<w:t xml:space="preserve">${esc(text)}</w:t></w:r></w:p>`;
}

function chapterTitle(text, pageBreak = true) {
    // Exact rubric: Calisto MT, 13 pt bold (26 half-points), 1 line spacing
    return para(text, {
        size: 26,
        bold: true,
        spaceBefore: 120,
        spaceAfter: 160,
        pageBreakBefore: pageBreak,
    });
}

function sectionHeading(text) {
    return para(text, {
        size: 22,
        bold: true,
        spaceBefore: 140,
        spaceAfter: 80,
    });
}

function bullet(leadBold, rest) {
    return `<w:p><w:pPr><w:ind w:left="480" w:hanging="240"/><w:spacing w:before="0" w:after="60" w:line="240" w:lineRule="auto"/></w:pPr><w:r>${rPr({ size: 22 })}<w:t xml:space="preserve">•  </w:t></w:r>${leadBold ? `<w:r>${rPr({ size: 22, bold: true })}<w:t xml:space="preserve">${esc(leadBold)}</w:t></w:r>` : ""}<w:r>${rPr({ size: 22 })}<w:t xml:space="preserve">${esc(rest)}</w:t></w:r></w:p>`;
}

function codeBlock(lines) {
    return lines
        .map((line) =>
            `<w:p><w:pPr><w:shd w:val="clear" w:color="auto" w:fill="F4F7F6"/><w:ind w:left="360" w:right="360"/><w:spacing w:before="0" w:after="0" w:line="240" w:lineRule="auto"/></w:pPr><w:r>${rPr({ size: 19, font: "Consolas" })}<w:t xml:space="preserve">${esc(line)}</w:t></w:r></w:p>`,
        )
        .join("");
}

function caption(text) {
    return para(text, {
        size: 20, // 10 pt italic caption
        italic: true,
        align: "center",
        spaceBefore: 40,
        spaceAfter: 140,
        color: "333333",
    });
}

function tableBlock(tableCaption, headers, rows, colWidthsTwips) {
    const totalW = colWidthsTwips.reduce((a, b) => a + b, 0);
    const gridCols = colWidthsTwips.map((w) => `<w:gridCol w:w="${w}"/>`).join("");

    const makeRow = (cells, isHeader) => {
        const tds = cells
            .map((cell, i) => {
                const w = colWidthsTwips[i] ?? 1800;
                return `<w:tc><w:tcPr><w:tcW w:w="${w}" w:type="dxa"/>${isHeader ? `<w:shd w:val="clear" w:color="auto" w:fill="E6F4EE"/>` : ""}<w:tcMar><w:top w:w="70" w:type="dxa"/><w:bottom w:w="70" w:type="dxa"/><w:left w:w="100" w:type="dxa"/><w:right w:w="100" w:type="dxa"/></w:tcMar></w:tcPr><w:p><w:pPr><w:spacing w:before="0" w:after="0" w:line="240" w:lineRule="auto"/></w:pPr><w:r>${rPr({ size: 20, bold: isHeader })}<w:t xml:space="preserve">${esc(cell)}</w:t></w:r></w:p></w:tc>`;
            })
            .join("");
        return `<w:tr>${isHeader ? "<w:trPr><w:tblHeader/></w:trPr>" : ""}${tds}</w:tr>`;
    };

    const tbl = `<w:tbl><w:tblPr><w:tblW w:w="${totalW}" w:type="dxa"/><w:tblBorders><w:top w:val="single" w:sz="6" w:space="0" w:color="889691"/><w:bottom w:val="single" w:sz="6" w:space="0" w:color="889691"/><w:left w:val="single" w:sz="6" w:space="0" w:color="889691"/><w:right w:val="single" w:sz="6" w:space="0" w:color="889691"/><w:insideH w:val="single" w:sz="4" w:space="0" w:color="BFC9C5"/><w:insideV w:val="single" w:sz="4" w:space="0" w:color="BFC9C5"/></w:tblBorders></w:tblPr><w:tblGrid>${gridCols}</w:tblGrid>${makeRow(headers, true)}${rows.map((r) => makeRow(r, false)).join("")}</w:tbl>`;

    return para(tableCaption, { size: 20, bold: true, spaceBefore: 100, spaceAfter: 60 }) + tbl + para("", { spaceAfter: 80 });
}

function imageParagraph(rId, docPrId, name, widthInches, heightInches) {
    const cx = Math.round(widthInches * 914400);
    const cy = Math.round(heightInches * 914400);
    return `<w:p><w:pPr><w:spacing w:before="80" w:after="40" w:line="240" w:lineRule="auto"/><w:jc w:val="center"/></w:pPr><w:r><w:drawing><wp:inline distT="0" distB="0" distL="0" distR="0" xmlns:wp="http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing"><wp:extent cx="${cx}" cy="${cy}"/><wp:docPr id="${docPrId}" name="${esc(name)}"/><a:graphic xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main"><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:pic xmlns:pic="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:nvPicPr><pic:cNvPr id="${docPrId}" name="${esc(name)}"/><pic:cNvPicPr/></pic:nvPicPr><pic:blipFill><a:blip r:embed="${rId}" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"/><a:stretch><a:fillRect/></a:stretch></pic:blipFill><pic:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="${cx}" cy="${cy}"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></pic:spPr></pic:pic></a:graphicData></a:graphic></wp:inline></w:drawing></w:r></w:p>`;
}

function buildBodyXml(hasSchematic, hasPcb) {
    const parts = [];

    // ========================================================
    // TITLE PAGE
    // ========================================================
    parts.push(
        para("Republic of the Philippines", { align: "center", spaceBefore: 480, spaceAfter: 40 }),
        para("PAMPANGA STATE UNIVERSITY", { size: 26, bold: true, align: "center", spaceAfter: 40 }),
        para("Villa de Bacolor, Pampanga", { align: "center", spaceAfter: 40 }),
        para("COLLEGE OF ENGINEERING AND ARCHITECTURE", { bold: true, align: "center", spaceAfter: 40 }),
        para("Department of Computer Engineering", { align: "center", spaceAfter: 900 }),

        para("SMARTGUARD: IoT-BASED SMART PLUG MONITORING AND PROTECTION SYSTEM", {
            size: 30,
            bold: true,
            align: "center",
            spaceAfter: 200,
        }),
        para("System Development Final Examination Project Manual and Technical Documentation", {
            italic: true,
            align: "center",
            spaceAfter: 700,
        }),

        para("In Partial Fulfillment of the Requirements for the Course", { align: "center", spaceAfter: 60 }),
        para("CpE 414 – EMBEDDED SYSTEMS", { size: 26, bold: true, align: "center", spaceAfter: 700 }),

        para("Submitted by:", { bold: true, align: "center", spaceAfter: 80 }),
        para("Aldhrey De Luna", { align: "center", spaceAfter: 40 }),
        para("Hannah Abesamis", { align: "center", spaceAfter: 40 }),
        para("Ivan Yalung", { align: "center", spaceAfter: 40 }),
        para("Louise Espiritu", { align: "center", spaceAfter: 40 }),
        para("Reymark Laxa", { align: "center", spaceAfter: 700 }),

        para("Submitted to:", { bold: true, align: "center", spaceAfter: 80 }),
        para("Engr. Jhester John M. De Leon, CpE", { bold: true, align: "center", spaceAfter: 40 }),
        para("Instructor 1, Computer Engineering Department", { align: "center", spaceAfter: 500 }),

        para("Evaluated by: Asil Kastle S. Dela Cruz, PCpE, MIT — Chairperson, CpE Department", { size: 20, align: "center", spaceAfter: 40 }),
        para("Approved by: Jun P. Flores, PECE, Ph.D — Dean, CEA", { size: 20, align: "center", spaceAfter: 120 }),
    );

    // ========================================================
    // TABLE OF CONTENTS
    // ========================================================
    parts.push(
        chapterTitle("TABLE OF CONTENTS", true),
        tableBlock(
            "Document Navigation Index",
            ["Section", "Title", "Scope"],
            [
                ["Front Matter", "Title Page & Table of Contents", "Course, team roster, and structure"],
                ["Chapter 1", "Project Overview", "System goals, operating modes, and architecture"],
                ["Chapter 2", "Components", "Hardware list, specifications, and threshold table"],
                ["Chapter 3", "Schematic and PCB Layout", "KiCad schematic, PCB layout, and pin grouping"],
                ["Chapter 4", "Low-Power Implementation", "Pro Mini + ESP-01, disabled pins, sensor power, BOD sleep"],
                ["Chapter 5", "Hardware Setup Instructions", "Assembly, mains safety, firmware flashing, AP setup"],
                ["Chapter 6", "Web Interface Guide", "AUTO, MAINTENANCE, SLEEP + every button & display"],
                ["Chapter 7", "Database", "Online Supabase, Offline Local DB, ESP-01 LittleFS, auto-sync"],
                ["Chapter 8", "Additional Features", "Login (+2), AP/EEPROM (+5), PDF (+3), 36h Tracker & more"],
                ["Chapter 9", "Testing Documentation", "36-hour session template, data logs & sleep logs"],
                ["Chapter 10", "Code and Repository", "OOP libraries, AVR-GCC & ESP8266 verification, repo map"],
                ["Chapter 11", "Weekly Progress", "3-week progress log & team member contributions"],
            ],
            [1800, 3200, 4360],
        ),
    );

    // ========================================================
    // CHAPTER 1 – PROJECT OVERVIEW
    // ========================================================
    parts.push(
        chapterTitle("Chapter 1 – Project Overview", true),
        para(
            "SmartGuard is a low-power, Internet of Things (IoT) smart plug electrical monitoring, protection, and remote management system designed for standard Philippine AC mains (220–230 V, 60 Hz). The hardware platform pairs an Arduino Pro Mini (ATmega328P, 5 V / 16 MHz) with an always-awake ESP-01 (ESP8266) Wi-Fi module to continuously measure AC voltage, load current, active power, accumulated energy, and enclosure temperature.",
        ),
        para(
            "When an electrical anomaly or overheating hazard is detected during AUTO mode, the Arduino Pro Mini immediately disconnects the AC load relay, activates the audible alarm buzzer, flashes the red RGB status LED, and logs the incident to both local and cloud databases. Through the SmartGuard web application, users can monitor live telemetry, receive automated safety recommendations, enter MAINTENANCE mode to test every sensor and actuator individually, or place the Arduino Pro Mini into Power-Down sleep with Brown-Out Detector (BOD) disabled while the ESP-01 remains awake to trigger a hardware interrupt wake-up on command.",
        ),
        sectionHeading("1.1 Alignment with Course Outcomes (CO2 & CO3)"),
        bullet("CO2 (Embedded Interfacing & Protocols): ", "Integrates analog sensors (ZMPT101B, ACS712), a 1-Wire digital temperature sensor (DS18B20), output actuators (5 V Relay, Active Buzzer, PWM RGB LED), external hardware interrupt switching (INT0), and a checksummed UART protocol between Arduino Pro Mini and ESP-01."),
        bullet("CO3 (System Optimization & Distributed Communication): ", "Implements non-blocking millis() task scheduling, unused pin & peripheral disabling, digital-pin sensor power gating, SLEEP_MODE_PWR_DOWN with BOD disabled, offline-first storage with automatic cloud synchronization, and EEPROM + AP Wi-Fi provisioning."),
    );

    // ========================================================
    // CHAPTER 2 – COMPONENTS
    // ========================================================
    parts.push(
        chapterTitle("Chapter 2 – Components", true),
        sectionHeading("2.1 Hardware Component Specifications"),
        para(
            "Table 1 details every microcontroller, sensor, actuator, and power conditioning module used in the SmartGuard hardware design. Insert 2D component photographs alongside this list if required by your print checklist.",
        ),
        tableBlock(
            "Table 1. SmartGuard Hardware Components, Specifications, and Purpose",
            ["Component / Ref", "Key Specifications", "System Purpose"],
            [
                ["Arduino Pro Mini (U1)", "ATmega328P, 5 V / 16 MHz, 32 KB Flash, 2 KB SRAM, 1 KB EEPROM", "Primary low-power MCU: non-blocking sensor sampling, protection logic, modes, SLEEP_MODE_PWR_DOWN (BOD off)."],
                ["ESP-01 / ESP8266 (U2)", "3.3 V, 80 MHz, 1 MB Flash (256 KB LittleFS), 802.11 b/g/n Wi-Fi", "Always-awake Wi-Fi bridge: telemetry/command HTTP bridge, GPIO2 interrupt wake, AP/EEPROM config portal."],
                ["ZMPT101B Sensor (J5)", "0–250 VAC precision transformer + LM358, 5 V, analog output", "Samples switched AC outlet RMS voltage on A0; power-controlled via digital pin D12."],
                ["ACS712 Sensor (J1)", "Hall-effect AC/DC sensor (20 A, 100 mV/A), 5 V, analog output", "Measures inline load current on A1; power-controlled via digital pin D13 (Uno: A2)."],
                ["DS18B20 Sensor (J2)", "1-Wire digital thermometer, -55 to +125 C (+/-0.5 C), 4.7K R4", "Measures plug/relay enclosure temperature on D8 non-blockingly; power-controlled via D9."],
                ["5 V Relay Module (J4)", "Optocoupled 5 V coil, 10 A / 250 VAC contacts, Active-LOW", "Switches AC live line (J4_4) for auto-trip safety cutoff and remote/maintenance testing (D3)."],
                ["Buzzer Module (J3)", "5 V 3-pin active buzzer module", "Audible warning chirp, fault alarm, and 3x beep verification test in Maintenance (D4)."],
                ["RGB Status LED (D1)", "Common-cathode LED_KRBG + R1/R2/R3 (300 ohm)", "Shows mode/safety color (Green/Yellow/Red/Blue/OFF) with hardware PWM brightness on D5/D6."],
                ["Pushbutton (SW1)", "Momentary SPST switch to GND on D2 (INT0)", "Hardware interrupt cycling AUTO -> MAINTENANCE -> SLEEP and local sleep wake-up."],
                ["HLK-5M05 (PS1)", "100–240 VAC to 5 VDC / 1 A (5 W) isolated PSU", "Converts mains AC supply (Y1) directly to regulated 5 V rail (Arduino, sensors, relay, buzzer, + J6)."],
                ["Mini360 Buck (A1)", "5 V -> 3.3 V step-down converter", "Steps 5 V down to clean 3.3 V rail for ESP-01 Wi-Fi TX peak current (~250 mA)."],
            ],
            [2100, 3260, 4000],
        ),
        sectionHeading("2.2 Threshold Readings and Interpretations"),
        tableBlock(
            "Table 2. Sensor Normal Ranges, Warning/Critical Thresholds, and Automated Actions",
            ["Sensor / Metric", "Normal Range", "Warning", "Critical Trip", "Interpretation & Web Recommendation"],
            [
                ["ZMPT101B Voltage", "205–242 VAC", "<205 V or >242 V", "<=190 V or >=250 V", "Monitors PH 230V/60Hz line (gated on Relay ON). Critical trips relay & advises AVR/disconnect."],
                ["ACS712 Current", "0–80% rated (0–8 A)", ">=80% rated (>=8 A)", ">=100% rated (>=10 A)", "Prevents overload/fire. Warning advises reducing load; critical trips relay immediately."],
                ["DS18B20 Temp", "20.0–44.9 C", ">=45.0 C", ">=60.0 C", "Detects loose contacts or overheating relay. Critical cuts power until cooled & reset."],
                ["Active Power (V*I)", "18–2000 W", "1.5–18 W / >2000 W", "Governed by V & I", "1.5–18 W triggers standby phantom-load tip; >2000 W displays high wattage advisory."],
            ],
            [1600, 1450, 1450, 1600, 3260],
        ),
    );

    // ========================================================
    // CHAPTER 3 – SCHEMATIC AND PCB LAYOUT
    // ========================================================
    parts.push(
        chapterTitle("Chapter 3 – Schematic and PCB Layout", true),
        para(
            "The hardware schematic (SmartGuard.kicad_sch) and PCB layout group every sensor and actuator onto dedicated labeled sockets (J1–J6) with minimized jumper wires. AC mains enters at Y1, powers PS1 (HLK-5M05, 5 V direct output), and routes live current through J4_4 (Relay), J5_5 (ZMPT101B), and J1_1 (ACS712) to the load terminal Y2.",
        ),
    );
    if (hasSchematic) {
        parts.push(
            imageParagraph("rIdImg1", 101, "SmartGuard Schematic", 6.3, 4.5),
            caption("Figure 1. Complete SmartGuard KiCad Schematic Diagram (SmartGuard.kicad_sch)."),
        );
    }
    if (hasPcb) {
        parts.push(
            imageParagraph("rIdImg2", 102, "SmartGuard PCB Layout", 6.3, 3.4),
            caption("Figure 2. SmartGuard PCB Layout with Labeled Pins, Grouped Sensor Sockets, and Minimized Jumpers."),
        );
    }
    parts.push(
        tableBlock(
            "Table 3. Arduino Pro Mini (U1) Complete Pin Map and Sensor Grouping",
            ["Pro Mini Pin", "Direction / Function", "Connected Hardware", "Group / Rubric Role"],
            [
                ["A0", "Analog In (DIDR0 off)", "J5 ZMPT101B Signal", "Voltage Sensor Group"],
                ["A1", "Analog In (DIDR0 off)", "J1 ACS712 Signal", "Current Sensor Group"],
                ["D2 (INT0)", "Ext Interrupt (INPUT_PULLUP)", "SW1 Button + ESP-01 GPIO2 (via diode)", "Mode & Wake Interrupt"],
                ["D3", "Digital Out", "J4 Relay Signal (J4_4 AC Relay)", "Relay Actuator Group"],
                ["D4", "Digital Out", "J3 Buzzer Signal", "Buzzer Actuator Group"],
                ["D5, D6, D7", "PWM / Digital Out", "D1 RGB LED (R=D5, G=D6, B=D7 via 300 ohm)", "Status LED Group"],
                ["D8", "1-Wire Digital I/O", "J2 DS18B20 Data + R4 (4.7K)", "Temp Sensor Group"],
                ["D9, D12, D13", "Digital Power Out", "VCC of DS18B20+R4 (D9), ZMPT (D12), ACS (D13)", "Controlled Sensor Power"],
                ["D10 / D11", "SoftwareSerial RX / TX", "U2 ESP-01 UTXD / R9(1K)-R10(2K)-URXD", "ESP-01 UART Link"],
                ["D0, D1, A2–A5", "Disabled (INPUT_PULLUP)", "Unconnected (USART0/TWI/SPI/ACSR disabled)", "Low-Power Disabled Pins"],
            ],
            [1500, 2100, 3260, 2500],
        ),
    );

    // ========================================================
    // CHAPTER 4 – LOW-POWER IMPLEMENTATION
    // ========================================================
    parts.push(
        chapterTitle("Chapter 4 – Low-Power Implementation", true),
        sectionHeading("4.1 Microcontroller Choice (+10 Points)"),
        para(
            "SmartGuard selects the Arduino Pro Mini (5 V / 16 MHz, ATmega328P) paired with an ESP-01 module. Because the Pro Mini lacks an onboard USB-to-serial converter chip, quiescent current during Power-Down sleep drops dramatically compared to full-size Uno or Nano boards.",
        ),
        sectionHeading("4.2 Disabled Unused Pins & MCU-Controlled Sensor Power (+10 Points Max)"),
        bullet("Disabled Unused Pins: ", "In production mode (PRO_MINI_SERIAL_DEBUG == 0), disableUnusedPins() configures D0 (RXI), D1 (TXO), A2, A3, A4, and A5 as INPUT_PULLUP so no CMOS input floats. Analog channels A0 and A1 have their digital input buffers disabled via DIDR0 |= (1 << ADC0D) | (1 << ADC1D). Unused peripherals are shut down via ACSR |= (1 << ACD), power_usart0_disable(), power_twi_disable(), and power_spi_disable()."),
        bullet("Controlled Sensor Power via Digital Pins: ", "SmartGuardSensors controls power to DS18B20 + R4 (D9), ZMPT101B (D12), and ACS712 (D13). Calling sensors.powerOff() first sets D8 LOW/INPUT to eliminate parasitic phantom power before switching D9, D12, and D13 LOW."),
        sectionHeading("4.3 SLEEP_MODE_PWR_DOWN with BOD Disabled & ESP-01 Interrupt Wake"),
        para(
            "Only the Arduino Pro Mini enters Power-Down sleep; the ESP-01 remains awake continuously polling /api/device/<code >/pending-command. Immediately before sleeping, the Arduino cuts sensor power, shuts off LED/buzzer/relay, disables the ADC (ADCSRA &= ~(1 << ADEN)), clears EIFR, attaches INT0 (D2) as a LOW-level wake interrupt, and executes the exact AVR-libc BOD-disable sequence:",
        ),
        codeBlock([
            "set_sleep_mode(SLEEP_MODE_PWR_DOWN);",
            "noInterrupts();",
            "sleep_enable();",
            "sleep_bod_disable(); // Called immediately before sleep_cpu()",
            "interrupts();",
            "sleep_cpu();         // CPU halts completely until INT0 fires",
            "sleep_disable();",
        ]),
        para(
            "When the user clicks Wake Microcontroller on the website, the awake ESP-01 receives WAKE_CMD and drives GPIO2 LOW for 35 ms (non-blocking). Through a 1N5819/1N4148 blocking diode (cathode to GPIO2, anode to Pro Mini D2), D2 is pulled LOW without backfeeding 5 V into the 3.3 V ESP-01. The Pro Mini wakes immediately, re-enables ADC and sensor power, returns to AUTO mode, transmits $EVT,WAKE, and the ESP-01 closes the sleep_logs record in the database.",
            { spaceBefore: 100 },
        ),
    );

    // ========================================================
    // CHAPTER 5 – HARDWARE SETUP INSTRUCTIONS
    // ========================================================
    parts.push(
        chapterTitle("Chapter 5 – Hardware Setup Instructions", true),
        bullet("Step 1 – Power Rail Verification: ", "Before inserting U1 or U2, verify regulated 5.0 V DC from PS1 (HLK-5M05 with C1/C2 100nF decoupling) and tune Mini360 (A1) to 3.30 V DC (recommended 220uF/10V + 100nF output caps for ESP-01 TX stability). Always install a 1 A slow-blow fuse and 10D471K MOV on AC input Y1."),
        bullet("Step 2 – Sensor & Interrupt Wiring: ", "Connect ZMPT101B (A0, power D12), ACS712 (A1, power D13), DS18B20 (D8 + 4.7K R4, power D9), Relay (D3), Buzzer (D4), RGB LED (D5 R / D6 G / D7 B via 300 ohm), SW1 (D2 to GND), and ESP-01 UART (D10 <- UTXD; D11 -> 1K/2K divider -> URXD) plus 1N5819 diode from D2 (anode) to ESP-01 GPIO2 (cathode)."),
        bullet("Step 3 – Flash Arduino Pro Mini: ", "Open firmware/arduino_pro_mini/SmartGuardProMini/SmartGuardProMini.ino in Arduino IDE. Verify OneWire, DallasTemperature, SmartGuardSensors, and SmartGuardComm libraries are installed. Select Arduino Pro or Pro Mini (ATmega328P, 5V, 16 MHz) and upload via 5 V FTDI adapter."),
        bullet("Step 4 – Flash ESP-01: ", "Seat ESP-01 into a 3.3 V USB-TTL programmer with GPIO0 tied to GND at boot. Open firmware/esp01_bridge/SmartGuardESP01/SmartGuardESP01.ino, select Generic ESP8266 Module (1MB FS:256KB), upload, disconnect GPIO0 from GND, and install ESP-01 into U2."),
        bullet("Step 5 – Provision Device Token & Wi-Fi via AP Portal: ", "Run 'node scripts/provision-device-token.mjs SG-001' on the SmartGuard server. Connect a phone/laptop to Wi-Fi 'SmartGuard-Setup' (password: smartguard), browse to http://192.168.4.1, enter STA Wi-Fi SSID/password, server URL, device code, Bearer token, protection thresholds, and 180 s log interval, then click Save to EEPROM & Reconnect."),
    );

    // ========================================================
    // CHAPTER 6 – WEB INTERFACE GUIDE
    // ========================================================
    parts.push(
        chapterTitle("Chapter 6 – Web Interface Guide", true),
        para(
            "The SmartGuard Next.js web application provides an authenticated control panel implementing all three required operating modes (AUTO, MAINTENANCE, and SLEEP), live electrical charts, recommendations, database logs, 36-hour testing tracker, and PDF exports.",
        ),
        tableBlock(
            "Table 4. Complete Web Interface Reference (Modes, Buttons, Displays & Clickable Elements)",
            ["Section / Mode", "Element / Control", "Behavior & Explanation"],
            [
                ["Navigation Sidebar", "Dashboard, Devices, Inbox, Live Monitoring, Alerts, History, 36h Testing, Commands, Profile, Settings, Logout", "Primary app routes with live unread badges for Inbox & Alerts; Logout terminates the authenticated session."],
                ["Dashboard Header", "Active Device Dropdown & Refresh / Sync View Buttons", "Selects target SmartGuard unit and manually refreshes live telemetry, output states, sleep logs, and sync metrics."],
                ["Live Measurements", "Voltage, Current, Power, Temperature, Energy Cards", "Displays latest real-time readings from ZMPT101B, ACS712, DS18B20, and calculated active power/energy."],
                ["Output Status Strip", "Relay (J4·D3), Buzzer (J3·D4), RGB LED (D1), Sensor Power (D9/D12/D13)", "Shows live hardware-reported ON/OFF state, active LED color & PWM %, and digital sensor power state."],
                ["Mode Control Bar", "AUTO Mode, MAINTENANCE Mode, SLEEP Mode Cards", "Switches mode panels and badges whichever operating mode is currently active on the Arduino MCU."],
                ["Dual-DB Sync Bar", "Online DB Badge, Local DB Count, Pending Sync, Test Offline Failover, Sync Now", "Displays Supabase vs Local Offline DB status, allows testing offline failover, and triggers immediate cloud sync."],
                ["AUTO Mode", "Smart Recommendations Panel", "Evaluates live readings against Table 2 thresholds and displays OK, INFO, WARNING, or CRITICAL suggestions."],
                ["AUTO Mode", "Sensor Data Log Table, 3m/4m/5m Interval Buttons, Export PDF Report", "Lists dated database sensor logs (online + pending offline), updates EEPROM log interval, and exports PDF."],
                ["MAINTENANCE Mode", "Enter MAINTENANCE / Resume AUTO, Read Sensors Now", "Pauses automatic protection/logging and requests an immediate on-demand sensor check snapshot (READ_SENSORS)."],
                ["MAINTENANCE Mode", "Relay (ON/OFF/Reset), Buzzer (3x Beep/ON/OFF), RGB LED (Colors + 0–100% PWM Slider)", "Sends individual actuator test commands to verify every output device responds correctly."],
                ["SLEEP Mode", "Put Microcontroller to Sleep, Wake Microcontroller, Status & Live Timer, Sleep Log Table", "Sends SLEEP_CMD / WAKE_CMD (ESP-01 interrupt wake), displays Awake/Asleep + last change timestamp, shows frozen dashboard, and lists DB sleep logs (start, wake, duration)."],
                ["History & Testing", "Time Filters, Export CSV/PDF, 36h Session Timer, Manual Session Form", "Historical power charts, CSV/PDF archive exports, and 36-hour cumulative CpE 414 testing tracker."],
            ],
            [1850, 2950, 4560],
        ),
    );

    // ========================================================
    // CHAPTER 7 – DATABASE
    // ========================================================
    parts.push(
        chapterTitle("Chapter 7 – Database", true),
        sectionHeading("7.1 Dual-Database Architecture (Online + Offline)"),
        bullet("Online Cloud Database (Supabase PostgreSQL): ", "Stores normalized tables (profiles, devices, user_devices, device_api_credentials, telemetry, sleep_logs, commands, alerts, testing_sessions, device_invitations, inbox_messages) protected by Row-Level Security (RLS) policies."),
        bullet("Local Offline Server Database (data/smartguard-offline-db.json): ", "Implemented in lib/offline-db.ts with serialized atomic writes, storing up to 50,000 telemetry rows (>100 days at 3-minute logging), 5,000 sleep logs, 5,000 alerts, and cached SHA-256 device auth hashes so ESP-01 requests still authenticate when internet is down."),
        bullet("Hardware Offline Buffer — No SD Card Required (ESP-01 Onboard 256 KB LittleFS): ", "SmartGuard requires no external microSD card on the PCB. Using the ESP-01's built-in 256 KB LittleFS flash partition (1MB FS:256KB), /offline_tel.jsonl buffers up to 750 scheduled 3-5 minute readings (37.5+ hours) and /offline_slp.jsonl buffers up to 100 sleep/wake events whenever Wi-Fi drops, tagging each record with its queue uptime so exact historical timestamps (ageSeconds) are reconstructed upon automatic batch reconnection sync."),
        sectionHeading("7.2 Automatic Failover & Synchronization Flow"),
        para(
            "When Wi-Fi drops, ESP-01 logs scheduled 3-5 minute readings and sleep transitions directly to onboard LittleFS flash and batch-uploads them with exact ageSeconds once Wi-Fi recovers. When internet/Supabase is unreachable while local Wi-Fi is active, POST /api/device/[deviceCode]/telemetry and /sleep-event write immediately to the local offline database with synced = false and a unique client_record_id (HTTP 202 Accepted). Once internet returns, syncOfflineDatabaseToSupabase() uploads every unsynced telemetry row, sleep log, alert, and testing session using PostgreSQL UNIQUE indexes on client_record_id to guarantee zero duplicate entries.",
        ),
    );

    // ========================================================
    // CHAPTER 8 – ADDITIONAL FEATURES
    // ========================================================
    parts.push(
        chapterTitle("Chapter 8 – Additional Features", true),
        tableBlock(
            "Table 5. Extra Credit and Value-Added Features Implemented in SmartGuard",
            ["Feature", "Rubric Alignment", "Implementation Summary & Usage"],
            [
                ["Login & Auth System", "Login Page (+2)", "Supabase Auth (/login, /signup, /forgot-password, /update-password) with Next.js proxy.ts route protection."],
                ["EEPROM + AP Web Portal", "EEPROM + AP Web (+5)", "ESP-01 hosts Wi-Fi AP 'SmartGuard-Setup' (192.168.4.1) to update Wi-Fi STA, Server URL, Device Code, Bearer Token, thresholds, and log interval in EEPROM and sync thresholds to Pro Mini EEPROM."],
                ["PDF Log Generation", "PDF Log Generation (+3)", "Zero-dependency multi-page PDF 1.4 generator (lib/pdf-report.ts) exporting KPIs, sensor logs, sleep logs, and testing sessions from Dashboard, History, and 36h Testing."],
                ["36h Testing Tracker", "Proposed Extra Feature", "Dedicated /testing page tracking multi-session hours toward 36h, auto-calculating CpE 414 rubric score, and generating testing PDFs."],
                ["Device Sharing & Inbox", "Proposed Extra Feature", "6-digit pairing, Primary Owner / Owner / Viewer roles, email invitations, and system notifications (/devices, /inbox)."],
                ["Multi-Device Live Compare & PWA", "Proposed Extra Feature", "Real-time multi-device comparison charts (/monitoring), Light/Dark glass theme (/settings), and Service Worker PWA."],
            ],
            [2100, 1950, 5310],
        ),
    );

    // ========================================================
    // CHAPTER 9 – TESTING DOCUMENTATION
    // ========================================================
    parts.push(
        chapterTitle("Chapter 9 – Testing Documentation", true),
        para(
            "System hardware testing is planned for a cumulative duration of at least 36.0 hours at a 3-minute database logging interval (earning the full 20/20 Testing Rubric score). Because hardware testing is scheduled after PCB assembly and bench commissioning, Table 6 provides the official session log template (synchronized with the website's /testing page) to record actual dates, start/end times, and remarks without fabricated data.",
        ),
        tableBlock(
            "Table 6. 36-Hour System Testing Session Log Template (Target Log Interval: 3 Minutes)",
            ["Session", "Date", "Start Time", "End Time", "Hours", "Log Gap", "Appliance / Load & Remarks"],
            [
                ["Session 1", "[YYYY-MM-DD]", "[HH:MM]", "[HH:MM]", "[TBD]", "3 mins", "[Pending actual hardware test]"],
                ["Session 2", "[YYYY-MM-DD]", "[HH:MM]", "[HH:MM]", "[TBD]", "3 mins", "[Pending actual hardware test]"],
                ["Session 3", "[YYYY-MM-DD]", "[HH:MM]", "[HH:MM]", "[TBD]", "3 mins", "[Pending actual hardware test]"],
                ["Session 4", "[YYYY-MM-DD]", "[HH:MM]", "[HH:MM]", "[TBD]", "3 mins", "[Pending actual hardware test]"],
                ["Session 5", "[YYYY-MM-DD]", "[HH:MM]", "[HH:MM]", "[TBD]", "3 mins", "[Pending actual hardware test]"],
                ["Session 6", "[YYYY-MM-DD]", "[HH:MM]", "[HH:MM]", "[TBD]", "3 mins", "[Pending actual hardware test]"],
                ["TOTAL", "—", "—", "—", "[>=36.0h]", "3 mins", "Export full data & sleep logs via PDF"],
            ],
            [1150, 1300, 1050, 1050, 950, 950, 2910],
        ),
        sectionHeading("9.1 Exported Sensor Data Logs (3-Minute Interval)"),
        para("[Attach exported PDF/table from Dashboard or History -> Export PDF Report after completing hardware testing.]", { italic: true }),
        sectionHeading("9.2 Exported Sleep Duration Logs"),
        para("[Attach exported Sleep Session Logs showing Start Time, Wake Time, Total Sleep Duration, and Interrupt Source from SLEEP Mode -> Export PDF Report after testing.]", { italic: true }),
    );

    // ========================================================
    // CHAPTER 10 – CODE AND REPOSITORY
    // ========================================================
    parts.push(
        chapterTitle("Chapter 10 – Code and Repository", true),
        para(
            "Microcontroller firmware follows Object-Oriented Programming (OOP) principles with two standalone installable Arduino libraries imported via angle-bracket includes (#include <SmartGuardSensors.h> and #include <SmartGuardComm.h>), strictly non-blocking millis() timing (no delay() > 50 ms), enum SystemMode + switch-case dispatching, and hardware interrupt mode switching.",
        ),
        tableBlock(
            "Table 7. Verified Firmware Compilation Report (arduino-cli)",
            ["Target Board / Firmware", "Board FQBN", "Flash Memory", "Dynamic RAM", "Result"],
            [
                ["Arduino Pro Mini (Main)", "arduino:avr:pro:cpu=16MHzatmega328", "20,798 / 30,720 B (67%)", "662 / 2,048 B (32%)", "PASS (0 errors)"],
                ["Arduino Uno R3 (Test)", "arduino:avr:uno", "23,660 / 32,256 B (73%)", "853 / 2,048 B (41%)", "PASS (0 errors)"],
                ["ESP-01 Wi-Fi Bridge", "esp8266:esp8266:generic:eesz=1M256", "420,868 / 1,048,576 B (40%)", "32,568 / 80,192 B (40%)", "PASS (0 errors)"],
            ],
            [2000, 2560, 1800, 1750, 1250],
        ),
        sectionHeading("10.1 Key Source Modules & Repository Link"),
        bullet("Repository URL: ", "[Insert your GitHub repository link here]"),
        bullet("OOP Sensor Library: ", "firmware/libraries/SmartGuardSensors/src/SmartGuardSensors.h & .cpp"),
        bullet("OOP Communication Library: ", "firmware/libraries/SmartGuardComm/src/SmartGuardComm.h & .cpp"),
        bullet("Main Pro Mini Sketch: ", "firmware/arduino_pro_mini/SmartGuardProMini/SmartGuardProMini.ino"),
        bullet("Arduino Uno Prototype Sketch: ", "firmware/arduino_uno/SmartGuardUno/SmartGuardUno.ino"),
        bullet("ESP-01 Bridge & AP/EEPROM Portal: ", "firmware/esp01_bridge/SmartGuardESP01/SmartGuardESP01.ino"),
        bullet("Web App, APIs & Dual DB: ", "app/api/device/[deviceCode]/*, app/api/sync, app/api/testing-sessions, lib/offline-db.ts, lib/recommendations.ts, lib/pdf-report.ts, components/dashboard/mode-control-hub.tsx"),
        bullet("Database SQL Migrations: ", "supabase/schema.sql, supabase/device-access-v2.sql, supabase/modes-and-sleep-v3.sql"),
    );

    // ========================================================
    // CHAPTER 11 – WEEKLY PROGRESS
    // ========================================================
    parts.push(
        chapterTitle("Chapter 11 – Weekly Progress", true),
        para(
            "Table 8 summarizes the 3-week development milestones and team contributions across hardware design, embedded OOP firmware, full-stack web/database integration, and system testing. Attach weekly screenshots, PCB photos, and Git commit hashes before submission.",
        ),
        tableBlock(
            "Table 8. Weekly Progress Updates and Team Member Contributions",
            ["Week", "Completed Milestones", "Proof / Artifacts", "Member Contributions"],
            [
                ["Week 1", "Project architecture, KiCad schematic (SmartGuard.kicad_sch) & PCB layout, power supply design (HLK-5M05 5V + Mini360 3.3V), Supabase auth & base schema.", "KiCad schematic/PCB screenshots, initial git commits, SQL schema files.", "Aldhrey De Luna, Hannah Abesamis, Ivan Yalung, Louise Espiritu, Reymark Laxa — [Fill specific role split]"],
                ["Week 2", "Standalone OOP libraries (SmartGuardSensors, SmartGuardComm), Pro Mini & Uno low-power firmware (BOD off, disabled pins, sensor power pins), ESP-01 AP/EEPROM + LittleFS bridge, AUTO/MAINTENANCE/SLEEP web UI, dual-DB auto-sync, PDF export, 36h tracker.", "Passing arduino-cli builds (Pro Mini, Uno, ESP-01), passing Next.js build, UI screenshots, git commits.", "Aldhrey De Luna, Hannah Abesamis, Ivan Yalung, Louise Espiritu, Reymark Laxa — [Fill specific role split]"],
                ["Week 3", "PCB assembly & wiring verification, 36-hour multi-session load testing (3-min log interval), sleep/wake hardware interrupt proof, offline-to-online sync demo, final manual submission.", "Hardware bench photos, exported 36h PDF logs, sleep duration logs, final git release.", "Aldhrey De Luna, Hannah Abesamis, Ivan Yalung, Louise Espiritu, Reymark Laxa — [Fill specific role split]"],
            ],
            [1050, 3250, 2360, 2700],
        ),
    );

    return parts.join("\n");
}

function main() {
    fs.rmSync(BUILD_DIR, { recursive: true, force: true });
    fs.mkdirSync(path.join(BUILD_DIR, "_rels"), { recursive: true });
    fs.mkdirSync(path.join(BUILD_DIR, "word", "_rels"), { recursive: true });
    fs.mkdirSync(path.join(BUILD_DIR, "word", "media"), { recursive: true });

    const hasSchematic = fs.existsSync(SCHEMATIC_IMG);
    const hasPcb = fs.existsSync(PCB_IMG);

    if (hasSchematic) {
        fs.copyFileSync(SCHEMATIC_IMG, path.join(BUILD_DIR, "word", "media", "image1.jpg"));
    }
    if (hasPcb) {
        fs.copyFileSync(PCB_IMG, path.join(BUILD_DIR, "word", "media", "image2.jpg"));
    }

    // [Content_Types].xml
    fs.writeFileSync(
        path.join(BUILD_DIR, "[Content_Types].xml"),
        `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
  <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
  <Default Extension="xml" ContentType="application/xml"/>
  <Default Extension="jpg" ContentType="image/jpeg"/>
  <Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>
  <Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/>
  <Override PartName="/word/footer1.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.footer+xml"/>
</Types>`,
        "utf8",
    );

    // _rels/.rels
    fs.writeFileSync(
        path.join(BUILD_DIR, "_rels", ".rels"),
        `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/>
</Relationships>`,
        "utf8",
    );

    // word/_rels/document.xml.rels
    let rels = [
        `<Relationship Id="rIdStyles" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>`,
        `<Relationship Id="rIdFooter1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/footer" Target="footer1.xml"/>`,
    ];
    if (hasSchematic) {
        rels.push(`<Relationship Id="rIdImg1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="media/image1.jpg"/>`);
    }
    if (hasPcb) {
        rels.push(`<Relationship Id="rIdImg2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="media/image2.jpg"/>`);
    }

    fs.writeFileSync(
        path.join(BUILD_DIR, "word", "_rels", "document.xml.rels"),
        `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  ${rels.join("\n  ")}
</Relationships>`,
        "utf8",
    );

    // word/styles.xml — Default font Calisto MT, 11 pt, single line spacing
    fs.writeFileSync(
        path.join(BUILD_DIR, "word", "styles.xml"),
        `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:styles xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
  <w:docDefaults>
    <w:rPrDefault>
      <w:rPr>
        <w:rFonts w:ascii="Calisto MT" w:hAnsi="Calisto MT" w:cs="Calisto MT"/>
        <w:sz w:val="22"/>
        <w:szCs w:val="22"/>
      </w:rPr>
    </w:rPrDefault>
    <w:pPrDefault>
      <w:pPr>
        <w:spacing w:before="0" w:after="80" w:line="240" w:lineRule="auto"/>
      </w:pPr>
    </w:pPrDefault>
  </w:docDefaults>
</w:styles>`,
        "utf8",
    );

    // word/footer1.xml — Page Numbers Bottom Left (Calisto MT 10 pt)
    fs.writeFileSync(
        path.join(BUILD_DIR, "word", "footer1.xml"),
        `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:ftr xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
  <w:p>
    <w:pPr>
      <w:jc w:val="left"/>
      <w:spacing w:before="0" w:after="0" w:line="240" w:lineRule="auto"/>
    </w:pPr>
    <w:fldSimple w:instr=" PAGE ">
      <w:r>
        <w:rPr>
          <w:rFonts w:ascii="Calisto MT" w:hAnsi="Calisto MT" w:cs="Calisto MT"/>
          <w:sz w:val="20"/>
        </w:rPr>
        <w:t>1</w:t>
      </w:r>
    </w:fldSimple>
  </w:p>
</w:ftr>`,
        "utf8",
    );

    // word/document.xml — Long Bond 8.5" x 13" (12240 x 18720 twips), 1-inch margins (1440 twips)
    const bodyXml = buildBodyXml(hasSchematic, hasPcb);
    fs.writeFileSync(
        path.join(BUILD_DIR, "word", "document.xml"),
        `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">
  <w:body>
    ${bodyXml}
    <w:sectPr>
      <w:footerReference w:type="default" r:id="rIdFooter1"/>
      <w:pgSz w:w="12240" w:h="18720"/>
      <w:pgMar w:top="1440" w:right="1440" w:bottom="1440" w:left="1440" w:header="720" w:footer="720" w:gutter="0"/>
    </w:sectPr>
  </w:body>
</w:document>`,
        "utf8",
    );

    if (fs.existsSync(OUTPUT_DOCX)) {
        fs.unlinkSync(OUTPUT_DOCX);
    }

    // Pack valid OOXML zip archive with strictly forward-slash entry names (required by MS Word)
    const psScript = `
Add-Type -AssemblyName System.IO.Compression
Add-Type -AssemblyName System.IO.Compression.FileSystem
$src = '${BUILD_DIR.replace(/'/g, "''")}'
$dst = '${OUTPUT_DOCX.replace(/'/g, "''")}'
$archive = [System.IO.Compression.ZipFile]::Open($dst, [System.IO.Compression.ZipArchiveMode]::Create)
try {
    Get-ChildItem -Path $src -Recurse -File | ForEach-Object {
        $rel = $_.FullName.Substring($src.Length + 1).Replace('\\', '/')
        [System.IO.Compression.ZipFileExtensions]::CreateEntryFromFile($archive, $_.FullName, $rel, [System.IO.Compression.CompressionLevel]::Optimal) | Out-Null
    }
} finally {
    $archive.Dispose()
}
`;
    execFileSync("powershell.exe", ["-NoProfile", "-Command", psScript], {
        stdio: "inherit",
    });

    fs.rmSync(BUILD_DIR, { recursive: true, force: true });
    const stat = fs.statSync(OUTPUT_DOCX);
    console.log(`Generated ${OUTPUT_DOCX} (${stat.size} bytes)`);
}

main();
