"use client";

import { useOverlayParams } from "./hooks/useMode";
import { DingLayer } from "./ding/DingLayer";
import { OverlayApp } from "./OverlayApp";
import { TrailerLayer } from "./trailer/TrailerLayer";

/**
 * The overlay reads its own URL after mount, so the statically exported HTML
 * is one file that behaves differently per `?mode=`. Nothing starts until the
 * params are known — that's what the null render is for.
 */
export function Overlay() {
  const params = useOverlayParams();
  if (!params) return null;
  // The trailer layer is its own tiny page: no chat, no bus, no scene engine.
  if (params.trailerLayer) return <TrailerLayer params={params.trailerLayer} demo={params.demo} />;
  // So is the ding: audio only, and the one source OBS must never output.
  if (params.ding) return <DingLayer demo={params.demo} inOBS={params.inOBS} />;
  return <OverlayApp params={params} />;
}
