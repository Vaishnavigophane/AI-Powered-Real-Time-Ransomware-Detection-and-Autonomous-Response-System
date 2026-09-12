"""
Model Training Script
Trains the ensemble model on the RanDS dataset (or synthetic data for testing).
Run: python train_model.py
"""

import os
import json
import numpy as np
import pandas as pd
from sklearn.model_selection import train_test_split
from sklearn.metrics import classification_report, roc_auc_score
from core.ml_model import EnsembleDetector
from core.explainer import get_explainer

DATASET_PATH = os.path.join(os.path.dirname(__file__), "data", "rands_features.csv")


def generate_synthetic_data(n_samples: int = 2000):
    """
    Generates synthetic training data for demonstration.
    Replace with actual RanDS dataset features in production.
    """
    np.random.seed(42)
    n_features = 16

    # Benign samples: low file ops, few suspicious processes
    n_benign = n_samples // 2
    benign = np.random.normal(
        loc=[5, 8, 1, 2, 0, 3, 2, 0, 15, 50, 3, 2, 0, 0, 0.05, 0.10],
        scale=[3, 5, 1, 1, 0.3, 2, 1, 0.3, 10, 30, 2, 1, 0.3, 0.3, 0.03, 0.05],
        size=(n_benign, n_features)
    ).clip(0)

    # Ransomware samples: high file ops, mass deletions, suspicious processes
    n_ransom = n_samples - n_benign
    ransom = np.random.normal(
        loc=[50, 200, 150, 300, 20, 15, 10, 8, 75, 200, 20, 15, 5, 10, 0.45, 0.55],
        scale=[20, 50, 40, 80, 8, 5, 3, 3, 20, 80, 10, 5, 3, 4, 0.10, 0.12],
        size=(n_ransom, n_features)
    ).clip(0)

    X = np.vstack([benign, ransom]).astype(np.float32)
    y = np.array([0] * n_benign + [1] * n_ransom, dtype=np.int32)

    # Shuffle
    idx = np.random.permutation(len(y))
    return X[idx], y[idx]


def load_rands_features():
    """Load preprocessed RanDS dataset if available."""
    if os.path.exists(DATASET_PATH):
        print(f"[*] Loading dataset from {DATASET_PATH}")
        df = pd.read_csv(DATASET_PATH)
        X = df.drop("label", axis=1).values.astype(np.float32)
        y = df["label"].values.astype(np.int32)
        return X, y
    else:
        print("[!] RanDS dataset not found. Using synthetic data for demonstration.")
        print(f"    Place preprocessed CSV at: {DATASET_PATH}")
        return generate_synthetic_data()


def main():
    print("=" * 60)
    print("  Ransomware Detection Model Training")
    print("=" * 60)

    X, y = load_rands_features()
    print(f"[*] Dataset: {len(y)} samples | Ransomware: {y.sum()} | Benign: {(y==0).sum()}")

    X_train, X_test, y_train, y_test = train_test_split(X, y, test_size=0.2, stratify=y, random_state=42)
    print(f"[*] Train: {len(y_train)} | Test: {len(y_test)}")

    detector = EnsembleDetector()
    print("[*] Training ensemble model...")
    detector.train(X_train, y_train)
    print("[*] Training complete. Model saved.")

    # Evaluate
    print("\n[*] Evaluation on test set:")
    results = [detector.predict(x) for x in X_test]
    y_pred = [1 if r["is_ransomware"] else 0 for r in results]
    y_prob = [r["confidence"] for r in results]

    print(classification_report(y_test, y_pred, target_names=["Benign", "Ransomware"]))
    print(f"ROC-AUC: {roc_auc_score(y_test, y_prob):.4f}")

    # Initialize SHAP explainer
    print("\n[*] Initializing SHAP explainer...")
    explainer = get_explainer()
    explainer.initialize(detector.rf, detector.scaler.transform(X_train))
    print("[*] Done! Model ready for detection.")


if __name__ == "__main__":
    main()
