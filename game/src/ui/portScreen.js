// The harbour sheet shown while docked: the market (buy and sell each good, cheap prices in green
// and dear ones in red, what you hold), and the shipwright, tavern and gunsmith. Every button
// acts at once and the sheet redraws; Enter, Esc or "Set Sail" puts to sea.
import { GOODS } from '../economy/goods.js';
import { buyGood, buyPrice, sellGood, sellPrice } from '../economy/market.js';
import { cargoTons, freeTons } from '../economy/cargoHold.js';
import { RECRUIT_BATCH, GUN_PAIR_COST, buyGunPair, hullRepairCost, mendSails, recruitHands, repairHull, sailRepairCost, sellGunPair } from '../economy/portServices.js';
import { RECRUIT_COST } from '../economy/crewRoster.js';
import { GOOD_BY_ID } from '../economy/goods.js';

export function createPortScreen(el, world, onLeave) {
  let isle = null;
  let market = null;

  function render() {
    const p = world.player;
    const rows = GOODS.map((g) => {
      const bp = buyPrice(market, g.id);
      const sp = sellPrice(market, g.id);
      const cls = isle.makes.includes(g.id) ? 'cheap' : isle.wants.includes(g.id) ? 'dear' : '';
      return `<tr><td><span class="${cls}">${g.name}</span> <span class="muted">${g.weight}t</span></td>
        <td class="n ${cls}">${bp}</td><td class="n ${cls}">${sp}</td><td class="n">${p.cargo[g.id] ?? 0}</td>
        <td><button class="small" data-buy="${g.id}" ${p.gold < bp || freeTons(p) < g.weight ? 'disabled' : ''}>Buy</button>
        <button class="small" data-sell="${g.id}" ${(p.cargo[g.id] ?? 0) <= 0 ? 'disabled' : ''}>Sell</button></td></tr>`;
    }).join('');
    const hc = hullRepairCost(p);
    const sc = sailRepairCost(p);
    el.innerHTML = `<div class="panel port-sheet">
      <h2>${isle.name}</h2>
      <div class="tagline">Makes ${isle.makes.map((id) => GOOD_BY_ID[id].short).join(' & ')} · Wants ${isle.wants.map((id) => GOOD_BY_ID[id].short).join(' & ')}</div>
      <div class="port-cols">
        <div><div class="panel-title">Market</div>
          <table><tr><th>Good</th><th>Buy</th><th>Sell</th><th>Hold</th><th></th></tr>${rows}</table></div>
        <div><div class="panel-title">Shipwright &amp; Tavern</div>
          <div class="service"><span>Patch hull ${Math.ceil(p.hull)}/${p.hullMax}</span><button data-svc="hull" ${hc <= 0 ? 'disabled' : ''}>${hc} g</button></div>
          <div class="service"><span>Mend canvas ${Math.ceil(p.sails)}/${p.sailsMax}</span><button data-svc="sails" ${sc <= 0 ? 'disabled' : ''}>${sc} g</button></div>
          <div class="service"><span>Sign on ${RECRUIT_BATCH} hands (${p.crew}/${p.crewMax})</span><button data-svc="crew" ${p.crew >= p.crewMax || p.gold < RECRUIT_COST ? 'disabled' : ''}>${RECRUIT_COST} g each</button></div>
          <div class="service"><span>Buy a gun pair (${p.guns}/${p.gunsMax} a side)</span><button data-svc="gun" ${p.guns >= p.gunsMax || p.gold < GUN_PAIR_COST ? 'disabled' : ''}>${GUN_PAIR_COST} g</button></div>
          <div class="service"><span>Sell a gun pair (lighter ship)</span><button data-svc="sellgun" ${p.guns <= 2 ? 'disabled' : ''}>+${GUN_PAIR_COST / 2} g</button></div>
          <p class="muted">Heavy holds and heavy guns slow her; more hands load faster and win boardings.</p>
        </div>
      </div>
      <div class="port-foot"><span><b>${Math.floor(p.gold).toLocaleString('en-US')}</b> doubloons · Hold ${cargoTons(p).toFixed(1)}/${p.holdMax} t</span>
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
