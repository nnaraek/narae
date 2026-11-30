# SAVE AU

Flutter (iOS/Android) + Supabase. See the MVP spec v1.0 for scope.

## Layout
- `supabase/migrations/` – schema + RLS, run in order (`supabase db push`).
- `supabase/functions/` – Edge Functions (`receipt-upload`, `receipt-confirm`).
- `app/` – Flutter app, feature-first.

## First run
```bash
cd app
flutter create . --org au.saveau --project-name save_au   # generates android/ ios/
flutter pub get
flutter test
flutter run --dart-define=SUPABASE_URL=... --dart-define=SUPABASE_ANON_KEY=...
```
Platform setup: iOS `NSCameraUsageDescription` / `NSPhotoLibraryUsageDescription`
in Info.plist; Android minSdk 21 (ML Kit text recognition), camera permission.

Never ship the `service_role` key in the app; it is only used inside Edge Functions.
