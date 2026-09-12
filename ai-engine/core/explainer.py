"""
SHAP-Based Explainable AI
Generates human-readable explanations for each detection decision.
"""

import numpy as np
import shap
from typing import Dict, Any, List
from core.feature_extractor import FeatureExtractor


class SHAPExplainer:
    """Wraps SHAP TreeExplainer for Random Forest model explanations."""

    def __init__(self):
        self._explainer = None
        self._feature_names = FeatureExtractor().get_feature_names()

    def initialize(self, model, background_data: np.ndarray = None):
        """Initialize SHAP explainer with trained model."""
        try:
            self._explainer = shap.TreeExplainer(model)
            print("[*] SHAP TreeExplainer initialized.")
        except Exception as e:
            print(f"[!] SHAP init failed: {e}")

    def explain(self, features: np.ndarray, scaler=None) -> Dict[str, Any]:
        """
        Returns SHAP values and a human-readable explanation.
        """
        if self._explainer is None:
            return self._fallback_explanation(features)

        try:
            X = features.reshape(1, -1)
            if scaler:
                X = scaler.transform(X)

            shap_values = self._explainer.shap_values(X)

            # For binary classification: shap_values[1] = positive class (ransomware)
            if isinstance(shap_values, list):
                vals = shap_values[1][0]
            else:
                vals = shap_values[0]

            # Pair feature names with SHAP values
            contributions = [
                {
                    "feature": self._feature_names[i],
                    "value": float(features[i]),
                    "shap_value": float(vals[i]),
                    "direction": "increases_risk" if vals[i] > 0 else "decreases_risk"
                }
                for i in range(len(self._feature_names))
            ]

            # Sort by absolute SHAP value
            contributions.sort(key=lambda x: abs(x["shap_value"]), reverse=True)
            top_contributors = contributions[:5]

            return {
                "top_features": top_contributors,
                "all_features": contributions,
                "explanation_text": self._generate_text(top_contributors),
                "base_value": float(self._explainer.expected_value[1] if isinstance(
                    self._explainer.expected_value, list) else self._explainer.expected_value)
            }
        except Exception as e:
            return self._fallback_explanation(features)

    def _generate_text(self, top_contributors: List[Dict]) -> str:
        """Generates natural language explanation from top SHAP contributors."""
        lines = ["Detection was triggered primarily due to:"]
        readable = {
            "file_deleted": "high number of file deletions",
            "file_renamed": "rapid file renaming activity",
            "suspicious_ext_count": "files with ransomware-like extensions",
            "file_modified": "mass file modification",
            "file_created": "unusual file creation rate",
            "proc_created": "many new processes spawned",
            "suspicious_proc_count": "suspicious system processes (e.g. vssadmin, bcdedit)",
            "new_connections": "new outbound network connections",
            "unique_remote_ips": "connections to many unique IPs",
            "registry_modified": "suspicious registry modifications",
            "registry_added": "new registry persistence entries",
            "deletion_ratio": "high ratio of file deletions",
            "rename_ratio": "high ratio of file renames (encryption indicator)",
            "avg_cpu_percent": "high CPU usage by processes",
            "avg_memory_mb": "high memory consumption",
            "proc_terminated": "security tools or processes terminated",
        }
        for c in top_contributors:
            name = readable.get(c["feature"], c["feature"])
            direction = "↑ increased risk" if c["shap_value"] > 0 else "↓ decreased risk"
            lines.append(f"  • {name} (value={c['value']:.2f}) → {direction} ({c['shap_value']:+.4f})")

        return "\n".join(lines)

    def _fallback_explanation(self, features: np.ndarray) -> Dict[str, Any]:
        """Rule-based fallback when SHAP is unavailable."""
        names = self._feature_names
        contributions = [
            {"feature": names[i], "value": float(features[i]), "shap_value": 0.0, "direction": "unknown"}
            for i in range(len(names))
        ]
        return {
            "top_features": contributions[:5],
            "all_features": contributions,
            "explanation_text": "Model explanation unavailable. Detection based on behavioral thresholds.",
            "base_value": 0.5
        }


_explainer = SHAPExplainer()


def get_explainer() -> SHAPExplainer:
    return _explainer
