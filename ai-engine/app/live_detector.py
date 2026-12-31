from __future__ import annotations

import math
from collections import defaultdict, deque
from datetime import datetime, timezone
from typing import Any

from app.feature_extractor import BehaviorFeatures


def classify_risk(score: float) -> tuple[str, str, str]:
    """Maps a normalized risk score [0, 1] into the 5-tier classification.
    Returns (riskLevel, severity, prediction)."""
    if score >= 0.80:
        return "Critical Threat", "critical", "ransomware"
    if score >= 0.60:
        return "High Risk", "high", "ransomware"
    if score >= 0.40:
        return "Medium Risk", "medium", "suspicious"
    if score >= 0.20:
        return "Low Risk", "low", "benign"
    return "Normal", "info", "benign"


class RollingHostBaseline:
    """Maintains a rolling statistical baseline of live telemetry per host
    so anomaly detection adapts to the actual laptop without dummy data."""

    def __init__(self, maxlen: int = 30) -> None:
        self.history: dict[str, dict[str, deque[float]]] = defaultdict(
            lambda: defaultdict(lambda: deque(maxlen=maxlen))
        )

    def zscore_and_update(self, host: str, metric: str, value: float) -> float:
        series = self.history[host][metric]
        z = 0.0
        if len(series) >= 5:
            mean = sum(series) / len(series)
            var = sum((x - mean) ** 2 for x in series) / len(series)
            std = math.sqrt(var)
            if std > 1e-6:
                z = max(0.0, (value - mean) / std)
            elif value > mean + 2.0:
                z = 3.0
        series.append(value)
        return round(z, 3)

    def host_sample_count(self, host: str) -> int:
        host_map = self.history.get(host)
        if not host_map:
            return 0
        return max((len(q) for q in host_map.values()), default=0)


class LiveBehavioralDetector:
    """Modular real-time behavioral + rule-based + statistical anomaly detector
    for live OS sliding-window telemetry (`sentra.behavior.v1`)."""

    def __init__(self) -> None:
        self.version = "sentra-live-behavioral-v1"
        self.baseline = RollingHostBaseline(maxlen=30)

    def analyze(self, features: BehaviorFeatures) -> dict[str, Any]:
        host = features.host or "unknown-host"
        file_create_rate = float(features.fileCreationRate or 0.0)
        file_mod_rate = float(features.fileModificationRate or 0.0)
        file_del_rate = float(features.fileDeletionRate or 0.0)
        file_rename_rate = float(features.fileRenameRate or 0.0)
        file_op_count = float(features.fileOperationCount or 0.0)
        proc_created = float(features.processCreationCount or 0.0)
        proc_terminated = float(features.processTerminationCount or 0.0)
        cpu_pct = float(features.processCpuPercent or 0.0)
        mem_mb = float(features.processMemoryMb or 0.0)
        net_conns = float(features.networkConnections or 0.0)
        net_events = float(features.networkConnectionEvents or 0.0)
        net_rate = float(features.networkConnectionRate or 0.0)
        reg_ops = float(features.registryOperations or 0.0)
        dns_reqs = float(features.dnsRequests or 0.0)
        api_calls = float(features.suspiciousApiCalls or 0.0)

        # Statistical anomaly z-scores relative to this host's own live baseline
        z_mod = self.baseline.zscore_and_update(host, "fileModificationRate", file_mod_rate)
        z_rename = self.baseline.zscore_and_update(host, "fileRenameRate", file_rename_rate)
        z_del = self.baseline.zscore_and_update(host, "fileDeletionRate", file_del_rate)
        z_proc = self.baseline.zscore_and_update(host, "processCreationCount", proc_created)
        z_net = self.baseline.zscore_and_update(host, "networkConnectionRate", net_rate)

        contributions: list[dict[str, Any]] = []
        rules_triggered: list[str] = []

        def add_signal(name: str, value: float, weight: float, ratio: float, reason: str, rule_id: str | None = None) -> float:
            impact = round(weight * max(0.0, min(1.0, ratio)), 4)
            if impact > 0:
                contributions.append({
                    "feature": name,
                    "value": round(value, 3),
                    "impact": impact,
                    "shapValue": impact,
                    "direction": "positive",
                    "note": reason,
                })
                if rule_id and impact >= weight * 0.45:
                    rules_triggered.append(f"{rule_id}: {reason}")
            return impact

        score = 0.0
        # 1. File-system behavioral rules
        score += add_signal(
            "fileRenameRate", file_rename_rate, 0.24, file_rename_rate / 10.0,
            f"Elevated file rename rate ({file_rename_rate}/s)", "RANSOM-FS-01",
        )
        score += add_signal(
            "fileModificationRate", file_mod_rate, 0.20, file_mod_rate / 15.0,
            f"High file modification rate ({file_mod_rate}/s)", "RANSOM-FS-02",
        )
        score += add_signal(
            "fileDeletionRate", file_del_rate, 0.14, file_del_rate / 8.0,
            f"Rapid file deletion rate ({file_del_rate}/s)", "RANSOM-FS-03",
        )
        score += add_signal(
            "fileCreationRate", file_create_rate, 0.08, file_create_rate / 15.0,
            f"High file creation burst ({file_create_rate}/s)", "RANSOM-FS-04",
        )

        # 2. Cross-domain correlation rule: mass modify + rename together strongly indicates encryption
        if file_mod_rate >= 3.0 and file_rename_rate >= 2.0:
            score += add_signal(
                "fileEncryptCorrelation", file_mod_rate + file_rename_rate, 0.18, 1.0,
                "Simultaneous rapid file modification and renaming detected (encryption-like burst)",
                "CORR-ENC-01",
            )

        # 3. Process behavior rules
        score += add_signal(
            "processCreationCount", proc_created, 0.08, max(0.0, proc_created - 2.0) / 10.0,
            f"Unusual process creation burst ({int(proc_created)} spawned in window)", "PROC-01",
        )
        if proc_terminated >= 10:
            score += add_signal(
                "processTerminationCount", proc_terminated, 0.05, proc_terminated / 20.0,
                f"Elevated process termination activity ({int(proc_terminated)} ended)", "PROC-02",
            )

        # 4. Network behavior rules
        score += add_signal(
            "networkConnectionRate", net_rate, 0.10, max(0.0, net_rate - 0.5) / 5.0,
            f"Elevated new outbound connection rate ({net_rate}/s)", "NET-01",
        )
        score += add_signal(
            "registryOperations", reg_ops, 0.08, reg_ops / 3.0,
            f"Windows Registry Run key modifications detected ({int(reg_ops)})", "REG-01",
        )
        score += add_signal(
            "suspiciousApiCalls", api_calls, 0.10, api_calls / 10.0,
            f"Sensitive API/behavior indicator count ({int(api_calls)})", "API-01",
        )

        # 5. Statistical anomaly deviation (rolling host baseline z-score)
        max_z = max(z_mod, z_rename, z_del, z_proc, z_net)
        if max_z >= 2.5:
            score += add_signal(
                "statisticalAnomalyZScore", max_z, 0.14, (max_z - 2.0) / 3.0,
                f"Live telemetry deviated significantly from host baseline (z={max_z:.2f})",
                "STAT-ANOM-01",
            )

        # 6. Cross-domain file + network correlation
        if file_op_count >= 15 and net_rate >= 1.0:
            score += add_signal(
                "fileNetworkCorrelation", file_op_count + net_events, 0.10, 1.0,
                "Combined high file activity and elevated outbound network connections",
                "CORR-NET-01",
            )

        final_score = round(min(1.0, score), 4)
        risk_level, severity, prediction = classify_risk(final_score)
        contributions.sort(key=lambda item: abs(item["impact"]), reverse=True)

        explanation = (
            " | ".join(rules_triggered[:4])
            if rules_triggered
            else (
                "Minor baseline deviation observed."
                if final_score >= 0.20
                else "Normal live endpoint behavior; no ransomware indicators triggered."
            )
        )

        threat_type = (
            "Live ransomware behavior detected"
            if risk_level == "Critical Threat"
            else "High-risk file/process/network anomaly"
            if risk_level == "High Risk"
            else "Suspicious live endpoint activity"
            if risk_level == "Medium Risk"
            else "Low-risk activity deviation"
            if risk_level == "Low Risk"
            else "Normal live activity"
        )

        recommended_response = (
            "Isolate affected sandbox connection, record incident alert, and evaluate outbound IP containment immediately."
            if risk_level == "Critical Threat"
            else "Increase monitoring sensitivity and stage sandbox containment / firewall rule."
            if risk_level == "High Risk"
            else "Record suspicious event and continue heightened behavioral monitoring."
            if risk_level == "Medium Risk"
            else "Monitor and log."
        )

        return {
            "prediction": prediction,
            "modelScore": final_score,
            "scoreMeaning": "live behavioral + rule-based + rolling statistical anomaly score (no dataset substitution)",
            "scoringMode": "live_behavioral_statistical",
            "modelTrained": False,
            "riskLevel": risk_level,
            "threatType": threat_type,
            "severity": severity,
            "explanation": explanation,
            "rulesTriggered": rules_triggered,
            "baselineSamples": self.baseline.host_sample_count(host),
            "zScores": {
                "fileModificationRate": z_mod,
                "fileRenameRate": z_rename,
                "fileDeletionRate": z_del,
                "processCreationCount": z_proc,
                "networkConnectionRate": z_net,
            },
            "contributingFeatures": contributions[:8],
            "recommendedResponse": recommended_response,
            "modelVersion": self.version,
            "detectionTimestamp": datetime.now(timezone.utc).isoformat(),
            "provider": "sentra-live-behavioral-engine",
            "telemetrySummary": {
                "host": host,
                "fileOperationCount": file_op_count,
                "processCpuPercent": cpu_pct,
                "processMemoryMb": mem_mb,
                "networkConnections": net_conns,
                "dnsRequests": dns_reqs,
            },
        }
