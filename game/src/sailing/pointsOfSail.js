// Points of sail: how much drive a square-rigged ship gets at each angle off the wind. Head to
// wind she is in irons and stops; close-hauled she crawls; on a beam or broad reach she flies;
// dead downwind she is good but not best. Fore-and-aft rigs (the sloop) point higher.
import { angleDiff } from '../core/mathUtil.js';
import { windFrom } from './wind.js';

const DEG = Math.PI / 180;

/** Angle (0..PI) between where the ship points and where the wind comes from. */
export function angleOffWind(heading, wind) {
  return Math.abs(angleDiff(heading, windFrom(wind)));
}

/**
 * Drive fraction 0..1 at an angle off the wind. `pointing` (0..1) is how close to the wind the rig
 * sails: 0 for a square rigger (no-go inside ~50 deg), 1 for a lateen sloop (~38 deg).
 */
export function sailEfficiency(off, pointing = 0) {
  const noGo = (50 - 12 * pointing) * DEG;
  if (off < noGo) return 0.06 * (off / noGo);
  const a = off / DEG;
  // Hand-shaped polar: rises fast past the no-go zone, peaks on the broad reach (~110-135 deg).
  const points = [
    [noGo / DEG, 0.25], [65, 0.62 + 0.08 * pointing], [90, 0.92], [115, 1.0], [140, 0.96], [165, 0.82], [180, 0.74],
  ];
  for (let i = 1; i < points.length; i += 1) {
    if (a <= points[i][0]) {
      const [a0, v0] = points[i - 1];
      const [a1, v1] = points[i];
      return v0 + (v1 - v0) * ((a - a0) / (a1 - a0));
    }
  }
  return 0.74;
}

/** Sailors' name for the point of sail. */
export function pointOfSailName(off, pointing = 0) {
  const a = off / DEG;
  if (a < 50 - 12 * pointing) return 'In Irons';
  if (a < 70) return 'Close-Hauled';
  if (a < 105) return 'Beam Reach';
  if (a < 155) return 'Broad Reach';
  return 'Running';
}

/** Which tack: wind over the starboard (right) or port side. */
export function tackOf(heading, wind) {
  return angleDiff(heading, windFrom(wind)) > 0 ? 'starboard' : 'port';
}
