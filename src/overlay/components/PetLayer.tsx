"use client";

import { useEffect, useRef } from "react";
import { STAGE_H, STAGE_W, type PetSpot } from "@/design/stage";
import { drawMonster } from "@/tiktok/monster";
import type { Pet } from "../pet/pet";
import s from "../overlay.module.css";

/** Head room above him, in his own size: a crown or a pearl falls from here. */
const ROOM = 440;

/**
 * Boba's canvas: a band across the bottom of the stage, only as tall as he
 * needs. It runs its own rAF loop, like every other moving thing here.
 */
export function PetLayer({ pet, spot, visible, hidden }: { pet: Pet; spot: PetSpot; visible: boolean; hidden: boolean }) {
  const ref = useRef<HTMLCanvasElement | null>(null);
  const h = Math.min(STAGE_H, Math.ceil(ROOM * spot.scale) + STAGE_H - spot.floor);
  const off = hidden || !visible;

  useEffect(() => {
    const g = ref.current?.getContext("2d");
    if (!g || off) return;
    pet.shown(Date.now());
    const k = spot.scale;
    const ground = (h - (STAGE_H - spot.floor)) / k;
    const at = { top: 0, y: ground, bottom: ground, w: STAGE_W / k };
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
      Object.assign(drawn, pet.monster, { x: pet.monster.x / k });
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
