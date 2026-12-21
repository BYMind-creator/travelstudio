# Isolated v36 Beta deployment
- Branch: v36/production-readiness; no merge into main.
- Demo: /demo.html uses browser IndexedDB only. No Supabase writes.
- Beta: /index.html uses the separate Tokyo project only when the two TS_BETA environment variables are present. The normal build leaves config.js untouched.
- Only the publishable key is included in the static site. No service-role or AI API credentials are configured.
- Email OTP requires Supabase Auth settings and a six-digit email template; delivery and OAuth have not been verified. Keep OAuth hidden until configured.
- Beta data is test-only; do not enter real personal or booking information. The original Real Feedback legal-policy/data-ownership items remain open.
- Production-readiness migrations are applied in filename order; original Real Feedback migration is renumbered to 20261220050000 because preview privacy occupies the original version.

- Demo now ships all 10 source templates and their structured/reference enrichment as a generated static catalog; each template has a separate local IndexedDB record. The old Demo record remains accessible separately. Regenerate using `node scripts/generate-demo-templates.mjs`; `--check` detects drift. External images may make requests to image hosts, but Demo never writes to Supabase.

- Template content enrichment: all 236 non-note cards now have editorial descriptions; 146 cards have map-search URLs. Original card order, photos, fixed times, booking state, official links and notes are unchanged. New text is guidance, not verified schedules or bookings. For an existing Beta catalog, run template-reference-info.sql after the previous seeds (replace owner email with templates@travelstudio-beta.invalid); the SQL exact-match guard intentionally aborts if platform card titles/order have changed. Existing Demo IndexedDB records retain user edits; use a fresh browser profile to inspect the updated defaults.

- Photo update: 16 Wikimedia Commons images supplement the original 38 item photos (54 total); photo credits are public at /photo-credits.html. Existing Beta platform items are updated only when missing a photo, using exact trip/day/sort/title matches. Image hosts are external; visual/network QA is still required.

- Complete card images: run template-photo-fill.sql after existing seeds, substituting the isolated Beta owner email. All 264 items have a photo or explicitly marked first-party illustration. 61 item photos remain external; 203 items have illustrations. Original photos and copied user trips are not overwritten. The illustration origin is the current v36 demo site; replace it before other deployment. Browser rendering resolves first-party illustration URLs to the current site and falls back when external photos fail.

- Visit review: 1–5 stars and recommend/not recommend are independently saved for visited items, nullable and editable. Only trip members see reviews, no author IDs exposed; skip/undo visit clears both; copies start unreviewed. Internal report_place_reviews aggregates consented real trips only, at least 3 independent trips per metric. No public score is fabricated.

- Complete reviews: use reserved place_visits and reviews tables for per-user experience; rating, recommendation, optional body (1000 chars), one separate photo (5 MB JPEG/PNG/WebP), private/members/public scope. Public scope only appears on public non-held trips. Private bucket review-photos uses scoped read policies and expiring signed URLs. Undoing visit removes review records; unlinked photos are inaccessible to other users but not automatically purged. Demo uses local data URLs only. Login consent uses existing sign-in and inline notice for old sessions, preserves terms-version receipts and stats opt-out. No extra modal.

- Review hardening: personal JSON export includes self-authored review records, including reviews in joined trips; public projection returns only explicitly public reviews on public trips. Replaced/cleared own photos are removed when confirmed online; unlinked objects from undoing an entire shared visit or deferred writes may still require cleanup. Signed links expire after 120 seconds.
