# Isolated v36 Beta deployment
- Branch: v36/production-readiness; no merge into main.
- Demo: /demo.html uses browser IndexedDB only. No Supabase writes.
- Beta: /index.html uses the separate Tokyo project only when the two TS_BETA environment variables are present. The normal build leaves config.js untouched.
- Only the publishable key is included in the static site. No service-role or AI API credentials are configured.
- Email OTP requires Supabase Auth settings and a six-digit email template; delivery and OAuth have not been verified. Keep OAuth hidden until configured.
- Beta data is test-only; do not enter real personal or booking information. The original Real Feedback legal-policy/data-ownership items remain open.
- Production-readiness migrations are applied in filename order; original Real Feedback migration is renumbered to 20261220050000 because preview privacy occupies the original version.
