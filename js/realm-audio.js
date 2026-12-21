import {createScore} from './realm-soundscape.js';
// Procedural Realm Quest audio. Combat cues are layered Web Audio graphs —
// no sample files — with a limiter so stacked hits stay clean.

export const DEFAULT_MUSIC = 25;
export const DEFAULT_AMBIENCE = 20;

let ctx = null;
let master = null;
let sfxBus = null;
let effectsVolume = .72;
export function setEffects(flags) {
  effectsVolume = .72 * mixLevel(flags,'effects') / 100;
  if (sfxBus) sfxBus.gain.setTargetAtTime(effectsVolume,ctx.currentTime,.015);
}
let noiseBuf = null;
let unlocked = false;
let punchStep = 0;
let kickStep = 0;

export function mixLevel(flags, key) {
  const fallback = key === 'effects' ? 100 : key === 'ambience' ? DEFAULT_AMBIENCE : DEFAULT_MUSIC;
  if (!flags || flags[key] == null || flags[key] === '') return fallback;
  const value = Number(flags[key]);
  if (!Number.isFinite(value)) return fallback;
  return Math.max(0, Math.min(100, value));
}

function finite(value, fallback) {
  return Number.isFinite(value) ? value : fallback;
}

function vary(amount = 0.08) {
  return 1 + (Math.random() * 2 - 1) * amount;
}

function context() {
  if (typeof window === 'undefined') return null;
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return null;
  if (!ctx) {
    ctx = new AC();
    master = ctx.createGain();
    master.gain.value = 0.86;
    const limiter = ctx.createDynamicsCompressor();
    limiter.threshold.value = -10;
    limiter.knee.value = 8;
    limiter.ratio.value = 10;
    limiter.attack.value = 0.003;
    limiter.release.value = 0.12;
    const clip = ctx.createWaveShaper();
    const curve = new Float32Array(2048);
    for (let i = 0; i < curve.length; i++) {
      const x = (i * 2) / (curve.length - 1) - 1;
      curve[i] = Math.tanh(x * 1.12);
    }
    clip.curve = curve;
    clip.oversample = '2x';
    sfxBus = ctx.createGain();
    sfxBus.gain.value = effectsVolume;
    sfxBus.connect(limiter);
    limiter.connect(clip);
    clip.connect(master);
    master.connect(ctx.destination);
    const length = Math.max(1, Math.floor(ctx.sampleRate * 1.6));
    noiseBuf = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = noiseBuf.getChannelData(0);
    for (let i = 0; i < length; i++) data[i] = Math.random() * 2 - 1;
  }
  if (ctx.state === 'suspended') ctx.resume().catch(() => {});
  return ctx;
}

export function unlockAudio() {
  unlocked = true;
  context();
}

export function audioGraph() {
  return { ctx, master, sfxBus, unlocked, state: ctx?.state || 'closed' };
}

function bus() {
  const audio = context();
  if (!audio || !sfxBus) return null;
  return { audio, dest: sfxBus, now: audio.currentTime };
}

function envGain(audio, dest, now, duration, peak, attack = 0.008) {
  const gain = audio.createGain();
  const safePeak = Math.max(0.001, finite(peak, 0.2));
  const safeDur = Math.max(0.04, finite(duration, 0.08));
  const safeAtk = Math.min(safeDur * 0.45, Math.max(0.002, finite(attack, 0.008)));
  gain.gain.setValueAtTime(0.0001, now);
  gain.gain.exponentialRampToValueAtTime(safePeak, now + safeAtk);
  gain.gain.exponentialRampToValueAtTime(0.0001, now + safeDur);
  gain.connect(dest);
  return gain;
}

function stopAt(node, time) {
  try { node.stop(time); } catch { /* already stopped */ }
}

function tone({ freq = 440, dur = 0.12, type = 'square', peak = 0.5, slide = 0, dest } = {}) {
  const node = bus();
  if (!node) return;
  const out = dest || node.dest;
  const gain = envGain(node.audio, out, node.now, dur, peak, 0.012);
  const osc = node.audio.createOscillator();
  const start = Math.max(40, finite(freq, 440));
  osc.type = type;
  osc.frequency.setValueAtTime(start, node.now);
  if (slide) {
    osc.frequency.exponentialRampToValueAtTime(Math.max(40, start + slide), node.now + dur);
  }
  osc.connect(gain);
  osc.start(node.now);
  stopAt(osc, node.now + dur + 0.03);
}

function noiseBurst({
  dur = 0.1, peak = 0.3, type = 'highpass', freq = 900, endFreq, q = 0.7, dest
} = {}) {
  const node = bus();
  if (!node || !noiseBuf) return;
  const out = dest || node.dest;
  const gain = envGain(node.audio, out, node.now, dur, peak, 0.004);
  const src = node.audio.createBufferSource();
  src.buffer = noiseBuf;
  src.playbackRate.value = vary(0.06);
  const filter = node.audio.createBiquadFilter();
  filter.type = type;
  filter.Q.value = finite(q, 0.7);
  const start = Math.max(40, finite(freq, 900));
  filter.frequency.setValueAtTime(start, node.now);
  if (endFreq) {
    filter.frequency.exponentialRampToValueAtTime(Math.max(40, finite(endFreq, start)), node.now + dur);
  }
  src.connect(filter);
  filter.connect(gain);
  src.start(node.now);
  stopAt(src, node.now + dur + 0.02);
}

function bodyTone({ freq = 140, dur = 0.12, peak = 0.3, slide = -40, type = 'sine' } = {}) {
  tone({ freq: freq * vary(0.05), dur, type, peak, slide });
}

const SWINGS = {
  jab: { dur: 0.11, peak: 0.22, freq: 2400, endFreq: 980, q: 1.4, body: 420, bodyPeak: 0.06 },
  punch: { dur: 0.12, peak: 0.24, freq: 2100, endFreq: 860, q: 1.2, body: 360, bodyPeak: 0.07 },
  cross: { dur: 0.14, peak: 0.28, freq: 1680, endFreq: 620, q: 1.1, body: 280, bodyPeak: 0.1 },
  kick: { dur: 0.17, peak: 0.3, freq: 980, endFreq: 280, q: 0.9, body: 180, bodyPeak: 0.12 },
  frontkick: { dur: 0.16, peak: 0.3, freq: 1100, endFreq: 320, q: 0.95, body: 190, bodyPeak: 0.12 },
  roundhouse: { dur: 0.2, peak: 0.34, freq: 820, endFreq: 210, q: 0.8, body: 150, bodyPeak: 0.15 },
  diving: { dur: 0.22, peak: 0.36, freq: 1400, endFreq: 180, q: 0.75, body: 120, bodyPeak: 0.16 },
  dash: { dur: 0.15, peak: 0.26, freq: 1500, endFreq: 480, q: 1.0, body: 240, bodyPeak: 0.08 },
  special: { dur: 0.24, peak: 0.28, freq: 760, endFreq: 2100, q: 1.6, body: 520, bodyPeak: 0.1 },
  blast: { dur: 0.24, peak: 0.28, freq: 760, endFreq: 2100, q: 1.6, body: 520, bodyPeak: 0.1 }
};

function resolveSwing(kind) {
  if (kind === 'punch' || kind == null) {
    punchStep += 1;
    return punchStep % 2 ? 'jab' : 'cross';
  }
  if (kind === 'kick') {
    kickStep += 1;
    return kickStep % 2 ? 'frontkick' : 'roundhouse';
  }
  return SWINGS[kind] ? kind : 'jab';
}

function weightOf(opts = {}) {
  const id = opts.id || opts.weight || 'punch';
  if (opts.crit || opts.ko) return 1.35;
  if (id === 'special' || id === 'blast') return 1.22;
  if (id === 'dash' || id === 'diving' || id === 'roundhouse') return 1.18;
  if (id === 'kick' || id === 'frontkick') return 1.08;
  if (id === 'cross') return 0.92;
  return 0.78;
}

function impact({ weight = 1, taken = false, crack = 1 } = {}) {
  const w = Math.max(0.55, finite(weight, 1));
  const dull = taken ? 0.78 : 1;
  bodyTone({ freq: (taken ? 62 : 78) / Math.sqrt(w), dur: 0.16 + w * 0.06, peak: 0.34 * w * dull, slide: -28, type: 'sine' });
  bodyTone({ freq: (taken ? 150 : 210) * vary(0.04), dur: 0.09 + w * 0.03, peak: 0.28 * w * dull, slide: taken ? -70 : -90, type: taken ? 'triangle' : 'sine' });
  noiseBurst({
    dur: 0.045 + w * 0.02,
    peak: 0.22 * w * crack * (taken ? 0.7 : 1),
    type: 'bandpass',
    freq: taken ? 1400 : 2400 * vary(0.08),
    endFreq: taken ? 700 : 1100,
    q: taken ? 0.8 : 1.3
  });
}

export const sfx = {
  chirp(notes) {
    const pitch=vary(.04);
    notes.forEach(([freq,slide,dur],i) => {
      const sing=()=>tone({freq:freq*pitch,slide:slide*pitch,dur,type:'sine',peak:.18});
      if(i) setTimeout(sing,i*125);
      else sing();
    });
  },
  warning(ranged) {
    tone({freq:ranged?494:330,dur:.14,type:'sine',peak:.14});
  },
  bell() {
    [392,494,587].forEach((freq,i)=>setTimeout(()=>{
      const dur=i===2?2.2:.62;
      tone({freq,dur,type:'sine',peak:.54});
      tone({freq:freq*2.04,dur:dur*.6,type:'sine',peak:.16});
    },230+340*i));
  },
  swing(kind) {
    const spec = SWINGS[resolveSwing(kind)] || SWINGS.jab;
    const pitch = vary(0.09);
    noiseBurst({
      dur: spec.dur,
      peak: spec.peak,
      type: 'bandpass',
      freq: spec.freq * pitch,
      endFreq: spec.endFreq * pitch,
      q: spec.q
    });
    bodyTone({ freq: spec.body * pitch, dur: spec.dur * 0.85, peak: spec.bodyPeak, slide: spec.endFreq - spec.freq > 0 ? 180 : -80, type: 'triangle' });
  },
  hit(opts = {}) {
    const weight = weightOf(opts);
    impact({ weight, taken: false, crack: opts.id === 'special' || opts.id === 'blast' ? 1.25 : 1 });
    if (opts.crit) bodyTone({ freq: 96, dur: 0.22, peak: 0.22, slide: -40, type: 'sine' });
  },
  block(opts = {}) {
    const taken = !!opts.taken;
    noiseBurst({ dur: 0.055, peak: taken ? 0.2 : 0.26, type: 'highpass', freq: 1800, q: 0.7 });
    bodyTone({ freq: taken ? 240 : 310, dur: 0.07, peak: 0.2, slide: -40, type: 'square' });
    bodyTone({ freq: 130, dur: 0.1, peak: 0.16, slide: -30, type: 'sine' });
  },
  hurt(opts = {}) {
    impact({ weight: weightOf(opts) * 0.95, taken: true, crack: 0.65 });
    bodyTone({ freq: 190, dur: 0.14, peak: 0.12, slide: -80, type: 'sawtooth' });
  },
  ko(opts = {}) {
    const taken = !!opts.taken;
    impact({ weight: 1.45, taken, crack: taken ? 0.8 : 1.15 });
    bodyTone({ freq: taken ? 70 : 88, dur: 0.38, peak: 0.32, slide: -36, type: 'sine' });
    tone({ freq: taken ? 220 : 330, dur: 0.28, type: 'triangle', peak: 0.16, slide: taken ? -120 : -80 });
  },
  pickup() {
    tone({ freq: 660, dur: 0.08, type: 'triangle', peak: 0.35, slide: 220 });
    tone({ freq: 990, dur: 0.12, type: 'sine', peak: 0.28, slide: 80 });
  },
  xp() { tone({ freq: 784, dur: 0.1, type: 'triangle', peak: 0.3, slide: 120 }); },
  level() {
    [523, 659, 784, 1046].forEach((freq, i) => {
      setTimeout(() => tone({ freq, dur: 0.16, type: 'triangle', peak: 0.4 }), i * 90);
    });
  },
  jump() { tone({ freq: 340, dur: 0.1, type: 'sine', peak: 0.22, slide: 160 }); },
  land() { tone({ freq: 180, dur: 0.08, type: 'sine', peak: 0.2, slide: -60 }); },
  fly() { tone({ freq: 480, dur: 0.18, type: 'sine', peak: 0.22, slide: 200 }); },
  ui() { tone({ freq: 700, dur: 0.06, type: 'sine', peak: 0.18 }); }
};

let score;
export function soundscape(area,rain,flags) {
  const music = mixLevel(flags, 'music');
  const ambience = mixLevel(flags, 'ambience');
  if(!area || !(music || ambience)) return score?.pause();
  if(!ctx || !master) return;
  score??=createScore(ctx,master);
  score.update(area,rain,{music,ambience});
}
export function audioScore(){return score;}
