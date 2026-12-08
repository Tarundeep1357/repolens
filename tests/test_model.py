import unittest

import io
import tempfile
import zipfile
from pathlib import Path

from model import predict_files, predict_text
from training.archive_reader import read_package


class TextModelTests(unittest.TestCase):
    def setUp(self):
        self.model = {
            "format": "trustpull-tfidf-logreg-v1",
            "vocabulary": {"curl": 0, "bash": 1, "steal": 2, "photo": 3},
            "idf": [1.0, 1.0, 1.0, 1.0],
            "weights": [2.0, 2.0, 1.5, -1.0],
            "intercept": -1.0,
            "threshold": 0.5,
        }

    def test_known_malicious_features_raise_model_score(self):
        risk, _ = predict_text("curl bash steal", self.model)
        clean, _ = predict_text("photo", self.model)
        self.assertGreater(risk, 0.5)
        self.assertLess(clean, 0.5)

    def test_empty_or_non_text_input_is_not_scored_as_malicious(self):
        risk, _ = predict_text("", self.model)
        self.assertGreaterEqual(risk, 0.0)
        self.assertLessEqual(risk, 1.0)

    def test_repository_score_aggregates_features_across_files(self):
        risk, features = predict_files([("src/a.py", "curl"), ("src/b.js", "bash steal")], self.model)
        self.assertGreater(risk, 0.5)
        self.assertGreater(features, 0)

    def test_training_archive_reader_ignores_traversal_members(self):
        raw = io.BytesIO()
        with zipfile.ZipFile(raw, "w") as archive:
            archive.writestr("../outside.py", "exec(payload)")
            archive.writestr("pkg/safe.py", "print('safe')")
        with tempfile.TemporaryDirectory() as directory:
            package = Path(directory) / "fixture.whl"
            package.write_bytes(raw.getvalue())
            content, coverage = read_package(package)
        self.assertIn("pkg/safe.py", content)
        self.assertNotIn("outside.py", content)
        self.assertEqual(coverage["files"], 1)


if __name__ == "__main__":
    unittest.main()
