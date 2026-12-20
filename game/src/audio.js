// Aurora Mail Run — procedural sound (WebAudio, no audio files).
// Engine putter from a sawtooth + lowpass whose pitch follows throttle,
// wind noise that grows with airspeed, a chime through each ring and a
// soft thump on touchdown. Starts only after a user gesture.
export function makeAudio() {
  let ctx = null, engine = null, engineGain = null, wind = null, windGain = null;
  let muted = false;
  function ensure() {
    if (ctx) { if (ctx.state === "suspended") ctx.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    ctx = new AC();
    engine = ctx.createOscillator();
    engine.type = "sawtooth";
    const lp = ctx.createBiquadFilter();
    lp.type = "lowpass"; lp.frequency.value = 420;
    engineGain = ctx.createGain(); engineGain.gain.value = 0;
    engine.connect(lp).connect(engineGain).connect(ctx.destination);
    engine.start();
    const len = ctx.sampleRate * 2;
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    wind = ctx.createBufferSource();
    wind.buffer = buf; wind.loop = true;
    const bp = ctx.createBiquadFilter();
    bp.type = "bandpass"; bp.frequency.value = 700; bp.Q.value = 0.6;
    windGain = ctx.createGain(); windGain.gain.value = 0;
    wind.connect(bp).connect(windGain).connect(ctx.destination);
    wind.start();
  }
  return {
    ensure,
    toggleMute() { muted = !muted; return muted; },
    get muted() { return muted; },
    update(plane) {
      if (!ctx || muted) {
        if (engineGain) engineGain.gain.value = 0;
        if (windGain) windGain.gain.value = 0;
        return;
      }
      const t = ctx.currentTime;
      engine.frequency.setTargetAtTime(52 + plane.throttle * 88 + plane.speed * 0.22, t, 0.08);
      engineGain.gain.setTargetAtTime(0.018 + plane.throttle * 0.05, t, 0.1);
      windGain.gain.setTargetAtTime(Math.min(0.09, plane.speed * 0.0011), t, 0.15);
    },
    chime(combo) {
      if (!ctx || muted) return;
      const base = 660 * Math.pow(1.059, Math.min(combo, 8));
      [1, 1.5, 2].forEach((mul, i) => {
        const o = ctx.createOscillator(), g = ctx.createGain();
        o.type = "sine"; o.frequency.value = base * mul;
        const t = ctx.currentTime + i * 0.07;
        g.gain.setValueAtTime(0.0001, t);
        g.gain.exponentialRampToValueAtTime(0.12, t + 0.02);
        g.gain.exponentialRampToValueAtTime(0.0001, t + 0.7);
        o.connect(g).connect(ctx.destination);
        o.start(t); o.stop(t + 0.75);
      });
    },
    thump() {
      if (!ctx || muted) return;
      const o = ctx.createOscillator(), g = ctx.createGain();
      o.type = "sine";
      o.frequency.setValueAtTime(110, ctx.currentTime);
      o.frequency.exponentialRampToValueAtTime(42, ctx.currentTime + 0.28);
      g.gain.setValueAtTime(0.22, ctx.currentTime);
      g.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + 0.32);
      o.connect(g).connect(ctx.destination);
      o.start(); o.stop(ctx.currentTime + 0.35);
    },
  };
}
