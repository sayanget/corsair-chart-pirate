// The hold: crates of goods by id. Everything aboard has weight (goods and the guns themselves)
// and a loaded ship sits deeper and sails slower, so every crate is a trade against speed.
import { GOODS, GOOD_BY_ID } from './goods.js';

/** Tons of each cannon (both sides count). */
export const GUN_WEIGHT = 1.5;

export function cargoTons(ship) {
  let t = 0;
  for (const id in ship.cargo) t += ship.cargo[id] * GOOD_BY_ID[id].weight;
  return t;
}

export function freeTons(ship) {
  return Math.max(0, ship.holdMax - cargoTons(ship));
}

/** Load as a fraction of a full hold, counting the guns as extra weight. */
export function loadRatio(ship) {
  return (cargoTons(ship) + ship.guns * 2 * GUN_WEIGHT * 0.5) / ship.holdMax;
}

/** Speed multiplier from load: an empty ship is a touch quick, a full one loses about a third. */
export function loadSpeedFactor(ship) {
  return 1.06 - 0.36 * Math.min(1.3, loadRatio(ship));
}

/** Add up to `qty` crates that fit; returns how many went in. */
export function addCargo(ship, id, qty) {
  const fit = Math.floor(freeTons(ship) / GOOD_BY_ID[id].weight + 1e-6);
  const n = Math.max(0, Math.min(qty, fit));
  if (n > 0) ship.cargo[id] = (ship.cargo[id] ?? 0) + n;
  return n;
}

export function removeCargo(ship, id, qty) {
  const n = Math.min(qty, ship.cargo[id] ?? 0);
  ship.cargo[id] = (ship.cargo[id] ?? 0) - n;
  if (ship.cargo[id] <= 0) delete ship.cargo[id];
  return n;
}

/** Value of everything in the hold at base prices (for prizes). */
export function cargoValue(ship) {
  let v = 0;
  for (const g of GOODS) v += (ship.cargo[g.id] ?? 0) * g.base;
  return v;
}
