// RUNTUH! — tiny WebAudio sounds. No audio files, no network.
// The context is created lazily on the first user gesture.

let ctx = null;
let muted = false;

function ac() {
  if (!ctx) {
    const AC = window.AudioContext ?? window.webkitAudioContext;
    if (!AC) return null;
    ctx = new AC();
  }
  if (ctx.state === 'suspended') ctx.resume();
  return ctx;
}

export function unlockAudio() {
  ac();
}

export function setMuted(m) {
  muted = m;
}

export function isMuted() {
  return muted;
}

function tone(freq, dur, type = 'sine', gain = 0.12, slideTo = null) {
  if (muted) return;
  const c = ac();
  if (!c) return;
  const t = c.currentTime;
  const osc = c.createOscillator();
  const g = c.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t);
  if (slideTo) osc.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), t + dur);
  g.gain.setValueAtTime(gain, t);
  g.gain.exponentialRampToValueAtTime(0.001, t + dur);
  osc.connect(g);
  g.connect(c.destination);
  osc.start(t);
  osc.stop(t + dur + 0.02);
}

function noise(dur, gain = 0.25, lowpass = 1200) {
  if (muted) return;
  const c = ac();
  if (!c) return;
  const t = c.currentTime;
  const len = Math.floor(c.sampleRate * dur);
  const buf = c.createBuffer(1, len, c.sampleRate);
  const data = buf.getChannelData(0);
  for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
  const src = c.createBufferSource();
  src.buffer = buf;
  const filter = c.createBiquadFilter();
  filter.type = 'lowpass';
  filter.frequency.value = lowpass;
  const g = c.createGain();
  g.gain.setValueAtTime(gain, t);
  g.gain.exponentialRampToValueAtTime(0.001, t + dur);
  src.connect(filter);
  filter.connect(g);
  g.connect(c.destination);
  src.start(t);
}

/** A soft click when a part is placed. */
export function sndPlace() {
  tone(520, 0.07, 'triangle', 0.1);
}

/** A woody crack when a link snaps. */
export function sndBreak() {
  noise(0.09, 0.2, 900);
  tone(180, 0.08, 'square', 0.06, 90);
}

/** A deep boom for the explosion test. */
export function sndBoom() {
  tone(90, 0.5, 'sine', 0.3, 35);
  noise(0.45, 0.3, 500);
}

/** A low rumble while the ground shakes. */
export function sndQuake() {
  tone(55, 0.4, 'sawtooth', 0.08, 40);
}

/** A happy chirp when a goal is scored. */
export function sndGoal() {
  tone(660, 0.12, 'sine', 0.14);
  setTimeout(() => tone(880, 0.18, 'sine', 0.14), 110);
}
