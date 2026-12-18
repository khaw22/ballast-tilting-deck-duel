// BALLAST sound: tiny original WebAudio bleeps, no audio files.
// Strike = low thud, combo = rising chime, leak = drip, win/lose = jingles.

let ctx = null;
let muted = false;

function ensureCtx() {
  if (!ctx) {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (AC) ctx = new AC();
  }
  if (ctx && ctx.state === 'suspended') ctx.resume();
  return ctx;
}

export function setMuted(value) { muted = value; }
export function isMuted() { return muted; }

function tone(freq, dur, type = 'sine', gain = 0.12, when = 0, slideTo = null) {
  if (muted) return;
  const ac = ensureCtx();
  if (!ac) return;
  const t0 = ac.currentTime + when;
  const osc = ac.createOscillator();
  const g = ac.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t0);
  if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t0 + dur);
  g.gain.setValueAtTime(gain, t0);
  g.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
  osc.connect(g).connect(ac.destination);
  osc.start(t0);
  osc.stop(t0 + dur + 0.02);
}

export function soundPlay() { tone(520, 0.07, 'triangle', 0.08); }
export function soundStrike() { tone(140, 0.16, 'square', 0.10, 0, 70); }
export function soundBroadside() { tone(90, 0.3, 'sawtooth', 0.12, 0, 45); tone(220, 0.12, 'square', 0.06, 0.02, 110); }
export function soundBallast() { tone(300, 0.14, 'sine', 0.09, 0, 420); }
export function soundCombo() { tone(660, 0.1, 'triangle', 0.1); tone(880, 0.12, 'triangle', 0.1, 0.07); tone(1180, 0.16, 'triangle', 0.09, 0.14); }
export function soundLeak() { tone(900, 0.09, 'sine', 0.07, 0, 300); }
export function soundWin() { [523, 659, 784, 1046].forEach((f, i) => tone(f, 0.18, 'triangle', 0.11, i * 0.11)); }
export function soundLose() { [392, 330, 262, 196].forEach((f, i) => tone(f, 0.22, 'sawtooth', 0.07, i * 0.14)); }
export function soundDraft() { tone(740, 0.1, 'triangle', 0.09); tone(990, 0.14, 'triangle', 0.09, 0.08); }
