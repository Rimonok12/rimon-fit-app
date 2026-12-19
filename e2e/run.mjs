// End-to-end run on the Android emulator against the local web backend.
//
// Needs: one emulator (adb sees it), the local test build installed
// (bash scripts/build-apk.sh http://10.0.2.2:3140), `npm run dev` in the web
// repo (../rimon-fit) on its local database rimon_fit_dev, and psql.
//
// Sign-in uses the test number in OWNER_PHONES from the web repo's
// gitignored .env.local, and a member test number from the local admin
// settings (app_settings.testNumbers). The local server never sends an SMS:
// its log driver appends each message to ../rimon-fit/.data/dev-sms.log,
// where this script reads the codes.
//
//   node e2e/run.mjs                 owner, member and update flows
//   FLOWS=owner node e2e/run.mjs     one flow (owner | member | update), comma-separated
//   SHOTS=<folder> node e2e/run.mjs  also save screenshots (light and dark) there
//
// The member flow changes only the local database: it ends the member's
// trial, approves a payment through the local admin API and deletes the
// member account again.
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { alarmPending, APP, dump, exists, find, hideKeyboard, launch, restart, restBar, screenshot, scrollTo, shell, sleep, swipe, tap, tapAt, typeText, waitFor, waitGone } from "./driver.mjs";

const here = path.dirname(fileURLToPath(import.meta.url));
const WEB = process.env.WEB_REPO || path.join(here, "../../rimon-fit");
const DB = process.env.E2E_DB || "rimon_fit_dev";
const OUT = process.env.E2E_OUT || path.join(here, "../.e2e-output");
const SHOTS = process.env.SHOTS || "";
const PSQL = process.env.PSQL || "psql";
const API = process.env.E2E_API || "http://localhost:3140";
const SMS_LOG = process.env.DEV_SMS_LOG || path.join(WEB, ".data/dev-sms.log");
const FLOWS = new Set((process.env.FLOWS || "owner,member,update").split(","));
fs.mkdirSync(OUT, { recursive: true });
if (SHOTS) fs.mkdirSync(SHOTS, { recursive: true });

const env = fs.readFileSync(path.join(WEB, ".env.local"), "utf8");
const OWNER = /^OWNER_PHONES=(.*)$/m.exec(env)?.[1]?.trim().replace(/^["']|["']$/g, "").split(",")[0]?.trim();
if (!OWNER || !/^8801[3-9]\d{8}$/.test(OWNER)) throw new Error("Put a test number (8801XXXXXXXXX) in OWNER_PHONES in the web repo's .env.local");
const q = (sql) => execFileSync(PSQL, ["-d", DB, "-Atc", sql], { encoding: "utf8" }).trim();
const MEMBER = JSON.parse(q("select coalesce((select value::text from app_settings where key='testNumbers'), '[]')"))[0];
if (FLOWS.has("member") && (!MEMBER || MEMBER === OWNER)) throw new Error("Add a member test number in the local admin settings (app_settings.testNumbers)");
const STRANGER = OWNER.endsWith("999") ? "8801799000998" : "8801799000999";
const local = (p) => `0${p.slice(3)}`;

/** SMS lines the local log driver wrote for this number. */
const smsTo = (phone) => (fs.existsSync(SMS_LOG) ? fs.readFileSync(SMS_LOG, "utf8").split("\n").filter((l) => l.includes(` to ${phone}: `)) : []);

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

/**
 * Screenshot in the current theme, and with `dark`, the same screen in dark mode too.
 * Key events (typing, Back) put Android into keyboard-navigation mode, which
 * draws a focus box and scrolls to the focused control; a tap on the page
 * margin returns to touch mode, and `top` scrolls back to the top first.
 */
async function shot(name, { dark = false, top = false, touch = true } = {}) {
  if (!SHOTS) return;
  if (touch) await tapAt(12, 1500, 300);
  if (top) for (let i = 0; i < 3; i++) await swipe("up");
  await sleep(1300);
  screenshot(path.join(SHOTS, `${name}-light.png`), fs);
  if (dark) {
    shell("cmd", "uimode", "night", "yes");
    await sleep(1800);
    screenshot(path.join(SHOTS, `${name}-dark.png`), fs);
    shell("cmd", "uimode", "night", "no");
    await sleep(1200);
  }
}

const TODAY = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Dhaka", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());
const dhaka = (opts) => new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Dhaka", ...opts }).format(new Date());
const WEEKDAY = dhaka({ weekday: "long" });
const WEEKDAY_NO = new Date(`${TODAY}T00:00:00Z`).getUTCDay();
const SHORT = `${Number(dhaka({ day: "numeric" }))} ${dhaka({ month: "short" })}`;
const YEAR = TODAY.slice(0, 4);

/** Waits for the next SMS of a kind to this number in the local log and returns its code. */
async function codeFor(phone, before, kind = "login") {
  let code = "";
  const re = kind === "delete" ? /delete your account: (\d{6})\./ : /login code: (\d{6})\./;
  const found = await until(() => {
    const lines = smsTo(phone);
    if (lines.length <= before) return false;
    code = re.exec(lines.at(-1))?.[1] ?? "";
    return !!code;
  }, 20000);
  if (!found) throw new Error(`no ${kind} SMS for ${phone} in ${SMS_LOG}`);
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

const wrong = (code) => String((Number(code) + 1) % 1e6).padStart(6, "0");
const userId = (phone) => q(`select coalesce((select id::text from users where phone='${phone}'), '')`);
const sessionsOf = (uid) => Number(q(`select count(*) from auth_sessions where user_id='${uid}'`));
const latestSession = (uid) => q(`select coalesce((select id::text from sessions where user_id='${uid}' and date='${TODAY}' order by started_at desc limit 1), '')`);
const setCount = (sid) => (sid ? Number(q(`select count(*) from sets st join session_exercises sx on sx.id = st.session_exercise_id where sx.session_id='${sid}'`)) : 0);
const todo = (ex, i = 0) => ({ id: `todo-${ex}-${i}-check` });

/** Background then foreground (what a user does after paying in the bKash app). */
async function foreground() {
  shell("input", "keyevent", "KEYCODE_HOME");
  await sleep(12000);
  await launch();
  await sleep(2500);
}

async function json(method, url, body, token) {
  const res = await fetch(`${API}${url}`, {
    method,
    headers: { "content-type": "application/json", accept: "application/json", ...(token ? { authorization: `Bearer ${token}` } : {}) },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  return { status: res.status, body: await res.json().catch(() => ({})) };
}

/** An owner token for the local admin API (same sign-in as the app: code from the local SMS log). */
async function ownerToken() {
  const before = smsTo(OWNER).length;
  const r = await json("POST", "/api/v1/auth/otp/request", { phone: OWNER });
  if (r.status !== 200) throw new Error(`owner code request answered ${r.status} ${r.body.error ?? ""}`);
  const code = await codeFor(OWNER, before);
  const v = await json("POST", "/api/v1/auth/otp/verify", { phone: OWNER, code, client: "native" });
  if (!v.body.token) throw new Error(`owner verify answered ${v.status}`);
  return v.body.token;
}

function setVersion(patch) {
  const cur = JSON.parse(q("select coalesce((select value::text from app_settings where key='appVersion'), '{}')"));
  const next = { versionCode: 3, versionName: "0.3.0", minVersionCode: 0, apkUrl: "", notes: { bn: "", en: "" }, ...cur, ...patch };
  q(`insert into app_settings(key, value) values ('appVersion', '${JSON.stringify(next).replace(/'/g, "''")}'::jsonb) on conflict (key) do update set value = excluded.value, updated_at = now()`);
  return next;
}

/** The owner's expected workout today from the split stored on the server (same rules as src/shared/rotation.ts). */
function ownerPlan(ownerId) {
  const split = JSON.parse(q(`select split::text from user_settings where user_id='${ownerId}'`) || '{"days":[]}');
  const restDays = JSON.parse(q(`select rest_days::text from user_settings where user_id='${ownerId}'`) || "[5]");
  const days = split.days.map((d) => d.key);
  const rot = q(`select rotation_start from user_settings where user_id='${ownerId}'`);
  const keys = days.map((d) => `'${d}'`).join(",");
  const last = q(`select coalesce((select day_type from sessions where user_id='${ownerId}' and status='done' and date >= '${rot}' and day_type in (${keys}) order by date desc, finished_at desc limit 1), '')`);
  const next = last ? days[(days.indexOf(last) + 1) % days.length] : days[0];
  const lastVar = q(`select coalesce((select variant from sessions where user_id='${ownerId}' and status='done' and date >= '${rot}' and day_type='${next}' order by date desc, finished_at desc limit 1), '')`);
  const variant = lastVar === "A" ? "B" : "A";
  const items = q(`select ti.exercise_id from template_items ti join templates t on t.id = ti.template_id where t.user_id='${ownerId}' and t.day_type='${next}' and t.variant='${variant}' order by ti.position limit 3`).split("\n");
  return { split, days, restDays, next, variant, num: days.indexOf(next) + 1, items, rest: restDays.includes(WEEKDAY_NO) };
}

const LABEL_EN = { back_biceps: "Back + Biceps", chest_triceps: "Chest + Triceps", shoulders_legs: "Shoulders + Legs", push: "Push", pull: "Pull", legs: "Legs", upper: "Upper body", lower: "Lower body", full_body: "Full body", chest: "Chest", back: "Back", shoulders: "Shoulders", arms: "Arms" };

shell("cmd", "connectivity", "airplane-mode", "disable");
shell("cmd", "uimode", "night", "no");
q("delete from otp_codes; delete from sms_log; delete from login_attempts");

/* ------------------------------------------------------------------ */
/* owner                                                               */
/* ------------------------------------------------------------------ */
async function ownerFlow() {
  const ownerId = q("select id from users where role = 'owner' limit 1");
  if (Number(q(`select count(*) from sessions where user_id='${ownerId}' and date='${TODAY}'`)) > 0) {
    if (process.env.E2E_RESET_TODAY !== "1") throw new Error(`${DB} already has an owner workout on ${TODAY}. Re-run with E2E_RESET_TODAY=1 to delete today's owner workouts first.`);
    q(`delete from sessions where user_id='${ownerId}' and date='${TODAY}'`);
    console.log(`Removed earlier owner test workouts dated ${TODAY}.`);
  }
  const plan = ownerPlan(ownerId);
  const [FIRST, SECOND, THIRD] = plan.items;
  const FIRST_NAME = q(`select name from exercises where id='${FIRST}'`);
  const THIRD_NAME = q(`select name from exercises where id='${THIRD}'`);
  const LABEL = LABEL_EN[plan.next] ?? plan.next;
  console.log(`Owner split ${plan.split.preset} (${plan.days.join(", ")}), rest ${JSON.stringify(plan.restDays)}; today ${TODAY} (${WEEKDAY}) expects ${LABEL} ${plan.variant}`);
  q(`update users set language='en' where id='${ownerId}'`);

  step("O1. RepUp sign-in in Bangla by default; the language toggle; a number without access; a wrong code; the right code");
  shell("pm", "clear", APP);
  await launch();
  await waitFor({ id: "phone-input" }, 30000);
  check((await waitFor({ id: "brand-name" })).text === "RepUp", 'app opens on the RepUp sign-in screen ("RepUp")');
  await waitFor({ text: "আপনার মোবাইল নম্বর দিয়ে সাইন ইন করুন।" }, 5000);
  ok("sign-in is in Bangla by default");
  await shot("01-sign-in-bn", { dark: true });
  await tap({ id: "lang-toggle" }, { anywhere: true });
  await waitFor({ text: "Sign in with your mobile number." }, 5000);
  ok("language toggle on the sign-in screen: English");
  await shot("01-sign-in-en", { dark: true });

  await askForCode(STRANGER);
  await waitFor({ text: "This number doesn't have access." }, 15000);
  check(smsTo(STRANGER).length === 0 && Number(q(`select count(*) from sms_log where phone='${STRANGER}'`)) === 0, `number without access refused, no SMS for ${STRANGER}`);

  const sentBefore = smsTo(OWNER).length;
  const sessionsBefore = sessionsOf(ownerId);
  const askedAt = Date.now();
  await askForCode(OWNER);
  const code = await codeFor(OWNER, sentBefore);
  check(q(`select count(*) || ' ' || bool_and(ok) || ' ' || max(provider_code) from sms_log where phone='${OWNER}'`) === "1 true log", "one SMS logged for the owner (local log driver, nothing sent)");
  // uiautomator reads the screen only after the 60 s resend countdown ends
  await sleep(Math.max(0, askedAt + 63000 - Date.now()));
  await waitFor({ text: "Resend code" }, 30000);
  await typeCode(wrong(code));
  await waitFor({ text: "Wrong code. 4 tries left." }, 15000);
  check(Number(q(`select attempts from otp_codes where phone='${OWNER}'`)) === 1, 'wrong code: "Wrong code. 4 tries left."');
  await typeCode(code);
  await waitFor({ id: plan.rest ? "rest-title" : "plan-title" }, 45000);
  check(sessionsOf(ownerId) === sessionsBefore + 1, "right code signs in as the owner and opens Today (no onboarding)");
  const days = Number(q(`select round(extract(epoch from (expires_at - now())) / 86400) from auth_sessions where user_id='${ownerId}' order by created_at desc limit 1`));
  check(days === 60, `the session expires in ${days} days`);
  check(q(`select language from users where id='${ownerId}'`) === "en", "the owner's language stays English (from /me)");
  shell("pm", "grant", APP, "android.permission.POST_NOTIFICATIONS");

  step("O2. The session survives a force-stop and relaunch");
  await restart();
  await waitFor({ id: plan.rest ? "rest-title" : "plan-title" }, 30000);
  check(!(await exists({ id: "phone-input" })), "after force-stop and relaunch the app opens on Today");

  step("O3. Today shows the owner's split from the server, with no upsells");
  if (plan.rest) {
    await tap({ id: "train-anyway" });
    await waitFor({ id: "plan-title" });
  }
  const title = await waitFor({ id: "plan-title" });
  const eyebrow = (await waitFor({ id: "plan-eyebrow" })).text;
  check(title.text === LABEL, `Today shows "${title.text}" (the server split says ${plan.next})`);
  check(eyebrow.toLowerCase().includes(`day ${plan.num} · template ${plan.variant}`.toLowerCase()), `plan label "${eyebrow}"`);
  const nodes0 = await dump();
  check(!find(nodes0, { id: "trial-pill" }).length && !find(nodes0, { id: "expiry-banner" }).length, "no trial countdown and no expiry banner for the owner");
  await shot("03-today-en", { dark: true, top: true });

  step("O4. Log 3 sets, kill and relaunch: still there, and in Postgres");
  await tap({ id: "start-workout" });
  await waitFor(todo(FIRST));
  const bar = await restBar();
  const skipRest = () => tapAt(bar.skip, bar.cy, 600);
  await tap({ id: `todo-${FIRST}-0-kg-plus` });
  await tap({ id: `todo-${FIRST}-0-kg-plus` });
  await shot("04-logger-en", { dark: true });
  for (let i = 0; i < 3; i++) {
    await tap(todo(FIRST), { after: 900 });
    if (i === 0) {
      check(alarmPending(), "rest timer started after the set (rest-over alarm scheduled)");
      if (SHOTS) {
        screenshot(path.join(SHOTS, "05-rest-timer-light.png"), fs);
        shell("cmd", "uimode", "night", "yes");
        await sleep(1500);
        screenshot(path.join(SHOTS, "05-rest-timer-dark.png"), fs);
        shell("cmd", "uimode", "night", "no");
        await sleep(800);
      }
    }
    await skipRest();
  }
  await waitFor({ desc: "Undo set 3" });
  check(!alarmPending(), "skipping the rest cancels the alarm");
  const sid = () => latestSession(ownerId);
  check(await until(() => setCount(sid()) === 3, 30000), `Postgres: today's owner session has ${setCount(sid())} sets`);
  await restart();
  await waitFor({ desc: "Undo set 3" }, 20000);
  ok("after force-stop and relaunch the 3 sets are still shown");

  step("O5. Airplane mode: 2 more sets, restart, then reconnect: synced exactly once");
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
  await waitFor({ text: "2 waiting" }, 10000);
  ok('offline: 2 new sets shown after a restart, badge "2 waiting"');
  await sleep(4000);
  check(setCount(sid()) === 3, `Postgres while offline: still ${setCount(sid())} sets`);
  shell("cmd", "connectivity", "airplane-mode", "disable");
  check(await until(() => setCount(sid()) === 5, 90000), `Postgres after reconnect: ${setCount(sid())} sets`);
  await waitGone({ text: /waiting$/ }, 30000);
  await sleep(15000);
  const dupes = Number(q(`select count(*) - count(distinct (st.session_exercise_id, st.position)) from sets st join session_exercises sx on sx.id = st.session_exercise_id where sx.session_id='${sid()}'`));
  check(setCount(sid()) === 5 && dupes === 0, `synced exactly once: ${setCount(sid())} sets, ${dupes} duplicates, 15 s later`);

  step("O6. Rest timer notification while the app is in the background");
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
  if (SHOTS) screenshot(path.join(SHOTS, "06-rest-notification-light.png"), fs);
  shell("cmd", "statusbar", "collapse");

  step("O7. Swap an exercise and finish; History and Records update");
  await launch();
  // the rest is over: the bar says "Go" and clears itself 12 s later (tapping it races that)
  await sleep(14000);
  await scrollTo({ desc: `Swap ${THIRD_NAME}` });
  await tap({ desc: `Swap ${THIRD_NAME}` });
  const pick = await waitFor({ id: "swap-option-0" });
  await tap({ id: "swap-option-0" }, { node: pick, anywhere: true, after: 900 });
  await waitGone({ id: "swap-option-0" });
  await waitFor({ id: /^exercise-/, desc: pick.desc });
  ok(`"${THIRD_NAME}" swapped for "${pick.desc}"`);
  await tap({ id: "finish-open" }, { anywhere: true });
  await tap({ id: "finish-confirm" }, { anywhere: true, after: 900 });
  await waitFor({ id: "workout-done" }, 15000);
  const done = sid();
  check(await until(() => q(`select status from sessions where id='${done}'`) === "done", 30000), "Postgres: session status done");
  await tap({ id: "tab-history" }, { anywhere: true });
  const item = await waitFor({ desc: new RegExp(`^${LABEL.replace("+", "\\+")}, ${WEEKDAY} ${SHORT} ·`) });
  ok(`History: "${item.desc.slice(0, 60)}"`);
  await tap({ id: "tab-progress" }, { anywhere: true });
  await sleep(800);
  check(!(await exists({ id: "pro-lock" })), "Progress: no Pro lock for the owner");
  await shot("07-progress-en", { dark: true, top: true });
  await scrollTo({ id: "pr-list" });
  const rowSel = { desc: new RegExp(`^${FIRST_NAME}: e1RM .* kg, ${SHORT} ${YEAR}`) };
  for (let i = 0; i < 6 && !(await exists(rowSel)); i++) {
    if (await exists({ text: /^Show all/ })) await tap({ text: /^Show all/ });
    else await swipe("down");
  }
  ok(`Records: "${(await waitFor(rowSel, 5000)).desc}"`);

  step("O8. Owner: Calories open, no upsells in More, cannot delete the account");
  await tap({ id: "tab-calories" }, { anywhere: true });
  await waitFor({ id: "kcal-target" }, 10000);
  check(!(await exists({ id: "pro-lock" })), "Calories open for the owner (no lock)");
  await tap({ id: "tab-more" }, { anywhere: true });
  const planText = (await waitFor({ id: "more-plan-text" })).text;
  check(planText === "Everything is free on this account", `More shows the owner's plan: "${planText}" (no upgrade offer)`);
  await tap({ id: "more-account" });
  await scrollTo({ id: "owner-no-delete" });
  ok('Account: "The owner account cannot be deleted."');
  shell("input", "keyevent", "KEYCODE_BACK");
  await sleep(600);

  step("O9. Language toggle: saved on the account and the phone");
  await tap({ id: "lang-toggle" }, { anywhere: true });
  await waitFor({ text: "আজ" }, 5000);
  check(await until(() => q(`select language from users where id='${ownerId}'`) === "bn", 15000), "toggle to Bangla: tab bar in Bangla, users.language = bn (PATCH /me)");
  await restart();
  await waitFor({ text: "আজ" }, 20000);
  ok("Bangla kept after a relaunch");
  await tap({ id: "tab-more" }, { anywhere: true });
  await shot("08-more-bn", { dark: true, top: true });
  await tap({ id: "more-settings" });
  await waitFor({ id: "settings-split" }, 10000);
  await shot("09-settings-bn", { dark: true, top: true });
  shell("input", "keyevent", "KEYCODE_BACK");
  await sleep(700);
  await tap({ id: "more-split" });
  await waitFor({ id: "split-current" }, 10000);
  await shot("10-split-bn", { dark: true, top: true });
  shell("input", "keyevent", "KEYCODE_BACK");
  await sleep(700);
  await tap({ id: "lang-toggle" }, { anywhere: true });
  await waitFor({ text: "Today" }, 5000);
  check(await until(() => q(`select language from users where id='${ownerId}'`) === "en", 15000), "toggle back to English: users.language = en");
  await tap({ id: "more-settings" });
  await waitFor({ id: "settings-split" }, 10000);
  await shot("09-settings-en", { dark: false, top: true });
  shell("input", "keyevent", "KEYCODE_BACK");
  await sleep(700);

  step("O10. Sign out returns to the phone step and revokes the token");
  await tap({ id: "tab-more" }, { anywhere: true });
  await scrollTo({ id: "sign-out" });
  await tap({ id: "sign-out" });
  await tap({ id: "confirm-action" }, { anywhere: true });
  await waitFor({ id: "phone-input" }, 15000);
  check(sessionsOf(ownerId) === sessionsBefore, `signed out: the token was revoked (owner sessions back to ${sessionsOf(ownerId)})`);
}

/* ------------------------------------------------------------------ */
/* member                                                              */
/* ------------------------------------------------------------------ */
async function memberFlow() {
  // a clean start: the member number exists only for this run
  const old = userId(MEMBER);
  if (old) {
    q(`delete from users where id='${old}'`);
    console.log("Removed an earlier member test account from the local database.");
  }
  q(`delete from otp_codes where phone='${MEMBER}'; delete from sms_log where phone='${MEMBER}'`);
  // the trial is once per number ever (a hash is kept even after deletion): forget it in the local database only
  const claim = `encode(sha256(convert_to('repup:phone:v1:${MEMBER}', 'UTF8')), 'hex')`;
  q(`delete from trial_claims where phone_hash = ${claim}`);

  step("M1. A new member signs up with the code from the log (Bangla by default)");
  shell("pm", "clear", APP);
  await launch();
  await waitFor({ id: "phone-input" }, 30000);
  await waitFor({ text: "আপনার মোবাইল নম্বর দিয়ে সাইন ইন করুন।" }, 5000);
  const before = smsTo(MEMBER).length;
  const signedUpAt = Date.now();
  await askForCode(MEMBER);
  const code = await codeFor(MEMBER, before);
  await sleep(1200);
  await typeCode(code);
  await waitFor({ id: "onboarding-name" }, 45000);
  const uid = userId(MEMBER);
  check(!!uid && q(`select role from users where id='${uid}'`) === "member", "Postgres: a member account was made for the test number");
  const trialDays = Number(q(`select round(extract(epoch from (trial_ends_at - now())) / 86400) from users where id='${uid}'`));
  check(trialDays === 7, `the 7-day Pro trial started (${trialDays} days left)`);
  check(q(`select (onboarded_at is null)::text from users where id='${uid}'`) === "true", "onboarding not done yet: the app shows the first question");
  shell("pm", "grant", APP, "android.permission.POST_NOTIFICATIONS");

  step("M2. Onboarding, one question per screen, to the summary");
  await tap({ id: "onboarding-name-input" }, { anywhere: true });
  await typeText("Rafi");
  await hideKeyboard();
  await shot("11-onboarding-1-name-bn", { dark: true });
  await tap({ id: "onboarding-next" }, { anywhere: true });
  await tap({ id: "sex-male" });
  await shot("11-onboarding-2-sex-bn", { dark: false });
  await tap({ id: "onboarding-next" }, { anywhere: true });
  await waitFor({ id: "onboarding-birth" });
  await tap({ id: "onboarding-next" }, { anywhere: true });
  await waitFor({ id: "onboarding-height" });
  await tap({ id: "onboarding-next" }, { anywhere: true });
  await waitFor({ id: "onboarding-weight" });
  await tap({ id: "onboarding-next" }, { anywhere: true });
  await tap({ id: "goal-muscle_gain" });
  await shot("11-onboarding-6-goal-bn", { dark: true });
  await tap({ id: "onboarding-next" }, { anywhere: true });
  await tap({ id: "exp-beginner" });
  await tap({ id: "onboarding-next" }, { anywhere: true });
  await tap({ id: "place-gym" });
  await tap({ id: "onboarding-next" }, { anywhere: true });
  await waitFor({ id: "preset-upper_lower" });
  await shot("11-onboarding-9-split-bn", { dark: false });
  await tap({ id: "onboarding-next" }, { anywhere: true });
  await waitFor({ id: "rest-summary" });
  await shot("11-onboarding-10-rest-bn", { dark: false });
  await tap({ id: "onboarding-next" }, { anywhere: true });
  await tap({ id: "units-metric" });
  await tap({ id: "onboarding-next" }, { anywhere: true, after: 1500 });
  await waitFor({ id: "onboarding-summary" }, 30000);
  check(q(`select (onboarded_at is not null)::text from users where id='${uid}'`) === "true", "Postgres: onboarding saved (onboarded_at set)");
  const split = JSON.parse(q(`select split::text from user_settings where user_id='${uid}'`));
  check(split.preset === "upper_lower", `Postgres: the split is ${split.preset} (4 days, beginner)`);
  const kcal = (await waitFor({ id: "summary-kcal" })).text;
  ok(`summary shows ${kcal} kcal, protein, the split and the first workout`);
  await shot("12-onboarding-summary-bn", { dark: true, top: true });
  await tap({ id: "onboarding-start" }, { anywhere: true });
  await waitFor({ id: "plan-title" }, 45000);
  const title = (await waitFor({ id: "plan-title" })).text;
  check(title === "আপার বডি", `Today shows the member's own split in Bangla: "${title}"`);
  await waitFor({ id: "trial-pill" }, 5000);
  ok("the trial countdown shows on Today");
  await shot("13-today-member-bn", { dark: true, top: true });

  step("M3. The first workout is logged");
  await tap({ id: "start-workout" });
  const first = (await waitFor({ id: /^todo-.*-0-check$/ })).id.replace(/^todo-|-0-check$/g, "");
  const bar = await restBar();
  await tap(todo(first), { after: 900 });
  await tapAt(bar.skip, bar.cy, 600);
  await tap({ id: "finish-open" }, { anywhere: true });
  await tap({ id: "finish-confirm" }, { anywhere: true, after: 900 });
  await waitFor({ id: "workout-done" }, 15000);
  check(await until(() => q(`select count(*) from sessions where user_id='${uid}' and status='done'`) === "1", 30000), "Postgres: the member's first workout is saved and done");
  check(setCount(q(`select id from sessions where user_id='${uid}' limit 1`)) === 1, "Postgres: with its set");

  step("M4. A Pro feature works during the trial (calories)");
  await tap({ id: "tab-calories" }, { anywhere: true });
  await waitFor({ id: "kcal-target" }, 10000);
  await scrollTo({ id: "save-intake" });
  for (let i = 0; i < 3; i++) await tap({ id: "kcal-plus" }, { after: 150 });
  await tap({ id: "save-intake" });
  check(await until(() => q(`select coalesce((select kcal::text from daily_logs where user_id='${uid}' and date='${TODAY}'), '')`) !== "", 30000), "Postgres: the trial member's calorie log was saved (Pro during the trial)");

  step("M5. The trial ends: locks and the upgrade sheet");
  q(`update users set trial_ends_at = now() - interval '1 hour' where id='${uid}'`);
  await foreground();
  await tap({ id: "tab-calories" }, { anywhere: true });
  await waitFor({ id: "pro-lock" }, 20000);
  ok("Calories shows the Pro lock after the trial ended");
  await tap({ id: "pro-unlock" });
  await waitFor({ id: "upgrade-sheet" }, 10000);
  ok("the upgrade sheet opens from the lock");
  await shot("14-lock-upgrade-sheet-bn", { dark: true, touch: false });
  await tap({ id: "upgrade-not-now" }, { anywhere: true });
  await tap({ id: "tab-index" }, { anywhere: true });
  await waitFor({ id: "expiry-banner" }, 10000);
  ok("Today shows the trial-ended banner");
  await shot("15-today-trial-ended-bn", { dark: false, top: true });
  await tap({ id: "tab-more" }, { anywhere: true });
  await tap({ id: "more-split" });
  await waitFor({ id: "split-current" }, 10000);
  await scrollTo({ id: "custom-upgrade" });
  await tap({ id: "custom-upgrade" });
  await waitFor({ id: "upgrade-sheet" }, 10000);
  ok("custom split (Pro) shows the lock and opens the upgrade sheet");

  step("M6. Pay with a TrxID: pending");
  await tap({ id: "upgrade-see-plans" }, { anywhere: true });
  await waitFor({ id: "pay-panel" }, 15000);
  check((await waitFor({ id: "bkash-number" })).text === "01700000000", "the bKash number (local fake test value) with a copy button");
  await shot("16-payment-bn", { dark: true, top: true });
  const trx = `E2E${Date.now().toString(36).toUpperCase()}`.slice(0, 12);
  await scrollTo({ id: "trx-input" });
  await tap({ id: "trx-input" });
  await typeText(trx);
  await hideKeyboard();
  await scrollTo({ id: "submit-payment" });
  await tap({ id: "submit-payment" }, { after: 1500 });
  await waitFor({ id: "pay-pending" }, 20000);
  const payment = q(`select id || ' ' || status || ' ' || amount from payments where trx_id='${trx}'`);
  check(/ pending 149$/.test(payment), `Postgres: payment ${trx} is pending (৳149)`);
  await shot("17-payment-pending-bn", { dark: true, top: true });

  step("M7. The admin approves it (local admin API as the owner); after foreground Pro opens");
  const token = await ownerToken();
  const pid = payment.split(" ")[0];
  const approve = await json("POST", `/api/admin/payments/${pid}`, { action: "approve" }, token);
  check(approve.status === 200, `admin approve answered ${approve.status}`);
  await json("POST", "/api/v1/auth/logout", undefined, token);
  check(q(`select status from payments where id='${pid}'`) === "approved" && q(`select (plan_expires_at > now() + interval '29 days')::text from users where id='${uid}'`) === "true", "Postgres: payment approved, Pro until 30 days from now");
  // back from the bKash app: the payment screen is still open
  await foreground();
  await hideKeyboard();
  await waitFor({ id: "pay-approved" }, 30000);
  ok('after foreground the payment screen says "Pro is on"');
  await scrollTo({ id: "payment-approved" });
  ok("the payment shows as approved in the payments history");
  await shot("18-payment-approved-bn", { dark: false, top: true });
  // back through the split screen to the tabs
  for (let i = 0; i < 3 && !(await exists({ id: "tab-calories" })); i++) {
    shell("input", "keyevent", "KEYCODE_BACK");
    await sleep(900);
  }
  await tap({ id: "tab-calories" }, { anywhere: true });
  await waitFor({ id: "kcal-target" }, 30000);
  check(!(await exists({ id: "pro-lock" })), "Calories is open again (Pro, read from /me)");
  await tap({ id: "tab-more" }, { anywhere: true });

  step("M8. Delete the account with an SMS code");
  // a delete code needs a minute after the sign-in code (same send limits)
  await sleep(Math.max(0, signedUpAt + 65000 - Date.now()));
  await tap({ id: "more-account" });
  await scrollTo({ id: "delete-start" });
  await tap({ id: "delete-start" });
  const dBefore = smsTo(MEMBER).length;
  await tap({ id: "delete-send" });
  const dcode = await codeFor(MEMBER, dBefore, "delete");
  await scrollTo({ id: "delete-code" });
  await tap({ id: "delete-code" });
  await typeText(dcode);
  await hideKeyboard();
  await scrollTo({ id: "delete-confirm" });
  await tap({ id: "delete-confirm" }, { after: 1500 });
  await waitFor({ id: "phone-input" }, 20000);
  ok("after deleting, the app is back on the sign-in screen");
  check(userId(MEMBER) === "", "Postgres: the member account is gone");
  check(
    Number(q(`select count(*) from sessions where user_id='${uid}'`)) === 0 && Number(q(`select count(*) from daily_logs where user_id='${uid}'`)) === 0 && Number(q(`select count(*) from auth_sessions where user_id='${uid}'`)) === 0,
    "Postgres: the member's workouts, logs and sessions are gone",
  );
  check(q(`select (user_id is null)::text from payments where id='${pid}'`) === "true", "Postgres: the payment stays, unlinked from the deleted account");
  check(q(`select count(*) from trial_claims where phone_hash = ${claim}`) === "1", "Postgres: the number's hash stays on the trial list (no second trial)");
}

/* ------------------------------------------------------------------ */
/* update check                                                        */
/* ------------------------------------------------------------------ */
async function updateFlow() {
  const original = setVersion({});
  try {
    step("U1. versionCode 4 on the server: the new-version sheet");
    setVersion({ versionCode: 4, versionName: "0.4.0", minVersionCode: 0, apkUrl: "https://github.com/Rimonok12/rimon-fit/releases/tag/android-v0.4.0" });
    // a fresh install state (an earlier "Later" for version 4 would hide the sheet for 3 days)
    shell("pm", "clear", APP);
    await launch();
    await waitFor({ id: "update-sheet" }, 20000);
    await waitFor({ id: "update-download" }, 5000);
    ok("the sheet shows, with the notes and a Download button");
    await shot("19-update-sheet", { dark: true, touch: false });
    await tap({ id: "update-later" }, { anywhere: true });
    await waitGone({ id: "update-sheet" }, 10000);
    await restart();
    await sleep(3000);
    check(!(await exists({ id: "update-sheet" })), "after Later it does not come back on the next launch");

    step("U2. No download link: no Download button");
    setVersion({ versionCode: 5, versionName: "0.5.0", apkUrl: "" });
    await restart();
    await waitFor({ id: "update-sheet" }, 20000);
    check(!(await exists({ id: "update-download" })), "empty link: the sheet shows without a Download button");
    await tap({ id: "update-later" }, { anywhere: true });

    step("U3. minVersionCode 4: the blocking screen");
    setVersion({ versionCode: 4, versionName: "0.4.0", minVersionCode: 4, apkUrl: "https://github.com/Rimonok12/rimon-fit/releases/tag/android-v0.4.0" });
    await restart();
    await waitFor({ id: "update-required" }, 20000);
    await waitFor({ id: "update-download" }, 5000);
    check(!(await exists({ id: "phone-input" })) && !(await exists({ id: "tab-index" })), "the blocking screen shows only Download (nothing else of the app)");
    await shot("20-update-required", { dark: true });
  } finally {
    setVersion({ versionCode: original.versionCode ?? 3, versionName: original.versionName ?? "0.3.0", minVersionCode: original.minVersionCode ?? 0, apkUrl: original.apkUrl ?? "" });
    const v = JSON.parse(q("select value::text from app_settings where key='appVersion'"));
    console.log(`   reset the local app version to ${v.versionCode} / min ${v.minVersionCode}`);
  }
  await restart();
  await sleep(2500);
  check(!(await exists({ id: "update-required" })) && !(await exists({ id: "update-sheet" })), "after the reset neither shows");
}

try {
  if (FLOWS.has("owner")) await ownerFlow();
  if (FLOWS.has("member")) await memberFlow();
  if (FLOWS.has("update")) await updateFlow();
  console.log(`\nAll ${results.length} checks passed.`);
} catch (err) {
  try {
    screenshot(path.join(OUT, "failure.png"), fs);
  } catch {}
  console.error(`\n${err instanceof Error ? err.message : err}`);
  shell("cmd", "connectivity", "airplane-mode", "disable");
  shell("cmd", "uimode", "night", "no");
  process.exitCode = 1;
}
fs.writeFileSync(path.join(OUT, "results.txt"), results.join("\n") + "\n");
