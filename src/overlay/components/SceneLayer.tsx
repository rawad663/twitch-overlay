"use client";

import { useEffect, useRef } from "react";
import type { SceneStatus } from "../engine/types";
import { PROMPT_MS, chillCommands, promptsFor } from "../engine/prompts";
import { useRotation } from "../hooks/useRotation";
import s from "../overlay.module.css";

/** The rotating prompt, crossfaded so nothing ever pops. */
function Prompt({
  mode,
  chill,
  hushed,
  clipsOn,
}: {
  mode: string;
  chill: boolean;
  hushed: boolean;
  clipsOn: boolean;
}) {
  const prompts = promptsFor(mode, chill, clipsOn);
  const { i, out } = useRotation(prompts.length, PROMPT_MS);

  return (
    <div className={`${s.scPrompt} ${chill ? s.chillPrompt : ""} ${hushed ? s.hushed : ""}`}>
      <div className={s.scPromptLabel}>{chill ? "Try it in chat" : "While you wait"}</div>
      <div
        className={`${s.scPromptText} ${out ? s.out : ""}`}
        dangerouslySetInnerHTML={{ __html: prompts[i] ?? "" }}
      />
    </div>
  );
}

/**
 * The scene's DOM layer — everything that is not the canvas. The engine drives
 * it through a throttled status snapshot, so this re-renders a few times a
 * second rather than sixty.
 */
export function SceneLayer({
  status,
  mode,
  chill,
  guideOn,
  clipsOn,
  clipPlaying,
  onCanvas,
}: {
  status: SceneStatus;
  mode: string;
  chill: boolean;
  guideOn: boolean;
  clipsOn: boolean;
  clipPlaying: boolean;
  onCanvas: (el: HTMLCanvasElement | null) => void;
}) {
  const ref = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    onCanvas(ref.current);
    return () => onCanvas(null);
  }, [onCanvas]);

  return (
    <div className={s.scene}>
      <canvas ref={ref} className={s.sky} width={1920} height={1080} />
      <div className={s.layer}>
        {!chill && (
          <>
            <div className={s.scStatus}>
              <div className={s.scKicker}>{status.kicker}</div>
              <div className={s.scTitle}>{status.title}</div>
              <div className={`${s.scTimer} ${s.num} ${status.over ? s.over : ""}`}>
                {status.timer}
              </div>
              <div className={s.scSub}>{status.sub}</div>
            </div>

            <div className={s.scGoals}>
              {status.goals.map((g) => (
                <div key={g.label} className={`${s.goal} ${g.done ? s.done : ""}`}>
                  <div className={s.goalRow}>
                    <span>{g.label}</span>
                    <b className={s.num}>
                      {g.value} / {g.target}
                    </b>
                  </div>
                  <div className={s.bar}>
                    <i style={{ width: `${Math.min(100, (g.value / Math.max(1, g.target)) * 100)}%` }} />
                  </div>
                </div>
              ))}
            </div>
          </>
        )}

        {/* In chill the key remounts the lines each time the cards step aside,
            so every pass starts at the first and runs its three in order. */}
        <Prompt
          key={chill && guideOn ? "cards" : "lines"}
          mode={mode}
          chill={chill}
          hushed={(chill && guideOn) || clipPlaying}
          clipsOn={clipsOn}
        />

        {chill && (
          <div className={`${s.scGuide} ${guideOn ? s.on : ""}`}>
            <div className={s.scGuideLabel}>Chat commands</div>
            <div className={s.scGuideList}>
              {chillCommands(clipsOn).map((c) => (
                <div key={c.c} className={s.cmd}>
                  <span className={s.c}>{c.c}</span>
                  <span className={s.d}>{c.d}</span>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
