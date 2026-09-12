"""
Continuous System Monitor
Monitors: files, processes, registry, network activity in real time.
Uses: psutil, watchdog, scapy, winreg
"""

import os
import time
import threading
import psutil
import winreg
from watchdog.observers import Observer
from watchdog.events import FileSystemEventHandler
from datetime import datetime
from typing import Callable, List, Dict, Any


class FileMonitor(FileSystemEventHandler):
    """Monitors file system events using Watchdog."""

    def __init__(self, callback: Callable):
        self.callback = callback
        self.suspicious_extensions = [
            ".encrypted", ".locked", ".crypto", ".enc", ".ransom",
            ".WNCRY", ".zepto", ".locky", ".cerber", ".crypt"
        ]

    def on_created(self, event):
        if not event.is_directory:
            self._emit("file_created", event.src_path)

    def on_modified(self, event):
        if not event.is_directory:
            self._emit("file_modified", event.src_path)

    def on_deleted(self, event):
        if not event.is_directory:
            self._emit("file_deleted", event.src_path)

    def on_moved(self, event):
        self._emit("file_renamed", event.src_path, dest=event.dest_path)

    def _emit(self, event_type: str, path: str, dest: str = None):
        ext = os.path.splitext(path)[1].lower()
        is_suspicious = ext in self.suspicious_extensions
        self.callback({
            "type": event_type,
            "path": path,
            "dest": dest,
            "extension": ext,
            "suspicious_extension": is_suspicious,
            "timestamp": datetime.utcnow().isoformat()
        })


class ProcessMonitor:
    """Monitors process creation and termination using psutil."""

    SUSPICIOUS_NAMES = [
        "vssadmin", "wbadmin", "bcdedit", "cipher", "sdelete",
        "taskkill", "wmic", "powershell", "cmd", "mshta", "wscript"
    ]

    def __init__(self, callback: Callable):
        self.callback = callback
        self._running = False
        self._seen_pids = set()

    def start(self):
        self._running = True
        thread = threading.Thread(target=self._monitor_loop, daemon=True)
        thread.start()

    def stop(self):
        self._running = False

    def _monitor_loop(self):
        while self._running:
            current_pids = set()
            for proc in psutil.process_iter(['pid', 'name', 'cmdline', 'cpu_percent', 'memory_info']):
                try:
                    info = proc.info
                    pid = info['pid']
                    current_pids.add(pid)

                    if pid not in self._seen_pids:
                        name = (info.get('name') or '').lower()
                        is_suspicious = any(s in name for s in self.SUSPICIOUS_NAMES)
                        self.callback({
                            "type": "process_created",
                            "pid": pid,
                            "name": info.get('name', ''),
                            "cmdline": ' '.join(info.get('cmdline') or []),
                            "suspicious": is_suspicious,
                            "cpu_percent": info.get('cpu_percent', 0),
                            "memory_mb": round(
                                (info.get('memory_info') or psutil._common.pmem(0, 0)).rss / 1e6, 2
                            ),
                            "timestamp": datetime.utcnow().isoformat()
                        })

                except (psutil.NoSuchProcess, psutil.AccessDenied):
                    pass

            # Detect terminated processes
            for pid in self._seen_pids - current_pids:
                self.callback({
                    "type": "process_terminated",
                    "pid": pid,
                    "timestamp": datetime.utcnow().isoformat()
                })

            self._seen_pids = current_pids
            time.sleep(1)


class NetworkMonitor:
    """Monitors network connections using psutil."""

    def __init__(self, callback: Callable):
        self.callback = callback
        self._running = False
        self._seen_connections = set()

    def start(self):
        self._running = True
        thread = threading.Thread(target=self._monitor_loop, daemon=True)
        thread.start()

    def stop(self):
        self._running = False

    def _monitor_loop(self):
        while self._running:
            try:
                connections = psutil.net_connections(kind='inet')
                current = set()
                for conn in connections:
                    if conn.raddr:
                        key = (conn.laddr, conn.raddr, conn.status)
                        current.add(key)
                        if key not in self._seen_connections:
                            self.callback({
                                "type": "new_connection",
                                "local_addr": f"{conn.laddr.ip}:{conn.laddr.port}",
                                "remote_addr": f"{conn.raddr.ip}:{conn.raddr.port}",
                                "status": conn.status,
                                "pid": conn.pid,
                                "timestamp": datetime.utcnow().isoformat()
                            })
                self._seen_connections = current
            except Exception:
                pass
            time.sleep(2)


class RegistryMonitor:
    """Monitors critical Windows registry keys."""

    WATCHED_KEYS = [
        (winreg.HKEY_LOCAL_MACHINE, r"SOFTWARE\Microsoft\Windows\CurrentVersion\Run"),
        (winreg.HKEY_CURRENT_USER, r"SOFTWARE\Microsoft\Windows\CurrentVersion\Run"),
        (winreg.HKEY_LOCAL_MACHINE, r"SOFTWARE\Microsoft\Windows\CurrentVersion\RunOnce"),
    ]

    def __init__(self, callback: Callable):
        self.callback = callback
        self._running = False
        self._snapshots = {}

    def start(self):
        self._running = True
        self._take_snapshots()
        thread = threading.Thread(target=self._monitor_loop, daemon=True)
        thread.start()

    def stop(self):
        self._running = False

    def _take_snapshots(self):
        for hive, path in self.WATCHED_KEYS:
            try:
                key = winreg.OpenKey(hive, path)
                values = {}
                i = 0
                while True:
                    try:
                        name, data, _ = winreg.EnumValue(key, i)
                        values[name] = data
                        i += 1
                    except OSError:
                        break
                winreg.CloseKey(key)
                self._snapshots[f"{hive}\\{path}"] = values
            except Exception:
                pass

    def _monitor_loop(self):
        while self._running:
            for hive, path in self.WATCHED_KEYS:
                try:
                    key = winreg.OpenKey(hive, path)
                    values = {}
                    i = 0
                    while True:
                        try:
                            name, data, _ = winreg.EnumValue(key, i)
                            values[name] = data
                            i += 1
                        except OSError:
                            break
                    winreg.CloseKey(key)

                    snapshot_key = f"{hive}\\{path}"
                    old = self._snapshots.get(snapshot_key, {})

                    for name, data in values.items():
                        if name not in old:
                            self.callback({
                                "type": "registry_added",
                                "key": f"{snapshot_key}\\{name}",
                                "value": str(data)[:200],
                                "timestamp": datetime.utcnow().isoformat()
                            })
                        elif old[name] != data:
                            self.callback({
                                "type": "registry_modified",
                                "key": f"{snapshot_key}\\{name}",
                                "old_value": str(old[name])[:200],
                                "new_value": str(data)[:200],
                                "timestamp": datetime.utcnow().isoformat()
                            })

                    self._snapshots[snapshot_key] = values
                except Exception:
                    pass

            time.sleep(5)


class SystemMonitor:
    """Orchestrates all monitors: file, process, network, registry."""

    def __init__(self, callback: Callable, watch_paths: List[str] = None):
        self.callback = callback
        self.watch_paths = watch_paths or ["C:\\Users", "C:\\Windows\\Temp"]
        self._observers = []
        self._process_monitor = ProcessMonitor(callback)
        self._network_monitor = NetworkMonitor(callback)
        self._registry_monitor = RegistryMonitor(callback)

    def start(self):
        # File monitoring
        handler = FileMonitor(self.callback)
        for path in self.watch_paths:
            if os.path.exists(path):
                observer = Observer()
                observer.schedule(handler, path, recursive=True)
                observer.start()
                self._observers.append(observer)

        # Process, network, registry monitoring
        self._process_monitor.start()
        self._network_monitor.start()
        self._registry_monitor.start()
        print("[*] System Monitor started.")

    def stop(self):
        for obs in self._observers:
            obs.stop()
            obs.join()
        self._process_monitor.stop()
        self._network_monitor.stop()
        self._registry_monitor.stop()
        print("[*] System Monitor stopped.")
