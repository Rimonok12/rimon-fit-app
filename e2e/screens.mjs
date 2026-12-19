// Screenshots of the main screens in light and dark mode (adb screencap).
// Same setup as run.mjs. Starts a workout for the logger shots and deletes it
// again at the end of each pass.
//
//   node e2e/screens.mjs <output folder>
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { APP, exists, launch, restBar, restart, screenshot, scrollTo, shell, sleep, swipe, tap, tapAt, waitFor } from "./driver.mjs";

const here = path.dirname(fileURLToPath(import.meta.url));
const WEB = process.env.WEB_REPO || path.join(here, "../../rimon-fit");
const OUT = process.argv[2];
if (!OUT) throw new Error("usage: node e2e/screens.mjs <output folder>");
fs.mkdirSync(OUT, { recursive: true });
const PIN = /^APP_PIN=(.*)$/m.exec(fs.readFileSync(path.join(WEB, ".env.local"), "utf8"))?.[1]?.trim().replace(/^["']|["']$/g, "");
if (!PIN) throw new Error("No APP_PIN in the web repo's .env.local");

const shot = async (name) => {
  await sleep(1400);
  screenshot(path.join(OUT, `${name}.png`), fs);
  console.log(`saved ${name}.png`);
};
const PIN_TEXT = "Enter your PIN to open your training log.";

async function pinPad() {
  await waitFor({ text: PIN_TEXT }, 30000);
  // a few digits so the dots show; not the PIN
  for (const d of "198") await tap({ id: `key-${d}` }, { anywhere: true, after: 150 });
}

async function signIn() {
  await waitFor({ text: PIN_TEXT }, 30000);
  for (const d of PIN) await tap({ id: `key-${d}` }, { anywhere: true, after: 120 });
  await tap({ id: "unlock" }, { anywhere: true });
  await waitFor({ id: "tab-index" }, 45000);
}

for (const k of ["window_animation_scale", "transition_animation_scale", "animator_duration_scale"]) shell("settings", "put", "global", k, "1");

for (const mode of ["light", "dark"]) {
  shell("cmd", "uimode", "night", mode === "dark" ? "yes" : "no");
  if (mode === "light") {
    shell("pm", "clear", APP);
    await launch();
  } else {
    await restart();
  }
  await pinPad();
  await shot(`01-sign-in-${mode}`);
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
  await waitFor({ text: PIN_TEXT }, 15000);
}
shell("cmd", "uimode", "night", "no");
