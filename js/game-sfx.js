/**
 * Shared procedural sound effects for the older games and Rubik's Cube.
 * Audio stays locked until a user gesture, and mute is stored site-wide.
 */
(function (global) {
  const MUTE_KEY = 'quizStudioMuted';
  const listeners = new Set();
  const log = [];
  let context = null;
  let master = null;
  let unlocked = false;
  let muted = false;

  try {
    muted = global.localStorage.getItem(MUTE_KEY) === '1';
  } catch (error) {
    muted = false;
  }

  function record(name, played) {
    const entry = { name: String(name), played: !!played, muted, unlocked, at: Date.now() };
    log.push(entry);
    if (log.length > 200) log.shift();
    return entry;
  }

  function ensureContext() {
    if (!unlocked) return null;
    const AudioCtx = global.AudioContext || global.webkitAudioContext;
    if (!AudioCtx) return null;
    if (!context) {
      context = new AudioCtx();
      master = context.createGain();
      master.gain.value = muted ? 0 : 0.2;
      master.connect(context.destination);
    }
    if (context.state === 'suspended') context.resume();
    return context;
  }

  function unlock() {
    unlocked = true;
    ensureContext();
  }

  function tone(frequency, duration, type, volume, delay, endFrequency) {
    const ctx = ensureContext();
    if (!ctx || muted) return;
    const start = ctx.currentTime + (delay || 0);
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type || 'sine';
    osc.frequency.setValueAtTime(frequency, start);
    osc.frequency.exponentialRampToValueAtTime(Math.max(30, endFrequency || frequency), start + duration);
    gain.gain.setValueAtTime(0.0001, start);
    gain.gain.exponentialRampToValueAtTime(volume, start + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + duration);
    osc.connect(gain);
    gain.connect(master);
    osc.start(start);
    osc.stop(start + duration + 0.02);
  }

  const presets = {
    tap() { tone(520, 0.06, 'triangle', 0.08); },
    move() { tone(340, 0.07, 'sine', 0.07, 0, 420); },
    score() { tone(660, 0.09, 'triangle', 0.09, 0, 880); },
    correct() {
      tone(523.25, 0.1, 'sine', 0.09);
      tone(659.25, 0.12, 'sine', 0.09, 0.08);
      tone(783.99, 0.16, 'triangle', 0.08, 0.16);
    },
    wrong() { tone(220, 0.16, 'sawtooth', 0.05, 0, 140); },
    win() {
      tone(392, 0.12, 'triangle', 0.09);
      tone(523.25, 0.12, 'triangle', 0.09, 0.1);
      tone(659.25, 0.18, 'sine', 0.1, 0.2);
    },
    lose() {
      tone(330, 0.14, 'sine', 0.08, 0, 220);
      tone(196, 0.22, 'triangle', 0.07, 0.12, 130);
    },
    cubeTurn() { tone(280, 0.08, 'triangle', 0.07, 0, 360); },
    cubeSolve() {
      tone(440, 0.1, 'sine', 0.09);
      tone(554.37, 0.1, 'sine', 0.09, 0.09);
      tone(659.25, 0.2, 'triangle', 0.1, 0.18);
    },
    simon(index) {
      const freqs = [329.63, 261.63, 220, 164.81];
      tone(freqs[index] || 220, 0.26, 'sine', 0.09);
    },
    fire() { tone(720, 0.04, 'square', 0.035, 0, 540); },
    hit() { tone(240, 0.07, 'triangle', 0.06, 0, 140); },
    hurt() { tone(140, 0.12, 'sawtooth', 0.05, 0, 80); },
    dash() { tone(180, 0.1, 'sine', 0.06, 0, 420); },
    pickup() { tone(880, 0.07, 'sine', 0.05, 0, 1180); },
    boss() {
      tone(110, 0.22, 'sawtooth', 0.06, 0, 70);
      tone(220, 0.18, 'triangle', 0.05, 0.08, 160);
    },
    rotate() { tone(480, 0.05, 'triangle', 0.05, 0, 620); },
    lock() { tone(180, 0.07, 'sine', 0.06, 0, 120); },
    slam() { tone(140, 0.1, 'square', 0.045, 0, 70); },
    hold() { tone(390, 0.08, 'sine', 0.06, 0, 520); },
    line() {
      tone(523.25, 0.08, 'triangle', 0.07);
      tone(659.25, 0.1, 'sine', 0.07, 0.06);
    },
    quad() {
      tone(392, 0.1, 'triangle', 0.08);
      tone(523.25, 0.1, 'triangle', 0.08, 0.08);
      tone(783.99, 0.18, 'sine', 0.09, 0.16);
    }
  };

  let musicTimer = null;
  let musicStep = 0;
  const musicNotes = [196, 233.08, 261.63, 293.66, 261.63, 233.08, 196, 174.61];

  function startMusic() {
    if (musicTimer || !unlocked) return;
    const tick = () => {
      if (muted || !unlocked) return;
      const note = musicNotes[musicStep % musicNotes.length];
      tone(note, 0.26, 'triangle', 0.03);
      if (musicStep % 2 === 0) tone(note / 2, 0.36, 'sine', 0.025);
      musicStep += 1;
      record('music', !muted);
    };
    tick();
    musicTimer = setInterval(tick, 340);
  }

  function stopMusic() {
    if (musicTimer) clearInterval(musicTimer);
    musicTimer = null;
  }

  function play(name, arg) {
    const preset = presets[name];
    if (!preset) {
      record(name, false);
      return false;
    }
    if (!unlocked || muted) {
      record(name, false);
      return false;
    }
    const ctx = ensureContext();
    if (!ctx) {
      record(name, false);
      return false;
    }
    preset(arg);
    record(name, true);
    return true;
  }

  function syncButtons() {
    document.querySelectorAll('[data-sound-toggle]').forEach((button) => {
      button.setAttribute('aria-pressed', muted ? 'true' : 'false');
      button.textContent = muted ? 'Muted' : 'Sound';
      button.setAttribute('aria-label', muted ? 'Unmute game sounds' : 'Mute game sounds');
      button.title = muted ? 'Unmute sounds' : 'Mute sounds';
    });
  }

  function setMuted(next) {
    muted = !!next;
    try {
      global.localStorage.setItem(MUTE_KEY, muted ? '1' : '0');
    } catch (error) { /* storage unavailable */ }
    if (master && context) {
      master.gain.setTargetAtTime(muted ? 0 : 0.2, context.currentTime, 0.02);
    }
    if (muted) stopMusic();
    syncButtons();
    listeners.forEach((listener) => listener(muted));
    return muted;
  }

  function bindToggle(button) {
    if (!button || button.dataset.soundBound === '1') return;
    button.dataset.soundBound = '1';
    button.setAttribute('data-sound-toggle', '');
    button.addEventListener('click', () => {
      unlock();
      setMuted(!muted);
      if (!muted) play('tap');
    });
    syncButtons();
  }

  function mountToggles() {
    document.querySelectorAll('[data-sound-toggle]').forEach(bindToggle);
    syncButtons();
  }

  ['pointerdown', 'keydown', 'touchstart'].forEach((eventName) => {
    global.addEventListener(eventName, unlock, { capture: true, passive: true });
  });

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', mountToggles);
  } else {
    mountToggles();
  }

  global.GameSfx = {
    play,
    unlock,
    setMuted,
    toggleMute() { return setMuted(!muted); },
    isMuted() { return muted; },
    isUnlocked() { return unlocked; },
    bindToggle,
    syncButtons,
    mountToggles,
    onMuteChange(listener) { listeners.add(listener); },
    startMusic,
    stopMusic,
    log
  };
  global.__gameSfxLog = log;
})(window);
