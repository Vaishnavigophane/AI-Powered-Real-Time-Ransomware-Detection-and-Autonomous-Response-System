from __future__ import annotations

import argparse
import json
from collections import Counter
from pathlib import Path
from typing import Any

import joblib
import numpy as np
import pandas as pd
from sklearn.base import clone
from sklearn.ensemble import ExtraTreesClassifier, HistGradientBoostingClassifier, RandomForestClassifier
from sklearn.metrics import (
    accuracy_score,
    confusion_matrix,
    f1_score,
    precision_score,
    recall_score,
    roc_auc_score,
)
from sklearn.model_selection import StratifiedKFold, cross_validate

MODEL_VERSION = "mlran-ransomware-v1"
DATASET_SOURCE = "MLRan: A Behavioural Dataset for Ransomware Analysis and Detection (Zenodo 23403681, CC BY 4.0)"
META_COLUMNS = ["sample_id", "sample_type", "family_label", "type_label"]


def categorize_feature(name: str) -> str:
    if ":" in name:
        return name.split(":", 1)[0].strip().upper()
    if "_" in name:
        return name.split("_", 1)[0].strip().upper()
    return "OTHER"


def evaluate_predictions(estimator: Any, x: np.ndarray, y: np.ndarray) -> dict[str, Any]:
    predicted = estimator.predict(x)
    probabilities = estimator.predict_proba(x)[:, 1]
    cm = confusion_matrix(y, predicted, labels=[0, 1])
    tn, fp, fn, tp = (int(v) for v in cm.ravel())
    return {
        "samples": int(len(y)),
        "benign_count": int((y == 0).sum()),
        "ransomware_count": int((y == 1).sum()),
        "accuracy": round(float(accuracy_score(y, predicted)), 6),
        "precision_macro": round(float(precision_score(y, predicted, average="macro", zero_division=0)), 6),
        "recall_macro": round(float(recall_score(y, predicted, average="macro", zero_division=0)), 6),
        "f1_macro": round(float(f1_score(y, predicted, average="macro", zero_division=0)), 6),
        "precision_ransomware": round(float(precision_score(y, predicted, pos_label=1, zero_division=0)), 6),
        "recall_ransomware": round(float(recall_score(y, predicted, pos_label=1, zero_division=0)), 6),
        "f1_ransomware": round(float(f1_score(y, predicted, pos_label=1, zero_division=0)), 6),
        "false_positive_rate": round(float(fp / max(1, fp + tn)), 6),
        "false_negative_rate": round(float(fn / max(1, fn + tp)), 6),
        "roc_auc": round(float(roc_auc_score(y, probabilities)), 6),
        "labels": ["benign", "ransomware"],
        "confusion_matrix": cm.tolist(),
        "true_negatives": tn,
        "false_positives": fp,
        "false_negatives": fn,
        "true_positives": tp,
    }


def build_demo_samples(
    test_df: pd.DataFrame,
    meta_df: pd.DataFrame,
    feature_ids: list[str],
    estimator: Any,
) -> list[dict[str, Any]]:
    meta_indexed = meta_df.set_index("sample_id")
    probabilities = estimator.predict_proba(test_df[feature_ids].to_numpy(dtype=np.float32))[:, 1]
    enriched = test_df[META_COLUMNS].copy()
    enriched["row_idx"] = np.arange(len(test_df))
    enriched["score"] = probabilities

    # Join human-readable metadata from mlran_dataset_metadata.csv
    def lookup(sid: int, col: str, default: str) -> str:
        if sid in meta_indexed.index:
            val = meta_indexed.loc[sid, col]
            if isinstance(val, pd.Series):
                val = val.iloc[0]
            if pd.notna(val):
                return str(val)
        return default

    enriched["family"] = [lookup(int(s), "ransomware_family", "unknown") for s in enriched["sample_id"]]
    enriched["ransomware_type"] = [lookup(int(s), "ransomware_type", "unknown") for s in enriched["sample_id"]]
    enriched["year"] = [lookup(int(s), "Year", "unknown") for s in enriched["sample_id"]]
    enriched["sha256_prefix"] = [lookup(int(s), "sha256", "")[:12] for s in enriched["sample_id"]]
    enriched["av_detections"] = [lookup(int(s), "detections", "n/a") for s in enriched["sample_id"]]

    chosen_indices: list[int] = []
    # Pick up to 14 distinct ransomware families with high confidence / diverse types
    ransom = enriched[enriched["sample_type"] == 1].sort_values("score", ascending=False)
    seen_families: set[str] = set()
    for _, row in ransom.iterrows():
        fam = str(row["family"]).strip().lower()
        if fam in seen_families and len(seen_families) < 12:
            continue
        chosen_indices.append(int(row["row_idx"]))
        seen_families.add(fam)
        if len(chosen_indices) >= 14:
            break

    # Pick 2 borderline ransomware samples (for honest false-negative / uncertainty discussion)
    borderline_r = enriched[(enriched["sample_type"] == 1) & (enriched["score"] < 0.75)].sort_values("score", ascending=True)
    for _, row in borderline_r.head(2).iterrows():
        idx = int(row["row_idx"])
        if idx not in chosen_indices:
            chosen_indices.append(idx)

    # Pick 8 diverse benign goodware samples (including clear benign and one higher-score edge case)
    benign = enriched[enriched["sample_type"] == 0].sort_values("score", ascending=True)
    for _, row in benign.head(7).iterrows():
        chosen_indices.append(int(row["row_idx"]))
    if len(benign) > 7:
        edge_b = benign.tail(1).iloc[0]
        if int(edge_b["row_idx"]) not in chosen_indices:
            chosen_indices.append(int(edge_b["row_idx"]))

    samples: list[dict[str, Any]] = []
    for idx in chosen_indices:
        meta_row = enriched.iloc[idx]
        feature_row = test_df.iloc[idx]
        label = "ransomware" if int(meta_row["sample_type"]) == 1 else "benign"
        family = str(meta_row["family"])
        if label == "benign":
            family = "Goodware (Benign)"
        nonzero_features = {
            fid: float(feature_row[fid])
            for fid in feature_ids
            if float(feature_row[fid]) != 0.0
        }
        samples.append(
            {
                "sampleId": int(meta_row["sample_id"]),
                "trueLabel": label,
                "family": family,
                "ransomwareType": "benign" if label == "benign" else str(meta_row["ransomware_type"]),
                "year": str(meta_row["year"]),
                "sha256Prefix": str(meta_row["sha256_prefix"]),
                "avDetections": str(meta_row["av_detections"]),
                "activeFeatureCount": len(nonzero_features),
                "split": "held-out test",
                "features": nonzero_features,
            }
        )
    return samples


def main() -> None:
    parser = argparse.ArgumentParser(description="Train Sentra's MLRan behavioral ransomware classifier")
    parser.add_argument("--data-dir", type=Path, default=Path("datasets/mlran"))
    parser.add_argument("--model-out", type=Path, default=Path("models/mlran-ransomware-v1.joblib"))
    parser.add_argument("--metrics-out", type=Path, default=Path("models/mlran-ransomware-v1.metrics.json"))
    parser.add_argument("--samples-out", type=Path, default=Path("models/mlran-demo-samples.json"))
    parser.add_argument("--seed", type=int, default=42)
    args = parser.parse_args()

    train_path = args.data_dir / "MLRan_X_train_RFE.csv"
    test_path = args.data_dir / "MLRan_X_test_RFE.csv"
    meta_path = args.data_dir / "mlran_dataset_metadata.csv"
    dict_path = args.data_dir / "RFE_selected_feature_names_dic.json"
    for p in (train_path, test_path, meta_path, dict_path):
        if not p.is_file():
            raise SystemExit(f"Missing required MLRan file: {p}")

    train_df = pd.read_csv(train_path)
    test_df = pd.read_csv(test_path)
    meta_df = pd.read_csv(meta_path)
    feature_dict: dict[str, str] = json.loads(dict_path.read_text(encoding="utf-8"))

    feature_ids = [col for col in train_df.columns if col not in META_COLUMNS]
    if feature_ids != [col for col in test_df.columns if col not in META_COLUMNS]:
        raise SystemExit("Train and test feature columns do not match")

    # Ensure strict zero sample leakage across official temporal split
    overlap = set(train_df["sample_id"]).intersection(set(test_df["sample_id"]))
    if overlap:
        raise SystemExit(f"Sample ID overlap detected between train and test splits: {len(overlap)}")

    x_train = train_df[feature_ids].to_numpy(dtype=np.float32)
    y_train = train_df["sample_type"].to_numpy(dtype=np.int64)
    x_test = test_df[feature_ids].to_numpy(dtype=np.float32)
    y_test = test_df["sample_type"].to_numpy(dtype=np.int64)

    if not np.isfinite(x_train).all() or not np.isfinite(x_test).all():
        raise SystemExit("Dataset contains NaN or infinite values")

    feature_names = [feature_dict.get(fid, f"feature_{fid}") for fid in feature_ids]
    feature_categories = [categorize_feature(name) for name in feature_names]
    category_counts = dict(Counter(feature_categories).most_common())

    # Model selection strictly on training split via 5-fold stratified CV
    cv = StratifiedKFold(n_splits=5, shuffle=True, random_state=args.seed)
    candidates = {
        "random_forest": RandomForestClassifier(
            n_estimators=300, class_weight="balanced", random_state=args.seed, n_jobs=-1
        ),
        "extra_trees": ExtraTreesClassifier(
            n_estimators=300, class_weight="balanced", random_state=args.seed, n_jobs=-1
        ),
        "hist_gradient_boosting": HistGradientBoostingClassifier(
            max_iter=250, learning_rate=0.08, max_depth=10, random_state=args.seed
        ),
    }

    cv_results: dict[str, dict[str, float]] = {}
    for name, clf in candidates.items():
        scores = cross_validate(
            clf,
            x_train,
            y_train,
            cv=cv,
            scoring=["accuracy", "precision_macro", "recall_macro", "f1_macro", "roc_auc"],
            n_jobs=1,
        )
        cv_results[name] = {
            "accuracy_mean": round(float(scores["test_accuracy"].mean()), 6),
            "precision_macro_mean": round(float(scores["test_precision_macro"].mean()), 6),
            "recall_macro_mean": round(float(scores["test_recall_macro"].mean()), 6),
            "f1_macro_mean": round(float(scores["test_f1_macro"].mean()), 6),
            "roc_auc_mean": round(float(scores["test_roc_auc"].mean()), 6),
        }

    selected_name = max(cv_results, key=lambda n: cv_results[n]["f1_macro_mean"])
    selected = clone(candidates[selected_name])
    selected.fit(x_train, y_train)

    # Single final evaluation on the held-out temporal test split
    test_metrics = evaluate_predictions(selected, x_test, y_test)

    top_global_features: list[dict[str, Any]] = []
    if hasattr(selected, "feature_importances_"):
        importances = selected.feature_importances_
        ranked = np.argsort(importances)[::-1][:15]
        top_global_features = [
            {
                "id": feature_ids[int(i)],
                "name": feature_names[int(i)],
                "category": feature_categories[int(i)],
                "importance": round(float(importances[int(i)]), 6),
            }
            for i in ranked
        ]

    # Compute dataset family and year span from metadata
    ransom_meta = meta_df[meta_df["sample_type"] == 1]
    families = sorted(str(f) for f in ransom_meta["ransomware_family"].dropna().unique())
    years = pd.to_numeric(meta_df["Year"], errors="coerce").dropna().astype(int)
    year_range = [int(years.min()), int(years.max())] if len(years) else []

    args.model_out.parent.mkdir(parents=True, exist_ok=True)
    args.metrics_out.parent.mkdir(parents=True, exist_ok=True)
    args.samples_out.parent.mkdir(parents=True, exist_ok=True)

    artifact = {
        "model_version": MODEL_VERSION,
        "feature_version": "mlran.rfe.483.v1",
        "selected_model": selected_name,
        "feature_ids": feature_ids,
        "feature_names": feature_names,
        "feature_categories": feature_categories,
        "labels": ["benign", "ransomware"],
        "estimator": selected,
        "dataset": {
            "name": "MLRan",
            "zenodoRecord": "23403681",
            "doi": "10.1016/j.jnca.2026.104475",
            "license": "CC BY 4.0",
            "source": DATASET_SOURCE,
        },
    }
    joblib.dump(artifact, args.model_out)

    report = {
        "model_version": MODEL_VERSION,
        "feature_version": "mlran.rfe.483.v1",
        "selected_model": selected_name,
        "dataset": artifact["dataset"],
        "feature_count": len(feature_ids),
        "feature_groups": category_counts,
        "split_samples": {
            "train": int(len(train_df)),
            "train_benign": int((y_train == 0).sum()),
            "train_ransomware": int((y_train == 1).sum()),
            "test": int(len(test_df)),
            "test_benign": int((y_test == 0).sum()),
            "test_ransomware": int((y_test == 1).sum()),
        },
        "family_count": len(families),
        "year_range": year_range,
        "cross_validation_5fold": cv_results,
        "held_out_test": test_metrics,
        "top_global_features": top_global_features,
        "method": "Official MLRan temporal train/test split; 5-fold stratified CV on training set only; held-out test evaluated once.",
    }
    args.metrics_out.write_text(json.dumps(report, indent=2), encoding="utf-8")

    demo_samples = build_demo_samples(test_df, meta_df, feature_ids, selected)
    args.samples_out.write_text(json.dumps(demo_samples, indent=2), encoding="utf-8")

    print(json.dumps({
        "model_version": MODEL_VERSION,
        "selected_model": selected_name,
        "held_out_test": test_metrics,
        "demo_samples": len(demo_samples),
        "model_out": str(args.model_out),
    }, indent=2))


if __name__ == "__main__":
    main()
