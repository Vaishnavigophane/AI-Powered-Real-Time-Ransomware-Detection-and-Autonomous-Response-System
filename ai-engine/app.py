"""
FastAPI Application Factory
"""

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from routes.detection import router as detection_router
from routes.response import router as response_router
from routes.monitor import router as monitor_router
from routes.explain import router as explain_router
from routes.assistant import router as assistant_router


def create_app() -> FastAPI:
    app = FastAPI(
        title="Ransomware Detection AI Engine",
        description="Real-time ransomware detection and autonomous response system",
        version="1.0.0"
    )

    app.add_middleware(
        CORSMiddleware,
        allow_origins=["*"],
        allow_credentials=True,
        allow_methods=["*"],
        allow_headers=["*"],
    )

    app.include_router(detection_router, prefix="/api/detection", tags=["Detection"])
    app.include_router(response_router, prefix="/api/response", tags=["Response"])
    app.include_router(monitor_router, prefix="/api/monitor", tags=["Monitor"])
    app.include_router(explain_router, prefix="/api/explain", tags=["Explainability"])
    app.include_router(assistant_router, prefix="/api/assistant", tags=["Assistant"])

    @app.get("/health")
    def health():
        return {"status": "ok", "engine": "ransomware-detection-ai"}

    return app
