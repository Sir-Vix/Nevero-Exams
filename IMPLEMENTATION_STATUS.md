# Nevero Exams — implementation and verification status

## Implemented in this update
- Password recovery request and password reset flow through Supabase Auth.
- Account deletion RPC and cleanup of dependent account data, including shared exams and attempts.
- Student-by-default profiles; the migration aligns new-user profile creation and profile RLS with the deployed `profiles.user_id` schema. Client-side attempts to set/change the role are blocked by a database trigger. Admin identity is retained/set through the owner-only SQL cleanup procedure.
- Admin Mode / Student Mode switch for the admin account. Shared pending manual grading is exposed only in Admin Mode and the database RPC independently checks `is_admin()`.
- Cross-account shared exam catalog. Any student can publish their own exam, list published exams, create a private copy, solve it, and submit it. Re-publishing the same local exam publishes a new immutable version and retires the prior version from discovery; this preserves the original answer key for existing attempts. Unpublishing hides a version from new discovery while existing copies retain their ability to submit.
- Published payloads are sanitized on the server. Correct options, text/numeric answers, matching keys, ordering keys, and tolerance values remain in the private server-side answer key and are not returned by the catalog RPC.
- Server-side grading for multiple choice, multiple select, true/false, numeric, short answer, matching, and ordering questions. Essay/drawing questions are held for admin grading; the admin grading RPC is server-authorized.
- Shared exam owner can unpublish the original. Students cannot edit the owner's published source; their local copies are separate.
- Local account data continues to be saved. Sync retries when the browser returns online; a version-aware database RPC now detects stale writes from another device instead of silently overwriting a newer snapshot. A visible conflict state preserves local data and offers an explicit, confirmed local-to-cloud replacement after backup.
- Cleanup script clears the retained admin account's trial data and deletes other Auth accounts after the owner email is explicitly set; it can be rerun to remove temporary acceptance-test accounts before launch.

## Known limitations that must remain visible
- Personal app data still uses the existing per-account JSONB snapshot (`user_app_state`), not the normalized relational tables as the active source of truth.
- Offline sync retries on reconnect and detects snapshot-version conflicts between devices. It does not merge records automatically: if both devices changed data, the app preserves the local copy, flags the conflict, and requires a backup plus explicit confirmation before replacing the cloud snapshot.
- Shared-exam grading and publishing are implemented through new SQL RPCs, but the SQL has not been executed against the user's live Supabase project in this environment.
- Admin shared manual grading still uses its separate pending-attempt panel; written feedback/comments are not yet supported.
- The local attempt grading page now reconstructs the submitted exam sheet in its original question order, renders the student's saved essay/drawing answers and paper annotations over the sheet, and provides a score input for every question with a visible maximum. Scores are validated from zero through the question maximum before saving; the running total and percentage update while grading.
- The grading review now keeps the submitted paper free of grading-only UI so its dimensions/content match the saved attempt view; model answers are displayed in a separate per-question grading panel for objective, true/false, matching, ordering, short-answer, numeric, essay, and drawing questions. Drawing questions can now store an optional textual model/criteria answer.
- Password recovery depends on Supabase URL Redirect configuration and working email delivery.

## Verification
- All 15 JavaScript/JSX source files passed a TypeScript transpilation syntax check after the latest changes. Relative import paths were checked and none were missing.
- A full Vite production build and ESLint run could not be completed because `npm ci` failed: DNS resolution for `registry.npmjs.org` returned `EAI_AGAIN`.
- No live Supabase integration/browser test was possible from this environment. SQL scripts require execution in the user's Supabase SQL Editor and the two-account acceptance test described in `SUPABASE_SETUP.md`.

The updated grading UI and model-answer renderer passed a TypeScript JSX parser check. A full review sequence is provided in `REVIEW_CHECKLIST_AR.md`. This package is a review candidate, not production-verified: dependency installation, production build, ESLint, live SQL execution, and two-account acceptance tests must pass before real student use.
