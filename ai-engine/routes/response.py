"""
Autonomous Response API Routes
POST /api/response/execute   - Execute autonomous response actions
POST /api/response/kill      - Kill a specific process
POST /api/response/quarantine - Quarantine a specific file
POST /api/response/block-ip  - Block a specific IP
POST /api/response/isolate   - Full network isolation
GET  /api/response/actions   - Get action history
"""

from fastapi import APIRouter
from pydantic import BaseModel
from typing import List, Optional

from core.autonomous_response import get_response_engine
from core.database import get_db

router = APIRouter()


class ExecutePayload(BaseModel):
    detection_result: dict
    events: List[dict]


class KillPayload(BaseModel):
    pid: int


class QuarantinePayload(BaseModel):
    file_path: str


class BlockIPPayload(BaseModel):
    ip: str


@router.post("/execute")
def execute_response(payload: ExecutePayload):
    """Automatically execute all containment actions."""
    engine = get_response_engine()
    result = engine.execute(payload.detection_result, payload.events)

    db = get_db()
    db.log_action(result)

    return result


@router.post("/kill")
def kill_process(payload: KillPayload):
    engine = get_response_engine()
    result = engine.kill_process(payload.pid)
    db = get_db()
    db.log_action(result)
    return result


@router.post("/quarantine")
def quarantine_file(payload: QuarantinePayload):
    engine = get_response_engine()
    result = engine.quarantine_file(payload.file_path)
    db = get_db()
    db.log_action(result)
    return result


@router.post("/block-ip")
def block_ip(payload: BlockIPPayload):
    engine = get_response_engine()
    result = engine.block_ip(payload.ip)
    db = get_db()
    db.log_action(result)
    return result


@router.post("/isolate")
def isolate_network():
    engine = get_response_engine()
    result = engine.isolate_network()
    db = get_db()
    db.log_action(result)
    return result


@router.get("/actions")
def get_actions(limit: int = 50):
    db = get_db()
    return {"actions": db.get_actions(limit=limit)}
