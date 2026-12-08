import unittest

from model import MODEL_PATH, load_model, predict_files
from server import analyze


class TrainedModelArtifactTests(unittest.TestCase):
    def test_deployed_model_artifact_scores_repository_text(self):
        self.assertTrue(MODEL_PATH.is_file(), "Run the documented training pipeline to create the model artifact")
        model = load_model()
        self.assertEqual(model["format"], "trustpull-tfidf-logreg-v1")
        score, known_features = predict_files([("src/example.py", "def parse(value): return value")], model)
        self.assertGreaterEqual(score, 0.0)
        self.assertLessEqual(score, 1.0)
        self.assertGreaterEqual(known_features, 0)

    def test_report_labels_the_model_as_experimental_and_counts_scored_files(self):
        repo = {"full_name": "fixture/repository", "language": "Python", "license": {"spdx_id": "MIT"}}
        report = analyze(repo, [("src/example.py", "def parse(value): return value")], "", "", False)
        self.assertEqual(report["layers"]["ml_model"]["status"], "experimental_scored")
        self.assertEqual(report["layers"]["ml_model"]["files_scored"], 1)


if __name__ == "__main__":
    unittest.main()
