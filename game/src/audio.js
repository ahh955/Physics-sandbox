// Sound, generated with WebAudio only: no audio files. A thud on a hard
// impact, a crack when a beam snaps, a boom on an explosion, and a soft tick
// when a tool is picked. Everything is guarded: no AudioContext exists until
// the first pointer interaction, and any failure just stays silent.
export function createAudio() {
  let ctx = null;
  let master = null;
  let muted = false;

  function ensure() {
    if (ctx) {
      if (ctx.state === 'suspended') ctx.resume().catch(() => {});
      return true;
    }
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return false;
      ctx = new AC();
      master = ctx.createGain();
      master.gain.value = 0.25;
      master.connect(ctx.destination);
      return true;
    } catch {
      return false;
    }
  }

  function tone(freq, endFreq, duration, type, volume) {
    if (!ctx || !master || muted) return;
    try {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, ctx.currentTime);
      if (endFreq !== freq) osc.frequency.exponentialRampToValueAtTime(Math.max(1, endFreq), ctx.currentTime + duration);
      gain.gain.setValueAtTime(volume, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + duration);
      osc.connect(gain);
      gain.connect(master);
      osc.start();
      osc.stop(ctx.currentTime + duration + 0.02);
    } catch {
      // A voice that fails to start is simply skipped.
    }
  }

  function noise(duration, volume, lowpass) {
    if (!ctx || !master || muted) return;
    try {
      const len = Math.max(1, Math.floor(ctx.sampleRate * duration));
      const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < len; i += 1) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
      const src = ctx.createBufferSource();
      src.buffer = buffer;
      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = lowpass || 1200;
      const gain = ctx.createGain();
      gain.gain.value = volume;
      src.connect(filter);
      filter.connect(gain);
      gain.connect(master);
      src.start();
    } catch {
      // Silence on failure.
    }
  }

  return {
    /** Call from a pointer/key handler: the first gesture unlocks audio. */
    unlock() {
      ensure();
    },
    thud(strength) {
      if (!ensure()) return;
      tone(95, 55, 0.12, 'sine', Math.min(0.5, 0.15 + strength * 0.3));
    },
    crack() {
      if (!ensure()) return;
      noise(0.09, 0.4, 2600);
      tone(420, 180, 0.07, 'square', 0.12);
    },
    boom() {
      if (!ensure()) return;
      tone(130, 34, 0.55, 'sine', 0.7);
      noise(0.5, 0.5, 700);
    },
    tick() {
      if (!ensure()) return;
      tone(660, 660, 0.05, 'square', 0.08);
    },
    goal() {
      if (!ensure()) return;
      tone(523, 523, 0.12, 'sine', 0.25);
      setTimeout(() => tone(784, 784, 0.18, 'sine', 0.25), 110);
    },
    toggleMute() {
      muted = !muted;
      return muted;
    },
  };
}
