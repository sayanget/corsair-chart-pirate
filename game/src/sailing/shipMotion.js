// Ship handling. Speed comes from the wind on the canvas (points of sail x sail set x wind
// strength) cut by torn rigging, load and too few hands. The helm answers at once: the rudder
// swings in a fraction of a second and even a slow ship turns, only faster with way on. The swell
// adds pitch, roll and a little bob for the eye but never touches course or speed.
import { approach, clamp, forwardOf, wrapAngle } from '../core/mathUtil.js';
import { angleOffWind, sailEfficiency } from './pointsOfSail.js';
import { windStrength } from './wind.js';
import { swellAt } from './swell.js';
import { loadSpeedFactor } from '../economy/cargoHold.js';
import { crewSailFactor } from '../economy/crewRoster.js';
import { bosunHelmFactor, effectivePointing, navigatorSpeedFactor } from '../economy/officers.js';

const SAIL_FRACTION = [0, 0.58, 1];

/** The speed (world units/s) the ship would settle at right now. */
export function targetSpeed(ship, wind) {
  const k = ship.klass;
  const eff = sailEfficiency(angleOffWind(ship.heading, wind), effectivePointing(ship));
  const windK = clamp(windStrength(wind) / 16, 0.45, 1.35);
  const rig = 0.35 + 0.65 * (ship.sails / ship.sailsMax);
  const setK = SAIL_FRACTION[ship.sail];
  let v = k.speed * eff * windK * rig * setK * loadSpeedFactor(ship) * crewSailFactor(ship) * navigatorSpeedFactor(ship);
  // A heavy sea: beam-on she labours and loses way, and more so pressed under full canvas.
  const heavy = wind.heavy || 0;
  if (heavy > 0) {
    const beam = Math.abs(Math.sin(angleOffWind(ship.heading, wind)));
    v *= 1 - heavy * (0.16 * beam + (ship.sail === 2 ? 0.14 : 0));
  }
  return v;
}

/** One fixed step of motion. `helm` is -1..1 (port..starboard). */
export function stepShipMotion(ship, helm, wind, dt, time) {
  const k = ship.klass;
  if (ship.sinking > 0) {
    ship.speed = approach(ship.speed, 0, 0.8, dt);
  } else {
    const want = targetSpeed(ship, wind);
    const rate = want > ship.speed ? k.accel : k.accel * 1.4;
    ship.speed = approach(ship.speed, want, rate, dt);
  }
  // Rudder: swings to the helm quickly (0.12 s), so the bow starts to move on the same frame.
  ship.rudder = approach(ship.rudder, helm, 8, dt);
  const way = clamp(ship.speed / (k.speed * 0.5), 0, 1);
  const heavy = wind.heavy || 0;
  let turnRate = k.turn * (0.38 + 0.62 * way) * crewSailFactor(ship) * bosunHelmFactor(ship);
  if (heavy > 0) turnRate /= 1 + heavy * 0.45; // the swell fights the rudder
  // Full canvas in a storm strains the rigging: the sails tear slowly until she is reefed.
  if (heavy > 0.55 && ship.sail === 2 && ship.sinking === 0) ship.sails = Math.max(ship.sailsMax * 0.35, ship.sails - (heavy - 0.55) * 0.5 * dt);
  ship.heading = wrapAngle(ship.heading + ship.rudder * turnRate * dt);

  const f = forwardOf(ship.heading);
  // A little leeway: pushed downwind in proportion to how hard the canvas works.
  const lee = 0.05 * ship.speed;
  const wx = Math.sin(wind.dir);
  const wz = -Math.cos(wind.dir);
  ship.vx = f.x * ship.speed + wx * lee;
  ship.vz = f.z * ship.speed + wz * lee;
  ship.x += ship.vx * dt;
  ship.z += ship.vz * dt;

  // Heel into the wind pressure and into the turn; pitch and roll from the swell under the hull.
  const heelTarget = -ship.rudder * way * 0.07 + Math.sin(wrapAngle(wind.dir - ship.heading)) * 0.06 * (ship.sail / 2);
  ship.heel = approach(ship.heel, heelTarget * (1 + heavy * 0.8), 2, dt);
  const s = swellAt(ship.x, ship.z, time, wind.swell ?? 1);
  const fx = f.x;
  const fz = f.z;
  ship.bob.h = s.h * 0.85;
  ship.bob.pitch = Math.atan(s.sx * fx + s.sz * fz) * 0.7;
  ship.bob.roll = Math.atan(s.sx * fz - s.sz * fx) * 0.6;
  ship.recoil = approach(ship.recoil, 0, 4, dt);
  ship.hitFlash = Math.max(0, ship.hitFlash - dt * 2);
}
