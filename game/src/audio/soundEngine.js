// The audio context and its mixing desk: a master bus with a gentle compressor, separate sfx,
// ambience and music buses, and a shared buffer of white noise every procedural sound draws on.
// Browsers only allow sound after a user gesture, so it starts on the first key or click.

export function createSoundEngine() {
  const engine = {
    ctx: null,
    started: false,
    muted: false,
    buses: {},
    noise: null,
    onStart: [],
  };
  engine.start = () => {
    if (engine.started) return;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    engine.started = true;
    const ctx = new AC();
    engine.ctx = ctx;
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -16;
    comp.ratio.value = 4;
    const master = ctx.createGain();
    master.gain.value = 0.8;
    master.connect(comp).connect(ctx.destination);
    for (const [name, vol] of [['sfx', 0.9], ['amb', 0.5], ['music', 0.22]]) {
      const g = ctx.createGain();
      g.gain.value = vol;
      g.connect(master);
      engine.buses[name] = g;
    }
    engine.master = master;
    const len = ctx.sampleRate * 2;
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const d = buf.getChannelData(0);
    let seed = 12345;
    for (let i = 0; i < len; i += 1) {
      seed = (seed * 1103515245 + 12345) & 0x7fffffff;
      d[i] = (seed / 0x7fffffff) * 2 - 1;
    }
    engine.noise = buf;
    for (const fn of engine.onStart) fn(engine);
  };
  engine.toggleMute = () => {
    if (!engine.master) return;
    engine.muted = !engine.muted;
    engine.master.gain.value = engine.muted ? 0 : 0.8;
  };
  /** A looping or one-shot noise source. */
  engine.noiseSource = (loop = false) => {
    const src = engine.ctx.createBufferSource();
    src.buffer = engine.noise;
    src.loop = loop;
    return src;
  };
  return engine;
}
