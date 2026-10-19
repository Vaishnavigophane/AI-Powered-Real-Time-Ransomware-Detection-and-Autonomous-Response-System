from app.feature_extractor import BehaviorFeatures, vectorize


class MockShapExplainer:
    """SHAP-compatible placeholder; no accuracy claim is made."""

    def explain(self, features: BehaviorFeatures | None = None, incident_id: str | None = None) -> dict:
        values = vectorize(features) if features else {
            "file_creation_rate": 85,
            "file_modification_rate": 112,
            "suspicious_api_calls": 11,
            "known_good_hash_match": 0,
        }
        ranked = sorted(values.items(), key=lambda item: abs(item[1]), reverse=True)[:6]
        return {
            "incidentId": incident_id,
            "prediction": "Ransomware behavior",
            "features": [
                {
                    "feature": key,
                    "value": value,
                    "shapValue": round(min(0.9, value / 160), 2),
                    "impact": "high" if value > 70 else "medium" if value > 25 else "low",
                    "importance": round(min(0.4, value / 300), 2),
                    "direction": "positive",
                }
                for key, value in ranked
            ],
        }
