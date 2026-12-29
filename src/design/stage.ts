/**
 * Stage geometry — the single source of truth for every coordinate in the
 * product. The canvas draws, the star keep-out test and the `?guide=1` boxes
 * all read from here, so a lane can only move in one place.
 *
 * The stage is a fixed 1920x1080 that gets CSS-scaled to whatever size the OBS
 * browser source actually is. Nothing below is ever recomputed for a viewport.
 */

export const STAGE_W = 1920;
export const STAGE_H = 1080;

/** [x, y, width, height] */
export type Rect = readonly [number, number, number, number];

export type Zone = { readonly label: string; readonly rect: Rect };

/**
 * Path of Exile's own UI. The HUD must stay out of these, which is what pins
 * the strip to the narrow lane between the buff icons and the map info text.
 */
export const POE_ZONES: readonly Zone[] = [
  { label: "buffs", rect: [0, 0, 502, 70] },
  { label: "map info", rect: [1050, 24, 200, 170] },
  { label: "inventory / minimap", rect: [1255, 0, 665, 1080] },
  { label: "life · shield · ward", rect: [0, 760, 210, 110] },
  { label: "flasks · skills · orbs", rect: [0, 880, 1920, 200] },
];

/**
 * Where the HUD itself lives. The away scene is a *separate* OBS source
 * layered underneath the HUD, so its content has to clear all of these.
 */
export const HUD_LANES = {
  strip: [520, 16, 520, 76] as Rect,
  goals: [520, 100, 520, 50] as Rect,
  notice: [26, 96, 174, 16] as Rect,
  banner: [680, 410, 560, 202] as Rect,
  /** Top right, between PoE2's boss life bar (ends ~x1150) and the corner
   *  minimap (starts ~x1640). It does sit over the inventory panel when that
   *  is open; Rawad chose the spot knowing that (2026-11-19). */
  lab: [1252, 18, 376, 170] as Rect,
  /** Support card's DEFAULT spot: just left of the gameplay camera
   *  (x≈937–1529, y≈743–1080) with its bottom on the flask bar. The dock can
   *  move it (x/y saved in the card library); only the size is fixed. */
  support: [601, 704, 320, 176] as Rect,
  /** Where `!loot` labels land: open ground left of the banner, under the
   *  rail's notice and above the life globe. Over gameplay on purpose — a drop
   *  label is meant to look like it fell there — but clear of every lane above
   *  and of PoE's own UI. */
  loot: [130, 190, 520, 480] as Rect,
} as const;

/**
 * `?support=x,y` — where THIS source puts the support card, as the stage
 * position of its top-left corner. The dock's x/y is one spot shared by every
 * HUD source; each OBS source has its own URL, so this is what lets each scene
 * place the card around its own camera.
 *
 * Anything malformed returns null rather than a best guess: a typo in an OBS
 * URL should leave the card where the dock put it, not pin it to 0,0.
 */
export function supportOverride(raw: string | null): { x: number; y: number } | null {
  if (!raw) return null;
  const parts = raw.split(",").map((p) => p.trim());
  if (parts.length !== 2 || parts.some((p) => p === "")) return null;
  const [x, y] = parts.map(Number);
  if (x === undefined || y === undefined || !Number.isFinite(x) || !Number.isFinite(y)) return null;
  const [, , w, h] = HUD_LANES.support;
  // same bounds the dock's x/y gets, so the card can't be parked off the stage
  return {
    x: Math.max(0, Math.min(STAGE_W - w, Math.round(x))),
    y: Math.max(0, Math.min(STAGE_H - h, Math.round(y))),
  };
}

/**
 * Where the support card sits on a scene source unless `?support=` says
 * otherwise. The dock's x/y frames the HUD around the gameplay camera, so it
 * only applies there. Lounge: the bottom-left corner the camera circle leaves
 * free. Away: bottom-left, under the goals.
 */
export const SUPPORT_SPOT = {
  chill: [12, 894, 320, 176] as Rect,
  away: [100, 870, 320, 176] as Rect,
} as const;

/**
 * Chill has no HUD layered over it, so it gets its own keep-out set. The
 * camera rect is the bounding SQUARE — the frame actually drawn is the circle
 * inscribed in it (see `cameraCircle`), and it must match `CONFIG.camera`.
 *
 * The camera is the room: an 860px circle on the left half, with everything
 * else stacked in one column to its right — name, live chat, commands — so
 * nothing competes with the face for the middle of the frame. Alerts unfurl
 * over the name for their few seconds, so chat never loses its lines to one. The moon is
 * small and tucked into the top-left corner the circle leaves free.
 */
const CHILL_BANNER: Rect = [1140, 96, 680, 160];

/** Centre line of the column right of the camera; the nameplate and chat hang off it. */
export const CHILL_COLUMN_X = 1480;

/** The lounge chat panel, from under the nameplate down to just above the command cards. */
export const CHILL_CHAT: Rect = [1160, 310, 640, 530];

/** [x, y, w, h] — `CONFIG.camera` is the same square as [x1, y1, x2, y2]; stage.test checks they agree. */
export const CHILL_CAMERA: Rect = [190, 110, 860, 860];

export const CHILL_ZONES: readonly Zone[] = [
  { label: "title stack", rect: [1140, 70, 680, 216] },
  { label: "camera (circle inscribed)", rect: CHILL_CAMERA },
  { label: "live chat", rect: CHILL_CHAT },
  { label: "alert banner", rect: CHILL_BANNER },
  { label: "guide · prompt", rect: [1100, 866, 760, 164] },
  { label: "support card (default)", rect: SUPPORT_SPOT.chill },
];

/**
 * The away scene (brb / soon / afk) has the lounge's shape without a camera:
 * the moon small in the top-left corner, the title and timer down the left
 * with the session goals under them, and on the right the same column as the
 * lounge — live chat, then the command cards. The HUD is layered on top, so
 * the column starts right of its alert banner (which ends at x1240) and below
 * the lab lane.
 */
export const AWAY_CHAT: Rect = [1250, 200, 620, 640];

/**
 * Where `!loot` lands on the away scene: the open middle between the title
 * and the chat column. The alert banner's lane runs through it, so the spot
 * picker treats the banner as ground already taken and drops above or below.
 */
export const AWAY_LOOT: Rect = [700, 160, 520, 700];

/** The command cards / rotating line under the away chat. */
const AWAY_GUIDE: Rect = [1160, 866, 740, 164];

export const AWAY_ZONES: readonly Zone[] = [
  { label: "title · timer", rect: [100, 330, 560, 330] },
  { label: "away goals", rect: [100, 700, 520, 140] },
  { label: "live chat", rect: AWAY_CHAT },
  { label: "guide · prompt", rect: AWAY_GUIDE },
  { label: "support card (default)", rect: SUPPORT_SPOT.away },
];

/** Where Boba lives on a source: the ground under him, how far he may walk, and his size. */
export interface PetSpot {
  /** Where his feet are. */
  floor: number;
  from: number;
  to: number;
  /** Where he may walk but not stop. */
  avoid?: readonly [number, number];
  /** 1 is about 210 tall. */
  scale: number;
  /** How far his zoomies take him, when that is further than he walks. */
  run?: readonly [number, number];
  /** The way up onto the chat box: where he jumps from, the left edge of the command cards, a spot on top of them, and a spot on top of the chat. */
  climb?: { launch: number; edge: number; step: { x: number; y: number }; top: { x: number; y: number } };
}

/**
 * On the HUD he walks the bottom edge, between the skill bars so he never
 * covers a flask or a skill, and stops only outside the gameplay camera
 * (x≈750–1240 since 2026-12-20). His floor is a little up from the edge
 * because the PoE scene sets its HUD source a few pixels low. In the lounge he
 * sits in the corner between the camera circle and the command cards, and on
 * the away scene he has the open middle. On both scenes he can climb the
 * command cards and then the chat box, and sit on its top-left corner, clear
 * of the nameplate.
 */
export const PET_SPOT = {
  hud: { floor: 1070, from: 500, to: 1400, avoid: [700, 1290], scale: 0.48 },
  chill: { floor: 1050, from: 996, to: 1016, scale: 0.74, run: [1000, 1840], climb: { launch: 1010, edge: 1100, step: { x: 1105, y: 866 }, top: { x: CHILL_CHAT[0] + 78, y: CHILL_CHAT[1] } } },
  away: { floor: 1036, from: 760, to: 1000, scale: 0.8, run: [520, 1080], climb: { launch: 1080, edge: 1160, step: { x: 1170, y: 866 }, top: { x: AWAY_CHAT[0] + 90, y: AWAY_CHAT[1] } } },
} as const satisfies Record<string, PetSpot>;

/**
 * `?boba=off` leaves him off this source; `?boba=from,to` moves his walk, for a
 * scene whose camera is somewhere else. Malformed values keep the default.
 */
export function petSpot(raw: string | null, where: keyof typeof PET_SPOT): PetSpot | null {
  const spot: PetSpot = PET_SPOT[where];
  if (!raw) return spot;
  if (raw.trim().toLowerCase() === "off") return null;
  const parts = raw.split(",").map((p) => p.trim());
  const [a, b] = parts.map(Number);
  if (parts.length !== 2 || parts.some((p) => p === "") || !Number.isFinite(a) || !Number.isFinite(b)) return spot;
  const x = [a!, b!].map((v) => Math.max(60, Math.min(STAGE_W - 60, Math.round(v)))).sort((p, q) => p - q);
  return { floor: spot.floor, scale: spot.scale, from: x[0]!, to: x[1]!, climb: spot.climb };
}

/** Room reserved under a moved banner's rod: three lines of copy plus the cloth's point. */
const BANNER_H = 160;
const BANNER_W_MIN = 320;

const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, Math.round(v)));

/**
 * `?banner=x,y[,w]` — where this source's alert banner unfurls, as the stage
 * position of its top-left corner. Each OBS source carries its own URL, so the
 * banner can sit somewhere different in every scene.
 *
 * Anything malformed returns null rather than a best guess: a typo in an OBS
 * URL should leave the banner in its normal lane, not pin it to 0,0.
 */
export function bannerOverride(raw: string | null, chill: boolean): Rect | null {
  if (!raw) return null;
  const parts = raw.split(",").map((p) => p.trim());
  if (parts.length < 2 || parts.length > 3 || parts.some((p) => p === "")) return null;
  const [x, y, width] = parts.map(Number);
  if (x === undefined || y === undefined || !Number.isFinite(x) || !Number.isFinite(y)) return null;
  if (width !== undefined && !Number.isFinite(width)) return null;

  const w = clamp(width ?? (chill ? CHILL_BANNER : HUD_LANES.banner)[2], BANNER_W_MIN, STAGE_W);
  // clamped so a banner can't be parked off the edge of the stage, where it
  // would play its sound and show nothing
  return [clamp(x, 0, STAGE_W - w), clamp(y, 0, STAGE_H - BANNER_H), w, BANNER_H];
}

/** The chill keep-out set, with the banner's box following a `?banner=` override. */
export function chillZones(banner: Rect | null = null): readonly Zone[] {
  if (!banner) return CHILL_ZONES;
  return CHILL_ZONES.map((z) => (z.rect === CHILL_BANNER ? { ...z, rect: banner } : z));
}

/**
 * Picture-in-picture card. On the away scene and in chill it sits mid-way
 * down the chat panel, which hides while a clip plays.
 *
 * On the HUD it hangs under the lab card, from the card's left edge to 24px
 * off the stage's right edge, at 16:9. The top leaves room for the title chip,
 * which sits ABOVE the frame. It covers the minimap and inventory while a clip
 * plays; Rawad chose the spot knowing that (2026-11-25).
 */
export const CLIP_PIP = {
  hud: [1252, 252, 644, 362] as Rect,
  away: [1250, 345, 620, 349] as Rect,
  chill: [1160, 395, 640, 360] as Rect,
} as const;

/** The moon: small on purpose, in the top-left corner, on both scenes. In
 *  chill the camera is the bright thing; on the away scene the title is, and
 *  the column belongs to chat either way. */
export const MOON = {
  // in a little from the corner: brb / soon add a countdown ring outside the energy ring
  away: { x: 150, y: 162, r: 64 },
  chill: { x: 120, y: 150, r: 64 },
} as const;

/**
 * Derive the camera circle from its bounding square. `camera` is
 * [x1, y1, x2, y2] so it can be tuned as a rect in CONFIG; the drawn frame is
 * always the inscribed circle, which is why a non-square value would look
 * wrong rather than stretched.
 */
export function cameraCircle(camera: readonly [number, number, number, number]) {
  const [x1, y1, x2, y2] = camera;
  const w = x2 - x1;
  const h = y2 - y1;
  const r = Math.min(w, h) / 2;
  return { cx: x1 + w / 2, cy: y1 + h / 2, r };
}

/**
 * Blocked rects a star may not be placed inside, per mode. A moved banner
 * replaces chill's own lane, but on an away source it is added to the HUD's:
 * the poll shares that lane and stays where it was. The HUD's support card
 * isn't one: the HUD hands the card to the away scene while that is on air.
 *
 * Chill leaves the camera out: the frame is a circle, and blocking its whole
 * bounding square would empty the corners where the sky wraps round it. The
 * scene tests the circle itself.
 */
export function keepOut(chill: boolean, banner: Rect | null = null): readonly Rect[] {
  if (chill) {
    return [
      ...chillZones(banner)
        .filter((z) => z.rect !== CHILL_CAMERA)
        .map((z) => z.rect),
      CLIP_PIP.chill,
    ];
  }
  const lanes = [
    HUD_LANES.strip,
    HUD_LANES.goals,
    HUD_LANES.notice,
    HUD_LANES.banner,
    HUD_LANES.lab,
    ...AWAY_ZONES.map((z) => z.rect),
    CLIP_PIP.away,
  ];
  return banner ? [...lanes, banner] : lanes;
}

/** Scale factor + horizontal centring for the fixed stage in a given viewport. */
export function stageTransform(vw: number, vh: number) {
  const scale = Math.min(vw / STAGE_W, vh / STAGE_H);
  return { scale, left: (vw - STAGE_W * scale) / 2 };
}

/**
 * The TikTok LIVE layout: a portrait stage of its own, nothing to do with the
 * 1920x1080 one above. Rawad's camera is on top, the hunt strip sits between it
 * and the game. Everything under the game is left to TikTok's own follower
 * goal and chat, so nothing is drawn there.
 */
export const TIKTOK_STAGE = {
  w: 1080,
  h: 1920,
  /** Camera height, from the top. */
  cam: 640,
  strip: 240,
  /** 1080 wide at 16:9. */
  game: 608,
} as const;
