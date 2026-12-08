#!/usr/bin/env python3
"""Train TrustPull's experimental repo-level text model from a pinned benchmark cache.

Archives are inspected in memory with strict per-package limits. No package is
installed, imported, extracted to disk, or executed.
"""
from __future__ import annotations

import argparse
import csv
import hashlib
import json
from datetime import datetime, timezone
from pathlib import Path

from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.linear_model import LogisticRegression
from sklearn.model_selection import train_test_split
from sklearn.metrics import accuracy_score, confusion_matrix, f1_score, precision_score, recall_score, roc_auc_score

from training.archive_reader import read_package
from model import predict_text

def load_examples(dataset: Path) -> tuple[list[str], list[int], list[dict], dict]:
    manifest_path = dataset / "manifest.csv"
    package_dir = dataset / "packages"
    provenance_path = dataset / "provenance.json"
    if not manifest_path.is_file() or not package_dir.is_dir() or not provenance_path.is_file():
        raise ValueError("Dataset must contain manifest.csv, provenance.json, and packages/ from fetch_benchmark.py.")
    provenance = json.loads(provenance_path.read_text(encoding="utf-8"))
    if not provenance.get("commit") or provenance.get("failed_archives"):
        raise ValueError("Dataset provenance is missing a pinned commit or reports failed downloads.")
    if hashlib.sha256(manifest_path.read_bytes()).hexdigest() != provenance.get("manifest_sha256"):
        raise ValueError("Manifest hash does not match the fetched dataset provenance.")
    documents, labels, rows, stats = [], [], [], {"manifest_rows": 0, "loaded": 0, "without_text": 0, "skipped": 0, "malicious": 0, "benign": 0}
    with manifest_path.open(newline="", encoding="utf-8") as stream:
        reader = csv.DictReader(stream)
        for row in reader:
            if row.get("ecosystem") not in {"py", "js"} or row.get("label_true") not in {"benign", "malicious"}:
                continue
            stats["manifest_rows"] += 1
            archive_path = package_dir / Path(row["folder_name"]).name
            if not archive_path.is_file():
                stats["skipped"] += 1
                continue
            document, coverage = read_package(archive_path)
            rows.append({"package": row["folder_name"], "ecosystem": row["ecosystem"], "label": row["label_true"], **coverage})
            if not document:
                stats["without_text"] += 1
                continue
            documents.append(document)
            labels.append(1 if row["label_true"] == "malicious" else 0)
            stats["loaded"] += 1
            stats[row["label_true"]] += 1
    return documents, labels, rows, {**stats, "dataset_commit": provenance["commit"], "package_coverage": len(documents) / max(1, stats["manifest_rows"])}


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--dataset", type=Path, required=True)
    parser.add_argument("--model-out", type=Path, default=Path("models/trustpull-ml-v1.json"))
    parser.add_argument("--metrics-out", type=Path, default=Path("models/training-metrics.json"))
    parser.add_argument("--seed", type=int, default=42)
    args = parser.parse_args()
    documents, labels, _rows, coverage = load_examples(args.dataset)
    if len(set(labels)) != 2 or len(labels) < 40:
        raise SystemExit(f"Not enough labeled source packages to train: {len(labels)} loaded.")
    indexes = list(range(len(labels)))
    train_idx, test_idx = train_test_split(indexes, test_size=0.25, random_state=args.seed, stratify=labels)
    vectorizer = TfidfVectorizer(ngram_range=(1, 2), max_features=40_000, min_df=2, max_df=0.995, sublinear_tf=True, token_pattern=r"(?u)\b\w\w+\b", lowercase=True)
    x_train = vectorizer.fit_transform([documents[index] for index in train_idx])
    x_test = vectorizer.transform([documents[index] for index in test_idx])
    y_train = [labels[index] for index in train_idx]
    y_test = [labels[index] for index in test_idx]
    classifier = LogisticRegression(C=1.0, class_weight="balanced", max_iter=1000, random_state=args.seed)
    classifier.fit(x_train, y_train)
    probabilities = classifier.predict_proba(x_test)[:, list(classifier.classes_).index(1)]
    predictions = (probabilities >= 0.5).astype(int)
    metrics = {
        "model": "TF-IDF word unigram/bigram + logistic regression",
        "dataset": "False-Positive-Community/open-malicious-code-benchmark",
        "dataset_commit": coverage["dataset_commit"],
        "dataset_license": "BSD-2-Clause (benchmark repository; package licenses/labels remain dataset-specific)",
        "labels": "package-level benign/malicious; only Python and JavaScript package archives",
        "split": {"method": "stratified package-level holdout", "seed": args.seed, "train_packages": len(train_idx), "test_packages": len(test_idx)},
        "coverage": coverage,
        "threshold": 0.5,
        "metrics": {
            "accuracy": float(accuracy_score(y_test, predictions)),
            "precision": float(precision_score(y_test, predictions, zero_division=0)),
            "recall": float(recall_score(y_test, predictions, zero_division=0)),
            "f1": float(f1_score(y_test, predictions, zero_division=0)),
            "roc_auc": float(roc_auc_score(y_test, probabilities)),
            "confusion_matrix_labels_benign_malicious": confusion_matrix(y_test, predictions, labels=[0, 1]).tolist(),
        },
        "limitations": [
            "Experimental research signal, not a malware verdict or safety guarantee.",
            "The benchmark has 800 selected Python/JavaScript packages; some file labels were generated with expert and LLM review.",
            "The random package-level holdout is not a time-split or independent real-world validation set.",
            "Packages without readable selected source/config files are excluded; report coverage before interpreting metrics.",
            "This model does not support other languages, binaries, runtime behavior, or full dependency-resolution semantics.",
        ],
        "trained_at": datetime.now(timezone.utc).isoformat(),
        "seed": args.seed,
    }
    vocab = {term: int(index) for term, index in vectorizer.vocabulary_.items()}
    weights = classifier.coef_[0].tolist()
    model = {
        "format": "trustpull-tfidf-logreg-v1",
        "version": "omcbench-800-v1",
        "threshold": 0.5,
        "vocabulary": vocab,
        "idf": vectorizer.idf_.tolist(),
        "weights": weights,
        "intercept": float(classifier.intercept_[0]),
        "classes": [str(value) for value in classifier.classes_],
        "dataset_commit": coverage["dataset_commit"],
    }
    runtime_probabilities=[predict_text(documents[index],model)[0] for index in test_idx]
    max_inference_delta=max((abs(float(expected)-actual) for expected,actual in zip(probabilities,runtime_probabilities)),default=0.0)
    if max_inference_delta>1e-8:
        raise RuntimeError(f"Runtime model inference does not match scikit-learn reference probabilities (max delta {max_inference_delta:g}).")
    metrics["runtime_inference_max_abs_error"] = max_inference_delta
    args.model_out.parent.mkdir(parents=True, exist_ok=True)
    args.metrics_out.parent.mkdir(parents=True, exist_ok=True)
    args.model_out.write_text(json.dumps(model, separators=(",", ":")) + "\n", encoding="utf-8")
    args.metrics_out.write_text(json.dumps(metrics, indent=2) + "\n", encoding="utf-8")
    print(json.dumps(metrics, indent=2))
    print(f"Model artifact: {args.model_out} ({args.model_out.stat().st_size:,} bytes)")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
