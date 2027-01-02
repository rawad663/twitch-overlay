import { describe, expect, it } from "vitest";
import { topViewers } from "./feed";
import { makeViewers } from "./viewers";

const u = (id: string, nickname = id) => ({ displayId: id, nickname });
const MIN = 60_000;

describe("who is watching", () => {
  it("lists each person once, newest first, without the host", () => {
    const v = makeViewers("rawad663");
    v.saw([u("sam", "Sam")], 0);
    v.saw([u("Rawad663"), u("noor", "Noor"), undefined, {}], 1);
    v.saw([u("sam", "Sam")], 2);
    expect(v.names(3, null)).toEqual(["Noor", "Sam"]);
  });
  it("keeps two people with the same nickname apart", () => {
    const v = makeViewers("h");
    v.saw([u("a", "Sam"), u("b", "Sam")], 0);
    expect(v.names(1, 5)).toEqual(["Sam", "Sam"]);
  });
  it("never names more people than TikTok counts, dropping the longest silent", () => {
    const v = makeViewers("h");
    v.saw([u("a")], 0);
    v.saw([u("b")], 1);
    v.saw([u("c")], 2);
    v.saw([u("a")], 3);
    expect(v.names(4, 2)).toEqual(["c", "a"]);
    expect(v.names(4, 0)).toEqual([]);
  });
  it("forgets someone silent for half an hour, unless TikTok still names them", () => {
    const v = makeViewers("h");
    v.saw([u("a"), u("b")], 0);
    v.saw(topViewers({ ranks: [{ user: u("b") }] }), 20 * MIN);
    expect(v.names(31 * MIN, 9)).toEqual(["b"]);
  });
  it("starts empty for a new LIVE", () => {
    const v = makeViewers("h");
    v.saw([u("a")], 0);
    v.clear();
    expect(v.names(1, 9)).toEqual([]);
  });
  it("reads the top viewers from either field name, or none", () => {
    expect(topViewers({ ranksList: [{ user: u("a") }] })).toEqual([u("a")]);
    expect(topViewers({})).toEqual([]);
  });
});
