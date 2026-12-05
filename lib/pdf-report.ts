/*
 * ============================================================
 * SMARTGUARD ZERO-DEPENDENCY PDF 1.4 REPORT GENERATOR
 *
 * Generates real, multi-page downloadable .pdf log reports
 * (Telemetry Logs + Sleep Session Logs + Summary KPIs)
 * completely client-side with zero external library bloat.
 * ============================================================
 */

export type PdfTelemetryRow = {
    timestamp: string;
    deviceCode: string;
    voltage: string;
    current: string;
    power: string;
    temp: string;
    relay: string;
    mode: string;
    safety: string;
};

export type PdfSleepRow = {
    startedAt: string;
    wokeAt: string;
    duration: string;
    trigger: string;
    wakeSource: string;
    status: string;
};

export type PdfTestingSessionRow = {
    date: string;
    deviceCode: string;
    startTime: string;
    endTime: string;
    duration: string;
    interval: string;
    notes: string;
};

export type PdfReportInput = {
    title: string;
    subtitle: string;
    deviceLabel: string;
    timeRangeLabel: string;
    generatedAt: string;
    summaryStats: Array<{ label: string; value: string }>;
    telemetryRows: PdfTelemetryRow[];
    sleepRows?: PdfSleepRow[];
    testingSessions?: PdfTestingSessionRow[];
};

const PAGE_WIDTH = 595.28; // A4 portrait width in pt
const PAGE_HEIGHT = 841.89; // A4 portrait height in pt
const MARGIN_X = 36;
const MARGIN_BOTTOM = 44;

function escapePdfText(text: string): string {
    // Strip non-ASCII chars gracefully so standard WinAnsi Helvetica renders cleanly
    const clean = text
        .replace(/°/g, " deg ")
        .replace(/—|–/g, "-")
        .replace(/·/g, "|")
        .replace(/[^\x20-\x7E]/g, "");

    return clean
        .replace(/\\/g, "\\\\")
        .replace(/\(/g, "\\(")
        .replace(/\)/g, "\\)");
}

function truncateText(text: string, maxChars: number): string {
    if (text.length <= maxChars) return text;
    return `${text.slice(0, Math.max(1, maxChars - 2))}..`;
}

class PdfPageBuilder {
    private pages: string[][] = [];
    private current: string[] = [];
    private cursorY = PAGE_HEIGHT - 40;

    constructor() {
        this.newPage();
    }

    public get y(): number {
        return this.cursorY;
    }

    public set y(val: number) {
        this.cursorY = val;
    }

    public newPage(): void {
        this.current = [];
        this.pages.push(this.current);
        this.cursorY = PAGE_HEIGHT - 44;
    }

    public ensureSpace(neededHeight: number, onNewPage?: () => void): void {
        if (this.cursorY - neededHeight < MARGIN_BOTTOM) {
            this.newPage();
            if (onNewPage) onNewPage();
        }
    }

    public drawRect(
        x: number,
        yTop: number,
        width: number,
        height: number,
        rgb: [number, number, number],
    ): void {
        const yBottom = yTop - height;
        this.current.push(
            `${rgb[0].toFixed(3)} ${rgb[1].toFixed(3)} ${rgb[2].toFixed(3)} rg`,
            `${x.toFixed(2)} ${yBottom.toFixed(2)} ${width.toFixed(2)} ${height.toFixed(2)} re f`,
        );
    }

    public drawLine(
        x1: number,
        y1: number,
        x2: number,
        y2: number,
        rgb: [number, number, number] = [0.85, 0.88, 0.87],
        lineWidth = 0.6,
    ): void {
        this.current.push(
            `${lineWidth.toFixed(2)} w`,
            `${rgb[0].toFixed(3)} ${rgb[1].toFixed(3)} ${rgb[2].toFixed(3)} RG`,
            `${x1.toFixed(2)} ${y1.toFixed(2)} m ${x2.toFixed(2)} ${y2.toFixed(2)} l S`,
        );
    }

    public drawText(
        text: string,
        x: number,
        y: number,
        options: {
            size?: number;
            bold?: boolean;
            rgb?: [number, number, number];
        } = {},
    ): void {
        const size = options.size ?? 9;
        const font = options.bold ? "/F2" : "/F1";
        const rgb = options.rgb ?? [0.09, 0.13, 0.11];
        this.current.push(
            "BT",
            `${font} ${size.toFixed(1)} Tf`,
            `${rgb[0].toFixed(3)} ${rgb[1].toFixed(3)} ${rgb[2].toFixed(3)} rg`,
            `${x.toFixed(2)} ${y.toFixed(2)} Td`,
            `(${escapePdfText(text)}) Tj`,
            "ET",
        );
    }

    public build(): Uint8Array {
        const totalPages = this.pages.length;

        // Add footer page numbers to every page
        this.pages.forEach((cmds, idx) => {
            cmds.push(
                "0.5 w 0.85 0.88 0.87 RG",
                `${MARGIN_X} 30 m ${(PAGE_WIDTH - MARGIN_X).toFixed(2)} 30 l S`,
                "BT",
                "/F1 7.5 Tf",
                "0.45 0.50 0.48 rg",
                `${MARGIN_X} 19 Td`,
                `(SmartGuard IoT Electrical Monitoring & Protection System) Tj`,
                "ET",
                "BT",
                "/F1 7.5 Tf",
                "0.45 0.50 0.48 rg",
                `${(PAGE_WIDTH - MARGIN_X - 58).toFixed(2)} 19 Td`,
                `(Page ${idx + 1} of ${totalPages}) Tj`,
                "ET",
            );
        });

        // Object layout:
        // 1: Catalog
        // 2: Pages
        // 3: Font F1 (Helvetica)
        // 4: Font F2 (Helvetica-Bold)
        // 5..: Pairs of (Page obj, Content stream obj)
        const objects: string[] = [];
        objects.push("<< /Type /Catalog /Pages 2 0 R >>");

        const pageObjectIds: number[] = [];
        const firstPageObjId = 5;
        for (let i = 0; i < totalPages; i++) {
            pageObjectIds.push(firstPageObjId + i * 2);
        }

        objects.push(
            `<< /Type /Pages /Kids [${pageObjectIds.map((id) => `${id} 0 R`).join(" ")}] /Count ${totalPages} >>`,
        );
        objects.push(
            "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>",
        );
        objects.push(
            "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>",
        );

        for (let i = 0; i < totalPages; i++) {
            const contentObjId = firstPageObjId + i * 2 + 1;
            const streamBody = this.pages[i].join("\n");
            objects.push(
                `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${PAGE_WIDTH.toFixed(2)} ${PAGE_HEIGHT.toFixed(2)}] /Resources << /Font << /F1 3 0 R /F2 4 0 R >> >> /Contents ${contentObjId} 0 R >>`,
            );
            objects.push(
                `<< /Length ${streamBody.length} >>\nstream\n${streamBody}\nendstream`,
            );
        }

        const chunks: string[] = [];
        chunks.push("%PDF-1.4\n");

        const offsets: number[] = [0];
        let byteOffset = chunks[0].length;

        objects.forEach((objBody, index) => {
            const objNum = index + 1;
            offsets.push(byteOffset);
            const block = `${objNum} 0 obj\n${objBody}\nendobj\n`;
            chunks.push(block);
            byteOffset += block.length;
        });

        const xrefStart = byteOffset;
        chunks.push(`xref\n0 ${objects.length + 1}\n`);
        chunks.push("0000000000 65535 f \n");
        for (let i = 1; i <= objects.length; i++) {
            chunks.push(`${String(offsets[i]).padStart(10, "0")} 00000 n \n`);
        }

        chunks.push(
            `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefStart}\n%%EOF\n`,
        );

        const pdfString = chunks.join("");
        const bytes = new Uint8Array(pdfString.length);
        for (let i = 0; i < pdfString.length; i++) {
            bytes[i] = pdfString.charCodeAt(i) & 0xff;
        }
        return bytes;
    }
}

export function generateSmartGuardPdfBytes(input: PdfReportInput): Uint8Array {
    const doc = new PdfPageBuilder();
    const contentWidth = PAGE_WIDTH - MARGIN_X * 2;

    // Header Banner
    doc.drawRect(MARGIN_X, PAGE_HEIGHT - 32, contentWidth, 58, [0.0, 0.478, 0.345]);
    doc.drawText("SMARTGUARD SYSTEM REPORT", MARGIN_X + 14, PAGE_HEIGHT - 50, {
        size: 13,
        bold: true,
        rgb: [1, 1, 1],
    });
    doc.drawText(input.title, MARGIN_X + 14, PAGE_HEIGHT - 64, {
        size: 9.5,
        rgb: [0.89, 0.99, 0.95],
    });
    doc.drawText(
        `Generated: ${input.generatedAt}`,
        MARGIN_X + 14,
        PAGE_HEIGHT - 78,
        {
            size: 8,
            rgb: [0.82, 0.96, 0.91],
        },
    );

    doc.y = PAGE_HEIGHT - 106;

    // Metadata line
    doc.drawText(`Device Scope: ${input.deviceLabel}`, MARGIN_X, doc.y, {
        size: 8.5,
        bold: true,
    });
    doc.drawText(`Range: ${input.timeRangeLabel}`, MARGIN_X + 310, doc.y, {
        size: 8.5,
        bold: true,
    });
    doc.y -= 13;
    doc.drawText(input.subtitle, MARGIN_X, doc.y, {
        size: 8,
        rgb: [0.40, 0.45, 0.43],
    });
    doc.y -= 16;

    // Summary KPI strip
    if (input.summaryStats.length > 0) {
        const cols = Math.min(input.summaryStats.length, 4);
        const cardW = (contentWidth - (cols - 1) * 8) / cols;
        const rowCount = Math.ceil(input.summaryStats.length / cols);

        for (let r = 0; r < rowCount; r++) {
            doc.ensureSpace(44);
            for (let c = 0; c < cols; c++) {
                const stat = input.summaryStats[r * cols + c];
                if (!stat) continue;
                const x = MARGIN_X + c * (cardW + 8);
                doc.drawRect(x, doc.y, cardW, 34, [0.965, 0.978, 0.973]);
                doc.drawText(stat.label.toUpperCase(), x + 8, doc.y - 12, {
                    size: 6.5,
                    bold: true,
                    rgb: [0.44, 0.50, 0.48],
                });
                doc.drawText(truncateText(stat.value, 22), x + 8, doc.y - 25, {
                    size: 10,
                    bold: true,
                    rgb: [0.09, 0.13, 0.11],
                });
            }
            doc.y -= 42;
        }
    }

    // Section 1: Telemetry Data Logs
    doc.ensureSpace(48);
    doc.drawText(
        `SENSOR TELEMETRY LOGS (${input.telemetryRows.length} records)`,
        MARGIN_X,
        doc.y,
        {
            size: 10,
            bold: true,
            rgb: [0.0, 0.478, 0.345],
        },
    );
    doc.y -= 14;

    const telCols = [
        { label: "Date & Time", x: MARGIN_X + 4, max: 19 },
        { label: "Device", x: MARGIN_X + 104, max: 10 },
        { label: "Volt", x: MARGIN_X + 162, max: 9 },
        { label: "Curr", x: MARGIN_X + 212, max: 9 },
        { label: "Power", x: MARGIN_X + 266, max: 9 },
        { label: "Temp", x: MARGIN_X + 322, max: 8 },
        { label: "Relay", x: MARGIN_X + 372, max: 6 },
        { label: "Mode", x: MARGIN_X + 412, max: 11 },
        { label: "Safety", x: MARGIN_X + 472, max: 9 },
    ];

    const drawTelemetryHeader = () => {
        doc.drawRect(MARGIN_X, doc.y, contentWidth, 18, [0.92, 0.95, 0.94]);
        for (const col of telCols) {
            doc.drawText(col.label, col.x, doc.y - 12, {
                size: 7.5,
                bold: true,
                rgb: [0.20, 0.25, 0.23],
            });
        }
        doc.y -= 20;
    };

    drawTelemetryHeader();

    if (input.telemetryRows.length === 0) {
        const emptyTelMessage =
            input.testingSessions && input.testingSessions.length === 0
                ? "No endurance telemetry logs yet — start or record a testing session first."
                : "No telemetry log records in this period.";
        doc.drawText(emptyTelMessage, MARGIN_X + 6, doc.y - 10, {
            size: 8,
            rgb: [0.45, 0.50, 0.48],
        });
        doc.y -= 22;
    } else {
        input.telemetryRows.forEach((row, index) => {
            doc.ensureSpace(16, drawTelemetryHeader);
            if (index % 2 === 1) {
                doc.drawRect(MARGIN_X, doc.y + 3, contentWidth, 15, [0.985, 0.99, 0.988]);
            }
            const vals = [
                row.timestamp,
                row.deviceCode,
                row.voltage,
                row.current,
                row.power,
                row.temp,
                row.relay,
                row.mode,
                row.safety,
            ];
            vals.forEach((v, i) => {
                doc.drawText(truncateText(v, telCols[i].max), telCols[i].x, doc.y - 8, {
                    size: 7.3,
                });
            });
            doc.drawLine(MARGIN_X, doc.y - 12, MARGIN_X + contentWidth, doc.y - 12);
            doc.y -= 15;
        });
    }

    // Section 2: Sleep Logs
    if (input.sleepRows && input.sleepRows.length > 0) {
        doc.y -= 14;
        doc.ensureSpace(56);
        doc.drawText(
            `MICROCONTROLLER SLEEP LOGS (${input.sleepRows.length} sessions)`,
            MARGIN_X,
            doc.y,
            {
                size: 10,
                bold: true,
                rgb: [0.0, 0.478, 0.345],
            },
        );
        doc.y -= 14;

        const sleepCols = [
            { label: "Sleep Start", x: MARGIN_X + 4, max: 20 },
            { label: "Wake Time", x: MARGIN_X + 114, max: 20 },
            { label: "Duration", x: MARGIN_X + 224, max: 14 },
            { label: "Trigger", x: MARGIN_X + 306, max: 12 },
            { label: "Wake Source", x: MARGIN_X + 378, max: 16 },
            { label: "Status", x: MARGIN_X + 468, max: 10 },
        ];

        const drawSleepHeader = () => {
            doc.drawRect(MARGIN_X, doc.y, contentWidth, 18, [0.92, 0.95, 0.94]);
            for (const col of sleepCols) {
                doc.drawText(col.label, col.x, doc.y - 12, {
                    size: 7.5,
                    bold: true,
                    rgb: [0.20, 0.25, 0.23],
                });
            }
            doc.y -= 20;
        };

        drawSleepHeader();

        input.sleepRows.forEach((row, index) => {
            doc.ensureSpace(16, drawSleepHeader);
            if (index % 2 === 1) {
                doc.drawRect(MARGIN_X, doc.y + 3, contentWidth, 15, [0.985, 0.99, 0.988]);
            }
            const vals = [
                row.startedAt,
                row.wokeAt,
                row.duration,
                row.trigger,
                row.wakeSource,
                row.status,
            ];
            vals.forEach((v, i) => {
                doc.drawText(truncateText(v, sleepCols[i].max), sleepCols[i].x, doc.y - 8, {
                    size: 7.3,
                });
            });
            doc.drawLine(MARGIN_X, doc.y - 12, MARGIN_X + contentWidth, doc.y - 12);
            doc.y -= 15;
        });
    }

    // Section 3: 36-Hour Testing Sessions
    if (input.testingSessions !== undefined) {
        doc.y -= 14;
        doc.ensureSpace(56);
        doc.drawText(
            `SYSTEM ENDURANCE & TEST SESSIONS (${input.testingSessions.length} sessions)`,
            MARGIN_X,
            doc.y,
            {
                size: 10,
                bold: true,
                rgb: [0.0, 0.478, 0.345],
            },
        );
        doc.y -= 14;

        const sessCols = [
            { label: "Date", x: MARGIN_X + 4, max: 13 },
            { label: "Device", x: MARGIN_X + 76, max: 10 },
            { label: "Start", x: MARGIN_X + 136, max: 12 },
            { label: "End", x: MARGIN_X + 206, max: 12 },
            { label: "Duration", x: MARGIN_X + 276, max: 12 },
            { label: "Log Gap", x: MARGIN_X + 344, max: 9 },
            { label: "Notes", x: MARGIN_X + 402, max: 24 },
        ];

        const drawSessHeader = () => {
            doc.drawRect(MARGIN_X, doc.y, contentWidth, 18, [0.92, 0.95, 0.94]);
            for (const col of sessCols) {
                doc.drawText(col.label, col.x, doc.y - 12, {
                    size: 7.5,
                    bold: true,
                    rgb: [0.20, 0.25, 0.23],
                });
            }
            doc.y -= 20;
        };

        drawSessHeader();

        if (input.testingSessions.length === 0) {
            doc.drawText(
                "No endurance testing sessions recorded yet.",
                MARGIN_X + 6,
                doc.y - 10,
                {
                    size: 8,
                    rgb: [0.45, 0.50, 0.48],
                },
            );
            doc.y -= 22;
        } else {
            input.testingSessions.forEach((row, index) => {
                doc.ensureSpace(16, drawSessHeader);
                if (index % 2 === 1) {
                    doc.drawRect(MARGIN_X, doc.y + 3, contentWidth, 15, [0.985, 0.99, 0.988]);
                }
                const vals = [
                    row.date,
                    row.deviceCode,
                    row.startTime,
                    row.endTime,
                    row.duration,
                    row.interval,
                    row.notes,
                ];
                vals.forEach((v, i) => {
                    doc.drawText(truncateText(v, sessCols[i].max), sessCols[i].x, doc.y - 8, {
                        size: 7.3,
                    });
                });
                doc.drawLine(MARGIN_X, doc.y - 12, MARGIN_X + contentWidth, doc.y - 12);
                doc.y -= 15;
            });
        }
    }

    return doc.build();
}

export function downloadSmartGuardPdf(
    input: PdfReportInput,
    filename?: string,
): void {
    const bytes = generateSmartGuardPdfBytes(input);
    const buffer = bytes.buffer.slice(
        bytes.byteOffset,
        bytes.byteOffset + bytes.byteLength,
    ) as ArrayBuffer;
    const blob = new Blob([buffer], { type: "application/pdf" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download =
        filename ||
        `smartguard-report-${new Date().toISOString().slice(0, 10)}.pdf`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
}
