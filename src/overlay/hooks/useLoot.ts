"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { CONFIG } from "@/config/config";
import type { Rect } from "@/design/stage";
import { TIP, labelHeight, lootSeconds, lootSpot, rollLoot, tipHeight, type LootDrop, type LootRoll } from "../fun/loot";

/**
 * The `!loot` drops on screen. React state changes only when a label lands
 * or leaves — the drop-in and fade are CSS — so nothing here runs per frame.
 * `avoid` is scored like ground already taken, so drops land beside it.
 */
export function useLoot(lane: Rect, avoid: readonly Rect[]) {
  const [drops, setDrops] = useState<LootDrop[]>([]);
  const timers = useRef(new Map<number, ReturnType<typeof setTimeout>>());
  const nextId = useRef(1);

  useEffect(() => {
    const t = timers.current;
    return () => {
      for (const h of t.values()) clearTimeout(h);
      t.clear();
    };
  }, []);

  const drop = useCallback((user: string): LootRoll => {
    const roll = rollLoot();
    const id = nextId.current++;
    const ms = lootSeconds(roll.rarity) * 1000;
    const h = tipHeight(roll);
    setDrops((prev) => {
      // over the cap, the oldest label leaves early rather than stacking up
      const kept = prev.slice(Math.max(0, prev.length - CONFIG.lootMax + 1));
      for (const gone of prev.slice(0, prev.length - kept.length)) {
        clearTimeout(timers.current.get(gone.id));
        timers.current.delete(gone.id);
      }
      // what is already down folds to its ground label as this one opens
      const taken = [...avoid, ...kept.map((d): Rect => [d.x, d.y, TIP.w, labelHeight(d)])];
      return [...kept, { ...roll, id, user, ms, h, ...lootSpot(h, taken, Math.random, lane) }];
    });
    timers.current.set(
      id,
      setTimeout(() => {
        timers.current.delete(id);
        setDrops((prev) => prev.filter((d) => d.id !== id));
      }, ms),
    );
    return roll;
  }, [lane, avoid]);

  return { drops, drop };
}
