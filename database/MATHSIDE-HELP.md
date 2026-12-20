# Mathside Help deployment

The public site calls the Supabase Edge Function `mathside-help`. Quick help stays local. Ask AI sends one question to OpenAI with storage disabled. Recovery is separate and cannot create a session, reset a password or grant access to grades. A username match does not prove ownership.

## Configure in staging first

1. Verify the UUID keys and membership tables in `mathside-help.sql` against the project. Run that file in the Supabase SQL editor as the database owner. Keep the schema `mathside_help` outside the Data API exposed schemas.
2. In Supabase Edge Function secrets, set `HELP_HMAC_KEY` to a randomly generated high-entropy string (at least 32 random bytes encoded as hex) and `OPENAI_API_KEY` to a server-only key with access to gpt-4.1-mini. Set usage alerts and review the school's student data and AI provider requirements before enabling AI. Never put secrets in the website or commit them.
3. From the repository root with the Supabase CLI linked to the intended project, run `supabase functions deploy mathside-help --no-verify-jwt`. The endpoint is intentionally available before login. The website uses the existing publishable key. The service role is used only inside the function. Verify the gateway supplies a trusted client IP header and configure upstream abuse protection. The SQL limits include a shared cap, so a busy school network may need tuning.
4. Leave `HELP_RECOVERY_ENABLED` unset until the following mappings are populated and verified. Empty mappings will not find existing students.

## Connect the authoritative roster

The checkout only contains calls to create-students. Its private implementation and the official school source are needed for this step. From the trusted registration backend or a protected import job, backfill both mappings and keep them synchronized when registrations or schools change. Use parameterized SQL with a private database connection. Never accept these mappings from the chat client.

- Upsert `mathside_help.learners(student_id, lrn_mac)` for each verified student. Compute the lowercase hex HMAC-SHA256 of UTF-8 `lrn:` followed by exactly 12 digits, using the literal UTF-8 secret string as the key. Keep leading zeros. See `mac` in the function. If existing LRNs are stored as irreversible digests, adapt the lookup to the existing trusted verification routine instead of trying to recover raw values.
- Upsert `mathside_help.schools(section_id, school)` from the official school assigned to each section. Do not infer school from a name typed by a student.
- Remove revoked mappings immediately. Refresh all learner MACs on key rotation. Check that section membership represents current enrollment and profile display names are the registered full names. The query ignores case and repeated spaces but preserves name order and punctuation.
- Set `HELP_RECOVERY_ENABLED=true` only after synchronization is in place. Disable it during any interruption of synchronization.

## Verify before publishing the site

Run `node tests/mathside-help.cjs` for mocked function checks. Using synthetic records in staging, try a correct five-field lookup, each field wrong individually, a teacher account, and an unregistered learner. Only the matching student should return a username. Confirm anonymous and authenticated roles cannot directly call either SQL function. Check the AI response to a harmless math question and verify the AI request has no recovery fields. Never record request bodies or use production learner details in test logs.
