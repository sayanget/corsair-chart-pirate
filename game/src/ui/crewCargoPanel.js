// The CREW & CARGO panel: every row shows what it does to the ship in numbers. Hands aboard set
// the reload time and the boarding party; the officers' perks; guns a side with their range and
// the shot loaded; the hold's weight and the speed it costs; every good with the best price a
// charted port pays for it; and the top speed all of it leaves her.
import { GOODS } from '../economy/goods.js';
import { cargoTons, GUN_WEIGHT, loadSpeedFactor } from '../economy/cargoHold.js';
import { boardingStrength, crewSailFactor } from '../economy/crewRoster.js';
import { OFFICERS, OFFICER_IDS, navigatorSpeedFactor } from '../economy/officers.js';
import { bestSale, shortPort } from '../economy/tradeHints.js';
import { reloadSeconds } from '../combat/broadside.js';
import { arcRange } from '../combat/cannonArc.js';
import { SHOT_TYPES } from '../ships/shipClasses.js';
import { OFFICER_ICONS } from './officerIcons.js';
import { KNOTS } from './windRose.js';
import { clamp } from '../core/mathUtil.js';
import { windStrength } from '../sailing/wind.js';

const pct = (v) => `${Math.round(v * 100)}%`;
const signed = (k) => `${k >= 1 ? '+' : '−'}${Math.abs(Math.round((k - 1) * 100))}%`;

export function createCrewCargoPanel(el) {
  let last = '';
  return {
    draw(world) {
      const p = world.player;
      const tons = cargoTons(p);
      const loadK = loadSpeedFactor(p);
      const allK = loadK * crewSailFactor(p) * navigatorSpeedFactor(p);
      const windK = clamp(windStrength(world.wind) / 16, 0.45, 1.35);
      const top = p.klass.speed * windK * (0.35 + 0.65 * (p.sails / p.sailsMax)) * allK * KNOTS;
      const goods = GOODS.filter((g) => (p.cargo[g.id] ?? 0) > 0)
        .map((g) => {
          const sale = bestSale(world, g.id, world.dockedAt);
          const hint = sale ? `<span class="hint">${sale.price} g @ ${shortPort(sale.isle)}</span>` : '<span class="hint">no buyer charted</span>';
          return `<div class="good"><span class="sw" style="background:${g.color}"></span><span class="gn">${g.short}</span><span class="q">${p.cargo[g.id]}</span>${hint}</div>`;
        })
        .join('') || '<div class="good muted">The hold is empty</div>';
      const shots = Object.entries(SHOT_TYPES)
        .map(([id, s]) => `<span class="${p.shot === id ? 'on' : ''}"><kbd>${s.key}</kbd>${s.label.split(' ')[0]}</span>`)
        .join('');
      const officers = OFFICER_IDS.map((id) => {
        const o = OFFICERS[id];
        const on = !!p.officers?.[id];
        return `<div class="off${on ? '' : ' vacant'}">${OFFICER_ICONS[o.icon]}<div><b>${o.title.replace('Master ', '')}</b><small>${on ? o.perk.split(' · ')[0] : 'hire in port'}</small></div></div>`;
      }).join('');
      const html = `<div class="panel-title">Crew &amp; Cargo</div>
        <div class="row"><span>Crew</span><b>${p.crew} / ${p.crewMax} hands</b></div>
        <div class="bar crew"><i style="width:${pct(p.crew / p.crewMax)}"></i></div>
        <div class="sub">reload <b>${reloadSeconds(p).toFixed(1)} s</b> · boarders <b>${Math.round(boardingStrength(p))}</b> · morale ${pct(p.morale)}</div>
        <div class="officers">${officers}</div>
        <div class="row"><span>Guns</span><b>${p.guns} a side · ${Math.round(arcRange(p))} yd</b></div>
        <div class="shot-pick">${shots}</div>
        <div class="row"><span>Hold</span><b>${tons.toFixed(1)} / ${p.holdMax} t</b></div>
        <div class="bar hold"><i style="width:${pct(Math.min(1, tons / p.holdMax))}"></i></div>
        <div class="sub">cargo + ${(p.guns * 2 * GUN_WEIGHT).toFixed(0)} t of iron: <b class="neg">${signed(loadK)} speed</b></div>
        <div class="goods">${goods}</div>
        <div class="effect">Best speed in this wind <b>${top.toFixed(1)} kn</b> (${signed(allK)})</div>`;
      if (html !== last) {
        el.innerHTML = html;
        last = html;
      }
    },
  };
}
