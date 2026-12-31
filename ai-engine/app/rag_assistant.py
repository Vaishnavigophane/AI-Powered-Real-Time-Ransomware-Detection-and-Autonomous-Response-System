from __future__ import annotations

import os
from typing import Any

import httpx
import numpy as np
from langchain_community.vectorstores import FAISS
from langchain_core.documents import Document
from langchain_core.embeddings import Embeddings
from sklearn.decomposition import TruncatedSVD
from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.preprocessing import normalize

KNOWLEDGE_DOCS = [
    Document(
        page_content=(
            "MITRE ATT&CK T1486 — Data Encrypted for Impact: Ransomware encrypts files on local and mapped drives "
            "using hybrid symmetric/asymmetric cryptography (e.g., AES + RSA/ChaCha20) to interrupt availability. "
            "Key indicators include high-rate NtWriteFile/NtSetInformationFile API calls, rapid extension renames, "
            "high Shannon entropy writes, and dropped ransom note files."
        ),
        metadata={"source": "MITRE ATT&CK T1486", "category": "mitre"},
    ),
    Document(
        page_content=(
            "MITRE ATT&CK T1490 — Inhibit System Recovery: Adversaries delete or disable Windows Volume Shadow Copies "
            "(vssadmin delete shadows /all /quiet, wbadmin, bcdedit /set recoveryenabled No) before encrypting user files. "
            "Immediate triage: inspect child processes spawned by Office macros, PowerShell, or cmd.exe."
        ),
        metadata={"source": "MITRE ATT&CK T1490", "category": "mitre"},
    ),
    Document(
        page_content=(
            "MITRE ATT&CK T1547.001 — Registry Run Keys / Startup Folder: Ransomware and loaders frequently add "
            "persistence entries under HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\Run or "
            "HKLM\\Software\\Microsoft\\Windows\\CurrentVersion\\Run. Monitor unexpected new values using winreg snapshots."
        ),
        metadata={"source": "MITRE ATT&CK T1547.001", "category": "mitre"},
    ),
    Document(
        page_content=(
            "MITRE ATT&CK T1055 — Process Injection & System API Abuse: Malicious processes call NtAllocateVirtualMemory, "
            "NtProtectVirtualMemory, CreateToolhelp32Snapshot, and Process32NextW to inject into legitimate binaries "
            "such as svchost.exe or explorer.exe to evade static antivirus."
        ),
        metadata={"source": "MITRE ATT&CK T1055", "category": "mitre"},
    ),
    Document(
        page_content=(
            "NIST SP 800-83 & CSF 2.0 Ransomware Response Playbook: 1) Isolate affected host from network segments "
            "to stop lateral spread; 2) Preserve volatile memory and process metadata for forensics; "
            "3) Identify patient-zero vector (phishing macro, exposed RDP, compromised credential); "
            "4) Block known C2 IPs/domains at the firewall; 5) Restore clean systems from verified offline immutable backups."
        ),
        metadata={"source": "NIST Ransomware Guidance", "category": "nist"},
    ),
    Document(
        page_content=(
            "CISA #StopRansomware Guide — Containment & Recovery: Disconnect infected devices immediately without shutting "
            "down if forensic RAM capture is needed; terminate malicious encryption processes once confirmed; "
            "reset compromised credentials; audit registry persistence, scheduled tasks, and newly loaded DLLs "
            "(ole32.dll, comctl32.dll, uxtheme.dll anomalies in headless processes)."
        ),
        metadata={"source": "CISA #StopRansomware", "category": "cisa"},
    ),
    Document(
        page_content=(
            "MLRan Behavioural Dataset (Zenodo 23403681, CC BY 4.0): 4,880 dynamically analyzed samples (2006-2024) "
            "spanning 64 ransomware families (crypto, locker, RaaS, modern) and balanced goodware. "
            "Sentra trains both a Scikit-learn ExtraTreesClassifier and a PyTorch MLP neural network on the 483 "
            "RFE-selected features across API, REG, FILE, DIRECTORY, DROP, SIGNATURE, SYSTEM, and STRING domains."
        ),
        metadata={"source": "MLRan Research Reference (JNCA 2026)", "category": "dataset"},
    ),
    Document(
        page_content=(
            "SHAP Explainability & Firewall Defense: SHAP (SHapley Additive exPlanations) assigns positive/negative "
            "feature contributions explaining why a detection crossed the ransomware threshold. High-risk verdicts "
            "escalate to Windows Defender Firewall API rules (simulation mode by default during development) and "
            "autonomous response actions (process termination, file quarantine, network isolation)."
        ),
        metadata={"source": "Sentra Architecture Guide", "category": "sentra"},
    ),
]


class LocalTfidfSvdEmbeddings(Embeddings):
    """Lightweight CPU-only deterministic embeddings for FAISS (zero external model download)."""

    def __init__(self, corpus: list[str], n_components: int = 64) -> None:
        self.vectorizer = TfidfVectorizer(ngram_range=(1, 2), sublinear_tf=True, stop_words="english")
        tfidf = self.vectorizer.fit_transform(corpus)
        dim = min(n_components, max(2, min(tfidf.shape) - 1))
        self.svd = TruncatedSVD(n_components=dim, random_state=42)
        self.svd.fit(tfidf)

    def _encode(self, texts: list[str]) -> list[list[float]]:
        tfidf = self.vectorizer.transform(texts)
        dense = self.svd.transform(tfidf)
        normed = normalize(dense, norm="l2").astype(np.float32)
        return normed.tolist()

    def embed_documents(self, texts: list[str]) -> list[list[float]]:
        return self._encode(texts)

    def embed_query(self, text: str) -> list[float]:
        return self._encode([text])[0]


class RagSecurityAssistant:
    """LangChain + FAISS retrieval-augmented assistant with optional Llama 3.1 (Ollama) generation."""

    def __init__(self) -> None:
        self.ollama_url = os.getenv("OLLAMA_URL", "http://127.0.0.1:11434").rstrip("/")
        self.ollama_candidates = [
            url.rstrip("/")
            for url in dict.fromkeys(
                [self.ollama_url, "http://127.0.0.1:11434", "http://host.docker.internal:11434"]
            )
        ]
        self.llama_model = os.getenv("LLAMA_MODEL", "llama3.1")
        self.active_llama_model = self.llama_model
        corpus = [d.page_content for d in KNOWLEDGE_DOCS]
        self.embeddings = LocalTfidfSvdEmbeddings(corpus)
        self.vectorstore = FAISS.from_documents(KNOWLEDGE_DOCS, self.embeddings)
        self.retriever = self.vectorstore.as_retriever(search_kwargs={"k": 3})

    def check_llama(self) -> tuple[bool, str]:
        with httpx.Client(trust_env=False, timeout=1.5) as client:
            for candidate in self.ollama_candidates:
                try:
                    res = client.get(f"{candidate}/api/tags")
                    if res.status_code == 200:
                        models = [str(m.get("name", "")) for m in res.json().get("models", [])]
                        exact = next((m for m in models if self.llama_model in m), None)
                        fallback = next((m for m in models if "llama" in m.lower()), None) or (models[0] if models else None)
                        chosen = exact or fallback
                        if chosen:
                            self.ollama_url = candidate
                            self.active_llama_model = chosen
                            return True, f"ollama_connected ({chosen})"
                        return False, "ollama_connected (no models pulled)"
                except Exception:
                    continue
        return False, "ollama_not_running"

    def status(self) -> dict[str, Any]:
        llama_ok, llama_state = self.check_llama()
        return {
            "langchain": True,
            "faiss": True,
            "indexedDocuments": len(KNOWLEDGE_DOCS),
            "embeddingBackend": "LocalTfidfSvdEmbeddings (CPU-safe, 0 external download)",
            "llamaModel": self.llama_model,
            "ollamaUrl": self.ollama_url,
            "llamaAvailable": llama_ok,
            "llamaState": llama_state,
            "knowledgeSources": sorted({str(d.metadata.get("source")) for d in KNOWLEDGE_DOCS}),
        }

    def query(self, question: str, incident_context: dict[str, Any] | None = None) -> dict[str, Any]:
        docs = self.retriever.invoke(question)
        sources = [str(d.metadata.get("source", "Sentra KB")) for d in docs]
        retrieved_text = "\n\n".join(f"[{d.metadata.get('source')}] {d.page_content}" for d in docs)

        context_block = ""
        if incident_context:
            context_block = (
                f"Active Incident Context:\n"
                f"- ID: {incident_context.get('incidentId')}\n"
                f"- Title: {incident_context.get('title')}\n"
                f"- Host: {incident_context.get('affectedHost')}\n"
                f"- Severity: {incident_context.get('severity')}\n"
                f"- Status: {incident_context.get('status')}\n"
                f"- Threat: {incident_context.get('threatType')}\n"
                f"- Model Score: {incident_context.get('modelScore')}\n"
                f"- Top SHAP Features: {incident_context.get('topFeatures')}\n"
                f"- Response Actions: {incident_context.get('responseActions')}\n"
            )

        llama_ok, llama_state = self.check_llama()
        if llama_ok:
            prompt = (
                "You are Sentra Security AI, a ransomware SOC analyst assistant. "
                "Answer concisely using ONLY the verified incident context and retrieved knowledge below.\n\n"
                f"{context_block}\nRetrieved Knowledge (LangChain + FAISS):\n{retrieved_text}\n\n"
                f"Analyst Question: {question}"
            )
            try:
                with httpx.Client(trust_env=False, timeout=60.0) as client:
                    res = client.post(
                        f"{self.ollama_url}/api/generate",
                        json={"model": self.active_llama_model, "prompt": prompt, "stream": False},
                    )
                if res.status_code == 200:
                    data = res.json()
                    return {
                        "answer": str(data.get("response", "")).strip(),
                        "sources": sources,
                        "provider": f"ollama ({self.active_llama_model}) + langchain + faiss",
                        "llamaUsed": True,
                        "retrievedChunks": [
                            {"source": d.metadata.get("source"), "excerpt": d.page_content[:220]} for d in docs
                        ],
                        "confidence": 0.9,
                    }
            except Exception as exc:
                llama_state = f"ollama_error: {exc}"

        # Honest fallback when Ollama/Llama 3.1 server isn't running locally
        summary_lines = []
        if incident_context and incident_context.get("incidentId"):
            summary_lines.append(
                f"Incident {incident_context.get('incidentId')} ({incident_context.get('affectedHost')}) — "
                f"{incident_context.get('threatType')} | severity: {incident_context.get('severity')} | "
                f"score: {incident_context.get('modelScore')} | status: {incident_context.get('status')}."
            )
            if incident_context.get("topFeatures"):
                summary_lines.append(f"Top SHAP indicators: {incident_context.get('topFeatures')}.")
            if incident_context.get("responseActions"):
                summary_lines.append(f"Recorded actions: {incident_context.get('responseActions')}.")
        summary_lines.append("Retrieved via LangChain + FAISS:")
        for d in docs:
            summary_lines.append(f"• [{d.metadata.get('source')}] {d.page_content}")
        summary_lines.append(
            f"(Note: Llama 3.1 via Ollama is currently {llama_state}. Start Ollama with `ollama pull llama3.1` to enable generative answers.)"
        )

        return {
            "answer": "\n\n".join(summary_lines),
            "sources": sources,
            "provider": "langchain + faiss (llama3.1 offline)",
            "llamaUsed": False,
            "llamaState": llama_state,
            "retrievedChunks": [
                {"source": d.metadata.get("source"), "excerpt": d.page_content[:220]} for d in docs
            ],
            "confidence": 0.78,
        }
