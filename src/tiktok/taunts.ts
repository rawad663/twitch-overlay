/** Everything Gloomhorn says. `{n}` is a viewer's name. Short: a line has to be read in about two seconds. */
export type Act =
  | "tongue"
  | "hide"
  | "corner"
  | "lick"
  | "wiggle"
  | "perch"
  | "sign"
  | "laugh"
  | "dance"
  | "nap"
  | "callout"
  | "dodge";

export const LINES: Record<Act, readonly string[]> = {
  tongue: ["Nyah nyah nyah!", "Pfffffft!", "Can't touch this.", "You missed. Oh wait, you didn't try."],
  hide: ["BOO!", "Miss me?", "Did you blink?"],
  corner: ["Psst. Over here.", "You can't see me.", "Is it gone yet?"],
  lick: ["Mmm. Tastes like fear.", "Your screen is dirty.", "Hello in there!"],
  wiggle: ["Big target. Still no hits.", "Aim here, genius.", "Even you can't miss this."],
  perch: ["This guy? Really?", "He dies a lot, you know.", "I could do his job."],
  sign: [],
  laugh: ["HA HA HA!", "Is that all of you?", "I've fought scarier loot filters."],
  dance: ["This is my stream now.", "Victory dance. Too early?", "Go on, keep scrolling."],
  nap: ["Zzz... wake me when someone's brave."],
  callout: ["{n}? Never heard of you.", "Oh no. Not {n}.", "{n} just got here. {n} looks slow.", "Hey {n}! Nyah!", "{n}, you throw like a zombie.", "I bet {n} just watches."],
  dodge: ["Too slow, {n}!", "Nope!", "Swing and a miss, {n}."],
};

export const SIGNS: readonly string[] = ["FREE HUGS", "BE RIGHT BACK (NO)", "I EAT ARROWS", "COWARDS →", "YOU + ME = FIGHT"];

export const HURT: readonly string[] = ["OW! {n}!", "Rude, {n}.", "That was my good horn!", "Okay, who gave {n} arrows?", "I felt that."];
export const HURT_CRIT: readonly string[] = ["MY FACE!", "{n}, we can talk!", "I want my mum!"];
export const FOUND: readonly string[] = ["How did you find me?!", "I was HIDING, {n}!"];
export const WOKEN: readonly string[] = ["I WAS ASLEEP, {n}!"];
export const MOONSTRUCK: readonly string[] = ["Why is the moon looking at me?", "Uh oh. Full moon."];

export const LOOT: readonly string[] = ["Terrible Boots", "Mirror (fake)", "Wet Sock", "Cursed Spoon", "Slightly Good Ring", "Left Glove", "Unidentified Soup", "Rusty Hope", "Empty Flask"];
