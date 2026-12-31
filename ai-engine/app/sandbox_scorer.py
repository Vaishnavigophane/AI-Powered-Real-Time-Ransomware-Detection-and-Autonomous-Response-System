from __future__ import annotations

from datetime import datetime, timezone
from typing import Any


SUSPICIOUS_PORTS = {4444, 5555, 6667, 8443, 9001, 1337, 31337}


def _risk_from_score(score: float) -> tuple[str, str]:
    if score >= 0.80:
        return "Ransomware Suspected", "critical"
    if score >= 0.60:
        return "High Risk", "high"
    if score >= 0.35:
        return "Suspicious", "medium"
    return "Benign", "low"


def evaluate_network_connections(connections: list[dict[str, Any]]) -> dict[str, Any]:
    """Evaluate observed/simulated connections and produce firewall blocking recommendations."""
    evaluated: list[dict[str, Any]] = []
    recommendations: list[dict[str, Any]] = []

    for conn in connections:
        ip = str(conn.get("ip", "")).strip()
        port = int(conn.get("port", 443) or 443)
        domain = str(conn.get("domain", "") or "")
        count = int(conn.get("count", 1) or 1)
        bytes_out = int(conn.get("totalBytesOut", conn.get("bytesOut", 0)) or 0)
        flagged = bool(conn.get("suspicious", False))

        reasons: list[str] = []
        score = 0.05
        if flagged:
            score += 0.38
            reasons.append("Flagged as suspicious indicator by behavioral telemetry")
        if port in SUSPICIOUS_PORTS:
            score += 0.25
            reasons.append(f"Unusual outbound C2-associated port {port}")
        if bytes_out >= 100_000:
            score += 0.25
            reasons.append(f"High outbound transfer volume ({bytes_out:,} bytes)")
        elif bytes_out >= 15_000:
            score += 0.14
            reasons.append(f"Elevated outbound transfer volume ({bytes_out:,} bytes)")
        if count >= 3:
            score += 0.12
            reasons.append(f"Repeated beacon cadence ({count} connections)")

        score = round(min(1.0, score), 4)
        risk_level, severity = _risk_from_score(score)
        recommended_action = "block" if score >= 0.55 else "monitor" if score >= 0.30 else "allow"

        item = {
            "ip": ip,
            "port": port,
            "domain": domain,
            "count": count,
            "totalBytesOut": bytes_out,
            "threatScore": score,
            "riskLevel": risk_level,
            "severity": severity,
            "recommendedAction": recommended_action,
            "reasons": reasons or ["Normal outbound connection baseline"],
        }
        evaluated.append(item)

        if recommended_action == "block" and ip:
            recommendations.append({
                "ip": ip,
                "port": port,
                "domain": domain,
                "threatScore": score,
                "severity": severity,
                "reason": "; ".join(reasons),
                "recommendedRuleName": f"SentraAutoBlock_{ip.replace('.', '_').replace(':', '_')}_{port}",
                "simulationDefault": True,
                "requiresAuthorizationForRealFirewall": True,
            })

    max_score = max((c["threatScore"] for c in evaluated), default=0.0)
    return {
        "connections": evaluated,
        "recommendations": recommendations,
        "maxThreatScore": round(max_score, 4),
        "suspiciousCount": sum(1 for c in evaluated if c["recommendedAction"] != "allow"),
        "evaluatedAt": datetime.now(timezone.utc).isoformat(),
    }


def score_sandbox_features(
    features: dict[str, Any],
    network_summary: list[dict[str, Any]] | None = None,
    trained_window_model_ready: bool = False,
    trained_window_score: float | None = None,
) -> dict[str, Any]:
    """Transparent behavioral scoring for isolated sandbox runs.
    Uses a trained ML window model score when installed; otherwise computes an explicit,
    deterministic heuristic score from real measured sandbox metrics (never disguised as ML)."""

    ext_changes = float(features.get("extensionChangeCount", 0) or 0)
    avg_entropy_delta = float(features.get("avgEntropyDelta", 0.0) or 0.0)
    max_entropy = float(features.get("maxEntropy", 0.0) or 0.0)
    ransom_note = bool(features.get("ransomNoteDropped", False))
    file_mod_rate = float(features.get("fileModificationRate", 0.0) or 0.0)
    file_rename_rate = float(features.get("fileRenameRate", 0.0) or 0.0)
    file_del_rate = float(features.get("fileDeletionRate", 0.0) or 0.0)
    proc_created = float(features.get("processCreationCount", 0) or 0)
    reg_ops = float(features.get("registryOperations", 0) or 0)
    api_calls = float(features.get("suspiciousApiCalls", 0) or 0)
    net_events = float(features.get("networkConnectionEvents", 0) or 0)

    contributions: list[dict[str, Any]] = []

    def add_contrib(name: str, value: float, max_weight: float, normalized: float, note: str) -> float:
        impact = round(max_weight * max(0.0, min(1.0, normalized)), 4)
        contributions.append({
            "feature": name,
            "value": value,
            "impact": impact,
            "shapValue": impact,
            "direction": "positive" if impact > 0 else "negative",
            "note": note,
        })
        return impact

    total = 0.0
    total += add_contrib("extensionChangeCount", ext_changes, 0.22, ext_changes / 5.0, "Rapid file extension changes (encryption indicator)")
    total += add_contrib("avgEntropyDelta", avg_entropy_delta, 0.18, max(0.0, avg_entropy_delta) / 2.5, "Increase in Shannon entropy across written files")
    total += add_contrib("maxEntropy", max_entropy, 0.12, max(0.0, max_entropy - 5.5) / 2.5, "Peak byte entropy (near 8.0 indicates encrypted/random content)")
    total += add_contrib("ransomNoteDropped", 1.0 if ransom_note else 0.0, 0.15, 1.0 if ransom_note else 0.0, "Synthetic ransom-note artifact detected inside sandbox")
    total += add_contrib("fileRenameRate", file_rename_rate, 0.08, file_rename_rate / 10.0, "File rename operations per second")
    total += add_contrib("fileModificationRate", file_mod_rate, 0.06, file_mod_rate / 12.0, "File modification operations per second")
    total += add_contrib("fileDeletionRate", file_del_rate, 0.06, file_del_rate / 8.0, "File deletion operations per second")
    total += add_contrib("processCreationCount", proc_created, 0.05, max(0.0, proc_created - 1.0) / 3.0, "Simulated child process bursts")
    total += add_contrib("suspiciousApiCalls", api_calls, 0.05, api_calls / 10.0, "Simulated sensitive OS/API calls")
    total += add_contrib("registryOperations", reg_ops, 0.03, reg_ops / 3.0, "Simulated persistence registry changes")

    net_eval = evaluate_network_connections(network_summary or [])
    if net_eval["maxThreatScore"] >= 0.45:
        total += add_contrib("networkRiskScore", net_eval["maxThreatScore"], 0.22, net_eval["maxThreatScore"], "Suspicious simulated outbound C2/exfiltration score")
    else:
        add_contrib("networkConnectionEvents", net_events, 0.02, 0.0, "No suspicious outbound C2/exfiltration detected")

    heuristic_score = round(min(1.0, total), 4)
    using_ml = bool(trained_window_model_ready and trained_window_score is not None)
    final_score = round(float(trained_window_score), 4) if using_ml else heuristic_score

    risk_level, severity = _risk_from_score(final_score)
    prediction = "ransomware" if final_score >= 0.60 else "suspicious" if final_score >= 0.35 else "benign"
    threat_type = (
        "Ransomware encryption/exfiltration behavior (sandbox)"
        if risk_level == "Ransomware Suspected"
        else "High-risk suspicious sandbox behavior"
        if risk_level == "High Risk"
        else "Elevated anomalous behavior (sandbox)"
        if risk_level == "Suspicious"
        else "Benign sandbox activity"
    )

    contributions.sort(key=lambda item: abs(item["impact"]), reverse=True)
    top_reasons = [c["note"] for c in contributions[:4] if c["impact"] > 0]
    explanation = (
        "Detected signals: " + "; ".join(top_reasons) + "."
        if top_reasons
        else "No high-entropy writes, rapid renames, ransom notes, or suspicious outbound connections observed."
    )

    return {
        "prediction": prediction,
        "modelScore": final_score,
        "heuristicScore": heuristic_score,
        "scoreMeaning": (
            "trained window classifier score"
            if using_ml
            else "transparent behavioral heuristic score (sentra.behavior.v1 ML model not yet trained)"
        ),
        "scoringMode": "ml_model" if using_ml else "behavioral_heuristic",
        "modelTrained": using_ml,
        "modelVersion": "sentra-ransomware-v1" if using_ml else "sentra-sandbox-heuristic-v1",
        "provider": "sentra-sklearn-model" if using_ml else "sentra-sandbox-behavioral-heuristic",
        "riskLevel": risk_level,
        "threatType": threat_type,
        "severity": severity,
        "explanation": explanation,
        "contributingFeatures": contributions[:10],
        "networkEvaluation": net_eval,
        "firewallRecommendations": net_eval["recommendations"],
        "recommendedResponse": (
            "Simulate containment (isolate network, terminate virtual process, quarantine synthetic files) and request authorization before real Windows Defender Firewall rule changes."
            if final_score >= 0.60
            else "Continue sandbox monitoring and review flagged telemetry before taking action."
            if final_score >= 0.35
            else "No containment required; sandbox activity matched benign baseline."
        ),
        "detectionTimestamp": datetime.now(timezone.utc).isoformat(),
    }
