"use client";

import { useEffect, useRef } from "react";
import { STAGE_H, STAGE_W, type PetSpot } from "@/design/stage";
import { drawMonster } from "@/tiktok/monster";
import type { Pet } from "../pet/pet";
import s from "../overlay.module.css";

/** The HUD's band: tall enough for a jump onto the support card, with a crown still falling from above. */
const BAND = 470;

/**
 * Boba's canvas: a band across the bottom of the stage, on the HUD, and
 * the whole stage on the scenes, where he climbs. It runs its own rAF loop, like every other moving thing here.
 */
export function PetLayer({ pet, spot, visible, hidden }: { pet: Pet; spot: PetSpot; visible: boolean; hidden: boolean }) {
  const ref = useRef<HTMLCanvasElement | null>(null);
  const h = spot.climb ? STAGE_H : BAND;
  const off = hidden || !visible;

  useEffect(() => {
    const g = ref.current?.getContext("2d");
    if (!g || off) return;
    pet.shown(Date.now());
    const k = spot.scale;
    const top = STAGE_H - h;
    const at = { top: 0, y: 0, bottom: 0, w: STAGE_W / k };
    // He is placed in stage pixels and drawn in his own.
    const drawn = { ...pet.monster };
    let last = performance.now();
    let T = 0;
    let id = 0;
    const frame = (t: number) => {
      const dt = Math.min(0.1, (t - last) / 1000);
      last = t;
      T += dt;
      pet.tick(dt, Date.now());
      at.y = at.bottom = (pet.base - top) / k;
      Object.assign(drawn, pet.monster, { x: pet.monster.x / k, lift: (pet.monster.lift ?? 0) / k });
      g.setTransform(1, 0, 0, 1, 0, 0);
      g.clearRect(0, 0, STAGE_W, h);
      g.setTransform(k, 0, 0, k, 0, 0);
      drawMonster(g, { monster: drawn, gift: pet.gift }, at, T);
      id = requestAnimationFrame(frame);
    };
    id = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(id);
  }, [pet, spot, h, off]);

  return <canvas ref={ref} data-pet className={`${s.pet} ${hidden ? s.petHidden : ""}`} width={STAGE_W} height={h} style={{ top: STAGE_H - h }} aria-hidden />;
}
