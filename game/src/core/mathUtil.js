// Small math helpers. Headings are radians clockwise from north, where north is -Z on the sea
// plane (so x is east and z is south, exactly as the chart is drawn).

export const TAU = Math.PI * 2;

export const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);
export const lerp = (a, b, t) => a + (b - a) * t;
export const smoothstep = (a, b, v) => {
  const t = clamp((v - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};

/** Wrap any angle into (-PI, PI]. */
export function wrapAngle(a) {
  a %= TAU;
  if (a > Math.PI) a -= TAU;
  if (a <= -Math.PI) a += TAU;
  return a;
}

/** Signed shortest turn from angle a to angle b. */
export const angleDiff = (a, b) => wrapAngle(b - a);

/** Unit forward vector (x, z) for a heading. */
export const forwardOf = (h) => ({ x: Math.sin(h), z: -Math.cos(h) });

/** Unit starboard (right-hand) vector (x, z) for a heading. */
export const starboardOf = (h) => ({ x: Math.cos(h), z: Math.sin(h) });

/** Heading that points from (x1, z1) toward (x2, z2). */
export const headingTo = (x1, z1, x2, z2) => Math.atan2(x2 - x1, -(z2 - z1));

export const dist = (x1, z1, x2, z2) => Math.hypot(x2 - x1, z2 - z1);

/** Approach `current` toward `target` by at most rate*dt (exponential feel without overshoot). */
export function approach(current, target, rate, dt) {
  const k = 1 - Math.exp(-rate * dt);
  return current + (target - current) * k;
}

/** Compass label for a heading. */
export function compassName(h) {
  const names = ['N', 'NNE', 'NE', 'ENE', 'E', 'ESE', 'SE', 'SSE', 'S', 'SSW', 'SW', 'WSW', 'W', 'WNW', 'NW', 'NNW'];
  const i = Math.round(((h % TAU) + TAU) % TAU / (TAU / 16)) % 16;
  return names[i];
}
