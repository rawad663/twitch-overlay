/**
 * Chat badges for the lounge chat panel. The IRC `badges` tag names them
 * (`broadcaster/1,subscriber/12,premium/1`); Helix maps those names to
 * images. Pure — the fetch lives in twitch/helix.ts, the cache in useChatBadges.
 */

export type Badge = { url: string; title: string };
export type BadgeMap = Readonly<Record<string, Badge>>;

const cdn = (id: string) => `https://static-cdn.jtvnw.net/badges/v1/${id}/2`;

/**
 * The common global badges, so a source with no Twitch sign-in saved (or a
 * browser preview) still shows the ones that matter most. Helix replaces and
 * extends these when a token is there. Image ids are Twitch's own and stable.
 */
export const FALLBACK_BADGES: BadgeMap = {
  "broadcaster/1": { url: cdn("5527c58c-fb7d-422d-b71b-f309dcb85cc1"), title: "Broadcaster" },
  "moderator/1": { url: cdn("3267646d-33f0-4b17-b3df-f923a41db1d0"), title: "Moderator" },
  "vip/1": { url: cdn("b817aba4-fad8-49e2-b88a-7cc744dfa6ec"), title: "VIP" },
  "partner/1": { url: cdn("d12a2e27-16f6-41d0-ab77-b780518f00a3"), title: "Verified" },
  "premium/1": { url: cdn("bbbe0db0-a598-423e-86d0-f9fb98ca1933"), title: "Prime Gaming" },
  "subscriber/0": { url: cdn("5d9f2208-5dd8-11e7-8513-2ff4adfae661"), title: "Subscriber" },
};

/** Twitch shows a handful at most; past that the name gets pushed off the line. */
const MAX_BADGES = 4;
const KEY = /^[a-z0-9_-]{1,40}\/[A-Za-z0-9_-]{1,20}$/;

/** `broadcaster/1,subscriber/12` → ["broadcaster/1", "subscriber/12"], malformed entries dropped. */
export function badgeKeys(tag: string): string[] {
  if (!tag) return [];
  return tag
    .split(",")
    .map((b) => b.trim())
    .filter((b) => KEY.test(b))
    .slice(0, MAX_BADGES);
}

/**
 * The image for one badge. A sub badge the channel's list doesn't have (no
 * token yet, or a tenure step it never uploaded) falls back to the channel's
 * base sub badge, then Twitch's default star — a subscriber should never lose
 * the badge entirely.
 */
export function badgeFor(map: BadgeMap, key: string): Badge | null {
  const hit = map[key] ?? FALLBACK_BADGES[key];
  if (hit) return hit;
  if (key.startsWith("subscriber/")) return map["subscriber/0"] ?? FALLBACK_BADGES["subscriber/0"] ?? null;
  return null;
}
