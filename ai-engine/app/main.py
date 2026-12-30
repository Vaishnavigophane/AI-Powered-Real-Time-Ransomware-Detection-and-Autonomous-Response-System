from fastapi import FastAPI, HTTPException
from pydantic import BaseModel

from app.detector import RansomwareDetector
from app.feature_extractor import BehaviorFeatures

app = FastAPI(title="Sentra AI Engine", version="1.0.0")
detector = RansomwareDetector()


class ExplainRequest(BaseModel):
    incidentId: str | None = None
    features: BehaviorFeatures | None = None


@app.get("/health")
def health():
    return {"status": "ok" if detector.ready else "model_unavailable", "model": detector.version, "modelReady": detector.ready}


@app.post("/analyze")
def analyze(features: BehaviorFeatures):
    return detector.predict(features)


@app.post("/explain")
def explain(request: ExplainRequest):
    if request.features is None:
        raise HTTPException(status_code=400, detail="features are required for a local model explanation")
    result = detector.predict(request.features)
    return {"incidentId": request.incidentId, "prediction": result["prediction"], "features": result["contributingFeatures"]}
