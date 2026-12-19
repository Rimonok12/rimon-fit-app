// End-to-end run on the Android emulator against the local web backend.
//
// Needs: one emulator (adb sees it), the test build installed
// (EXPO_PUBLIC_API_URL=http://10.0.2.2:3140), `npm run dev` in the web repo
// (../rimon-fit) on its local database rimon_fit_dev, and psql.
//
// Sign-in uses the test number in OWNER_PHONES from the web repo's
// gitignored .env.local. The local server never sends an SMS: its log
// driver appends each message to ../rimon-fit/.data/dev-sms.log, where this
// script reads the code.
//
//   node e2e/run.mjs
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { alarmPending, APP, dump, exists, find, hideKeyboard, launch, restart, restBar, screenshot, scrollTo, shell, sleep, swipe, tap, tapAt, typeText, waitFor, waitGone } from "./driver.mjs";

const here = path.dirname(fileURLToPath(import.meta.url));
const WEB = process.env.WEB_REPO || path.join(here, "../../rimon-fit");
const DB = process.env.E2E_DB || "rimon_fit_dev";
const OUT = process.env.E2E_OUT || path.join(here, "../.e2e-output");
const PSQL = process.env.PSQL || "psql";
const SMS_LOG = process.env.DEV_SMS_LOG || path.join(WEB, ".data/dev-sms.log");
fs.mkdirSync(OUT, { recursive: true });

const env = fs.readFileSync(path.join(WEB, ".env.local"), "utf8");
const OWNER = /^OWNER_PHONES=(.*)$/m.exec(env)?.[1]?.trim().replace(/^["']|["']$/g, "").split(",")[0]?.trim();
if (!OWNER || !/^8801[3-9]\d{8}$/.test(OWNER)) throw new Error("Put a test number (8801XXXXXXXXX) in OWNER_PHONES in the web repo's .env.local");
const STRANGER = OWNER.endsWith("999") ? "8801799000998" : "8801799000999";
const local = (p) => `0${p.slice(3)}`;

/** SMS lines the local log driver wrote for this number. */
const smsTo = (phone) => (fs.existsSync(SMS_LOG) ? fs.readFileSync(SMS_LOG, "utf8").split("\n").filter((l) => l.includes(` to ${phone}: `)) : []);

const q = (sql) => execFileSync(PSQL, ["-d", DB, "-Atc", sql], { encoding: "utf8" }).trim();
const results = [];
const ok = (msg) => {
  results.push(`PASS  ${msg}`);
  console.log(`   PASS  ${msg}`);
};
const step = (msg) => console.log(`\n== ${msg}`);
function check(cond, msg) {
  if (!cond) throw new Error(`FAIL  ${msg}`);
  ok(msg);
}
async function until(fn, timeout = 60000) {
  const end = Date.now() + timeout;
  while (Date.now() < end) {
    if (await fn()) return true;
    await sleep(1000);
  }
  return false;
}

const dhaka = (opts) => new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Dhaka", ...opts }).format(new Date());
const TODAY = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Dhaka", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());
const WEEKDAY = dhaka({ weekday: "long" });
const SHORT = `${Number(dhaka({ day: "numeric" }))} ${dhaka({ month: "short" })}`;
const YEAR = TODAY.slice(0, 4);
if (WEEKDAY === "Friday") throw new Error("Today is Friday (rest day); the logging steps expect a training day.");

// The run starts today's workout itself, so today must be free in the test database.
if (Number(q(`select count(*) from sessions where date='${TODAY}'`)) > 0) {
  if (process.env.E2E_RESET_TODAY !== "1") throw new Error(`${DB} already has a workout on ${TODAY}. Re-run with E2E_RESET_TODAY=1 to delete today's workouts in ${DB} first.`);
  q(`delete from sessions where date='${TODAY}'`);
  console.log(`Removed earlier test workouts dated ${TODAY} from ${DB}.`);
}
// What the rotation says today should be (same rules as src/shared/rotation.ts).
const ROT = q("select rotation_start from user_settings limit 1");
const LAST = q(`select day_type from sessions where status='done' and date >= '${ROT}' order by date desc, finished_at desc limit 1`);
const NEXT = { back_biceps: "chest_triceps", chest_triceps: "shoulders_legs" }[LAST] ?? "back_biceps";
const LAST_VAR = q(`select variant from sessions where status='done' and date >= '${ROT}' and day_type='${NEXT}' order by date desc, finished_at desc limit 1`);
const VAR = LAST_VAR === "A" ? "B" : "A";
const LABEL = { back_biceps: "Back + Biceps", chest_triceps: "Chest + Triceps", shoulders_legs: "Shoulders + Legs" }[NEXT];
const NUM = { back_biceps: 1, chest_triceps: 2, shoulders_legs: 3 }[NEXT];
const [FIRST, SECOND, THIRD] = q(`select ti.exercise_id from template_items ti join templates t on t.id = ti.template_id where t.day_type='${NEXT}' and t.variant='${VAR}' order by ti.position limit 3`).split("\n");
const FIRST_NAME = q(`select name from exercises where id='${FIRST}'`);
const THIRD_NAME = q(`select name from exercises where id='${THIRD}'`);
const CUSTOM = `Landmine press ${Date.now().toString().slice(-5)}`;
console.log(`Today ${TODAY} (${WEEKDAY}): expecting ${LABEL} ${VAR}; first exercises ${FIRST}, ${SECOND}, ${THIRD}`);

const sessionId = () => q(`select id from sessions where date='${TODAY}' order by started_at desc limit 1`);
const setCount = () => {
  const s = sessionId();
  return s ? Number(q(`select count(*) from sets st join session_exercises sx on sx.id = st.session_exercise_id where sx.session_id='${s}'`)) : 0;
};
const todo = (ex, i = 0) => ({ id: `todo-${ex}-${i}-check` });

/** Waits for the next SMS to this number in the local log and returns its code. */
async function codeFor(phone, before) {
  let code = "";
  const ok = await until(() => {
    const lines = smsTo(phone);
    if (lines.length <= before) return false;
    code = /login code: (\d{6})\./.exec(lines.at(-1))?.[1] ?? "";
    return !!code;
  }, 20000);
  if (!ok) throw new Error(`no SMS for ${phone} in ${SMS_LOG}`);
  return code;
}

/** Phone step: clear the field, type the number, Continue. */
async function askForCode(phone) {
  await tap({ id: "phone-input" }, { anywhere: true });
  shell("input", "keyevent", "KEYCODE_MOVE_END");
  shell("input", "keyevent", ...Array(16).fill("KEYCODE_DEL"));
  await typeText(local(phone));
  await hideKeyboard();
  await tap({ id: "phone-continue" }, { anywhere: true, after: 900 });
}

async function typeCode(code) {
  await tap({ id: "otp-input" }, { anywhere: true, after: 300 });
  await typeText(code);
}

/**
 * The resend countdown changes its text every second, and uiautomator only
 * reads a screen after a full quiet second, so it cannot read the screen
 * while the countdown runs. Raw screen captures still work: two captures
 * 2 s apart must differ in the resend row.
 */
function rawShot() {
  const buf = execFileSync(process.env.ADB || "adb", ["exec-out", "screencap"], { maxBuffer: 64 * 1024 * 1024 });
  const w = buf.readUInt32LE(0);
  const h = buf.readUInt32LE(4);
  return { w, h, buf, off: buf.length - w * h * 4 };
}

function changedPixels(a, b, y1, y2) {
  let n = 0;
  for (let y = y1; y < y2; y++) {
    for (let x = 0; x < a.w; x++) {
      const i = (y * a.w + x) * 4;
      if (Math.abs(a.buf[a.off + i] - b.buf[b.off + i]) + Math.abs(a.buf[a.off + i + 1] - b.buf[b.off + i + 1]) + Math.abs(a.buf[a.off + i + 2] - b.buf[b.off + i + 2]) > 60) n++;
    }
  }
  return n;
}

const wrong = (code) => String((Number(code) + 1) % 1e6).padStart(6, "0");
const sessionsFor = () => Number(q(`select count(*) from auth_sessions s join users u on u.id = s.user_id where u.role = 'owner'`));

const before = Number(q("select count(*) from sessions"));
shell("cmd", "connectivity", "airplane-mode", "disable");
shell("cmd", "uimode", "night", "no");

// fresh sign-in limits and counters in the local test database
q("delete from otp_codes; delete from sms_log; delete from login_attempts");
const ownerId = q("select id from users where role = 'owner' limit 1");

try {
  step("1. Phone + SMS code: a number without access is refused, a wrong code shows the tries left, the right code signs in");
  shell("pm", "clear", APP);
  await launch();
  await waitFor({ id: "phone-input" }, 30000);
  await waitFor({ text: "Sign in with your mobile number." });
  ok("app opens on the phone step");

  await askForCode(STRANGER);
  await waitFor({ text: "This number doesn't have access." }, 15000);
  check(smsTo(STRANGER).length === 0 && Number(q(`select count(*) from sms_log where phone='${STRANGER}'`)) === 0, `number without access refused: "This number doesn't have access.", no SMS (log file and sms_log have nothing for ${STRANGER})`);

  const sentBefore = smsTo(OWNER).length;
  const sessionsBefore = sessionsFor();
  const askedAt = Date.now();
  await askForCode(OWNER);
  const code = await codeFor(OWNER, sentBefore);
  await sleep(1500);
  await hideKeyboard();
  const tick1 = rawShot();
  await sleep(2100);
  const tick2 = rawShot();
  screenshot(path.join(OUT, "code-step-countdown.png"), fs);
  check(q(`select count(*) || ' ' || bool_and(ok) || ' ' || max(provider_code) from sms_log where phone='${OWNER}'`) === "1 true log", `one SMS logged for ${OWNER} (local log driver, nothing sent)`);
  // the code stays valid for 5 minutes: let the 60 s countdown end so the screen can be read again
  await sleep(Math.max(0, askedAt + 63000 - Date.now()));
  const resend = await waitFor({ text: "Resend code" }, 30000);
  await waitFor({ id: "code-step" });
  const ended0 = rawShot();
  const ticked = changedPixels(tick1, tick2, resend.y1, resend.y2);
  const ended = changedPixels(tick2, ended0, resend.y1, resend.y2);
  check(ticked > 0 && ended > 0, `resend countdown: the resend row changed while counting (${ticked} px in 2 s), then "Resend code" was offered after 60 s`);

  await typeCode(wrong(code));
  await waitFor({ text: "Wrong code. 4 tries left." }, 15000);
  check(Number(q(`select attempts from otp_codes where phone='${OWNER}'`)) === 1, 'wrong code: "Wrong code. 4 tries left." (otp_codes.attempts = 1)');

  await typeCode(code);
  await waitFor({ id: "plan-title" }, 45000);
  check(sessionsFor() === sessionsBefore + 1 && Number(q(`select count(*) from otp_codes where phone='${OWNER}'`)) === 0, `right code signs in and opens Today (owner sessions ${sessionsBefore} -> ${sessionsFor()}, code used up)`);
  const days = Number(q(`select round(extract(epoch from (expires_at - now())) / 86400) from auth_sessions where user_id='${ownerId}' order by created_at desc limit 1`));
  check(days === 60, `the new session expires in ${days} days`);
  shell("pm", "grant", APP, "android.permission.POST_NOTIFICATIONS");

  step("1b. The session survives a force-stop and relaunch (no code asked again)");
  await restart();
  await waitFor({ id: "plan-title" }, 30000);
  check(!(await exists({ id: "phone-input" })), "after force-stop and relaunch the app opens on Today, not the phone step");

  step(`2. Today shows the rotation's workout for ${TODAY}`);
  const title = await waitFor({ id: "plan-title" });
  const eyebrow = (await waitFor({ id: "plan-eyebrow" })).text;
  check(title.text === LABEL, `Today shows "${title.text}" (expected ${LABEL})`);
  check(eyebrow.toLowerCase() === `up next · day ${NUM} · template ${VAR}`.toLowerCase(), `plan label "${eyebrow}"`);

  step("3. Log 3 sets, kill and relaunch: still there, and saved in Postgres");
  await tap({ id: "start-workout" });
  await waitFor(todo(FIRST));
  const bar = await restBar();
  const skipRest = () => tapAt(bar.skip, bar.cy, 600);
  await tap({ id: `todo-${FIRST}-0-kg-plus` });
  await tap({ id: `todo-${FIRST}-0-kg-plus` });
  for (let i = 0; i < 3; i++) {
    await tap(todo(FIRST), { after: 900 });
    if (i === 0) check(alarmPending(), "rest timer started after the set (rest-over alarm scheduled)");
    await skipRest();
  }
  await waitFor({ desc: "Undo set 3" });
  check(!alarmPending(), "skipping the rest cancels the alarm");
  check(await until(() => setCount() === 3, 30000), `Postgres: today's session has ${setCount()} sets`);
  await restart();
  await waitFor({ desc: "Undo set 3" }, 20000);
  const nodes = await dump();
  check(find(nodes, { desc: "Undo set 1" }).length && find(nodes, { desc: "Undo set 2" }).length, "after force-stop and relaunch the 3 sets are still shown");

  step("4. Airplane mode: log 2 more sets, restart, then reconnect");
  shell("cmd", "connectivity", "airplane-mode", "enable");
  await sleep(4000);
  await tap(todo(FIRST), { after: 900 });
  await skipRest();
  await waitFor({ desc: "Undo set 4" });
  await scrollTo(todo(SECOND));
  await tap(todo(SECOND), { after: 900 });
  await skipRest();
  await restart();
  await waitFor({ desc: "Undo set 4" }, 20000);
  await waitFor({ text: "2 to sync" }, 10000);
  ok('offline: 2 new sets shown after a restart, badge "2 to sync"');
  await sleep(4000);
  check(setCount() === 3, `Postgres while offline: still ${setCount()} sets (nothing sent)`);
  shell("cmd", "connectivity", "airplane-mode", "disable");
  check(await until(() => setCount() === 5, 90000), `Postgres after reconnect: ${setCount()} sets`);
  await waitGone({ text: /to sync$/ }, 30000);
  await sleep(15000);
  const dupes = Number(q(`select count(*) - count(distinct (st.session_exercise_id, st.position)) from sets st join session_exercises sx on sx.id = st.session_exercise_id where sx.session_id='${sessionId()}'`));
  check(setCount() === 5 && dupes === 0, `synced exactly once: ${setCount()} sets, ${dupes} duplicates, 15 s later`);

  step("5. Rest timer notification while the app is in the background");
  await restart();
  await scrollTo({ desc: "Undo set 4" });
  await tap({ desc: "Undo set 4" });
  await tap(todo(FIRST), { after: 1200 });
  check(alarmPending(), "rest timer running");
  for (let i = 0; i < 7; i++) await tapAt(bar.minus, bar.cy, 250);
  shell("input", "keyevent", "KEYCODE_HOME");
  const fired = await until(() => /Rest over/.test(shell("dumpsys", "notification", "--noredact").split(`pkg=${APP}`).slice(1).join("")), 45000);
  check(fired, 'notification "Rest over" posted while the app was in the background');
  shell("cmd", "statusbar", "expand-notifications");
  await sleep(2000);
  screenshot(path.join(OUT, "rest-notification.png"), fs);
  shell("cmd", "statusbar", "collapse");

  step("6. Swap an exercise, finish; History and Records update");
  await launch();
  await sleep(1500);
  // the rest may run out between seeing the bar and tapping it
  if (await exists({ id: "rest-skip" })) await tap({ id: "rest-skip" }, { anywhere: true, timeout: 3000 }).catch(() => {});
  await scrollTo({ desc: `Swap ${THIRD_NAME}` });
  await tap({ desc: `Swap ${THIRD_NAME}` });
  const pick = await waitFor({ id: "swap-option-0" });
  ok(`swap sheet offers "${pick.desc}" first`);
  await tap({ id: "swap-option-0" }, { node: pick, anywhere: true, after: 900 });
  await waitGone({ id: "swap-option-0" });
  await waitFor({ id: /^exercise-/, desc: pick.desc });
  ok(`"${THIRD_NAME}" swapped for "${pick.desc}"`);
  await tap({ id: "finish-open" }, { anywhere: true });
  await tap({ id: "finish-confirm" }, { anywhere: true, after: 900 });
  await waitFor({ id: "workout-done" }, 15000);
  ok("finish summary saved, Today shows Workout done");
  const sid = sessionId();
  check(await until(() => q(`select status from sessions where id='${sid}'`) === "done", 30000), "Postgres: session status done");
  const swaps = Number(q(`select count(*) from session_exercises where session_id='${sid}' and swapped_from is not null`));
  check(swaps >= 1, `Postgres: ${swaps} swapped exercise saved (swapped_from set)`);
  await tap({ id: "tab-history" }, { anywhere: true });
  const item = await waitFor({ desc: new RegExp(`^${LABEL.replace("+", "\\+")}, ${WEEKDAY} ${SHORT},`) });
  ok(`History: "${item.desc}"`);
  await tap({ id: "tab-progress" }, { anywhere: true });
  await scrollTo({ id: "pr-list" });
  await sleep(500);
  const rowSel = { desc: new RegExp(`^${FIRST_NAME}: e1RM .*, set on ${SHORT} ${YEAR}`) };
  for (let i = 0; i < 6 && !(await exists(rowSel)); i++) {
    if (await exists({ text: /^Show all/ })) await tap({ text: /^Show all/ });
    else await swipe("down");
  }
  const row = await waitFor(rowSel, 5000);
  ok(`Records: "${row.desc}"`);
  const heaviest = q(`select max(st.weight_kg) from sets st join session_exercises sx on sx.id = st.session_exercise_id where sx.session_id='${sid}' and sx.exercise_id='${FIRST}'`);
  ok(`Postgres: heaviest ${FIRST} today ${heaviest} kg (a new record)`);

  step("7. Weigh-in and calories");
  await tap({ id: "tab-calories" }, { anywhere: true });
  await waitFor({ id: "kcal-target" });
  await scrollTo({ id: "save-intake" });
  for (let i = 0; i < 4; i++) await tap({ id: "kcal-plus" }, { after: 150 });
  for (let i = 0; i < 3; i++) await tap({ id: "protein-plus" }, { after: 150 });
  await tap({ id: "save-intake" });
  await waitFor({ desc: "Saved" }, 5000);
  await scrollTo({ id: "cal-save-weight" });
  await tap({ id: "cal-weight-minus" });
  await tap({ id: "cal-save-weight" });
  check(await until(() => q(`select coalesce(kcal::text, '') from daily_logs where date='${TODAY}'`) !== "", 30000), `Postgres daily_logs ${TODAY}: ${q(`select kcal || ' kcal, ' || protein_g || ' g protein' from daily_logs where date='${TODAY}'`)}`);
  check(await until(() => q(`select coalesce(weight_kg::text, '') from body_weights where date='${TODAY}'`) !== "", 30000), `Postgres body_weights ${TODAY}: ${q(`select weight_kg from body_weights where date='${TODAY}'`)} kg`);

  step("8. Add a custom exercise");
  await tap({ id: "tab-more" }, { anywhere: true });
  await tap({ desc: "Exercise library" });
  await tap({ id: "new-exercise" }, { anywhere: true });
  await tap({ id: "exercise-name" });
  await typeText(CUSTOM);
  await hideKeyboard();
  await scrollTo({ id: "save-exercise" });
  await tap({ id: "save-exercise" }, { after: 1500 });
  await waitFor({ text: "Your exercise" }, 15000);
  check(Number(q(`select count(*) from exercises where user_id is not null and name='${CUSTOM}'`)) === 1, `Postgres: custom exercise "${CUSTOM}" saved`);

  step("9. Sign out returns to the phone step and revokes the token");
  shell("input", "keyevent", "KEYCODE_BACK");
  await sleep(600);
  shell("input", "keyevent", "KEYCODE_BACK");
  await sleep(600);
  await tap({ id: "tab-more" }, { anywhere: true });
  await tap({ id: "sign-out" });
  await tap({ id: "confirm-action" }, { anywhere: true });
  await waitFor({ id: "phone-input" }, 15000);
  const left = sessionsFor();
  check(left === sessionsBefore, `signed out: phone step shown; the token was revoked on the server (owner sessions back to ${left})`);
  await restart();
  await waitFor({ id: "phone-input" }, 20000);
  ok("after sign-out a relaunch stays on the phone step");
  const after = Number(q("select count(*) from sessions"));
  console.log(`\nAll steps passed. Sessions in ${DB}: ${before} before, ${after} after.`);
} catch (err) {
  try {
    screenshot(path.join(OUT, "failure.png"), fs);
  } catch {}
  console.error(`\n${err instanceof Error ? err.message : err}`);
  shell("cmd", "connectivity", "airplane-mode", "disable");
  process.exitCode = 1;
}
