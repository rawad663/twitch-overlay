/** Everything Evil Boba and Boba say. `{n}` is a viewer's name. Short: a line has to be read in about two seconds. */
export type Act =
  | "tongue"
  | "hide"
  | "corner"
  /** Evil Boba only: creeping about, plotting, and eating the camera frame. */
  | "sneak"
  | "scheme"
  | "chew"
  | "wiggle"
  | "perch"
  | "sign"
  | "laugh"
  | "dance"
  | "nap"
  | "callout"
  | "dodge"
  /** Boba only: a wave, peekaboo, a tune, a firefly, and a pearl chat throws him. */
  | "wave"
  | "peekaboo"
  | "hum"
  | "firefly"
  | "eat"
  /** Boba turning evil, and Evil Boba turning back. */
  | "turn"
  | "cured";

export const LINES: Record<Act, readonly string[]> = {
  tongue: ["Nyah nyah nyah!", "Pfffffft!", "Can't touch this.", "You missed. Oh wait, you didn't try."],
  hide: ["BOO!", "Miss me?", "Did you blink?"],
  corner: ["Psst. Over here.", "You can't see me.", "Is it gone yet?"],
  sneak: ["What? I was just standing here.", "You saw nothing.", "Keep watching the game."],
  scheme: ["Heh heh heh.", "I have a plan.", "He won't see it coming."],
  chew: ["Nom nom. Nice camera.", "Needs salt.", "He won't miss this bit."],
  wiggle: ["Big target. Still no hits.", "Aim here, genius.", "Even you can't miss this."],
  perch: ["This guy? Really?", "He dies a lot, you know.", "I could do his job."],
  sign: [],
  laugh: ["HA HA HA!", "Is that all of you?", "I've fought scarier loot filters."],
  dance: ["This is my stream now.", "Victory dance. Too early?", "Go on, keep scrolling."],
  nap: ["Zzz... wake me when someone's brave."],
  callout: ["{n}? Never heard of you.", "Oh no. Not {n}.", "{n} just got here. {n} looks slow.", "Hey {n}! Nyah!", "{n}, you throw like a zombie.", "I bet {n} just watches."],
  dodge: ["Too slow, {n}!", "Nope!", "Swing and a miss, {n}."],
  wave: ["Hi friends!", "You look nice today.", "I'm Boba!"],
  peekaboo: ["Peekaboo!", "I see you!"],
  hum: ["La la laaa...", "Hm hm hmmm..."],
  firefly: ["A friend!", "It likes me!"],
  eat: [],
  turn: ["I'M BAAACK!", "Goodbye, sweet Boba.", "Did you miss me? You should."],
  cured: ["Huh? What did I do?", "Oh no. Was I evil again?", "I had the worst dream."],
};

/** What the good twin says instead. He likes everybody. */
export const KIND: Partial<Record<Act, readonly string[]>> = {
  callout: ["Hi {n}!", "{n}! You came!", "Yay, it's {n}!", "{n} is my new best friend."],
  eat: ["Yum! Thanks, {n}!", "A pearl from {n}!", "{n}, you're the best."],
  perch: ["This is my buddy.", "He's doing his best.", "Hi, big guy!"],
  laugh: ["Hee hee!", "That tickles!"],
  dance: ["Boba dance!", "Wiggle wiggle!"],
  nap: ["Zzz... tapioca... zzz"],
};
export const KIND_SIGNS: readonly string[] = ["HI CHAT", "FREE HUGS", "DRINK WATER", "YOU ARE GREAT"];
export const FEELING_ODD: readonly string[] = ["The moon looks big tonight...", "My tummy feels weird."];

export const SIGNS: readonly string[] = ["NO HUGS", "BE RIGHT BACK (NO)", "I EAT ARROWS", "COWARDS →", "YOU + ME = FIGHT"];

export const HURT: readonly string[] = ["OW! {n}!", "Rude, {n}.", "Not the whipped cream!", "Okay, who gave {n} arrows?", "I felt that."];
export const HURT_CRIT: readonly string[] = ["MY FACE!", "{n}, we can talk!", "I want my mum!"];
export const FOUND: readonly string[] = ["How did you find me?!", "I was HIDING, {n}!"];
export const WOKEN: readonly string[] = ["I WAS ASLEEP, {n}!"];

export const LOOT: readonly string[] = ["Terrible Boots", "Mirror (fake)", "Wet Sock", "Cursed Spoon", "Slightly Good Ring", "Left Glove", "Unidentified Soup", "Rusty Hope", "Empty Flask"];
