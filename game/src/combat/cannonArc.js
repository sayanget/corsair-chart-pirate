// The firing arc of a broadside: a fan on the water abeam of the ship, out to the guns' range.
// The renderer draws it, the guns fire into it and the AI waits until its prey is inside it.
import { angleDiff, dist, headingTo, wrapAngle } from '../core/mathUtil.js';
import { SHOT_TYPES } from '../ships/shipClasses.js';

export const ARC_HALF_SPREAD = (28 * Math.PI) / 180;
export const ARC_MIN_RANGE = 14;
export const SIDE_SIGN = { port: -1, starboard: 1 };

/** Bearing the guns on `side` point along. */
export const arcBearing = (ship, side) => wrapAngle(ship.heading + SIDE_SIGN[side] * Math.PI / 2);

/** Range of the guns with the shot now loaded. */
export const arcRange = (ship) => ship.klass.range * SHOT_TYPES[ship.shot].range;

/** The arc as numbers: bearing, half spread, near and far radius. */
export function arcSector(ship, side) {
  return { bearing: arcBearing(ship, side), half: ARC_HALF_SPREAD, near: ARC_MIN_RANGE, far: arcRange(ship) };
}

/** Is the point inside the arc of `side`? Allows a little slack at the far edge. */
export function pointInArc(ship, side, x, z, slack = 1.05) {
  const d = dist(ship.x, ship.z, x, z);
  if (d > arcRange(ship) * slack || d < ARC_MIN_RANGE) return false;
  const off = Math.abs(angleDiff(arcBearing(ship, side), headingTo(ship.x, ship.z, x, z)));
  return off <= ARC_HALF_SPREAD * 1.1;
}

/** Which side (if any) bears on the point: 'port', 'starboard' or null. */
export function sideFacing(ship, x, z) {
  const rel = angleDiff(ship.heading, headingTo(ship.x, ship.z, x, z));
  return rel > 0 ? 'starboard' : 'port';
}
