// Procedural sound effects: the cannon's deep thump and roar (a pitched-down sine kick under a
// burst of low-passed noise), splashes, splintering wood, the ship's bell, coins at the market,
// creaking canvas as sail is set. Volume falls off with distance from the Magpie.

export function createSfx(engine) {
  const now = () => engine.ctx.currentTime;

  function env(gainNode, t, attack, peak, decay) {
    gainNode.gain.setValueAtTime(0.0001, t);
    gainNode.gain.exponentialRampToValueAtTime(peak, t + attack);
    gainNode.gain.exponentialRampToValueAtTime(0.0001, t + attack + decay);
  }

  return {
    /** A gull's cry: two or three falling, reedy 'kee-ow' calls, each a quick upward slide then a long droop. */
    gull(vol = 0.12) {
      if (!engine.ctx) return;
      const ctx = engine.ctx;
      const calls = 2 + Math.floor(Math.random() * 2);
      const base = 1350 + Math.random() * 450;
      for (let i = 0; i < calls; i += 1) {
        const t = now() + i * (0.26 + Math.random() * 0.08);
        const f0 = base * (1 - i * 0.06);
        const o = ctx.createOscillator();
        o.type = 'sawtooth';
        o.frequency.setValueAtTime(f0 * 0.8, t);
        o.frequency.exponentialRampToValueAtTime(f0 * 1.35, t + 0.05);
        o.frequency.exponentialRampToValueAtTime(f0 * 0.62, t + 0.24);
        const wob = ctx.createOscillator();
        wob.frequency.value = 38;
        const wg = ctx.createGain();
        wg.gain.value = f0 * 0.03;
        wob.connect(wg).connect(o.frequency);
        const bp = ctx.createBiquadFilter();
        bp.type = 'bandpass';
        bp.frequency.value = f0 * 1.6;
        bp.Q.value = 2.2;
        const g = ctx.createGain();
        env(g, t, 0.025, vol * (1 - i * 0.2), 0.24);
        o.connect(bp).connect(g).connect(engine.buses.amb);
        o.start(t);
        wob.start(t);
        o.stop(t + 0.32);
        wob.stop(t + 0.32);
      }
    },
    cannon(vol = 1, delay = 0) {
      if (!engine.ctx) return;
      const ctx = engine.ctx;
      const t = now() + delay;
      const kick = ctx.createOscillator();
      kick.type = 'sine';
      kick.frequency.setValueAtTime(110, t);
      kick.frequency.exponentialRampToValueAtTime(32, t + 0.35);
      const kg = ctx.createGain();
      env(kg, t, 0.005, 0.9 * vol, 0.6);
      kick.connect(kg).connect(engine.buses.sfx);
      kick.start(t);
      kick.stop(t + 0.8);
      const n = engine.noiseSource();
      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.setValueAtTime(2400, t);
      lp.frequency.exponentialRampToValueAtTime(180, t + 1.2);
      const ng = ctx.createGain();
      env(ng, t, 0.004, 0.7 * vol, 1.4);
      n.connect(lp).connect(ng).connect(engine.buses.sfx);
      n.start(t, Math.random());
      n.stop(t + 1.6);
    },
    splash(vol = 0.5) {
      if (!engine.ctx) return;
      const ctx = engine.ctx;
      const t = now();
      const n = engine.noiseSource();
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(1200, t);
      bp.frequency.exponentialRampToValueAtTime(400, t + 0.5);
      bp.Q.value = 0.8;
      const g = ctx.createGain();
      env(g, t, 0.01, vol, 0.6);
      n.connect(bp).connect(g).connect(engine.buses.sfx);
      n.start(t, Math.random());
      n.stop(t + 0.8);
    },
    crunch(vol = 0.7) {
      if (!engine.ctx) return;
      const ctx = engine.ctx;
      const t = now();
      for (let i = 0; i < 3; i += 1) {
        const n = engine.noiseSource();
        const hp = ctx.createBiquadFilter();
        hp.type = 'bandpass';
        hp.frequency.value = 500 + i * 400;
        hp.Q.value = 3;
        const g = ctx.createGain();
        env(g, t + i * 0.04, 0.003, vol, 0.18);
        n.connect(hp).connect(g).connect(engine.buses.sfx);
        n.start(t + i * 0.04, Math.random());
        n.stop(t + i * 0.04 + 0.3);
      }
    },
    /** A ball burying itself in a hillside: a dull low knock and a short rattle of falling stones. */
    thud(vol = 0.5) {
      if (!engine.ctx) return;
      const ctx = engine.ctx;
      const t = now();
      const o = ctx.createOscillator();
      o.type = 'sine';
      o.frequency.setValueAtTime(72, t);
      o.frequency.exponentialRampToValueAtTime(30, t + 0.25);
      const og = ctx.createGain();
      env(og, t, 0.004, vol, 0.32);
      o.connect(og).connect(engine.buses.sfx);
      o.start(t);
      o.stop(t + 0.45);
      const n = engine.noiseSource();
      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = 650;
      const ng = ctx.createGain();
      env(ng, t + 0.03, 0.01, vol * 0.5, 0.5);
      n.connect(lp).connect(ng).connect(engine.buses.sfx);
      n.start(t + 0.03, Math.random());
      n.stop(t + 0.7);
    },
    bell() {
      if (!engine.ctx) return;
      const ctx = engine.ctx;
      const t = now();
      for (const [f, a] of [[880, 0.3], [1320, 0.12], [2210, 0.06]]) {
        for (const off of [0, 0.45]) {
          const o = ctx.createOscillator();
          o.frequency.value = f;
          const g = ctx.createGain();
          env(g, t + off, 0.004, a, 1.6);
          o.connect(g).connect(engine.buses.sfx);
          o.start(t + off);
          o.stop(t + off + 1.8);
        }
      }
    },
    coins() {
      if (!engine.ctx) return;
      const ctx = engine.ctx;
      const t = now();
      for (let i = 0; i < 4; i += 1) {
        const o = ctx.createOscillator();
        o.type = 'triangle';
        o.frequency.value = 2400 + Math.random() * 1600;
        const g = ctx.createGain();
        env(g, t + i * 0.05, 0.002, 0.08, 0.12);
        o.connect(g).connect(engine.buses.sfx);
        o.start(t + i * 0.05);
        o.stop(t + i * 0.05 + 0.2);
      }
    },
    creak() {
      if (!engine.ctx) return;
      const ctx = engine.ctx;
      const t = now();
      const o = ctx.createOscillator();
      o.type = 'sawtooth';
      o.frequency.setValueAtTime(140, t);
      o.frequency.linearRampToValueAtTime(95, t + 0.5);
      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = 600;
      const g = ctx.createGain();
      env(g, t, 0.06, 0.07, 0.5);
      o.connect(lp).connect(g).connect(engine.buses.sfx);
      o.start(t);
      o.stop(t + 0.7);
    },
  };
}
