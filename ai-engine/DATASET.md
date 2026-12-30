# Training Data Status & Provenance

## Active Trained Dataset: MLRan (Zenodo Record 23403681)

The **MLRan** behavioural dataset has been downloaded from Zenodo and verified by MD5 checksum under **CC BY 4.0** into `ai-engine/datasets/mlran/` (git-ignored so large raw files are not committed to GitHub).

- **Title:** *MLRan: A Behavioural Dataset for Ransomware Analysis and Detection*
- **Authors:** Faithful Chiagoziem Onwuegbuche, Sunday Olaoluwa Adelodun, Anca Delia Jurcut, and Liliana Pasquale
- **Publication:** *Journal of Network and Computer Applications* (2026), 104475
- **DOI:** https://doi.org/10.1016/j.jnca.2026.104475
- **Zenodo Record:** https://zenodo.org/records/23403681
- **GitHub Code:** https://github.com/faithfulco/mlran
- **License:** CC BY 4.0 (safe feature vectors only — zero executable malware binaries)

### Downloaded Files (RFE-Selected Feature Set)

| File | Size | MD5 Checksum |
| --- | ---: | --- |
| `MLRan_X_train_RFE.csv` | 3,823,883 bytes | `22bce7d6a6b98927128a67844211fb4a` |
| `MLRan_X_test_RFE.csv` | 957,374 bytes | `83bde976b2388c20f557566e400ac012` |
| `MLRan_labels.csv` | 60,175 bytes | `d5cf2f6588d6956b0d30a2b6c1c88e4f` |
| `mlran_dataset_metadata.csv` | 1,287,438 bytes | `3aea42a23b80540f9a8d0ed5b9cb197b` |
| `RFE_selected_feature_names_dic.json` | 29,450 bytes | `f1b67f5e7151421138b2dd3786b573d7` |

### Split & Feature Space

- **Training split:** 3,905 samples (older temporal split)
- **Held-out test split:** 975 samples (newer temporal split, evaluated once)
- **Total:** 4,880 samples across 64 ransomware families (2006–2024) + balanced benign goodware
- **Features:** 483 RFE-selected behavioural indicators across 8 domains: `STRING` (223), `REG` (90), `API` (63), `SYSTEM` (38), `DROP` (23), `SIGNATURE` (20), `FILE` (16), `DIRECTORY` (10)

### Training Command

```bash
cd ai-engine
python train_mlran.py --data-dir datasets/mlran --seed 42
```

Artifacts emitted to `ai-engine/models/` (git-ignored):
- `mlran-ransomware-v1.joblib` — trained scikit-learn estimator + feature dictionary
- `mlran-ransomware-v1.metrics.json` — 5-fold CV and held-out temporal test metrics
- `mlran-demo-samples.json` — 24 real held-out test feature vectors (ransomware families + benign goodware, no executables)

## Separate Endpoint Window Schema (`sentra.behavior.v1`)

MLRan encodes **full-execution sandbox behavioural indicators** (483 features). Sentra's live Python endpoint agent emits **10-second sliding-window telemetry rates** (15 features in `sentra.behavior.v1`, such as `fileModificationRate`, `processCpuPercent`, `processMemoryMb`). Because those feature spaces have different units and semantics, we **do not fabricate a mapping** from MLRan into `sentra.behavior.v1`:

- `/mlran/analyze` serves the **real trained MLRan model** with real `shap.TreeExplainer` feature attributions.
- `/analyze` remains strictly dedicated to `sentra.behavior.v1` and returns HTTP 503 (`windowModelReady: false`) until a matching window-level telemetry dataset is trained with `python train_model.py <reviewed.csv> --seed 42`.

## Citation

```bibtex
@article{onwuegbuche2026mlran,
  title={{MLRan}: A behavioural dataset for ransomware analysis and detection},
  author={Onwuegbuche, Faithful Chiagoziem and Adelodun, Sunday Olaoluwa and Jurcut, Anca Delia and Pasquale, Liliana},
  journal={Journal of Network and Computer Applications},
  pages={104475},
  year={2026},
  publisher={Elsevier},
  doi={10.1016/j.jnca.2026.104475}
}
```
