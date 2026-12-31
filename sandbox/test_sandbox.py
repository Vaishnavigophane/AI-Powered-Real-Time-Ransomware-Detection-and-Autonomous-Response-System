from __future__ import annotations

import os
import sys
import unittest
from pathlib import Path
from unittest.mock import patch

# Add repository root and ai-engine to import path
REPO_ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(REPO_ROOT / "sandbox"))
sys.path.insert(0, str(REPO_ROOT / "ai-engine"))

from sandbox_runner import IsolationViolationError, IsolatedSandboxWorkspace, SandboxRunner  # noqa: E402
from app.sandbox_scorer import evaluate_network_connections, score_sandbox_features  # noqa: E402


class TestIsolatedSandbox(unittest.TestCase):
    def test_workspace_blocks_path_traversal(self) -> None:
        ws = IsolatedSandboxWorkspace(run_id="TEST-ISO")
        try:
            with self.assertRaises(IsolationViolationError):
                ws.resolve_safe("../../outside.txt")
            with self.assertRaises(IsolationViolationError):
                ws.resolve_safe("/etc/passwd")
            with self.assertRaises(IsolationViolationError):
                ws.write_file("docs/../../../escape.txt", b"nope")
        finally:
            ws.cleanup()

    def test_no_network_sockets_opened_during_all_scenarios(self) -> None:
        runner = SandboxRunner()

        def forbid_socket(*args, **kwargs):
            raise AssertionError("Sandbox attempted to open a real network socket!")

        with patch("socket.socket", side_effect=forbid_socket):
            for scenario in ["benign_office", "suspicious_burst", "ransomware_encryption_sim", "exfiltration_c2_sim"]:
                res = runner.run(scenario=scenario, file_count=6, cleanup=True)
                self.assertTrue(res["isolation"]["passed"], f"Isolation failed for {scenario}")
                self.assertEqual(res["isolation"]["filesOutsideWorkspace"], 0)
                self.assertEqual(res["isolation"]["hostNetworkSocketsOpened"], 0)
                self.assertTrue(res["isolation"]["pathTraversalBlocked"])
                self.assertFalse(Path(res["isolation"]["workspacePath"]).exists())

    def test_behavioral_features_distinguish_benign_vs_ransomware_sim(self) -> None:
        runner = SandboxRunner()
        benign = runner.run(scenario="benign_office", file_count=10, cleanup=True)
        ransom = runner.run(scenario="ransomware_encryption_sim", file_count=10, cleanup=True)

        self.assertEqual(benign["summary"]["extensionChanges"], 0)
        self.assertFalse(benign["summary"]["ransomNoteDropped"])
        self.assertGreater(ransom["summary"]["extensionChanges"], 0)
        self.assertTrue(ransom["summary"]["ransomNoteDropped"])
        self.assertGreater(ransom["summary"]["avgEntropyDelta"], benign["summary"]["avgEntropyDelta"])
        self.assertGreater(ransom["summary"]["maxEntropy"], 7.0)

        benign_score = score_sandbox_features(benign["features"], benign["networkSummary"])
        ransom_score = score_sandbox_features(ransom["features"], ransom["networkSummary"])

        self.assertEqual(benign_score["scoringMode"], "behavioral_heuristic")
        self.assertFalse(benign_score["modelTrained"])
        self.assertLess(benign_score["modelScore"], 0.35)
        self.assertEqual(benign_score["riskLevel"], "Benign")

        self.assertGreaterEqual(ransom_score["modelScore"], 0.80)
        self.assertEqual(ransom_score["riskLevel"], "Ransomware Suspected")
        self.assertTrue(len(ransom_score["firewallRecommendations"]) >= 1)
        self.assertTrue(all(r["requiresAuthorizationForRealFirewall"] for r in ransom_score["firewallRecommendations"]))

    def test_exfiltration_scenario_and_network_evaluation(self) -> None:
        runner = SandboxRunner()
        exfil = runner.run(scenario="exfiltration_c2_sim", file_count=8, cleanup=True)
        scored = score_sandbox_features(exfil["features"], exfil["networkSummary"])
        self.assertGreaterEqual(scored["modelScore"], 0.60)
        self.assertIn(scored["riskLevel"], {"High Risk", "Ransomware Suspected"})

        net_eval = evaluate_network_connections(exfil["networkSummary"])
        self.assertGreaterEqual(len(net_eval["recommendations"]), 1)
        self.assertTrue(all(c["threatScore"] > 0 for c in net_eval["connections"]))

    def test_invalid_scenario_rejected(self) -> None:
        runner = SandboxRunner()
        with self.assertRaises(ValueError):
            runner.run(scenario="not_a_real_scenario")

    def test_environment_isolation_does_not_leak_files(self) -> None:
        marker_dir = Path(os.environ.get("TEMP", "."))
        before = set(p.name for p in marker_dir.iterdir())
        runner = SandboxRunner()
        runner.run(scenario="ransomware_encryption_sim", file_count=5, cleanup=True)
        after = set(p.name for p in marker_dir.iterdir())
        new_items = after - before
        # Only sentra_sandbox_runs container folder may be created (run subdir itself is cleaned up)
        self.assertTrue(new_items <= {"sentra_sandbox_runs"})


if __name__ == "__main__":
    unittest.main(verbosity=2)
