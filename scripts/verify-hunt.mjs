/**
 * Runs the real reader with its made-up audience, opens the overlay and the
 * control page, and checks them end to end. `--shots` saves every taunt to
 * .verify/hunt/.
 */
import { spawn } from "node:child_process";
import { mkdirSync } from "node:fs";
import { chromium } from "playwright";

const PORT = 4699;
const shots = process.argv.includes("--shots");
const at = `http://127.0.0.1:${PORT}`;
const server = spawn(process.execPath, ["--import", "tsx", "tiktok/server.mts", "--demo"], { env: { ...process.env, PORT: String(PORT) }, stdio: ["ignore", "pipe", "inherit"] });
let failed = 0;
const check = (name, ok, extra = "") => {
  if (!ok) failed++;
  console.log(`${ok ? "ok  " : "FAIL"} ${name}${extra ? `  ${extra}` : ""}`);
};
let browser;
try {
  await new Promise((done, stop) => {
    server.stdout.on("data", (d) => String(d).includes("Control page") && done());
    server.on("exit", () => stop(new Error("the reader stopped")));
  });
  browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 540, height: 960 } });
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto(`${at}/?backdrop=1`);
  await page.waitForFunction(() => window.hunt && window.hunt.time > 1);
  await page.evaluate(() => {
    const { hunt } = window;
    const take = hunt.event;
    hunt.event = function (ev) {
      window.heard = (window.heard ?? 0) + 1;
      return take.call(this, ev);
    };
  });
  await page.waitForFunction(() => window.heard > 0, null, { timeout: 15000 }).catch(() => {});
  check("events reach the overlay", (await page.evaluate(() => window.heard)) > 0);
  await page.evaluate(() => delete window.hunt.event);

  const control = await browser.newPage();
  control.on("pageerror", (e) => errors.push(e.message));
  await control.goto(`${at}/control`);
  await control.waitForFunction(() => /overlay is open/i.test(document.getElementById("status").textContent));
  await control.click("text=Open bets");
  await page.waitForFunction(() => window.hunt.vote?.kind === "bet", null, { timeout: 3000 }).catch(() => {});
  check("control buttons reach the overlay", (await page.evaluate(() => window.hunt.vote?.kind)) === "bet");
  await page.evaluate(() => (window.hunt.vote = null));

  const clear = await page.evaluate(() => {
    const c = document.createElement("canvas");
    return c.getContext("2d") !== null && getComputedStyle(document.body).backgroundColor;
  });
  check("the page is transparent", clear === "rgba(0, 0, 0, 0)", clear);

  // fetch does not allow a Host header; a plain request does.
  const { request } = await import("node:http");
  const status = await new Promise((r) => request({ host: "127.0.0.1", port: PORT, path: "/", headers: { host: "evil.example" } }, (res) => r(res.statusCode)).end());
  check("other host names are refused", status === 404, String(status));

  const js = await fetch(`${at}/main.js`).then((r) => r.text());
  check("no syntax newer than LIVE Studio's browser", !/\?\?|\?\.[a-zA-Z(\[]/.test(js) && !/\.(replaceAll|at|roundRect)\(/.test(js));

  if (shots) {
    mkdirSync(".verify/hunt", { recursive: true });
    const take = async (name, set, seconds) => {
      await page.evaluate(set);
      const t0 = await page.evaluate(() => window.hunt.time);
      await page.waitForFunction((t) => window.hunt.time >= t, t0 + seconds);
      await page.screenshot({ path: `.verify/hunt/${name}.png` });
    };
    const fresh = "hunt.vote=null;hunt.curse=null;hunt.portal=0;hunt.moon=0.6;hunt.spawn(true);hunt.monster.x=560;hunt.settle();";
    const boba = "hunt.vote=null;hunt.curse=null;hunt.portal=0;hunt.moon=0.6;hunt.spawn(false);hunt.monster.x=560;hunt.settle();";
    await take("evil-rest", `${fresh}hunt.event=()=>{}`, 1);
    await take("evil-walk", `${fresh}hunt.monster.toX=930;hunt.walk()`, 1);
    await take("boba-rest", boba, 1);
    await take("boba-walk", `${boba}hunt.monster.toX=930;hunt.walk()`, 1);
    await take("ask-evil", `${fresh}hunt.ask("follow")`, 3);
    await take("ask-follow", `${boba}hunt.ask("follow")`, 1.2);
    await take("ask-share", `${boba}hunt.asks=2;hunt.ask("share")`, 1.2);
    await take("ask-sign", `${boba}hunt.asks=1;hunt.ask("follow")`, 1.3);
    await take("thanks", `${boba}hunt.event({type:"follow",user:"Priya"})`, 0.5);
    await take("thanks-evil", `${fresh}hunt.event=Object.getPrototypeOf(hunt).event;hunt.event({type:"follow",user:"Priya"})`, 2.2);
    for (const [who, base] of [["evil", fresh], ["boba", boba]]) {
      await take(`gift-1-${who}`, `${base}hunt.receive("Priya",1)`, 1.1);
      for (const [coins, when] of [[10, 1.5], [10, 2.1], [10, 4], [30, 1.4], [30, 2.4], [30, 5]]) await take(`gift-${coins}-${who}-${when}`, `${base}hunt.gifts=[];hunt.receive("Abcdefghijklmno…",${coins})`, when);
    }
    await take("sneak-caught", `${fresh}hunt.start("sneak")`, 4);
    await take("firefly-hop", `${boba}hunt.start("firefly")`, 1.8);
    for (const [act, s] of [["wave", 1], ["peekaboo", 0.9], ["hum", 2], ["firefly", 5], ["eat", 1.2], ["callout", 1.2], ["perch", 1.7], ["sign", 1.2], ["dance", 1.2], ["nap", 1.6]]) await take(`boba-${act}`, `${boba}hunt.start("${act}","Priya")`, s);
    await take("boba-pearl", `${boba}hunt.shoot("Noor",false)`, 0.45);
    for (const s of [0.8, 1.5, 2.4]) await take(`turn-${s}`, `${boba}hunt.turnEvil(false)`, s);
    for (const s of [0.7, 1.1, 2]) await take(`cured-${s}`, `${fresh}hunt.die("Sam")`, s);
    for (const [act, s] of [["tongue", 1.2], ["sneak", 2.6], ["scheme", 1.5], ["chew", 2], ["hide", 1.8], ["corner", 3.1], ["wiggle", 1.2], ["perch", 1.7], ["sign", 1.2], ["laugh", 1], ["dance", 1.2], ["nap", 1.6]]) await take(act, `${fresh}hunt.event=()=>{};hunt.start("${act}")`, s);
    await take("leap", `${fresh}hunt.start("hide")`, 5.1);
    await take("callout", `${fresh}hunt.start("callout","Priya")`, 2);
    await take("boss-perch", `${fresh}hunt.monster.boss=true;hunt.monster.x=300;hunt.start("perch")`, 1.6);
    await take("boss-chew", `${fresh}hunt.monster.boss=true;hunt.monster.x=300;hunt.start("chew")`, 2);
    await take("arrow", `${fresh}hunt.start("tongue");hunt.shoot("Noor",false)`, 0.45);
    await take("kill", `${fresh}hunt.damageBy.set("Sam",4);hunt.damageBy.set("Noor",2);hunt.die("Sam")`, 1);
    await take("bet", `${fresh}hunt.command({cmd:"bet"});hunt.vote.a=4;hunt.vote.b=6`, 1);
    await take("webs", `${fresh}hunt.curse={kind:"webs",left:30}`, 2);
    await take("slime", `${fresh}hunt.curse={kind:"slime",left:30}`, 3);
    await take("portal", `${fresh}hunt.command({cmd:"portal"})`, 2);
    await take("join", `${fresh}hunt.cues.push({k:"join",name:"Priya",more:2})`, 1.8);
    await control.screenshot({ path: ".verify/hunt/control.png", fullPage: true });
  }
  const panel = await browser.newPage({ viewport: { width: 380, height: 760 } });
  panel.on("pageerror", (e) => errors.push(e.message));
  await panel.goto(`${at}/feed`);
  await panel.waitForFunction(() => document.querySelectorAll("#list li.comment").length > 2, null, { timeout: 30000 }).catch(() => {});
  check("comments reach the feed panel", (await panel.evaluate(() => document.querySelectorAll("#list li.comment").length)) > 2);
  check("the numbers reach the feed panel", /\d/.test(await panel.textContent("#watching")) && /\d/.test(await panel.textContent("#likes")));
  check("the feed panel names who is watching", (await panel.evaluate(() => document.querySelectorAll("#names li:not(.more)").length)) > 0);
  if (shots) {
    await panel.screenshot({ path: ".verify/hunt/feed.png" });
    await panel.setViewportSize({ width: 614, height: 624 });
    await panel.screenshot({ path: ".verify/hunt/feed-wide.png" });
  }

  // A made-up feed and clock, so the five-minute line can be watched moving.
  const aged = await browser.newPage({ viewport: { width: 380, height: 760 } });
  aged.on("pageerror", (e) => errors.push(e.message));
  const now = Date.now();
  await aged.clock.install({ time: now });
  await aged.routeWebSocket(/\/ws$/, (ws) => {
    ws.onMessage(() => {
      const items = [["comment", "old", 9], ["comment", "boss", 4], ["join", "", 3], ["comment", "latest", 1]].map(([kind, text, min]) => ({ kind, user: "Sam", text, at: now - min * 60_000 }));
      ws.send(JSON.stringify({ t: "feed", items }));
    });
  });
  await aged.goto(`${at}/feed`);
  await aged.waitForFunction(() => document.querySelectorAll("#list li.comment").length === 3);
  const below = () => aged.evaluate(() => { const l = document.getElementById("recent"); return l ? l.nextElementSibling.textContent : "no line"; });
  check("the line sits above the last five minutes", (await below()) === "Samboss", await below());
  if (shots) await aged.screenshot({ path: ".verify/hunt/feed-line.png" });
  await aged.clock.runFor(70_000);
  check("the line moves down as messages age", (await below()) === "Samjoined", await below());
  await aged.uncheck("#joins");
  check("the line skips hidden joins", (await below()) === "Samlatest", await below());
  await aged.clock.runFor(240_000);
  check("the line goes when nothing is recent", (await below()) === "no line", await below());

  const leaked = await page.evaluate(
    () =>
      new Promise((done) => {
        const ws = new WebSocket(`ws://${location.host}/ws`);
        let bad = false;
        ws.onopen = () => ws.send(JSON.stringify({ t: "hello", role: "hunt" }));
        ws.onmessage = (e) => {
          const m = JSON.parse(e.data);
          if (m.t === "feed" || m.t === "viewers" || "text" in (m.ev ?? {})) bad = true;
        };
        setTimeout(() => (ws.close(), done(bad)), 6000);
      }),
  );
  check("comment text and real names never reach the overlay", !leaked);
  check("no errors on any page", errors.length === 0, errors.join(" | "));
} finally {
  await browser?.close();
  server.kill();
}
process.exit(failed ? 1 : 0);
