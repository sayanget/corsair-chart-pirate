// Port markets. Each port makes some goods (cheap there) and wants others (dear there), and
// prices drift a little each time you put in and move against you as you trade, so the best runs
// are between ports on opposite sides of the Shoals.
import { GOODS, GOOD_BY_ID } from './goods.js';
import { addCargo, removeCargo } from './cargoHold.js';

export function createMarket(isle, rng) {
  const prices = {};
  for (const g of GOODS) {
    let k = rng.range(0.85, 1.15);
    if (isle.makes.includes(g.id)) k *= 0.55;
    if (isle.wants.includes(g.id)) k *= 1.6;
    prices[g.id] = k;
  }
  return { isle, prices, stock: Object.fromEntries(GOODS.map((g) => [g.id, isle.makes.includes(g.id) ? 40 : 12])) };
}

/** Price to buy one crate here. */
export function buyPrice(market, id) {
  return Math.max(2, Math.round(GOOD_BY_ID[id].base * market.prices[id] * 1.08));
}

/** Price paid for one crate here. */
export function sellPrice(market, id) {
  return Math.max(1, Math.round(GOOD_BY_ID[id].base * market.prices[id] * 0.92));
}

export function buyGood(market, ship, id) {
  const price = buyPrice(market, id);
  if (ship.gold < price || market.stock[id] <= 0) return false;
  if (addCargo(ship, id, 1) !== 1) return false;
  ship.gold -= price;
  market.stock[id] -= 1;
  market.prices[id] *= 1.02;
  return true;
}

export function sellGood(market, ship, id) {
  if (removeCargo(ship, id, 1) !== 1) return false;
  ship.gold += sellPrice(market, id);
  market.stock[id] += 1;
  market.prices[id] *= 0.975;
  return true;
}

/** Prices wander back toward the port's nature while you are at sea. */
export function driftMarket(market, rng) {
  for (const g of GOODS) {
    let home = 1;
    if (market.isle.makes.includes(g.id)) home = 0.55;
    if (market.isle.wants.includes(g.id)) home = 1.6;
    market.prices[g.id] += (home - market.prices[g.id]) * 0.35 + rng.range(-0.06, 0.06);
  }
}
