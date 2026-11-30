// The Brethren's bounty: the pirate council of the Shoals pays a fat purse for one named Varn
// frigate, the VNS Resolute, that has hanged too many of their own. She is not on the sea at the
// start; she comes over the horizon now and then among the navy's patrols (sooner as your infamy
// grows). Sink her or take her as a prize and the bounty is paid at once.
import { logLine } from './gameState.js';

export function createBounty() {
  return { name: 'VNS Resolute', faction: 'navy', label: 'Navy Frigate', reward: 1500, claimed: false, sightings: 0 };
}

export const isBountyShip = (world, ship) => !!world.bounty && !world.bounty.claimed && ship.name === world.bounty.name && ship.faction === world.bounty.faction;

/** Is the bounty ship out on the sea right now? */
export function bountyAfloat(world) {
  return world.ships.find((s) => s.alive && isBountyShip(world, s)) ?? null;
}

/** Should the spawner send the bounty ship next? A little more likely the more infamous you are. */
export function wantsBountySpawn(world, rng) {
  if (!world.bounty || world.bounty.claimed || bountyAfloat(world) || world.time < 60) return false;
  return rng.chance(0.14 + world.infamy * 0.04);
}

/** Toughen a freshly spawned ship into the bounty frigate. */
export function makeBountyShip(world, ship) {
  ship.name = world.bounty.name;
  ship.hullMax = Math.round(ship.hullMax * 1.15);
  ship.hull = ship.hullMax;
  ship.gold += 300;
  ship.hostile = true;
  world.bounty.sightings += 1;
  return ship;
}

function claim(world, ship) {
  if (!isBountyShip(world, ship)) return;
  world.bounty.claimed = true;
  world.player.gold += world.bounty.reward;
  logLine(world, `The Brethren pay the bounty on ${ship.name}: +${world.bounty.reward}`, 'good');
  world.events.emit('bounty', { ship, reward: world.bounty.reward });
}

export function attachBounty(world) {
  world.events.on('sinking', ({ ship }) => {
    if (ship !== world.player) claim(world, ship);
  });
  world.events.on('prize', (r) => claim(world, r.target));
}
