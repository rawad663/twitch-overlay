import { beforeEach, describe, expect, it, vi } from "vitest";
import { handle, type ChatDeps } from "./handle";
import { parse } from "./parse";
import { CONFIG } from "@/config/config";

function makeDeps(over: Partial<ChatDeps> = {}): ChatDeps {
  const seen = new Set<string>();
  return {
    chill: false,
    where: "hud",
    handsOff: () => false,
    ping: vi.fn(),
    star: vi.fn(),
    vibe: vi.fn(),
    balloons: vi.fn(),
    balloonBurst: vi.fn(),
    rain: vi.fn(),
    alerts: {
      welcome: vi.fn(),
      sub: vi.fn(),
      gift: vi.fn(),
      massGift: vi.fn(),
      raid: vi.fn(),
      cheer: vi.fn(),
    },
    scene: {
      wave: vi.fn(),
      bloom: vi.fn(),
      brb: vi.fn(),
      soon: vi.fn(),
      afk: vi.fn(),
      back: vi.fn(),
    },
    fate: vi.fn(),
    fatePoe: vi.fn(),
    say: vi.fn(),
    testAlert: vi.fn(),
    tally: {
      resolve: (w: string) => (["maps", "map"].includes(w) ? "maps" : null),
      bump: vi.fn(),
      set: vi.fn(),
    },
    poll: { open: vi.fn(), close: vi.fn(), isOpen: () => false, vote: vi.fn() },
    firstMessage: (l: string) => {
      if (seen.has(l)) return false;
      seen.add(l);
      return true;
    },
    cooldown: () => 0,
    cooldownLeft: () => 0,
    loot: vi.fn(() => ({ rarity: "normal" as const, name: "Rusted Sword" })),
    moonHeadroom: () => 99,
    clip: vi.fn(),
    lab: vi.fn(() => ({ cmd: "lab", ok: true, text: "replying in chat" })),
    shoutout: vi.fn(() => ({ cmd: "so", ok: true, text: "shoutout" })),
    ...over,
  };
}

const chat = (msg: string, { mod = false, sub = false, login = "wick", bits = 0 } = {}) =>
  parse(
    `@badges=${[mod && "moderator/1", sub && "subscriber/3"].filter(Boolean).join(",")};display-name=${login};mod=${mod ? 1 : 0}${bits ? `;bits=${bits}` : ""} :${login}!x@x.tmi.twitch.tv PRIVMSG #rawad663 :${msg}`,
  )!;

describe("handle — every message", () => {
  let d: ChatDeps;
  beforeEach(() => {
    d = makeDeps();
  });

  it("feeds the moon, the sky and the vibe", () => {
    handle(chat("just talking"), d);
    expect(d.ping).toHaveBeenCalled();
    expect(d.star).toHaveBeenCalledWith("wick", "wick");
    expect(d.vibe).toHaveBeenCalledWith("just talking");
  });

  it("floats unicode emoji as balloons", () => {
    handle(chat("nice 🔥"), d);
    expect(d.balloons).toHaveBeenCalledWith([{ kind: "emoji", text: "🔥" }]);
  });

  it("does not spawn balloons for plain text", () => {
    handle(chat("just talking"), d);
    expect(d.balloons).not.toHaveBeenCalled();
  });

  it("welcomes a login only on its first message", () => {
    handle(chat("hi"), d);
    handle(chat("again"), d);
    expect(d.alerts.welcome).toHaveBeenCalledTimes(1);
  });

  it("never welcomes the broadcaster", () => {
    handle(chat("hi", { login: CONFIG.channel }), d);
    expect(d.alerts.welcome).not.toHaveBeenCalled();
  });

  it("fires a cheer when the message carries bits", () => {
    handle(chat("cheer250", { bits: 250 }), d);
    expect(d.alerts.cheer).toHaveBeenCalledWith("wick", 250);
  });
});

describe("handle — open to everyone", () => {
  it("lets a non-mod roll !fate", () => {
    const d = makeDeps();
    handle(chat("!fate"), d);
    expect(d.fate).toHaveBeenCalledWith("wick");
    expect(d.fatePoe).not.toHaveBeenCalled();
  });

  it("lets a non-mod roll !fatepoe", () => {
    const d = makeDeps();
    handle(chat("!fatepoe"), d);
    expect(d.fatePoe).toHaveBeenCalledWith("wick");
    expect(d.fate).not.toHaveBeenCalled();
  });

  it("lets a NON-MOD use the chill commands", () => {
    const d = makeDeps({ chill: true, where: "chill" });
    handle(chat("!wave"), d);
    handle(chat("!heart"), d);
    expect(d.scene.wave).toHaveBeenCalledWith("wick");
    expect(d.scene.bloom).toHaveBeenCalledWith("wick");
  });

  it("ignores the sky commands over gameplay", () => {
    const d = makeDeps({ chill: false });
    handle(chat("!wave"), d);
    expect(d.scene.wave).not.toHaveBeenCalled();
  });

  it("runs the sky commands on the away scene too", () => {
    const d = makeDeps({ chill: false, where: "away" });
    handle(chat("!wave"), d);
    handle(chat("!heart"), d);
    expect(d.scene.wave).toHaveBeenCalledWith("wick");
    expect(d.scene.bloom).toHaveBeenCalledWith("wick");
  });

  it("stops !moon one short of a full moon", () => {
    const d = makeDeps({ chill: true, where: "chill", moonHeadroom: () => 1 });
    handle(chat("!moon"), d);
    // CONFIG.moonNudge is 3, but only 1 of headroom was available
    expect(d.ping).toHaveBeenCalledTimes(2); // 1 for the message + 1 nudge
  });

  it("honours the per-viewer cooldown on !heart", () => {
    const d = makeDeps({ chill: true, where: "chill", cooldown: () => 5000 });
    handle(chat("!heart"), d);
    expect(d.scene.bloom).not.toHaveBeenCalled();
  });

  it("never cools !wave down — comets are capped on screen instead", () => {
    const d = makeDeps({ chill: true, where: "chill", cooldown: () => 5000 });
    handle(chat("!wave"), d);
    handle(chat("!wave"), d);
    expect(d.scene.wave).toHaveBeenCalledTimes(2);
  });

  it("lets a non-mod request !clip", () => {
    const d = makeDeps();
    handle(chat("!clip"), d);
    expect(d.clip).toHaveBeenCalledWith("wick", "wick", "viewer", "");
  });

  it("tells !clip when the sender is a mod", () => {
    const d = makeDeps();
    handle(chat("!clip", { mod: true }), d);
    expect(d.clip).toHaveBeenCalledWith("wick", "wick", "mod", "");
  });

  it("tells !clip when the sender is a sub, founders included", () => {
    const d = makeDeps();
    handle(chat("!clip", { sub: true }), d);
    expect(d.clip).toHaveBeenCalledWith("wick", "wick", "sub", "");
    const founder = parse("@badges=founder/0;display-name=wick;mod=0 :wick!x@x.tmi.twitch.tv PRIVMSG #rawad663 :!clip")!;
    handle(founder, d);
    expect(d.clip).toHaveBeenLastCalledWith("wick", "wick", "sub", "");
  });

  it("ranks a subbed mod as a mod for !clip", () => {
    const d = makeDeps();
    handle(chat("!clip", { mod: true, sub: true }), d);
    expect(d.clip).toHaveBeenCalledWith("wick", "wick", "mod", "");
  });

  it("counts a poll vote once per login", () => {
    const d = makeDeps({
      poll: { open: vi.fn(), close: vi.fn(), isOpen: () => true, vote: vi.fn() },
    });
    handle(chat("!1"), d);
    handle(chat("!2"), d);
    expect(d.poll.vote).toHaveBeenNthCalledWith(1, "wick", "a");
    expect(d.poll.vote).toHaveBeenNthCalledWith(2, "wick", "b");
  });
});

/** The real ledger's behaviour, so the two-gate ordering is actually exercised. */
function ledger() {
  const at = new Map<string, number>();
  let now = 0;
  const left = (n: string, l: string, s: number) => {
    const last = at.get(`${n}:${l}`);
    return last === undefined ? 0 : Math.max(0, s * 1000 - (now - last));
  };
  return {
    advance: (ms: number) => void (now += ms),
    cooldownLeft: left,
    cooldown: (n: string, l: string, s: number) => {
      const x = left(n, l, s);
      if (!x) at.set(`${n}:${l}`, now);
      return x;
    },
  };
}

describe("handle — !balloons and !loot", () => {
  it("floats a themed burst for anyone on the HUD", () => {
    const d = makeDeps();
    const o = handle(chat("!balloons spooky"), d);
    expect(o).toMatchObject({ ok: true, text: `${CONFIG.balloonsDefault} spooky balloons` });
    const glyphs = vi.mocked(d.balloonBurst).mock.calls[0]![0];
    expect(glyphs).toHaveLength(CONFIG.balloonsDefault);
  });

  it("floats the asked count, with or without a theme, capped", () => {
    const d = makeDeps();
    expect(handle(chat("!balloons 30"), d)).toMatchObject({ ok: true, text: expect.stringMatching(/^30 \w+ balloons$/) });
    expect(handle(chat("!balloons spooky 12"), d)).toMatchObject({ ok: true, text: "12 spooky balloons" });
    expect(handle(chat("!balloons 1 spooky"), d)).toMatchObject({ ok: true, text: "1 spooky balloon" });
    handle(chat("!balloons 9999"), d);
    const sizes = vi.mocked(d.balloonBurst).mock.calls.map((c) => c[0].length);
    expect(sizes).toEqual([30, 12, 1, CONFIG.balloonsMaxCount]);
  });

  it("takes !balloon as well", () => {
    const d = makeDeps();
    handle(chat("!balloon"), d);
    expect(d.balloonBurst).toHaveBeenCalledTimes(1);
  });

  it("floats in the lounge too", () => {
    const d = makeDeps({ chill: true, where: "chill" });
    handle(chat("!balloons"), d);
    expect(d.balloonBurst).toHaveBeenCalledTimes(1);
  });

  it("floats and drops on an away source too — it may have no HUD over it", () => {
    const d = makeDeps({ chill: false, where: "away" });
    handle(chat("!balloons"), d);
    handle(chat("!loot"), d);
    expect(d.balloonBurst).toHaveBeenCalledTimes(1);
    expect(d.loot).toHaveBeenCalledWith("wick");
  });

  it("stands the HUD back while an away scene draws them under it", () => {
    const d = makeDeps({ handsOff: () => true });
    for (const line of ["!balloons", "!rain", "!loot"]) {
      expect(handle(chat(line), d)).toMatchObject({ ok: true, text: expect.stringMatching(/away scene/) });
    }
    handle(chat("nice 🎉"), d);
    expect(d.balloonBurst).not.toHaveBeenCalled();
    expect(d.rain).not.toHaveBeenCalled();
    expect(d.loot).not.toHaveBeenCalled();
    expect(d.balloons).not.toHaveBeenCalled();
    expect(handle(chat("!fate"), d)).toMatchObject({ ok: true, text: expect.stringMatching(/away scene shows the banner/) });
  });

  it("rains the default count on a bare !rain, and the asked count otherwise", () => {
    const d = makeDeps();
    expect(handle(chat("!rain"), d)).toMatchObject({ ok: true, text: `${CONFIG.rainDefault} divine orbs` });
    handle(chat("!rain 7"), d);
    handle(chat("!rain 9999"), d);
    expect(vi.mocked(d.rain).mock.calls.map((c) => c[0])).toEqual([CONFIG.rainDefault, 7, CONFIG.rainMaxCount]);
  });

  it("rains in the lounge and on an away source", () => {
    const lounge = makeDeps({ chill: true, where: "chill" });
    handle(chat("!rain"), lounge);
    expect(lounge.rain).toHaveBeenCalledTimes(1);

    const away = makeDeps({ chill: false, where: "away" });
    expect(handle(chat("!rain"), away)).toMatchObject({ ok: true, text: `${CONFIG.rainDefault} divine orbs` });
    expect(away.rain).toHaveBeenCalledTimes(1);
  });

  it("drops loot on the HUD and the away scene, not the lounge", () => {
    const hud = makeDeps();
    expect(handle(chat("!loot"), hud)).toMatchObject({ ok: true, text: "dropped normal: Rusted Sword" });
    expect(hud.loot).toHaveBeenCalledWith("wick");

    const lounge = makeDeps({ chill: true, where: "chill" });
    expect(handle(chat("!loot"), lounge)).toMatchObject({ ok: false });
    expect(lounge.loot).not.toHaveBeenCalled();
  });

  it("holds one viewer to their own cooldown", () => {
    const l = ledger();
    const d = makeDeps({ cooldown: l.cooldown, cooldownLeft: l.cooldownLeft });
    handle(chat("!loot"), d);
    l.advance(CONFIG.lootChatCooldown * 1000);
    const o = handle(chat("!loot"), d);
    expect(o).toMatchObject({ ok: false, leftMs: (CONFIG.lootCooldown - CONFIG.lootChatCooldown) * 1000 });
    expect(d.loot).toHaveBeenCalledTimes(1);
  });

  it("a chat-wide hold does not cost the viewer their own cooldown", () => {
    const l = ledger();
    const d = makeDeps({ cooldown: l.cooldown, cooldownLeft: l.cooldownLeft });
    handle(chat("!loot", { login: "first" }), d);

    const held = handle(chat("!loot", { login: "second" }), d);
    expect(held).toMatchObject({ ok: false, leftMs: CONFIG.lootChatCooldown * 1000 });
    expect(held && "text" in held && held.text).toMatch(/^chat-wide cooldown/);

    // once the shared window passes, "second" goes straight through
    l.advance(CONFIG.lootChatCooldown * 1000);
    expect(handle(chat("!loot", { login: "second" }), d)).toMatchObject({ ok: true });
    expect(d.loot).toHaveBeenCalledTimes(2);
  });

  it("never holds !balloons, even back to back from one viewer", () => {
    const l = ledger();
    const d = makeDeps({ cooldown: l.cooldown, cooldownLeft: l.cooldownLeft });
    for (let i = 0; i < 5; i++) expect(handle(chat("!balloons"), d)).toMatchObject({ ok: true });
    expect(d.balloonBurst).toHaveBeenCalledTimes(5);
  });
});

describe("handle — the mod gate", () => {
  it("ignores mod commands from a normal viewer", () => {
    const d = makeDeps();
    handle(chat("!maps"), d);
    handle(chat("!afk"), d);
    handle(chat("!say something"), d);
    expect(d.tally.bump).not.toHaveBeenCalled();
    expect(d.scene.afk).not.toHaveBeenCalled();
    expect(d.say).not.toHaveBeenCalled();
  });

  it("bumps a tally by either singular or plural", () => {
    const d = makeDeps();
    handle(chat("!maps", { mod: true }), d);
    handle(chat("!map", { mod: true }), d);
    expect(d.tally.bump).toHaveBeenCalledTimes(2);
    expect(d.tally.bump).toHaveBeenCalledWith("maps", 1);
  });

  it("!undo is case-insensitive", () => {
    // `!undo Maps` used to silently miss, because the word was never lowercased
    const d = makeDeps();
    handle(chat("!undo Maps", { mod: true }), d);
    expect(d.tally.bump).toHaveBeenCalledWith("maps", -1);
  });

  it("!set is case-insensitive and clamps at zero", () => {
    const d = makeDeps();
    handle(chat("!set MAPS 12", { mod: true }), d);
    expect(d.tally.set).toHaveBeenCalledWith("maps", 12);
    handle(chat("!set maps -5", { mod: true }), d);
    expect(d.tally.set).toHaveBeenCalledWith("maps", 0);
  });

  it("opens a poll with defaults when parts are missing", () => {
    const d = makeDeps();
    handle(chat("!poll", { mod: true }), d);
    expect(d.poll.open).toHaveBeenCalledWith("Yes or no?", "Yes", "No");
  });

  it("opens a poll with all three parts", () => {
    const d = makeDeps();
    handle(chat("!poll Run it again? | Absolutely | No chance", { mod: true }), d);
    expect(d.poll.open).toHaveBeenCalledWith("Run it again?", "Absolutely", "No chance");
  });

  it("routes the away commands", () => {
    const d = makeDeps();
    handle(chat("!brb 20", { mod: true }), d);
    handle(chat("!soon 5", { mod: true }), d);
    handle(chat("!afk", { mod: true }), d);
    handle(chat("!back", { mod: true }), d);
    expect(d.scene.brb).toHaveBeenCalledWith("20");
    expect(d.scene.soon).toHaveBeenCalledWith("5");
    expect(d.scene.afk).toHaveBeenCalled();
    expect(d.scene.back).toHaveBeenCalled();
  });

  it("defaults !testalert to a sub", () => {
    const d = makeDeps();
    handle(chat("!testalert", { mod: true }), d);
    expect(d.testAlert).toHaveBeenCalledWith("sub", "wick");
  });

  it("does nothing for an unknown command", () => {
    const d = makeDeps();
    handle(chat("!definitelynotacommand", { mod: true }), d);
    expect(d.tally.bump).not.toHaveBeenCalled();
    expect(d.say).not.toHaveBeenCalled();
  });
});

describe("handle — usernotices", () => {
  const notice = (tags: string) => parse(`@${tags} :tmi.twitch.tv USERNOTICE #rawad663`)!;

  it("routes a resub with its month count", () => {
    const d = makeDeps();
    handle(
      notice("msg-id=resub;display-name=Wick;msg-param-cumulative-months=14;msg-param-sub-plan=3000"),
      d,
    );
    expect(d.alerts.sub).toHaveBeenCalledWith("Wick", "14", "3000");
  });

  it("routes a gift to its recipient", () => {
    const d = makeDeps();
    handle(
      notice(
        "msg-id=subgift;display-name=Gifter;msg-param-recipient-display-name=Lucky;msg-param-sub-plan=2000",
      ),
      d,
    );
    expect(d.alerts.gift).toHaveBeenCalledWith("Gifter", "Lucky", "2000");
  });

  it("routes a mass gift with its count", () => {
    const d = makeDeps();
    handle(
      notice(
        "msg-id=submysterygift;display-name=Big;msg-param-mass-gift-count=20;msg-param-sub-plan=1000",
      ),
      d,
    );
    expect(d.alerts.massGift).toHaveBeenCalledWith("Big", "20", "1000");
  });

  it("routes a raid with its viewer count", () => {
    const d = makeDeps();
    handle(
      notice("msg-id=raid;msg-param-displayName=Raider;msg-param-viewerCount=137"),
      d,
    );
    expect(d.alerts.raid).toHaveBeenCalledWith("Raider", "137");
  });
});

describe("handle — outcomes", () => {
  it("returns null for plain chat and an outcome for every command", () => {
    const d = makeDeps();
    expect(handle(chat("hello"), d)).toBeNull();
    expect(handle(chat("!nope"), d)).toMatchObject({ cmd: "nope", ok: false, text: "unknown command" });
  });

  it("reports a cooldown with the time left, and does not roll", () => {
    const d = makeDeps({ cooldown: () => 42_000 });
    const o = handle(chat("!fate"), d);
    expect(o).toMatchObject({ cmd: "fate", ok: false, leftMs: 42_000 });
    expect(d.fate).not.toHaveBeenCalled();
  });

  it("!fatepoe shares the !fate ledger", () => {
    const names: string[] = [];
    const d = makeDeps({ cooldown: (n) => (names.push(n), 0) });
    handle(chat("!fatepoe"), d);
    expect(names).toEqual(["fate"]);
  });

  it("says the sky commands are scenes-only over gameplay", () => {
    expect(handle(chat("!wave"), makeDeps())).toMatchObject({ ok: false, text: expect.stringMatching(/lounge/) });
  });

  it("tells a viewer a mod command is mods-only", () => {
    expect(handle(chat("!maps"), makeDeps())).toMatchObject({ ok: false, text: "mods / broadcaster only" });
    expect(handle(chat("!brb"), makeDeps())).toMatchObject({ ok: false, text: "mods / broadcaster only" });
  });

  it("routes !lab with trailing words, and with a client's invisible repeat marker", () => {
    const d = makeDeps();
    handle(chat("!lab what is it"), d);
    handle(chat("!lab \u{E0000}"), d);
    handle(chat("!lab\u{E0000}"), d);
    expect(d.lab).toHaveBeenCalledTimes(3);
  });

  it("passes the Twitch message id to !clip and !lab", () => {
    const d = makeDeps();
    const m = parse("@badges=;display-name=wick;id=abc-123;mod=0 :wick!x@x.tmi.twitch.tv PRIVMSG #rawad663 :!clip")!;
    handle(m, d);
    expect(d.clip).toHaveBeenCalledWith("wick", "wick", "viewer", "abc-123");
  });

  it("lets the HUD run away commands so it can hand clips over", () => {
    const d = makeDeps({ where: "hud" });
    expect(handle(chat("!brb 5", { mod: true }), d)).toMatchObject({ ok: true });
    expect(d.scene.brb).toHaveBeenCalledWith("5");
    const c = makeDeps({ where: "chill", chill: true });
    expect(handle(chat("!brb", { mod: true }), c)).toMatchObject({ ok: false });
    expect(c.scene.brb).not.toHaveBeenCalled();
  });
});

describe("handle — !so", () => {
  const broadcaster = (msg: string) =>
    parse(`@badges=broadcaster/1;display-name=Rawad663;id=m9;mod=0 :rawad663!x@x.tmi.twitch.tv PRIVMSG #rawad663 :${msg}`)!;

  it("is Rawad's alone — not even mods", () => {
    const d = makeDeps();
    expect(handle(chat("!so friend", { mod: true }), d)).toMatchObject({ ok: false, text: "Rawad only" });
    expect(handle(chat("!so friend"), d)).toMatchObject({ ok: false, text: "Rawad only" });
    expect(d.shoutout).not.toHaveBeenCalled();
  });

  it("takes the channel with or without @, lowercased, with the message id", () => {
    const d = makeDeps();
    handle(broadcaster("!so @FriendlyStreamer"), d);
    expect(d.shoutout).toHaveBeenCalledWith("friendlystreamer", "m9");
  });

  it("refuses a missing or malformed channel, and your own", () => {
    const d = makeDeps();
    expect(handle(broadcaster("!so"), d)).toMatchObject({ ok: false, text: expect.stringMatching(/usage/) });
    expect(handle(broadcaster("!so not-a-login!"), d)).toMatchObject({ ok: false });
    expect(handle(broadcaster("!so rawad663"), d)).toMatchObject({ ok: false });
    expect(d.shoutout).not.toHaveBeenCalled();
  });
});
