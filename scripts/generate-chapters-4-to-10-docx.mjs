/**
 * ============================================================
 * SMARTGUARD CpE 414 — CHAPTERS 4 TO 10 FORMAL .DOCX GENERATOR
 *
 * Generates docs/SmartGuard_Chapters_4_to_10.docx formatted to
 * Pampanga State University CpE 414 guidelines:
 *   - Paper: Long Bond (8.5" x 13" = 12240 x 18720 twips)
 *   - Margins: 1 inch (1440 twips) all sides
 *   - Font: Calisto MT (11 pt body, 13 pt bold chapter titles)
 *   - Spacing: 1.0 single line spacing
 *   - Numbered Figures & Tables with captions
 *   - Embeds Final KiCad Schematic (1024x700) & PCB Layout (1024x642)
 *   - Includes styled Hardware Photo & Screenshot Placeholder Boxes
 *     with exact photography / capture instructions ready to paste
 *   - Page Numbers: Bottom left
 *
 * Zero external npm dependencies (Node.js + PowerShell ZipFile).
 * ============================================================
 */

import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";

const ROOT = process.cwd();
const DOCS_DIR = path.join(ROOT, "docs");
const ASSETS_DIR = path.join(DOCS_DIR, "assets");
const BUILD_DIR = path.join(DOCS_DIR, "_docx_ch4_10_tmp");
const OUTPUT_DOCX = path.join(DOCS_DIR, "SmartGuard_Chapters_4_to_10.docx");

const SCHEMATIC_IMG = path.join(ASSETS_DIR, "smartguard-final-schematic.jpg");
const PCB_IMG = path.join(ASSETS_DIR, "smartguard-final-pcb.jpg");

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
    return para(text, {
        size: 26, // 13 pt bold
        bold: true,
        spaceBefore: 100,
        spaceAfter: 160,
        pageBreakBefore: pageBreak,
    });
}

function sectionHeading(text) {
    return para(text, {
        size: 22, // 11 pt bold
        bold: true,
        spaceBefore: 140,
        spaceAfter: 80,
    });
}

function subHeading(text) {
    return para(text, {
        size: 22,
        bold: true,
        italic: true,
        spaceBefore: 100,
        spaceAfter: 60,
        color: "1B3B31",
    });
}

function bullet(leadBold, rest) {
    return `<w:p><w:pPr><w:ind w:left="480" w:hanging="240"/><w:spacing w:before="0" w:after="65" w:line="240" w:lineRule="auto"/></w:pPr><w:r>${rPr({ size: 22 })}<w:t xml:space="preserve">•  </w:t></w:r>${leadBold ? `<w:r>${rPr({ size: 22, bold: true })}<w:t xml:space="preserve">${esc(leadBold)}</w:t></w:r>` : ""}<w:r>${rPr({ size: 22 })}<w:t xml:space="preserve">${esc(rest)}</w:t></w:r></w:p>`;
}

function numberedStep(numStr, leadBold, rest) {
    return `<w:p><w:pPr><w:ind w:left="480" w:hanging="300"/><w:spacing w:before="0" w:after="75" w:line="240" w:lineRule="auto"/></w:pPr><w:r>${rPr({ size: 22, bold: true })}<w:t xml:space="preserve">${esc(numStr)} </w:t></w:r>${leadBold ? `<w:r>${rPr({ size: 22, bold: true })}<w:t xml:space="preserve">${esc(leadBold)}</w:t></w:r>` : ""}<w:r>${rPr({ size: 22 })}<w:t xml:space="preserve">${esc(rest)}</w:t></w:r></w:p>`;
}

function codeBlock(lines) {
    const inner = lines
        .map(
            (line) =>
                `<w:p><w:pPr><w:spacing w:before="0" w:after="0" w:line="220" w:lineRule="auto"/></w:pPr><w:r>${rPr({ size: 18, font: "Consolas", color: "17211D" })}<w:t xml:space="preserve">${esc(line)}</w:t></w:r></w:p>`,
        )
        .join("");
    return `<w:tbl><w:tblPr><w:tblW w:w="9360" w:type="dxa"/><w:tblBorders><w:top w:val="single" w:sz="4" w:space="0" w:color="CBD5D1"/><w:bottom w:val="single" w:sz="4" w:space="0" w:color="CBD5D1"/><w:left w:val="single" w:sz="12" w:space="0" w:color="007A58"/><w:right w:val="single" w:sz="4" w:space="0" w:color="CBD5D1"/></w:tblBorders></w:tblPr><w:tblGrid><w:gridCol w:w="9360"/></w:tblGrid><w:tr><w:tc><w:tcPr><w:tcW w:w="9360" w:type="dxa"/><w:shd w:val="clear" w:color="auto" w:fill="F4F7F6"/><w:tcMar><w:top w:w="90" w:type="dxa"/><w:bottom w:w="90" w:type="dxa"/><w:left w:w="140" w:type="dxa"/><w:right w:w="120" w:type="dxa"/></w:tcMar></w:tcPr>${inner}</w:tc></w:tr></w:tbl>${para("", { spaceAfter: 60 })}`;
}

function calloutBox(titleText, bodyText, borderColor = "007A58", fillColor = "ECFDF7", titleColor = "005C42") {
    return `<w:tbl><w:tblPr><w:tblW w:w="9360" w:type="dxa"/><w:tblBorders><w:top w:val="single" w:sz="4" w:space="0" w:color="${borderColor}"/><w:bottom w:val="single" w:sz="4" w:space="0" w:color="${borderColor}"/><w:left w:val="single" w:sz="18" w:space="0" w:color="${borderColor}"/><w:right w:val="single" w:sz="4" w:space="0" w:color="${borderColor}"/></w:tblBorders></w:tblPr><w:tblGrid><w:gridCol w:w="9360"/></w:tblGrid><w:tr><w:tc><w:tcPr><w:tcW w:w="9360" w:type="dxa"/><w:shd w:val="clear" w:color="auto" w:fill="${fillColor}"/><w:tcMar><w:top w:w="90" w:type="dxa"/><w:bottom w:w="90" w:type="dxa"/><w:left w:w="140" w:type="dxa"/><w:right w:w="140" w:type="dxa"/></w:tcMar></w:tcPr>${para(titleText, { size: 20, bold: true, color: titleColor, spaceAfter: 40 })}${para(bodyText, { size: 20, color: "1F2925", spaceAfter: 0 })}</w:tc></w:tr></w:tbl>${para("", { spaceAfter: 70 })}`;
}

function caption(text) {
    return para(text, {
        size: 20, // 10 pt italic caption
        italic: true,
        align: "center",
        spaceBefore: 40,
        spaceAfter: 130,
        color: "333333",
    });
}

/**
 * Renders a ready-to-replace dashed placeholder box inside Word with exact
 * photo / screenshot capture instructions and the numbered figure caption below.
 */
function photoPlaceholderBox(figureCaption, boxHeader, captureTips) {
    const tipsXml = captureTips
        .map(
            (tip) =>
                `<w:p><w:pPr><w:ind w:left="340" w:hanging="180"/><w:spacing w:before="0" w:after="40" w:line="230" w:lineRule="auto"/></w:pPr><w:r>${rPr({ size: 19, color: "2C3E38" })}<w:t xml:space="preserve">-  ${esc(tip)}</w:t></w:r></w:p>`,
        )
        .join("");

    const box = `<w:tbl><w:tblPr><w:tblW w:w="9360" w:type="dxa"/><w:tblBorders><w:top w:val="dashed" w:sz="8" w:space="0" w:color="007A58"/><w:bottom w:val="dashed" w:sz="8" w:space="0" w:color="007A58"/><w:left w:val="dashed" w:sz="8" w:space="0" w:color="007A58"/><w:right w:val="dashed" w:sz="8" w:space="0" w:color="007A58"/></w:tblBorders></w:tblPr><w:tblGrid><w:gridCol w:w="9360"/></w:tblGrid><w:tr><w:tc><w:tcPr><w:tcW w:w="9360" w:type="dxa"/><w:shd w:val="clear" w:color="auto" w:fill="F7FAF9"/><w:tcMar><w:top w:w="140" w:type="dxa"/><w:bottom w:w="140" w:type="dxa"/><w:left w:w="180" w:type="dxa"/><w:right w:w="180" w:type="dxa"/></w:tcMar></w:tcPr>${para(`[ ${boxHeader} — Click inside this box, delete guide text, and paste photo/screenshot ]`, { size: 20, bold: true, align: "center", color: "00664A", spaceAfter: 80 })}${para("How to capture this image cleanly:", { size: 19, bold: true, color: "17211D", spaceAfter: 40 })}${tipsXml}</w:tc></w:tr></w:tbl>`;

    return box + caption(figureCaption);
}

function tableBlock(tableCaption, headers, rows, colWidthsTwips) {
    const totalW = colWidthsTwips.reduce((a, b) => a + b, 0);
    const gridCols = colWidthsTwips.map((w) => `<w:gridCol w:w="${w}"/>`).join("");

    const makeRow = (cells, isHeader, rowIdx = 0) => {
        const bgFill = isHeader ? "E6F4EE" : rowIdx % 2 === 1 ? "F9FBFA" : "";
        const tds = cells
            .map((cell, i) => {
                const w = colWidthsTwips[i] ?? 1800;
                return `<w:tc><w:tcPr><w:tcW w:w="${w}" w:type="dxa"/>${bgFill ? `<w:shd w:val="clear" w:color="auto" w:fill="${bgFill}"/>` : ""}<w:tcMar><w:top w:w="65" w:type="dxa"/><w:bottom w:w="65" w:type="dxa"/><w:left w:w="90" w:type="dxa"/><w:right w:w="90" w:type="dxa"/></w:tcMar></w:tcPr><w:p><w:pPr><w:spacing w:before="0" w:after="0" w:line="230" w:lineRule="auto"/></w:pPr><w:r>${rPr({ size: 19, bold: isHeader })}<w:t xml:space="preserve">${esc(cell)}</w:t></w:r></w:p></w:tc>`;
            })
            .join("");
        return `<w:tr>${isHeader ? "<w:trPr><w:tblHeader/></w:trPr>" : ""}${tds}</w:tr>`;
    };

    const tbl = `<w:tbl><w:tblPr><w:tblW w:w="${totalW}" w:type="dxa"/><w:tblBorders><w:top w:val="single" w:sz="6" w:space="0" w:color="7A8B85"/><w:bottom w:val="single" w:sz="6" w:space="0" w:color="7A8B85"/><w:left w:val="single" w:sz="6" w:space="0" w:color="7A8B85"/><w:right w:val="single" w:sz="6" w:space="0" w:color="7A8B85"/><w:insideH w:val="single" w:sz="4" w:space="0" w:color="C5CFCC"/><w:insideV w:val="single" w:sz="4" w:space="0" w:color="C5CFCC"/></w:tblBorders></w:tblPr><w:tblGrid>${gridCols}</w:tblGrid>${makeRow(headers, true, 0)}${rows.map((r, idx) => makeRow(r, false, idx)).join("")}</w:tbl>`;

    return (
        para(tableCaption, { size: 20, bold: true, spaceBefore: 100, spaceAfter: 60 }) +
        tbl +
        para("", { spaceAfter: 80 })
    );
}

function imageParagraph(rId, docPrId, name, widthInches, heightInches) {
    const cx = Math.round(widthInches * 914400);
    const cy = Math.round(heightInches * 914400);
    return `<w:p><w:pPr><w:spacing w:before="80" w:after="40" w:line="240" w:lineRule="auto"/><w:jc w:val="center"/></w:pPr><w:r><w:drawing><wp:inline distT="0" distB="0" distL="0" distR="0" xmlns:wp="http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing"><wp:extent cx="${cx}" cy="${cy}"/><wp:docPr id="${docPrId}" name="${esc(name)}"/><a:graphic xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main"><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:pic xmlns:pic="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:nvPicPr><pic:cNvPr id="${docPrId}" name="${esc(name)}"/><pic:cNvPicPr/></pic:nvPicPr><pic:blipFill><a:blip r:embed="${rId}" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"/><a:stretch><a:fillRect/></a:stretch></pic:blipFill><pic:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="${cx}" cy="${cy}"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></pic:spPr></pic:pic></a:graphicData></a:graphic></wp:inline></w:drawing></w:r></w:p>`;
}

function buildBodyXml(hasSchematic, hasPcb) {
    const parts = [];

    // ========================================================
    // COVER / HEADER SUMMARY PAGE FOR CHAPTERS 4 - 10
    // ========================================================
    parts.push(
        para("Republic of the Philippines", { align: "center", spaceBefore: 360, spaceAfter: 40 }),
        para("PAMPANGA STATE UNIVERSITY", { size: 26, bold: true, align: "center", spaceAfter: 40 }),
        para("Villa de Bacolor, Pampanga", { align: "center", spaceAfter: 40 }),
        para("COLLEGE OF ENGINEERING AND ARCHITECTURE", { bold: true, align: "center", spaceAfter: 40 }),
        para("Department of Computer Engineering", { align: "center", spaceAfter: 600 }),

        para("SMARTGUARD: IoT-BASED SMART PLUG MONITORING AND PROTECTION SYSTEM", {
            size: 28,
            bold: true,
            align: "center",
            spaceAfter: 160,
        }),
        para("Technical Documentation — Chapters 4 through 10", {
            size: 24,
            bold: true,
            italic: true,
            align: "center",
            color: "00664A",
            spaceAfter: 120,
        }),
        para("Modular Socketed PCB Architecture (Arduino Pro Mini + ESP-01 + HLK-5M05 + AMS1117)", {
            italic: true,
            align: "center",
            spaceAfter: 480,
        }),

        para("Course: CpE 414 – Embedded Systems", { bold: true, align: "center", spaceAfter: 60 }),
        para("Instructor: Engr. Jhester John M. De Leon, CpE", { align: "center", spaceAfter: 360 }),

        para("Project Team:", { bold: true, align: "center", spaceAfter: 60 }),
        para("Aldhrey De Luna  •  Hannah Abesamis  •  Ivan Yalung  •  Louise Espiritu  •  Reymark Laxa", {
            align: "center",
            spaceAfter: 420,
        }),

        tableBlock(
            "Contents Included in This Document (Chapters 4 – 10)",
            ["Chapter", "Section Title", "Included Content & Photo/Screenshot Placeholders"],
            [
                ["Chapter 4", "Low-Power Implementation", "Dual-MCU sleep, disabled pins/peripherals, BOD-off Power-Down sleep, wake interrupts + 2 hardware photo boxes."],
                ["Chapter 5", "Hardware Setup Instructions", "Embedded Final Schematic & PCB, Soldered vs. Female-Header BOM, 6-step build & AC safety + 5 hardware photo boxes."],
                ["Chapter 6", "Web Interface Guide", "Next.js SSE architecture, AUTO/MAINTENANCE/SLEEP workflows, complete UI control table + 4 UI screenshot boxes."],
                ["Chapter 7", "Database", "3-tier Offline+Online architecture (LittleFS, JSON failover, Supabase Postgres), 11 tables, RLS + 2 DB screenshot boxes."],
                ["Chapter 8", "Additional Features", "Login (+2), AP/EEPROM (+5), PDF (+3), 16-cycle coherent DSP, trip-cause latching + 2 feature screenshot boxes."],
                ["Chapter 9", "Testing Documentation", "Real benchmark data (Laptop 100 W / Phone 7.6 W), 728 scheduled logs (~36.4 h), 428 sleep logs + 2 test photo boxes."],
                ["Chapter 10", "Code and Repository", "GitHub URL, OOP libraries, verified compiler metrics, full directory map, setup commands + 1 build screenshot box."],
            ],
            [1350, 2650, 5360],
        ),

        calloutBox(
            "How to Insert Your Hardware Photos & Screenshots Into This Word File",
            "Every dashed green box in Chapters 4 through 10 marks the exact spot for a hardware photograph or web screenshot, with step-by-step instructions on how to take a clean photo. After taking each picture, click inside the box in Microsoft Word, delete the instruction text, and press Ctrl+V (or Insert > Pictures). The numbered figure caption underneath is already formatted in Calisto MT 10 pt italic.",
        ),
    );

    // ========================================================
    // CHAPTER 4 – LOW-POWER IMPLEMENTATION
    // ========================================================
    parts.push(
        chapterTitle("Chapter 4 – Low-Power Implementation", true),

        sectionHeading("4.1 Dual-Controller Low-Power Architecture"),
        para(
            "SmartGuard separates real-time electrical sensing and protection from continuous Wi-Fi communication across two specialized controllers powered from a single isolated AC-DC rail (PS1: HLK-5M05 5 V / 1 A with C2 = 100 nF decoupling, stepping down via A1: AMS1117 3.3 V regulator for the wireless bridge):",
        ),
        bullet(
            "Arduino Pro Mini (U1, ATmega328P, 5 V / 16 MHz): ",
            "Chosen instead of an Arduino Uno or Nano because it omits a permanent USB-to-serial bridge IC, allowing the microcontroller rail to drop into microamp-level current consumption during SLEEP_MODE_PWR_DOWN.",
        ),
        bullet(
            "ESP-01 Wi-Fi Co-Processor (U2, ESP8266, 3.3 V): ",
            "Remains awake while the Pro Mini sleeps so the plug stays reachable over Wi-Fi, buffers offline telemetry in its 256 KB LittleFS flash partition, polls /api/device/<deviceCode>/pending-command, and wakes the Pro Mini via hardware interrupt when a remote command arrives.",
        ),

        sectionHeading("4.2 Disabling Unused Pins and On-Chip Peripherals"),
        para(
            "At the very start of setup(), disableUnusedPins() in SmartGuardProMini.ino eliminates floating CMOS input leakage and shuts down unused internal peripherals on the ATmega328P:",
        ),
        bullet(
            "Six Disabled Digital/Analog Pins (INPUT_PULLUP): ",
            "Unconnected pins A2, A3, A4, and A5—plus hardware UART pins D0 (RXI) and D1 (TXO) when PRO_MINI_SERIAL_DEBUG == 0 (production PCB with FTDI removed)—are pulled HIGH internally so CMOS input buffers never float near mid-rail.",
        ),
        bullet(
            "Analog Channel Digital Input Buffer Disable: ",
            "DIDR0 |= (1 << ADC0D) | (1 << ADC1D) disconnects the digital input buffers on A0 (ZMPT101B) and A1 (ACS712), preventing digital shoot-through current while 60 Hz AC sensor waveforms cross 2.5 V.",
        ),
        bullet(
            "Peripheral Clock Gating (<avr/power.h>): ",
            "ACSR |= (1 << ACD) disables the Analog Comparator (~70 uA saved), while power_usart0_disable(), power_twi_disable(), and power_spi_disable() turn off unused USART0, I2C/TWI, and SPI blocks.",
        ),
        bullet(
            "Dynamic ADC Shutdown Before Sleep: ",
            "ADCSRA &= ~(1 << ADEN) powers down the 10-bit ADC (~230 uA saved) inside enterPowerDownSleep() and re-enables it only during scheduled 3-minute sampling wakes or upon returning to AUTO mode.",
        ),
        codeBlock([
            "void disableUnusedPins() {",
            "  const uint8_t unusedPins[] = { A2, A3, A4, A5 };",
            "  for (uint8_t i = 0; i < sizeof(unusedPins); i++) {",
            "    pinMode(unusedPins[i], INPUT_PULLUP);",
            "  }",
            "#if PRO_MINI_SERIAL_DEBUG == 0",
            "  pinMode(0, INPUT_PULLUP);",
            "  pinMode(1, INPUT_PULLUP);",
            "  power_usart0_disable();",
            "#endif",
            "  DIDR0 |= (1 << ADC0D) | (1 << ADC1D); // Disable digital buffers on A0 & A1",
            "  ACSR  |= (1 << ACD);                  // Disable Analog Comparator",
            "  power_twi_disable();                  // Disable unused I2C/TWI",
            "  power_spi_disable();                  // Disable unused SPI",
            "}",
        ]),

        sectionHeading("4.3 Controlled Sensor Power Switching on the Modular PCB"),
        para(
            "The SmartGuardSensors OOP library implements powerOn() and powerOff() to cut quiescent current drawn by the sensing front end during MODE_SLEEP:",
        ),
        bullet(
            "Digital-Pin Sensor Gating: ",
            "Firmware supports individual digital-pin power control via D9 (PIN_PWR_DS18B20 + top of R4), D12 (PIN_PWR_ZMPT), and D13 (PIN_PWR_ACS), or a single shared high-side MOSFET on D9 when USE_SHARED_SENSOR_MOSFET == 1 (freeing D12/D13 as disabled INPUT_PULLUP pins).",
        ),
        bullet(
            "1-Wire Parasitic Current Prevention: ",
            "Before turning sensor power OFF, SmartGuardSensors::powerOff() switches D8 (PIN_DS18B20_DATA) to INPUT / LOW so current cannot leak through the 4.7 k-ohm pull-up (R4) into the DS18B20.",
        ),
        bullet(
            "Modular Female-Header Flexibility: ",
            "Because the final PCB mounts U1, J1 (ACS712), J2 (DS18B20), and J5 (ZMPT101B) in female pin headers, sensor VCC pins can either seat directly on the PCB 5 V bus shown in SmartGuard.kicad_sch or be jumpered to D9/D12/D13 without modifying PCB copper traces.",
        ),

        sectionHeading("4.4 Duty-Cycled SLEEP_MODE_PWR_DOWN with BOD Disabled & Interrupt Wake"),
        para(
            "When MODE_SLEEP is triggered (either via physical button SW1 or website SLEEP_CMD), enterPowerDownSleep() transmits the sleep-start notification to ESP-01 (25 ms UART flush, strictly <= 50 ms), powers down sensors, turns off the buzzer and all RGB LEDs, disables the ADC, clears external interrupt flags (EIFR), attaches LOW-level interrupt INT0 on D2, and executes the AVR timed Brown-Out Detector disable sequence:",
        ),
        codeBlock([
            "noInterrupts();",
            "if (!isrWdtTriggered) {",
            "  set_sleep_mode(SLEEP_MODE_PWR_DOWN);",
            "  sleep_enable();",
            "  sleep_bod_disable(); // Timed AVR sequence: MUST run immediately before sleep_cpu()",
            "  interrupts();",
            "  sleep_cpu();         // ATmega328P halts until INT0, PCINT2 (UART), or 8s WDT",
            "  sleep_disable();",
            "} else {",
            "  interrupts();",
            "}",
        ]),
        para("Three hardware interrupt sources cleanly wake the sleeping Pro Mini:", { spaceBefore: 60 }),
        bullet(
            "Local Pushbutton Interrupt (SW1 on D2 / INT0): ",
            "Hardware RC debounce capacitor C3 (100 nF across SW1) paired with firmware confirmSw1Low24ms() rejects 60 Hz AC/EMI noise pulses while waking reliably on a physical press.",
        ),
        bullet(
            "Remote Web Interrupt Wake (WAKE_CMD): ",
            "The awake ESP-01 receives WAKE_CMD, drives GPIO2 LOW for 46 ms (non-blocking) through a blocking diode to D2/INT0, and/or transmits $CMD,<id>,WAKE_CMD over UART to trigger SoftwareSerial PCINT2 (D10) wake.",
        ),
        bullet(
            "8-Second Watchdog Timer Scheduled Wake (ISR(WDT_vect)): ",
            "Configured in Interrupt-Only mode (WDIE=1, WDE=0). Every ~20 WDT ticks (~182 s = 3 minutes), the MCU wakes briefly (~1.7 s), samples sensors, transmits one scheduled log (isScheduledLog = true), and immediately re-enters SLEEP_MODE_PWR_DOWN.",
        ),

        tableBlock(
            "Table 4.1. SmartGuard Operating Power States and Active Subsystems",
            ["Operating State", "ATmega328P Core", "ADC & Peripherals", "LED & Buzzer", "ESP-01 Bridge", "Wake Trigger"],
            [
                ["AUTO (Active)", "16 MHz Active", "ADC ON; TWI/SPI/AC/USART0 OFF", "Green (or Alarm)", "Awake (AP+STA)", "Continuous"],
                ["MAINTENANCE", "16 MHz Active", "ADC ON; auto-trip paused", "Yellow / PWM test", "Awake ($CMD)", "Continuous"],
                ["SLEEP (Deep)", "PWR_DOWN (BOD OFF)", "ADC OFF (ADEN=0); sensors OFF", "All OFF (0%)", "Awake (polling)", "INT0 / PCINT2 / 8s WDT"],
                ["SLEEP 3-Min Tick", "Brief ~1.7 s wake", "ADC + sensors ON briefly", "All OFF", "Posts $TEL log", "Auto returns to PWR_DOWN"],
            ],
            [1400, 1550, 2050, 1300, 1460, 1600],
        ),

        photoPlaceholderBox(
            "Figure 4.1. Multimeter Current Comparison — SmartGuard Pro Mini in Active AUTO Mode vs. SLEEP_MODE_PWR_DOWN (BOD Disabled).",
            "HARDWARE PHOTO 4.1 — ACTIVE vs. SLEEP CURRENT MEASUREMENT",
            [
                "Unplug 220V AC mains completely and power the DC side safely from a 5 V bench supply or USB-5V adapter at J6.",
                "Set your digital multimeter to DC mA (200 mA range) and wire the probes in series with the Pro Mini 5 V VCC pin (easy to do because U1 sits in a modular female header—use a short male-to-female jumper on VCC).",
                "Take Photo A while SmartGuard is in AUTO mode (Green LED ON, multimeter showing active current ~15–25 mA).",
                "Press SW1 or click 'Put Microcontroller to Sleep' on /dashboard so all LEDs turn OFF, switch multimeter to a finer mA/uA range if needed, and take Photo B showing the sharp current drop in Power-Down sleep.",
                "Place Photo A (Active) and Photo B (Sleep) side by side in Word inside this box so the difference is unmistakable.",
            ],
        ),

        photoPlaceholderBox(
            "Figure 4.2. Close-Up of Hardware Interrupt Switch (SW1) with Soldered C3 (100 nF) Debounce Capacitor and Modular U1/U2 Low-Power Layout.",
            "HARDWARE PHOTO 4.2 — SW1 INTERRUPT, C3 DEBOUNCE & LOW-POWER CIRCUIT CLOSE-UP",
            [
                "Take a sharp, well-lit close-up photo angled at ~30 degrees over the right-hand DC REGION (5V) of the PCB.",
                "Ensure SW1 (tactile mode/wake switch), soldered capacitor C3 (100 nF next to SW1), Pro Mini D2/D10/D11 pins, and ESP-01 U2 socket are clearly in focus.",
                "Avoid phone camera flash glare on glossy solder joints—use bright indirect room or daylight.",
            ],
        ),
    );

    // ========================================================
    // CHAPTER 5 – HARDWARE SETUP INSTRUCTIONS
    // ========================================================
    parts.push(
        chapterTitle("Chapter 5 – Hardware Setup Instructions", true),

        sectionHeading("5.1 Final Schematic and Modular PCB Architecture"),
        para(
            "The finalized SmartGuard hardware is engineered around a modular, single-sided-friendly PCB layout. Every passive component (resistors R1–R10, decoupling capacitor C2, debounce capacitor C3, wire jumper links R), the tactile switch (SW1), the status LED (D1), and all high-voltage AC terminal blocks are permanently soldered to the PCB. Every active board and module—Arduino Pro Mini (U1), ESP-01 (U2), HLK-5M05 AC-DC converter (PS1), AMS1117 3.3 V regulator (A1), and all sensor/actuator breakout modules (J1–J5)—plugs into female pin header sockets.",
        ),
    );

    if (hasSchematic) {
        parts.push(
            imageParagraph("rIdImg1", 101, "SmartGuard Final KiCad Schematic", 6.3, 4.31),
            caption("Figure 5.1. Final SmartGuard KiCad Schematic Diagram (SmartGuard.kicad_sch) showing isolated AC path, HLK-5M05 (PS1), AMS1117 (A1), R9/R10 level divider, SW1/C3 debounce, and modular sockets."),
        );
    }
    if (hasPcb) {
        parts.push(
            imageParagraph("rIdImg2", 102, "SmartGuard Final PCB Layout", 6.3, 3.95),
            caption("Figure 5.2. Final SmartGuard PCB Layout highlighting physical separation between the thick-trace High-Voltage AC Region (left) and the low-voltage DC REGION (5V) (right)."),
        );
    }

    parts.push(
        subHeading("Why Modular Female Pin Headers Are Used on the Final PCB"),
        bullet("Zero Soldering Heat Damage: ", "Sensitive ICs (ATmega328P, ESP8266, Hall-effect ACS712, op-amp ZMPT101B, AMS1117, HLK-5M05) are never exposed directly to soldering iron heat."),
        bullet("Effortless Off-Board Flashing: ", "Both U1 (Pro Mini) and U2 (ESP-01) unplug straight out of their female sockets for safe 5 V FTDI / 3.3 V USB-TTL programming with zero UART bus conflict."),
        bullet("Fast Troubleshooting & Replacement: ", "Any individual sensor or power module can be bench-tested or swapped in seconds without desoldering copper pads."),

        sectionHeading("5.2 Bill of Assembly: Soldered Passives vs. Socketed Modular Boards"),
        tableBlock(
            "Table 5.1. Final PCB Component Mounting Guide (Permanently Soldered vs. Modular Female Pin Headers)",
            ["Mounting Method", "RefDes", "Component & Value / Rating", "Circuit Function"],
            [
                ["Soldered Passive", "R1, R2, R3", "300 ohm (1/4 W resistors)", "Current-limiting resistors for D1 status LED (D7, D6, D5)"],
                ["Soldered Passive", "R4", "4.7 k-ohm (1/4 W resistor)", "1-Wire data pull-up resistor for J2 DS18B20 (D8)"],
                ["Soldered Passive", "R5, R6, R7, R8", "10 k-ohm (1/4 W resistors)", "ESP-01 3.3 V boot/enable pull-ups (CH_PD, GPIO0, GPIO2, RST)"],
                ["Soldered Passive", "R9, R10", "1 k-ohm & 2 k-ohm (1/4 W)", "5 V -> 3.33 V UART RX voltage divider (Pro Mini D11 -> ESP URXD)"],
                ["Soldered Passive", "C2", "100 nF ceramic capacitor", "5 V rail decoupling capacitor across HLK-5M05 output"],
                ["Soldered Passive", "C3", "100 nF ceramic capacitor", "Hardware RC debounce & EMI filter across SW1 (D2 to GND)"],
                ["Soldered Hardware", "SW1, D1, R links", "Pushbutton, LED_KRBG, top jumpers", "Mode/wake switch, status LED, single-sided copper bridge links"],
                ["Soldered Terminals", "J7–J10, J4_4, J5_5, J1_1", "250 VAC screw terminal blocks", "AC Live/Neutral input, relay/ZMPT/ACS AC loops, output socket"],
                ["Female Pin Socket", "U1", "Arduino Pro Mini (5 V / 16 MHz)", "Main ATmega328P controller in dual 1x12 female headers"],
                ["Female Pin Socket", "U2", "ESP-01v090 (ESP8266, 3.3 V)", "Wi-Fi bridge in 2x4 female socket (removable for flashing)"],
                ["Female Pin Socket", "PS1", "HLK-5M05 (230 VAC -> 5 VDC/1 A)", "Isolated AC-DC module mounted via female receptacle pins"],
                ["Female Pin Socket", "A1", "AMS1117-3.3 Regulator Module", "Steps 5 V down to 3.3 V for U2 ESP-01 via female pin headers"],
                ["Female Pin Sockets", "J1, J2, J3, J4, J5, J6", "ACS712, DS18B20, Buzzer, Relay, ZMPT101B, 5V Test", "Grouped low-voltage sensor, actuator, and power test headers"],
            ],
            [1550, 1500, 2650, 3660],
        ),

        calloutBox(
            "CRITICAL HIGH-VOLTAGE SAFETY WARNING",
            "NEVER connect 220–240 VAC mains while soldering, inserting or removing modular boards from female headers, or probing near the left AC region of the PCB. Complete Steps 1 through 4 completely unpowered (or using an isolated 5 V DC bench supply at J6) before ever energizing mains AC.",
            "B91C1C",
            "FEF2F2",
            "991B1B",
        ),

        sectionHeading("5.3 Step-by-Step Hardware Assembly and Commissioning"),
        numberedStep("Step 1.", "Bare PCB & Isolation Inspection: ", "Inspect the etched/fabricated PCB under bright light for hairline solder bridges or copper whiskers—especially along the vertical yellow isolation boundary separating the thick left-side AC traces from the right-side DC REGION (5V). Verify infinite resistance (OL) with a multimeter between J7/J8 (AC input) and J6 (DC 5V/GND)."),
        numberedStep("Step 2.", "Solder Permanent Passives, Jumpers, Terminals & Female Headers: ", "Solder low-profile parts first: top-side jumper links (R), resistors R1–R10 (verify R9 = 1 k-ohm series and R10 = 2 k-ohm to GND before soldering), capacitors C2 and C3 (100 nF each), tactile switch SW1, and LED D1 (common cathode Pin 1 to GND). Next, solder all female pin header strips for U1, U2 (2x4), PS1, A1, and J1–J6 (insert a spare male header strip while soldering so sockets stay straight), followed by the AC screw terminal blocks (J7, J8, J9, J10, J4_4, J5_5, J1_1)."),
        numberedStep("Step 3.", "DC Power Rail Verification (With U1 & U2 Removed): ", "Leave Arduino Pro Mini (U1) and ESP-01 (U2) UNPLUGGED. Seat A1 (AMS1117) and apply 5.0 V at J6 (or carefully energize PS1 HLK-5M05 inside an insulated jig). Confirm with a multimeter: J6 reads 4.85–5.15 V DC; U2 Pin 7 (VCC) reads 3.25–3.35 V DC; U2 Pins 3 (CH_PD), 4 (GPIO2), 5 (RST), and 6 (GPIO0) all measure ~3.3 V via R5–R8; and applying 5 V temporarily to U1 D11 produces ~3.33 V at U2 Pin 8 (URXD)."),
        numberedStep("Step 4.", "Off-Board Firmware Flashing (Pro Mini & ESP-01): ", "Keep both MCUs out of the PCB. Flash SmartGuardProMini.ino to the Pro Mini via a 5 V FTDI adapter (Board: Arduino Pro or Pro Mini, Processor: ATmega328P 5V 16 MHz, with OneWire, DallasTemperature, SmartGuardSensors, and SmartGuardComm libraries installed). Flash SmartGuardESP01.ino to the ESP-01 via a 3.3 V USB-TTL programmer with GPIO0 tied to GND during boot (Board: Generic ESP8266 Module, Flash Size: 1MB FS:256KB), then release GPIO0 from GND."),
        numberedStep("Step 5.", "Seat Modular Boards & Wire AC Mains Terminals: ", "Disconnect all power. Seat U1 (Pro Mini), U2 (ESP-01), PS1 (HLK-5M05), A1 (AMS1117), and plug modular sensors/actuators into J1 (ACS712), J2 (DS18B20), J3 (Buzzer), J4 (Relay), and J5 (ZMPT101B), verifying VCC/SIG/GND orientation on every pin. Using 16–18 AWG insulated wire on the left AC region, route AC Live -> J8 -> PS1 (AC/L) & J4_4 Relay COM -> Relay NO -> J5_5 (ZMPT101B Live) & inline through J1_1 (ACS712 IP+/IP-) -> J10 (Live Socket). Route AC Neutral -> J7 -> PS1 (AC/N), J5_5 (ZMPT101B Neutral), and J9 (Neutral Socket)."),
        numberedStep("Step 6.", "Enclosure Assembly & SoftAP Wi-Fi Provisioning: ", "Secure the PCB inside an insulated non-conductive enclosure with strain-relieved AC input/outlet cords. Power on: 3 startup chirps and an R-Y-G LED flash confirm normal boot. Connect a phone/PC to Wi-Fi 'SmartGuard-Setup' (password: smartguard), open http://192.168.4.1, enter STA Wi-Fi SSID/password, server URL, Device Code (SG-458357), Bearer API token (sgd_...), thresholds (OV=250 V, UV=210 V, OC=10 A, OT=60 C), and 180 s log interval, then click Save to EEPROM & Reconnect."),

        sectionHeading("5.4 Microcontroller Pin Assignment Reference"),
        tableBlock(
            "Table 5.2. Arduino Pro Mini (U1) Pin Mapping Matched to Final Schematic (SmartGuard.kicad_sch)",
            ["Pro Mini Pin", "Header", "Schematic Net", "Connected Hardware Module / Role"],
            [
                ["A0", "JP6.8", "A0", "J5 ZMPT101B analog AC voltage output (DIDR0 digital buffer off)"],
                ["A1", "JP6.7", "A1", "J1 ACS712-20A analog AC current output (DIDR0 digital buffer off)"],
                ["D2 (INT0)", "JP7.8", "D2", "SW1 mode/wake pushbutton + C3 (100 nF) hardware debounce to GND"],
                ["D3", "JP7.7", "D3", "J4 5 V Relay signal (Active-LOW switches J4_4 AC live line)"],
                ["D4", "JP7.6", "D4", "J3 Active Buzzer signal (Active-LOW warning/trip alarm)"],
                ["D5 / D6 / D7", "JP7.5–3", "D5, D6, D7", "R3/R2/R1 (300 ohm) -> D1 status LED (PWM dimming on D5/D6)"],
                ["D8", "JP7.2", "D8", "J2 DS18B20 1-Wire temperature data + R4 (4.7 k-ohm) pull-up"],
                ["D10", "JP6.12", "ESP_TX", "SoftwareSerial RX (9600 baud) <- U2 ESP-01 Pin 1 (UTXD)"],
                ["D11", "JP6.11", "ESP-RX", "SoftwareSerial TX (9600 baud) -> R9 (1K) / R10 (2K) -> U2 URXD"],
                ["D9, D12, D13", "JP7.1, 6.10, 6.9", "Sensor PWR", "Digital sensor power control pins (DS18B20, ZMPT101B, ACS712)"],
                ["D0, D1, A2–A5", "Unused", "Disabled", "Configured INPUT_PULLUP + USART0/TWI/SPI off for low power"],
            ],
            [1400, 1200, 1500, 5260],
        ),

        photoPlaceholderBox(
            "Figure 5.3. Bare Soldered PCB Showing Permanent Passives (R1–R10, C2–C3), AC Screw Terminals, and Empty Modular Female Pin Header Sockets.",
            "HARDWARE PHOTO 5.3 — BARE PCB WITH SOLDERED PASSIVES & FEMALE HEADERS",
            [
                "Take this photo BEFORE seating the Pro Mini, ESP-01, HLK-5M05, AMS1117, and sensor modules into the PCB.",
                "Place the PCB flat on a clean white/light-gray desk under even overhead light (no harsh shadows) and shoot straight down (90 degrees).",
                "Make sure all soldered resistors (R1–R10), capacitors (C2, C3), empty female pin headers, and the left-side AC terminal blocks are clearly visible.",
                "Optional: Place a small ruler or label card next to the board to show physical scale.",
            ],
        ),

        photoPlaceholderBox(
            "Figure 5.4. Off-Board Firmware Programming Setup — Arduino Pro Mini (5 V FTDI) and ESP-01 (3.3 V USB-TTL Programmer).",
            "HARDWARE PHOTO 5.4 — OFF-BOARD PROGRAMMING OF MODULAR MCUs",
            [
                "Photograph the Arduino Pro Mini connected to your 5 V FTDI adapter and/or the ESP-01 seated in its 3.3 V USB-TTL programmer next to your laptop showing Arduino IDE.",
                "This directly demonstrates the main advantage of your modular female-header PCB design: both microcontrollers unplug cleanly for safe flashing.",
            ],
        ),

        photoPlaceholderBox(
            "Figure 5.5. Multimeter Pre-Power Rail Verification Confirming 5.0 V DC (HLK-5M05 / J6) and 3.3 V DC (AMS1117 / ESP-01 Socket).",
            "HARDWARE PHOTO 5.5 — POWER RAIL VOLTAGE CHECK (5.0 V & 3.3 V)",
            [
                "Keep the multimeter screen clearly readable in the foreground while probing J6 (5.0 V) or AMS1117 OUT+ / U2 Pin 7 (3.3 V).",
                "A clean 3.30 V reading on the meter proves the AMS1117 rail is safe before seating the ESP-01.",
            ],
        ),

        photoPlaceholderBox(
            "Figure 5.6. Fully Populated Modular SmartGuard PCB with All Plug-In Boards and Sensor Modules Seated in Female Headers.",
            "HARDWARE PHOTO 5.6 — FULLY POPULATED MODULAR PCB (TOP-DOWN & 45-DEGREE VIEW)",
            [
                "Seat Arduino Pro Mini (U1), ESP-01 (U2), HLK-5M05 (PS1), AMS1117 (A1), ZMPT101B (J5), ACS712 (J1), DS18B20 (J2), Relay (J4), and Buzzer (J3) cleanly into their female pin headers.",
                "Take a sharp top-down photo showing neat cable routing and clear separation between the AC terminal wires (left) and DC boards (right).",
                "In Word, you can add simple arrows/callouts labeling U1 Pro Mini, U2 ESP-01, PS1 HLK-5M05, A1 AMS1117, J1 ACS712, J2 DS18B20, J4 Relay, and J5 ZMPT101B.",
            ],
        ),

        photoPlaceholderBox(
            "Figure 5.7. Final Enclosed SmartGuard Smart Plug Prototype Ready for Live AC Load Testing.",
            "HARDWARE PHOTO 5.7 — FINAL ENCLOSED PROTOTYPE (EXTERIOR + OUTLET SOCKET)",
            [
                "Photograph the finished SmartGuard unit inside its enclosure showing the AC plug input cord, protected appliance outlet socket, external status LED (glowing Green), and accessible mode switch SW1.",
                "Capture from a clean 3/4 isometric angle on a tidy workbench.",
            ],
        ),
    );

    // ========================================================
    // CHAPTER 6 – WEB INTERFACE GUIDE
    // ========================================================
    parts.push(
        chapterTitle("Chapter 6 – Web Interface Guide", true),

        sectionHeading("6.1 Web Architecture and Real-Time Display Pipeline"),
        para(
            "SmartGuard's web application is built with Next.js 16.3.4 (App Router), React 19, Tailwind CSS v4, and Recharts. To eliminate database round-trip delay, incoming ESP-01 telemetry hits /api/device/[deviceCode]/telemetry and immediately pushes values into an in-memory Server-Sent Events (SSE) bus (lib/live-telemetry-store.ts -> /api/devices/[deviceId]/stream) in under 1 ms while persisting to Supabase PostgreSQL asynchronously in the background.",
        ),

        sectionHeading("6.2 Operating Mode Workflows"),
        bullet(
            "AUTO Mode (Default): ",
            "Runs continuous autonomous protection on the Pro Mini. Displays live Voltage, Current, Real Power, Temperature, and Energy cards, output device status pills, automated Smart Recommendations, real-time charts, and 3–5 minute database logs. When a protection trip occurs, a red Protection Trip banner displays the exact triggering values with a one-click Reset Trip button (which re-closes the relay and waits 5 s for AC stabilization).",
        ),
        bullet(
            "MAINTENANCE Mode (Diagnostics & Actuator Test): ",
            "Pauses automatic protection trips and 3-minute scheduled logging so operators can verify hardware safely. Features On-Demand Sensor Check (Read Sensors Now -> READ_SENSORS) plus direct test buttons for the Relay (ON/OFF/Reset), Buzzer (3x Beep/ON/OFF), and RGB LED (Red/Green/Yellow/Blue/OFF + 0–100% PWM brightness slider).",
        ),
        bullet(
            "SLEEP Mode (Low-Power Control & Logging): ",
            "Shows live Awake / Asleep status, last state-change timestamp, elapsed sleep timer, Put Microcontroller to Sleep (SLEEP_CMD), Wake Microcontroller (WAKE_CMD), and the database-backed Sleep Session Log Table (start time, wake time, duration, trigger source, and wake interrupt source).",
        ),

        sectionHeading("6.3 Complete Page-by-Page Interface Reference"),
        tableBlock(
            "Table 6.1. SmartGuard Web Application Routes, Displays, and Interactive Controls",
            ["Route / Page", "Controls & Displays", "Function & Behavior"],
            [
                ["/login, /signup, /forgot-password, /update-password", "Email/Password Forms, Reset Links", "Supabase authentication with Next.js proxy.ts route protection redirecting unauthenticated users."],
                ["Sidebar Navigation", "Dashboard, Devices, Inbox, Monitoring, Alerts, History, Testing, Commands, Profile, Settings, Logout", "Switches views across the app; displays unread Alerts & Inbox badge counts; ends session cleanly."],
                ["/dashboard (Header & KPIs)", "Active Device Selector, Refresh Button, SSE/Realtime Badge, Trip Banner & Reset Trip", "Selects hardware unit (SG-458357), displays live sensor cards (V, A, W, C, Wh) with 30s health watchdog, and resets trips."],
                ["/dashboard (Mode Control Hub)", "AUTO / MAINTENANCE / SLEEP Tabs, Output Strip, Dual-DB Sync Bar, Smart Recommendations, 3m/4m/5m Log Controls, Export PDF", "Controls MCU modes, displays live Relay/Buzzer/LED/Sensor Power states, tests actuators, runs offline failover sync, and exports PDF reports."],
                ["/monitoring", "Multi-Device Selector, Live Cards, Comparative Trend Charts", "Side-by-side real-time telemetry comparison across multiple paired SmartGuard plugs."],
                ["/history", "Device & Range Filters (24h/7d/30d/All), Trend Chart, Telemetry & Sleep Tables, Export PDF / CSV", "Audits historical database rows (preserving initial trip-cause snapshots) and downloads CSV or multi-page PDF reports."],
                ["/testing", "36-Hour Progress Bar, Online-First Device Dropdown, Live Timer, Manual Entry Form, Export PDF", "Tracks multi-session 36-hour runs toward verification and exports session-scoped 3-minute PDF logs."],
                ["/alerts & /commands", "Severity Filters, Acknowledge Alert Button, Quick Controls, Command Audit Table", "Reviews WARNING/CRITICAL incidents and audits PENDING -> ACKNOWLEDGED/REJECTED hardware commands."],
                ["/devices & /inbox", "6-Digit Device Pairing, Appliance Image Selector, Share/Invite Member, Role Controls", "Pairs new hardware units, sets custom appliance icons, and manages Primary Owner / Owner / Viewer sharing."],
                ["/profile & /settings", "Profile Name, Avatar Upload, Light/Dark Glass Theme Toggle", "Updates account identity and toggles light/dark interface styling."],
            ],
            [2000, 3100, 4260],
        ),

        photoPlaceholderBox(
            "Figure 6.1. SmartGuard Login Screen (/login) and Main Live Dashboard (/dashboard) in AUTO Mode Showing Live Calibrated Readings.",
            "SCREENSHOT 6.1 — LOGIN PAGE & LIVE DASHBOARD (AUTO MODE)",
            [
                "Open http://localhost:3000/dashboard (or http://smartguard.xzynetic.engineer/dashboard) in Chrome/Edge at 100% zoom (1280x720 or 1920x1080 window).",
                "Wait until SG-458357 shows Online + Green AUTO badge with live Voltage, Current, Power, and Temperature values updating.",
                "Press Win + Shift + S (Snipping Tool) to capture the full Dashboard cards + Mode Control Hub (and optionally a smaller inset of /login).",
            ],
        ),

        photoPlaceholderBox(
            "Figure 6.2. MAINTENANCE Mode Control Panel Showing On-Demand Sensor Check (OK Badges) and Individual Actuator Controls.",
            "SCREENSHOT 6.2 — MAINTENANCE MODE DIAGNOSTICS & ACTUATOR TESTS",
            [
                "On /dashboard, click the MAINTENANCE tab and click 'Enter MAINTENANCE Mode', then press 'Read Sensors Now'.",
                "Once all four Sensor Check rows display live readings with OK status badges alongside Relay, Buzzer, and RGB LED PWM controls, capture the panel with Win + Shift + S.",
            ],
        ),

        photoPlaceholderBox(
            "Figure 6.3. SLEEP Mode Panel Showing Microcontroller Sleep Status, Remote Wake Button, and Database Sleep Session Logs.",
            "SCREENSHOT 6.3 — SLEEP MODE PANEL & SLEEP LOG TABLE",
            [
                "Click the SLEEP tab on /dashboard (either while sleeping or right after waking so the Sleep Session Log Table clearly shows your 13h 21m sleep session and button-wake records).",
                "Capture the Awake/Asleep card, Put to Sleep / Wake Microcontroller buttons, and the Sleep Session Log rows.",
            ],
        ),

        photoPlaceholderBox(
            "Figure 6.4. Historical Telemetry Analytics (/history) and 36-Hour Endurance & Runtime Logs Tracker (/testing).",
            "SCREENSHOT 6.4 — HISTORY CHARTS & 36-HOUR TESTING PAGE",
            [
                "Take a clean screenshot of /history (showing the voltage/power trend graph and Export PDF/CSV buttons) and /testing (showing the 36-hour progress bar, SG-458357 Online selector, and recorded sessions table).",
            ],
        ),
    );

    // ========================================================
    // CHAPTER 7 – DATABASE
    // ========================================================
    parts.push(
        chapterTitle("Chapter 7 – Database", true),

        sectionHeading("7.1 Three-Tier Resilient Database Architecture"),
        para(
            "SmartGuard guarantees zero loss of electrical logs or sleep events during Wi-Fi outages or cloud disruptions through a three-tier Offline + Online Database Pipeline:",
        ),
        numberedStep(
            "Tier 1 — ",
            "Hardware Offline Flash Buffer (ESP-01 256 KB LittleFS — No SD Card Needed): ",
            "Using the ESP-01's built-in 1 MB SPI Flash partitioned as 1MB (FS:256KB), /offline_tel.jsonl buffers up to 750 scheduled 3–5 minute telemetry rows (37.5 hours of continuous outages) and /offline_slp.jsonl buffers up to 100 sleep/wake transitions. Each entry stores local millis() queue uptime so on Wi-Fi recovery the ESP-01 injects exact ageSeconds and batch-uploads everything to reconstruct true historical timestamps.",
        ),
        numberedStep(
            "Tier 2 — ",
            "Server Local Failover Database (data/smartguard-offline-db.json via lib/offline-db.ts): ",
            "An atomic write-ahead local store holding up to 50,000 telemetry rows (>100 days at 3-minute logging), 5,000 sleep logs, 5,000 alerts, testing sessions, and cached SHA-256 device token hashes. If Supabase is unreachable, device ingestion APIs respond with HTTP 202 Accepted, store locally (synced = false), and transparently merge online and local records for the dashboard.",
        ),
        numberedStep(
            "Tier 3 — ",
            "Online Cloud Database (Supabase PostgreSQL + Realtime + RLS): ",
            "Primary multi-user relational database updated via asynchronous display-first write-behind from /api/device/[deviceCode]/telemetry. Every record carries a unique client_record_id enforced by non-partial PostgreSQL UNIQUE indexes so retried offline sync batches never produce duplicates.",
        ),

        sectionHeading("7.2 Relational Schema and Table Dictionary"),
        tableBlock(
            "Table 7.1. SmartGuard Supabase PostgreSQL Database Schema (schema.sql, device-access-v2.sql, modes-and-sleep-v3.sql)",
            ["Table Name", "Primary Key", "Key Fields & Constraints", "System Purpose"],
            [
                ["public.profiles", "id (uuid)", "full_name, avatar_path, role (admin/user)", "Authenticated user profile metadata linked 1:1 to auth.users."],
                ["public.devices", "id (uuid)", "device_code, pairing_id, operating_mode, is_sleeping, relay_on, buzzer_on, led_state, led_brightness, sensors_powered, log_interval_s (180–300), safety_state, trip_reason, last_seen", "Authoritative state and configuration of each SmartGuard hardware unit."],
                ["public.user_devices", "(user_id, device_id)", "access_role (owner/viewer), is_primary_owner", "Multi-user RBAC ownership and device sharing junction table."],
                ["public.device_api_credentials", "device_id (uuid)", "token_hash (SHA-256 unique), is_active, last_used_at", "Hardware Bearer token authentication (revoked from anon/authenticated)."],
                ["public.telemetry", "id (bigint)", "device_id, ts, voltage_v, current_a, power_w, temp_c, energy_wh, relay_on, buzzer_on, led_state, operating_mode, safety_state, is_scheduled_log, sync_source, client_record_id (unique)", "Time-series live (~3.5 s) and 3-minute scheduled sensor readings with trip-cause preservation."],
                ["public.sleep_logs", "id (uuid)", "device_id, started_at, woke_at, duration_s, trigger_source, wake_source, status, sync_source, client_record_id (unique)", "Complete audit trail of every ATmega328P Power-Down sleep session."],
                ["public.commands", "id (uuid)", "device_id, user_id, command (18 allowed types), value, status, delivered_at, executed_at, hardware_message, ack_payload (jsonb)", "Bidirectional remote command queue and hardware ACK payload archive."],
                ["public.alerts", "id (bigint)", "device_id, ts, severity (INFO/WARNING/CRITICAL), alert_type, message, acknowledged_by, acknowledged_at, client_record_id", "Threshold warning and critical protection trip incident log."],
                ["public.testing_sessions", "id (uuid)", "device_id, user_id, started_at, ended_at, duration_minutes, log_interval_min (3–5), notes, status, client_record_id", "Multi-session 36-hour endurance testing schedule and duration log."],
                ["public.device_invitations & inbox_messages", "id (uuid)", "Inviter/invitee user IDs, status, read flags, notification body", "Device sharing invitation workflow and user inbox notifications."],
            ],
            [1800, 1250, 3410, 2900],
        ),

        sectionHeading("7.3 Security, Indexing, and Automatic Cloud Sync"),
        bullet("Row-Level Security (RLS): ", "All user-facing tables enforce PostgreSQL RLS policies verifying auth.uid() membership in public.user_devices so users can only view or control their assigned hardware units."),
        bullet("SHA-256 Hardware Bearer Auth: ", "ESP-01 transmits Authorization: Bearer sgd_... verified by lib/device-auth.ts against SHA-256 hashes in device_api_credentials (with offline cache fallback)."),
        bullet("Performance Indexes: ", "Composite indexes idx_telemetry_device_ts (device_id, ts desc), idx_telemetry_device_scheduled_ts (device_id, is_scheduled_log, ts desc), and idx_sleep_logs_device_started keep history and PDF exports fast even past 22,000+ rows."),
        bullet("Automatic Synchronization (/api/sync): ", "Triggered automatically on ESP-01 15-second LittleFS flushes, browser online events, dashboard polls, or clicking Sync Now."),

        photoPlaceholderBox(
            "Figure 7.1. Supabase Studio Database Schema Visualizer (ER Diagram) and Live Table Editor Showing Stored Telemetry & Sleep Logs.",
            "SCREENSHOT 7.1 — SUPABASE SCHEMA VISUALIZER & TABLE EDITOR",
            [
                "Log in to your Supabase Dashboard -> Database -> Schema Visualizer, zoom so all tables (devices, telemetry, sleep_logs, commands, alerts, testing_sessions) fit cleanly, and capture with Win + Shift + S.",
                "Optionally include a second crop from Table Editor -> telemetry filtered by is_scheduled_log = true to prove real 3-minute cloud records.",
            ],
        ),

        photoPlaceholderBox(
            "Figure 7.2. Dual-Database Failover & Automatic Cloud Synchronization Status Bar on SmartGuard Dashboard.",
            "SCREENSHOT 7.2 — DUAL-DB OFFLINE FAILOVER & SYNC VERIFICATION",
            [
                "On /dashboard, scroll to the Dual-DB Sync Bar showing Online DB status, Local Offline DB record count, and the 'Test Offline Failover' / 'Sync Now' controls.",
                "For full failover proof: click 'Test Offline Failover', let 1–2 readings buffer locally (Pending Sync > 0), capture screenshot A, then turn failover off and click 'Sync Now' showing Pending Sync = 0.",
            ],
        ),
    );

    // ========================================================
    // CHAPTER 8 – ADDITIONAL FEATURES
    // ========================================================
    parts.push(
        chapterTitle("Chapter 8 – Additional Features", true),

        para(
            "Beyond core electrical protection, low-power sleep, and dual-database logging, SmartGuard incorporates extra-credit engineering features and advanced embedded signal processing summarized in Table 8.1.",
        ),

        tableBlock(
            "Table 8.1. Implemented Extra-Credit and Value-Added System Features",
            ["#", "Feature", "Rubric Alignment", "Technical Implementation & Operational Value"],
            [
                ["1", "Authentication & Protected Routes", "Login Page (+2)", "Supabase email/password Login (/login), Signup (/signup), Forgot/Update Password, and Next.js proxy.ts route guard."],
                ["2", "ESP-01 SoftAP Portal + Dual EEPROM Sync", "EEPROM + AP Web (+5)", "Concurrent WIFI_AP_STA hosts 'SmartGuard-Setup' (http://192.168.4.1). Edits Wi-Fi SSID/pass, Server URL, Device Code, Bearer Token, trip thresholds (OV/UV/OC/OT), and log interval (180–300 s); persists in ESP8266 EEPROM and pushes $CFG frames to Pro Mini EEPROM (magic 0x53473336UL)."],
                ["3", "Zero-Dependency Multi-Page PDF 1.4 Export", "PDF Log Generation (+3)", "Pure-TypeScript PDF generator (lib/pdf-report.ts) available on Dashboard, History, and /testing (strictly scoped to recorded testing sessions on /testing)."],
                ["4", "16-Cycle Coherent RMS & True Real Power DSP", "Signal Processing", "SmartGuardSensors phase-locks 2 voltage cycles + 16 current cycles (48 ADC reads/bin) to A0 zero-crossing, cutting wideband noise ~4x (7.2 -> ~2.2 mV) so 67 mA / 7.6 W phone chargers register accurately and computing True Real Power P = |(1/32) * sum(v_ac * i_ac)|."],
                ["5", "Pre-Cutoff Trip-Cause Snapshot Latching", "Safety Diagnostics", "Latches tripCauseReadings before opening the relay on SAFETY_TRIPPED so /history, /alerts, and the Dashboard banner record the exact fault values instead of 0 V / 0 A / 0 W."],
                ["6", "Display-First SSE & Command Piggybacking", "Low-Latency IoT", "Streams live readings to browsers in <1 ms via SSE (/api/devices/[id]/stream) while returning pending commands inside POST /telemetry HTTP 200 replies."],
                ["7", "36h Endurance Tracker, RBAC Sharing & PWA", "Proposed Features", "Online-first /testing tracker, 6-digit device pairing (/devices), Owner/Viewer invitations (/inbox), live multi-device compare (/monitoring), PWA (public/sw.js), and Light/Dark glass UI (/settings)."],
            ],
            [450, 2000, 1650, 5260],
        ),

        photoPlaceholderBox(
            "Figure 8.1. ESP-01 SoftAP Web Configuration Portal (Wi-Fi 'SmartGuard-Setup' -> http://192.168.4.1) Showing Live Status Badge and EEPROM Form.",
            "SCREENSHOT 8.1 — ESP-01 AP/EEPROM WEB PORTAL (http://192.168.4.1)",
            [
                "Connect your smartphone or laptop to Wi-Fi network 'SmartGuard-Setup' (password: smartguard) while SmartGuard is powered on.",
                "Open http://192.168.4.1 in your browser so the top green status badge (Wi-Fi STA IP, Website ONLINE HTTP 200, Arduino UART frame count, Flash Queue) and all EEPROM threshold/credential inputs are clearly visible.",
                "Capture the full portal card and paste it inside this box.",
            ],
        ),

        photoPlaceholderBox(
            "Figure 8.2. Sample Page of SmartGuard Auto-Generated Multi-Page PDF Report (Exported from lib/pdf-report.ts).",
            "SCREENSHOT 8.2 — GENERATED PDF LOG REPORT PREVIEW",
            [
                "Click 'Export PDF Report' on /dashboard, /history, or /testing and open the downloaded .pdf file in Chrome/Edge or Adobe Reader.",
                "Capture Page 1 showing the green 'SMARTGUARD SYSTEM REPORT' header banner, KPI summary strip, and formatted telemetry/sleep log table.",
            ],
        ),
    );

    // ========================================================
    // CHAPTER 9 – TESTING DOCUMENTATION
    // ========================================================
    parts.push(
        chapterTitle("Chapter 9 – Testing Documentation", true),

        sectionHeading("9.1 Sensor Calibration vs. Calibrated Reference Meter"),
        para(
            "Production unit SG-458357 ('SmartGuard Plug') was benchmarked against a calibrated reference electrical meter across no-load, low-power non-PFC SMPS (phone charger), and active-PFC medium load (laptop charger) conditions. Table 9.1 documents the pre-calibration baseline (SG35) alongside the calibrated 16-cycle coherent DSP + true real power implementation (SG36: zmptScale = 496.0, acsSensitivityMvA = 63.5 mV/A).",
        ),

        tableBlock(
            "Table 9.1. Sensor Calibration Verification Against Reference Power Meter (SG-458357)",
            ["Test Load", "Calibrated Reference Meter", "Before Calibration (SG35)", "After Coherent DSP & Calibration (SG36)", "Result"],
            [
                ["No Load (Relay ON)", "235.0 V, 0.000 A, 0.0 W", "238.6 V, 0.000 A (false 'No response' after 30 s)", "232–235 V, 0.000 A, 0.0 W (clean 0 A display, zero flicker)", "PASS"],
                ["Phone Charger (Non-PFC SMPS)", "235.0 V, 67 mA (0.067 A), 7.6 W (PF ~ 0.48)", "238.1 V, 0.000 A, 0.0 W (buried under 7.2 mV single-cycle noise)", "232.2–233.0 V, 0.043–0.063 A, 4.6–11.5 W (tracks active charging & taper)", "PASS"],
                ["Laptop Charger (Active PFC)", "235.0 V, 457 mA (0.457 A), 100.0 W (PF ~ 0.93)", "237.40 V, 0.4266 A, 101.27 VA (84-sample avg; apparent VA)", "Calibrated to 235.0 V (-1.0%), 457 mA (63.5 mV/A), ~100 W real power", "PASS"],
            ],
            [1650, 1950, 2150, 2810, 800],
        ),

        sectionHeading("9.2 Functional, Protection, Maintenance, and Failover Verification"),
        tableBlock(
            "Table 9.2. System Functional and Safety Test Matrix",
            ["Test Case", "Test Procedure", "Expected Outcome", "Observed Evidence", "Status"],
            [
                ["Overvoltage / Undervoltage Trip", "Exceed >=250 V or <=210 V in AUTO (3 sample confirms)", "Relay opens, Red LED flashes, buzzer sounds, trip-cause saved", "Logged trips at 255.2 V, 192.9 V, 204.3 V with relay=false & CRITICAL alert", "PASS"],
                ["Reset Trip + 5 s Stabilize", "Press Reset Trip on /dashboard after fault clears", "Relay re-closes, waits 5 s for stabilized AC, clears banner", "RESET_TRIP ACKNOWLEDGED, relayOn=true, safetyState=NORMAL", "PASS"],
                ["MAINTENANCE Mode Tests", "Enter MAINTENANCE, run READ_SENSORS & actuator toggles", "Auto-trip paused; hardware ACKs sensor check & outputs", "SET_MODE_MAINTENANCE, READ_SENSORS, SET_MODE_AUTO ACKNOWLEDGED", "PASS"],
                ["Low-Power Sleep & Wake", "Trigger MODE_SLEEP via SW1/web; wake via SW1/WAKE_CMD", "MCU enters PWR_DOWN (BOD off); DB logs sleep duration", "428 sleep sessions logged including 13h 21m 09s continuous sleep", "PASS"],
                ["3-Min Scheduled Logging", "Run continuously with 180 s EEPROM log interval", "is_scheduled_log = true inserted every 3 minutes", "728 scheduled 3-minute rows verified in Supabase PostgreSQL", "PASS"],
                ["Offline Failover & Sync", "Interrupt connectivity, log locally, restore internet", "LittleFS / local DB buffers rows; auto-syncs zero duplicates", "Verified via /api/sync and client_record_id deduplication", "PASS"],
            ],
            [1550, 1950, 2150, 2910, 800],
        ),

        sectionHeading("9.3 Multi-Session 36-Hour Endurance Run Summary (Observed Supabase Data)"),
        para(
            "As of December 6, 2026 (11:23 PM PHT), production SmartGuard unit SG-458357 has recorded 22,164 total telemetry rows, 728 scheduled 3-minute interval logs (~36.40 cumulative hours), 428 sleep session logs, and 241 alerts in Supabase PostgreSQL—meeting the >= 36.0-hour endurance benchmark at the optimal 3-minute logging interval.",
        ),

        tableBlock(
            "Table 9.3. Multi-Day 3-Minute Scheduled Endurance Log Summary (Supabase telemetry, is_scheduled_log = true)",
            ["Date (PHT)", "First Scheduled Log", "Last Scheduled Log", "3-Min Logs", "Approx. Hours", "Load / Test Notes"],
            [
                ["2026-11-29", "02:41:10 AM", "08:28:49 AM", "34", "~1.70 h", "Initial hardware bring-up & continuity run"],
                ["2026-11-30 – 12-03", "Multi-session runs", "Multi-session runs", "22", "~1.10 h", "Bench calibration, sleep/wake & trip checks"],
                ["2026-12-04", "06:49:26 AM", "01:28:08 PM", "21", "~1.05 h", "Laptop (100 W) & phone charger (8 W) calibration"],
                ["2026-12-05", "12:23:20 PM", "11:57:44 PM", "182", "~9.10 h", "Continuous mixed appliance + overnight sleep start"],
                ["2026-12-06", "12:00:42 AM", "11:23:26 PM", "469", "~23.45 h", "Continuous 24-hour endurance + low-power sleep & load"],
                ["TOTAL", "Nov 29, 2026", "Dec 6, 2026", "728 logs", "~36.40 h", "36-hour benchmark achieved at 3-min interval"],
            ],
            [1550, 1400, 1400, 1000, 1150, 2860],
        ),

        sectionHeading("9.4 Sample 3-Minute Scheduled Sensor Data Logs (Live Dec 6, 2026 Excerpt)"),
        tableBlock(
            "Table 9.4. Consecutive 3-Minute Scheduled Telemetry Excerpt (SG-458357, Dec 6, 2026, PHT)",
            ["Timestamp (PHT)", "Voltage", "Current", "Real Power", "Temp", "Relay", "Mode", "Safety"],
            [
                ["2026-12-06 22:56:26", "232.86 V", "0.046 A", "5.27 W", "30.88 C", "ON", "AUTO", "NORMAL"],
                ["2026-12-06 22:59:26", "232.54 V", "0.046 A", "4.60 W", "30.88 C", "ON", "AUTO", "NORMAL"],
                ["2026-12-06 23:02:26", "233.00 V", "0.045 A", "5.59 W", "30.81 C", "ON", "AUTO", "NORMAL"],
                ["2026-12-06 23:05:26", "232.94 V", "0.043 A", "4.96 W", "30.81 C", "ON", "AUTO", "NORMAL"],
                ["2026-12-06 23:08:26", "232.20 V", "0.043 A", "4.91 W", "30.88 C", "ON", "AUTO", "NORMAL"],
                ["2026-12-06 23:11:26", "232.24 V", "0.045 A", "5.35 W", "30.63 C", "ON", "AUTO", "NORMAL"],
                ["2026-12-06 23:14:38", "232.74 V", "0.045 A", "5.33 W", "30.44 C", "ON", "AUTO", "NORMAL"],
                ["2026-12-06 23:17:26", "232.48 V", "0.046 A", "5.05 W", "30.44 C", "ON", "AUTO", "NORMAL"],
                ["2026-12-06 23:20:26", "232.65 V", "0.047 A", "5.24 W", "30.44 C", "ON", "AUTO", "NORMAL"],
                ["2026-12-06 23:23:26", "232.58 V", "0.046 A", "5.51 W", "30.44 C", "ON", "AUTO", "NORMAL"],
            ],
            [2100, 1050, 1050, 1100, 1050, 850, 1000, 1160],
        ),

        sectionHeading("9.5 Sample Microcontroller Sleep Duration Logs (public.sleep_logs)"),
        tableBlock(
            "Table 9.5. Excerpt of Verified Sleep Sessions Logged by SG-458357 (PHT)",
            ["Sleep Start (PHT)", "Wake Time (PHT)", "Total Duration", "Trigger Source", "Wake Source", "Status"],
            [
                ["2026-12-05 23:25:07", "2026-12-05 23:25:19", "12 s", "BUTTON", "BUTTON_INTERRUPT", "COMPLETED"],
                ["2026-12-05 23:26:45", "2026-12-05 23:27:34", "50 s", "BUTTON", "BUTTON_INTERRUPT", "COMPLETED"],
                ["2026-12-05 23:27:44", "2026-12-05 23:27:53", "9 s", "BUTTON", "BUTTON_INTERRUPT", "COMPLETED"],
                ["2026-12-05 23:27:57", "2026-12-06 12:49:07", "13 h 21 m 09 s (48,069 s)", "BUTTON", "HARDWARE", "COMPLETED"],
            ],
            [1800, 1800, 1960, 1200, 1550, 1050],
        ),

        photoPlaceholderBox(
            "Figure 9.1. Live Load Calibration Test Setup Showing SmartGuard Plugged In Alongside Calibrated Reference Wattmeter (Laptop 100 W & Phone Charger 7.6 W).",
            "HARDWARE PHOTO 9.1 — LIVE LOAD BENCHMARK WITH REFERENCE METER",
            [
                "Plug your calibrated wattmeter/power meter inline with SmartGuard and connect your laptop charger (~100 W) or phone charger (~8 W).",
                "Position your laptop or phone showing the live SmartGuard /dashboard right beside the reference wattmeter LCD.",
                "Take one crisp photo where BOTH the reference meter LCD (V, mA, W) and the SmartGuard Dashboard numbers are clearly readable in the same frame.",
            ],
        ),

        photoPlaceholderBox(
            "Figure 9.2. Complete 36-Hour Endurance Run Progress (/testing) and Exported 3-Minute PDF Log Appendix Preview.",
            "SCREENSHOT 9.2 — 36-HOUR VERIFICATION BAR & EXPORTED PDF LOGS",
            [
                "On /testing, record your completed Dec 5 and Dec 6 hardware sessions under SG-458357 so Cumulative Endurance Runtime shows >= 36.00 hours (Verified).",
                "Capture the 36-hour progress bar screenshot and attach your full exported PDF report from 'Export PDF Report' as an appendix to Chapter 9.",
            ],
        ),
    );

    // ========================================================
    // CHAPTER 10 – CODE AND REPOSITORY
    // ========================================================
    parts.push(
        chapterTitle("Chapter 10 – Code and Repository", true),

        sectionHeading("10.1 GitHub Repository and Tech Stack"),
        bullet("GitHub Repository URL: ", "https://github.com/AldhreyDDeLunaXzynetic/smartguard.git (branch: main)"),
        bullet("Embedded Toolchain: ", "Arduino IDE / arduino-cli (arduino:avr ATmega328P + esp8266:esp8266 generic 1M FS:256KB)"),
        bullet("Web & Cloud Stack: ", "Next.js 16.3.4 (App Router), React 19.2.8, TypeScript 5, Tailwind CSS v4, Recharts 3.10.1, Zod 4.5.4, @supabase/supabase-js 2.112.4"),

        sectionHeading("10.2 Modular OOP Firmware Architecture (.ino + .h + .cpp)"),
        para(
            "Both production microcontroller sketches follow a clean .ino / .h / .cpp C++ modular structure alongside two standalone installable Arduino OOP libraries imported via #include <SmartGuardSensors.h> and #include <SmartGuardComm.h>:",
        ),
        bullet("SmartGuardSensors (firmware/libraries/SmartGuardSensors/src/): ", "SmartGuardSensors.h + SmartGuardSensors.cpp — Encapsulates ZMPT101B (A0), ACS712-20A (A1), and DS18B20 (D8) with 16-cycle zero-cross coherent RMS, true real power calculation, open-circuit floating pin detection, and digital-pin sensor power switching."),
        bullet("SmartGuardComm (firmware/libraries/SmartGuardComm/src/): ", "SmartGuardComm.h + SmartGuardComm.cpp — Encapsulates XOR-checksummed 9600-baud framed UART communication ($TEL, $ACK, $CHK, $EVT, $CMD, $CFG, $NET) over SoftwareSerial (D10/D11)."),
        bullet("SmartGuardProMini (firmware/arduino_pro_mini/SmartGuardProMini/): ", "SmartGuardProMini.ino (main setup() + switch-case loop()), SmartGuardConfig.h (schematic pin map, enums, EEPROM struct), and SmartGuardController.h + SmartGuardController.cpp (disableUnusedPins(), EEPROM persistence 0x53473336UL, autonomous protection + tripCauseReadings latching, enterPowerDownSleep() with BOD disabled, and ISRs)."),
        bullet("SmartGuardESP01 (firmware/esp01_bridge/SmartGuardESP01/): ", "SmartGuardESP01.ino (main non-blocking bridge loop) and SmartGuardBridge.h + SmartGuardBridge.cpp (concurrent WIFI_AP_STA, HTTP/HTTPS client with command piggybacking, 46 ms non-blocking GPIO2 wake pulses, 256 KB LittleFS offline queues, and the SoftAP EEPROM portal)."),

        sectionHeading("10.3 Verified Firmware & Web Build Summary"),
        tableBlock(
            "Table 10.1. Verified Compilation and Build Metrics",
            ["Build Target", "Compiler / Command", "Flash / Bundle", "RAM Usage", "Build Result"],
            [
                ["Arduino Pro Mini (Main)", "arduino-cli (arduino:avr:pro:cpu=16MHzatmega328)", "29,266 / 30,720 B (95%)", "840 / 2,048 B (41%, 1,208 B free)", "PASS (0 errors, 0 warnings)"],
                ["ESP-01 Wi-Fi Bridge", "arduino-cli (esp8266:esp8266:generic, 1M256)", "423,220 / 1,048,576 B (40%)", "32,772 / 80,192 B (40%)", "PASS (0 errors, 0 warnings)"],
                ["SmartGuard Web App", "npx tsc --noEmit, npm run lint, npm run build", "44 Next.js routes compiled", "Next.js 16.3.4 (webpack)", "PASS (0 errors)"],
            ],
            [1800, 2660, 1750, 1850, 1300],
        ),

        sectionHeading("10.4 Project Repository Structure & Quick Setup"),
        codeBlock([
            "smartguard/",
            "├── app/                    # Next.js pages (/dashboard, /history, /testing, /monitoring, /alerts, ...)",
            "│   └── api/                # Hardware APIs (/api/device/[code]/*), SSE (/stream), /sync, /testing-sessions",
            "├── components/             # Modular React UI components per page & ModeControlHub",
            "├── lib/                    # live-telemetry-store, offline-db, sensor-health, recommendations, pdf-report",
            "├── firmware/",
            "│   ├── libraries/SmartGuardSensors/src/  # SmartGuardSensors.h + SmartGuardSensors.cpp",
            "│   ├── libraries/SmartGuardComm/src/     # SmartGuardComm.h + SmartGuardComm.cpp",
            "│   ├── arduino_pro_mini/SmartGuardProMini/ # SmartGuardProMini.ino, SmartGuardConfig.h, SmartGuardController.h/.cpp",
            "│   └── esp01_bridge/SmartGuardESP01/       # SmartGuardESP01.ino, SmartGuardBridge.h/.cpp",
            "├── supabase/               # schema.sql, device-access-v2.sql, modes-and-sleep-v3.sql",
            "├── scripts/                # provision-device-token.mjs, generate-chapters-4-to-10-docx.mjs",
            "└── docs/                   # Formal Word (.docx), Markdown docs & final KiCad schematic/PCB assets",
        ]),

        codeBlock([
            "# Local Setup & Reproduction Commands",
            "git clone https://github.com/AldhreyDDeLunaXzynetic/smartguard.git",
            "cd smartguard && npm install",
            "node scripts/provision-device-token.mjs SG-458357",
            "npm run build && npm run start",
        ]),

        photoPlaceholderBox(
            "Figure 10.1. GitHub Repository Overview and Successful Firmware / Next.js Build Verification Screenshot.",
            "SCREENSHOT 10.1 — GITHUB REPOSITORY & ARDUINO IDE / NEXT.JS BUILD OUTPUT",
            [
                "Take a screenshot of your GitHub repository page (https://github.com/AldhreyDDeLunaXzynetic/smartguard) showing the clean folder layout and commit history.",
                "Optionally paste a second crop of Arduino IDE showing 'Done compiling — Sketch uses 29266 bytes (95%)' with zero errors.",
            ],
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
    const rels = [
        `<Relationship Id="rIdStyles" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>`,
        `<Relationship Id="rIdFooter1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/footer" Target="footer1.xml"/>`,
    ];
    if (hasSchematic) {
        rels.push(
            `<Relationship Id="rIdImg1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="media/image1.jpg"/>`,
        );
    }
    if (hasPcb) {
        rels.push(
            `<Relationship Id="rIdImg2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="media/image2.jpg"/>`,
        );
    }

    fs.writeFileSync(
        path.join(BUILD_DIR, "word", "_rels", "document.xml.rels"),
        `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  ${rels.join("\n  ")}
</Relationships>`,
        "utf8",
    );

    // word/styles.xml — Calisto MT, 11 pt, single line spacing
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

    // word/document.xml — Long Bond 8.5" x 13" (12240 x 18720 twips), 1-inch margins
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
    console.log(
        `Generated ${OUTPUT_DOCX} (${stat.size} bytes, schematic=${hasSchematic}, pcb=${hasPcb})`,
    );
}

main();
