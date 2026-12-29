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
  /** Asking for a follow or a share, and what he does when he gets one. */
  | "ask"
  | "react"
  /** A gift of 50 coins or more. The strip becomes a thank-you while he does it. */
  | "gift"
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
  ask: [],
  react: [],
  gift: [],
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
export type Ask = "follow" | "share";
type Twin = "evil" | "good";
/**
 * Rare, and never for gifts or likes: TikTok counts that as begging. The evil
 * one dares you not to; the good one just asks.
 */
export const ASKS: Record<Twin, Record<Ask, readonly string[]>> = {
  evil: {
    follow: ["Don't follow. See if I care.", "Following is for the brave. So not you.", "If you follow, he wins. Don't."],
    share: ["Don't you dare share this.", "Tell no one what you saw here.", "Keep this LIVE a secret. Please."],
  },
  good: {
    follow: ["Follow and I get a new star!", "Want a star up there? Follow!", "Followers get a spot in the sky."],
    share: ["Bring a friend? I'll share my pearls.", "Share the LIVE so I can meet more friends!", "More friends, more fun. Share?"],
  },
};
export const ASK_SIGNS: Record<Twin, Record<Ask, readonly string[]>> = {
  evil: { follow: ["DO NOT FOLLOW", "FOLLOWERS: TOO MANY"], share: ["TELL NO ONE", "SHARING IS BANNED"] },
  good: { follow: ["FOLLOW = A STAR", "BE MY STAR?"], share: ["BRING A FRIEND", "SHARE = MORE FRIENDS"] },
};
export const THANKS: Record<Twin, Record<Ask, readonly string[]>> = {
  evil: { follow: ["Ugh. {n} followed.", "{n}, I said DON'T.", "Great. Another star. Thanks, {n}."], share: ["{n} told everyone!", "{n}, you snitch!"] },
  good: { follow: ["{n} is a star now!", "Yay! Thank you, {n}!", "Look up, {n}! That one's you."], share: ["{n} is bringing friends!", "Thank you, {n}!"] },
};
/** What he says and what the strip says for a gift of 50 coins or more, and for one of 500 or more. Thanks only: never a word that asks for one. */
export const GIFTS: Record<Twin, Record<"medium" | "big", { says: readonly string[]; title: string; under: readonly string[] }>> = {
  evil: {
    medium: { says: ["MY HEAD!", "Who throws THAT?!", "I saw stars. Real ones."], title: "THANK YOU, {n}!", under: ["He hated every second of it.", "That one left a dent."] },
    big: { says: ["I'm me again! {n} did it!", "{n}! You saved me!"], title: "{n} SAVED BOBA!", under: ["Thank you! All the evil, gone.", "Thank you! He never stood a chance."] },
  },
  good: {
    medium: { says: ["It's bigger than me!", "I'm never letting go!", "Best pearl EVER!"], title: "THANK YOU, {n}!", under: ["Boba is hugging it to sleep.", "Biggest pearl he has ever seen."] },
    big: { says: ["I'm KING BOBA!", "All hail {n}!"], title: "THANK YOU, {n}!", under: ["Boba will never forget this.", "You just crowned a king."] },
  },
};
export const KIND_SIGNS: readonly string[] = ["HI CHAT", "FREE HUGS", "DRINK WATER", "YOU ARE GREAT"];
export const FEELING_ODD: readonly string[] = ["The moon looks big tonight...", "My tummy feels weird."];

export const SIGNS: readonly string[] = ["NO HUGS", "BE RIGHT BACK (NO)", "I EAT ARROWS", "COWARDS →", "YOU + ME = FIGHT"];

export const HURT: readonly string[] = ["OW! {n}!", "Rude, {n}.", "Not the whipped cream!", "Okay, who gave {n} arrows?", "I felt that."];
export const HURT_CRIT: readonly string[] = ["MY FACE!", "{n}, we can talk!", "I want my mum!"];
export const FOUND: readonly string[] = ["How did you find me?!", "I was HIDING, {n}!"];
export const WOKEN: readonly string[] = ["I WAS ASLEEP, {n}!"];


