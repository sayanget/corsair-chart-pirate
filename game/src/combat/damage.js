// What a ball does when it strikes: hull planking, rigging and crew each take a share by shot
// type (the damage dealt is returned for the floating numbers). A ship beaten low strikes her colours (she can then be boarded); one with no hull left
// settles and sinks. Fires smoulder on a badly holed ship and keep eating at the hull.
import { SHOT_TYPES } from '../ships/shipClasses.js';

const BALL_HULL = 7;
const BALL_SAILS = 6;
const BALL_CREW = 1.1;

export function applyShotHit(world, ship, ball, rng) {
  const s = SHOT_TYPES[ball.shot];
  const before = { hull: ship.hull, sails: ship.sails, crew: ship.crew };
  ship.hull = Math.max(0, ship.hull - BALL_HULL * s.hull * rng.range(0.7, 1.3));
  ship.sails = Math.max(0, ship.sails - BALL_SAILS * s.sails * rng.range(0.6, 1.4));
  if (rng.chance(0.6 * s.crew + 0.1)) ship.crew = Math.max(0, ship.crew - Math.ceil(BALL_CREW * s.crew * rng.range(0.5, 2.5)));
  const dealt = { hull: before.hull - ship.hull, sails: before.sails - ship.sails, crew: before.crew - ship.crew };
  ship.hitFlash = 1;
  const hullFrac = ship.hull / ship.hullMax;
  const sailFrac = ship.sails / ship.sailsMax;
  const across = (ball.x - ship.x) * Math.cos(ship.heading) + (ball.z - ship.z) * Math.sin(ship.heading);
  if (hullFrac < 0.64) {
    if (!ship.listSide) ship.listSide = across >= 0 ? 1 : -1;
    const severity = Math.min(1, (0.64 - hullFrac) / 0.34);
    ship.listTarget = ship.listSide * (0.19 + 0.22 * severity);
    ship.list = (ship.list || 0) + (ship.listTarget - (ship.list || 0)) * 0.65;
  }
  if (!ship.mastDown && sailFrac < 0.62 && (sailFrac < 0.48 || rng.chance(0.45))) {
    ship.mastDown = 0.28;
    ship.mastSide = ship.listSide || (across >= 0 ? 1 : -1);
    world.events.emit('mastDown', { ship, x: ship.x, z: ship.z });
  }
  if (hullFrac < 0.55 && rng.chance(0.18)) ship.fire = Math.min(1, ship.fire + 0.5);
  if (ship.ai) ship.ai.provoked = true;
  checkCondition(world, ship);
  return dealt;
}

/** Strike colours or start sinking when the numbers say so. */
export function checkCondition(world, ship) {
  if (!ship.alive || ship.sinking > 0) return;
  if (ship.hull <= 0) {
    ship.sinking = 0.01;
    ship.sail = 0;
    world.events.emit('sinking', { ship });
    return;
  }
  if (ship.faction !== 'player' && !ship.struck) {
    const beaten = ship.hull < ship.hullMax * 0.28 || ship.crew < ship.crewNeed * 0.45 || ship.sails < ship.sailsMax * 0.12;
    if (beaten) {
      ship.struck = true;
      ship.sail = 0;
      world.events.emit('struck', { ship });
    }
  }
}

/** Burning, listing, falling spars and sinking over time. Returns true while the ship still exists. */
export function stepDamage(world, ship, dt) {
  if (ship.listTarget !== undefined) {
    if (ship.hull >= ship.hullMax * 0.68) ship.listTarget = 0;
    const cur = ship.list || 0;
    ship.list = cur + (ship.listTarget - cur) * Math.min(1, dt * 1.8);
  }
  if (ship.mastDown > 0) {
    if (ship.sails >= ship.sailsMax * 0.82) {
      ship.mastDown = 0;
    } else if (ship.mastDown < 1) {
      ship.mastDown = Math.min(1, ship.mastDown + dt * (1.55 + ship.mastDown * 1.8));
    }
  }
  if (ship.fire > 0) {
    ship.hull = Math.max(0, ship.hull - ship.fire * 1.6 * dt);
    ship.fire = Math.max(0, ship.fire - dt * 0.04 * (ship.crew / ship.crewMax + 0.3));
    checkCondition(world, ship);
  }
  if (ship.sinking > 0) {
    ship.sinking += dt;
    if (ship.sinking > 9) {
      ship.alive = false;
      world.events.emit('sunk', { ship });
      return false;
    }
  }
  return true;
}
