// Aiming: which battery the captain is pointing (the side of the ship the mouse is on, or the
// last key used), where the balls should land, and what the arc overlay should show for both
// sides: bright for the aimed side, faint for the other, filling as each battery reloads.
import { clamp, dist, forwardOf, headingTo, angleDiff } from '../core/mathUtil.js';
import { arcSector, pointInArc, sideFacing, ARC_HALF_SPREAD, SIDE_SIGN } from './cannonArc.js';

/** Where a moving ship will be when a ball fired now reaches her. */
export function leadPoint(from, target) {
  const t = dist(from.x, from.z, target.x, target.z) / 150;
  return { x: target.x + target.vx * t, z: target.z + target.vz * t };
}

/** Best hostile target inside a side's arc (for keyboard fire without a mouse aim). */
export function autoTarget(world, ship, side) {
  let best = null;
  let bestD = Infinity;
  for (const s of world.ships) {
    if (s === ship || !s.alive || s.sinking > 0) continue;
    if (!pointInArc(ship, side, s.x, s.z, 1.05)) continue;
    const d = dist(ship.x, ship.z, s.x, s.z);
    if (d < bestD) {
      best = s;
      bestD = d;
    }
  }
  return best;
}

/**
 * aim: a sea point under the mouse or null. Returns { side, point, arcs, trajectories } where
 * `point` is where the aimed side would put its balls.
 */
export function aimSolution(world, ship, aim, preferredSide) {
  const side = aim ? sideFacing(ship, aim.x, aim.z) : preferredSide;
  let point = null;
  if (aim && pointInArc(ship, side, aim.x, aim.z, 1.3)) point = { x: aim.x, z: aim.z };
  else {
    const t = autoTarget(world, ship, side);
    if (t) point = leadPoint(ship, t);
  }
  const arcs = {};
  for (const s of ['port', 'starboard']) {
    const sec = arcSector(ship, s);
    const left = ship.reload[s];
    arcs[s] = {
      x: ship.x, z: ship.z, ...sec,
      progress: left <= 0 ? 1 : 1 - left / ship.reloadTime[s],
      strength: s === side ? 1 : 0.22,
    };
  }
  let trajectories = null;
  const sec = arcSector(ship, side);
  if (!point) {
    point = { x: ship.x + Math.sin(sec.bearing) * sec.far * 0.85, z: ship.z - Math.cos(sec.bearing) * sec.far * 0.85 };
  } else {
    // Clamp the aim into the fan so the drawn paths match what the guns can do.
    const b = headingTo(ship.x, ship.z, point.x, point.z);
    const off = clamp(angleDiff(sec.bearing, b), -ARC_HALF_SPREAD, ARC_HALF_SPREAD);
    const d = clamp(dist(ship.x, ship.z, point.x, point.z), 40, sec.far);
    point = { x: ship.x + Math.sin(sec.bearing + off) * d, z: ship.z - Math.cos(sec.bearing + off) * d };
  }
  const f = forwardOf(ship.heading);
  const sx = Math.cos(ship.heading) * SIDE_SIGN[side];
  const sz = Math.sin(ship.heading) * SIDE_SIGN[side];
  const from = [];
  for (const u of [-0.3, -0.15, 0, 0.15, 0.3]) {
    from.push({ x: ship.x + f.x * u * ship.klass.length + sx * ship.klass.beam * 0.55, z: ship.z + f.z * u * ship.klass.length + sz * ship.klass.beam * 0.55 });
  }
  trajectories = { from, to: point, spread: [-12, -6, 0, 6, 12], perpX: f.x, perpZ: f.z };
  return { side, point, arcs, trajectories };
}
