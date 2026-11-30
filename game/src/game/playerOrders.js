// The captain's orders, turned from key presses into deeds: set more or less canvas, choose the
// shot, fire a broadside at the aim point, and the context order (F): board a struck prize, dive
// for the hoard, or bring her alongside a quay.
import { DOCK_RANGE, DOCK_SPEED } from '../core/config.js';
import { dist } from '../core/mathUtil.js';
import { fireBroadside } from '../combat/broadside.js';
import { boardableTarget, boardingOdds, resolveBoarding } from '../combat/boarding.js';
import { canDiveHoard, diveHoard } from './objectives.js';
import { logLine } from './gameState.js';

export function nearestPort(world) {
  const p = world.player;
  let best = null;
  let bestD = Infinity;
  for (const isle of world.isles) {
    if (!isle.port) continue;
    const d = dist(p.x, p.z, isle.port.x, isle.port.z);
    if (d < bestD) {
      best = isle;
      bestD = d;
    }
  }
  return { isle: best, d: bestD };
}

/** What F would do right now: { kind, label, target } or null. */
export function contextOrder(world) {
  const p = world.player;
  if (p.sinking > 0) return null;
  const prize = boardableTarget(world, p);
  if (prize) {
    const odds = boardingOdds(p, prize);
    return {
      kind: 'board',
      label: `F — Board the ${prize.name} · ${odds.ours} boarders vs ${odds.theirs} · ${Math.round(odds.chance * 100)}% to carry her`,
      target: prize,
      odds,
    };
  }
  if (canDiveHoard(world)) return { kind: 'hoard', label: 'F — Send divers for the Drowned Hoard' };
  const port = nearestPort(world);
  if (port.d < DOCK_RANGE) {
    if (p.speed > DOCK_SPEED) return { kind: 'slow', label: `Shorten sail (S) to dock at ${port.isle.name}` };
    return { kind: 'dock', label: `F — Dock at ${port.isle.name}`, target: port.isle };
  }
  return null;
}

/** Apply one order. Returns an outcome for the UI ({ dock: isle } or { boarding: result }) or null. */
export function giveOrder(world, action, aim) {
  const p = world.player;
  if (p.sinking > 0) return null;
  switch (action) {
    case 'sailUp':
      p.sail = Math.min(2, p.sail + 1);
      world.events.emit('sailSet', { ship: p });
      return null;
    case 'sailDown':
      p.sail = Math.max(0, p.sail - 1);
      world.events.emit('sailSet', { ship: p });
      return null;
    case 'shotRound': p.shot = 'round'; world.events.emit('shotType', p.shot); return null;
    case 'shotChain': p.shot = 'chain'; world.events.emit('shotType', p.shot); return null;
    case 'shotGrape': p.shot = 'grape'; world.events.emit('shotType', p.shot); return null;
    case 'firePort':
    case 'fireStarboard': {
      const side = action === 'firePort' ? 'port' : 'starboard';
      const ok = fireBroadside(world, p, side, aim?.x, aim?.z, world.rng);
      if (!ok) world.events.emit('notLoaded', { side });
      return null;
    }
    case 'interact': {
      const order = contextOrder(world);
      if (!order) return null;
      if (order.kind === 'board') return { boarding: resolveBoarding(world, p, order.target, world.rng) };
      if (order.kind === 'hoard') {
        diveHoard(world);
        return null;
      }
      if (order.kind === 'dock') {
        p.speed = 0;
        p.sail = 0;
        logLine(world, `Moored at ${order.target.name}`, 'info');
        return { dock: order.target };
      }
      return null;
    }
    default:
      return null;
  }
}
