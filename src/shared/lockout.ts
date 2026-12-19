/**
 * PIN sign-in throttling. Five wrong tries lock the door for 15 minutes; each
 * later lock doubles (30, 60, 120 min...) up to a day. A correct PIN clears
 * the counter. Counted per IP and, with a higher limit, across all IPs, so
 * rotating addresses cannot sweep the PIN space.
 */

export interface LockRule {
  maxFailures: number;
  baseLockMin: number;
  maxLockMin: number;
  /** failures older than this are forgotten; lock level decays after this */
  resetAfterMin: number;
}

export const LOCK_RULES = {
  ip: { maxFailures: 5, baseLockMin: 15, maxLockMin: 24 * 60, resetAfterMin: 24 * 60 },
  global: { maxFailures: 20, baseLockMin: 15, maxLockMin: 24 * 60, resetAfterMin: 24 * 60 },
} as const satisfies Record<string, LockRule>;

export interface LockState {
  failures: number;
  lockLevel: number;
  lockedUntil: Date | null;
  updatedAt: Date;
}

export function emptyLockState(now: Date): LockState {
  return { failures: 0, lockLevel: 0, lockedUntil: null, updatedAt: now };
}

export function isLocked(state: LockState, now: Date): boolean {
  return !!state.lockedUntil && state.lockedUntil.getTime() > now.getTime();
}

export function lockMinutes(level: number, rule: LockRule): number {
  return Math.min(rule.baseLockMin * 2 ** Math.max(0, level - 1), rule.maxLockMin);
}

/** State after one more wrong PIN. */
export function afterFailure(state: LockState, rule: LockRule, now: Date): LockState {
  const idleMin = (now.getTime() - state.updatedAt.getTime()) / 60000;
  const stale = !isLocked(state, now) && idleMin > rule.resetAfterMin;
  const failures = (stale ? 0 : state.failures) + 1;
  const level = stale ? 0 : state.lockLevel;
  if (failures >= rule.maxFailures) {
    const nextLevel = level + 1;
    return {
      failures: 0,
      lockLevel: nextLevel,
      lockedUntil: new Date(now.getTime() + lockMinutes(nextLevel, rule) * 60000),
      updatedAt: now,
    };
  }
  return { failures, lockLevel: level, lockedUntil: state.lockedUntil, updatedAt: now };
}

export function afterSuccess(now: Date): LockState {
  return emptyLockState(now);
}

/** Tries left before the next lock (for the login message). */
export function triesLeft(state: LockState, rule: LockRule): number {
  return Math.max(0, rule.maxFailures - state.failures);
}
