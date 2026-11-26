// Sky Rings: tiny synthesised sound. No audio files: every effect is an
// oscillator or a burst of noise through the Web Audio API, built on the first
// player gesture (browsers refuse sound before one) and silent when muted.
function makeSfx() {
  let ctx = null;
  let hum = null;
  let humGain = null;
  let muted = false;

  function ensure() {
    if (ctx !== null) return ctx !== null;
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return false;
      ctx = new AC();
      hum = ctx.createOscillator();
      hum.type = 'sawtooth';
      hum.frequency.value = 52;
      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 320;
      humGain = ctx.createGain();
      humGain.gain.value = 0;
      hum.connect(filter);
      filter.connect(humGain);
      humGain.connect(ctx.destination);
      hum.start();
    } catch (err) {
      ctx = null;
    }
    return ctx !== null;
  }

  function tone(freq, dur, type, vol, when) {
    if (ctx === null || muted) return;
    try {
      const t0 = ctx.currentTime + (when || 0);
      const o = ctx.createOscillator();
      const g = ctx.createGain();
      o.type = type || 'sine';
      o.frequency.value = freq;
      g.gain.setValueAtTime(0, t0);
      g.gain.linearRampToValueAtTime(vol || 0.12, t0 + 0.015);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
      o.connect(g);
      g.connect(ctx.destination);
      o.start(t0);
      o.stop(t0 + dur + 0.05);
    } catch (err) { /* sound is decoration; a failure never stops the game */ }
  }

  function noise(dur, vol) {
    if (ctx === null || muted) return;
    try {
      const len = Math.floor(ctx.sampleRate * dur);
      const buf = ctx.createBuffer(1, len, ctx.sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
      const src = ctx.createBufferSource();
      src.buffer = buf;
      const g = ctx.createGain();
      g.gain.value = vol || 0.2;
      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 900;
      src.connect(filter);
      filter.connect(g);
      g.connect(ctx.destination);
      src.start();
    } catch (err) { /* sound is decoration */ }
  }

  return {
    /** Call from a user gesture; starts the engine hum. */
    unlock() {
      if (!ensure()) return;
      try {
        if (ctx.state === 'suspended') void ctx.resume();
      } catch (err) { /* ignore */ }
    },
    /** Engine note follows speed: call every frame with speed 0..1. */
    engine(speed01, boosting) {
      if (ctx === null || hum === null || humGain === null || muted) return;
      try {
        hum.frequency.value = 46 + speed01 * 66 + (boosting ? 26 : 0);
        humGain.gain.value = 0.028 + speed01 * 0.035;
      } catch (err) { /* ignore */ }
    },
    ring() {
      tone(880, 0.18, 'sine', 0.14);
      tone(1318, 0.3, 'sine', 0.12, 0.07);
    },
    nearMiss() {
      tone(1568, 0.12, 'triangle', 0.08);
    },
    crash() {
      noise(0.7, 0.3);
      tone(70, 0.5, 'sawtooth', 0.16);
    },
    levelClear() {
      tone(523, 0.16, 'triangle', 0.13);
      tone(659, 0.16, 'triangle', 0.13, 0.12);
      tone(784, 0.3, 'triangle', 0.14, 0.24);
    },
    warning() {
      tone(220, 0.14, 'square', 0.05);
    },
    toggleMute() {
      muted = !muted;
      if (humGain !== null) humGain.gain.value = 0;
      return muted;
    },
  };
}
