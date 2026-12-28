import { compose, cueGain, cueWet, type Note, type SoundCue } from "./cues";

/**
 * Every alert sound is synthesised with Web Audio. No files: an OBS browser
 * source with a cold cache would otherwise miss the first alert of a stream
 * while it fetched an mp3, and the repo stays text-only.
 *
 * Welcomes and system notices are deliberately silent — they happen often
 * enough that a sound would become noise. Cues follow the banner queue, so a
 * burst of merged follows plays one chime instead of overlapping ones.
 *
 * What gets played is decided in `cues.ts`. This file only knows how to turn a
 * list of notes into oscillators.
 */

/** Shared by every cue on one context: voices → ceiling → master → out. */
type Rig = {
  /** dry input — the ceiling */
  input: AudioNode;
  /** reverb input */
  room: AudioNode;
  /** the dock's volume, after the limiter so turning down never changes the mix */
  master: GainNode;
  noise: AudioBuffer;
};

const rigs = new WeakMap<BaseAudioContext, Rig>();

/** How far past full scale a mix can swing before the ceiling stops telling it apart. */
const CEILING_RANGE = 4;

/** A hall's worth of decaying noise. Cheaper than it looks: built once per context. */
function impulse(ctx: BaseAudioContext, seconds: number) {
  const len = Math.floor(ctx.sampleRate * seconds);
  const buf = ctx.createBuffer(2, len, ctx.sampleRate);
  for (let ch = 0; ch < 2; ch++) {
    const data = buf.getChannelData(ch);
    for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len) ** 2.5;
  }
  return buf;
}

function rigFor(ctx: BaseAudioContext, volume: number): Rig {
  const existing = rigs.get(ctx);
  if (existing) return existing;

  const master = ctx.createGain();
  master.gain.value = volume;
  master.connect(ctx.destination);

  /* The ceiling is a tanh curve rather than a DynamicsCompressorNode. A
     compressor lets the first few ms of a drum through before it reacts, and
     adds makeup gain that lifts the quiet cues toward the loud ones — which
     flattens the ladder this whole file exists to produce. tanh is instant, can
     never exceed full scale, leaves a small cheer untouched, and the harder a
     raid leans on it the denser it gets. A shaper only reads -1..1, so the
     signal is scaled into that range first. */
  const limiter = ctx.createGain();
  limiter.gain.value = 1 / CEILING_RANGE;
  const shaper = ctx.createWaveShaper();
  const curve = new Float32Array(4097);
  for (let i = 0; i < curve.length; i++) {
    curve[i] = Math.tanh(((i / (curve.length - 1)) * 2 - 1) * CEILING_RANGE);
  }
  shaper.curve = curve;
  shaper.oversample = "4x";
  limiter.connect(shaper).connect(master);

  // the drums stay out of the reverb, or every raid turns to mud
  const room = ctx.createBiquadFilter();
  room.type = "highpass";
  room.frequency.value = 280;
  const hall = ctx.createConvolver();
  hall.buffer = impulse(ctx, 2.4);
  room.connect(hall).connect(limiter);

  const noise = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
  const data = noise.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;

  const rig = { input: limiter, room, master, noise };
  rigs.set(ctx, rig);
  return rig;
}

/** [frequency ratio, level, share of the note's length] — inharmonic, so it rings like metal. */
const BELL_PARTIALS = [
  [1, 1, 1],
  [2, 0.35, 0.6],
  [2.76, 0.22, 0.35],
  [5.4, 0.1, 0.2],
] as const;

function bell(ctx: BaseAudioContext, out: AudioNode, n: Note, at: number) {
  for (const [ratio, level, life] of BELL_PARTIALS) {
    const f = n.f * ratio;
    if (f > 12000) continue;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = "sine";
    osc.frequency.setValueAtTime(f, at);
    g.gain.setValueAtTime(0, at);
    g.gain.linearRampToValueAtTime(n.g * level, at + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0001, at + n.dur * life);
    osc.connect(g).connect(out);
    osc.start(at);
    osc.stop(at + n.dur * life + 0.02);
  }
}

/** Three detuned saws behind a filter that opens on the attack — the fanfare voice. */
function brass(ctx: BaseAudioContext, out: AudioNode, n: Note, at: number) {
  const filter = ctx.createBiquadFilter();
  filter.type = "lowpass";
  filter.Q.value = 0.7;
  filter.frequency.setValueAtTime(n.f * 1.5, at);
  filter.frequency.linearRampToValueAtTime(Math.min(n.f * 7, 9000), at + 0.05);
  filter.frequency.exponentialRampToValueAtTime(n.f * 2.2, at + n.dur);

  const g = ctx.createGain();
  g.gain.setValueAtTime(0, at);
  g.gain.linearRampToValueAtTime(n.g, at + 0.025);
  g.gain.exponentialRampToValueAtTime(n.g * 0.6, at + n.dur * 0.65);
  g.gain.exponentialRampToValueAtTime(0.0001, at + n.dur);
  filter.connect(g).connect(out);

  for (const cents of [-11, 0, 11]) {
    const osc = ctx.createOscillator();
    const part = ctx.createGain();
    osc.type = "sawtooth";
    osc.frequency.setValueAtTime(n.f, at);
    osc.detune.setValueAtTime(cents, at);
    part.gain.value = 1 / 3;
    osc.connect(part).connect(filter);
    osc.start(at);
    osc.stop(at + n.dur + 0.02);
  }
}

/**
 * A drum: a pitch that falls from `f` as it decays. Triangle rather than sine,
 * and it stops at 48Hz — most viewers are on laptop speakers or earbuds that
 * can't reproduce a pure sub-bass thump at all.
 */
function boom(ctx: BaseAudioContext, out: AudioNode, n: Note, at: number) {
  const osc = ctx.createOscillator();
  const g = ctx.createGain();
  osc.type = "triangle";
  osc.frequency.setValueAtTime(n.f, at);
  osc.frequency.exponentialRampToValueAtTime(48, at + 0.16);
  g.gain.setValueAtTime(0, at);
  g.gain.linearRampToValueAtTime(n.g, at + 0.004);
  g.gain.exponentialRampToValueAtTime(0.0001, at + n.dur);
  osc.connect(g).connect(out);
  osc.start(at);
  osc.stop(at + n.dur + 0.02);
}

function noiseSource(ctx: BaseAudioContext, rig: Rig, at: number, dur: number) {
  const src = ctx.createBufferSource();
  src.buffer = rig.noise;
  src.loop = true;
  // a different slice each time, so two crashes never phase against each other
  src.start(at, Math.random() * (rig.noise.duration - 0.1));
  src.stop(at + dur + 0.06);
  return src;
}

/** Wind rushing up into whatever lands next. Cuts dead on the downbeat. */
function rise(ctx: BaseAudioContext, rig: Rig, out: AudioNode, n: Note, at: number) {
  const filter = ctx.createBiquadFilter();
  filter.type = "bandpass";
  filter.Q.value = 1.2;
  filter.frequency.setValueAtTime(n.f, at);
  filter.frequency.exponentialRampToValueAtTime(7000, at + n.dur);
  const g = ctx.createGain();
  g.gain.setValueAtTime(0.0001, at);
  g.gain.exponentialRampToValueAtTime(n.g, at + n.dur);
  g.gain.linearRampToValueAtTime(0, at + n.dur + 0.04);
  noiseSource(ctx, rig, at, n.dur).connect(filter).connect(g).connect(out);
}

function crash(ctx: BaseAudioContext, rig: Rig, out: AudioNode, n: Note, at: number) {
  const filter = ctx.createBiquadFilter();
  filter.type = "highpass";
  filter.frequency.value = n.f;
  const g = ctx.createGain();
  g.gain.setValueAtTime(0, at);
  g.gain.linearRampToValueAtTime(n.g, at + 0.003);
  g.gain.exponentialRampToValueAtTime(0.0001, at + n.dur);
  noiseSource(ctx, rig, at, n.dur).connect(filter).connect(g).connect(out);
}

/**
 * Schedule one cue on any context. Takes a BaseAudioContext so the same code
 * runs on an OfflineAudioContext — that is how the ladder's real loudness is
 * measured, since nothing in node can hear.
 */
export function renderCue(ctx: BaseAudioContext, cue: SoundCue, volume: number, at: number) {
  const rig = rigFor(ctx, volume);

  const bus = ctx.createGain();
  bus.gain.value = cueGain(cue);
  bus.connect(rig.input);
  const send = ctx.createGain();
  send.gain.value = cueWet(cue);
  bus.connect(send).connect(rig.room);

  for (const n of compose(cue)) {
    const t = at + n.at;
    switch (n.v) {
      case "bell":
        bell(ctx, bus, n, t);
        break;
      case "brass":
        brass(ctx, bus, n, t);
        break;
      case "boom":
        boom(ctx, bus, n, t);
        break;
      case "rise":
        rise(ctx, rig, bus, n, t);
        break;
      case "crash":
        crash(ctx, rig, bus, n, t);
        break;
    }
  }
}

export class Sound {
  private ctx: AudioContext | null = null;
  private followVisible = true;
  vol: number;
  muted: boolean;

  constructor(volume = 0.5, muted = false) {
    this.vol = volume;
    this.muted = muted;
  }

  /** Apply the dock's current sound settings — to a cue that is still ringing, too. */
  configure(volume: number, muted: boolean) {
    this.vol = volume;
    this.muted = muted;
    const rig = this.ctx && rigs.get(this.ctx);
    if (rig && this.ctx) {
      rig.master.gain.setTargetAtTime(muted ? 0 : volume, this.ctx.currentTime, 0.02);
    }
  }

  /** Every source receives follows; only the one showing the banner should chime. */
  setFollowVisible(visible: boolean) {
    this.followVisible = visible;
  }

  /** Browsers refuse to start audio without a gesture; call this from one. */
  ready() {
    if (this.muted) return null;
    try {
      if (!this.ctx) {
        const Ctor = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
        if (!Ctor) return null;
        this.ctx = new Ctor();
      }
      if (this.ctx.state === "suspended") void this.ctx.resume();
      return this.ctx;
    } catch {
      return null;
    }
  }

  play(cue: SoundCue) {
    if (this.muted) return;
    if (cue.kind === "follow" && (!this.followVisible || document.hidden)) return;
    const ctx = this.ready();
    if (!ctx) return;
    try {
      renderCue(ctx, cue, this.vol, ctx.currentTime + 0.02);
    } catch {
      // a sound must never take a banner down with it
    }
  }
}
