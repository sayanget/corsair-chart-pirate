// The enemy captains. Merchants run their trade routes and flee a hostile sail downwind; Varn
// frigates patrol and hunt a captain whose infamy has grown; Raven sloops prowl and attack on
// sight. A fighting captain works to bring the target onto its beam at a good range, then fires
// the moment it sits inside the arc.
import { angleDiff, dist, headingTo, wrapAngle } from '../core/mathUtil.js';
import { windFrom } from '../sailing/wind.js';
import { arcRange, pointInArc } from '../combat/cannonArc.js';
import { fireBroadside, isLoaded } from '../combat/broadside.js';
import { avoidCoasts, avoidNoGo, helmToward } from './steering.js';

export function createBrain(ship, rng, isles) {
  const ports = isles.filter((i) => i.port);
  return { mode: 'cruise', dest: rng.pick(ports).port, provoked: false, think: 0, side: 1 };
}

/** Does this captain want to fight the player right now? */
export function wantsFight(ship, world) {
  if (ship.struck || ship.sinking > 0) return false;
  if (ship.ai.provoked) return true;
  if (ship.faction === 'pirate') return true;
  if (ship.faction === 'navy') return world.infamy >= 1;
  return false;
}

/** Decide helm and sail for one step and fire if the player is in an arc. Returns the helm. */
export function thinkCaptain(ship, world, dt, rng) {
  const ai = ship.ai;
  const p = world.player;
  if (ship.struck || ship.sinking > 0) {
    ship.sail = 0;
    return 0;
  }
  const d = dist(ship.x, ship.z, p.x, p.z);
  const toP = headingTo(ship.x, ship.z, p.x, p.z);
  const range = arcRange(ship);
  const fight = wantsFight(ship, world) && p.sinking === 0 && d < 1100;
  ship.hostile = wantsFight(ship, world);
  let want;
  if (fight) {
    ai.mode = 'attack';
    ship.sail = (world.wind.heavy || 0) > 0.75 ? 1 : 2; // fight under reefed topsails in a storm
    const rel = angleDiff(ship.heading, toP);
    ai.side = rel >= 0 ? 1 : -1; // present the side the player is already on
    if (d > range * 0.85) want = toP - ai.side * 0.5; // close, angling to open the broadside
    else if (d < range * 0.35) want = toP - ai.side * 1.9; // too close: haul off
    else want = toP - ai.side * Math.PI / 2; // hold the player square abeam
    // A merchant that has been fired upon runs instead of fighting if it is weak.
    if (ship.faction === 'merchant' && ship.hull < ship.hullMax * 0.8) want = wrapAngle(toP + Math.PI);
  } else if (ship.faction === 'merchant' && d < 520 && world.infamy >= 2) {
    ai.mode = 'flee';
    ship.sail = 2;
    want = wrapAngle(toP + Math.PI);
  } else {
    ai.mode = 'cruise';
    ship.sail = (world.wind.heavy || 0) > 0.45 ? 1 : 2; // reef down in a heavy sea
    if (!ai.dest || dist(ship.x, ship.z, ai.dest.x, ai.dest.z) < 200) {
      const ports = world.isles.filter((i) => i.port);
      ai.dest = rng.pick(ports).port;
    }
    want = headingTo(ship.x, ship.z, ai.dest.x, ai.dest.z);
  }
  want = avoidNoGo(want, world.wind, ship.klass.pointing);
  want = avoidCoasts(ship, want, world.isles);
  // Fleeing dead into the wind is useless: run off the wind instead.
  if (ai.mode === 'flee' && Math.abs(angleDiff(want, windFrom(world.wind))) < 1) want = world.wind.dir;

  if (fight && d < range * 1.05) {
    for (const side of ['port', 'starboard']) {
      if (!isLoaded(ship, side)) continue;
      const lead = d / 150;
      // Enemy gun captains are good but not perfect: a laying error that grows with range.
      const err = d * 0.1;
      const tx = p.x + p.vx * lead + rng.range(-err, err);
      const tz = p.z + p.vz * lead + rng.range(-err, err);
      if (pointInArc(ship, side, tx, tz, 1.0)) fireBroadside(world, ship, side, tx, tz, rng);
    }
  }
  return helmToward(ship, want);
}
