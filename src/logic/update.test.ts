import { describe, expect, it } from "vitest";
import { CHECK_EVERY_MS, notesFor, readVersionInfo, REMIND_AFTER_MS, shouldCheck, shouldShowSheet, updateState, type VersionInfo } from "./update";

const info = (patch: Partial<VersionInfo> = {}): VersionInfo => ({
  versionCode: 3,
  versionName: "0.3.0",
  minVersionCode: 0,
  apkUrl: "https://github.com/example/releases/tag/android-v0.3.0",
  notes: { bn: "নতুন RepUp", en: "The new RepUp" },
  ...patch,
});

describe("update check", () => {
  it("reads the server answer and refuses anything malformed", () => {
    expect(readVersionInfo({ versionCode: 4, versionName: "0.4.0", minVersionCode: 3, apkUrl: "https://x.test/a.apk", notes: { bn: "ক", en: "a" } })).toEqual({
      versionCode: 4,
      versionName: "0.4.0",
      minVersionCode: 3,
      apkUrl: "https://x.test/a.apk",
      notes: { bn: "ক", en: "a" },
    });
    expect(readVersionInfo(null)).toBeNull();
    expect(readVersionInfo({ versionCode: "4", minVersionCode: 0 })).toBeNull();
    expect(readVersionInfo({ versionCode: 4.5, minVersionCode: 0 })).toBeNull();
  });

  it("an empty or non-https link means no Download button", () => {
    expect(readVersionInfo({ versionCode: 4, minVersionCode: 0, apkUrl: "" })?.apkUrl).toBeNull();
    expect(readVersionInfo({ versionCode: 4, minVersionCode: 0, apkUrl: null })?.apkUrl).toBeNull();
    expect(readVersionInfo({ versionCode: 4, minVersionCode: 0, apkUrl: "http://plain.test/a.apk" })?.apkUrl).toBeNull();
    expect(readVersionInfo({ versionCode: 4, minVersionCode: 0 })?.notes).toEqual({ bn: "", en: "" });
  });

  it("below versionCode: may update; below minVersionCode: must update", () => {
    expect(updateState(3, info({ versionCode: 3 })).kind).toBe("none");
    expect(updateState(3, info({ versionCode: 4 })).kind).toBe("optional");
    expect(updateState(3, info({ versionCode: 4, minVersionCode: 4 })).kind).toBe("required");
    expect(updateState(3, info({ versionCode: 4, minVersionCode: 3 })).kind).toBe("optional");
    // the server not set up yet (all zero) never nags
    expect(updateState(3, info({ versionCode: 0, minVersionCode: 0 })).kind).toBe("none");
    expect(updateState(3, null).kind).toBe("none");
  });

  it("asks the server at most every 6 hours (and on a forced launch check)", () => {
    const t0 = 1_000_000;
    expect(shouldCheck(null, t0)).toBe(true);
    expect(shouldCheck(t0, t0 + CHECK_EVERY_MS - 1)).toBe(false);
    expect(shouldCheck(t0, t0 + CHECK_EVERY_MS)).toBe(true);
    expect(shouldCheck(t0, t0 + 1000, true)).toBe(true);
    // a clock that went backwards checks again
    expect(shouldCheck(t0, t0 - 5000)).toBe(true);
  });

  it("a closed sheet stays closed for a while, a newer version shows at once, the blocking screen always shows", () => {
    const now = 5_000_000_000;
    const optional = updateState(3, info({ versionCode: 4 }));
    expect(shouldShowSheet(optional, null, now)).toBe(true);
    expect(shouldShowSheet(optional, { versionCode: 4, at: now - 1000 }, now)).toBe(false);
    expect(shouldShowSheet(optional, { versionCode: 4, at: now - REMIND_AFTER_MS }, now)).toBe(true);
    expect(shouldShowSheet(updateState(3, info({ versionCode: 5 })), { versionCode: 4, at: now - 1000 }, now)).toBe(true);
    expect(shouldShowSheet(updateState(3, info({ versionCode: 5, minVersionCode: 5 })), { versionCode: 5, at: now }, now)).toBe(true);
    expect(shouldShowSheet({ kind: "none" }, null, now)).toBe(false);
  });

  it("release notes in the reader's language, else the other one", () => {
    expect(notesFor(info(), "bn")).toBe("নতুন RepUp");
    expect(notesFor(info(), "en")).toBe("The new RepUp");
    expect(notesFor(info({ notes: { bn: "", en: "Only English" } }), "bn")).toBe("Only English");
    expect(notesFor(info({ notes: { bn: " ", en: "" } }), "en")).toBe("");
  });
});
