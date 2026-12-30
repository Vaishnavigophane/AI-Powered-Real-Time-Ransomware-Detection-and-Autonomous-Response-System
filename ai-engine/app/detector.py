from __future__ import annotations

import os
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

import joblib
import numpy as np
import shap
from fastapi import HTTPException

from app.feature_extractor import BehaviorFeatures, MODEL_FEATURES


class RansomwareDetector:
    """Loads only a locally trained and versioned sklearn model artifact."""

    def __init__(self, model_path: str | None = None) -> None:
        self.model_path = Path(model_path or os.getenv("SENTRA_MODEL_PATH", "models/sentra-ransomware-v1.joblib"))
        self.artifact: dict[str, Any] | None = None
        if self.model_path.is_file():
            loaded = joblib.load(self.model_path)
            if not isinstance(loaded, dict) or loaded.get("feature_names") != MODEL_FEATURES:
                raise RuntimeError("Model feature schema does not match sentra.behavior.v1")
            self.artifact = loaded
        self.thresholds = (
            float(os.getenv("SENTRA_SUSPICIOUS_THRESHOLD", "0.35")),
            float(os.getenv("SENTRA_HIGH_RISK_THRESHOLD", "0.60")),
            float(os.getenv("SENTRA_RANSOMWARE_THRESHOLD", "0.82")),
        )
        if not 0 <= self.thresholds[0] < self.thresholds[1] < self.thresholds[2] <= 1:
            raise ValueError("Sentra risk thresholds must be ordered within [0, 1]")

    @property
    def ready(self) -> bool:
        return self.artifact is not None

    @property
    def version(self) -> str | None:
        return str(self.artifact["model_version"]) if self.artifact else None

    def predict(self, features: BehaviorFeatures) -> dict[str, Any]:
        if self.artifact is None:
            raise HTTPException(status_code=503, detail="No trained model artifact is installed")

        estimator = self.artifact["estimator"]
        row = np.array([features.model_vector()], dtype=float)
        imputer = estimator.named_steps["imputer"]
        classifier = estimator.named_steps["classifier"]
        transformed_row = imputer.transform(row)
        classes = list(classifier.classes_)
        score = float(classifier.predict_proba(transformed_row)[0][classes.index("ransomware")])
        model_label = str(classifier.predict(transformed_row)[0])
        suspicious_threshold, high_risk_threshold, ransomware_threshold = self.thresholds
        risk_level = "Benign" if score < suspicious_threshold else "Suspicious" if score < high_risk_threshold else "High Risk" if score < ransomware_threshold else "Ransomware Suspected"

        contributions: list[dict[str, Any]] = []
        try:
            explainer = shap.TreeExplainer(classifier)
            shap_values = explainer.shap_values(transformed_row)
            class_index = classes.index("ransomware")
            if isinstance(shap_values, list):
                local_values = np.asarray(shap_values[class_index])[0]
            else:
                values = np.asarray(shap_values)
                local_values = values[0, :, class_index] if values.ndim == 3 else values[0]
            indicator_features = list(getattr(imputer.indicator_, "features_", []))
            feature_names = MODEL_FEATURES + [f"{MODEL_FEATURES[index]}_was_missing" for index in indicator_features]
            ranked = sorted(enumerate(local_values), key=lambda item: abs(float(item[1])), reverse=True)[:5]
            contributions = [
                {"feature": feature_names[index], "value": float(transformed_row[0, index]), "impact": float(value)}
                for index, value in ranked
            ]
        except (ValueError, TypeError, IndexError):
            contributions = []

        return {
            "prediction": model_label,
            "modelScore": round(score, 4),
            "scoreMeaning": "uncalibrated model score; not a probability",
            "riskLevel": risk_level,
            "threatType": "Ransomware behavior" if model_label == "ransomware" else "Benign activity",
            "severity": "critical" if risk_level == "Ransomware Suspected" else "high" if risk_level == "High Risk" else "medium" if risk_level == "Suspicious" else "low",
            "contributingFeatures": contributions,
            "recommendedResponse": "Escalate for analyst review; response providers remain disabled by default",
            "modelVersion": self.version,
            "detectionTimestamp": datetime.now(timezone.utc).isoformat(),
            "provider": "sentra-sklearn-model",
        }
