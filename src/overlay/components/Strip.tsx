"use client";

import { useId } from "react";
import type { TallyCounts, TallyDef } from "@/bus/types";
import type { MoonState } from "../hooks/useMoon";
import { useRotation } from "../hooks/useRotation";
import { HUD_TIPS, QUIET_TIP } from "../engine/prompts";
import s from "../overlay.module.css";

/**
 * The top strip — the moon, one line telling viewers what they can do, and
 * any tally that has counted something. It lives in the narrow safe lane
 * between PoE's buff icons (~x502) and the map info text (~x1050).
 *
 * It sits back at low contrast while chat is busy (they already know) and
 * comes up when there is something to see: chat has gone quiet and the line
 * turns to !fate, a tally just moved, or the moon filled.
 */
export function Strip({
  moon,
  defs,
  counts,
  hit,
}: {
  moon: MoonState;
  defs: TallyDef[];
  counts: TallyCounts;
  hit: string | null;
}) {
  // ids must be unique per instance — two overlays on one page would otherwise
  // share the gradient and mask
  const uid = useId().replace(/:/g, "");
  const litId = `lit-${uid}`;
  const phaseId = `phase-${uid}`;

  const { i, out } = useRotation(HUD_TIPS.length, 12000);
  const tip = moon.hint ? QUIET_TIP : HUD_TIPS[i];
  // a zero is noise over gameplay; a counter shows up the first time it moves
  const shown = defs.filter((d) => (counts[d.key] ?? 0) > 0);
  const loud = moon.hint || moon.full || hit !== null;

  return (
    <div className={`${s.strip} ${loud ? s.loud : ""}`}>
      <div className={`${s.moonWrap} ${moon.full ? s.full : ""}`}>
        <svg className={s.moonSvg} viewBox="0 0 52 52" width={40} height={40} aria-hidden>
          <defs>
            <radialGradient id={litId} cx="38%" cy="34%">
              <stop offset="0%" stopColor="#FFFBF2" />
              <stop offset="100%" stopColor="#CDBBEB" />
            </radialGradient>
            <mask id={phaseId}>
              <circle cx="26" cy="26" r="19" fill="#fff" />
              {/* slide the shadow off to the right → waxing */}
              <circle cx={26 + moon.p * 40} cy="26" r="19" fill="#000" />
            </mask>
          </defs>
          <circle
            cx="26"
            cy="26"
            r="19"
            fill="rgba(122,47,242,.13)"
            stroke="rgba(169,123,255,.4)"
            strokeWidth="1"
          />
          <circle cx="26" cy="26" r="19" fill={`url(#${litId})`} mask={`url(#${phaseId})`} />
        </svg>
        {/* brush-stroke ring, echoes the swoosh under the wordmark */}
        <svg className={s.moonRing} viewBox="0 0 64 64" aria-hidden>
          <path d="M55 20a26 26 0 1 1-19-13" strokeDasharray="1 0" />
        </svg>
      </div>

      {/* author-written copy from prompts.ts — no chat text reaches it */}
      <div
        className={`${s.stripTip} ${out && !moon.hint ? s.out : ""}`}
        dangerouslySetInnerHTML={{ __html: tip ?? "" }}
      />

      {shown.length > 0 && (
        <div className={s.tally}>
          {shown.map((d) => (
            <div key={d.key} className={`${s.stat} ${hit === d.key ? s.hit : ""}`}>
              {/* the key restarts the pop animation — the old code forced a reflow */}
              <span className={`${s.v} ${s.num}`} key={`${d.key}-${counts[d.key] ?? 0}`}>
                {counts[d.key] ?? 0}
              </span>
              <span className={s.k}>{d.label}</span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
