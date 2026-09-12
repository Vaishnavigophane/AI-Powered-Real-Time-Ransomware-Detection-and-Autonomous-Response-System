"""
Monitor API Routes
POST /api/monitor/start  - Start system monitoring
POST /api/monitor/stop   - Stop system monitoring
GET  /api/monitor/status - Get monitoring status
GET  /api/monitor/events - Get recent events (SSE stream)
"""

import asyncio
import json
from collections import deque
from fastapi import APIRouter
from fastapi.responses import StreamingResponse
from pydantic import BaseModel
from typing import List

from core.monitor import SystemMonitor

router = APIRouter()

_event_queue = deque(maxlen=1000)
_monitor: SystemMonitor = None
_monitoring = False


def _on_event(event: dict):
    _event_queue.append(event)


class MonitorConfig(BaseModel):
    watch_paths: List[str] = ["C:\\Users", "C:\\Windows\\Temp"]


@router.post("/start")
def start_monitoring(config: MonitorConfig):
    global _monitor, _monitoring
    if _monitoring:
        return {"status": "already_running"}
    _monitor = SystemMonitor(callback=_on_event, watch_paths=config.watch_paths)
    _monitor.start()
    _monitoring = True
    return {"status": "started", "watch_paths": config.watch_paths}


@router.post("/stop")
def stop_monitoring():
    global _monitor, _monitoring
    if _monitor and _monitoring:
        _monitor.stop()
        _monitoring = False
        return {"status": "stopped"}
    return {"status": "not_running"}


@router.get("/status")
def get_status():
    return {
        "monitoring": _monitoring,
        "buffered_events": len(_event_queue)
    }


@router.get("/events")
def get_events(limit: int = 100):
    """Returns recent buffered events."""
    events = list(_event_queue)[-limit:]
    return {"events": events, "total": len(_event_queue)}


@router.get("/stream")
async def stream_events():
    """Server-Sent Events stream for real-time event delivery."""
    async def generator():
        last_index = len(_event_queue)
        while True:
            current = list(_event_queue)
            if len(current) > last_index:
                new_events = current[last_index:]
                for ev in new_events:
                    yield f"data: {json.dumps(ev)}\n\n"
                last_index = len(current)
            await asyncio.sleep(0.5)

    return StreamingResponse(generator(), media_type="text/event-stream")
