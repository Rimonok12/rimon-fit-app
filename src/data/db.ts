/**
 * The on-device store (SQLite): the outbox, refused ops, and a small key-value
 * table for the cached server snapshot, workout drafts, the rest timer and the
 * theme choice.
 */
import * as SQLite from "expo-sqlite";
import type { Op } from "@/shared/workout-ops";
import type { OutboxStorage, QueueRecord } from "./outbox";

let handle: SQLite.SQLiteDatabase | null = null;

const SCHEMA = `
PRAGMA journal_mode = WAL;
CREATE TABLE IF NOT EXISTS kv (key TEXT PRIMARY KEY NOT NULL, value TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS outbox (
  seq INTEGER PRIMARY KEY AUTOINCREMENT,
  op_id TEXT NOT NULL UNIQUE,
  op TEXT NOT NULL,
  applied_at INTEGER
);
CREATE INDEX IF NOT EXISTS outbox_applied ON outbox (applied_at);
CREATE TABLE IF NOT EXISTS failed (op_id TEXT PRIMARY KEY NOT NULL, op TEXT NOT NULL, error TEXT NOT NULL, at INTEGER NOT NULL);
`;

export function db(): SQLite.SQLiteDatabase {
  if (!handle) {
    // the file name stays from the first build; users never see it
    handle = SQLite.openDatabaseSync("rimon-fit.db");
    handle.execSync(SCHEMA);
  }
  return handle;
}

/* ---------------------------------------------------------------- */
/* key-value                                                         */
/* ---------------------------------------------------------------- */

export function kvGetSync<T>(key: string): T | null {
  try {
    const row = db().getFirstSync<{ value: string }>("SELECT value FROM kv WHERE key = ?", [key]);
    return row ? (JSON.parse(row.value) as T) : null;
  } catch {
    return null;
  }
}

export async function kvGet<T>(key: string): Promise<T | null> {
  try {
    const row = await db().getFirstAsync<{ value: string }>("SELECT value FROM kv WHERE key = ?", [key]);
    return row ? (JSON.parse(row.value) as T) : null;
  } catch {
    return null;
  }
}

export function kvSetSync(key: string, value: unknown): void {
  db().runSync("INSERT OR REPLACE INTO kv (key, value) VALUES (?, ?)", [key, JSON.stringify(value)]);
}

export async function kvSet(key: string, value: unknown): Promise<void> {
  await db().runAsync("INSERT OR REPLACE INTO kv (key, value) VALUES (?, ?)", [key, JSON.stringify(value)]);
}

export function kvDelSync(key: string): void {
  db().runSync("DELETE FROM kv WHERE key = ?", [key]);
}

export async function kvDelPrefix(prefix: string): Promise<void> {
  await db().runAsync("DELETE FROM kv WHERE key LIKE ?", [`${prefix}%`]);
}

/* ---------------------------------------------------------------- */
/* outbox storage                                                    */
/* ---------------------------------------------------------------- */

type Row = { seq: number; op: string; applied_at: number | null };
const toRecord = (r: Row): QueueRecord => ({ seq: r.seq, op: JSON.parse(r.op) as Op, appliedAt: r.applied_at });

export const sqliteStorage: OutboxStorage = {
  async add(op) {
    await db().runAsync("INSERT OR IGNORE INTO outbox (op_id, op) VALUES (?, ?)", [op.opId, JSON.stringify(op)]);
  },
  async pending(limit) {
    const rows = await db().getAllAsync<Row>("SELECT seq, op, applied_at FROM outbox WHERE applied_at IS NULL ORDER BY seq LIMIT ?", [limit]);
    return rows.map(toRecord);
  },
  async all() {
    const rows = await db().getAllAsync<Row>("SELECT seq, op, applied_at FROM outbox ORDER BY seq");
    return rows.map(toRecord);
  },
  async settle(applied, rejected, now) {
    const d = db();
    await d.withExclusiveTransactionAsync(async (tx) => {
      for (const seq of applied) await tx.runAsync("UPDATE outbox SET applied_at = ? WHERE seq = ?", [now, seq]);
      for (const r of rejected) {
        await tx.runAsync("DELETE FROM outbox WHERE seq = ?", [r.seq]);
        await tx.runAsync("INSERT OR REPLACE INTO failed (op_id, op, error, at) VALUES (?, ?, ?, ?)", [r.op.opId, JSON.stringify(r.op), r.error, now]);
      }
    });
  },
  async prune(before) {
    await db().runAsync("DELETE FROM outbox WHERE applied_at IS NOT NULL AND applied_at <= ?", [before]);
  },
  async counts() {
    const p = await db().getFirstAsync<{ n: number }>("SELECT count(*) AS n FROM outbox WHERE applied_at IS NULL");
    const f = await db().getFirstAsync<{ n: number }>("SELECT count(*) AS n FROM failed");
    return { pending: p?.n ?? 0, failed: f?.n ?? 0 };
  },
  async failed() {
    const rows = await db().getAllAsync<{ op: string; error: string }>("SELECT op, error FROM failed ORDER BY at");
    return rows.map((r) => ({ op: JSON.parse(r.op) as Op, error: r.error }));
  },
  async clearFailed() {
    await db().runAsync("DELETE FROM failed");
  },
  async clearAll() {
    await db().withExclusiveTransactionAsync(async (tx) => {
      await tx.runAsync("DELETE FROM outbox");
      await tx.runAsync("DELETE FROM failed");
    });
  },
};
