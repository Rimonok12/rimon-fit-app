// Screenshots in light and dark mode (adb screencap). Same setup as run.mjs.
//
//   node e2e/screens.mjs <output folder>            sign-in steps and the main screens
//   SHOTS=sign-in node e2e/screens.mjs <folder>     only the phone and code steps
//
// The main-screen pass starts a workout for the logger shots and deletes it
// again at the end of each pass.
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { APP, exists, hideKeyboard, launch, restBar, restart, screenshot, scrollTo, shell, sleep, swipe, tap, tapAt, typeText, waitFor } from "./driver.mjs";

const here = path.dirname(fileURLToPath(import.meta.url));
const WEB = process.env.WEB_REPO || path.join(here, "../../rimon-fit");
const DB = process.env.E2E_DB || "rimon_fit_dev";
const SMS_LOG = process.env.DEV_SMS_LOG || path.join(WEB, ".data/dev-sms.log");
const OUT = process.argv[2];
if (!OUT) throw new Error("usage: node e2e/screens.mjs <output folder>");
fs.mkdirSync(OUT, { recursive: true });
const OWNER = /^OWNER_PHONES=(.*)$/m.exec(fs.readFileSync(path.join(WEB, ".env.local"), "utf8"))?.[1]?.trim().replace(/^["']|["']$/g, "").split(",")[0]?.trim();
if (!OWNER || !/^8801[3-9]\d{8}$/.test(OWNER)) throw new Error("Put a test number in OWNER_PHONES in the web repo's .env.local");
const ONLY_SIGN_IN = process.env.SHOTS === "sign-in";

const q = (sql) => execFileSync("psql", ["-d", DB, "-Atc", sql], { encoding: "utf8" }).trim();
const smsTo = (phone) => (fs.existsSync(SMS_LOG) ? fs.readFileSync(SMS_LOG, "utf8").split("\n").filter((l) => l.includes(` to ${phone}: `)) : []);

const shot = async (name) => {
  await sleep(1400);
  screenshot(path.join(OUT, `${name}.png`), fs);
  console.log(`saved ${name}.png`);
};

/** Phone step with the test number typed in; returns the SMS count before asking. */
async function phoneStep() {
  await waitFor({ id: "phone-input" }, 30000);
  await tap({ id: "phone-input" }, { anywhere: true });
  shell("input", "keyevent", "KEYCODE_MOVE_END");
  shell("input", "keyevent", ...Array(16).fill("KEYCODE_DEL"));
  await typeText(`0${OWNER.slice(3)}`);
  await hideKeyboard();
  return smsTo(OWNER).length;
}

async function readCode(before) {
  for (let i = 0; i < 40; i++) {
    const lines = smsTo(OWNER);
    const m = lines.length > before ? /login code: (\d{6})\./.exec(lines.at(-1)) : null;
    if (m) return m[1];
    await sleep(500);
  }
  throw new Error("no code in the local SMS log");
}

// While the 1 s resend countdown runs, uiautomator can rarely read the screen,
// so the code step is driven without reading it: the code field has focus.
async function signIn() {
  q("delete from otp_codes; delete from sms_log; delete from login_attempts");
  const before = await phoneStep();
  await tap({ id: "phone-continue" }, { anywhere: true });
  const code = await readCode(before);
  await sleep(1500);
  await typeText(code);
  await waitFor({ id: "tab-index" }, 60000);
}

for (const k of ["window_animation_scale", "transition_animation_scale", "animator_duration_scale"]) shell("settings", "put", "global", k, "1");

for (const mode of ["light", "dark"]) {
  shell("cmd", "uimode", "night", mode === "dark" ? "yes" : "no");
  shell("pm", "clear", APP);
  await launch();

  // the two sign-in steps
  q("delete from otp_codes; delete from sms_log; delete from login_attempts");
  const before = await phoneStep();
  await shot(`10-otp-phone-${mode}`);
  await tap({ id: "phone-continue" }, { anywhere: true });
  const code = await readCode(before);
  await sleep(1500);
  await typeText(code.slice(0, 3));
  await shot(`11-otp-code-${mode}`);
  if (ONLY_SIGN_IN) continue;

  await restart();
  await signIn();
  shell("pm", "grant", APP, "android.permission.POST_NOTIFICATIONS");
  await sleep(2500);
  if (await exists({ desc: "Another workout" })) await tap({ desc: "Another workout" });
  await waitFor({ id: "plan-title" }, 15000);
  await shot(`02-today-${mode}`);

  await tap({ id: "start-workout" });
  await waitFor({ id: "finish-open" }, 15000);
  await shot(`03-logger-${mode}`);
  const bar = await restBar();
  const first = (await waitFor({ id: /^todo-.*-0-check$/ })).id;
  await tap({ id: first }, { after: 2500 });
  await shot(`04-rest-timer-${mode}`);
  await tapAt(bar.skip, bar.cy, 800);

  await tap({ id: "tab-progress" }, { anywhere: true });
  await waitFor({ text: "Body weight" }, 15000);
  await shot(`05-progress-${mode}`);
  await scrollTo({ text: "Hard sets per muscle" });
  await swipe("down");
  await shot(`05b-progress-volume-${mode}`);

  await tap({ id: "tab-calories" }, { anywhere: true });
  await waitFor({ id: "kcal-target" }, 15000);
  await shot(`06-calories-${mode}`);

  await tap({ id: "tab-more" }, { anywhere: true });
  await tap({ desc: "Exercise library" });
  await waitFor({ id: "new-exercise" }, 15000);
  await shot(`07-library-${mode}`);

  // delete the workout started for the shots, then sign out
  shell("input", "keyevent", "KEYCODE_BACK");
  await sleep(700);
  await tap({ id: "tab-index" }, { anywhere: true });
  await tap({ desc: "Workout options" }, { anywhere: true });
  await tap({ desc: "Delete workout" }, { anywhere: true, after: 1200 });
  await tap({ id: "tab-more" }, { anywhere: true });
  await tap({ id: "sign-out" });
  await tap({ id: "confirm-action" }, { anywhere: true });
  await waitFor({ id: "phone-input" }, 15000);
}
shell("cmd", "uimode", "night", "no");
