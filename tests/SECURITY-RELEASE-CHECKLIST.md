# Mathside V89 — security release checklist
This branch changes the website and PWA only. No database or account changes.

## Verified locally
- JavaScript parses; simulated service worker rejects private/unknown cache entries and keeps APK download network-controlled; sensitive push data is not displayed on the lock screen.
- Mock upload tests reject oversized files and mismatched signatures, validate signed HTTPS links.
- Mock push tests distinguish a successful server registration from local subscription only, avoid silently switching accounts, and confirm disable cleanup.
- Mock bell tests discard a stale response from another identity and clear the bell on sign-out.
- Config contains a public publishable key, not a service secret. No matching common private key/token patterns in checked current JS/HTML. Not a complete history or dependency scan.
- APK remains unchanged, and the existing signing certificate fingerprint matches assetlinks.json. Full native signer and real-device validation remain required.
- Existing inline scripting requires CSP compatibility review; strict script CSP is report-only, with base/object/frame restrictions enforced.

## Before production
1. Confirm current live backend and audit all RLS, role/column grants, security-definer functions, private storage, triggers and push delivery; do not infer live status from historical schema.
2. Review and test the preview on desktop and a real Android/iOS device. Include login, registration, account generation/reset and Excel export, grading, upload/download and archive, push opt-in/off, logout and switching accounts, notification taps, APK and PWA install, offline fallback and automatic update.
3. Ensure no sensitive content appears in server-generated notification payloads for old app versions; verify Web Push destination validation on the server. Validate notification creation, cron and webhook deliveries for teachers and students.
4. Review CSP console violations; enforce a strict script policy only after compatibility testing. Current report-only rule sends no external reports. Review pinned third-party dependencies and add verified integrity hashes where practical.
5. Enable MFA on admin accounts and protect main branch (require review/checks; preserve owner recovery). Do not put recovery codes, API secrets, database backups or student credentials in this repository.
6. Back up production database and file storage into encrypted restricted storage, test restoration in an isolated environment, confirm retention with the school. Do not upload raw backups to GitHub.
7. Add bot protection with a staged client and server configuration, then test registration, login and reset. Do not enable a server CAPTCHA before deploying compatible forms.
8. Rebase the separate V88 privacy draft on the security update after approval of school/controller/contact/process. No legal policy is activated here.
