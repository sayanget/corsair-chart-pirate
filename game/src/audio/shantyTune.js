// "The Magpie's Reel", a short original tune in D dorian at a rolling 6/8 lilt: a plucked lead
// over a drone and a bass that leans on the downbeats, looped quietly under the sea. Written as
// scale degrees so it is easy to read: each bar is six eighth notes (0 = rest).

const BARS = [
  [1, 0, 3, 5, 0, 5], [6, 5, 4, 3, 0, 2], [1, 0, 3, 5, 0, 8], [7, 0, 5, 6, 0, 0],
  [8, 0, 7, 6, 0, 5], [4, 5, 6, 5, 0, 3], [2, 0, 3, 4, 3, 2], [1, 0, 0, 1, 0, 0],
];
const BASS = [1, 4, 1, 5, 6, 4, 5, 1];
// D dorian, degrees 1..8 as semitones above D.
const DORIAN = [0, 0, 2, 3, 5, 7, 9, 10, 12];
const ROOT = 293.66; // D4
const EIGHTH = 0.21;

const freq = (deg, oct = 0) => ROOT * 2 ** ((DORIAN[deg] + 12 * oct) / 12);

export function createShanty(engine) {
  let nextTime = 0;
  let step = 0;
  let playing = false;

  function pluck(f, t, dur, vol, type = 'triangle') {
    const ctx = engine.ctx;
    const o = ctx.createOscillator();
    o.type = type;
    o.frequency.value = f;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 2200;
    o.connect(lp).connect(g).connect(engine.buses.music);
    o.start(t);
    o.stop(t + dur + 0.05);
  }

  return {
    start() {
      if (!engine.ctx || playing) return;
      playing = true;
      nextTime = engine.ctx.currentTime + 0.3;
    },
    /** Schedule notes a little ahead of the clock (called every frame). */
    update() {
      if (!playing || !engine.ctx) return;
      const ctx = engine.ctx;
      while (nextTime < ctx.currentTime + 0.4) {
        const bar = Math.floor(step / 6) % BARS.length;
        const beat = step % 6;
        const deg = BARS[bar][beat];
        if (deg) pluck(freq(deg), nextTime, EIGHTH * 1.6, 0.22);
        if (beat === 0 || beat === 3) pluck(freq(BASS[bar], -2), nextTime, EIGHTH * 2.6, beat === 0 ? 0.3 : 0.18, 'sine');
        if (beat === 0 && bar % 2 === 0) pluck(freq(1, -1), nextTime, EIGHTH * 11, 0.06, 'sawtooth');
        nextTime += EIGHTH;
        step += 1;
      }
    },
  };
}
