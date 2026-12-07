import unittest

from benchmarks.run_scanner_benchmark import run_cases


class ScannerBenchmarkTests(unittest.TestCase):
    def test_current_rules_match_inert_benchmark_expectations(self):
        metrics = run_cases()
        self.assertEqual(metrics["false_negative_signals"], 0, metrics["details"])
        self.assertEqual(metrics["benign_case_false_positive_rate"], 0.0, metrics["details"])


if __name__ == "__main__":
    unittest.main()
