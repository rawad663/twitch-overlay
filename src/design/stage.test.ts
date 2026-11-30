import { describe, expect, it } from "vitest";
import { HUD_LANES, STAGE_H, STAGE_W, supportOverride } from "./stage";

describe("supportOverride", () => {
  const [, , w, h] = HUD_LANES.support;

  it("reads x,y as the card's top-left on the stage", () => {
    expect(supportOverride("1200,300")).toEqual({ x: 1200, y: 300 });
    expect(supportOverride(" 40 , 60.4 ")).toEqual({ x: 40, y: 60 });
  });

  it("leaves the card to the dock when the value is malformed", () => {
    for (const raw of [null, "", "100", "100,", ",200", "a,b", "100;200", "1,2,3"]) {
      expect(supportOverride(raw), String(raw)).toBeNull();
    }
  });

  it("cannot park the card off the stage", () => {
    expect(supportOverride("5000,5000")).toEqual({ x: STAGE_W - w, y: STAGE_H - h });
    expect(supportOverride("-50,-50")).toEqual({ x: 0, y: 0 });
  });
});
