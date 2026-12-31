# Sentra AI — Model Documentation

## 1. PyTorch MLP (`mlran-pytorch-mlp-v1`)
- **Framework:** PyTorch `2.16.0+cpu`
- **Architecture:** `MLP(483 -> 256 -> 128 -> 64 -> 1)` with `BatchNorm1d`, `ReLU`, `Dropout(0.30 / 0.225)`
- **Artifact:** `ai-engine/models/mlran-pytorch-mlp-v1.pt`
- **Training Script:** `ai-engine/train_pytorch.py`
- **Dataset:** MLRan (Zenodo `23403681`, CC BY 4.0) — 4,880 samples, 64 ransomware families, 483 RFE features
- **Best Epoch:** 7 of 14 (15% internal stratified validation split)
- **Held-Out Temporal Test (`n=975`):**
  - Accuracy: **97.85%** (`0.978462`)
  - Macro F1: **97.84%** (`0.978421`)
  - ROC-AUC: **0.9968** (`0.996783`)
  - False Positive Rate: **2.35%** (`498 TN`, `12 FP`, `9 FN`, `456 TP`)
- **Explainability:** `Input × Gradient` feature attribution

## 2. Scikit-learn ExtraTrees (`mlran-ransomware-v1`)
- **Framework:** Scikit-learn `1.6.0` + SHAP `TreeExplainer`
- **Artifact:** `ai-engine/models/mlran-ransomware-v1.joblib`
- **Training Script:** `ai-engine/train_mlran.py`
- **5-Fold Stratified CV (training set only):**
  - `ExtraTreesClassifier` (selected): **98.95%** mean acc, **0.9995** ROC-AUC
  - `RandomForestClassifier`: **98.90%** mean acc, **0.9994** ROC-AUC
  - `HistGradientBoostingClassifier`: **98.80%** mean acc, **0.9993** ROC-AUC
- **Held-Out Temporal Test (`n=975`):**
  - Accuracy: **97.23%** (`0.972308`)
  - Macro F1: **97.23%** (`0.972270`)
  - ROC-AUC: **0.9956** (`0.995610`)
  - False Positive Rate: **3.53%** (`492 TN`, `18 FP`, `9 FN`, `456 TP`)

## 3. Live Behavioral + Statistical Detector (`sentra-live-behavioral-v1`)
- **File:** `ai-engine/app/live_detector.py`
- **Purpose:** Continuous analysis of real 10-second `sentra.behavior.v1` OS windows without substituting MLRan dataset rows.
- **Signals:** File rename/modify/delete/create rates, `CORR-ENC-01` (modify + rename), `CORR-NET-01` (file + network), process bursts, registry Run keys, sensitive API indicators, and per-host rolling z-score (`RollingHostBaseline`, window `maxlen=30`).
- **Tiers:** `Normal` (`<0.20`), `Low Risk` (`0.20–0.39`), `Medium Risk` (`0.40–0.59`), `High Risk` (`0.60–0.79`), `Critical Threat` (`≥0.80`).

## 4. Sandbox Behavioral Scorer (`sentra-sandbox-heuristic-v1`)
- **File:** `ai-engine/app/sandbox_scorer.py`
- **Purpose:** Transparent deterministic scoring of isolated sandbox metrics (Shannon entropy delta, peak entropy, extension changes, ransom-note drop, simulated outbound C2/exfiltration indicators).

## 5. RAG + Local LLM (`LangChain + FAISS + Ollama llama3.1`)
- **File:** `ai-engine/app/rag_assistant.py`
- **Knowledge Base:** 8 indexed documents (MITRE ATT&CK `T1486`, `T1490`, `T1547.001`, `T1055`, NIST SP 800-83, CISA `#StopRansomware`, MLRan JNCA 2026, Sentra Architecture Guide).
- **Embeddings:** `LocalTfidfSvdEmbeddings` (CPU-safe, zero external download).
- **LLM:** Local Ollama `llama3.1:latest` at `http://127.0.0.1:11434` (no account or API key required).
