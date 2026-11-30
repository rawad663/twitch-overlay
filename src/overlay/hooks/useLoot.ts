"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { CONFIG } from "@/config/config";
import { lootSeconds, lootSpot, rollLoot, type LootDrop, type LootRoll } from "../fun/loot";

/**
 * The `!loot` labels on screen. React state changes only when a label lands
 * or leaves — the drop-in and fade are CSS — so nothing here runs per frame.
 */
export function useLoot() {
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
    setDrops((prev) => {
      // over the cap, the oldest label leaves early rather than stacking up
      const kept = prev.slice(Math.max(0, prev.length - CONFIG.lootMax + 1));
      for (const gone of prev.slice(0, prev.length - kept.length)) {
        clearTimeout(timers.current.get(gone.id));
        timers.current.delete(gone.id);
      }
      return [...kept, { ...roll, id, user, ms, ...lootSpot() }];
    });
    timers.current.set(
      id,
      setTimeout(() => {
        timers.current.delete(id);
        setDrops((prev) => prev.filter((d) => d.id !== id));
      }, ms),
    );
    return roll;
  }, []);

  return { drops, drop };
}
