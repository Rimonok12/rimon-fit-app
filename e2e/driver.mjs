// Small adb + uiautomator driver for the emulator tests: read the screen,
// find elements by test id (resource-id), accessibility label or text, tap,
// scroll and type. No dependencies beyond Node and adb.
import { execFileSync } from "node:child_process";

export const APP = "site.webchai.rimonfit";
const ADB = process.env.ADB || "adb";

export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/**
 * Runs adb. The emulator's adb link sometimes drops for a second ("device
 * offline"); then wait for the device and try again (a command that failed
 * that way never reached the device).
 */
export function adb(args, opts = {}) {
  for (let attempt = 0; ; attempt++) {
    try {
      return execFileSync(ADB, args, { encoding: opts.binary ? "buffer" : "utf8", maxBuffer: 64 * 1024 * 1024, stdio: ["ignore", "pipe", "pipe"] });
    } catch (err) {
      const msg = String(err?.stderr ?? "") + String(err?.message ?? "");
      // reading the screen or system state is safe to repeat; input only after a dropped link
      const readOnly = args[0] === "exec-out" || (args[0] === "shell" && ["dumpsys", "wm", "settings", "getprop"].includes(args[1]));
      if (attempt >= 4 || !(readOnly || /device offline|no devices|device .* not found|closed/.test(msg))) throw err;
      try {
        execFileSync(ADB, ["wait-for-device"], { stdio: "ignore", timeout: 60000 });
      } catch {}
      execFileSync("sleep", ["1"]);
    }
  }
}

export const shell = (...args) => adb(["shell", ...args]);

const decode = (s) => s.replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&#10;/g, "\n").replace(/&amp;/g, "&");

/** Current screen as a flat list of nodes. Retries while the UI is busy. */
export async function dump() {
  for (let i = 0; i < 12; i++) {
    try {
      const xml = adb(["exec-out", "uiautomator", "dump", "/dev/tty"]);
      if (!xml.includes("<hierarchy")) throw new Error("no hierarchy");
      const nodes = [];
      for (const m of xml.matchAll(/<node ([^>]*?)\/?>/g)) {
        const attrs = {};
        for (const a of m[1].matchAll(/([\w-]+)="([^"]*)"/g)) attrs[a[1]] = decode(a[2]);
        const b = /\[(\d+),(\d+)\]\[(\d+),(\d+)\]/.exec(attrs.bounds ?? "");
        if (!b) continue;
        const [x1, y1, x2, y2] = b.slice(1).map(Number);
        nodes.push({ id: attrs["resource-id"] ?? "", text: attrs.text ?? "", desc: attrs["content-desc"] ?? "", x1, y1, x2, y2, cx: Math.round((x1 + x2) / 2), cy: Math.round((y1 + y2) / 2) });
      }
      return nodes;
    } catch {
      await sleep(400);
    }
  }
  throw new Error("could not read the screen");
}

const matches = (value, want) => (want instanceof RegExp ? want.test(value) : value === want);

/** sel: { id } | { text } | { desc } | { any } (text or label); strings match exactly, RegExps match. */
export function find(nodes, sel) {
  return nodes.filter((n) => {
    if (n.x2 - n.x1 <= 0 || n.y2 - n.y1 <= 0) return false;
    if (sel.id !== undefined && !matches(n.id, sel.id)) return false;
    if (sel.text !== undefined && !matches(n.text, sel.text)) return false;
    if (sel.desc !== undefined && !matches(n.desc, sel.desc)) return false;
    if (sel.any !== undefined && !matches(n.text, sel.any) && !matches(n.desc, sel.any)) return false;
    return true;
  });
}

export const show = (sel) => JSON.stringify(sel, (_k, v) => (v instanceof RegExp ? String(v) : v));

export async function waitFor(sel, timeout = 15000) {
  const end = Date.now() + timeout;
  while (Date.now() < end) {
    const hit = find(await dump(), sel)[0];
    if (hit) return hit;
    await sleep(500);
  }
  throw new Error(`not found within ${timeout} ms: ${show(sel)}`);
}

export async function waitGone(sel, timeout = 15000) {
  const end = Date.now() + timeout;
  while (Date.now() < end) {
    if (find(await dump(), sel).length === 0) return;
    await sleep(700);
  }
  throw new Error(`still visible after ${timeout} ms: ${show(sel)}`);
}

export async function exists(sel) {
  return find(await dump(), sel).length > 0;
}

/** Screen area that is not covered by the header or the tab bar (no tab bar: down to the gesture bar). */
const SAFE_TOP = 330;
const safeBottom = (nodes) => (nodes.some((n) => n.id === "tab-index") ? 2040 : 2250);

export async function tap(sel, opts = {}) {
  const node = opts.node ?? (await waitFor(sel, opts.timeout ?? 15000));
  const bottom = opts.anywhere ? Infinity : safeBottom(await dump());
  if (!opts.anywhere && (node.cy > bottom || node.cy < SAFE_TOP)) {
    await scrollTo(sel);
    return tap(sel, { ...opts, anywhere: true });
  }
  shell("input", "tap", String(node.cx), String(node.cy));
  await sleep(opts.after ?? 450);
  return node;
}

/** Swipes along the left page margin, where no control can catch the touch. */
export async function swipe(dir) {
  if (dir === "down") shell("input", "swipe", "26", "1750", "26", "1050", "350");
  else shell("input", "swipe", "26", "900", "26", "1600", "350");
  await sleep(500);
}

/** Scrolls until the element sits in the tappable middle of the screen. */
export async function scrollTo(sel, max = 14) {
  for (let i = 0; i < max; i++) {
    const nodes = await dump();
    const hit = find(nodes, sel)[0];
    if (hit && hit.cy >= SAFE_TOP && hit.cy <= safeBottom(nodes)) return hit;
    await swipe(hit && hit.cy < SAFE_TOP ? "up" : "down");
  }
  throw new Error(`could not scroll to ${show(sel)}`);
}

export async function typeText(text) {
  shell("input", "text", text.replace(/ /g, "%s"));
  await sleep(400);
}

export function keyboardShown() {
  return /mInputShown=true/.test(shell("dumpsys", "input_method"));
}

export async function hideKeyboard() {
  if (keyboardShown()) {
    shell("input", "keyevent", "KEYCODE_BACK");
    await sleep(400);
  }
}

export async function launch() {
  shell("am", "start", "-W", "-n", `${APP}/.MainActivity`);
  await sleep(1200);
}

export async function restart() {
  shell("am", "force-stop", APP);
  await sleep(500);
  await launch();
}

export function screenshot(file, fs) {
  fs.writeFileSync(file, adb(["exec-out", "screencap", "-p"], { binary: true }));
}

/** Screen density (px per dp). */
export function density() {
  const m = /(\d+)\s*$/.exec(shell("wm", "density").trim());
  return m ? Number(m[1]) / 160 : 2.625;
}

/**
 * Where the floating rest timer's buttons are on the Today tab. While the
 * countdown ticks the screen is never idle, so uiautomator cannot read it;
 * the bar sits 12 dp above the tab bar, 68 dp tall, buttons 48 dp from the right.
 */
export async function restBar() {
  const tab = find(await dump(), { id: "tab-index" })[0];
  if (!tab) throw new Error("tab bar not found");
  const dp = density();
  const width = Number(/(\d+)x(\d+)/.exec(shell("wm", "size"))?.[1] ?? 1080);
  const cy = Math.round(tab.y1 - (12 + 34) * dp);
  const skip = Math.round(width - 44 * dp);
  return { cy, skip, plus: Math.round(skip - 56 * dp), minus: Math.round(skip - 112 * dp) };
}

export async function tapAt(x, y, after = 400) {
  shell("input", "tap", String(x), String(y));
  await sleep(after);
}

/** True when the app has an alarm pending (the rest-over notification). */
export function alarmPending() {
  return shell("dumpsys", "alarm").includes(APP);
}
