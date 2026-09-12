"""
Detection API Routes
POST /api/detection/analyze  - Analyze feature vector and return prediction
GET  /api/detection/status   - Get current detection status
POST /api/detection/train    - Trigger model training
"""

from fastapi import APIRouter
from pydantic import BaseModel
from typing import List, Optional
import numpy as np

from core.ml_model import get_detector
from core.feature_extractor import FeatureExtractor
from core.explainer import get_explainer
from core.database import get_db

router = APIRouter()

_extractor = FeatureExtractor()
_event_buffer = []


class EventPayload(BaseModel):
    events: List[dict]


class TrainPayload(BaseModel):
    X: List[List[float]]
    y: List[int]


@router.post("/analyze")
def analyze_events(payload: EventPayload):
    """Ingest events, extract features, run ML detection, return result."""
    global _event_buffer

    for ev in payload.events:
        _extractor.add_event(ev)
        _event_buffer.append(ev)

    features = _extractor.extract()
    detector = get_detector()
    result = detector.predict(features)

    # SHAP explanation
    explainer = get_explainer()
    explanation = explainer.explain(features, scaler=detector.scaler if detector._trained else None)

    response = {
        "detection": result,
        "features": features.tolist(),
        "feature_names": _extractor.get_feature_names(),
        "explanation": explanation,
    }

    # Log to MongoDB
    db = get_db()
    incident = {
        **result,
        "features": features.tolist(),
        "explanation": explanation,
        "event_count": len(payload.events)
    }
    db.log_incident(incident)

    return response


@router.get("/status")
def get_status():
    """Returns detection system status and stats."""
    db = get_db()
    stats = db.get_stats()
    detector = get_detector()
    return {
        "model_trained": detector._trained,
        "stats": stats
    }


@router.post("/train")
def train_model(payload: TrainPayload):
    """Trains the ML model with provided labeled data."""
    X = np.array(payload.X, dtype=np.float32)
    y = np.array(payload.y, dtype=np.int32)
    detector = get_detector()
    detector.train(X, y)

    # Re-initialize SHAP explainer after training
    explainer = get_explainer()
    explainer.initialize(detector.rf, X)

    return {"status": "trained", "samples": len(y), "ransomware": int(y.sum()), "benign": int((y == 0).sum())}


@router.get("/incidents")
def get_incidents(limit: int = 50, skip: int = 0):
    db = get_db()
    return {"incidents": db.get_incidents(limit=limit, skip=skip)}
