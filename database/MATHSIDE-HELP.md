# Mathside Help (V108)

The bilingual FAQ and small arithmetic examples run locally. The homepage chat does not collect or send student names, schools, LRNs, or passwords.

"Find my account" opens the existing login form in LRN mode. The learner supplies their registered 12-digit LRN and current password. The `mathside-lrn-signin` Edge Function checks the private, authoritative `mathside_student_lrns` registry and authenticates with Supabase Auth. It returns session tokens only after a successful password check. The username is visible in the authenticated student's Account panel.

The older `mathside-help` public username lookup is deprecated; leave `HELP_RECOVERY_ENABLED` unset. Do not expose learner usernames merely from identifying details. Learners without a registered LRN or current password must seek teacher assistance.

## Deployment and protection
- Apply `database/mathside-lrn-signin.sql` as the database owner.
- Deploy `supabase/functions/mathside-lrn-signin` with gateway legacy JWT verification disabled because this is a pre-login endpoint; it performs password authentication itself. The service-role key is used only in the server runtime. Do not log request bodies, passwords, LRNs or session tokens.
- The rate limiter is service-only and stores keyed hashes, not raw LRNs. It allows 5 attempts per identifier in 10 minutes and limits total requests. The private registry remains inaccessible to anon/authenticated roles.
- CORS permits the production Cloudflare Pages origin.
- Verify with a synthetic invalid LRN/password and a test learner whose LRN and password are known to its authorized tester. Never use real learner credentials in logs.
