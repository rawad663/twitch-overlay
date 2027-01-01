import { describe, expect, it } from "vitest";
import { CHILL_ZONES, HUD_LANES, PET_SPOT, POE_ZONES, petSpot, type PetSpot } from "@/design/stage";
import { CLASSES, PET, Pet } from "./pet";

const MIN = 60_000;
function make(seed = 7, spot: PetSpot = PET_SPOT.hud) {
  let s = seed;
  const random = () => (s = (s * 16807) % 2147483647) / 2147483647;
  let now = 1_000_000;
  const pet = new Pet(spot, now, null, random);
  const run = (seconds: number, each?: () => void) => {
    for (let i = 0; i < seconds * 10; i++) {
      now += 100;
      pet.tick(0.1, now);
      each?.();
    }
  };
  return { pet, run, chat: (named = false) => pet.chat(now, named), now: () => now };
}

describe("Boba on Twitch", () => {
  it("sits when chat goes quiet, sleeps after that, and any message wakes him", () => {
    const { pet, run, chat } = make();
    run(PET.sitAfter / 1000 + 60);
    expect(pet.monster.act).toBe("sit");
    run((PET.sleepAfter - PET.sitAfter) / 1000);
    expect(pet.asleep).toBe(true);
    chat();
    expect(pet.monster.act).toBe("rest");
  });

  it("wakes up cross when it was his name", () => {
    const { pet, run, chat } = make();
    run(PET.sleepAfter / 1000 + 60);
    chat(true);
    expect(pet.monster.act).toBe("woken");
  });

  it("answers to his name, but not over and over", () => {
    const { pet, run, chat } = make();
    chat(true);
    expect(["wave", "peekaboo"]).toContain(pet.monster.act);
    run(6);
    chat(true);
    expect(["wave", "peekaboo"]).not.toContain(pet.monster.act);
    run(PET.nameGap / 1000);
    chat(true);
    expect(["wave", "peekaboo"]).toContain(pet.monster.act);
  });

  it("keeps moving on the HUD, and never stops in front of the camera", () => {
    const { pet, run, chat } = make();
    const [a, b] = PET_SPOT.hud.avoid;
    let moving = 0;
    let ticks = 0;
    run(3600, () => {
      if (ticks++ % 300 === 0) chat();
      const { act, x } = pet.monster;
      if (act === "stroll" || act === "walk" || act === "zoom") moving++;
      if (act === "rest") expect(x <= a || x >= b).toBe(true);
      expect(x).toBeGreaterThanOrEqual(PET_SPOT.hud.from);
      expect(x).toBeLessThanOrEqual(PET_SPOT.hud.to);
    });
    expect(moving / ticks).toBeGreaterThan(0.3);
    expect(moving / ticks).toBeLessThan(0.55);
  });

  it("is still about half the time while chat is talking", () => {
    let total = 0;
    const spots: PetSpot[] = [PET_SPOT.hud, PET_SPOT.chill, PET_SPOT.away];
    const seeds = [3, 7, 11, 19, 23];
    for (const spot of spots) {
      for (const seed of seeds) {
        const { pet, run, chat } = make(seed, spot);
        let still = 0;
        let ticks = 0;
        run(3600, () => {
          if (ticks++ % 300 === 0) chat();
          if (pet.idle) still++;
        });
        total += still / ticks;
      }
    }
    const share = total / (spots.length * seeds.length);
    expect(share).toBeGreaterThan(0.45);
    expect(share).toBeLessThan(0.55);
  });

  it("climbs onto the chat box, sits there, and comes back down", () => {
    for (const spot of [PET_SPOT.chill, PET_SPOT.away] as PetSpot[]) {
      for (const seed of [3, 7, 11, 19]) {
        const { pet, run, chat } = make(seed, spot);
        chat();
        pet.play("climb");
        let sat = 0;
        let lowest: number = spot.floor;
        let down = false;
        run(110, () => {
          if (pet.monster.act === "dangle") {
            sat++;
            expect(pet.y).toBe(spot.climb!.top.y);
            expect(pet.monster.x).toBe(spot.climb!.top.x);
          }
          // he may be off to the next thing soon after, so catch him as he settles
          if (sat && pet.idle) down ||= pet.y === spot.floor;
          lowest = Math.max(lowest, pet.y);
          expect(pet.monster.lift).toBeGreaterThanOrEqual(0);
        });
        expect(sat).toBeGreaterThan(250);
        expect(lowest).toBe(spot.floor);
        expect(down).toBe(true);
      }
    }
  });

  it("holds a reaction until he has landed, and stays on his perch for it", () => {
    const { pet, run, chat } = make(3, PET_SPOT.chill);
    chat();
    pet.play("climb");
    run(200, () => {
      if (pet.monster.act === "air" && pet.y < 600) pet.alert("follow");
      if (pet.monster.act === "react") expect(pet.y === pet.base).toBe(true);
    });
    expect(pet.y).toBe(PET_SPOT.chill.floor);
  });

  it("gets down before he starts anything else", () => {
    const { pet, run, chat } = make(3, PET_SPOT.chill);
    chat();
    pet.play("climb");
    run(200, () => {
      if (pet.monster.act === "dangle") pet.play("zoomies");
      if (pet.monster.act === "zoom") expect(pet.y).toBe(PET_SPOT.chill.floor);
    });
    expect(pet.y).toBe(PET_SPOT.chill.floor);
  });

  it("turns into each class and back", () => {
    for (const c of CLASSES) {
      const { pet, run, chat } = make();
      chat();
      pet.play("class", c);
      expect(pet.monster.act).toBe("class");
      expect(pet.monster.sign).toBe(c);
      run(9);
      expect(pet.monster.act).toBe("rest");
    }
  });

  it("gets on the support card when it stands on his floor, and drops when it goes", () => {
    const { pet, run, chat } = make();
    chat();
    pet.card({ x: 500, y: 900 });
    pet.play("card");
    run(8);
    expect(pet.monster.act).toBe("dangle");
    expect(pet.y).toBe(900);
    pet.card(null);
    run(4);
    expect(pet.y).toBe(PET_SPOT.hud.floor);
    // a card up in the corner is not somewhere to climb
    pet.card({ x: 40, y: 300 });
    run(10);
    pet.play("card");
    run(10, () => expect(pet.y).toBe(PET_SPOT.hud.floor));
  });

  it("finishes his walk after a reaction", () => {
    const { pet, run, chat } = make();
    chat();
    pet.wander();
    const to = pet.monster.toX;
    run(1);
    pet.alert("follow");
    expect(pet.monster.act).toBe("react");
    let arrived = false;
    run(40, () => (arrived ||= pet.idle && pet.monster.x === to));
    expect(arrived).toBe(true);
  });

  it("lets a raid interrupt a follow, not the other way round", () => {
    const { pet, run } = make();
    pet.alert("follow");
    pet.alert("raid");
    expect(pet.monster.act).toBe("hide");
    pet.alert("follow");
    expect(pet.monster.act).toBe("hide");
    run(7);
    expect(pet.monster.act).toBe("dance");
    run(5);
    pet.alert("follow");
    expect(pet.monster.act).toBe("react");
  });

  it("can't sit still at the end of a countdown, even asleep", () => {
    const { pet, run, now } = make();
    run(PET.sleepAfter / 1000 + 60);
    pet.countdown(now() + 40_000);
    let danced = false;
    run(20, () => (danced ||= pet.monster.act === "dance"));
    expect(danced).toBe(true);
  });

  it("is in the same mood in the next scene", () => {
    const now = 100 * MIN;
    expect(new Pet(PET_SPOT.chill, now, { lastChat: now - 10 * MIN }).asleep).toBe(true);
    expect(new Pet(PET_SPOT.chill, now, { lastChat: now - MIN }).monster.act).toBe("rest");
    expect(new Pet(PET_SPOT.chill, now, { lastChat: now + 10 * MIN }).monster.act).toBe("rest");
  });
});

describe("where he lives", () => {
  it("keeps clear of the banner, chat and the life globe", () => {
    const half = (s: { scale: number }) => 116 * 0.9 * s.scale;
    const hud = PET_SPOT.hud;
    expect(hud.floor - 230 * hud.scale).toBeGreaterThan(HUD_LANES.banner[1] + HUD_LANES.banner[3]);
    const life = POE_ZONES.find((z) => z.label.startsWith("life"))!.rect;
    expect(hud.from - half(hud)).toBeGreaterThan(life[0] + life[2]);
    const cards = CHILL_ZONES.find((z) => z.label.startsWith("guide"))!.rect;
    expect(PET_SPOT.chill.to + half(PET_SPOT.chill)).toBeLessThanOrEqual(cards[0]);
  });

  it("reads ?boba=", () => {
    expect(petSpot(null, "hud")).toBe(PET_SPOT.hud);
    expect(petSpot("off", "chill")).toBeNull();
    expect(petSpot("1200, 300", "hud")).toEqual({ floor: 1070, scale: 0.48, from: 300, to: 1200 });
    expect(petSpot("-50,9000", "hud")).toMatchObject({ from: 60, to: 1860 });
    for (const raw of ["", "100", "a,b", "1,2,3", "1,"]) expect(petSpot(raw, "hud"), raw).toBe(PET_SPOT.hud);
  });
});
