# Enable sign-in providers

TrustPull uses Supabase Auth so passwords and OAuth credentials are handled by an identity provider, not by this app. The repository includes working client flows for Google OAuth, Apple OAuth, email/password, and phone one-time codes. They remain inactive until a Supabase project and provider credentials are configured.

1. Create a Supabase project and configure the allowed site URL and redirect URLs for local development and the production domain.
2. Configure `SUPABASE_URL` and `SUPABASE_ANON_KEY` as server environment variables. Locally, copy `.env.example` to `.env` and add your values; on Vercel, add them to the project's Environment Variables for Preview and Production, then redeploy. The site reads these public browser settings from `/api/config`. Never put a service-role key in browser code, an environment value exposed to the browser, or this repository.
3. In Supabase Auth, enable Google and Apple and enter each provider's client ID, secret, and callback URL from its developer console.
4. Enable email/password and configure email confirmation, SMTP, password rules, and rate limits.
5. Enable phone authentication, connect a real SMS provider, set its credentials, and restrict SMS abuse with provider/Supabase limits.
6. Test provider callbacks on the actual deployment domain before announcing registration.

The app does not store user passwords or SMS codes. Supabase persists the client session. Scan history is currently stored in the browser that created it; cross-device history and organization accounts require a database schema with row-level security before launch.

Provider credentials and a production domain were not supplied, so login cannot be live until those values are configured. Sign-in does not gate scans or protect saved reports; do not treat it as access control.
