// One fixed step of the voyage: wind, every ship's helm and motion, coasts and the chart's edge,
// guns and balls in flight, fire and sinking, the fog lifting, sails sighted, new ships spawned.
import { SEA_HALF } from '../core/config.js';
import { dist } from '../core/mathUtil.js';
import { stepWind } from '../sailing/wind.js';
import { stepShipMotion } from '../sailing/shipMotion.js';
import { stepReload } from '../combat/broadside.js';
import { stepProjectiles } from '../combat/projectiles.js';
import { stepDamage, checkCondition } from '../combat/damage.js';
import { thinkCaptain } from '../ai/captainBrain.js';
import { stepSpawner } from '../ai/encounterSpawner.js';
import { coastPenetration } from '../world/archipelago.js';
import { revealAround, SIGHT_RANGE } from '../world/fogOfWar.js';
import { stepWeather, visibleRange } from '../world/weather.js';
import { checkDiscoveries } from './objectives.js';
import { logLine } from './gameState.js';
import { bosunMendRate } from '../economy/officers.js';

export const SIGHTING_RANGE = 950;

/** Keep a ship off the rocks and inside the chart; grinding ashore costs hull. The whole hull is
 * tested, not just her middle: bow, midships and stern points (each padded by her half-beam)
 * against every coast near her, and she is shoved out by the deepest of them. */
function collideWithLand(world, ship, dt) {
  const halfL = ship.klass.length * 0.5;
  const fx = Math.sin(ship.heading);
  const fz = -Math.cos(ship.heading);
  const pad = ship.klass.beam * 0.6;
  for (const isle of world.isles) {
    const reach = isle.r * 1.5 + halfL + pad;
    if ((ship.x - isle.x) ** 2 + (ship.z - isle.z) ** 2 > reach * reach) continue;
    let p = null;
    for (const k of [0.92, 0.45, 0, -0.45, -0.92]) {
      const q = coastPenetration(isle, ship.x + fx * halfL * k, ship.z + fz * halfL * k, k === 0 ? pad : pad * (1 - Math.abs(k) * 0.45));
      if (q.depth > 0 && (!p || q.depth > p.depth)) p = q;
    }
    if (p) {
      ship.x += p.nx * p.depth;
      ship.z += p.nz * p.depth;
      // Driving into the coast: the bow digs in and the way comes off her fast.
      const into = -(fx * p.nx + fz * p.nz);
      if (ship.speed > 6) {
        ship.hull = Math.max(0, ship.hull - ship.speed * 0.5 * dt);
        if (ship === world.player && world.time - (world.lastGround ?? -9) > 3) {
          world.lastGround = world.time;
          logLine(world, 'Breakers! The keel grinds on the reef', 'bad');
          world.events.emit('aground', { ship });
        }
        checkCondition(world, ship);
      }
      ship.speed *= 1 - Math.min(1, (2.5 + Math.max(0, into) * 4) * dt);
    }
  }
  const lim = SEA_HALF - 40;
  if (Math.abs(ship.x) > lim || Math.abs(ship.z) > lim) {
    ship.x = Math.max(-lim, Math.min(lim, ship.x));
    ship.z = Math.max(-lim, Math.min(lim, ship.z));
    ship.speed *= 1 - Math.min(1, 1.5 * dt);
    if (ship === world.player && world.time - (world.lastEdge ?? -9) > 5) {
      world.lastEdge = world.time;
      logLine(world, 'The chart ends here: only fog and sea-serpents beyond', 'bad');
    }
  }
}

/** Shove apart two hulls that touch (no ramming through). */
function separateShips(world) {
  const list = world.ships;
  for (let i = 0; i < list.length; i += 1) {
    for (let j = i + 1; j < list.length; j += 1) {
      const a = list[i];
      const b = list[j];
      if (!a.alive || !b.alive) continue;
      const min = (a.klass.beam + b.klass.beam) * 0.5 + 6;
      const d = dist(a.x, a.z, b.x, b.z);
      if (d > 0.01 && d < min) {
        const push = (min - d) * 0.5;
        const nx = (b.x - a.x) / d;
        const nz = (b.z - a.z) / d;
        a.x -= nx * push;
        a.z -= nz * push;
        b.x += nx * push;
        b.z += nz * push;
      }
    }
  }
}

export function stepWorld(world, helm, dt, opts = {}) {
  const rng = world.rng;
  world.time += dt;
  stepWeather(world, dt);
  if (stepWind(world.wind, dt)) {
    world.events.emit('windShift', { wind: world.wind });
    logLine(world, 'The wind is shifting, Captain!', 'info');
  }
  const p = world.player;
  const sighting = visibleRange(world, SIGHTING_RANGE);
  for (const ship of world.ships) {
    if (!ship.alive) continue;
    const h = ship === p ? (p.sinking > 0 ? 0 : helm) : opts.frozenAI ? 0 : thinkCaptain(ship, world, dt, rng);
    stepShipMotion(ship, h, world.wind, dt, world.time);
    collideWithLand(world, ship, dt);
    stepReload(ship, dt);
    ship.sailSet += (ship.sail - ship.sailSet) * Math.min(1, dt * 2.5);
    if (!stepDamage(world, ship, dt) && ship !== p) {
      world.stats.sunk += 1;
    }
    if (ship !== p && !ship.seen && ship.alive && dist(ship.x, ship.z, p.x, p.z) < sighting) {
      ship.seen = true;
      world.events.emit('sailHo', { ship });
      logLine(world, `Sail ho! ${ship.name} (${ship.klass.label})`, ship.hostile || ship.faction !== 'merchant' ? 'bad' : 'info');
    }
  }
  if (p.sinking === 0) p.sails = Math.min(p.sailsMax, p.sails + bosunMendRate(p) * dt);
  separateShips(world);
  stepProjectiles(world, dt, rng);
  const lastFix = world.track[world.track.length - 1];
  if (!lastFix || dist(lastFix.x, lastFix.z, p.x, p.z) > 40) {
    world.track.push({ x: p.x, z: p.z });
    if (world.track.length > 900) world.track.shift();
  }
  revealAround(world.fog, p.x, p.z, visibleRange(world, SIGHT_RANGE));
  checkDiscoveries(world);
  if (!opts.noSpawn) stepSpawner(world, dt, rng);
}
