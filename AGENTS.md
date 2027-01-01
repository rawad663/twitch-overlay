# CLAUDE.md

Next.js static export (App Router, React 19, TypeScript, CSS Modules) for a Twitch overlay + OBS control dock. Deployed to GitHub Pages by Actions. Chat commands and OBS setup: see `README.md`.

Was two hand-written HTML files until v2 — see git history if you need the pre-migration reference.

## Layout

```
app/
  layout.tsx            next/font + tokens.css
  page.tsx              → src/overlay/Overlay        (the 1920×1080 overlay)
  admin/page.tsx        → src/admin/AdminPanel        (the OBS dock)
src/
  bus/                  the control-bus contract — ONE copy, shared by both routes
  design/               tokens.css · stage.ts (all geometry)
  config/               config.ts (CONFIG) · settings.ts · routes.ts
  overlay/
    engine/             scene.ts · vibe.ts · draw.ts · prompts.ts · balloons.ts   ← no React in here
    director/           director.ts · tiers.ts · copy.ts · alerts.ts
    chat/               irc.ts · parse.ts · handle.ts · emotes.ts
    twitch/             helix.ts · eventsub.ts · milestones.ts
    clips/              library.ts · select.ts · useClips.ts
    audio/              cues.ts (what each alert sounds like, pure) · sound.ts (Web Audio synthesis, no files)
    hooks/ components/  OverlayApp.tsx wires it all together
  admin/                hooks/ + components/, AdminPanel.tsx
scripts/                verify · compare · diff-shots (Playwright)
```

## Hard rules

- **The Bus lives in `src/bus/` and only there.** It used to be duplicated by hand between two files; that is what the module exists to prevent. `BUS_KEY`, the channel name, `v: 1`, the id format, the 500ms poll and the 200→100 `seen` ring are the wire contract. Bump `BUILD` (currently `"bus-6"`) only when that contract actually changes.
- **The panel must not set `Bus.role`.** Sources set it and auto-ack; if the panel set one it would ack itself and delivery confirmation would be a lie.
- **Never put tokens or secrets in the repo or control-bus messages.** The OBS dock validates and saves the token + public client ID in shared local storage via `src/bus/credentials.ts`. Sources subscribe through `useCredentialsSnapshot`; saved credentials override legacy URL queries (`?token=` + `?client_id=`). Removing credentials stores an empty pair to disable legacy URL tokens too. `CONFIG.clientId` is the public app id only. Scopes: `moderator:read:followers` (follow alerts), `channel:read:subscriptions` (sub milestone). Follower totals work with any valid token.
- **Ember is gains only** — subs, gifts, raids, big cheers, completed goals. Follows stay violet. Reach it through `--accent-gain`, never `--ember` directly. `vibe.test.ts` enforces it for the mood palettes.
- **React never renders per frame.** The scene engine owns its own rAF loop and all particle state; it emits a status snapshot at ≤4Hz for the headline. Balloons are their own rAF canvas over the stage, not drawn in the starfield. Anything at 60fps belongs in `engine/`, not in a hook.
- `basePath` is `/twitch-overlay` — this is a project Pages site and Next's asset URLs are absolute.
- Do not "fix" a disconnected admin by opening it in Chrome. Chrome is a different browser; no shared `localStorage` or BroadcastChannel with OBS CEF.
- Do not add a backend or sound files unless asked. (The TikTok reader was asked for; see "The hunt".)

## Architecture

```
Twitch IRC (justinfan*, tags+commands) ──► parse() ──► handle() ──► HUD / Scene
One EventSub channel.follow owner (Web Lock) ──► bus follow.sync + storage journal ──► Alerts.follow() on every source
Helix followers + subscriptions poll 60s ──► Milestones (HUD only)
admin dock ── Bus (BC + storage + 500ms poll, deduped by id) ── overlay sources
```

- **Mode** — `useOverlayParams()` reads `window.location.search` through `useSyncExternalStore` after mount, not `useSearchParams`: every param is client-only and this keeps the static export free of a prerender bailout. It returns null until mounted, which doubles as "don't open sockets yet".
- **IRC** reconnects every 4s. Follows are the one event it will not send; without a token that block no-ops.
- **`handle()`** takes a `ChatDeps` object rather than importing modules. That is deliberate: the single-file version had `Moon → Director → Milestones → Moon` forward references that would be a circular import here. **The mod gate ordering is load-bearing** — `!fate`, `!fatepoe`, `!balloons`, `!loot`, `!wave`, `!heart`, `!moon`, `!clip`, `!1`, `!2` sit *above* `if (!m.mod) return`.
- **Director** — one serial banner queue. Priority raid 50 > massgift 45 > sub/gift 40 > bigcheer 35 > cheer 20 > follow 15 > welcome 12 > system 10, FIFO within a tier. Over `queueCap` the lowest is shed, except sub/gift/massgift/raid which are never shed. React subscribes to the current banner only; the `key` on the banner element restarts the unfurl animation (the old code forced a reflow).
- **Sound** — a ladder: every rung is longer *and* louder than the one below. cheer < big cheer < sub < tier 2 < tier 3 < mass gift / raid < big raid. `cueFor()` places an alert on it from `amount` (bits, gifted count, raid viewers) and `plan` (`msg-param-sub-plan`); `compose()` writes the notes; `sound.ts` only renders them. `cues.test.ts` enforces the order and that no sound outlives its own banner. The follow chime is a cue too but not a rung — one fixed level, below any sub; welcomes and system notices are silent. The output ceiling is a tanh shaper, not a compressor — makeup gain would flatten the ladder.
- **Alerts** — merges Twitch's noise: queued follows collapse into one banner, a `submysterygift` suppresses its per-recipient `subgift`s for 15s, and repeat cheers from one user coalesce for 6s.
- **Milestones** — HUD lifetime totals vs dock targets. Scene sources don't poll. A 401 on subs while follows still works is read as a missing scope, not an expired token. Away-scene `goalFollows` / `goalSubs` / `goalMessages` stay session gains.
- **Scene** — canvas starfield in `engine/scene.ts`, mounted by `SceneLayer` via a ref. Pauses when OBS reports the source hidden; showing it re-arms the mode, which makes hide/show a one-click reset. `mount()` calls `setVisible(true)` so a fresh load and a re-show take the same path.
- **Chill** (`?mode=chill`) — a scene, so it inherits the no-Helix / no-milestones / `role: "scene"` gates for free. Differences: no HUD is layered, so the banner comes *back* (repositioned right) and the root goes transparent — the canvas paints the backdrop and clears a hole for the camera behind it. `state` is `"chill"`, and `brb/soon/afk/back` no-op so an away command can't half-render a countdown over the camera.
- **Scene chat panel** — the one place chat text reaches the screen: the lounge and the away scene (`ChatPanel`, `away` picks `AWAY_CHAT` over `CHILL_CHAT`). `chat/feed.ts` is pure: `parse()` builds text/emote parts and a readable colour, `feedReduce` keeps `CONFIG.chatLines` and removes lines on CLEARMSG (one message) / CLEARCHAT (a timed-out or banned user, or everyone on /clear). Rendered as React text, never HTML; emote ids are checked before they reach a URL. `CONFIG.chatHide` keeps bots out. Badges: `chat/badges.ts` reads the IRC `badges` tag; `useChatBadges` fetches Helix global + channel badges once per token (no scope), over built-in fallbacks for broadcaster / mod / VIP / verified / Prime / sub so a source with no sign-in still shows them. A sub badge the channel lacks falls back to its base sub badge, then the default star. The HUD never shows chat — the game is under it.
- **Scene guide loop** — on the lounge and the away scene alike, the command cards are the resting state: `scene.showGuide` holds them `guideSeconds`, steps aside for exactly one pass of the `SCENE_PROMPTS` lines (`PROMPT_MS` each; `scenePrompts(clipsOn)` drops the `!clip` line and card when nothing is in rotation, and OverlayApp tells the scene the count via `setPromptLines`), then brings them back. `SceneLayer` keys the prompt on guide state so each pass restarts from the first line.
- **!clip ranks** — `handle()` passes `mod` (mods and Rawad), `sub` (subscriber or founder badge) or `viewer`. Mods skip every clip timer (`exempt` in `clipBlock`, no channel-cooldown check in the claim) but not a clip, banner or poll already up. Subs: `clipSubCooldown` and allowed over gameplay; viewers: `clipUserCooldown`, away / lounge only. `!wave` has no cooldown; comets are capped at six. `!wave` / `!heart` / `!moon` work on both scenes (`deps.where !== "hud"`) — the away source draws them under the HUD.
- **Vibe** — chill-only ambience. Intensity from the shared `beats` array; mood from a keyword tally that decays on a 2s timer and eases per frame. Counts words and discards them — chat text never reaches the canvas.
- **Demo** — `!window.obsstudio && ?live !== 1`, or `?demo=1`. Fake traffic, no IRC.

### Starting-soon trailer

`src/overlay/trailer/`. The trailer is a local video in an OBS Media Source on its own scene; the page is HTTPS and can neither read a local file nor ship one. `trailer.ts` is pure (URL parsing, the crossing test, the m:ss label) and tested.

- **Trigger** — `?mode=soon&trailer=<scene>`: `OverlayApp` samples `scene.until` every 100ms and calls `obsstudio.setCurrentScene` on the one tick the countdown crosses `lead` (120s). A countdown that starts at or under the lead never fires. `setCurrentScene` only exists when the source's Page permissions are "Advanced access to OBS".
- **Layer** — `?mode=trailer` renders `TrailerLayer` *instead of* `OverlayApp` (routed in `Overlay.tsx`): no chat, no bus, no scene engine, transparent root. It keeps its own clock from the moment OBS shows it, because the scene cut that shows it also restarts the video, so no state crosses from the starting-soon source. Tonight's card reads the lab from saved settings (`rawad-settings`) and follows `labActive`, the same date rule as the HUD lab card.
- The card uses the trailer video's palette and Montserrat (`preload: false`), not the overlay tokens: it replaces the video's end card. Its yellow is not ember.

### Support cards

`src/overlay/cards/` — a rotating 320×176 card that asks for subs, on every source. The HUD puts it at the dock's x/y; a scene source at its own `SUPPORT_SPOT` (lounge: the bottom-left corner the camera circle leaves free; away: bottom left under the goals), because the dock's spot frames the gameplay camera. The HUD hides its card while an away scene is up or confirmed on air under it (`cardYields`, the same hand-off clips use), or there would be two. The dock owns the library (`rawad-cards`) and sends it whole as `cards`; `card.show` forces one card up for a full turn, `card.next` skips. `rotation.ts` is pure: a card shows when every condition it sets holds (lab kind, weekdays, date range, Eastern). Lab nights come from the dock's lab for today, else the standing schedule (play Mon/Thu, dev Wed).

`?support=x,y` overrides the spot for one source only (`supportOverride()` in `stage.ts`), on any mode, so each OBS source can place the card around its own camera. It never writes back to the library: the dock's spot stays the shared default. A malformed value returns null and the dock's spot is used — a typo must not pin the card to 0,0.

Images are references, never inline data: `lib:<name>` (shipped in `public/cards/`; the repo is public, so only art Rawad owns goes there), `up:<id>` (dock uploads, shrunk to 480px WebP and kept in **IndexedDB** `rawad-cards`, not localStorage, which they would fill), `twitch:sub:<version>` (the channel's sub badges from Helix `chat/badges`, no scope), or an `https://` URL. `validImageSrc` drops anything else. Uploads exist only in the OBS profile, so the dock has a copy/restore backup. No ember on the card: asking for a sub is not a gain.

### Boba (the pet)

`src/overlay/pet/pet.ts` is the rules (pure, tested), `components/PetLayer.tsx` his canvas. He is on every source, asked for 2026-12-29 as "subtle", "reactive" and without new commands. He is drawn by the hunt's `src/tiktok/monster.ts`, so a change there shows on both platforms; nothing else is shared, and the hunt itself stays off Twitch.

- **He only reacts.** Chat pace (sits after 3 quiet minutes, sleeps after 6), his name (once per 20s), and banners, which he takes from the director as they go up so its merging and priorities apply to him too. No text, names, sounds or asks. He gets a yes/no for his name, never the message.
- **Still about half the time** while chat is talking, averaged over the three scenes (`PET.rest` and `PET.idle` are the gaps between walks and between bits; raised from about a quarter active on 2026-12-31). `pet.test.ts` holds the share. Quiet chat still sits him down and puts him to sleep.
- **`PET_SPOT` in `stage.ts`** is where he lives. On the HUD he walks the bottom edge between the skill bars, across the camera, but never stops in front of it. `?boba=from,to` moves his walk on one source, `?boba=off` removes him.
- A HUD hides him while an away scene is on air, like its banner. `rawad-pet` holds when chat last spoke, so his mood carries over between sources.

### The hunt (TikTok LIVE)

`src/tiktok/` is the page, `tiktok/` the local reader that feeds and serves it. Rawad asked for both on 2026-12-28; they are the one exception to "no backend". The Twitch overlay borrows only the drawing of Boba (`monster.ts`).

- **Not Next.** LIVE Studio's browser is reported to be too old for the bundle, so the page is plain canvas, built by esbuild for `chrome69` when the reader starts. esbuild lowers syntax, not APIs: no `roundRect`, `replaceAll`, `Array.at`. `verify:hunt` checks.
- **`hunt.ts` is the rules** (pure, tested), `monster.ts` and `scene.ts` only draw it. `TUNING` is set from real LIVE numbers. Geometry is `TIKTOK_STAGE` in `stage.ts`; colours come from `tokens.css`.
- **Comment text goes to the feed panel only** (`/feed`, Rawad's OBS dock, asked for 2026-12-28), and stays in memory. The hunt page gets a cleaned name and at most a 1 or 2; `verify:hunt` checks. Every name on the hunt page passes `makeNamer` first; the panel shows real names, so never capture it on stream.
- **Portals stay at two or three a LIVE.** TikTok's monetization guidelines name repeatedly sending viewers off the platform. No copy that begs for likes or gifts, for the same reason.
- **Never show it, or TikTok chat, on the Twitch video.** The hunt is for the TikTok scene only.
- The reader listens on 127.0.0.1 and checks Host and Origin. It only reads TikTok.

### The `beats` array

The moon's timestamp array is the one piece of shared mutable state. `useMoon` trims it **in place** and never reassigns it, because the scene engine and Vibe both hold a reference — swapping the array would leave them reading a frozen copy forever.

### localStorage (`rawad-*`)

| Key | Writer | Purpose |
|---|---|---|
| `rawad-control-msg` | Bus | Last bus message |
| `rawad-presence` | overlay, every 2s, **not** via Bus | Dock diagnostics: storage shared vs messaging dead |
| `rawad-tally` | HUD | `{ [key]: count }` |
| `rawad-settings` | overlay, on panel `settings` | Volume, mute, away goals, milestone targets, `tallyDefs`, `clipsEnabled` |
| `rawad-clientid` | OAuth helper + dock | Remembered public client id |
| `rawad-twitch-auth` | dock after Twitch validation | Local-only `{ token, clientId }`; never send in bus messages, diagnostics, or settings; empty pair disables auth |
| `rawad-clips` | dock (sources persist a copy) | Clip rotation library |
| `rawad-clip-plays` | overlay | `{ [slug]: { count, lastAt } }` |
| `rawad-clip-limits` | whichever source wins a clip claim | `{ lastAt, hour[] }` — the 2-minute and hourly clip limits, shared so a HUD clip also holds the away scene |
| `rawad-claims` | `src/overlay/claim.ts` | Last 60 claimed ids (`clip:<msg id>`, `cd:<msg id>`) so one chat line acts once across sources |
| `rawad-cooldown-replies` | `LabChat.cooldownReply` | `{ "cmd:login": at }` — one cooldown reply per viewer per command per minute |
| `rawad-cards` | dock (sources persist a copy) | Support card library: `{ v, on, paused, seconds, x, y, cards }` |
| `rawad-pet` | every source with Boba | `{ lastChat }` |
| `rawad-follows-{channel}` | shared follow owner | Status and 30-second / 200-event journal; no tokens |

Every access goes through `src/bus/storage.ts` — OBS can block storage outright and a throw must never take a render down.

### Bus types

Panel → sources: `away.brb|soon|afk|back|reset`, `tally.bump|set`, `poll.open|close`, `alert.test`, `oracle.say|fate`, `settings`, `clips`, `clip.play|stop|resolve`, `cards`, `card.show|next`, `chat.test` `{ text, user, mod }`, `ping`.

Sources → panel: `hello` (2s heartbeat, plus HUD-only `totals`, `card`, and `clip` / `clipPlays`), `ack` `{ forId, forType, role }`, `clip.meta`, `chat.result` `{ forId, role, view, visible, outcome }`. Every `hello` also carries `visible` / `visibleKnown`: OBS only reports visibility on a *change*, so the HUD yields clips only to a scene source OBS has actually confirmed on air.

Source → sources: `follow.sync` carries the shared listener status and recent follow events. No auto-ack for this heartbeat. `hello` also carries `followNotice` and `twitchNotice` for admin-only diagnostics. `src/bus/follows.ts` owns cross-source coordination; only the Web Lock holder starts EventSub, and it closes the socket before releasing ownership. Missing lock support fails visibly in the dock instead of creating duplicate sockets.

Every source receives every command on purpose (HUD banner + scene shooting star stay in step). Inapplicable handlers no-op.

**Anything that must happen once is claimed** (`claimOnce` in `src/overlay/claim.ts`: Web Lock + an id ring) on the Twitch message id, or the bus message id for dock buttons. A clip and a cooldown reply both go through it. A source that might be on air but can't prove it (`visibleKnown` false) waits 400ms before claiming, so the one actually on screen wins.

**`handle()` returns a `CommandOutcome`** for every `!command` (null for plain chat). The dock tester (`chat.test`) shows them per source, and an outcome with `leftMs` is a timer the viewer is told about in chat. Keep new gates returning a reason, never a bare `return`. A new command also gets a row in `src/config/commands.ts` (the dock's list); `commands.test.ts` fails if a row's *who* disagrees with handle().

**The `settings` message is deliberately partial.** The panel has no UI for `brbMinutes` / `fullMoonMessages` / `bigCheer`, and `mergeSettings` only takes keys that are present and correctly typed, so those survive. Sending a full object would clobber them — there's a test.

## Design

Tokens in `src/design/tokens.css`: `--violet #7A2FF2`, `--deep #3D0F8A`, `--rune #A97BFF`, `--cream #F3EEE4`, `--ember #E8A33D` (via `--accent-gain`).

**All geometry lives in `src/design/stage.ts`** — the canvas draws, the star keep-out test and the `?guide=1` boxes read the same constants, so a lane can only move in one place. 1920×1080 stage, CSS-scaled to the source.

HUD must stay out of PoE's UI; the away scene must stay out of the HUD's lanes (it is layered underneath in OBS):

- strip `x520 y16 520×76` (moon, one rotating command tip from `HUD_TIPS`, tallies only once non-zero; dimmed to .55 unless chat is quiet, a tally moved or the moon filled. The left rail and session clock were removed 2026-12-19 as unused) · goals `x520 y100 520×50` · notice `x26 y96` · banner `x680 y410 560×202` (centred on the stage, poll on top, banner from y480; moved from bottom-left 2026-11-23 so it never meets the support card and camera) · lab card `x1252 y18 376×170` (lab date only; sits over the inventory panel when open, by choice) · support card `x601 y704 320×176` (default only, left of the gameplay camera at about x937–1529 y743–1080; the dock moves it) · loot `x130 y190 520×480` (where `!loot` tooltips land — `fun/items.ts` is the item data, `fun/loot.ts` rolls it and sums the tooltip height the spot picker reserves; open ground left of the banner, clear of every lane and PoE zone — `fun.test.ts` checks) · HUD clip pip `x1252 y252 644×362` (under the lab card to 24px off the right edge; covers the minimap, by choice 2026-11-25; stands down while an away state is up) 

The away scene is layered under the HUD, so it clears every lane above — but it must also work with no HUD over it, so it draws its own banner and poll (in the HUD's banner lane), balloons, rain, loot (`AWAY_LOOT x700 y160 520×700`, the open middle; the picker treats the banner lane as ground already taken) and support card. A HUD stands back from all of those while an away state is up or a scene is confirmed on air (`hudYields`; `handle()` sees it as `deps.handsOff()`), so the layered setup never doubles them. It has the lounge's shape with no camera (2026-12-19), `AWAY_ZONES`: moon `cx150 cy162 r64` (top-left; in from the corner so the countdown ring clears the edge) · title / timer `x100 y330 560×330` · goals `x100 y700 520×140` (all left of the banner lane at x680) · live chat `x1250 y200 620×640` (right of the banner lane, under the lab lane) · guide/prompt `x1160 y866 740×164` · support card `x100 y870` · clip pip `x1250 y345 620×349` (mid-chat; the chat hides while a clip plays)

Chill has no HUD over it, so it uses its own set (`CONFIG.camera` drives the first):

- camera `x190 y110 860×860` (the **circle inscribed** in that square: cx620 cy540 r430; `CHILL_CAMERA` and `CONFIG.camera` must agree — a test checks) · then one column right of it, centred on x1480: title stack `x1140 y70 680×216` · banner `x1140 y96 680×160` (over the nameplate while it is up — the name can step aside, chat can't; the cloth gets an opaque backing in chill) · live chat `x1160 y310 640×530` · clip pip `x1160 y395 640×360` (mid-chat; the chat hides while a clip plays) · guide/prompt `x1100 y866 760×164` (40px wider than the column each side so five cards fit) · moon `cx120 cy150 r64` (the top-left corner the camera circle leaves free) · support card `x12 y894` (the bottom-left corner, just off the camera ring)

The camera is the hero (2026-12-19): the sky is lit from it, it has a rim glow, and the moon is small, dimmed and in the corner so it never outshines the face. Stars test the camera as a circle, not its square, so the corners around it stay sky. Shown commands, on the lounge and away scenes, are `!rain`, `!balloons`, `!fate`, `!clip` (when clips are in rotation) and `!wave` — `engine/prompts.ts`; the other commands still work, they just aren't advertised.

`?guide=1` draws them (`?mode=chill&guide=1` for the chill set).

`?banner=x,y[,w]` moves the alert banner for one source, so each OBS scene can place it. `bannerOverride()` in `stage.ts` parses and clamps it, and the same rect feeds the banner's inline position, the star keep-out and the guide box. Malformed values return null (banner stays in its lane) — a typo must not pin it to 0,0. On an away source the override is *added* to the HUD lanes rather than replacing the banner lane, because the poll shares that lane and does not move.

## Conventions

- Edit `CONFIG` in `src/config/config.ts` for channel/cooldowns/copy. Everything else is the product.
- Comments explain how/why (OBS quirks, why ember is reserved, why an ordering is load-bearing). Do not add comments that summarise the change you just made.
- Chat-sourced strings go through `esc()` before any `dangerouslySetInnerHTML`. Only `director/copy.ts` output and the author-written prompt arrays are allowed near it.
- Effects that open sockets or start timers must be idempotent — StrictMode double-mounts them in dev, and OBS re-shows sources in production.
- `eslint.config.mjs` downgrades four React Compiler rules to warnings, with the reasoning inline. Everything else, including `rules-of-hooks` and `exhaustive-deps`, is an error.
- After a deploy, sources need **Refresh cache of current page** or they keep running the old bundle. Diagnostics distinguishes isolated storage from a stale cache.

<!-- BEGIN:nextjs-agent-rules -->

# This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->
