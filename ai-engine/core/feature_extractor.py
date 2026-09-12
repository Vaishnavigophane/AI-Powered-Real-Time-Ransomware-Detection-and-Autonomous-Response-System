"""
Feature Extractor
Converts raw system events into a behavioral feature vector for ML model input.
"""

import numpy as np
from collections import defaultdict, deque
from typing import List, Dict, Any


class FeatureExtractor:
    """
    Maintains a sliding window of events and computes behavioral feature vectors.
    Window size: 30 seconds of events.
    """

    WINDOW_SIZE = 30  # seconds worth of events

    def __init__(self):
        self._events = deque(maxlen=500)

    def add_event(self, event: Dict[str, Any]):
        self._events.append(event)

    def extract(self) -> np.ndarray:
        """Returns a 1D numpy feature vector from recent events."""
        events = list(self._events)

        # --- File features ---
        file_created = sum(1 for e in events if e.get("type") == "file_created")
        file_modified = sum(1 for e in events if e.get("type") == "file_modified")
        file_deleted = sum(1 for e in events if e.get("type") == "file_deleted")
        file_renamed = sum(1 for e in events if e.get("type") == "file_renamed")
        suspicious_ext = sum(1 for e in events if e.get("suspicious_extension", False))

        # --- Process features ---
        proc_created = sum(1 for e in events if e.get("type") == "process_created")
        proc_terminated = sum(1 for e in events if e.get("type") == "process_terminated")
        suspicious_proc = sum(1 for e in events if e.get("type") == "process_created" and e.get("suspicious", False))
        avg_cpu = np.mean([e.get("cpu_percent", 0) for e in events if e.get("type") == "process_created"] or [0])
        avg_mem = np.mean([e.get("memory_mb", 0) for e in events if e.get("type") == "process_created"] or [0])

        # --- Network features ---
        new_connections = sum(1 for e in events if e.get("type") == "new_connection")
        unique_remote_ips = len(set(
            e.get("remote_addr", "").split(":")[0]
            for e in events if e.get("type") == "new_connection"
        ))

        # --- Registry features ---
        reg_added = sum(1 for e in events if e.get("type") == "registry_added")
        reg_modified = sum(1 for e in events if e.get("type") == "registry_modified")

        # --- Aggregate ratios ---
        total_file_ops = file_created + file_modified + file_deleted + file_renamed + 1
        deletion_ratio = file_deleted / total_file_ops
        rename_ratio = file_renamed / total_file_ops

        feature_vector = np.array([
            file_created,
            file_modified,
            file_deleted,
            file_renamed,
            suspicious_ext,
            proc_created,
            proc_terminated,
            suspicious_proc,
            avg_cpu,
            avg_mem,
            new_connections,
            unique_remote_ips,
            reg_added,
            reg_modified,
            deletion_ratio,
            rename_ratio,
        ], dtype=np.float32)

        return feature_vector

    def get_feature_names(self) -> List[str]:
        return [
            "file_created",
            "file_modified",
            "file_deleted",
            "file_renamed",
            "suspicious_ext_count",
            "proc_created",
            "proc_terminated",
            "suspicious_proc_count",
            "avg_cpu_percent",
            "avg_memory_mb",
            "new_connections",
            "unique_remote_ips",
            "registry_added",
            "registry_modified",
            "deletion_ratio",
            "rename_ratio",
        ]
