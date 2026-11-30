// The swell: a handful of travelling waves. The ocean shader displaces its surface with exactly
// these numbers and ships ride the same heights here, so a hull sits on the water it is drawn on.
// The swell only pitches and rolls a ship; it never pushes it off its course.

export const WAVES = [
  { dir: 0.6, amp: 1.05, len: 120, speed: 9.0, steep: 0.5 },
  { dir: 1.4, amp: 0.65, len: 64, speed: 6.6, steep: 0.55 },
  { dir: -0.3, amp: 0.4, len: 38, speed: 5.2, steep: 0.6 },
  { dir: 2.5, amp: 0.22, len: 21, speed: 3.9, steep: 0.6 },
];

const PRE = WAVES.map((w) => ({
  dx: Math.sin(w.dir),
  dz: -Math.cos(w.dir),
  k: (Math.PI * 2) / w.len,
  amp: w.amp,
  speed: w.speed,
}));

/** Height of the water at (x, z) at time t, and its slope (for pitch and roll). */
export function swellAt(x, z, t, scale = 1) {
  let h = 0;
  let sx = 0;
  let sz = 0;
  for (const w of PRE) {
    const f = w.k * (w.dx * x + w.dz * z - w.speed * t);
    h += w.amp * Math.sin(f);
    const c = w.amp * w.k * Math.cos(f);
    sx += c * w.dx;
    sz += c * w.dz;
  }
  return { h: h * scale, sx: sx * scale, sz: sz * scale };
}
