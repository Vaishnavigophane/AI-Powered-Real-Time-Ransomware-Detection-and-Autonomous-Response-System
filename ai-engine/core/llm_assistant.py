"""
LLM + RAG Security Assistant
Uses Llama 3.1 (via Ollama) + LangChain + FAISS for incident Q&A.
Knowledge base: MITRE ATT&CK, NIST, CISA, CVE entries.
"""

import os
from typing import List, Optional

try:
    from langchain_community.vectorstores import FAISS
    from langchain_community.embeddings import HuggingFaceEmbeddings
    from langchain_community.llms import Ollama
    from langchain_community.document_loaders import TextLoader
except ImportError:
    try:
        from langchain.vectorstores import FAISS
        from langchain.embeddings import HuggingFaceEmbeddings
        from langchain.llms import Ollama
        from langchain.document_loaders import TextLoader
    except ImportError:
        FAISS = None
        HuggingFaceEmbeddings = None
        Ollama = None
        TextLoader = None

try:
    from langchain.chains import RetrievalQA
    from langchain.prompts import PromptTemplate
    from langchain.text_splitter import RecursiveCharacterTextSplitter
except ImportError:
    try:
        from langchain_core.prompts import PromptTemplate
        from langchain_text_splitters import RecursiveCharacterTextSplitter
        RetrievalQA = None
    except ImportError:
        RetrievalQA = None
        PromptTemplate = None
        RecursiveCharacterTextSplitter = None

KNOWLEDGE_BASE_DIR = os.path.join(os.path.dirname(__file__), "..", "knowledge_base")
FAISS_INDEX_PATH = os.path.join(os.path.dirname(__file__), "..", "models", "faiss_index")

SYSTEM_PROMPT = """You are a cybersecurity expert specializing in ransomware detection and incident response.
You have knowledge of MITRE ATT&CK techniques, NIST guidelines, CISA advisories, and ransomware behavior.

Use the following context from the knowledge base to answer the question.
If the context doesn't contain the answer, use your general cybersecurity knowledge.
Always provide actionable, clear guidance.

Context:
{context}

Question: {question}

Answer:"""


class LLMAssistant:
    """RAG-based security assistant powered by Llama 3.1."""

    def __init__(self):
        self._qa_chain = None
        self._llm = None
        self._embeddings = None
        self._vectorstore = None
        self._initialized = False

    def initialize(self):
        """Load embeddings, FAISS index, and LLM chain."""
        try:
            if FAISS is None or HuggingFaceEmbeddings is None:
                print("[!] LangChain/FAISS not available. LLM Assistant disabled.")
                self._initialized = False
                return

            print("[*] Initializing LLM Assistant...")

            # Embeddings model (runs locally, no API key needed)
            self._embeddings = HuggingFaceEmbeddings(
                model_name="sentence-transformers/all-MiniLM-L6-v2",
                model_kwargs={"device": "cpu"}
            )

            # Load or build FAISS index
            if os.path.exists(FAISS_INDEX_PATH):
                self._vectorstore = FAISS.load_local(
                    FAISS_INDEX_PATH, self._embeddings, allow_dangerous_deserialization=True
                )
                print("[*] FAISS index loaded from disk.")
            else:
                self._build_index()

            if self._vectorstore is None:
                print("[!] Vector store not available.")
                self._initialized = False
                return

            # Ollama LLM (Llama 3.1)
            if Ollama is None:
                print("[!] Ollama not available. LLM Assistant disabled.")
                self._initialized = False
                return

            self._llm = Ollama(model="llama3.1", temperature=0.1)

            if PromptTemplate is not None and RetrievalQA is not None:
                prompt = PromptTemplate(
                    template=SYSTEM_PROMPT,
                    input_variables=["context", "question"]
                )
                self._qa_chain = RetrievalQA.from_chain_type(
                    llm=self._llm,
                    chain_type="stuff",
                    retriever=self._vectorstore.as_retriever(search_kwargs={"k": 4}),
                    chain_type_kwargs={"prompt": prompt},
                    return_source_documents=True
                )

            self._initialized = self._llm is not None
            print("[*] LLM Assistant ready.")

        except Exception as e:
            print(f"[!] LLM Assistant init failed: {e}")
            self._initialized = False

    def _build_index(self):
        """Build FAISS index from knowledge base documents."""
        if FAISS is None or HuggingFaceEmbeddings is None or RecursiveCharacterTextSplitter is None:
            print("[!] Required packages not available to build index.")
            return

        os.makedirs(KNOWLEDGE_BASE_DIR, exist_ok=True)
        os.makedirs(os.path.dirname(FAISS_INDEX_PATH), exist_ok=True)

        # Create sample knowledge base if empty
        self._create_sample_knowledge_base()

        docs = []
        for fname in os.listdir(KNOWLEDGE_BASE_DIR):
            if fname.endswith(".txt") and TextLoader is not None:
                try:
                    loader = TextLoader(os.path.join(KNOWLEDGE_BASE_DIR, fname), encoding="utf-8")
                    docs.extend(loader.load())
                except Exception:
                    pass

        if not docs:
            print("[!] No knowledge base documents found.")
            return

        splitter = RecursiveCharacterTextSplitter(chunk_size=500, chunk_overlap=50)
        chunks = splitter.split_documents(docs)

        self._vectorstore = FAISS.from_documents(chunks, self._embeddings)
        self._vectorstore.save_local(FAISS_INDEX_PATH)
        print(f"[*] FAISS index built with {len(chunks)} chunks.")

    def _create_sample_knowledge_base(self):
        """Creates initial knowledge base with ransomware security information."""
        docs = {
            "ransomware_overview.txt": """
RANSOMWARE OVERVIEW
Ransomware is malware that encrypts victim files and demands payment for decryption keys.
Common ransomware families include WannaCry, REvil, LockBit, BlackCat, and Conti.

MITRE ATT&CK Techniques Used by Ransomware:
- T1486: Data Encrypted for Impact
- T1490: Inhibit System Recovery (deleting shadow copies via vssadmin)
- T1562: Impair Defenses (disabling antivirus)
- T1070: Indicator Removal (clearing event logs)
- T1055: Process Injection
- T1059: Command and Scripting Interpreter
- T1547: Boot or Logon Autostart Execution (registry persistence)
- T1021: Remote Services (lateral movement)
- T1041: Exfiltration Over C2 Channel (double extortion)

INITIAL ACCESS VECTORS:
- Phishing emails with malicious attachments
- RDP brute force attacks
- Vulnerability exploitation (unpatched software)
- Drive-by downloads
- Supply chain attacks

RANSOMWARE KILL CHAIN:
1. Initial Access -> 2. Execution -> 3. Persistence -> 4. Privilege Escalation
5. Defense Evasion -> 6. Discovery -> 7. Lateral Movement -> 8. Exfiltration -> 9. Impact
""",
            "incident_response.txt": """
RANSOMWARE INCIDENT RESPONSE GUIDE (NIST SP 800-61)

IMMEDIATE STEPS (First 30 minutes):
1. ISOLATE infected systems from network immediately
2. DO NOT pay the ransom - contact law enforcement
3. Preserve evidence - take memory dumps, disk images
4. Identify patient zero - first infected machine
5. Notify stakeholders and legal team

CONTAINMENT:
- Disconnect infected endpoints from network
- Block C2 IP addresses on firewall
- Disable compromised user accounts
- Isolate affected network segments

ERADICATION:
- Identify and remove malware artifacts
- Patch vulnerabilities used for initial access
- Remove persistence mechanisms (registry, scheduled tasks)
- Rebuild systems from clean backups

RECOVERY:
- Restore from verified clean backups
- Verify data integrity before reconnecting
- Monitor for re-infection
- Gradually restore network connectivity

POST-INCIDENT:
- Document lessons learned
- Update security policies
- Conduct tabletop exercises
- Improve detection capabilities
""",
            "mitigations.txt": """
RANSOMWARE PREVENTION AND MITIGATION (CISA Guidelines)

TECHNICAL CONTROLS:
- Maintain offline, encrypted backups (3-2-1 rule)
- Keep all software patched and updated
- Implement network segmentation
- Use application whitelisting
- Deploy EDR solutions
- Enable multi-factor authentication (MFA)
- Disable unnecessary RDP; use VPN for remote access
- Monitor and log all authentication events
- Implement email filtering and web proxy

DETECTION INDICATORS (Behavioral):
- Mass file modification/encryption
- Shadow copy deletion (vssadmin delete shadows)
- Suspicious registry modifications (Run keys)
- Unusual outbound connections to unknown IPs
- High CPU/disk I/O by unknown processes
- Disabling of Windows Defender or antivirus
- Enumeration of network shares

RESPONSE ACTIONS:
- Process termination of malicious executables
- File quarantine to prevent further encryption
- Network isolation to stop C2 communication
- Firewall rule creation to block attacker IPs
- Registry cleanup to remove persistence

RECOVERY TIME OBJECTIVES:
- Prioritize critical systems: < 4 hours
- Business systems: < 24 hours
- Non-critical: < 72 hours
"""
        }

        for filename, content in docs.items():
            path = os.path.join(KNOWLEDGE_BASE_DIR, filename)
            if not os.path.exists(path):
                with open(path, "w", encoding="utf-8") as f:
                    f.write(content)

    def query(self, question: str, context: Optional[str] = None) -> dict:
        """Ask the assistant a security question."""
        if not self._initialized:
            return {
                "answer": "LLM Assistant is not available. Please ensure Ollama with Llama 3.1 is running.",
                "sources": [],
                "initialized": False
            }

        try:
            full_question = question
            if context:
                full_question = f"Current incident context: {context}\n\nQuestion: {question}"

            if self._qa_chain is not None:
                result = self._qa_chain({"query": full_question})
                sources = [doc.metadata.get("source", "unknown") for doc in result.get("source_documents", [])]
                answer = result.get("result", "No answer generated.")
            else:
                # RetrievalQA was removed from newer LangChain releases. Keep the
                # assistant functional by performing retrieval and invocation directly.
                documents = self._vectorstore.similarity_search(full_question, k=4)
                sources = [doc.metadata.get("source", "unknown") for doc in documents]
                retrieved_context = "\n\n".join(doc.page_content for doc in documents)
                prompt = SYSTEM_PROMPT.format(context=retrieved_context, question=full_question)
                answer = self._llm.invoke(prompt)

            return {
                "answer": answer,
                "sources": list(set(sources)),
                "initialized": True
            }
        except Exception as e:
            return {
                "answer": f"Error querying assistant: {str(e)}",
                "sources": [],
                "initialized": True
            }


_assistant = LLMAssistant()


def get_assistant() -> LLMAssistant:
    return _assistant
