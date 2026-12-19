"use client";

import { AWAY_LOOT, AWAY_ZONES, CLIP_PIP, HUD_LANES, POE_ZONES, SUPPORT_SPOT, chillZones, type Rect, type Zone } from "@/design/stage";
import s from "../overlay.module.css";

/**
 * `?guide=1` — the keep-out boxes, drawn from the same constants the canvas and
 * the HUD lanes use. Size the OBS camera source against the chill set once,
 * then drop the param.
 */
export function Zones({
  chill,
  scene,
  banner,
  support,
}: {
  chill: boolean;
  scene: boolean;
  banner: Rect | null;
  /** `?support=x,y` on this source, if any */
  support: { x: number; y: number } | null;
}) {
  const zones: Zone[] = [...(chill ? chillZones(banner) : scene ? [...POE_ZONES, ...AWAY_ZONES] : POE_ZONES)];
  // Banners come and go, so a moved one gets a box to aim the param with.
  if (banner && !chill) zones.push({ label: "alert banner", rect: banner });
  if (scene) {
    zones.push({ label: "clip pip", rect: chill ? CLIP_PIP.chill : CLIP_PIP.away });
    if (support) {
      // this source's card, moved by the URL from its default box
      const [, , w, h] = SUPPORT_SPOT.away;
      zones.push({ label: "support card (?support=)", rect: [support.x, support.y, w, h] });
    }
  } else if (support) {
    // an exact box, unlike the default below: the URL pins this source's card
    const [, , w, h] = HUD_LANES.support;
    zones.push({ label: "support card (?support=)", rect: [support.x, support.y, w, h] });
    zones.push({ label: "clip pip", rect: CLIP_PIP.hud });
  } else {
    // the default spot; the dock can move the card itself
    zones.push({ label: "support card (default)", rect: HUD_LANES.support });
    zones.push({ label: "clip pip", rect: CLIP_PIP.hud });
  }
  if (!scene) zones.push({ label: "!loot drops", rect: HUD_LANES.loot });
  else if (!chill) zones.push({ label: "!loot drops", rect: AWAY_LOOT });
  return (
    <>
      {zones.map((z) => (
        <div
          key={z.label}
          className={s.zone}
          style={{ left: z.rect[0], top: z.rect[1], width: z.rect[2], height: z.rect[3] }}
        >
          {z.label}
        </div>
      ))}
    </>
  );
}
