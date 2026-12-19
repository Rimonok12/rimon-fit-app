# RepUp for Android

The phone app for RepUp, a gym training log in Bangla and English. It talks to the same backend as the web app (https://repup.webchai.site), follows the same training rules and works with no signal in the gym.

From 0.3.0 the app is **RepUp** with the application id `site.webchai.repup`. It installs as a new app next to the old "Rimon Fit" (`site.webchai.rimonfit`), which can be uninstalled once the data shows in RepUp.

## What it does

- **Sign in** with your mobile number and the 6-digit code the server texts to it (Android can fill the code from the SMS). No PIN or password. The session token is kept in the Android keystore; you stay signed in for 60 days and each use renews it. Sign-up is open only to the numbers the server allows (the launch switch on the web admin).
- **Bangla and English.** Bangla is the default for new users; the account's language from `/me` is followed (the owner's is English). A toggle on the sign-in screen, in More and in Settings saves the choice on the phone and on the account (`PATCH /api/v1/me`). Every word comes from the web app's own dictionaries (copied into `src/i18n/dict`), so both apps say the same thing; Bangla letters are drawn in Anek Bangla next to Manrope, like the web. Weights, reps and prices stay in Latin digits (৳149).
- **Onboarding** for new members, the same eleven questions as the web `/welcome` (name, sex, birth year, height, weight, goal, experience, place, days and split, rest days, units), one per screen with a progress bar, sliding transitions and haptics, then a summary with calories, protein, the split and the first workout. The owner never sees it.
- **Today:** the next workout of *your* split from the server (3-Day Rotation, Push/Pull/Legs, Upper/Lower, Full Body, Bro Split or a custom split) with your rest weekdays; a missed day brings the same workout back; A/B templates, the week strip, "Change" to pick any day of your split, and "Past date".
- **Logger:** weight and reps steppers in your units (kg or lb) with last session's numbers, a tick to finish a set, warm-up ramp, set types, optional RPE, supersets (Pro), swap, plate calculator, notes and machine settings, pain flag, progression advice (Pro), and a finish summary.
- **Rest timer** with vibration, a chime, the screen kept on, and a notification when the rest ends while the phone is locked or the app is in the background.
- **History** grouped by training week (Free: the last 30 days, with a lock for older ones). **Progress:** a weekly summary and the body-weight log for everyone; charts, records, weekly sets per muscle, consistency and measurements with Pro.
- **Calories and the daily log (Pro), library and custom exercises (custom ones Pro), body measurements and progress photos (Pro), template editor (Pro).**
- **Plans:** Free and Pro. New members get a 7-day Pro trial; Pro parts show a lock and an upgrade sheet, and any `402 pro_required` from the server opens the same sheet. An in-app banner warns 3 days before Pro or the trial ends and after it ended; a countdown shows during the trial. The owner never sees an upsell.
- **Upgrade and payment:** monthly or yearly plan, the bKash number with a copy button or the Bangla QR, clear steps, TrxID and sender number, then the payment's state (checking, approved, not approved with the reason) and the payments history. The app reads `/me` again whenever it comes back to the foreground, so Pro opens right after the admin approves.
- **Your split:** view and change it (presets for everyone, the custom builder with Pro) and the rest weekdays; a preset change asks first because it restarts the rotation.
- **Account:** name, plan, sign out, a contact form (`POST /api/v1/contact`) and "Delete my account" with an SMS code (the owner account cannot be deleted).
- **Update check:** on every launch, and when the app comes back to the foreground at most every 6 hours, the app reads `GET /api/v1/app/version`. A newer version shows a "New version available" sheet with the notes in your language and a Download button that opens the link in the browser; below the minimum supported version a blocking screen offers only the download. With no link set the button is hidden.
- **Light and dark** follow the phone (light when unknown), with a sun/moon toggle; press-scale, sliding pills and staggered entrances everywhere; edge to edge with the right insets, 48 dp touch targets and accessibility labels.

Everything you log is saved on the phone first and sent to the server in order, exactly once, when there is a connection. See [docs/architecture.md](docs/architecture.md).

## Stack

Expo SDK 58 (React Native 0.88, New Architecture, Hermes) · Expo Router · TypeScript (strict) · Reanimated · expo-sqlite · expo-secure-store · expo-notifications · expo-haptics · expo-keep-awake · expo-audio · expo-clipboard · expo-image-picker and expo-image-manipulator · react-native-svg · Manrope and Anek Bangla · Zod · Vitest · adb + uiautomator for the emulator test.

No analytics, no crash reporting, no cloud builds. The only server the app talks to is the RepUp API.

Brand name, colours, the mark, the application id and the version live in one file: `src/config/brand.ts` (`app.config.ts`, the icon script and the screens read it). `npm run icons` renders the launcher icons (adaptive foreground, background and monochrome), the notification icon and the splash mark from it.

## Shared code with the web app

- `src/shared/` is a copy of `rimon-fit/src/domain` (with its tests): splits and rotation, templates, entitlements, payments, onboarding, units, calories, progression and the rest. Do not edit these files here; change them in the web repo first and copy them over.
- `src/i18n/core.ts` and `src/i18n/dict/*.ts` are copies of the web app's `src/lib/i18n/core.ts` and dictionaries. Words only the app needs are in `src/i18n/native.ts`.

```bash
npm run shared:diff   # expects ../rimon-fit next to this folder
npm run i18n:diff
```

## Run the checks

```bash
npm ci
npm run typecheck
npm run lint
npm test            # shared domain, plans and entitlements, update check, dictionaries, split and rotation views, outbox, sign-in answers
npx expo-doctor
```

GitHub Actions runs typecheck, lint and tests on every push. It does not build the APK.

## Build the APK (on this Mac)

Needs JDK 21 and the Android SDK. `android/` is recreated every time and never committed.

```bash
bash scripts/build-apk.sh                       # release APK for the live site (HTTPS only) -> dist/repup-0.3.0.apk
bash scripts/build-apk.sh http://10.0.2.2:3140  # local test build for the emulator -> dist/repup-0.3.0-local.apk
```

The script runs `expo prebuild` and `gradlew assembleRelease`, stops the Gradle daemon (set `KEEP_GRADLE=1` to keep it), and prints the size, SHA-256 and signer. Build settings come from `app.config.ts` and `plugins/with-android-build.js`: arm64-v8a only, a 3 GB Gradle heap, R8 minify, no cloud backup, cleartext HTTP off (a local test build allows plain HTTP to its one API host only, through a network security config), and the rest timer's `USE_EXACT_ALARM` permission (kept for this sideloaded build; on the Play Store it would be declared as a timer feature).

## Release signing (prepared, not active yet)

Until an upload key exists, release APKs are signed with the standard Android debug keystore in `~/.android`, and Gradle prints `RepUp signing: Android debug keystore`. Do this once, **before the public launch**:

1. Run `bash scripts/make-release-key.sh` on the build Mac. It asks you for a password (PKCS12 keystores use the same password for the store and the key, so you type the same one at each prompt). The passwords go only into the macOS login Keychain (`repup-upload-store-password` and `repup-upload-key-password`); the key is written to `~/.repup-keys/repup-upload.jks`. Nothing is written into this repo.
2. Back up `~/.repup-keys/repup-upload.jks` and the password **offline** (for example a USB stick plus a written note kept safe). If the key is lost, no update can ever install over the app again.
3. From then on `scripts/build-apk.sh` signs with the upload key (Gradle reads the passwords with `security find-generic-password -w` and prints `RepUp signing: release upload key ...`).
4. Switching keys means one reinstall: Android only installs an update signed with the same key, so phones with a debug-signed RepUp must uninstall it once and install the newly signed APK (their data is on the server; queued offline changes should be synced first).

## Test on the emulator

1. In `../rimon-fit`: `npm run dev` (port 3140, local database `rimon_fit_dev`, a test number in `OWNER_PHONES` and `SMS_DRIVER=log` in its `.env.local`). The local server never sends an SMS: it writes each code to `../rimon-fit/.data/dev-sms.log`. In the local database add a member test number to the admin settings (`app_settings.testNumbers`), a fake bKash number such as `01700000000`, and an app version row.
2. Build and install the local test build: `bash scripts/build-apk.sh http://10.0.2.2:3140 && adb install -r dist/repup-0.3.0-local.apk`.
3. Run `E2E_RESET_TODAY=1 node e2e/run.mjs` (needs `adb`, `psql` and one running emulator). `FLOWS=owner|member|update` runs one part; `SHOTS=<folder>` also saves screenshots in light and dark mode.
   - **Owner:** sign-in in Bangla by default and the language toggle, a number without access refused with no SMS, a wrong code, the right code (60-day session), relaunch without signing in again, Today from the owner's server split, 3 sets saved and in Postgres after a forced restart, 2 sets in airplane mode synced exactly once, the rest notification in the background, swap and finish with History and Records, no upsells and no account deletion for the owner, the language saved on the account, sign out (token revoked).
   - **New member:** sign-up with the code from the log, onboarding to the summary (split, onboarding saved in Postgres), the first workout, a Pro feature during the trial, the trial ended (lock, upgrade sheet, banner), a payment with a TrxID (pending), approval through the local admin API, Pro open again after returning to the app, and account deletion with an SMS code (the account and its data gone from Postgres, the payment kept unlinked).
   - **Update:** a newer version shows the sheet, an empty link hides the Download button, a higher minimum shows the blocking screen; the local version row is reset afterwards.

   Maestro was tried first, but on this Mac its driver kept dropping the emulator's adb connection, so the test uses plain adb and uiautomator (`e2e/driver.mjs`).

## Install on your phone

1. Open the private GitHub release `android-v0.3.0` of `Rimonok12/rimon-fit` on the phone (signed in to GitHub) and download `repup-0.3.0.apk`.
2. Open the file and allow installs from your browser or Files app, then tap Install. RepUp is a new app: the old "Rimon Fit" stays until you remove it.
3. Open RepUp, type your mobile number and enter the 6-digit code from the SMS. Once your workouts show, uninstall "Rimon Fit".

## Configuration

| Name | Purpose |
|---|---|
| `EXPO_PUBLIC_API_URL` | API base URL baked into the build. Default `https://repup.webchai.site` (from `src/config/brand.ts`). |

There are no secrets in this repo. The SMS service key is only on the server, the session token only in the phone's secure storage, and the upload key's passwords only in the macOS Keychain.
