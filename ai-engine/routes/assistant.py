"""
LLM Assistant API Routes
POST /api/assistant/query    - Ask security question
POST /api/assistant/init     - Initialize LLM + RAG
GET  /api/assistant/status   - Get assistant status
"""

from fastapi import APIRouter, BackgroundTasks
from pydantic import BaseModel
from typing import Optional

from core.llm_assistant import get_assistant

router = APIRouter()


class QueryPayload(BaseModel):
    question: str
    context: Optional[str] = None


@router.post("/init")
def init_assistant(background_tasks: BackgroundTasks):
    """Initialize the LLM assistant in background."""
    assistant = get_assistant()
    if not assistant._initialized:
        background_tasks.add_task(assistant.initialize)
        return {"status": "initializing", "message": "LLM assistant starting in background..."}
    return {"status": "already_initialized"}


@router.post("/query")
def query_assistant(payload: QueryPayload):
    """Query the LLM assistant with a security question."""
    assistant = get_assistant()
    if not assistant._initialized:
        # Try to initialize synchronously for first query
        assistant.initialize()

    result = assistant.query(payload.question, payload.context)
    return result


@router.get("/status")
def get_status():
    assistant = get_assistant()
    return {
        "initialized": assistant._initialized,
        "model": "llama3.1",
        "embeddings": "sentence-transformers/all-MiniLM-L6-v2",
        "vector_store": "FAISS"
    }
