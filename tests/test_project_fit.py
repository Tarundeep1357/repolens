import unittest
from datetime import datetime, timezone

from server import calculate_fit


NOW = datetime(2026, 12, 7, tzinfo=timezone.utc)


class ProjectFitTests(unittest.TestCase):
    def test_goal_overlap_and_stack_evidence_are_reported_without_fake_aggregate(self):
        repo = {"description": "Vector database retrieval toolkit", "language": "Python", "pushed_at": "2026-12-06T00:00:00Z", "archived": False}
        files = [("README.md", "Vector database retrieval for Python applications."), ("src/index.py", "")]
        fit = calculate_fit(repo, files, "vector database retrieval", "Python", now=NOW)
        self.assertEqual(fit["matching_terms"], ["database", "retrieval", "vector"])
        self.assertEqual(fit["purpose_match"], 100)
        self.assertEqual(fit["stack_match"][0]["status"], "primary_language_matches")
        self.assertIsNone(fit["score"])
        self.assertIn("not combined", fit["scoring_method"])

    def test_missing_project_goal_does_not_invent_an_overall_fit_score(self):
        fit = calculate_fit({"language": "Python"}, [("main.py", "")], "", "", now=NOW)
        self.assertIsNone(fit["score"])
        self.assertIsNone(fit["purpose_match"])
        self.assertIn("project goal", fit["evidence"][0].lower())

    def test_stack_match_uses_source_files_when_primary_language_differs(self):
        repo = {"language": "Shell", "pushed_at": "2026-12-06T00:00:00Z"}
        fit = calculate_fit(repo, [("src/parser.py", "")], "shell script parser", "Python", now=NOW)
        self.assertEqual(fit["stack_match"][0]["status"], "source_files_found")
        self.assertIn("Python source files", " ".join(fit["evidence"]))

    def test_multiple_requested_stacks_are_reported_independently(self):
        repo = {"language": "Python"}
        fit = calculate_fit(repo, [("src/app.py", ""), ("web/app.ts", "")], "web api", ["Python", "TypeScript"], now=NOW)
        self.assertEqual([item["stack"] for item in fit["stack_match"]], ["Python", "TypeScript"])
        self.assertEqual([item["status"] for item in fit["stack_match"]], ["primary_language_matches", "source_files_found"])

    def test_archived_project_is_labeled_as_archived(self):
        fit = calculate_fit({"archived": True}, [], "some concrete project goal", "", now=NOW)
        self.assertEqual(fit["maintenance"], "archived")


if __name__ == "__main__":
    unittest.main()
