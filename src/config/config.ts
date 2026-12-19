import type { Settings, TallyDef } from "@/bus/types";

/**
 * Product defaults. Edit these for channel / cooldowns / copy — everything
 * else in `src/` is the product itself.
 *
 * Anything the admin dock can change also appears in `Settings`; saved dock
 * settings win over these and over URL params.
 */
export const CONFIG = {
  channel: "rawad663",

  /** messages in a 60s window that count as a full moon */
  fullMoonMessages: 25,
  /** seconds a viewer must wait between !fate / !fatepoe rolls */
  fateCooldown: 120,
  pollSeconds: 60,

  /** public app id only — never a secret. Overridden by ?client_id= */
  clientId: "",

  /** bits at or above this get the loud treatment */
  bigCheer: 1000,
  /** ms between banners */
  alertGap: 650,
  queueCap: 10,

  volume: 0.5,
  brbMinutes: 15,

  maxStars: 120,
  starLabels: 8,
  constellation: 6,

  /** away-scene session goals (not the HUD's lifetime milestones) */
  goalFollows: 10,
  goalSubs: 3,
  goalMessages: 100,

  /**
   * Bounding SQUARE of the chill camera frame, [x1, y1, x2, y2]. The frame
   * drawn is the circle inscribed in it — see `cameraCircle` in design/stage.
   * Moving it means moving CHILL_CAMERA there too, and the OBS camera source.
   */
  camera: [190, 110, 1050, 970] as [number, number, number, number],
  chillName: "Rawad663",
  /** lines the lounge chat panel keeps; about thirteen fit, the rest fade off the top */
  chatLines: 18,
  /** logins whose lines stay out of the lounge chat panel (lowercase) */
  chatHide: ["streamelements", "nightbot", "streamlabs", "moobot", "fossabot", "wizebot", "soundalerts"],
  chillTagline: "Just chatting · chill stream",
  chillTopics: [
    "Path of Exile · maps & mayhem",
    "Chat runs the vibe tonight",
    "Ask me anything — !fate decides",
    "Build talk · loot talk · life talk",
    "Stick around, it gets weirder",
  ],
  topicSeconds: 12,

  /** seconds one viewer waits between !heart blooms. !wave has none: comets are capped at six on screen */
  heartCooldown: 45,
  moonCooldown: 180,
  /** seconds between any two !clip plays */
  clipCooldown: 120,
  /** seconds one viewer must wait between !clip requests */
  clipUserCooldown: 900,
  /** the same for subs, who can also use it over gameplay; mods and Rawad have no clip cooldowns at all */
  clipSubCooldown: 60,
  /** rolling hour cap across the whole chat */
  clipHourlyCap: 8,
  /** hide-timer ceiling so a bad Helix duration can't strand the card */
  clipMaxSeconds: 60,
  /** extra seconds after the clip's duration before the card leaves */
  clipPadSeconds: 1,
  /** messages-worth of energy one !moon is worth */
  moonNudge: 3,
  /** glyphs from one PRIVMSG; extras are dropped */
  balloonPerMessage: 8,
  /** oldest balloons fall off once the field is this full — never below balloonsMaxCount,
   *  or a full `!balloons 100` would push out its own first balloons */
  balloonMax: 100,
  /** particle lifetime in frames (~60fps, so 130–190 ≈ 2–3s) */
  balloonMinLife: 130,
  balloonMaxLife: 190,
  /** balloons in a bare `!balloons`; `!balloons <n>` asks for n, clamped to balloonsMaxCount.
   *  No cooldown on purpose — balloonMax is what keeps a spamming chat off the game. */
  balloonsDefault: 50,
  balloonsMaxCount: 100,
  /** frames one !balloons burst spreads its start over (~60fps), so it floats up rather than as a wall */
  balloonsSpreadFrames: 75,
  /** divine orbs in a bare `!rain`; `!rain <n>` asks for n, clamped to rainMaxCount */
  rainDefault: 50,
  rainMaxCount: 100,
  /** oldest orbs fall off early once this many are on screen — never below
   *  rainMaxCount, or a full storm would cut itself short. No cooldown, same
   *  call as !balloons — this is what keeps a spamming chat off the game. */
  rainOnScreen: 100,
  /** frames one storm spreads its orbs' start over (~60fps), so it rains rather than drops a wall */
  rainSpreadFrames: 75,
  /** seconds one viewer waits between !loot drops */
  lootCooldown: 90,
  /** seconds between any two !loot drops */
  lootChatCooldown: 4,
  /** drops on screen at once; a new drop pushes the oldest out early and
   *  folds the one before it down to its ground label */
  lootMax: 3,
  /** how long a drop stays, in seconds — rares and uniques have mods to read,
   *  and a mirror lingers longest */
  lootSeconds: 8,
  lootRareSeconds: 12,
  lootMirrorSeconds: 14,
  /** how long the full command list leads before collapsing to one line */
  guideSeconds: 15,

  /** HUD lifetime milestone targets */
  milestoneFollows: 1300,
  milestoneSubs: 50,
  showMilestones: true,
  totalsPollSeconds: 60,
};

export type Config = typeof CONFIG;

export const DEFAULT_TALLY_DEFS: TallyDef[] = [
  { key: "maps", label: "Maps" },
  { key: "deaths", label: "Deaths" },
  { key: "mirrors", label: "Mirrors" },
];

export const DEFAULT_SETTINGS: Settings = {
  labSummary: "",
  labDate: "",
  labTitle: "",
  labKind: "",
  volume: CONFIG.volume,
  muted: false,
  goalFollows: CONFIG.goalFollows,
  goalSubs: CONFIG.goalSubs,
  goalMessages: CONFIG.goalMessages,
  milestoneFollows: CONFIG.milestoneFollows,
  milestoneSubs: CONFIG.milestoneSubs,
  showMilestones: CONFIG.showMilestones,
  brbMinutes: CONFIG.brbMinutes,
  fullMoonMessages: CONFIG.fullMoonMessages,
  bigCheer: CONFIG.bigCheer,
  tallyDefs: DEFAULT_TALLY_DEFS,
  afkReason: "",
  clipsEnabled: true,
};
