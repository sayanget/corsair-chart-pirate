// Keeps the sea alive: new sails appear over the horizon around the player, each a flag that
// fits the waters (Varn frigates near the eastern ports, Raven sloops out west and north, Ledger
// fluyts everywhere on the trade lanes), and far-off ships drop out of the world.
import { MAX_SAILS, SEA_HALF } from '../core/config.js';
import { dist, headingTo, TAU } from '../core/mathUtil.js';
import { GOODS } from '../economy/goods.js';
import { addCargo } from '../economy/cargoHold.js';
import { createShip } from '../ships/shipFactory.js';
import { SHIP_NAMES } from '../ships/shipNames.js';
import { coastPenetration } from '../world/archipelago.js';
import { createBrain } from './captainBrain.js';
import { makeBountyShip, wantsBountySpawn } from '../game/bounty.js';

const CLASS_OF = { merchant: 'fluyt', navy: 'frigate', pirate: 'sloop' };

/** Weighted flag for a spot on the sea and the captain's infamy. */
function pickFaction(x, z, infamy, rng) {
  const east = x / SEA_HALF;
  const north = -z / SEA_HALF;
  const w = {
    merchant: 3,
    navy: 0.6 + Math.max(0, east) * 1.5 + infamy * 0.5,
    pirate: 0.8 + Math.max(0, -east) * 1.2 + Math.max(0, north) * 1.2,
  };
  let r = rng() * (w.merchant + w.navy + w.pirate);
  for (const k of ['merchant', 'navy', 'pirate']) {
    r -= w[k];
    if (r <= 0) return k;
  }
  return 'merchant';
}

/** Build an AI ship of a faction at a spot, stocked with a purse and a hold. */
export function spawnShip(world, faction, x, z, heading, rng) {
  const used = new Set(world.ships.map((s) => s.name));
  if (world.bounty) used.add(world.bounty.name); // only the bounty itself sails under that name
  const names = SHIP_NAMES[faction].filter((n) => !used.has(n));
  const ship = createShip(CLASS_OF[faction], {
    x, z, heading,
    name: names.length ? rng.pick(names) : rng.pick(SHIP_NAMES[faction]),
    speed: 12,
  });
  ship.gold = faction === 'merchant' ? rng.int(220, 620) : faction === 'pirate' ? rng.int(260, 760) : rng.int(300, 520);
  const fill = faction === 'merchant' ? 0.75 : 0.3;
  for (let i = 0; i < 6; i += 1) addCargo(ship, rng.pick(GOODS).id, rng.int(2, Math.round(ship.holdMax * fill / 3)));
  ship.ai = createBrain(ship, rng, world.isles);
  world.ships.push(ship);
  return ship;
}

function clearOfLand(world, x, z) {
  return world.isles.every((i) => coastPenetration(i, x, z, 90).depth < 0);
}

export function stepSpawner(world, dt, rng) {
  const p = world.player;
  world.spawnTimer -= dt;
  // Retire ships far astern and out of sight.
  world.ships = world.ships.filter((s) => s === p || (s.alive && dist(s.x, s.z, p.x, p.z) < 1900));
  const others = world.ships.length - 1;
  if (world.spawnTimer > 0 || others >= MAX_SAILS) return;
  world.spawnTimer = rng.range(9, 18);
  for (let tries = 0; tries < 12; tries += 1) {
    const a = rng() * TAU;
    const r = rng.range(800, 1150);
    const x = p.x + Math.sin(a) * r;
    const z = p.z - Math.cos(a) * r;
    if (Math.abs(x) > SEA_HALF - 100 || Math.abs(z) > SEA_HALF - 100 || !clearOfLand(world, x, z)) continue;
    const bounty = wantsBountySpawn(world, rng);
    const faction = bounty ? world.bounty.faction : pickFaction(x, z, world.infamy, rng);
    const heading = headingTo(x, z, p.x, p.z) + rng.range(-1.2, 1.2);
    const ship = spawnShip(world, faction, x, z, heading, rng);
    if (bounty) {
      makeBountyShip(world, ship);
      world.events.emit('bountySighted', { ship });
    }
    return;
  }
}
