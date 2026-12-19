# Rimon Fit for Android

The phone app for Rimon Fit, a private gym training log. It talks to the same backend as the web app (https://rimon.webchai.site), follows the same training rules and works with no signal in the gym.

## What it does

- **Sign in** with your mobile number and the 6-digit code the server texts to it (Android can fill the code from the SMS). No PIN or password. The app keeps a session token in the Android keystore; you stay signed in for 60 days and each use renews it.
- **Today:** the next workout of the rotation (Day 1 Back + Biceps, Day 2 Chest + Triceps, Day 3 Shoulders + Legs; Friday is rest; a missed day brings the same workout back), A/B templates, the week strip, "Change" to pick any of the six workouts, and "Past date" to log an earlier day.
- **Logger:** kg and reps steppers with last session's numbers under each, a tick to finish a set, warm-up ramp, set types, optional RPE, supersets, swap, plate calculator, notes and machine settings, pain flag, the progression hint ("Stay at 60 kg and beat last time's reps" / "go up to 62.5 kg"), and a finish summary (duration, sets, volume, records).
- **Rest timer** with vibration, a chime, the screen kept on, and a notification when the rest ends while the phone is locked or the app is in the background.
- **History** grouped by training week; any workout can be opened and edited.
- **Progress:** weight trend, weekly hard sets per muscle against the 10-20 guide, estimated 1RM per lift, personal records, consistency heatmap and streak, weekly volume, measurements.
- **Calories:** targets from the 7-day average weight, calories and protein eaten, weigh-in, steps, water, sleep and cardio, last 14 days.
- **Library:** search and filters, add, edit and archive custom exercises, per-exercise settings, and the A/B template editor.
- **Body:** measurements and private progress photos (WebP under 200 KB, shown only through the signed-in API).
- **Settings:** profile, calorie maths, rotation start, bar and plates, warm-ups, theme (system, light or dark, also a sun/moon button on Today), sync status, sign out.

Everything you log is saved on the phone first and sent to the server in order, exactly once, when there is a connection. See [docs/architecture.md](docs/architecture.md).

## Stack

Expo SDK 58 (React Native 0.88, New Architecture, Hermes) · Expo Router · TypeScript (strict) · Reanimated · expo-sqlite · expo-secure-store · expo-notifications · expo-haptics · expo-keep-awake · expo-audio · expo-image-picker and expo-image-manipulator · react-native-svg · Manrope · Zod · Vitest · adb + uiautomator for the emulator test.

No analytics, no crash reporting, no cloud builds. The only server the app talks to is the Rimon Fit API.

## Shared rules with the web app

`src/shared/` is a copy of `rimon-fit/src/domain` (with its tests) taken from web commit `91eedc0` (phone numbers and the sign-in lockout rules were added there). Do not edit these files here; change them in the web repo first, copy them over and check with:

```bash
npm run shared:diff   # expects ../rimon-fit next to this folder
```

## Run the checks

```bash
npm ci
npm run typecheck
npm run lint
npm test            # shared domain maths, phone numbers, op replay, screen views, sign-in answers, outbox queue and retry
npx expo-doctor
```

GitHub Actions runs typecheck, lint and tests on every push. It does not build the APK.

## Build the APK (on this Mac)

Needs JDK 21 and the Android SDK (`ANDROID_HOME`). `android/` is recreated every time and never committed.

```bash
export JAVA_HOME=/opt/homebrew/opt/openjdk@21 PATH=/opt/homebrew/opt/openjdk@21/bin:$PATH
export ANDROID_HOME=/opt/homebrew/share/android-commandlinetools

# release APK for the live site (HTTPS only, cleartext off)
EXPO_PUBLIC_API_URL=https://rimon.webchai.site npx expo prebuild --platform android --clean
cd android && EXPO_PUBLIC_API_URL=https://rimon.webchai.site ./gradlew assembleRelease
# -> android/app/build/outputs/apk/release/app-release.apk
./gradlew --stop
```

Build settings come from `app.config.ts` and `plugins/with-android-build.js`: arm64-v8a only, a 3 GB Gradle heap, R8 minify, no cloud backup, and signing with the standard Android debug keystore (`~/.android/debug.keystore`, made by Gradle).

**Signing:** this APK is for sideloading only. Updates install over the old version only when they are signed with the same key, so build updates on this Mac (or copy `~/.android/debug.keystore` with care). Publishing on the Play Store needs your own upload key and an app bundle; that is a later step. The rest timer uses the `USE_EXACT_ALARM` permission so it fires on time; on the Play Store you would declare it as a timer feature.

## Test on the emulator

1. In `../rimon-fit`: `npm run dev` (port 3140, local database `rimon_fit_dev`, a test number in `OWNER_PHONES` and `SMS_DRIVER=log` in its `.env.local`). The local server never sends an SMS: it writes each code to `../rimon-fit/.data/dev-sms.log`.
2. Build a test APK that talks to the Mac from the emulator (this one allows plain HTTP):

   ```bash
   EXPO_PUBLIC_API_URL=http://10.0.2.2:3140 npx expo prebuild --platform android --clean
   cd android && EXPO_PUBLIC_API_URL=http://10.0.2.2:3140 ./gradlew assembleRelease && cd ..
   adb install -r android/app/build/outputs/apk/release/app-release.apk
   ```

3. Run the end-to-end test: `E2E_RESET_TODAY=1 node e2e/run.mjs` (needs `adb`, `psql` and one running emulator; `E2E_RESET_TODAY=1` first deletes workouts dated today from the local test database, because the run starts today's workout itself). It reads the test number from the web repo's `.env.local` and each code from the local SMS log, drives the app with adb and uiautomator (`e2e/driver.mjs`) and checks Postgres between steps: a number without access refused with no SMS, a wrong code with the tries left, the right code signing in, the session surviving a force-stop and relaunch, today's workout, 3 sets surviving a forced restart, 2 sets logged in airplane mode and synced exactly once after reconnecting, the rest notification while the app is in the background, a swap and finish with History and Records updated, weigh-in and calories, a custom exercise, and sign out (token revoked on the server).

   Screenshots: `node e2e/screens.mjs <folder>` (or `SHOTS=sign-in` for just the phone and code steps).

   Maestro was tried first, but on this Mac its driver kept dropping the emulator's adb connection on the workout screen, so the test uses plain adb.

## Install on your phone

1. Open the private GitHub release `android-v0.2.0` of `Rimonok12/rimon-fit` on the phone (signed in to GitHub) and download `rimon-fit-0.2.0.apk`.
2. Open the file. Android asks to allow installs from your browser or Files app: allow it for that app, then tap Install (or Update, over 0.1.0: it is signed with the same key, so nothing has to be removed first).
3. Open Rimon Fit, type your mobile number, tap Continue and enter the 6-digit code from the SMS. If it says "SMS sign-in isn't set up yet", the BulkSMSBD key still has to be added on Vercel (then redeploy the web app).

## Configuration

| Name | Purpose |
|---|---|
| `EXPO_PUBLIC_API_URL` | API base URL baked into the build. Default `https://rimon.webchai.site`. |

There are no secrets in this repo. The SMS service key is only on the server and the session token only in the phone's secure storage.
