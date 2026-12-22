// Original WebAudio sound: engine hum pitched by speed, pickup and
// boost blips, a spin wobble and a finish fanfare. No audio files.

export function createAudio() {
  let ctx = null, engine = null, engineGain = null, muted = false;
  function ensure() {
    if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return true; }
    try {
      ctx = new (window.AudioContext || window.webkitAudioContext)();
      engine = ctx.createOscillator();
      engine.type = 'sawtooth';
      engineGain = ctx.createGain();
      engineGain.gain.value = 0;
      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass'; filter.frequency.value = 900;
      engine.connect(filter).connect(engineGain).connect(ctx.destination);
      engine.start();
      return true;
    } catch { return false; }
  }
  function tone(freq, dur, type = 'square', vol = 0.08, slide = 0) {
    if (muted || !ensure()) return;
    const osc = ctx.createOscillator(), gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, ctx.currentTime);
    if (slide) osc.frequency.exponentialRampToValueAtTime(Math.max(40, freq + slide), ctx.currentTime + dur);
    gain.gain.setValueAtTime(vol, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + dur);
    osc.connect(gain).connect(ctx.destination);
    osc.start(); osc.stop(ctx.currentTime + dur);
  }
  return {
    unlock() { ensure(); },
    toggleMute() { muted = !muted; if (engineGain) engineGain.gain.value = 0; return muted; },
    get muted() { return muted; },
    engine(speedFrac, boosting) {
      if (!ctx || muted) return;
      engine.frequency.value = 70 + speedFrac * 190 + (boosting ? 45 : 0);
      engineGain.gain.value = speedFrac > 0.02 ? 0.028 : 0;
    },
    pickup() { tone(880, 0.12, 'square', 0.07); setTimeout(() => tone(1320, 0.16, 'square', 0.07), 70); },
    boost() { tone(320, 0.4, 'sawtooth', 0.09, 640); },
    hit() { tone(520, 0.5, 'triangle', 0.12, -420); },
    count(final) { tone(final ? 1046 : 587, final ? 0.5 : 0.2, 'square', 0.1); },
    fanfare() { [523, 659, 784, 1046].forEach((f, i) => setTimeout(() => tone(f, 0.34, 'square', 0.09), i * 150)); },
  };
}
