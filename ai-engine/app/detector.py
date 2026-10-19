from app.feature_extractor import BehaviorFeatures, vectorize


class MockRansomwareDetector:
    """Placeholder detector until a trained RanDS-backed model is connected."""

    def predict(self, features: BehaviorFeatures) -> dict:
        values = vectorize(features)
        score = (
            values.get("file_creation_rate", 0) * 0.9
            + values.get("file_modification_rate", 0) * 1.1
            + values.get("file_deletion_rate", 0) * 0.8
            + values.get("registry_operations", 0) * 0.25
            + values.get("network_connections", 0) * 0.2
            + values.get("dns_requests", 0) * 0.18
            + values.get("suspicious_api_calls", 0) * 2.2
        )
        probability = min(0.99, max(0.05, score / 180))
        if probability > 0.72:
            prediction = "ransomware"
            threat_type = "Ransomware behavior"
        elif probability > 0.45:
            prediction = "suspicious"
            threat_type = "Suspicious behavior"
        else:
            prediction = "benign"
            threat_type = "Benign activity"

        severity = "critical" if probability > 0.85 else "high" if probability > 0.72 else "medium" if probability > 0.45 else "low"
        top = sorted(values.items(), key=lambda item: item[1], reverse=True)[:5]
        return {
            "prediction": prediction,
            "probability": round(probability, 2),
            "confidence": round(probability * 100),
            "threatType": threat_type,
            "severity": severity,
            "contributingFeatures": [
                {"feature": key, "value": value, "importance": round(0.32 - idx * 0.05, 2), "direction": "positive"}
                for idx, (key, value) in enumerate(top)
            ],
            "recommendedResponse": "Terminate process, isolate host, block outbound indicators, capture forensic snapshot"
            if prediction == "ransomware"
            else "Log event and continue monitoring",
            "provider": "python-mock-behavioral-detector",
        }
