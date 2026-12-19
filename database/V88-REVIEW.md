# Mathside V88 privacy review
Status: draft; do not merge to the public production branch until school/DPO review, database setup and tests are complete.

## Release checklist
- Confirm the correct production Supabase project shown in website config (do not change an older project).
- Review the policy with the institutional privacy representative; identify controller, official contact, effective date/version, actual providers, data inventory, valid legal bases, retention periods and any appeals/preservation holds.
- Confirm the school-approved guardian process when required. The learner notice is not proof of guardian consent. Do not activate access for an account requiring unattained guardian authorization; this school-controlled process is not implemented in this draft.
- Apply v88-privacy.sql to the correct project and verify row-level security with two separate test accounts. Verify anonymous access only to approved configuration, self-only request/acknowledgment access, server-generated timestamps and inability to set user_id or status. Ensure privacy staff have designated access and an approved queue handling procedure before activating. Requests can be handled by authorized administrative personnel; student requests are not routinely shared with teachers.
- Update the single configuration row with approved details only after policy text is finalized. Set approved=true last; no activation has been performed. Make separate consent/authorization records if required. Teacher onboarding checks the requested selections; after a confirmed account signs in, it must record its own versioned acknowledgment. Draft mode never claims an acknowledgment was saved.
- Verify real teacher signup, student sign-in, request receipt/status, device permission toggling, APK download and iOS/desktop install, and signed-in access to privacy links. Test browser/installed app mobile safe areas.
- Confirm existing photo management and archive cleanup against institutional retention requirements, including preservation holds. No photo cleanup algorithms or deletion operations are changed in this branch.
- Existing school records are not automatically deleted by a request. An authorized privacy representative must verify and act according to applicable restrictions, using existing approved workflows.
- Validate account deletion request process for users unable to sign in using the approved public privacy contact.
- For Google Play release, independently verify Data Safety declarations, account deletion, target audience and Families requirements.

## Notification follow-up
The current client can label a local PushManager subscription enabled without confirming server registration. Sign-out also starts unregister asynchronously before revoking the local Auth session, creating a possible race. The click handler awaits status before asking browser permission, which may lose user activation. Fix after connecting the correct project, inspect current notification RLS, insert triggers, webhook delivery and VAPID configuration. Test teacher and student events separately with real devices, without exposing score, feedback or student identities on lock screens. Local popup tests are not remote delivery tests.

## Verification status
JavaScript syntax, public policy anchor links and HTML integration are checked statically. Browser mock test exists but Chromium could not launch in the current environment. Backend migration/notification delivery have not been executed. APK and existing install paths were preserved in source.
