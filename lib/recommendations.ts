export type OperatingMode = "AUTO" | "MAINTENANCE" | "SLEEP";

export type RecommendationSeverity = "OK" | "INFO" | "WARNING" | "CRITICAL";

export type SensorRecommendation = {
    id: string;
    metric: "VOLTAGE" | "CURRENT" | "TEMPERATURE" | "POWER" | "SYSTEM";
    severity: RecommendationSeverity;
    title: string;
    suggestion: string;
    readingLabel: string;
    thresholdLabel: string;
};

export type ThresholdAlertCandidate = {
    severity: "INFO" | "WARNING" | "CRITICAL";
    alert_type: string;
    message: string;
};

export type ThresholdConfig = {
    underVoltageCritical: number;
    underVoltageWarning: number;
    overVoltageWarning: number;
    overVoltageCritical: number;
    ratedCurrentA: number;
    currentWarningRatio: number;
    tempWarningC: number;
    tempCriticalC: number;
    highPowerWarningW: number;
    standbyMinPowerW: number;
    standbyMaxPowerW: number;
};

/*
 * Standard Philippines AC mains (220-230 V, 60 Hz) & SmartGuard hardware limits
 * Synchronized with firmware/arduino_pro_mini/SmartGuardConfig.h
 */
export const DEFAULT_THRESHOLDS: ThresholdConfig = {
    underVoltageCritical: 210,
    underVoltageWarning: 215,
    overVoltageWarning: 246,
    overVoltageCritical: 250,
    ratedCurrentA: 10.0,
    currentWarningRatio: 0.8,
    tempWarningC: 45.0,
    tempCriticalC: 60.0,
    highPowerWarningW: 2000,
    standbyMinPowerW: 1.5,
    standbyMaxPowerW: 18,
};

export type EvaluationInput = {
    voltageV: number | null;
    currentA: number | null;
    powerW: number | null;
    tempC: number | null;
    relayOn: boolean;
    ratedCurrentA?: number | null;
    operatingMode?: OperatingMode;
    isSleeping?: boolean;
    safetyState?: string | null;
};

export function evaluateRecommendations(
    input: EvaluationInput,
): {
    recommendations: SensorRecommendation[];
    alertCandidates: ThresholdAlertCandidate[];
    overallSeverity: RecommendationSeverity;
} {
    const ratedCurrent =
        typeof input.ratedCurrentA === "number" &&
        Number.isFinite(input.ratedCurrentA) &&
        input.ratedCurrentA > 0
            ? input.ratedCurrentA
            : DEFAULT_THRESHOLDS.ratedCurrentA;

    const currentWarnA = Number(
        (ratedCurrent * DEFAULT_THRESHOLDS.currentWarningRatio).toFixed(2),
    );

    const recommendations: SensorRecommendation[] = [];
    const alertCandidates: ThresholdAlertCandidate[] = [];

    if (input.isSleeping || input.operatingMode === "SLEEP") {
        recommendations.push({
            id: "system-sleep",
            metric: "SYSTEM",
            severity: "INFO",
            title: "Controller in Low-Power Sleep Mode",
            suggestion:
                "Deep power-down sleep is active to minimize standby energy draw. The Wi-Fi module remains ready to wake the controller remotely or via the device button.",
            readingLabel: "Deep Sleep",
            thresholdLabel: "Remote / Button Wake",
        });
    } else if (input.operatingMode === "MAINTENANCE") {
        recommendations.push({
            id: "system-maintenance",
            metric: "SYSTEM",
            severity: "INFO",
            title: "Maintenance Mode Active",
            suggestion:
                "Automatic relay trip protection and scheduled database logging are paused while testing sensors and actuators. Return to AUTO mode after verification.",
            readingLabel: "Manual I/O Test",
            thresholdLabel: "Auto paused",
        });
    }

    // 1. Voltage evaluation (ZMPT101B)
    if (input.voltageV !== null && Number.isFinite(input.voltageV)) {
        const v = input.voltageV;
        if (v >= DEFAULT_THRESHOLDS.overVoltageCritical) {
            recommendations.push({
                id: "voltage-over-critical",
                metric: "VOLTAGE",
                severity: "CRITICAL",
                title: "Critical Overvoltage Detected",
                suggestion:
                    "Line voltage exceeded 250 V. SmartGuard auto-trip should disconnect the relay immediately. Unplug sensitive electronics and inspect your mains AVR.",
                readingLabel: `${v.toFixed(1)} V`,
                thresholdLabel: `> ${DEFAULT_THRESHOLDS.overVoltageCritical} V`,
            });
            alertCandidates.push({
                severity: "CRITICAL",
                alert_type: "OVERVOLTAGE",
                message: `Critical overvoltage detected (${v.toFixed(1)} V > ${DEFAULT_THRESHOLDS.overVoltageCritical} V).`,
            });
        } else if (v >= DEFAULT_THRESHOLDS.overVoltageWarning) {
            recommendations.push({
                id: "voltage-over-warn",
                metric: "VOLTAGE",
                severity: "WARNING",
                title: "Elevated Line Voltage",
                suggestion:
                    "Line voltage is approaching the 250 V trip limit. Monitor connected appliances or route sensitive loads through a voltage regulator.",
                readingLabel: `${v.toFixed(1)} V`,
                thresholdLabel: `> ${DEFAULT_THRESHOLDS.overVoltageWarning} V`,
            });
            alertCandidates.push({
                severity: "WARNING",
                alert_type: "HIGH_VOLTAGE_WARNING",
                message: `Line voltage elevated at ${v.toFixed(1)} V (warning threshold ${DEFAULT_THRESHOLDS.overVoltageWarning} V).`,
            });
        } else if (input.relayOn && v >= 150 && v <= DEFAULT_THRESHOLDS.underVoltageCritical) {
            recommendations.push({
                id: "voltage-under-critical",
                metric: "VOLTAGE",
                severity: "CRITICAL",
                title: "Severe Brownout / Undervoltage",
                suggestion:
                    "Line voltage dropped to or below 210 V. Motor-driven appliances (air conditioners, refrigerators) risk overheating; keep the relay OFF until utility voltage stabilizes.",
                readingLabel: `${v.toFixed(1)} V`,
                thresholdLabel: `< ${DEFAULT_THRESHOLDS.underVoltageCritical} V`,
            });
            alertCandidates.push({
                severity: "CRITICAL",
                alert_type: "UNDERVOLTAGE",
                message: `Severe undervoltage detected (${v.toFixed(1)} V <= ${DEFAULT_THRESHOLDS.underVoltageCritical} V).`,
            });
        } else if (input.relayOn && v >= 150 && v <= DEFAULT_THRESHOLDS.underVoltageWarning) {
            recommendations.push({
                id: "voltage-under-warn",
                metric: "VOLTAGE",
                severity: "WARNING",
                title: "Low Line Voltage Warning",
                suggestion:
                    "Voltage dipped below 215 V (approaching the 210 V cutoff). Avoid running high-inrush appliances until mains voltage stabilizes inside the 215–246 V safe range.",
                readingLabel: `${v.toFixed(1)} V`,
                thresholdLabel: `< ${DEFAULT_THRESHOLDS.underVoltageWarning} V`,
            });
            alertCandidates.push({
                severity: "WARNING",
                alert_type: "LOW_VOLTAGE_WARNING",
                message: `Low line voltage detected at ${v.toFixed(1)} V (threshold ${DEFAULT_THRESHOLDS.underVoltageWarning} V).`,
            });
        }
    }

    // 2. Current evaluation (ACS712)
    if (input.currentA !== null && Number.isFinite(input.currentA)) {
        const a = input.currentA;
        if (a >= ratedCurrent) {
            recommendations.push({
                id: "current-over-critical",
                metric: "CURRENT",
                severity: "CRITICAL",
                title: "Overcurrent Load Exceeded",
                suggestion:
                    `Load current reached ${a.toFixed(2)} A (rated limit ${ratedCurrent.toFixed(1)} A). Disconnect overloaded appliances before resetting the SmartGuard relay.`,
                readingLabel: `${a.toFixed(3)} A`,
                thresholdLabel: `>= ${ratedCurrent.toFixed(1)} A`,
            });
            alertCandidates.push({
                severity: "CRITICAL",
                alert_type: "OVERCURRENT",
                message: `Overcurrent detected (${a.toFixed(2)} A >= ${ratedCurrent.toFixed(1)} A rated limit).`,
            });
        } else if (a >= currentWarnA) {
            recommendations.push({
                id: "current-over-warn",
                metric: "CURRENT",
                severity: "WARNING",
                title: "High Load Current (>80% Rated)",
                suggestion:
                    `Appliance is drawing ${((a / ratedCurrent) * 100).toFixed(0)}% of rated capacity. Avoid plugging in additional loads on this outlet.`,
                readingLabel: `${a.toFixed(3)} A`,
                thresholdLabel: `>= ${currentWarnA.toFixed(1)} A`,
            });
            alertCandidates.push({
                severity: "WARNING",
                alert_type: "HIGH_CURRENT_WARNING",
                message: `High current draw (${a.toFixed(2)} A) exceeds 80% of rated current (${ratedCurrent.toFixed(1)} A).`,
            });
        }
    }

    // 3. Temperature evaluation (DS18B20)
    if (input.tempC !== null && Number.isFinite(input.tempC)) {
        const t = input.tempC;
        if (t >= DEFAULT_THRESHOLDS.tempCriticalC) {
            recommendations.push({
                id: "temp-over-critical",
                metric: "TEMPERATURE",
                severity: "CRITICAL",
                title: "Thermal Overload Detected",
                suggestion:
                    "Plug housing temperature exceeded 60 °C. Power must remain disconnected; inspect wire terminals, relay contacts, and ventilation before reuse.",
                readingLabel: `${t.toFixed(1)} °C`,
                thresholdLabel: `>= ${DEFAULT_THRESHOLDS.tempCriticalC} °C`,
            });
            alertCandidates.push({
                severity: "CRITICAL",
                alert_type: "OVERTEMPERATURE",
                message: `Critical overheating detected (${t.toFixed(1)} °C >= ${DEFAULT_THRESHOLDS.tempCriticalC} °C).`,
            });
        } else if (t >= DEFAULT_THRESHOLDS.tempWarningC) {
            recommendations.push({
                id: "temp-over-warn",
                metric: "TEMPERATURE",
                severity: "WARNING",
                title: "Elevated Device Temperature",
                suggestion:
                    "Enclosure temperature is above 45 °C. Ensure unobstructed airflow around the outlet and check for loose plug prongs.",
                readingLabel: `${t.toFixed(1)} °C`,
                thresholdLabel: `>= ${DEFAULT_THRESHOLDS.tempWarningC} °C`,
            });
            alertCandidates.push({
                severity: "WARNING",
                alert_type: "HIGH_TEMP_WARNING",
                message: `Elevated SmartGuard temperature (${t.toFixed(1)} °C >= ${DEFAULT_THRESHOLDS.tempWarningC} °C).`,
            });
        }
    }

    // 4. Power & Energy Efficiency recommendations
    if (
        input.powerW !== null &&
        Number.isFinite(input.powerW) &&
        input.relayOn &&
        !input.isSleeping
    ) {
        if (input.powerW >= DEFAULT_THRESHOLDS.highPowerWarningW) {
            recommendations.push({
                id: "power-peak",
                metric: "POWER",
                severity: "WARNING",
                title: "High Continuous Wattage",
                suggestion:
                    "Active power exceeds 2000 W. Consider scheduling heavy loads off-peak or using a dedicated circuit breaker.",
                readingLabel: `${input.powerW.toFixed(0)} W`,
                thresholdLabel: `> ${DEFAULT_THRESHOLDS.highPowerWarningW} W`,
            });
        } else if (
            input.powerW >= DEFAULT_THRESHOLDS.standbyMinPowerW &&
            input.powerW <= DEFAULT_THRESHOLDS.standbyMaxPowerW
        ) {
            recommendations.push({
                id: "power-standby",
                metric: "POWER",
                severity: "INFO",
                title: "Standby / Phantom Load Detected",
                suggestion:
                    "Connected appliance appears to be idling at low power. Switching the outlet OFF or placing SmartGuard into SLEEP mode can reduce vampire energy waste.",
                readingLabel: `${input.powerW.toFixed(1)} W`,
                thresholdLabel: "1.5 – 18 W idle",
            });
        }
    }

    const safetyUpper = (input.safetyState ?? "").toString().trim().toUpperCase();
    if (safetyUpper === "TRIPPED" || safetyUpper === "FAULT") {
        recommendations.unshift({
            id: "system-tripped",
            metric: "SYSTEM",
            severity: "CRITICAL",
            title: "Protection Tripped — Relay Disconnected",
            suggestion:
                "Autonomous protection cut the relay OFF (output drops to 0 V / <150 V ghost voltage). Click Reset Trip to re-close the relay and wait 5s for voltage to stabilize (220–240 V).",
            readingLabel: safetyUpper,
            thresholdLabel: "210 – 250 V safe",
        });
    }

    // 5. All-clear nominal recommendation
    const hasAlert = recommendations.some(
        (r) => r.severity === "CRITICAL" || r.severity === "WARNING",
    );
    if (!hasAlert && !input.isSleeping && input.operatingMode !== "MAINTENANCE") {
        recommendations.unshift({
            id: "system-nominal",
            metric: "SYSTEM",
            severity: "OK",
            title: "All Electrical & Thermal Readings Within Safe Limits",
            suggestion:
                "Voltage (215–246 V), load current, and DS18B20 temperature are operating normally. Automatic safety protection and 3–5 minute logging are active.",
            readingLabel:
                input.voltageV !== null && input.tempC !== null
                    ? `${input.voltageV.toFixed(1)} V · ${input.tempC.toFixed(1)} °C`
                    : "Nominal",
            thresholdLabel: "Within thresholds",
        });
    }

    let overallSeverity: RecommendationSeverity = "OK";
    for (const rec of recommendations) {
        if (rec.severity === "CRITICAL") {
            overallSeverity = "CRITICAL";
            break;
        }
        if (rec.severity === "WARNING") {
            overallSeverity = "WARNING";
        } else if (rec.severity === "INFO" && overallSeverity === "OK") {
            overallSeverity = "INFO";
        }
    }

    return {
        recommendations,
        alertCandidates,
        overallSeverity,
    };
}
