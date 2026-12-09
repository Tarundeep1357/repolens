import os

from vercel_api import VercelHandler


class handler(VercelHandler):
    def do_GET(self):
        # These are public browser settings, never a Supabase service-role secret.
        self.send_json(200, {
            "supabaseUrl": os.environ.get("SUPABASE_URL", ""),
            "supabaseAnonKey": os.environ.get("SUPABASE_ANON_KEY", ""),
        })
