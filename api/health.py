from vercel_api import VercelHandler


class handler(VercelHandler):
    def do_GET(self):
        self.send_json(200, {
            "ok": True,
            "service": "TrustPull MVP",
            "scan_mode": "public GitHub static analysis and OSV dependency advisories",
        })
