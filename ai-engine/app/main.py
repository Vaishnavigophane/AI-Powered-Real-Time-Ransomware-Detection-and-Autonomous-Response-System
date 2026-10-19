from fastapi import FastAPI
from pydantic import BaseModel

from app.detector import MockRansomwareDetector
from app.feature_extractor import BehaviorFeatures
from app.shap_explainer import MockShapExplainer

app = FastAPI(title="Sentra AI Engine", version="1.0.0")
detector = MockRansomwareDetector()
explainer = MockShapExplainer()


class ExplainRequest(BaseModel):
    incidentId: str | None = None
    features: BehaviorFeatures | None = None


@app.get("/health")
def health():
    return {"status": "ok", "model": "mock", "shap": "mock"}


@app.post("/analyze")
def analyze(features: BehaviorFeatures):
    return detector.predict(features)


@app.post("/explain")
def explain(request: ExplainRequest):
    return explainer.explain(request.features, request.incidentId)
