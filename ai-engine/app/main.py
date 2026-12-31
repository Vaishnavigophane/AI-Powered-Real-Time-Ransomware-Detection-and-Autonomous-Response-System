from fastapi import FastAPI, HTTPException
from pydantic import BaseModel

from app.detector import RansomwareDetector
from app.feature_extractor import BehaviorFeatures
from app.live_detector import LiveBehavioralDetector
from app.mlran_detector import MlranDetector
from app.pytorch_detector import PyTorchMlranDetector
from app.rag_assistant import RagSecurityAssistant
from app.sandbox_scorer import evaluate_network_connections, score_sandbox_features

app = FastAPI(title="Sentra AI Engine", version="3.1.0")
detector = RansomwareDetector()
live_detector = LiveBehavioralDetector()
mlran_detector = MlranDetector()
pytorch_detector = PyTorchMlranDetector()
rag_assistant = RagSecurityAssistant()


class ExplainRequest(BaseModel):
    incidentId: str | None = None
    features: BehaviorFeatures | None = None


class MlranAnalyzeRequest(BaseModel):
    sampleId: int | None = None
    host: str | None = None
    features: dict[str, float] | None = None


class RagChatRequest(BaseModel):
    message: str
    incidentContext: dict | None = None


class SandboxAnalyzeRequest(BaseModel):
    runId: str | None = None
    host: str = "SANDBOX"
    features: dict
    networkSummary: list[dict] = []


class SandboxRunRequest(BaseModel):
    scenario: str = "ransomware_encryption_sim"
    fileCount: int = 12
    targetName: str | None = None


class NetworkEvaluateRequest(BaseModel):
    connections: list[dict] = []


@app.get("/health")
def health():
    any_ready = detector.ready or mlran_detector.ready or pytorch_detector.ready
    rag_status = rag_assistant.status()
    return {
        "status": "ok" if any_ready else "model_unavailable",
        "model": mlran_detector.version or pytorch_detector.version or detector.version,
        "modelReady": any_ready,
        "mlranModelReady": mlran_detector.ready,
        "mlranModelVersion": mlran_detector.version,
        "pytorchModelReady": pytorch_detector.ready,
        "pytorchModelVersion": pytorch_detector.version,
        "windowModelReady": detector.ready,
        "windowModelVersion": detector.version,
        "shapReady": mlran_detector.ready or pytorch_detector.ready,
        "langchainReady": rag_status["langchain"],
        "faissReady": rag_status["faiss"],
        "llamaAvailable": rag_status["llamaAvailable"],
        "dataset": "MLRan (Zenodo 23403681, CC BY 4.0)" if mlran_detector.ready else None,
    }


@app.post("/analyze")
def analyze(features: BehaviorFeatures):
    # Live telemetry is ALWAYS scored by the behavioral + statistical engine when no
    # dedicated window ML model is installed — never substitutes MLRan dataset records.
    if detector.ready:
        ml_result = detector.predict(features)
        live_result = live_detector.analyze(features)
        if float(live_result["modelScore"]) > float(ml_result["modelScore"]):
            live_result["supplementaryMlScore"] = ml_result["modelScore"]
            return live_result
        ml_result["liveRulesTriggered"] = live_result["rulesTriggered"]
        return ml_result
    return live_detector.analyze(features)


@app.post("/explain")
def explain(request: ExplainRequest):
    if request.features is None:
        raise HTTPException(status_code=400, detail="features are required for a local model explanation")
    result = detector.predict(request.features) if detector.ready else live_detector.analyze(request.features)
    return {
        "incidentId": request.incidentId,
        "prediction": result["prediction"],
        "features": result["contributingFeatures"],
        "explanation": result.get("explanation"),
    }


@app.get("/mlran/info")
def mlran_info():
    return mlran_detector.info()


@app.get("/mlran/samples")
def mlran_samples():
    return mlran_detector.list_samples()


@app.post("/mlran/analyze")
def mlran_analyze(request: MlranAnalyzeRequest):
    return mlran_detector.predict(
        sample_id=request.sampleId,
        features=request.features,
        host=request.host,
    )


@app.get("/pytorch/info")
def pytorch_info():
    return pytorch_detector.info()


@app.post("/pytorch/analyze")
def pytorch_analyze(request: MlranAnalyzeRequest):
    return pytorch_detector.predict(
        sample_id=request.sampleId,
        features=request.features,
        host=request.host,
    )


@app.get("/rag/status")
def rag_status():
    return rag_assistant.status()


@app.post("/rag/chat")
def rag_chat(request: RagChatRequest):
    if not request.message.strip():
        raise HTTPException(status_code=400, detail="message cannot be empty")
    return rag_assistant.query(request.message, request.incidentContext)


@app.post("/sandbox/run")
def sandbox_run(request: SandboxRunRequest):
    try:
        from sandbox_runner import SandboxRunner
    except ImportError:
        import sys
        from pathlib import Path

        sandbox_dir = Path(__file__).resolve().parent.parent.parent / "sandbox"
        if sandbox_dir.is_dir():
            sys.path.insert(0, str(sandbox_dir))
        from sandbox_runner import SandboxRunner

    try:
        return SandboxRunner().run(
            scenario=request.scenario,
            file_count=request.fileCount,
            target_name=request.targetName,
            cleanup=True,
        )
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc


@app.post("/sandbox/analyze")
def sandbox_analyze(request: SandboxAnalyzeRequest):
    trained_score = None
    if detector.ready:
        try:
            bf = BehaviorFeatures(host=request.host, **{k: v for k, v in request.features.items() if k in BehaviorFeatures.model_fields})
            trained_result = detector.predict(bf)
            trained_score = trained_result.get("modelScore")
        except Exception:
            trained_score = None
    result = score_sandbox_features(
        features=request.features,
        network_summary=request.networkSummary,
        trained_window_model_ready=detector.ready and trained_score is not None,
        trained_window_score=trained_score,
    )
    result["runId"] = request.runId
    result["host"] = request.host
    return result


@app.post("/network/evaluate")
def network_evaluate(request: NetworkEvaluateRequest):
    return evaluate_network_connections(request.connections)
