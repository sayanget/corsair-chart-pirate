// The voyage's goal and its ends. Win: hold enough doubloons to buy the Lantern Charter and rule
// the Shoals. Lose: the Magpie sinks, or her last hand is gone. Along the way the chart pays a
// cartographer's fee for each new island, and the Drowned Hoard waits off Skullbrine Atoll.
import { GOAL_GOLD } from '../core/config.js';
import { dist } from '../core/mathUtil.js';
import { hoardSpot } from '../world/archipelago.js';
import { SIGHT_RANGE } from '../world/fogOfWar.js';
import { logLine } from './gameState.js';

export const DISCOVERY_FEE = 120;
export const HOARD_GOLD = 2600;

/** 'play', 'won' or 'lost' with a reason. */
export function voyageOutcome(world) {
  const p = world.player;
  if (p.gold >= GOAL_GOLD) return { state: 'won', reason: 'The Lantern Charter is yours. The Ember Shoals bow to the Magpie.' };
  if (!p.alive || p.sinking > 4) return { state: 'lost', reason: 'The Magpie’s Wager slips beneath the swell.' };
  if (p.crew <= 0) return { state: 'lost', reason: 'Not a hand left to haul a line. The Magpie drifts, a ghost ship.' };
  return { state: 'play' };
}

/** Name islands that come within sight and pay the fee for each. */
export function checkDiscoveries(world) {
  const p = world.player;
  for (const isle of world.isles) {
    if (isle.discovered) continue;
    if (dist(p.x, p.z, isle.x, isle.z) < SIGHT_RANGE + isle.r * 0.5) {
      isle.discovered = true;
      p.gold += DISCOVERY_FEE;
      world.stats.charted += 1;
      logLine(world, `Land ho! ${isle.name} charted (+${DISCOVERY_FEE} fee)`, 'good');
      world.events.emit('discovered', { isle });
    }
  }
}

/** Is the player over the hoard, slow enough to send divers down? */
export function canDiveHoard(world) {
  if (world.hoardTaken) return false;
  const h = hoardSpot(world.isles);
  return dist(world.player.x, world.player.z, h.x, h.z) < 150 && world.player.speed < 12;
}

export function diveHoard(world) {
  world.hoardTaken = true;
  world.player.gold += HOARD_GOLD;
  logLine(world, `Divers raise the Drowned Hoard! +${HOARD_GOLD} doubloons`, 'good');
  world.events.emit('hoard', { gold: HOARD_GOLD });
}
