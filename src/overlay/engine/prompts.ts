/**
 * Rotating prompts. These are author-controlled HTML — the <b> tags are ours,
 * and no chat text ever reaches them.
 *
 * Every line that names a command names one of the few chat actually uses
 * (!rain, !balloons, !fate, !clip, plus !wave on the scenes). The rest still
 * work; they just don't get screen time.
 */

/** How long each rotating line stays up. */
export const PROMPT_MS = 9000;

/**
 * On the lounge and away scenes the command cards are the main event: these
 * lines get one pass between showings, then the cards come back
 * (scene.showGuide). Each says something the cards can't — a count, a theme,
 * what subs get.
 */
export const SCENE_PROMPTS = [
  "Type <b>!rain 30</b> — choose how many orbs fall",
  "Type <b>!balloons cozy 40</b> — pick a theme and a count",
  "Subs: <b>!clip</b> shows everyone the best stream moments",
];

/** With clips off in the dock or an empty library, !clip would only ever say no — so it isn't advertised. */
export function scenePrompts(clipsOn: boolean) {
  return clipsOn ? SCENE_PROMPTS : SCENE_PROMPTS.filter((p) => !p.includes("!clip"));
}

export const SCENE_COMMANDS = [
  { c: "!rain", d: "Divine orbs fall · add a number" },
  { c: "!balloons", d: "Float a bunch up · add a theme" },
  { c: "!fate", d: "Ask the moon a question" },
  { c: "!clip", d: "Play a stream highlight" },
  { c: "!wave", d: "Send a comet across the sky" },
];

/**
 * The HUD strip's line during gameplay. Only commands that do something over
 * the game — !wave is scenes-only, so it never shows here.
 */
export const HUD_TIPS = [
  "Type <b>!rain 30</b> — divine orbs from the sky",
  "Type <b>!balloons</b> — float a bunch up",
  "Type <b>!fate</b> — ask the moon",
];

/** Shown in place of the rotation once chat has gone quiet for a while. */
export const QUIET_TIP = "The moon awaits — type <b>!fate</b>";

export function sceneCommands(clipsOn: boolean) {
  return clipsOn ? SCENE_COMMANDS : SCENE_COMMANDS.filter((c) => c.c !== "!clip");
}
