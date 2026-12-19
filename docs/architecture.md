# Architecture

Rimon Fit for Android is a native client for the same backend as the web app (`rimon-fit`, Next.js on Vercel). It uses the same domain rules and the same `/api/v1/sync` op format, so the phone and the web never disagree.

## Code layout

| Path | What lives there |
|---|---|
| `src/shared/` | The web app's pure domain modules, copied unchanged with their unit tests: dates, rotation, templates, plan and swaps, progression, strength (e1RM, records, weekly volume), calories, warm-up ramp and plates, streaks, lockout, the library, and the op schema with `replay`. `npm run shared:diff` compares them with `../rimon-fit/src/domain`. |
| `src/logic/` | Pure functions on top of the shared modules: the cached snapshot shape (`snapshot.ts`), replaying queued ops over it (`derive.ts`) and the numbers each screen shows (`views.ts`, ported from the web app's server queries). |
| `src/data/` | Everything with I/O: SQLite (`db.ts`), the outbox queue (`outbox.ts`, storage and transport injected so it is unit tested), the API client with the bearer token (`api.ts`) and the app store (`store.ts`). |
| `src/device/` | Haptics and the rest timer (local notification, chime, persisted end time). |
| `src/ui/` | Design tokens (`theme.ts`, same values as the web `globals.css`), theme provider, building blocks, controls, charts and the muscle diagram. |
| `src/features/` | Larger pieces shared by screens: the workout logger, exercise card, sheets, exercise picker. |
| `src/app/` | Screens (Expo Router). `(tabs)/` holds Today, History, Progress, Calories and More. |
| `plugins/with-android-build.js` | Build settings applied on every prebuild (arm64 only, Gradle heap, debug-keystore signing, exact alarms). |
| `e2e/` | The emulator test: `driver.mjs` (adb + uiautomator: find by test id, label or text, tap, scroll, type) and `run.mjs` (the steps, with Postgres checks between them). |

## Sign-in

- The PIN pad posts to `POST /api/v1/auth/token`. The server runs the same PIN check, lockout and throttling as the web sign-in and returns `{ token, expiresAt }`.
- The token is kept in `expo-secure-store` (Android Keystore backed) and sent as `Authorization: Bearer <token>` on every call.
- Answers: `pin_not_set` (503) shows a screen explaining the PIN is set on the server; `locked` (429) shows the time it unlocks; `wrong_pin` (401) shows the tries left.
- Any 401 later (token revoked or expired) sends the app back to the PIN pad. Queued changes are kept and sent after the next sign-in.
- Sign out calls `POST /api/v1/auth/logout` with the token (the server deletes it), then clears the cached snapshot, drafts and rest timer from the phone. Unsynced ops stay queued.

## Offline-first data

```
screen ── dispatch(op) ──> outbox (SQLite) ── POST /api/v1/sync ──> server (applied_ops: exactly once)
   ^                           │
   └── derive(snapshot, ops) <─┘      snapshot = /export + /exercises + /photos, cached in SQLite
```

- Every change the logger, weigh-in and daily log make is an op with a client-made UUID (`session.start`, `set.upsert`, `sx.upsert`, `bodyweight.upsert`, `daily.upsert`, `exercise.prefs`, ...), validated with the shared Zod schema.
- `dispatch` shows the op at once (kept in memory until it is written), stores it in the SQLite `outbox` table and asks the outbox to send.
- The outbox sends in queue order, in batches of up to 100. Network failures retry after 2, 5, 15, 30, then every 60 seconds. It also sends when the network comes back (`expo-network`) and when the app returns to the foreground. A 401 pauses it until sign-in. Ops the server refuses move to a `failed` table (Settings can share or clear them).
- Applied ops are not deleted at once: they are marked applied and deleted only when a snapshot downloaded after them is cached. Until then they are replayed on top of the older snapshot, so a set never flickers away between "sent" and "downloaded again", even across a restart.
- The screen state is `derive(snapshot, queuedOps)`. Workouts use the web app's own `replay` reducer; body weight, daily logs and exercise notes use the same last-write-wins rules as the server. Replaying an op the snapshot already contains changes nothing.
- The snapshot comes from `GET /api/v1/export?format=json` (every session with exercises and sets, body weights, daily logs, cardio, measurements, templates, settings), `GET /api/v1/exercises` (library merged with the owner's settings) and `GET /api/v1/photos` (photo list, no bytes). It is cached in SQLite, so the app opens and logs a full workout with no signal.
- Settings, the library (custom exercises, prefs, archive), templates, measurements, cardio and photos are online actions, like on the web: an API call, then a fresh snapshot.
- Unfinished set values (drafts), the theme choice and the rest timer are kept in a small SQLite key-value table.

## Screens and the shared rules

- Today uses `todayState`, `projectSchedule` and `planSession` from the shared rotation and plan modules; the logger uses `suggestNext`, `warmupRamp`, `platesFor`, `e1rm` and `summarizeSession`. The "last time" numbers, best e1RM per exercise and stall detection are computed on the phone from the replayed sessions with the same rules as the web server queries (`src/logic/views.ts`, unit tested).
- Today's date comes from the owner's time zone setting (Asia/Dhaka), not the phone's.

## Rest timer

- The end time is stored on the phone and a local notification is scheduled for it (`expo-notifications`, channel "Rest timer", high importance, custom chime). The manifest declares `USE_EXACT_ALARM` (and `SCHEDULE_EXACT_ALARM` up to Android 12) so the alarm fires on time with the screen locked.
- In the foreground the bar chimes (`expo-audio`) and vibrates, and the notification handler keeps the system banner quiet; in the background the system shows it. The screen stays on during a live workout (`expo-keep-awake`).

## Progress photos

- Taken with the camera or picked from the gallery, resized on the phone and saved as WebP under 200 KB (`expo-image-manipulator`), then uploaded as multipart to `/api/v1/photos` (server limit 300 KB).
- Images are only loaded from `/api/v1/photos/:id` with the bearer token and are cached in memory only.

## Build configuration

- Continuous native generation: `android/` is recreated by `npx expo prebuild` and never committed.
- `EXPO_PUBLIC_API_URL` is baked in at build time (default `https://rimon.webchai.site`). Cleartext HTTP is allowed only when that URL starts with `http://` (the local emulator build); the release build has `usesCleartextTraffic=false`.
- arm64-v8a only, R8 minify and resource shrinking on, `allowBackup=false` (no cloud backup of the local database).
- Release builds are signed with the standard Android debug keystore in `~/.android` for sideloading. A Play Store upload key is a later step.

## Tests

- `src/shared/*.test.ts`: the web app's domain tests (maths, rotation, progression, lockout, op replay, library).
- `src/logic/*.test.ts`: snapshot conversion, replay over a snapshot, and the screen views (rotation for today, last performance, records, calories).
- `src/data/outbox.test.ts`: order, batching, backoff, reconnect, 401 pause and resume, refused ops, resend after a lost response, one flush at a time.
- `e2e/`: the emulator test against the local backend, with Postgres checks (see the README).
