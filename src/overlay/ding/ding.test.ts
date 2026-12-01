import { describe, expect, it } from "vitest";
import { CONFIG } from "@/config/config";
import { DING_MAX, DING_RESET_MS, DingLedger, dingable, parseDing } from "./ding";

const T0 = 1_800_000_000_000;

describe("dingable", () => {
  it("never dings for the broadcaster or a bot", () => {
    expect(dingable(CONFIG.channel)).toBe(false);
    expect(dingable("Nightbot")).toBe(false);
    expect(dingable("streamelements")).toBe(false);
    expect(dingable("")).toBe(false);
  });

  it("dings for anyone else", () => {
    expect(dingable("someviewer")).toBe(true);
  });
});

describe("DingLedger", () => {
  it("dings once per chatter, however much they talk", () => {
    const l = new DingLedger();
    expect(l.see("ana", T0)).toBe(true);
    expect(l.see("ana", T0 + 1000)).toBe(false);
    expect(l.see("ANA", T0 + 2000)).toBe(false);
    expect(l.see("bo", T0 + 3000)).toBe(true);
  });

  it("does not spend a bot's or the broadcaster's turn", () => {
    const l = new DingLedger();
    expect(l.see(CONFIG.channel, T0)).toBe(false);
    expect(l.see("nightbot", T0)).toBe(false);
  });

  it("survives a reload of the source", () => {
    const l = new DingLedger();
    l.see("ana", T0);
    const back = DingLedger.from(parseDing(JSON.parse(JSON.stringify(l.dump()))));
    expect(back.see("ana", T0 + 60_000)).toBe(false);
    expect(back.see("bo", T0 + 60_000)).toBe(true);
  });

  it("starts a new stream once chat has been quiet long enough", () => {
    const l = new DingLedger();
    l.see("ana", T0);
    expect(l.see("ana", T0 + DING_RESET_MS - 1)).toBe(false);
    expect(l.see("ana", T0 + 2 * DING_RESET_MS)).toBe(true);
  });

  it("keeps the same stream going while chat keeps talking", () => {
    const l = new DingLedger();
    l.see("ana", T0);
    // eight hours of chat, never quiet for an hour: still one stream
    for (let h = 1; h <= 8; h++) l.see("bo", T0 + h * 60 * 60 * 1000);
    expect(l.see("ana", T0 + 8 * 60 * 60 * 1000 + 1)).toBe(false);
  });

  it("forgets the oldest chatter rather than growing forever", () => {
    const l = new DingLedger();
    for (let i = 0; i <= DING_MAX; i++) l.see(`v${i}`, T0);
    expect(l.dump().seen).toHaveLength(DING_MAX);
    expect(l.see(`v${DING_MAX}`, T0)).toBe(false);
    expect(l.see("v0", T0)).toBe(true);
  });
});

describe("parseDing", () => {
  it("drops junk instead of throwing", () => {
    expect(parseDing(null)).toBeNull();
    expect(parseDing({ v: 2, last: 1, seen: [] })).toBeNull();
    expect(parseDing({ v: 1, last: "x", seen: [] })).toBeNull();
    expect(parseDing({ v: 1, last: 5, seen: ["a", 3, ""] })).toEqual({ v: 1, last: 5, seen: ["a"] });
  });
});
