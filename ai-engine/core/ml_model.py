"""
Behavioral ML Detection Model
Uses PyTorch neural network + Scikit-learn Random Forest ensemble.
Trained on RanDS dataset features.
"""

import os
import numpy as np
import joblib
import torch
import torch.nn as nn
from sklearn.ensemble import RandomForestClassifier, GradientBoostingClassifier, VotingClassifier
from sklearn.preprocessing import StandardScaler
from sklearn.pipeline import Pipeline
from typing import Dict, Any, Tuple

MODEL_PATH = os.path.join(os.path.dirname(__file__), "..", "models", "ransomware_model.pkl")
NN_MODEL_PATH = os.path.join(os.path.dirname(__file__), "..", "models", "ransomware_nn.pt")
SCALER_PATH = os.path.join(os.path.dirname(__file__), "..", "models", "scaler.pkl")

INPUT_DIM = 16  # matches feature_extractor output


class RansomwareNet(nn.Module):
    """Feedforward neural network for ransomware detection."""

    def __init__(self, input_dim: int = INPUT_DIM):
        super().__init__()
        self.net = nn.Sequential(
            nn.Linear(input_dim, 64),
            nn.BatchNorm1d(64),
            nn.ReLU(),
            nn.Dropout(0.3),
            nn.Linear(64, 32),
            nn.ReLU(),
            nn.Dropout(0.2),
            nn.Linear(32, 16),
            nn.ReLU(),
            nn.Linear(16, 1),
            nn.Sigmoid()
        )

    def forward(self, x: torch.Tensor) -> torch.Tensor:
        return self.net(x)


class EnsembleDetector:
    """
    Ensemble of:
    - Random Forest
    - Gradient Boosting
    - PyTorch Neural Network
    Final prediction = majority vote with confidence score.
    """

    def __init__(self):
        self.rf = RandomForestClassifier(n_estimators=200, max_depth=15, random_state=42, n_jobs=-1)
        self.gb = GradientBoostingClassifier(n_estimators=150, learning_rate=0.05, max_depth=5, random_state=42)
        self.scaler = StandardScaler()
        self.nn_model = RansomwareNet(INPUT_DIM)
        self._trained = False

    def train(self, X: np.ndarray, y: np.ndarray):
        X_scaled = self.scaler.fit_transform(X)
        self.rf.fit(X_scaled, y)
        self.gb.fit(X_scaled, y)
        self._train_nn(X_scaled, y)
        self._trained = True
        self._save()

    def _train_nn(self, X: np.ndarray, y: np.ndarray, epochs: int = 50):
        device = torch.device("cuda" if torch.cuda.is_available() else "cpu")
        self.nn_model.to(device)
        optimizer = torch.optim.Adam(self.nn_model.parameters(), lr=0.001, weight_decay=1e-4)
        criterion = nn.BCELoss()

        X_t = torch.tensor(X, dtype=torch.float32).to(device)
        y_t = torch.tensor(y, dtype=torch.float32).unsqueeze(1).to(device)

        self.nn_model.train()
        for _ in range(epochs):
            optimizer.zero_grad()
            out = self.nn_model(X_t)
            loss = criterion(out, y_t)
            loss.backward()
            optimizer.step()

    def predict(self, features: np.ndarray) -> Dict[str, Any]:
        """Returns prediction dict with label and confidence."""
        os.makedirs(os.path.dirname(MODEL_PATH), exist_ok=True)

        if not self._trained:
            # Return safe default if model not trained yet
            return {"label": "benign", "confidence": 0.0, "is_ransomware": False, "votes": {}}

        X = features.reshape(1, -1)
        X_scaled = self.scaler.transform(X)

        # RF prediction
        rf_prob = self.rf.predict_proba(X_scaled)[0][1]
        rf_pred = int(rf_prob >= 0.5)

        # GB prediction
        gb_prob = self.gb.predict_proba(X_scaled)[0][1]
        gb_pred = int(gb_prob >= 0.5)

        # NN prediction
        self.nn_model.eval()
        with torch.no_grad():
            x_t = torch.tensor(X_scaled, dtype=torch.float32)
            nn_prob = float(self.nn_model(x_t).item())
        nn_pred = int(nn_prob >= 0.5)

        # Majority vote
        votes = rf_pred + gb_pred + nn_pred
        avg_confidence = (rf_prob + gb_prob + nn_prob) / 3
        is_ransomware = votes >= 2

        return {
            "label": "ransomware" if is_ransomware else "benign",
            "confidence": round(avg_confidence, 4),
            "is_ransomware": is_ransomware,
            "votes": {
                "random_forest": {"pred": rf_pred, "prob": round(rf_prob, 4)},
                "gradient_boost": {"pred": gb_pred, "prob": round(gb_prob, 4)},
                "neural_net": {"pred": nn_pred, "prob": round(nn_prob, 4)},
            }
        }

    def _save(self):
        os.makedirs(os.path.dirname(MODEL_PATH), exist_ok=True)
        joblib.dump(self.rf, MODEL_PATH.replace(".pkl", "_rf.pkl"))
        joblib.dump(self.gb, MODEL_PATH.replace(".pkl", "_gb.pkl"))
        joblib.dump(self.scaler, SCALER_PATH)
        torch.save(self.nn_model.state_dict(), NN_MODEL_PATH)

    def load(self):
        rf_path = MODEL_PATH.replace(".pkl", "_rf.pkl")
        gb_path = MODEL_PATH.replace(".pkl", "_gb.pkl")
        if os.path.exists(rf_path) and os.path.exists(gb_path) and os.path.exists(SCALER_PATH):
            self.rf = joblib.load(rf_path)
            self.gb = joblib.load(gb_path)
            self.scaler = joblib.load(SCALER_PATH)
            if os.path.exists(NN_MODEL_PATH):
                self.nn_model.load_state_dict(torch.load(NN_MODEL_PATH, map_location="cpu"))
            self._trained = True
            print("[*] Model loaded from disk.")
        else:
            print("[!] No saved model found. Train first.")


# Singleton instance
_detector = EnsembleDetector()
_detector.load()


def get_detector() -> EnsembleDetector:
    return _detector
