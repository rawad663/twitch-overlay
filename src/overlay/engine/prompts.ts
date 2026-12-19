/**
 * Rotating prompts. These are author-controlled HTML — the <b> tags are ours,
 * and no chat text ever reaches them.
 *
 * Every line that names a command names one of the few chat actually uses
 * (!rain, !balloons, !fate, plus !wave in the lounge). The rest still work;
 * they just don't get screen time.
 */

export const AWAY_PROMPTS = [
  "Type <b>!fate</b> — the moon still answers",
  "Type <b>!rain 30</b> — divine orbs fall from the sky",
  "Every chatter becomes a <b>star</b> up there",
  "Type <b>!balloons</b> — a whole bunch floats up",
  "Keep talking and the <b>moon rises</b>",
  "Send an <b>emoji</b> — it floats up like a balloon",
  "Follow to put your name in the <b>sky</b>",
  "<b>!fate</b> works even while I'm gone",
  "Type <b>!balloons spooky 40</b> — pick a theme and a count",
];

export const SOON_PROMPTS = [
  "Type <b>!fate</b> — the moon answers before we even start",
  "Type <b>!rain 30</b> — divine orbs fall from the sky",
  "Every chatter becomes a <b>star</b> up there",
  "Send an <b>emoji</b> — it floats up like a balloon",
  "Type <b>!balloons</b> — a whole bunch floats up",
  "Follow now and your name is already in the <b>sky</b>",
  "Talk — the moon is listening <b>right now</b>",
  "Light it up before we <b>drop</b>",
];

/** How long each rotating line stays up. */
export const PROMPT_MS = 9000;

/**
 * In chill the command cards are the main event: these lines get one pass
 * between showings, then the cards come back (scene.showGuide). Each says
 * something the cards can't — a count, a theme, who gets clips, emoji.
 */
export const CHILL_PROMPTS = [
  "Type <b>!rain 30</b> — choose how many orbs fall",
  "Type <b>!balloons cozy 40</b> — pick a theme and a count",
  "Type <b>!clip</b> — play a stream highlight · subs: 1 min cooldown",
  "Send an <b>emoji</b> — it floats up like a balloon",
];

/** With clips off in the dock or an empty library, !clip would only ever say no — so it isn't advertised. */
export function chillPrompts(clipsOn: boolean) {
  return clipsOn ? CHILL_PROMPTS : CHILL_PROMPTS.filter((p) => !p.includes("!clip"));
}

export const CHILL_COMMANDS = [
  { c: "!rain", d: "Divine orbs fall · add a number" },
  { c: "!balloons", d: "Float a bunch up · add a theme" },
  { c: "!fate", d: "Ask the moon a question" },
  { c: "!clip", d: "Play a stream highlight" },
  { c: "!wave", d: "Send a comet across the sky" },
];

/**
 * The HUD strip's line during gameplay. Only commands that do something over
 * the game — !wave is lounge-only, so it never shows here.
 */
export const HUD_TIPS = [
  "Type <b>!rain 30</b> — divine orbs from the sky",
  "Type <b>!balloons</b> — float a bunch up",
  "Type <b>!fate</b> — ask the moon",
];

/** Shown in place of the rotation once chat has gone quiet for a while. */
export const QUIET_TIP = "The moon awaits — type <b>!fate</b>";

export function chillCommands(clipsOn: boolean) {
  return clipsOn ? CHILL_COMMANDS : CHILL_COMMANDS.filter((c) => c.c !== "!clip");
}

export function promptsFor(mode: string, chill: boolean, clipsOn = true) {
  return chill ? chillPrompts(clipsOn) : mode === "soon" ? SOON_PROMPTS : AWAY_PROMPTS;
}
