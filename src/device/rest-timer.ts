/**
 * The rest timer. The end time is kept on the device (survives an app
 * restart) and a local notification is scheduled for it, so the alert still
 * arrives when the phone is locked or the app is in the background. In the
 * foreground the bar itself chimes and vibrates, and the notification is
 * kept quiet.
 */
import { BRAND } from "@/config/brand";
import { getState } from "@/data/store";
import { translator } from "@/i18n/core";
import { workout } from "@/i18n/dict/workout";
import { native } from "@/i18n/native";
import { createAudioPlayer, setAudioModeAsync, type AudioPlayer } from "expo-audio";
import * as Notifications from "expo-notifications";
import { AndroidImportance, AndroidNotificationPriority, AndroidNotificationVisibility, SchedulableTriggerInputTypes } from "expo-notifications";
import { AppState, Platform } from "react-native";
import { useSyncExternalStore } from "react";
import { kvDelSync, kvGetSync, kvSetSync } from "@/data/db";
import { haptics } from "./haptics";

export interface Rest {
  endsAt: number;
  total: number;
  label: string;
}

const KEY = "rest";
const NOTIFICATION_ID = "rest-timer";
export const CHANNEL_ID = "rest-timer";
const listeners = new Set<() => void>();
let current: Rest | null = null;
let loaded = false;
let player: AudioPlayer | null = null;

function load() {
  if (loaded) return;
  loaded = true;
  current = kvGetSync<Rest>(KEY);
}

function save(next: Rest | null) {
  current = next;
  try {
    if (next) kvSetSync(KEY, next);
    else kvDelSync(KEY);
  } catch {}
  listeners.forEach((l) => l());
}

/** Foreground: no banner (the bar shows it). Background: the system shows it. */
Notifications.setNotificationHandler({
  handleNotification: async () => {
    const foreground = AppState.currentState === "active";
    return { shouldShowBanner: !foreground, shouldShowList: !foreground, shouldPlaySound: !foreground, shouldSetBadge: false };
  },
});

/** Notification words in the app's current language. */
function words() {
  const lang = getState().lang;
  return { t: translator(native, lang), tw: translator(workout, lang), lang };
}

let channelLang: string | null = null;
async function ensureChannel() {
  const { t, lang } = words();
  // the channel name follows the language (re-saving the same channel id only renames it)
  if (channelLang === lang || Platform.OS !== "android") return;
  await Notifications.setNotificationChannelAsync(CHANNEL_ID, {
    name: t("rest.channel"),
    description: t("rest.channelAbout"),
    importance: AndroidImportance.HIGH,
    sound: "rest_over.wav",
    vibrationPattern: [0, 250, 120, 250, 120, 400],
    enableVibrate: true,
    lockscreenVisibility: AndroidNotificationVisibility.PUBLIC,
    showBadge: false,
  });
  channelLang = lang;
}

/** Asks for notification permission once (Android 13+). */
export async function ensureNotificationPermission(): Promise<boolean> {
  try {
    await ensureChannel();
    const now = await Notifications.getPermissionsAsync();
    if (now.granted) return true;
    if (!now.canAskAgain) return false;
    return (await Notifications.requestPermissionsAsync()).granted;
  } catch {
    return false;
  }
}

async function scheduleEnd(endsAt: number, label: string) {
  try {
    await ensureChannel();
    await Notifications.cancelScheduledNotificationAsync(NOTIFICATION_ID).catch(() => {});
    if (!(await ensureNotificationPermission())) return;
    await Notifications.scheduleNotificationAsync({
      identifier: NOTIFICATION_ID,
      content: {
        title: words().tw("rest.over"),
        body: words().t("rest.notifBody", { label }),
        sound: "rest_over.wav",
        priority: AndroidNotificationPriority.MAX,
        color: BRAND.colors.lime,
        data: { kind: "rest" },
      },
      trigger: { type: SchedulableTriggerInputTypes.DATE, date: endsAt, channelId: CHANNEL_ID },
    });
  } catch {}
}

async function cancelEnd() {
  try {
    await Notifications.cancelScheduledNotificationAsync(NOTIFICATION_ID);
    await Notifications.dismissNotificationAsync(NOTIFICATION_ID);
  } catch {}
}

export const restTimer = {
  start(seconds: number, label: string) {
    if (seconds <= 0) return;
    const endsAt = Date.now() + seconds * 1000;
    save({ endsAt, total: seconds, label });
    void scheduleEnd(endsAt, label);
  },
  add(seconds: number) {
    if (!current) return;
    const endsAt = Math.max(Date.now() + 5000, current.endsAt + seconds * 1000);
    save({ ...current, endsAt, total: Math.max(5, current.total + seconds) });
    void scheduleEnd(endsAt, current.label);
  },
  stop() {
    save(null);
    void cancelEnd();
  },
};

/** Chime and vibration when a rest ends with the app open. */
export function restOverAlert() {
  haptics.alarm();
  try {
    if (!player) {
      void setAudioModeAsync({ playsInSilentMode: false, shouldPlayInBackground: false, interruptionMode: "mixWithOthers" }).catch(() => {});
      player = createAudioPlayer(require("../../assets/sounds/rest_over.wav"));
    }
    player.seekTo(0);
    player.play();
  } catch {}
}

function subscribe(cb: () => void) {
  listeners.add(cb);
  return () => listeners.delete(cb);
}

export function useRest(): Rest | null {
  return useSyncExternalStore(subscribe, () => {
    load();
    return current;
  });
}
