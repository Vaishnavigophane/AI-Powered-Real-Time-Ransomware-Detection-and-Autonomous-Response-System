"""
Explainability API Routes
POST /api/explain/shap   - Get SHAP explanation for features
GET  /api/explain/features - Get feature names and descriptions
"""

from fastapi import APIRouter
from pydantic import BaseModel
from typing import List
import numpy as np

from core.explainer import get_explainer
from core.ml_model import get_detector
from core.feature_extractor import FeatureExtractor

router = APIRouter()

FEATURE_DESCRIPTIONS = {
    "file_created": "Number of new files created in the monitoring window",
    "file_modified": "Number of existing files modified",
    "file_deleted": "Number of files deleted (high = suspicious)",
    "file_renamed": "Number of files renamed (high = encryption indicator)",
    "suspicious_ext_count": "Files with known ransomware extensions (.encrypted, .locked, etc.)",
    "proc_created": "Number of new processes spawned",
    "proc_terminated": "Number of processes terminated",
    "suspicious_proc_count": "Processes with suspicious names (vssadmin, bcdedit, etc.)",
    "avg_cpu_percent": "Average CPU usage across monitored processes",
    "avg_memory_mb": "Average memory usage across monitored processes",
    "new_connections": "New outbound network connections established",
    "unique_remote_ips": "Number of unique remote IP addresses contacted",
    "registry_added": "New registry keys added (persistence indicator)",
    "registry_modified": "Existing registry keys modified",
    "deletion_ratio": "Ratio of deleted files to total file operations",
    "rename_ratio": "Ratio of renamed files to total file operations",
}


class ExplainPayload(BaseModel):
    features: List[float]


@router.post("/shap")
def get_shap_explanation(payload: ExplainPayload):
    """Returns SHAP explanation for a given feature vector."""
    features = np.array(payload.features, dtype=np.float32)
    detector = get_detector()
    explainer = get_explainer()

    scaler = detector.scaler if detector._trained else None
    explanation = explainer.explain(features, scaler=scaler)

    return {"explanation": explanation}


@router.get("/features")
def get_feature_info():
    """Returns feature names and descriptions."""
    extractor = FeatureExtractor()
    names = extractor.get_feature_names()
    return {
        "features": [
            {"name": name, "description": FEATURE_DESCRIPTIONS.get(name, "")}
            for name in names
        ]
    }
