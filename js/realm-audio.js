import {createScore} from './realm-soundscape.js';
// Tiny Web Audio cues. No sample files — oscillators only.

let ctx = null;
let master = null;
let unlocked = false;

function context() {
  if (typeof window === 'undefined') return null;
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return null;
  if (!ctx) {
    ctx = new AC();
    master = ctx.createGain();
    master.gain.value = 0.22;
    master.connect(ctx.destination);
  }
  if (ctx.state === 'suspended') ctx.resume().catch(() => {});
  return ctx;
}

export function unlockAudio() {
  if (unlocked) {
    context();
    return;
  }
  unlocked = true;
  context();
}

function envGain(duration, peak = 0.9) {
  const audio = context();
  if (!audio || !master) return null;
  const gain = audio.createGain();
  const now = audio.currentTime;
  gain.gain.setValueAtTime(0.0001, now);
  gain.gain.exponentialRampToValueAtTime(Math.max(0.001, peak), now + 0.015);
  gain.gain.exponentialRampToValueAtTime(0.0001, now + Math.max(0.05, duration));
  gain.connect(master);
  return { audio, gain, now };
}

function tone({ freq = 440, dur = 0.12, type = 'square', peak = 0.5, slide = 0 }) {
  const node = envGain(dur, peak);
  if (!node) return;
  const osc = node.audio.createOscillator();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, node.now);
  if (slide) osc.frequency.exponentialRampToValueAtTime(Math.max(40, freq + slide), node.now + dur);
  osc.connect(node.gain);
  osc.start(node.now);
  osc.stop(node.now + dur + 0.02);
}

function noise(dur = 0.1, peak = 0.3) {
  const node = envGain(dur, peak);
  if (!node) return;
  const length = Math.max(1, Math.floor(node.audio.sampleRate * dur));
  const buffer = node.audio.createBuffer(1, length, node.audio.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < length; i++) data[i] = Math.random() * 2 - 1;
  const src = node.audio.createBufferSource();
  src.buffer = buffer;
  const filter = node.audio.createBiquadFilter();
  filter.type = 'highpass';
  filter.frequency.value = 900;
  src.connect(filter);
  filter.connect(node.gain);
  src.start(node.now);
}

export const sfx = {
  bell() {
    [392,494,587].forEach((freq,i)=>setTimeout(()=>{
      const dur=i===2?2.2:.62;
      tone({freq,dur,type:'sine',peak:.54});
      tone({freq:freq*2.04,dur:dur*.6,type:'sine',peak:.16});
    },230+340*i));
  },
  swing() { noise(0.07, 0.18); tone({ freq: 520, dur: 0.07, type: 'sawtooth', peak: 0.12, slide: 180 }); },
  hit() { tone({ freq: 220, dur: 0.09, type: 'square', peak: 0.45, slide: -80 }); noise(0.06, 0.25); },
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
  if(!area || !(flags.music || flags.ambience)) return score?.pause();
  if(!ctx || !master) return;
  score??=createScore(ctx,master);
  score.update(area,rain,{music:flags.music||0,ambience:flags.ambience||0});
}
export function audioScore(){return score;}
