"""Small, optional TF-IDF classifier inference with no runtime ML dependency."""
from __future__ import annotations

import json
import math
import re
from collections import Counter
from functools import lru_cache
from pathlib import Path
from typing import Iterable

MODEL_PATH = Path(__file__).resolve().parent / "models" / "trustpull-ml-v1.json"
TOKEN = re.compile(r"(?u)\b\w\w+\b")


def _feature_counts(text: str, vocabulary: dict[str, int]) -> Counter[int]:
    counts: Counter[int] = Counter()
    previous = None
    for match in TOKEN.finditer(text.lower()):
        token = match.group(0)
        index = vocabulary.get(token)
        if index is not None:
            counts[index] += 1
        if previous is not None:
            index = vocabulary.get(previous + " " + token)
            if index is not None:
                counts[index] += 1
        previous = token
    return counts


def predict_text(text: str, model: dict) -> tuple[float, int]:
    """Return experimental malicious-class probability and known-feature count."""
    if model.get("format") != "trustpull-tfidf-logreg-v1":
        raise ValueError("Unsupported TrustPull model format.")
    if not isinstance(text, str):
        text = ""
    vocabulary = model.get("vocabulary", {})
    idf = model.get("idf", [])
    weights = model.get("weights", [])
    if not isinstance(vocabulary, dict) or len(idf) != len(weights):
        raise ValueError("The TrustPull model artifact is malformed.")
    counts = _feature_counts(text, vocabulary)
    values = {}
    norm_squared = 0.0
    for index, count in counts.items():
        if index < 0 or index >= len(idf):
            continue
        value = (1.0 + math.log(count)) * float(idf[index])
        values[index] = value
        norm_squared += value * value
    norm = math.sqrt(norm_squared)
    score = float(model.get("intercept", 0.0))
    if norm:
        score += sum((value / norm) * float(weights[index]) for index, value in values.items())
    if score >= 0:
        probability = 1.0 / (1.0 + math.exp(-min(score, 700.0)))
    else:
        exp_score = math.exp(max(score, -700.0))
        probability = exp_score / (1.0 + exp_score)
    return probability, len(counts)


def predict_files(files: Iterable[tuple[str, str]], model: dict) -> tuple[float, int]:
    """Score eligible files as one repository document; file contents are not retained."""
    vocabulary = model.get("vocabulary", {})
    idf = model.get("idf", [])
    weights = model.get("weights", [])
    if model.get("format") != "trustpull-tfidf-logreg-v1" or not isinstance(vocabulary, dict) or len(idf) != len(weights):
        raise ValueError("The TrustPull model artifact is malformed or unsupported.")
    counts: Counter[int] = Counter()
    for path, text in files:
        counts.update(_feature_counts(f"\nFILE {path}\n{text}", vocabulary))
    values = {}
    norm_squared = 0.0
    for index, count in counts.items():
        if 0 <= index < len(idf):
            value = (1.0 + math.log(count)) * float(idf[index])
            values[index] = value
            norm_squared += value * value
    norm = math.sqrt(norm_squared)
    score = float(model.get("intercept", 0.0))
    if norm:
        score += sum((value / norm) * float(weights[index]) for index, value in values.items())
    if score >= 0:
        probability = 1.0 / (1.0 + math.exp(-min(score, 700.0)))
    else:
        exp_score = math.exp(max(score, -700.0))
        probability = exp_score / (1.0 + exp_score)
    return probability, len(counts)


@lru_cache(maxsize=4)
def load_model(path: str | Path = MODEL_PATH) -> dict | None:
    """Load the trained JSON model if deployed; a missing model disables this layer."""
    try:
        with Path(path).open("r", encoding="utf-8") as stream:
            model = json.load(stream)
    except FileNotFoundError:
        return None
    if model.get("format") != "trustpull-tfidf-logreg-v1":
        raise ValueError("Unsupported TrustPull model artifact.")
    return model
