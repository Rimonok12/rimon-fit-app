# Architecture

RepUp for Android is a native client for the same backend as the web app (`rimon-fit`, Next.js on Vercel, https://repup.webchai.site). It uses the same domain rules, the same `/api/v1` and the same `/api/v1/sync` op format, so the phone and the web never disagree. The API contract is `rimon-fit/docs/api.md`.

## Code layout

| Path | What lives there |
|---|---|
| `src/config/brand.ts` | Brand name, tagline, colours, the mark and squircle drawings, the application id (`site.webchai.repup`), the scheme, the version (`APP_VERSION`) and the default API URL. `app.config.ts` and `scripts/icons.mts` import it. |
| `src/shared/` | The web app's pure domain modules, copied unchanged with their unit tests: dates, rotation, splits (presets, custom, rest days), template generation, plan and swaps, progression, strength, calories, units, entitlements, payments, onboarding, warm-up and plates, streaks, lockout, phone numbers, the library and Bangla cues, the op schema with `replay`. `npm run shared:diff` compares them with `../rimon-fit/src/domain`. |
| `src/i18n/` | `core.ts` and `dict/*.ts` are copies of the web dictionaries (`npm run i18n:diff`); `native.ts` holds the words only the app needs; `format.ts` (dates, weekday, muscle and day names) and `cues.ts` are ported from the web; `use.ts` has `useLang` and `useT`. |
| `src/logic/` | Pure functions: the cached snapshot (`snapshot.ts`), replaying queued ops over it (`derive.ts`), the numbers each screen shows (`views.ts`), the plan and entitlements on the phone (`account.ts`), the update check (`update.ts`) and the sign-in answers (`sign-in.ts`). All unit tested. |
| `src/data/` | Everything with I/O: SQLite (`db.ts`), the outbox (`outbox.ts`, storage and transport injected so it is unit tested), the API client with the bearer token and the 401/402 listeners (`api.ts`), and the app store (`store.ts`: sign-in, account, language, snapshot, queue, update check, upgrade sheet). |
| `src/device/` | Haptics and the rest timer (local notification, chime, persisted end time). |
| `src/ui/` | Design tokens (`theme.ts`, same values as the web `globals.css`), theme provider, `text.tsx` (Bangla runs in Anek Bangla), building blocks, controls, charts, the mark and the muscle diagram. |
| `src/features/` | Larger pieces: the workout logger, exercise card and sheets, exercise picker, Pro locks and the upgrade sheet (`pro.tsx`), the update sheet and blocking screen (`update.tsx`), unit and split hooks (`app-hooks.ts`). |
| `src/app/` | Screens (Expo Router). `(tabs)/` holds Today, History, Progress, Calories and More; `onboarding`, `upgrade`, `split`, `account` and `contact` are new in 0.3.0. |
| `plugins/with-android-build.js` | Build settings applied on every prebuild: arm64 only, Gradle heap, signing (upload key or debug keystore), exact alarms, and the one-host cleartext rule for local test builds. |
| `scripts/` | `build-apk.sh`, `make-release-key.sh` (never run by a build), `icons.mts`, `chime.mjs`. |
| `e2e/` | The emulator test: `driver.mjs` (adb + uiautomator) and `run.mjs` (owner, member and update flows with Postgres checks). |

## Navigation

The root layout picks one stack group from the store: signed out → sign-in; signed in and `needsOnboarding(account)` (a member whose `onboarded` is false; never the owner) → onboarding, which keeps its summary on screen until "Start training"; otherwise the app. When the installed `versionCode` is below the server's `minVersionCode` the blocking update screen replaces everything. The upgrade sheet and the update sheet are mounted once at the root.

## Account, plans and the upgrade sheet

- `GET /api/v1/me` gives role, tier, trial and Pro expiry, entitlements and language. It is read after sign-in, on every return to the foreground (at most every 10 s), and whenever a call answers 402. The account is cached on the phone, and the snapshot carries a copy too, so the app opens offline.
- The phone recomputes the tier from the cached `proUntil` and `trialEndsAt` with the shared `tierOf`/`entitlements`/`expiryNotice` (`src/logic/account.ts`), so a trial that ends while offline locks the same parts the server does. The server stays the judge: every Pro route answers `402 pro_required`.
- `api()` reports any 402 to a listener; the store opens the upgrade sheet (never for the owner) and reads `/me` again. Background reads that can be 402 by design (photos for a free account) pass `quiet402`. Refused sync ops with `pro_required` (a daily log made while Pro was open, sent after it ended) also open the sheet.
- A plan change (payment approved, trial over) triggers a fresh snapshot, because the snapshot is cut to the plan.
- Locks: Calories and the daily log, Progress charts/records/volume, Body measurements and photos, the template editor, custom exercises, the custom split, supersets (logger menu), progression advice and stall/deload hints (hidden for Free), history older than 30 days.
- The expiry banner (3 days before the end, and a week after) and the trial countdown show on Today; More and Account show the plan. The owner sees none of them.

## Payments

`GET /api/v1/payments/config` (plans, prices, bKash number, QR, trial and refund days) is cached on the phone. The upgrade screen posts `{ plan, method, trxId, sender }` to `POST /api/v1/payments`, then polls `GET /api/v1/payments` every 6 s (up to 40 times) while one is pending, and reads `/me` each time so Pro opens as soon as the admin or the SMS webhook approves it. Rejected payments show the admin's reason. The bKash number is copied with `expo-clipboard`; nothing about payments is stored in the app's code.

## Languages

- The language is in the app store, saved on the phone (`kv` key `lang`, Bangla when nothing is saved). After sign-in the account's `language` from `/me` wins, unless a choice made on this phone has not reached the server yet (`lang:dirty`, sent with `PATCH /api/v1/me` as soon as possible). A new account without a language gets the phone's language; onboarding sends it too.
- Screens translate with `useT(dict)` over the copied web dictionaries; `src/i18n/i18n.test.ts` checks that every dictionary has the same keys and placeholders in both languages, real Bangla on the Bangla side, and no unused keys in `native.ts`.
- React Native has no font fallback list, so `src/ui/text.tsx` splits Bangla runs into nested spans in Anek Bangla (500 to 800, embedded at build time) and leaves Latin text and digits in Manrope. Every screen imports this `Text` instead of React Native's.
- The rest-timer notification and its channel name follow the current language.

## Sign-in

- Two steps, no PIN or password: the mobile number (`POST /api/v1/auth/otp/request`), then the 6-digit code (`POST /api/v1/auth/otp/verify` with `client: "native"`), with SMS autofill (`autoComplete="sms-otp"`, `textContentType="oneTimeCode"`). The answers are shown with the web's sign-in words (`src/logic/sign-in.ts`).
- The token is kept in `expo-secure-store` (Android Keystore backed) and sent as `Authorization: Bearer <token>`. Sessions last 60 days and slide with use.
- Any 401 later sends the app back to sign-in; queued changes are kept and sent after the next sign-in **by the same account**. The outbox is held after a sign-in until `/me` names the account: if a different account signs in on the phone, the previous account's unsynced changes are dropped (they belong to that account; the sign-out confirmation warned about them).
- Sign out calls `POST /api/v1/auth/logout` and clears the cached snapshot, account, drafts and rest timer. Deleting the account (`/account/delete/request` then `/account/delete/confirm` with the SMS code) also clears the outbox.

## Offline-first data

```
screen ── dispatch(op) ──> outbox (SQLite) ── POST /api/v1/sync ──> server (applied_ops: exactly once)
   ^                           │
   └── derive(snapshot, ops) <─┘      snapshot = /snapshot + /exercises (+ /photos with Pro), cached in SQLite
```

- Every change the logger, weigh-in and daily log make is an op with a client-made UUID, validated with the shared Zod schema. `dispatch` shows it at once, stores it in the SQLite `outbox` table and asks the outbox to send.
- The outbox sends in queue order, in batches of up to 100, retrying after 2, 5, 15, 30, then every 60 seconds; also when the network comes back and when the app returns to the foreground. A 401 pauses it until sign-in. Ops the server refuses move to a `failed` table (Settings can share or clear them).
- Applied ops are deleted only when a snapshot downloaded after them is cached; until then they are replayed on top of the older snapshot, so a set never flickers away.
- The snapshot comes from `GET /api/v1/snapshot` (the backup shape cut to the plan, plus the account, the split, rest days, units and what is locked), `GET /api/v1/exercises` and, with Pro, `GET /api/v1/photos`.
- Settings, the split, the library, templates, measurements, cardio, photos, payments and the contact form are online actions, like on the web: an API call, then a fresh snapshot.

## Splits and the rotation

There is no rotation hard-coded on the phone. Today, the week strip, History, Progress (streak and calendar), templates and the logger all use the split and rest weekdays from the server snapshot (`rotationOf(split, restDays)` from the shared `split.ts`) with the shared `todayState`, `projectSchedule` and `nextWorkout`. Day names come from the dictionary for preset days and from the split for custom days. Changing the split (`PUT /api/v1/split`) is online; a preset change restarts the rotation at day 1 today, which the split screen says before saving.

## Rest timer

- The end time is stored on the phone and a local notification is scheduled for it (`expo-notifications`, channel "Rest timer", high importance, custom chime). The manifest declares `USE_EXACT_ALARM` (and `SCHEDULE_EXACT_ALARM` up to Android 12) so the alarm fires on time with the screen locked. This is kept for the sideloaded build; a Play Store release would declare the timer use case.
- In the foreground the bar chimes and vibrates and the system banner stays quiet; in the background the system shows it. The screen stays on during a live workout (`expo-keep-awake`).

## Update check

`src/logic/update.ts` (unit tested): `GET /api/v1/app/version` is read on every launch and, when the app comes back to the foreground, at most every 6 hours. `versionCode` above the installed one → the "New version available" sheet (notes in the reader's language, Download opens the link in the browser; "Later" hides that version for 3 days); `minVersionCode` above the installed one → the blocking screen with only Download; an empty or non-https link hides the button. The last answer is cached so the blocking screen also shows offline.

## Build configuration

- Continuous native generation: `android/` is recreated by `npx expo prebuild` and never committed.
- `EXPO_PUBLIC_API_URL` is baked in at build time (default `https://repup.webchai.site`). Release builds for the live site allow HTTPS only (`usesCleartextTraffic=false`). A local test build aimed at `http://10.0.2.2:3140` gets a network security config that allows plain HTTP to that one host and nothing else.
- arm64-v8a only, R8 minify and resource shrinking on, `allowBackup=false`.
- Signing: the upload key from `scripts/make-release-key.sh` with passwords read from the macOS Keychain when it exists, otherwise the debug keystore; Gradle prints which one it used.

## Tests

- `src/shared/*.test.ts`: the web app's domain tests.
- `src/logic/*.test.ts`: snapshot conversion (split, rest days, units, locks), replay over a snapshot, the screen views with different splits and rest days, entitlement gating (owner, trial, a trial that ends offline, paid Pro, onboarding), the update check, and the sign-in answers in both languages.
- `src/i18n/i18n.test.ts`: dictionary coverage.
- `src/data/outbox.test.ts`: order, batching, backoff, reconnect, 401 pause and resume, refused ops, resend after a lost response, one flush at a time, holding until the account is known, dropping another account's queue.
- `e2e/`: the emulator test against the local backend, with Postgres checks (see the README).
