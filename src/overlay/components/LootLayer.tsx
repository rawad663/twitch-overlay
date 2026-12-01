"use client";

import type { CSSProperties } from "react";
import { TIP, tipSections, type LootDrop, type TipLine } from "../fun/loot";
import s from "../overlay.module.css";

/** The pixel sizes the height sum in loot.ts assumes, handed to the CSS. */
const tipVars = {
  "--tip-w": `${TIP.w}px`,
  "--tip-head-line": `${TIP.headLine}px`,
  "--tip-head-pad": `${TIP.headPad}px`,
  "--tip-line": `${TIP.line}px`,
  "--tip-body-pad": `${TIP.bodyPad}px`,
  "--tip-sep": `${TIP.sep}px`,
  "--tip-who": `${TIP.who}px`,
} as CSSProperties;

function Line({ l }: { l: TipLine }) {
  switch (l.k) {
    case "cls":
      return <div className={s.tipCls}>{l.text}</div>;
    case "prop":
      return (
        <div className={s.tipProp}>
          {l.label}: <span className={l.aug ? s.tipAug : s.tipVal}>{l.value}</span>
        </div>
      );
    case "implicit":
    case "mod":
      return (
        <div className={s.tipMod}>
          <span className={s.tipModText}>{l.text}</span>
          {l.k === "mod" && l.tag && <span className={s.tipTag}>{l.tag}</span>}
        </div>
      );
    case "desc":
      return <div className={s.tipDesc}>{l.text}</div>;
    case "flavour":
      return <div className={s.tipFlavour}>{l.text}</div>;
    case "corrupted":
      return <div className={s.tipCorrupted}>Corrupted</div>;
  }
}

/**
 * `!loot` drops as PoE2 tooltips. The newest one is open; the rest fold to
 * their header, which is the game's ground label. Every string is plain JSX
 * text — never innerHTML.
 */
export function LootLayer({ drops }: { drops: readonly LootDrop[] }) {
  const newest = drops[drops.length - 1]?.id;
  return (
    <>
      {drops.map((d) => (
        <div
          key={d.id}
          className={`${s.loot} ${s[`loot_${d.rarity}`] ?? ""} ${d.id === newest ? "" : s.lootShut}`}
          style={{ ...tipVars, left: d.x, top: d.y, "--loot-ms": `${d.ms}ms` } as CSSProperties}
        >
          {d.rarity === "mirror" && <span className={s.lootBeam} aria-hidden />}
          {/* capped at the height the spot was picked for, so it can never spill out of the lane */}
          <div className={s.lootPlate} style={{ maxHeight: d.h - TIP.who }}>
            <div className={s.lootHead}>
              <div className={s.lootName}>{d.name}</div>
              {d.base && <div className={s.lootName}>{d.base}</div>}
            </div>
            <div className={s.lootBody}>
              <div className={s.lootBodyInner}>
                <div className={s.lootBodyPad}>
                  {tipSections(d).map((sec, i) => (
                    <div key={i} className={s.tipSection}>
                      {sec.map((l, j) => (
                        <Line key={j} l={l} />
                      ))}
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
          <span className={s.lootWho}>dropped by {d.user}</span>
        </div>
      ))}
    </>
  );
}
