// Firing a broadside: every gun on one side fires in a ripple down the hull, each ball lofted to
// land at the aimed distance with a little scatter. Reloading takes seconds that grow when the
// crew is short-handed, and the recoil heels the ship away from the smoke.
import { clamp, dist, forwardOf } from '../core/mathUtil.js';
import { arcBearing, arcRange, ARC_HALF_SPREAD, pointInArc, SIDE_SIGN } from './cannonArc.js';
import { crewReloadFactor } from '../economy/crewRoster.js';
import { gunnerReloadFactor } from '../economy/officers.js';
import { GRAVITY, launchBall } from './projectiles.js';

export const BASE_RELOAD = 5.5;
const MUZZLE_SPEED = 150;

export function reloadSeconds(ship) {
  return BASE_RELOAD * crewReloadFactor(ship) * gunnerReloadFactor(ship) * (ship.faction === 'player' ? 1 : 1.25);
}

export const isLoaded = (ship, side) => ship.reload[side] <= 0;

export function stepReload(ship, dt) {
  for (const side of ['port', 'starboard']) {
    if (ship.reload[side] > 0) ship.reload[side] = Math.max(0, ship.reload[side] - dt);
  }
}

/**
 * Fire `side`. Aim point (ax, az) is optional: inside the arc it sets the distance and bearing,
 * otherwise the guns fire square abeam at full range. Returns false when not loaded.
 */
export function fireBroadside(world, ship, side, ax, az, rng) {
  if (!isLoaded(ship, side) || ship.sinking > 0 || ship.struck) return false;
  const bearing0 = arcBearing(ship, side);
  let bearing = bearing0;
  let range = arcRange(ship) * 0.92;
  if (ax !== undefined && pointInArc(ship, side, ax, az, 1.3)) {
    range = clamp(dist(ship.x, ship.z, ax, az), 40, arcRange(ship));
    bearing = Math.atan2(ax - ship.x, -(az - ship.z));
    const off = Math.atan2(Math.sin(bearing - bearing0), Math.cos(bearing - bearing0));
    bearing = bearing0 + clamp(off, -ARC_HALF_SPREAD, ARC_HALF_SPREAD);
  }
  const f = forwardOf(ship.heading);
  const sx = Math.cos(ship.heading) * SIDE_SIGN[side];
  const sz = Math.sin(ship.heading) * SIDE_SIGN[side];
  const n = ship.guns;
  // A heavy swell throws the guns' aim about: wider scatter in bearing and range.
  const sea = 1 + (world.wind?.heavy || 0) * 1.3;
  const len = ship.klass.length * 0.62;
  for (let i = 0; i < n; i += 1) {
    const along = n === 1 ? 0 : (i / (n - 1) - 0.5) * len;
    const x = ship.x + f.x * along + sx * ship.klass.beam * 0.55;
    const z = ship.z + f.z * along + sz * ship.klass.beam * 0.55;
    const b = bearing + rng.range(-0.045 * sea, 0.045 * sea);
    const d = range * rng.range(0.9 - 0.08 * (sea - 1), 1.08 + 0.08 * (sea - 1));
    const t = d / MUZZLE_SPEED;
    launchBall(world, {
      owner: ship.id,
      shot: ship.shot,
      x, y: 3.2, z,
      // The gun captains lay for their own ship's way, so a ball lands where it was aimed.
      vx: Math.sin(b) * MUZZLE_SPEED,
      vz: -Math.cos(b) * MUZZLE_SPEED,
      vy: (GRAVITY * t) / 2,
      delay: i * 0.07 + rng.range(0, 0.04),
    });
  }
  ship.reload[side] = reloadSeconds(ship);
  ship.reloadTime[side] = ship.reload[side];
  ship.recoil = SIDE_SIGN[side];
  world.events.emit('broadside', { ship, side, guns: n });
  return true;
}
