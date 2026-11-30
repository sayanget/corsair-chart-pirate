// The CREW & CARGO panel: hands aboard against what the hull needs, morale, guns a side and the
// shot loaded, every crate in the hold, and what all of it costs in speed and reload time, so the
// trade between a full hold, a big crew and heavy guns is always in front of you.
import { GOODS } from '../economy/goods.js';
import { cargoTons, loadSpeedFactor } from '../economy/cargoHold.js';
import { crewReloadFactor, crewSailFactor } from '../economy/crewRoster.js';
import { reloadSeconds } from '../combat/broadside.js';
import { SHOT_TYPES } from '../ships/shipClasses.js';

const pct = (v) => `${Math.round(v * 100)}%`;

export function createCrewCargoPanel(el) {
  let last = '';
  return {
    draw(world) {
      const p = world.player;
      const tons = cargoTons(p);
      const speedK = loadSpeedFactor(p) * crewSailFactor(p);
      const goods = GOODS.filter((g) => (p.cargo[g.id] ?? 0) > 0)
        .map((g) => `<div class="good"><span class="sw" style="background:${g.color}"></span>${g.name}<span class="q">${p.cargo[g.id]}</span></div>`)
        .join('') || '<div class="good muted">The hold is empty</div>';
      const shots = Object.entries(SHOT_TYPES)
        .map(([id, s]) => `<span class="${p.shot === id ? 'on' : ''}">${s.key} ${s.label.split(' ')[0]}</span>`)
        .join('');
      const html = `<div class="panel-title">Crew &amp; Cargo</div>
        <div class="row"><span>Crew</span><b>${p.crew} / ${p.crewMax} hands</b></div>
        <div class="bar crew"><i style="width:${pct(p.crew / p.crewMax)}"></i></div>
        <div class="sub">Need ${p.crewNeed} to sail · Morale ${pct(p.morale)}</div>
        <div class="row"><span>Guns</span><b>${p.guns} a side · ${p.guns * 2} total</b></div>
        <div class="shot-pick">${shots}</div>
        <div class="sub">Reload ${reloadSeconds(p).toFixed(1)} s${crewReloadFactor(p) > 1.05 ? ' (short of gunners)' : ''}</div>
        <div class="row"><span>Hold</span><b>${tons.toFixed(1)} / ${p.holdMax} tons</b></div>
        <div class="bar hold"><i style="width:${pct(Math.min(1, tons / p.holdMax))}"></i></div>
        <div class="goods">${goods}</div>
        <div class="effect">Load &amp; hands: ${speedK >= 1 ? '+' : '−'}${Math.abs(Math.round((speedK - 1) * 100))}% speed</div>`;
      if (html !== last) {
        el.innerHTML = html;
        last = html;
      }
    },
  };
}
