// The harbour sheet shown while docked. The market lists every good with its price here (cheap in
// green where the port makes it, dear in red where it wants it), the best price any other charted
// port pays (so a run is planned at the counter) and what you hold. The shipwright patches and
// refits, the tavern signs on hands and officers, and every offer says what it will do to her
// speed, reload or boarding party. Every button acts at once and the sheet redraws.
import { GOODS } from '../economy/goods.js';
import { buyGood, buyPrice, sellGood, sellPrice } from '../economy/market.js';
import { cargoTons, freeTons, GUN_WEIGHT, loadSpeedFactor } from '../economy/cargoHold.js';
import { RECRUIT_BATCH, GUN_PAIR_COST, buyGunPair, hullRepairCost, mendSails, recruitHands, repairHull, sailRepairCost, sellGunPair } from '../economy/portServices.js';
import { RECRUIT_COST, boardingStrength } from '../economy/crewRoster.js';
import { GOOD_BY_ID } from '../economy/goods.js';
import { OFFICERS, OFFICER_IDS, hireOfficer } from '../economy/officers.js';
import { bestSale, shortPort } from '../economy/tradeHints.js';
import { reloadSeconds } from '../combat/broadside.js';
import { OFFICER_ICONS } from './officerIcons.js';

/** What a change to the ship would do: run `edit` on a copy and measure. */
function whatIf(p, edit) {
  const q = { ...p, cargo: { ...p.cargo } };
  edit(q);
  return {
    speed: (loadSpeedFactor(q) / loadSpeedFactor(p) - 1) * 100,
    reload: reloadSeconds(q) - reloadSeconds(p),
    boarders: boardingStrength(q) - boardingStrength(p),
  };
}
const sgn = (v, d = 0) => `${v >= 0 ? '+' : '−'}${Math.abs(v).toFixed(d)}`;

export function createPortScreen(el, world, onLeave) {
  let isle = null;
  let market = null;

  function render() {
    const p = world.player;
    const rows = GOODS.map((g) => {
      const bp = buyPrice(market, g.id);
      const sp = sellPrice(market, g.id);
      const cls = isle.makes.includes(g.id) ? 'cheap' : isle.wants.includes(g.id) ? 'dear' : '';
      const best = bestSale(world, g.id, isle);
      const gain = best ? best.price - bp : 0;
      const tip = best ? `<span class="${gain > 0 ? 'cheap' : 'muted'}">${best.price} ${shortPort(best.isle)}</span>` : '<span class="muted">—</span>';
      return `<tr><td><span class="sw" style="background:${g.color}"></span><span class="${cls}">${g.short}</span> <span class="muted wt">${g.weight}t</span></td>
        <td class="n ${cls}">${bp}</td><td class="n ${cls}">${sp}</td><td class="tip">${tip}</td><td class="n">${p.cargo[g.id] ?? 0}</td>
        <td class="btns"><button class="small" data-buy="${g.id}" ${p.gold < bp || freeTons(p) < g.weight ? 'disabled' : ''}>Buy</button><button class="small" data-sell="${g.id}" ${(p.cargo[g.id] ?? 0) <= 0 ? 'disabled' : ''}>Sell</button></td></tr>`;
    }).join('');
    // The three best runs from here to any charted port, per ton of hold.
    const runs = GOODS.map((g) => {
      const best = bestSale(world, g.id, isle);
      const bp = buyPrice(market, g.id);
      return best ? { g, bp, best, gain: best.price - bp } : null;
    }).filter((r) => r && r.gain > 0)
      .sort((a, b) => b.gain / b.g.weight - a.gain / a.g.weight)
      .slice(0, 3)
      .map((r) => `<div class="run"><span class="sw" style="background:${r.g.color}"></span><b>${r.g.short}</b> ${r.bp} g here → <b class="cheap">${r.best.price} g</b> at ${r.best.isle.name}<span class="gain">+${r.gain} a crate</span></div>`)
      .join('') || '<div class="run muted">No profitable run to a charted port yet — explore!</div>';
    const hc = hullRepairCost(p);
    const sc = sailRepairCost(p);
    const hands = whatIf(p, (q) => { q.crew = Math.min(q.crewMax, q.crew + RECRUIT_BATCH); });
    const gun = whatIf(p, (q) => { q.guns += 1; });
    const officers = OFFICER_IDS.map((id) => {
      const o = OFFICERS[id];
      const aboard = !!p.officers?.[id];
      return `<div class="service officer">${OFFICER_ICONS[o.icon]}<span><b>${o.title}</b> ${o.name}<small>${o.perk}</small></span>
        ${aboard ? '<em>aboard</em>' : `<button data-hire="${id}" ${p.gold < o.cost ? 'disabled' : ''}>${o.cost} g</button>`}</div>`;
    }).join('');
    el.innerHTML = `<div class="panel port-sheet">
      <h2>${isle.name}</h2>
      <div class="tagline">Makes <b class="cheap">${isle.makes.map((id) => GOOD_BY_ID[id].short).join(' & ')}</b> cheap · Pays dear for <b class="dear">${isle.wants.map((id) => GOOD_BY_ID[id].short).join(' & ')}</b></div>
      <div class="port-cols">
        <div><div class="panel-title">Market</div>
          <table><tr><th>Good</th><th>Buy</th><th>Sell</th><th>Best sale</th><th>Hold</th><th></th></tr>${rows}</table>
          <div class="panel-title">Best Trade Runs</div>${runs}
          <p class="muted note">Every ton in the hold slows her; light, dear goods pay best.</p></div>
        <div><div class="panel-title">Shipwright</div>
          <div class="service"><span>Patch hull ${Math.ceil(p.hull)}/${p.hullMax}</span><button data-svc="hull" ${hc <= 0 ? 'disabled' : ''}>${hc} g</button></div>
          <div class="service"><span>Mend canvas ${Math.ceil(p.sails)}/${p.sailsMax}</span><button data-svc="sails" ${sc <= 0 ? 'disabled' : ''}>${sc} g</button></div>
          <div class="service"><span>Gun pair (${p.guns}/${p.gunsMax} a side)<small>+${(GUN_WEIGHT * 2).toFixed(0)} t · ${sgn(gun.speed, 1)}% speed · ${sgn(gun.reload, 1)} s reload</small></span><button data-svc="gun" ${p.guns >= p.gunsMax || p.gold < GUN_PAIR_COST ? 'disabled' : ''}>${GUN_PAIR_COST} g</button></div>
          <div class="service"><span>Sell a gun pair<small>lighter and quicker</small></span><button data-svc="sellgun" ${p.guns <= 2 ? 'disabled' : ''}>+${GUN_PAIR_COST / 2} g</button></div>
          <div class="panel-title">Tavern</div>
          <div class="service"><span>Sign on ${RECRUIT_BATCH} hands (${p.crew}/${p.crewMax})<small>${sgn(hands.reload, 1)} s reload · ${sgn(hands.boarders)} boarders</small></span><button data-svc="crew" ${p.crew >= p.crewMax || p.gold < RECRUIT_COST ? 'disabled' : ''}>${RECRUIT_COST} g each</button></div>
          ${officers}
        </div>
      </div>
      <div class="port-foot"><span><span class="coin"></span> <b>${Math.floor(p.gold).toLocaleString('en-US')}</b> doubloons · Hold ${cargoTons(p).toFixed(1)}/${p.holdMax} t · wages paid</span>
        <button data-svc="leave">Set Sail ⚓</button></div>
    </div>`;
  }

  el.addEventListener('click', (e) => {
    const b = e.target.closest('button');
    if (!b || !isle) return;
    const p = world.player;
    if (b.dataset.buy && buyGood(market, p, b.dataset.buy)) world.events.emit('trade', {});
    if (b.dataset.sell && sellGood(market, p, b.dataset.sell)) world.events.emit('trade', {});
    const svc = b.dataset.svc;
    if (svc === 'hull') repairHull(p);
    if (svc === 'sails') mendSails(p);
    if (svc === 'crew') recruitHands(p);
    if (svc === 'gun') buyGunPair(p);
    if (svc === 'sellgun') sellGunPair(p);
    if (b.dataset.hire && hireOfficer(p, b.dataset.hire)) world.events.emit('hired', { id: b.dataset.hire });
    if (svc === 'leave') {
      onLeave();
      return;
    }
    render();
  });

  return {
    open(target) {
      isle = target;
      market = world.markets.get(target.id);
      render();
      el.classList.remove('hidden');
    },
    close() {
      el.classList.add('hidden');
      isle = null;
    },
    get isOpen() {
      return isle !== null;
    },
  };
}
