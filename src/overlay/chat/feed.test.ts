import { describe, expect, it } from "vitest";
import { chatParts, feedReduce, readableColor, showInFeed, type ChatLine } from "./feed";
import { parse } from "./parse";

const line = (id: string, login = "wick"): ChatLine => ({
  id,
  login,
  user: login,
  color: "#A97BFF",
  parts: [{ kind: "text", text: "hi" }],
  action: false,
  badges: [],
});

describe("chatParts", () => {
  it("splits text and emotes on Twitch's UTF-16 offsets", () => {
    expect(chatParts("hi Kappa 🔥 Kappa", "25:3-7,12-16")).toEqual([
      { kind: "text", text: "hi " },
      { kind: "emote", id: "25", name: "Kappa" },
      { kind: "text", text: " 🔥 " },
      { kind: "emote", id: "25", name: "Kappa" },
    ]);
  });

  it("never builds an emote from an id that isn't one", () => {
    expect(chatParts("Kappa", "a.b:0-4")).toEqual([{ kind: "text", text: "Kappa" }]);
  });

  it("ignores ranges past the end of the body", () => {
    expect(chatParts("hey", "25:0-40")).toEqual([{ kind: "text", text: "hey" }]);
  });
});

describe("readableColor", () => {
  it("keeps a bright colour and lifts a dark one off the night sky", () => {
    expect(readableColor("#FF69B4")).toBe("#FF69B4");
    const blue = readableColor("#0000FF");
    expect(blue).not.toBe("#0000FF");
    expect(parseInt(blue.slice(1, 3), 16)).toBeGreaterThan(100);
  });

  it("falls back to rune with no colour set", () => {
    expect(readableColor("")).toBe("#A97BFF");
  });
});

describe("showInFeed", () => {
  it("keeps chat bots and empty lines out", () => {
    expect(showInFeed("StreamElements", [{ kind: "text", text: "hi" }])).toBe(false);
    expect(showInFeed("wick", [])).toBe(false);
    expect(showInFeed("wick", [{ kind: "text", text: "hi" }])).toBe(true);
  });
});

describe("feedReduce", () => {
  it("keeps only the newest lines", () => {
    let lines: ChatLine[] = [];
    for (let i = 0; i < 5; i++) lines = feedReduce(lines, { type: "add", line: line(String(i)) }, 3);
    expect(lines.map((l) => l.id)).toEqual(["2", "3", "4"]);
  });

  it("removes a deleted message, a timed-out user, or everything on /clear", () => {
    const lines = [line("a", "wick"), line("b", "troll"), line("c", "troll")];
    expect(feedReduce(lines, { type: "clear", login: "troll", msgId: "a" }).map((l) => l.id)).toEqual(["b", "c"]);
    expect(feedReduce(lines, { type: "clear", login: "Troll", msgId: null }).map((l) => l.id)).toEqual(["a"]);
    expect(feedReduce(lines, { type: "clear", login: null, msgId: null })).toEqual([]);
  });
});

describe("parse → feed", () => {
  it("reads CLEARMSG, a timeout and a full /clear", () => {
    expect(parse("@login=troll;target-msg-id=m1 :tmi.twitch.tv CLEARMSG #rawad663 :bad words")).toEqual({
      kind: "clear",
      login: "troll",
      msgId: "m1",
    });
    expect(parse("@ban-duration=600 :tmi.twitch.tv CLEARCHAT #rawad663 :Troll")).toEqual({
      kind: "clear",
      login: "troll",
      msgId: null,
    });
    expect(parse(":tmi.twitch.tv CLEARCHAT #rawad663")).toEqual({ kind: "clear", login: null, msgId: null });
  });

  it("unwraps a /me line and indexes its emotes from the inner text", () => {
    const m = parse("@emotes=25:6-10;color=#FF4500;display-name=Wick :wick!w@w.tmi.twitch.tv PRIVMSG #rawad663 :\u0001ACTION waves Kappa\u0001");
    expect(m).toMatchObject({
      kind: "chat",
      action: true,
      color: "#FF4500",
      parts: [
        { kind: "text", text: "waves " },
        { kind: "emote", id: "25", name: "Kappa" },
      ],
    });
  });
});
