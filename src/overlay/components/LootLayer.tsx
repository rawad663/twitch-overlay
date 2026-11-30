"use client";

import type { CSSProperties } from "react";
import type { LootDrop } from "../fun/loot";
import s from "../overlay.module.css";

/** `!loot` ground labels. Names are plain JSX text — never innerHTML. */
export function LootLayer({ drops }: { drops: readonly LootDrop[] }) {
  return (
    <>
      {drops.map((d) => (
        <div
          key={d.id}
          className={`${s.loot} ${s[`loot_${d.rarity}`] ?? ""}`}
          style={{ left: d.x, top: d.y, "--loot-ms": `${d.ms}ms` } as CSSProperties}
        >
          {d.rarity === "mirror" && <span className={s.lootBeam} aria-hidden />}
          <span className={s.lootPlate}>
            <span className={s.lootName}>{d.name}</span>
            {d.base && <span className={s.lootBase}>{d.base}</span>}
          </span>
          <span className={s.lootWho}>dropped by {d.user}</span>
        </div>
      ))}
    </>
  );
}
