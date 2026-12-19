import { describe, expect, it } from "vitest";
import { CONFIG } from "@/config/config";
import { CHILL_CAMERA, CHILL_ZONES, HUD_LANES, STAGE_H, STAGE_W, bannerOverride, chillZones, keepOut, supportOverride } from "./stage";

describe("bannerOverride", () => {
  it("reads x,y and keeps the mode's own width", () => {
    expect(bannerOverride("100,200", false)).toEqual([100, 200, 560, 160]);
    expect(bannerOverride("100,200", true)).toEqual([100, 200, 680, 160]);
  });

  it("takes an optional width", () => {
    expect(bannerOverride("100, 200, 480", false)).toEqual([100, 200, 480, 160]);
  });

  it("leaves the banner in its lane when the value is malformed", () => {
    for (const raw of [null, "", "100", "100,", ",200", "a,b", "100,200,wide", "1,2,3,4", "100;200"]) {
      expect(bannerOverride(raw, false), String(raw)).toBeNull();
    }
  });

  it("cannot be parked off the stage", () => {
    const [x, y, w, h] = bannerOverride("5000,5000,900", false)!;
    expect(x + w).toBe(STAGE_W);
    expect(y + h).toBe(STAGE_H);
    expect(bannerOverride("-50,-50", false)).toEqual([0, 0, 560, 160]);
  });

  it("keeps the width readable and on the stage", () => {
    expect(bannerOverride("0,0,10", false)![2]).toBe(320);
    expect(bannerOverride("300,0,9999", false)).toEqual([0, 0, STAGE_W, 160]);
  });
});

describe("a moved banner's keep-out", () => {
  const moved = bannerOverride("1200,100", true)!;

  it("replaces chill's banner lane rather than adding a second one", () => {
    const zones = chillZones(moved);
    expect(zones).toHaveLength(CHILL_ZONES.length);
    expect(zones.find((z) => z.label === "alert banner")!.rect).toBe(moved);
    expect(keepOut(true, moved)).toHaveLength(keepOut(true).length);
    expect(keepOut(true, moved)).toContain(moved);
  });

  it("keeps the HUD's lane on an away source — the poll still lives there", () => {
    const blocked = keepOut(false, moved);
    expect(blocked).toContain(HUD_LANES.banner);
    expect(blocked).toContain(moved);
  });

  it("changes nothing without an override", () => {
    expect(chillZones()).toBe(CHILL_ZONES);
    expect(keepOut(false)).not.toContain(moved);
  });
});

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

describe("chill camera", () => {
  it("is the same square in CONFIG and on the stage", () => {
    const [x1, y1, x2, y2] = CONFIG.camera;
    expect([x1, y1, x2 - x1, y2 - y1]).toEqual([...CHILL_CAMERA]);
  });

  it("is not a star keep-out rect — the scene tests the circle, so the corners stay sky", () => {
    expect(keepOut(true)).not.toContain(CHILL_CAMERA);
  });
});
