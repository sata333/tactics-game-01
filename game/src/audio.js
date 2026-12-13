// Tiny generated WebAudio sound effects. No audio files, no network.
let ctx = null;
let muted = false;
let unlocked = false;
// Browsers block AudioContext before a user gesture; stay silent until then.
if (typeof window !== 'undefined') {
  const unlock = () => { unlocked = true; };
  window.addEventListener('pointerdown', unlock, { once: true });
  window.addEventListener('keydown', unlock, { once: true });
}

function ensureCtx() {
  if (!unlocked) return null;
  if (!ctx) {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    ctx = new AC();
  }
  if (ctx.state === 'suspended') ctx.resume();
  return ctx;
}

function tone(freq, dur, type = 'sine', gain = 0.12, slideTo = null, delay = 0) {
  const ac = ensureCtx();
  if (!ac || muted) return;
  const t0 = ac.currentTime + delay;
  const osc = ac.createOscillator();
  const g = ac.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t0);
  if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t0 + dur);
  g.gain.setValueAtTime(gain, t0);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  osc.connect(g).connect(ac.destination);
  osc.start(t0);
  osc.stop(t0 + dur + 0.02);
}

export const sfx = {
  get muted() { return muted; },
  toggleMute() { muted = !muted; return muted; },
  select() { tone(660, 0.07, 'triangle', 0.06); },
  move() { tone(220, 0.12, 'sine', 0.05, 330); },
  hit() { tone(160, 0.16, 'square', 0.1, 70); tone(90, 0.2, 'sine', 0.14, 50); },
  crit() { tone(880, 0.22, 'sawtooth', 0.1, 220); tone(120, 0.3, 'square', 0.12, 60, 0.03); },
  miss() { tone(520, 0.18, 'sine', 0.07, 240); },
  heal() { tone(523, 0.18, 'sine', 0.08); tone(784, 0.24, 'sine', 0.08, null, 0.1); },
  splash() { tone(300, 0.35, 'sine', 0.13, 80); tone(1200, 0.2, 'triangle', 0.05, 500, 0.05); },
  death() { tone(392, 0.3, 'triangle', 0.1, 98); },
  turn() { tone(440, 0.1, 'triangle', 0.06); tone(587, 0.12, 'triangle', 0.06, null, 0.09); },
  victory() { [523, 659, 784, 1046].forEach((f, i) => tone(f, 0.32, 'triangle', 0.11, null, i * 0.14)); },
  defeat() { [392, 330, 262, 196].forEach((f, i) => tone(f, 0.36, 'triangle', 0.1, null, i * 0.16)); },
};
