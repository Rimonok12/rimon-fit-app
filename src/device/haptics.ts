/** Small, consistent haptic vocabulary (silently does nothing when unsupported). */
import * as Haptics from "expo-haptics";

const safe = (p: Promise<void>) => void p.catch(() => {});

export const haptics = {
  /** stepper ticks, keypad presses, tab switches */
  tick: () => safe(Haptics.selectionAsync()),
  /** a firmer tap (toggles, chips) */
  tap: () => safe(Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light)),
  /** set completed, saved */
  success: () => safe(Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success)),
  /** wrong code, refused sign-in */
  error: () => safe(Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error)),
  /** rest over */
  alarm: () => {
    safe(Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning));
    setTimeout(() => safe(Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Heavy)), 220);
    setTimeout(() => safe(Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Heavy)), 440);
  },
};
