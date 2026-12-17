# Nevero Exams — Feature Update Candidate

## Changes included in this candidate
- Confirmed the five subjects for every student: Arabic, English, National History, Programming, and Psychology. Programming and Psychology are both always visible; the profile specialty no longer hides one of them.
- Added a shared curriculum catalog managed in Admin Mode: add subjects, chapters, and lessons; chapter/lesson order can be changed. Students read the same curriculum and choose lesson titles when creating questions.
- Added exam scope selection for one or multiple chapters, while preserving lesson-only and whole-subject exams.
- Added admin account directory backed by admin-only SQL RPCs. The admin can open a student's account snapshot in a read-only view; local store mutators are disabled and account settings, exam submission, and admin actions are blocked while viewing another account.
- Added in-app notifications, admin broadcast/targeted messages, admin alerts for new student profiles and (when shared-exam tables exist) newly published exams and submitted attempts.
- Added foreground device notifications through Supabase Realtime, a Web Push subscription flow, Service Worker push handlers, and a `send-push` Supabase Edge Function. Background push requires VAPID secrets, deployment of the Edge Function, and each user enabling notifications.
- Added PNG app icons (192/512), updated the PWA manifest name/short name to `Nevero Exams`, and updated the Service Worker cache version.
- Fixed single-answer radio handling for multiple-choice questions and normalized legacy multiple-choice questions to one correct option when edited.
- Added true/false explanation fields and the English "Correct the error" question type (manual grading).
- Added camera/image OCR capture for question text, model-answer text, and student answers using Tesseract.js (`ara+eng`). OCR requires internet access to load the OCR engine/language data and the extracted text must be reviewed.

## Required Supabase steps
1. Confirm `SUPABASE_CLOUD_SYNC.sql`, `SUPABASE_FINAL_MIGRATION.sql`, and `SUPABASE_SHARED_EXAMS.sql` are installed. Do not run the legacy combined migration or destructive cleanup script.
2. If shared-exam SQL was run before the correction question type was added, rerun the updated `SUPABASE_SHARED_EXAMS.sql`.
3. Run `SUPABASE_FEATURES_MIGRATION.sql` once in the Supabase SQL Editor.
4. For background push after the app is closed, deploy `supabase/functions/send-push/index.ts`, set VAPID secrets in Supabase, set `VITE_VAPID_PUBLIC_KEY` in local/Vercel environment, rebuild/redeploy, and have users enable notifications in Settings.

## Verification status
- All project JavaScript/JSX files passed a TypeScript parser/syntax pass (`tsc --allowJs --jsx react-jsx --noEmit --noResolve`).
- A full Vite production build and ESLint run were not completed: `npm ci` timed out while dependency installation was attempted in this environment.
- Supabase SQL and Edge Function have not been executed against the user's live project. Run the migration and acceptance tests before production use.
- The actual second-year Baccalaureate subject/chapter/lesson content has not been prefilled; the admin can add the official subjects and ordered chapters/lessons in Admin Mode. Exact curriculum data must be confirmed for the user's track/year.

This is an implementation candidate, not a live-deployment confirmation. Existing user data is not intentionally deleted or reset by these changes.
