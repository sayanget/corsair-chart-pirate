// Steering helpers for AI captains: never point into the wind's no-go zone (bear off to the
// nearest close-hauled heading instead), and swing clear of any coast ahead.
import { angleDiff, clamp, forwardOf, wrapAngle } from '../core/mathUtil.js';
import { windFrom } from '../sailing/wind.js';
import { coastPenetration } from '../world/archipelago.js';

const DEG = Math.PI / 180;

/** Bend a wanted heading out of the no-go cone around the wind. */
export function avoidNoGo(heading, wind, pointing = 0) {
  const from = windFrom(wind);
  const limit = (56 - 12 * pointing) * DEG;
  const off = angleDiff(from, heading);
  if (Math.abs(off) >= limit) return heading;
  return wrapAngle(from + (off >= 0 ? limit : -limit));
}

/** Add a turn away from coasts within `look` units ahead. */
export function avoidCoasts(ship, heading, isles, look = 260) {
  const f = forwardOf(heading);
  let push = 0;
  for (const isle of isles) {
    for (const t of [0.35, 0.7, 1]) {
      const px = ship.x + f.x * look * t;
      const pz = ship.z + f.z * look * t;
      const p = coastPenetration(isle, px, pz, 50);
      if (p.depth > 0) {
        // Turn toward the side of the island we are already on.
        const side = Math.sign(angleDiff(heading, Math.atan2(isle.x - ship.x, -(isle.z - ship.z)))) || 1;
        push -= side * (1.2 - t * 0.6);
        break;
      }
    }
  }
  return wrapAngle(heading + clamp(push, -1.6, 1.6));
}

/** Helm (-1..1) that turns toward a heading. */
export const helmToward = (ship, heading) => clamp(angleDiff(ship.heading, heading) * 2.2, -1, 1);
