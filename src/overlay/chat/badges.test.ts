import { describe, expect, it } from "vitest";
import { FALLBACK_BADGES, badgeFor, badgeKeys } from "./badges";
import { parse } from "./parse";

describe("badgeKeys", () => {
  it("reads the IRC badges tag in order", () => {
    expect(badgeKeys("broadcaster/1,subscriber/12,premium/1")).toEqual(["broadcaster/1", "subscriber/12", "premium/1"]);
  });

  it("drops anything malformed and caps the count", () => {
    expect(badgeKeys("")).toEqual([]);
    expect(badgeKeys("vip/1,../x,nope,a/b/c")).toEqual(["vip/1"]);
    expect(badgeKeys("a/1,b/1,c/1,d/1,e/1")).toHaveLength(4);
  });

  it("comes through parse()", () => {
    const m = parse("@badges=moderator/1,subscriber/6;display-name=Wick :wick!w@w.tmi.twitch.tv PRIVMSG #rawad663 :hi");
    expect(m).toMatchObject({ kind: "chat", badges: ["moderator/1", "subscriber/6"] });
  });
});

describe("badgeFor", () => {
  const channel = { "subscriber/0": { url: "https://x/sub0", title: "Wanderer" } };

  it("prefers the fetched set, then the built-in globals", () => {
    expect(badgeFor(channel, "subscriber/0")!.title).toBe("Wanderer");
    expect(badgeFor({}, "broadcaster/1")).toBe(FALLBACK_BADGES["broadcaster/1"]);
  });

  it("never leaves a subscriber bare", () => {
    expect(badgeFor(channel, "subscriber/24")!.title).toBe("Wanderer");
    expect(badgeFor({}, "subscriber/24")).toBe(FALLBACK_BADGES["subscriber/0"]);
  });

  it("shows nothing for a badge it can't find", () => {
    expect(badgeFor({}, "hype-train/2")).toBeNull();
  });
});
