from __future__ import annotations

import json
import os
from collections import Counter
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

import numpy as np
import torch
import torch.nn as nn
from fastapi import HTTPException


class RansomwareMLP(nn.Module):
    def __init__(self, input_dim: int, hidden_1: int = 256, hidden_2: int = 128, dropout: float = 0.30) -> None:
        super().__init__()
        self.network = nn.Sequential(
            nn.Linear(input_dim, hidden_1),
            nn.BatchNorm1d(hidden_1),
            nn.ReLU(),
            nn.Dropout(dropout),
            nn.Linear(hidden_1, hidden_2),
            nn.BatchNorm1d(hidden_2),
            nn.ReLU(),
            nn.Dropout(dropout * 0.75),
            nn.Linear(hidden_2, 64),
            nn.ReLU(),
            nn.Linear(64, 1),
        )

    def forward(self, x: torch.Tensor) -> torch.Tensor:
        return self.network(x).squeeze(-1)


def _category(name: str) -> str:
    if ":" in name:
        return name.split(":", 1)[0].strip().upper()
    if "_" in name:
        return name.split("_", 1)[0].strip().upper()
    return "OTHER"


class PyTorchMlranDetector:
    """Real PyTorch deep-learning behavioral classifier trained on MLRan RFE features."""

    def __init__(
        self,
        model_path: str | None = None,
        metrics_path: str | None = None,
        samples_path: str | None = None,
    ) -> None:
        self.model_path = Path(model_path or os.getenv("PYTORCH_MODEL_PATH", "models/mlran-pytorch-mlp-v1.pt"))
        self.metrics_path = Path(metrics_path or os.getenv("PYTORCH_METRICS_PATH", "models/mlran-pytorch-mlp-v1.metrics.json"))
        self.samples_path = Path(samples_path or os.getenv("MLRAN_SAMPLES_PATH", "models/mlran-demo-samples.json"))

        self.model: RansomwareMLP | None = None
        self.checkpoint: dict[str, Any] | None = None
        self.metrics: dict[str, Any] | None = None
        self.mean: np.ndarray | None = None
        self.std: np.ndarray | None = None
        self.samples_by_id: dict[int, dict[str, Any]] = {}

        if self.model_path.is_file():
            ckpt = torch.load(self.model_path, map_location="cpu", weights_only=False)
            net = RansomwareMLP(input_dim=int(ckpt["input_dim"]))
            net.load_state_dict(ckpt["state_dict"])
            net.eval()
            self.checkpoint = ckpt
            self.model = net
            self.mean = np.array(ckpt["scaler_mean"], dtype=np.float32)
            self.std = np.array(ckpt["scaler_std"], dtype=np.float32)

        if self.metrics_path.is_file():
            try:
                self.metrics = json.loads(self.metrics_path.read_text(encoding="utf-8"))
            except Exception:
                self.metrics = None

        if self.samples_path.is_file():
            try:
                data = json.loads(self.samples_path.read_text(encoding="utf-8"))
                if isinstance(data, list):
                    self.samples_by_id = {int(s["sampleId"]): s for s in data if "sampleId" in s}
            except Exception:
                self.samples_by_id = {}

    @property
    def ready(self) -> bool:
        return self.model is not None and self.checkpoint is not None

    @property
    def version(self) -> str | None:
        return str(self.checkpoint.get("model_version")) if self.checkpoint else None

    def info(self) -> dict[str, Any]:
        if not self.ready:
            return {"ready": False, "modelVersion": None, "message": "PyTorch model artifact not installed."}
        return {
            "ready": True,
            "modelVersion": self.version,
            "framework": self.checkpoint.get("framework"),
            "architecture": self.checkpoint.get("architecture"),
            "featureVersion": self.checkpoint.get("feature_version"),
            "featureCount": int(self.checkpoint.get("input_dim", 0)),
            "dataset": self.checkpoint.get("dataset"),
            "metrics": self.metrics,
        }

    def predict(
        self,
        sample_id: int | None = None,
        features: dict[str, float] | None = None,
        host: str | None = None,
    ) -> dict[str, Any]:
        if not self.ready or self.model is None or self.checkpoint is None or self.mean is None or self.std is None:
            raise HTTPException(status_code=503, detail="PyTorch ransomware model artifact is not installed")

        feature_ids: list[str] = self.checkpoint["feature_ids"]
        feature_names: list[str] = self.checkpoint["feature_names"]
        sample_meta: dict[str, Any] | None = None

        if sample_id is not None:
            if sample_id not in self.samples_by_id:
                raise HTTPException(status_code=404, detail=f"MLRan sample {sample_id} not found")
            sample_meta = self.samples_by_id[sample_id]
            active_map = {str(k): float(v) for k, v in sample_meta.get("features", {}).items()}
        elif features is not None:
            active_map = {str(k): float(v) for k, v in features.items()}
        else:
            raise HTTPException(status_code=400, detail="Provide sampleId or features for PyTorch analysis")

        raw = np.zeros((1, len(feature_ids)), dtype=np.float32)
        category_counts: Counter[str] = Counter()
        for idx, fid in enumerate(feature_ids):
            val = active_map.get(fid, active_map.get(feature_names[idx], 0.0))
            if val != 0.0:
                raw[0, idx] = float(val)
                category_counts[_category(feature_names[idx])] += 1

        scaled = (raw - self.mean) / self.std
        x_tensor = torch.tensor(scaled, dtype=torch.float32, requires_grad=True)
        logit = self.model(x_tensor)
        prob = torch.sigmoid(logit)
        score = float(prob.item())

        # Local gradient * input attribution (InputXGrad — fast neural SHAP-style attribution)
        logit.backward()
        grads = x_tensor.grad.detach().numpy()[0] if x_tensor.grad is not None else np.zeros(len(feature_ids))
        attributions = grads * scaled[0]
        ranked = sorted(enumerate(attributions), key=lambda item: abs(float(item[1])), reverse=True)[:10]

        contributing = [
            {
                "featureId": feature_ids[idx],
                "feature": feature_names[idx],
                "category": _category(feature_names[idx]),
                "value": round(float(raw[0, idx]), 4),
                "impact": round(float(val), 6),
                "shapValue": round(float(val), 6),
                "direction": "positive" if float(val) >= 0 else "negative",
            }
            for idx, val in ranked
        ]

        prediction = "ransomware" if score >= 0.5 else "benign"
        risk_level = (
            "Benign" if score < 0.35 else "Suspicious" if score < 0.60 else "High Risk" if score < 0.80 else "Ransomware Suspected"
        )
        severity = (
            "critical" if risk_level == "Ransomware Suspected" else "high" if risk_level == "High Risk" else "medium" if risk_level == "Suspicious" else "low"
        )
        threat_type = (
            f"MLRan {sample_meta['ransomwareType'].title()} ({sample_meta['family']})"
            if prediction == "ransomware" and sample_meta and sample_meta.get("trueLabel") == "ransomware"
            else "Ransomware behavior (PyTorch MLP)"
            if prediction == "ransomware"
            else "Benign software behavior (PyTorch MLP)"
        )

        return {
            "prediction": prediction,
            "modelScore": round(score, 4),
            "scoreMeaning": "uncalibrated sigmoid score from PyTorch MLP on MLRan RFE feature space",
            "riskLevel": risk_level,
            "threatType": threat_type,
            "severity": severity,
            "contributingFeatures": contributing,
            "attributionMethod": "gradient_x_input",
            "categoryBreakdown": dict(category_counts.most_common()),
            "activeFeatureCount": int(np.count_nonzero(raw)),
            "totalFeatureCount": len(feature_ids),
            "recommendedResponse": (
                "Isolate host, block outbound indicators, terminate suspicious process, preserve forensic snapshot (simulation mode)."
                if risk_level == "Ransomware Suspected"
                else "Monitor endpoint telemetry and escalate for analyst review."
                if risk_level in {"High Risk", "Suspicious"}
                else "No containment action required."
            ),
            "modelVersion": self.version,
            "selectedModel": "pytorch_mlp",
            "framework": self.checkpoint.get("framework"),
            "featureVersion": self.checkpoint.get("feature_version"),
            "detectionTimestamp": datetime.now(timezone.utc).isoformat(),
            "provider": "sentra-pytorch-model",
            "host": host or (f"MLRAN-PYTORCH-{sample_id}" if sample_id is not None else "MLRAN-CUSTOM"),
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
