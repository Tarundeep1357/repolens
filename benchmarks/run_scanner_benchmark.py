#!/usr/bin/env python3
"""Run TrustPull static rules against the checked-in inert benchmark corpus."""
from __future__ import annotations

import argparse
import json
import sys
from pathlib import Path
from unittest.mock import patch

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
import server  # noqa: E402

CASES = Path(__file__).with_name("scanner-cases.json")


def run_cases() -> dict:
    cases = json.loads(CASES.read_text(encoding="utf-8"))
    true_positive = false_positive = false_negative = true_negative = 0
    details = []
    repo = {"full_name": "benchmark/case", "description": "Inert test case", "language": "Unknown", "license": {"spdx_id": "MIT"}, "pushed_at": None}
    with patch.object(server, "osv_matches", return_value=([], "not_available")), patch("model.load_model", return_value=None):
        for case in cases:
            report = server.analyze(repo, [(path, text) for path, text in case["files"]], "", "", False)
            observed = {item["title"] for item in report["findings"] if item["severity"] != "info"}
            expected = set(case["expected_titles"])
            if case["label"] == "suspicious":
                hits = observed & expected
                misses = expected - observed
                extras = observed - expected
                true_positive += len(hits)
                false_negative += len(misses)
                false_positive += len(extras)
            else:
                hits, misses, extras = set(), set(), observed
                if observed:
                    false_positive += len(observed)
                else:
                    true_negative += 1
            details.append({"id": case["id"], "label": case["label"], "expected": sorted(expected), "observed": sorted(observed), "missed": sorted(misses), "unexpected": sorted(extras)})
    precision = true_positive / max(1, true_positive + false_positive)
    recall = true_positive / max(1, true_positive + false_negative)
    f1 = 2 * precision * recall / max(1e-12, precision + recall)
    fpr = false_positive / max(1, false_positive + true_negative)
    return {"cases": len(cases), "true_positive_signals": true_positive, "false_positive_signals": false_positive, "false_negative_signals": false_negative, "true_negative_cases": true_negative, "precision": precision, "recall": recall, "f1": f1, "benign_case_false_positive_rate": fpr, "details": details}


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--strict", action="store_true", help="Return nonzero if any expected signal is missed or benign case is flagged")
    args = parser.parse_args()
    result = run_cases()
    print(json.dumps(result, indent=2))
    has_errors = any(item["missed"] or item["unexpected"] for item in result["details"])
    return int(args.strict and has_errors)


if __name__ == "__main__":
    raise SystemExit(main())
