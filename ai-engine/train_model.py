from __future__ import annotations

import argparse
import json
from pathlib import Path
from typing import Any

import joblib
import numpy as np
import pandas as pd
from sklearn.base import clone
from sklearn.ensemble import ExtraTreesClassifier, RandomForestClassifier
from sklearn.impute import SimpleImputer
from sklearn.metrics import accuracy_score, confusion_matrix, f1_score, precision_score, recall_score, roc_auc_score
from sklearn.model_selection import GroupShuffleSplit
from sklearn.pipeline import Pipeline

from app.feature_extractor import MODEL_FEATURES

MODEL_VERSION = "sentra-ransomware-v1"


def group_split(frame: pd.DataFrame, groups: pd.Series, test_size: float, seed: int) -> tuple[pd.DataFrame, pd.DataFrame]:
    splitter = GroupShuffleSplit(n_splits=1, test_size=test_size, random_state=seed)
    left, right = next(splitter.split(frame, frame["label"], groups))
    return frame.iloc[left].copy(), frame.iloc[right].copy()


def metrics(estimator: Pipeline, data: pd.DataFrame) -> dict[str, Any]:
    x, y = data[MODEL_FEATURES], data["label"]
    predicted = estimator.predict(x)
    classes = list(estimator.classes_)
    result: dict[str, Any] = {
        "samples": int(len(data)),
        "accuracy": float(accuracy_score(y, predicted)),
        "precision_macro": float(precision_score(y, predicted, average="macro", zero_division=0)),
        "recall_macro": float(recall_score(y, predicted, average="macro", zero_division=0)),
        "f1_macro": float(f1_score(y, predicted, average="macro", zero_division=0)),
        "labels": classes,
        "confusion_matrix": confusion_matrix(y, predicted, labels=classes).tolist(),
    }
    if len(classes) == 2 and "ransomware" in classes and y.nunique() == 2:
        probabilities = estimator.predict_proba(x)[:, classes.index("ransomware")]
        truth = (y == "ransomware").astype(int)
        result["false_positive_rate"] = float(((predicted == "ransomware") & (y == "benign")).sum() / max(1, (y == "benign").sum()))
        result["roc_auc"] = float(roc_auc_score(truth, probabilities))
    return result


def main() -> None:
    parser = argparse.ArgumentParser(description="Train and evaluate Sentra's behavioral classifier")
    parser.add_argument("dataset", type=Path, help="CSV mapped to sentra.behavior.v1 feature names")
    parser.add_argument("--model-out", type=Path, default=Path("models/sentra-ransomware-v1.joblib"))
    parser.add_argument("--metrics-out", type=Path, default=Path("models/sentra-ransomware-v1.metrics.json"))
    parser.add_argument("--seed", type=int, default=42)
    args = parser.parse_args()

    frame = pd.read_csv(args.dataset)
    required = set(MODEL_FEATURES) | {"label", "group_id"}
    missing = sorted(required - set(frame.columns))
    if missing:
        raise SystemExit(f"Dataset is missing required columns: {', '.join(missing)}")
    frame = frame[list(MODEL_FEATURES) + ["label", "group_id"]].copy()
    for feature in MODEL_FEATURES:
        try:
            frame[feature] = pd.to_numeric(frame[feature], errors="raise")
        except (TypeError, ValueError) as error:
            raise SystemExit(f"Feature {feature} contains a non-numeric value") from error
        observed = frame[feature].dropna()
        if not np.isfinite(observed.to_numpy(dtype=float)).all():
            raise SystemExit(f"Feature {feature} contains an infinite value")
        if (observed < 0).any():
            raise SystemExit(f"Feature {feature} contains negative values incompatible with the inference schema")
    frame["label"] = frame["label"].astype(str).str.strip().str.lower()
    if set(frame["label"].unique()) != {"benign", "ransomware"}:
        raise SystemExit("label must contain both 'benign' and 'ransomware' classes")
    if frame["group_id"].isna().any() or frame["group_id"].nunique() < 5:
        raise SystemExit("group_id must identify independent source executions and contain at least five groups")

    remaining, test = group_split(frame, frame["group_id"], 0.2, args.seed)
    train, validation = group_split(remaining, remaining["group_id"], 0.25, args.seed + 1)
    required_labels = {"benign", "ransomware"}
    for name, split in (("train", train), ("validation", validation), ("held-out test", test)):
        if set(split["label"].unique()) != required_labels:
            raise SystemExit(f"The {name} split does not contain both labels. Supply more independent group_id values per class or adjust the split seed.")
    train_groups, validation_groups, test_groups = (set(part["group_id"]) for part in (train, validation, test))
    if train_groups & validation_groups or train_groups & test_groups or validation_groups & test_groups:
        raise SystemExit("Group leakage detected between train, validation, and test splits")
    candidates = {
        "extra_trees": ExtraTreesClassifier(n_estimators=400, class_weight="balanced", random_state=args.seed, n_jobs=-1),
        "random_forest": RandomForestClassifier(n_estimators=400, class_weight="balanced", random_state=args.seed, n_jobs=-1),
    }
    evaluated: dict[str, Pipeline] = {}
    validation_metrics: dict[str, dict[str, Any]] = {}
    for name, classifier in candidates.items():
        pipeline = Pipeline([("imputer", SimpleImputer(strategy="median", add_indicator=True)), ("classifier", classifier)])
        pipeline.fit(train[MODEL_FEATURES], train["label"])
        evaluated[name] = pipeline
        validation_metrics[name] = metrics(pipeline, validation)

    selected_name = max(validation_metrics, key=lambda name: validation_metrics[name]["f1_macro"])
    selected = clone(evaluated[selected_name])
    development = pd.concat([train, validation], ignore_index=True)
    selected.fit(development[MODEL_FEATURES], development["label"])
    test_metrics = metrics(selected, test)
    args.model_out.parent.mkdir(parents=True, exist_ok=True)
    args.metrics_out.parent.mkdir(parents=True, exist_ok=True)
    joblib.dump({"model_version": MODEL_VERSION, "feature_version": "sentra.behavior.v1", "feature_names": MODEL_FEATURES,
                 "estimator": selected, "selected_model": selected_name}, args.model_out)
    report = {"model_version": MODEL_VERSION, "selected_model": selected_name,
              "split_samples": {"train": len(train), "validation": len(validation), "test": len(test)},
              "validation": validation_metrics, "held_out_test": test_metrics,
              "method": "group-disjoint train/validation/test; metrics measured on held-out test set"}
    args.metrics_out.write_text(json.dumps(report, indent=2), encoding="utf-8")
    print(json.dumps(report, indent=2))


if __name__ == "__main__":
    main()
