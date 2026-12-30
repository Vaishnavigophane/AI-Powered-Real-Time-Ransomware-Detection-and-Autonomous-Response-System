from __future__ import annotations

import json
import os
from collections import Counter
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

import joblib
import numpy as np
import shap
from fastapi import HTTPException


class MlranDetector:
    """Real ransomware behavioral classifier trained on the official MLRan RFE dataset."""

    def __init__(
        self,
        model_path: str | None = None,
        metrics_path: str | None = None,
        samples_path: str | None = None,
    ) -> None:
        self.model_path = Path(model_path or os.getenv("MLRAN_MODEL_PATH", "models/mlran-ransomware-v1.joblib"))
        self.metrics_path = Path(metrics_path or os.getenv("MLRAN_METRICS_PATH", "models/mlran-ransomware-v1.metrics.json"))
        self.samples_path = Path(samples_path or os.getenv("MLRAN_SAMPLES_PATH", "models/mlran-demo-samples.json"))

        self.artifact: dict[str, Any] | None = None
        self.metrics: dict[str, Any] | None = None
        self.samples: list[dict[str, Any]] = []
        self.samples_by_id: dict[int, dict[str, Any]] = {}
        self.explainer: Any = None

        self.thresholds = (
            float(os.getenv("SENTRA_SUSPICIOUS_THRESHOLD", "0.35")),
            float(os.getenv("SENTRA_HIGH_RISK_THRESHOLD", "0.60")),
            float(os.getenv("SENTRA_RANSOMWARE_THRESHOLD", "0.80")),
        )

        if self.model_path.is_file():
            loaded = joblib.load(self.model_path)
            if isinstance(loaded, dict) and "estimator" in loaded and "feature_ids" in loaded:
                self.artifact = loaded
                try:
                    self.explainer = shap.TreeExplainer(loaded["estimator"])
                except Exception:
                    self.explainer = None

        if self.metrics_path.is_file():
            try:
                self.metrics = json.loads(self.metrics_path.read_text(encoding="utf-8"))
            except Exception:
                self.metrics = None

        if self.samples_path.is_file():
            try:
                data = json.loads(self.samples_path.read_text(encoding="utf-8"))
                if isinstance(data, list):
                    self.samples = data
                    self.samples_by_id = {int(s["sampleId"]): s for s in data if "sampleId" in s}
            except Exception:
                self.samples = []
                self.samples_by_id = {}

    @property
    def ready(self) -> bool:
        return self.artifact is not None

    @property
    def version(self) -> str | None:
        return str(self.artifact.get("model_version")) if self.artifact else None

    def info(self) -> dict[str, Any]:
        if not self.ready:
            return {
                "ready": False,
                "modelVersion": None,
                "message": "MLRan model artifact not found. Run python train_mlran.py to train on datasets/mlran.",
            }
        return {
            "ready": True,
            "modelVersion": self.version,
            "selectedModel": self.artifact.get("selected_model") if self.artifact else None,
            "featureVersion": self.artifact.get("feature_version") if self.artifact else None,
            "featureCount": len(self.artifact["feature_ids"]) if self.artifact else 0,
            "dataset": self.artifact.get("dataset") if self.artifact else None,
            "metrics": self.metrics,
            "availableSamples": len(self.samples),
        }

    def list_samples(self) -> list[dict[str, Any]]:
        return [
            {
                "sampleId": s["sampleId"],
                "trueLabel": s["trueLabel"],
                "family": s["family"],
                "ransomwareType": s["ransomwareType"],
                "year": s["year"],
                "sha256Prefix": s.get("sha256Prefix", ""),
                "avDetections": s.get("avDetections", "n/a"),
                "activeFeatureCount": s.get("activeFeatureCount", 0),
                "split": s.get("split", "held-out test"),
            }
            for s in self.samples
        ]

    def predict(
        self,
        sample_id: int | None = None,
        features: dict[str, float] | None = None,
        host: str | None = None,
    ) -> dict[str, Any]:
        if self.artifact is None:
            raise HTTPException(status_code=503, detail="MLRan trained model artifact is not installed")

        feature_ids: list[str] = self.artifact["feature_ids"]
        feature_names: list[str] = self.artifact["feature_names"]
        feature_categories: list[str] = self.artifact["feature_categories"]
        estimator = self.artifact["estimator"]

        sample_meta: dict[str, Any] | None = None
        if sample_id is not None:
            if sample_id not in self.samples_by_id:
                raise HTTPException(status_code=404, detail=f"MLRan sample {sample_id} not found in held-out sample catalog")
            sample_meta = self.samples_by_id[sample_id]
            active_map: dict[str, float] = {str(k): float(v) for k, v in sample_meta.get("features", {}).items()}
        elif features is not None:
            active_map = {str(k): float(v) for k, v in features.items()}
        else:
            raise HTTPException(status_code=400, detail="Provide either sampleId or features for MLRan analysis")

        row = np.zeros((1, len(feature_ids)), dtype=np.float32)
        category_counts: Counter[str] = Counter()
        for idx, fid in enumerate(feature_ids):
            val = active_map.get(fid, active_map.get(feature_names[idx], 0.0))
            if val != 0.0:
                row[0, idx] = float(val)
                category_counts[feature_categories[idx]] += 1

        proba = estimator.predict_proba(row)[0]
        score = float(proba[1])
        pred_idx = int(estimator.predict(row)[0])
        prediction = "ransomware" if pred_idx == 1 else "benign"

        suspicious_t, high_t, ransom_t = self.thresholds
        risk_level = (
            "Benign"
            if score < suspicious_t
            else "Suspicious"
            if score < high_t
            else "High Risk"
            if score < ransom_t
            else "Ransomware Suspected"
        )
        severity = (
            "critical"
            if risk_level == "Ransomware Suspected"
            else "high"
            if risk_level == "High Risk"
            else "medium"
            if risk_level == "Suspicious"
            else "low"
        )

        contributing_features: list[dict[str, Any]] = []
        if self.explainer is not None:
            try:
                shap_values = self.explainer.shap_values(row)
                if isinstance(shap_values, list):
                    local_vals = np.asarray(shap_values[1])[0]
                else:
                    arr = np.asarray(shap_values)
                    local_vals = arr[0, :, 1] if arr.ndim == 3 else arr[0]
                ranked = sorted(enumerate(local_vals), key=lambda item: abs(float(item[1])), reverse=True)[:10]
                contributing_features = [
                    {
                        "featureId": feature_ids[idx],
                        "feature": feature_names[idx],
                        "category": feature_categories[idx],
                        "value": round(float(row[0, idx]), 4),
                        "impact": round(float(val), 6),
                        "shapValue": round(float(val), 6),
                        "direction": "positive" if float(val) >= 0 else "negative",
                    }
                    for idx, val in ranked
                ]
            except Exception:
                contributing_features = []

        if not contributing_features and hasattr(estimator, "feature_importances_"):
            importances = estimator.feature_importances_
            ranked = np.argsort(importances)[::-1][:10]
            contributing_features = [
                {
                    "featureId": feature_ids[int(idx)],
                    "feature": feature_names[int(idx)],
                    "category": feature_categories[int(idx)],
                    "value": round(float(row[0, int(idx)]), 4),
                    "impact": round(float(importances[int(idx)]), 6),
                    "shapValue": round(float(importances[int(idx)]), 6),
                    "direction": "positive",
                }
                for idx in ranked
            ]

        threat_type = (
            f"MLRan {sample_meta['ransomwareType'].title()} ({sample_meta['family']})"
            if prediction == "ransomware" and sample_meta and sample_meta.get("trueLabel") == "ransomware"
            else "Ransomware behavioral signature (MLRan)"
            if prediction == "ransomware"
            else "Benign software behavior (MLRan)"
        )
        recommended_response = (
            "Isolate host, block outbound C2 indicators, terminate offending process, and preserve forensic snapshot (simulation mode)."
            if risk_level == "Ransomware Suspected"
            else "Escalate to SOC analyst and monitor endpoint telemetry for encryption bursts."
            if risk_level in {"High Risk", "Suspicious"}
            else "No containment action required; continue baseline monitoring."
        )

        return {
            "prediction": prediction,
            "modelScore": round(score, 4),
            "scoreMeaning": "uncalibrated ensemble model score on MLRan RFE feature space",
            "riskLevel": risk_level,
            "threatType": threat_type,
            "severity": severity,
            "contributingFeatures": contributing_features,
            "categoryBreakdown": dict(category_counts.most_common()),
            "activeFeatureCount": int(np.count_nonzero(row)),
            "totalFeatureCount": len(feature_ids),
            "recommendedResponse": recommended_response,
            "modelVersion": self.version,
            "selectedModel": self.artifact.get("selected_model"),
            "featureVersion": self.artifact.get("feature_version"),
            "detectionTimestamp": datetime.now(timezone.utc).isoformat(),
            "provider": "sentra-mlran-model",
            "host": host or (f"MLRAN-SANDBOX-{sample_id}" if sample_id is not None else "MLRAN-CUSTOM"),
            "sampleMetadata": {
                "sampleId": sample_meta["sampleId"],
                "trueLabel": sample_meta["trueLabel"],
                "family": sample_meta["family"],
                "ransomwareType": sample_meta["ransomwareType"],
                "year": sample_meta["year"],
                "sha256Prefix": sample_meta.get("sha256Prefix", ""),
                "avDetections": sample_meta.get("avDetections", "n/a"),
                "split": sample_meta.get("split", "held-out test"),
            }
            if sample_meta
            else None,
        }
