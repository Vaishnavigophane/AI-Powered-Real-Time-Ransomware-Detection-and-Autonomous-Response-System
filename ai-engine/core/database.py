"""
MongoDB Database Layer
Stores incidents, detections, and actions.
"""

import os
from datetime import datetime
from typing import Dict, Any, List, Optional
from pymongo import MongoClient, DESCENDING
from pymongo.errors import ConnectionFailure

MONGO_URI = os.getenv("MONGO_URI", "mongodb://localhost:27017")
DB_NAME = "ransomware_detection"


class Database:
    def __init__(self):
        self._client = None
        self._db = None
        self._connected = False

    def connect(self):
        try:
            self._client = MongoClient(MONGO_URI, serverSelectionTimeoutMS=3000)
            self._client.admin.command("ping")
            self._db = self._client[DB_NAME]
            self._connected = True
            print(f"[*] Connected to MongoDB: {MONGO_URI}")
        except ConnectionFailure as e:
            print(f"[!] MongoDB connection failed: {e}. Running without persistence.")
            self._connected = False

    def log_incident(self, incident: Dict[str, Any]) -> Optional[str]:
        if not self._connected:
            return None
        incident["created_at"] = datetime.utcnow()
        result = self._db.incidents.insert_one(incident)
        return str(result.inserted_id)

    def get_incidents(self, limit: int = 50, skip: int = 0) -> List[Dict]:
        if not self._connected:
            return []
        cursor = self._db.incidents.find({}, {"_id": 0}).sort("created_at", DESCENDING).skip(skip).limit(limit)
        return list(cursor)

    def get_stats(self) -> Dict[str, Any]:
        if not self._connected:
            return {"total": 0, "ransomware": 0, "benign": 0, "connected": False}
        total = self._db.incidents.count_documents({})
        ransomware = self._db.incidents.count_documents({"is_ransomware": True})
        return {
            "total": total,
            "ransomware": ransomware,
            "benign": total - ransomware,
            "connected": True
        }

    def log_action(self, action: Dict[str, Any]) -> Optional[str]:
        if not self._connected:
            return None
        action["created_at"] = datetime.utcnow()
        result = self._db.actions.insert_one(action)
        return str(result.inserted_id)

    def get_actions(self, limit: int = 50) -> List[Dict]:
        if not self._connected:
            return []
        cursor = self._db.actions.find({}, {"_id": 0}).sort("created_at", DESCENDING).limit(limit)
        return list(cursor)


_db = Database()
_db.connect()


def get_db() -> Database:
    return _db
