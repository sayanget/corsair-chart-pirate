// Boarding a ship that has struck (or is badly undermanned): grapnels across, the two crews
// fight it out by numbers and morale, and the winner takes the purse and as much of the hold as
// fits. Some of a beaten crew sign on with you. A lost boarding costs hands and sends you back.
import { BOARD_RANGE } from '../core/config.js';
import { dist } from '../core/mathUtil.js';
import { GOODS } from '../economy/goods.js';
import { addCargo } from '../economy/cargoHold.js';
import { boardingStrength } from '../economy/crewRoster.js';

export function boardableTarget(world, player) {
  let best = null;
  let bestD = Infinity;
  for (const s of world.ships) {
    if (s === player || !s.alive || s.sinking > 0 || s.plundered) continue;
    const d = dist(player.x, player.z, s.x, s.z);
    const reach = BOARD_RANGE + s.klass.length * 0.5;
    const weak = s.struck || s.crew < s.crewNeed * 0.6;
    if (weak && d < reach && d < bestD) {
      best = s;
      bestD = d;
    }
  }
  return best;
}

/** The two boarding parties as numbers, and our chance of carrying her deck (0..1). */
export function boardingOdds(player, target) {
  const ours = boardingStrength(player);
  const theirs = boardingStrength(target) * (target.struck ? 0.45 : 1);
  // Both sides roll 0.8..1.2; count the grid of outcomes we win.
  let won = 0;
  const N = 24;
  for (let i = 0; i < N; i += 1) {
    for (let j = 0; j < N; j += 1) if (ours * (0.8 + (0.4 * (i + 0.5)) / N) > theirs * (0.8 + (0.4 * (j + 0.5)) / N)) won += 1;
  }
  return { ours: Math.round(ours), theirs: Math.round(theirs), chance: won / (N * N) };
}

export function resolveBoarding(world, player, target, rng) {
  const ours = boardingStrength(player) * rng.range(0.8, 1.2);
  const theirs = boardingStrength(target) * (target.struck ? 0.45 : 1) * rng.range(0.8, 1.2);
  const won = ours > theirs;
  const lossK = Math.min(0.9, theirs / Math.max(1, ours));
  const lost = Math.min(player.crew - 1, Math.round(player.crew * 0.18 * lossK + rng.range(0, 3)));
  player.crew -= lost;
  const result = { won, lost, target, gold: 0, goods: [], recruits: 0 };
  if (won) {
    result.gold = target.gold;
    player.gold += target.gold;
    target.gold = 0;
    for (const g of GOODS) {
      const n = addCargo(player, g.id, target.cargo[g.id] ?? 0);
      if (n > 0) result.goods.push({ id: g.id, name: g.short, n });
    }
    result.recruits = Math.min(player.crewMax - player.crew, Math.round(target.crew * 0.3));
    player.crew += result.recruits;
    player.morale = Math.min(1, player.morale + 0.15);
    target.plundered = true;
    target.crew = 0;
    target.sinking = 0.01; // scuttled after the prize is taken
    world.events.emit('prize', result);
  } else {
    player.morale = Math.max(0.1, player.morale - 0.2);
    world.events.emit('repelled', result);
  }
  return result;
}
