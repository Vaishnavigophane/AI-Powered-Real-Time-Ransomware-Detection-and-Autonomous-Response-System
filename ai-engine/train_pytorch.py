from __future__ import annotations

import argparse
import json
from pathlib import Path
from typing import Any

import numpy as np
import pandas as pd
import torch
import torch.nn as nn
from sklearn.metrics import (
    accuracy_score,
    confusion_matrix,
    f1_score,
    precision_score,
    recall_score,
    roc_auc_score,
)
from sklearn.model_selection import train_test_split
from torch.utils.data import DataLoader, TensorDataset

MODEL_VERSION = "mlran-pytorch-mlp-v1"
META_COLUMNS = ["sample_id", "sample_type", "family_label", "type_label"]


class RansomwareMLP(nn.Module):
    """Deep behavioral ransomware classifier (PyTorch) for MLRan 483 RFE features."""

    def __init__(self, input_dim: int, hidden_1: int = 256, hidden_2: int = 128, dropout: float = 0.30) -> None:
        super().__init__()
        self.network = nn.Sequential(
            nn.Linear(input_dim, hidden_1),
            nn.BatchNorm1d(hidden_1),
            nn.ReLU(),
            nn.Dropout(dropout),
            nn.Linear(hidden_1, hidden_2),
            nn.BatchNorm1d(hidden_2),
            nn.ReLU(),
            nn.Dropout(dropout * 0.75),
            nn.Linear(hidden_2, 64),
            nn.ReLU(),
            nn.Linear(64, 1),
        )

    def forward(self, x: torch.Tensor) -> torch.Tensor:
        return self.network(x).squeeze(-1)


def evaluate(model: nn.Module, x: np.ndarray, y: np.ndarray, threshold: float = 0.5) -> dict[str, Any]:
    model.eval()
    with torch.no_grad():
        logits = model(torch.tensor(x, dtype=torch.float32))
        probs = torch.sigmoid(logits).cpu().numpy()
    preds = (probs >= threshold).astype(int)
    cm = confusion_matrix(y, preds, labels=[0, 1])
    tn, fp, fn, tp = (int(v) for v in cm.ravel())
    return {
        "samples": int(len(y)),
        "benign_count": int((y == 0).sum()),
        "ransomware_count": int((y == 1).sum()),
        "accuracy": round(float(accuracy_score(y, preds)), 6),
        "precision_macro": round(float(precision_score(y, preds, average="macro", zero_division=0)), 6),
        "recall_macro": round(float(recall_score(y, preds, average="macro", zero_division=0)), 6),
        "f1_macro": round(float(f1_score(y, preds, average="macro", zero_division=0)), 6),
        "precision_ransomware": round(float(precision_score(y, preds, pos_label=1, zero_division=0)), 6),
        "recall_ransomware": round(float(recall_score(y, preds, pos_label=1, zero_division=0)), 6),
        "f1_ransomware": round(float(f1_score(y, preds, pos_label=1, zero_division=0)), 6),
        "false_positive_rate": round(float(fp / max(1, fp + tn)), 6),
        "false_negative_rate": round(float(fn / max(1, fn + tp)), 6),
        "roc_auc": round(float(roc_auc_score(y, probs)), 6),
        "labels": ["benign", "ransomware"],
        "confusion_matrix": cm.tolist(),
        "true_negatives": tn,
        "false_positives": fp,
        "false_negatives": fn,
        "true_positives": tp,
    }


def main() -> None:
    parser = argparse.ArgumentParser(description="Train PyTorch MLP behavioral classifier on MLRan RFE dataset")
    parser.add_argument("--data-dir", type=Path, default=Path("datasets/mlran"))
    parser.add_argument("--model-out", type=Path, default=Path("models/mlran-pytorch-mlp-v1.pt"))
    parser.add_argument("--metrics-out", type=Path, default=Path("models/mlran-pytorch-mlp-v1.metrics.json"))
    parser.add_argument("--epochs", type=int, default=35)
    parser.add_argument("--batch-size", type=int, default=64)
    parser.add_argument("--seed", type=int, default=42)
    args = parser.parse_args()

    torch.manual_seed(args.seed)
    np.random.seed(args.seed)

    train_path = args.data_dir / "MLRan_X_train_RFE.csv"
    test_path = args.data_dir / "MLRan_X_test_RFE.csv"
    dict_path = args.data_dir / "RFE_selected_feature_names_dic.json"
    for p in (train_path, test_path, dict_path):
        if not p.is_file():
            raise SystemExit(f"Missing required MLRan file: {p}")

    train_df = pd.read_csv(train_path)
    test_df = pd.read_csv(test_path)
    feature_dict: dict[str, str] = json.loads(dict_path.read_text(encoding="utf-8"))
    feature_ids = [c for c in train_df.columns if c not in META_COLUMNS]
    feature_names = [feature_dict.get(fid, f"feature_{fid}") for fid in feature_ids]

    overlap = set(train_df["sample_id"]).intersection(set(test_df["sample_id"]))
    if overlap:
        raise SystemExit(f"Train/test sample overlap detected: {len(overlap)}")

    x_full = train_df[feature_ids].to_numpy(dtype=np.float32)
    y_full = train_df["sample_type"].to_numpy(dtype=np.int64)
    x_test = test_df[feature_ids].to_numpy(dtype=np.float32)
    y_test = test_df["sample_type"].to_numpy(dtype=np.int64)

    # Validation split taken strictly from training set for early stopping
    x_tr, x_val, y_tr, y_val = train_test_split(x_full, y_full, test_size=0.15, stratify=y_full, random_state=args.seed)

    # Fit standard scaling stats on train split only (handles non-binary counts safely)
    mean = x_tr.mean(axis=0).astype(np.float32)
    std = x_tr.std(axis=0).astype(np.float32)
    std[std < 1e-6] = 1.0

    def scale(arr: np.ndarray) -> np.ndarray:
        return (arr - mean) / std

    x_tr_s, x_val_s, x_test_s = scale(x_tr), scale(x_val), scale(x_test)

    loader = DataLoader(
        TensorDataset(torch.tensor(x_tr_s, dtype=torch.float32), torch.tensor(y_tr, dtype=torch.float32)),
        batch_size=args.batch_size,
        shuffle=True,
    )

    pos_count = float((y_tr == 1).sum())
    neg_count = float((y_tr == 0).sum())
    pos_weight = torch.tensor([neg_count / max(1.0, pos_count)], dtype=torch.float32)

    model = RansomwareMLP(input_dim=len(feature_ids))
    criterion = nn.BCEWithLogitsLoss(pos_weight=pos_weight)
    optimizer = torch.optim.AdamW(model.parameters(), lr=1e-3, weight_decay=1e-3)

    best_f1 = -1.0
    best_state: dict[str, Any] | None = None
    best_epoch = 0
    patience = 7
    stale = 0
    history: list[dict[str, float]] = []

    for epoch in range(1, args.epochs + 1):
        model.train()
        total_loss = 0.0
        for bx, by in loader:
            optimizer.zero_grad()
            logits = model(bx)
            loss = criterion(logits, by)
            loss.backward()
            optimizer.step()
            total_loss += float(loss.item()) * len(bx)
        val_m = evaluate(model, x_val_s, y_val)
        history.append({"epoch": epoch, "train_loss": round(total_loss / len(x_tr), 5), "val_f1": val_m["f1_macro"], "val_auc": val_m["roc_auc"]})
        if val_m["f1_macro"] > best_f1:
            best_f1 = val_m["f1_macro"]
            best_epoch = epoch
            best_state = {k: v.clone() for k, v in model.state_dict().items()}
            stale = 0
        else:
            stale += 1
            if stale >= patience:
                break

    if best_state is not None:
        model.load_state_dict(best_state)

    val_metrics = evaluate(model, x_val_s, y_val)
    test_metrics = evaluate(model, x_test_s, y_test)

    args.model_out.parent.mkdir(parents=True, exist_ok=True)
    args.metrics_out.parent.mkdir(parents=True, exist_ok=True)

    torch.save(
        {
            "model_version": MODEL_VERSION,
            "feature_version": "mlran.rfe.483.v1",
            "input_dim": len(feature_ids),
            "feature_ids": feature_ids,
            "feature_names": feature_names,
            "scaler_mean": mean.tolist(),
            "scaler_std": std.tolist(),
            "state_dict": model.state_dict(),
            "architecture": "MLP(483 -> 256 -> 128 -> 64 -> 1) + BatchNorm + ReLU + Dropout",
            "framework": f"PyTorch {torch.__version__}",
            "dataset": {
                "name": "MLRan",
                "zenodoRecord": "23403681",
                "doi": "10.1016/j.jnca.2026.104475",
                "license": "CC BY 4.0",
            },
        },
        args.model_out,
    )

    report = {
        "model_version": MODEL_VERSION,
        "framework": f"PyTorch {torch.__version__}",
        "architecture": "MLP(483 -> 256 -> 128 -> 64 -> 1) + BatchNorm + ReLU + Dropout",
        "best_epoch": best_epoch,
        "epochs_run": len(history),
        "split_samples": {
            "train": int(len(x_tr)),
            "validation": int(len(x_val)),
            "test": int(len(x_test)),
        },
        "validation": val_metrics,
        "held_out_test": test_metrics,
        "training_history": history,
        "dataset": {
            "name": "MLRan",
            "zenodoRecord": "23403681",
            "license": "CC BY 4.0",
        },
        "method": "Official MLRan temporal train/test split; 15% stratified internal validation for early stopping; held-out test evaluated once.",
    }
    args.metrics_out.write_text(json.dumps(report, indent=2), encoding="utf-8")
    print(json.dumps({"model_version": MODEL_VERSION, "best_epoch": best_epoch, "held_out_test": test_metrics}, indent=2))


if __name__ == "__main__":
    main()
