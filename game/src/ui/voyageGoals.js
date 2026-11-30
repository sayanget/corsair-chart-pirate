// VOYAGE GOALS, top left: the four aims of the voyage, each with its progress live from the
// world: the purse against the Lantern Charter's 10,000 doubloons, how much of the Shoals is
// charted, the Brethren's bounty on the VNS Resolute, and the Drowned Hoard's bearing. Infamy and
// the tally of sunk ships and prizes sit underneath.
import { GOAL_GOLD } from '../core/config.js';
import { compassName, dist, headingTo } from '../core/mathUtil.js';
import { chartedShare } from '../world/fogOfWar.js';
import { hoardSpot } from '../world/archipelago.js';
import { bountyAfloat } from '../game/bounty.js';

const fmt = (n) => Math.floor(n).toLocaleString('en-US');
/** World units are yards; a nautical mile is about 2,025 of them. */
export const range = (d) => (d < 1000 ? `${Math.round(d / 10) * 10} yd` : `${(d / 2025).toFixed(1)} nm`);
const box = (done) => `<span class="ck${done ? ' done' : ''}">${done ? '✓' : ''}</span>`;

export function createVoyageGoals(el) {
  let last = '';
  return {
    draw(world) {
      const p = world.player;
      const gold = Math.min(1, p.gold / GOAL_GOLD);
      const share = chartedShare(world.fog);
      const isles = world.isles.filter((i) => i.discovered).length;
      const b = world.bounty;
      const afloat = bountyAfloat(world);
      const bountyState = b.claimed ? 'PAID' : afloat
        ? `afloat · ${range(dist(p.x, p.z, afloat.x, afloat.z))} ${compassName(headingTo(p.x, p.z, afloat.x, afloat.z))}`
        : 'not yet sighted';
      const h = hoardSpot(world.isles);
      const hoard = world.hoardTaken ? 'raised!' : `${range(dist(p.x, p.z, h.x, h.z))} ${compassName(headingTo(p.x, p.z, h.x, h.z))}`;
      const html = `<div class="panel-title">Voyage Goals</div>
        <div class="goal">${box(p.gold >= GOAL_GOLD)}<span class="coin"></span><b>${fmt(p.gold)}</b><span class="muted">/ ${fmt(GOAL_GOLD)} doubloons</span></div>
        <div class="bar goal"><i style="width:${(gold * 100).toFixed(1)}%"></i></div>
        <div class="goal">${box(share >= 0.95)}Chart <b>${Math.round(share * 100)}%</b><span class="muted">explored · ${isles}/${world.isles.length} isles</span></div>
        <div class="bar chartbar"><i style="width:${(share * 100).toFixed(1)}%"></i></div>
        <div class="goal">${box(b.claimed)}Bounty <b>${b.name}</b><span class="gold">${fmt(b.reward)} g</span></div>
        <div class="goal-sub">${b.label} · ${bountyState}</div>
        <div class="goal">${box(world.hoardTaken)}Drowned Hoard <b>${hoard}</b></div>
        <div class="goal-sub">Infamy <span class="stars">${'☠'.repeat(world.infamy)}${'·'.repeat(5 - world.infamy)}</span> · ${world.stats.sunk} sunk · ${world.stats.prizes} prizes</div>`;
      if (html !== last) {
        el.innerHTML = html;
        last = html;
      }
    },
  };
}
