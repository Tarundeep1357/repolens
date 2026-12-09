import unittest
from unittest.mock import patch
from urllib.error import URLError

import server


class FakeResponse:
    headers = {"Content-Length": "12"}

    def __enter__(self):
        return self

    def __exit__(self, *_args):
        return False

    def read(self, _limit):
        return b'{"ok": true}'


class GitHubFetchRetryTests(unittest.TestCase):
    @patch("server.time.sleep")
    @patch("server.urllib.request.urlopen")
    def test_transient_network_failure_is_retried(self, urlopen, _sleep):
        urlopen.side_effect = [URLError("temporary network issue"), FakeResponse()]

        self.assertEqual(server.get_json("https://api.github.com/repos/example/project"), {"ok": True})
        self.assertEqual(urlopen.call_count, 2)

    @patch("server.time.sleep")
    @patch("server.urllib.request.urlopen")
    def test_persistent_network_failure_returns_retryable_scan_error(self, urlopen, _sleep):
        urlopen.side_effect = URLError("temporary network issue")

        with self.assertRaises(server.ScanError) as raised:
            server.get_json("https://api.github.com/repos/example/project")

        self.assertEqual(raised.exception.status, 502)
        self.assertIn("after three attempts", str(raised.exception))
        self.assertEqual(urlopen.call_count, 3)


if __name__ == "__main__":
    unittest.main()
