# Training data status

No training dataset or trained model artifact is committed to this repository. The service therefore reports `model_unavailable` and `/analyze` returns HTTP 503 until a reviewed model is trained and installed. A 10-row preview is not used for training.

## Candidate source

RanDe-W11 is a behavioral feature dataset described by its authors as 2,000 sandbox executions (1,000 benign, 1,000 ransomware), 30 ransomware families, and 103 features across file, registry, network, process, API/DLL, runtime, DNS, and process-flag domains. The authors state that the feature vectors contain no executable malware and license the repository and dataset under CC BY 4.0. Their repository currently exposes a 10-row preview and says the complete dataset is available upon request. Source: [RanDe-W11 repository](https://github.com/rande-code/RanDe-W11).

RanDe is a candidate, not yet an approved training input. Its published feature set does not directly match Sentra's endpoint window features (for example, the repository describes modified-file counts but Sentra emits separate operation rates). A documented, evidence-based mapping or a dataset with matching window-level telemetry is required. Do not train on the preview or infer missing features.

MLRan is another candidate. Its public repository states that its processed data is available through Zenodo and its code repository is MIT licensed; the dataset's separate license and an exact feature mapping to Sentra must be verified before use. [MLRan repository](https://github.com/faithfulco/mlran).

## Accepted training CSV contract

`train_model.py` accepts a reviewed CSV with the exact fields in `MODEL_FEATURES`, a `label` column containing only `benign` and `ransomware`, and a `group_id` column identifying independent source executions. The split is group-disjoint: train and validation choose the model, while the held-out test split is evaluated once. Preprocessing is fit inside the model pipeline. The script writes model and measured metrics only when run against a real dataset.

Current feature schema: `sentra.behavior.v1`. Unknown telemetry should be missing (`NaN`), not fabricated as zero. A feature adapter must document source field, units, aggregation window, missingness, and label provenance for every mapping.

## Acquisition and integration gate

Before training, obtain the complete feature-vector CSV (not malware binaries), record the dataset release/version and an archived copy of its license, and preserve the required author attribution/citation. RanDe's repository says the full dataset is available upon request; its visible preview is not a training corpus. The repository states CC BY 4.0. MLRan's GitHub repository is MIT licensed, but that does not establish the license for the separately hosted dataset; verify the Zenodo record's dataset license before use.

The integration adapter must produce the 15 exact `MODEL_FEATURES` listed in `app/feature_extractor.py`, `label` (`benign` or `ransomware`), and a non-null `group_id` that uniquely identifies an independent source execution. For every mapped field, document the original source column, units, sampling window, aggregation, null handling, and label provenance. Validate that both labels occur in each group-disjoint split; the trainer now fails if they do not. Do not fill unobserved registry, DNS, or API features with zero. They remain missing until equivalent instrumentation is collected.

After mapping and review, run `python train_model.py <reviewed.csv> --seed 42` from the `ai-engine` directory. Review the emitted held-out metrics and dataset provenance before distributing the joblib artifact to `models/sentra-ransomware-v1.joblib`. The FastAPI service will report model readiness from that artifact; no benchmark or Sentra metric is claimed until this process is run against the approved complete dataset.
