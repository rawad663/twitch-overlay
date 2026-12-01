import { CONFIG } from "@/config/config";

/**
 * Who has already spoken this stream, for the private new-chatter ding.
 *
 * This is the ding source's own ledger, not the HUD's welcome ledger in
 * `rawad-session`: every source writes that snapshot whole, so the last writer
 * wins and a name can drop out of it, which would ding the same viewer twice.
 * One source owns this key, so it never races.
 *
 * "This stream" is everything since chat last went quiet for `DING_RESET_MS`.
 * OBS can stay open across nights, so a wall-clock TTL from page load would
 * either never reset or reset mid-stream.
 */

export const DING_KEY = "rawad-ding";
export const DING_RESET_MS = 6 * 60 * 60 * 1000;
/** A viewer list this long is a raid, not a stream's worth of regulars; the oldest drop off. */
export const DING_MAX = 2000;

export type DingSnapshot = { v: 1; last: number; seen: string[] };

export function parseDing(raw: unknown): DingSnapshot | null {
  if (!raw || typeof raw !== "object") return null;
  const o = raw as Record<string, unknown>;
  if (o.v !== 1 || typeof o.last !== "number" || !Number.isFinite(o.last)) return null;
  const seen = Array.isArray(o.seen)
    ? o.seen.filter((l): l is string => typeof l === "string" && l.length > 0)
    : [];
  return { v: 1, last: o.last, seen };
}

/** Bots and the broadcaster never ding: you know they're there. */
export function dingable(login: string, ignore: readonly string[] = CONFIG.dingIgnore): boolean {
  const l = login.toLowerCase();
  if (!l || l === CONFIG.channel) return false;
  return !ignore.includes(l);
}

export class DingLedger {
  private seen = new Set<string>();
  private last = 0;

  static from(snap: DingSnapshot | null): DingLedger {
    const ledger = new DingLedger();
    if (!snap) return ledger;
    ledger.last = snap.last;
    for (const l of snap.seen) ledger.seen.add(l);
    return ledger;
  }

  /** True the first time `login` speaks this stream, and marks them seen. */
  see(login: string, now = Date.now()): boolean {
    if (now - this.last > DING_RESET_MS) this.seen.clear();
    this.last = now;
    if (!dingable(login)) return false;
    const l = login.toLowerCase();
    if (this.seen.has(l)) return false;
    this.seen.add(l);
    if (this.seen.size > DING_MAX) {
      // a Set iterates in insertion order, so the first is the oldest
      const oldest = this.seen.values().next().value;
      if (oldest !== undefined) this.seen.delete(oldest);
    }
    return true;
  }

  dump(): DingSnapshot {
    return { v: 1, last: this.last, seen: [...this.seen] };
  }
}
