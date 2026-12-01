"use client";

import { useEffect, useRef, useState } from "react";
import { useBus } from "@/bus/useBus";
import { readJSON, writeJSON } from "@/bus/storage";
import { DEFAULT_SETTINGS } from "@/config/config";
import { loadSettings, mergeSettings, persistSettings } from "@/config/settings";
import { CHATTER_CUE } from "../audio/cues";
import { Sound } from "../audio/sound";
import { Irc, type IrcStatus } from "../chat/irc";
import { claimOnce } from "../claim";
import { DING_KEY, DingLedger, parseDing } from "./ding";
import s from "./ding.module.css";

type Last = { user: string; at: number } | null;

/**
 * `?mode=ding` — the streamer's private new-chatter ding.
 *
 * Its own source so that OBS can monitor it without outputting it: in
 * Advanced Audio Properties it is "Monitor Only (mute output)", which no other
 * overlay source can be, because their alert sounds belong on stream. It draws
 * nothing in OBS, keeps its own chat connection and ledger, and never sets a
 * bus role: it says no `hello`, so it never shows up as a HUD or scene.
 *
 * Every chime is claimed on the Twitch message id, so a second ding source
 * added by mistake still plays each viewer once.
 */
export function DingLayer({ demo, inOBS }: { demo: boolean; inOBS: boolean }) {
  // no role: a role would auto-ack every settings tick; ding.test acks by hand
  const bus = useBus();
  const [status, setStatus] = useState<IrcStatus>(demo ? "demo" : "connecting");
  const [last, setLast] = useState<Last>(null);
  const [settings, setSettings] = useState(() => loadSettings(DEFAULT_SETTINGS));
  const sound = useRef<Sound | null>(null);

  useEffect(() => {
    sound.current ??= new Sound(settings.dingVolume, settings.dingMuted);
    sound.current.configure(settings.dingVolume, settings.dingMuted);
  }, [settings.dingVolume, settings.dingMuted]);

  useEffect(() => {
    if (!bus) return;
    const offSettings = bus.on("settings", (p) => {
      setSettings((cur) => {
        const next = mergeSettings(cur, p);
        persistSettings(next);
        return next;
      });
    });
    const offTest = bus.on("ding.test", (_p, msg) => {
      sound.current?.play(CHATTER_CUE);
      bus.send("ack", { forId: msg.id, forType: msg.type });
    });
    return () => {
      offSettings();
      offTest();
    };
  }, [bus]);

  useEffect(() => {
    if (demo) return;
    const ledger = DingLedger.from(parseDing(readJSON<unknown>(DING_KEY)));
    const irc = new Irc((m) => {
      if (m.kind !== "chat" || !ledger.see(m.login)) return;
      writeJSON(DING_KEY, ledger.dump());
      void claimOnce(`ding:${m.id}`).then((mine) => {
        if (!mine) return;
        sound.current?.play(CHATTER_CUE);
        setLast({ user: m.user, at: Date.now() });
      });
    }, setStatus);
    irc.connect();
    return () => irc.destroy();
  }, [demo]);

  // In OBS this source is audio only: anything drawn here would be on stream.
  if (inOBS) return null;

  return (
    <div className={s.panel}>
      <b>New-chatter ding</b>
      <span>
        chat: {status} · {settings.dingMuted ? "muted" : `volume ${Math.round(settings.dingVolume * 100)}%`}
      </span>
      <span>{last ? `last: ${last.user} at ${new Date(last.at).toLocaleTimeString()}` : "no new chatter yet"}</span>
      <span className={s.hint}>
        Draws nothing in OBS. Set this source to Monitor Only (mute output) so only you hear it.
      </span>
      <button type="button" className={s.button} onClick={() => sound.current?.play(CHATTER_CUE)}>
        Play the ding
      </button>
    </div>
  );
}
