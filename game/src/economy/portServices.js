// What a port offers besides its market: the shipwright patches hull and canvas, the tavern
// signs on hands, the gunsmith sells cannon (a pair at a time, one for each side). Docking pays
// the crew's wages; an empty purse at payday sours their mood.
import { RECRUIT_COST, WAGE_PER_HAND } from './crewRoster.js';
import { freeTons, GUN_WEIGHT } from './cargoHold.js';

export const HULL_COST = 3;
export const SAIL_COST = 2;
export const GUN_PAIR_COST = 260;
export const RECRUIT_BATCH = 5;

export function hullRepairCost(ship) {
  return Math.ceil((ship.hullMax - ship.hull) * HULL_COST);
}
export function sailRepairCost(ship) {
  return Math.ceil((ship.sailsMax - ship.sails) * SAIL_COST);
}

export function repairHull(ship) {
  const cost = Math.min(ship.gold, hullRepairCost(ship));
  ship.hull = Math.min(ship.hullMax, ship.hull + cost / HULL_COST);
  ship.fire = 0;
  ship.gold -= cost;
  return cost > 0;
}

export function mendSails(ship) {
  const cost = Math.min(ship.gold, sailRepairCost(ship));
  ship.sails = Math.min(ship.sailsMax, ship.sails + cost / SAIL_COST);
  ship.gold -= cost;
  return cost > 0;
}

export function recruitHands(ship) {
  const n = Math.min(RECRUIT_BATCH, ship.crewMax - ship.crew, Math.floor(ship.gold / RECRUIT_COST));
  if (n <= 0) return false;
  ship.crew += n;
  ship.gold -= n * RECRUIT_COST;
  return true;
}

export function buyGunPair(ship) {
  if (ship.guns >= ship.gunsMax || ship.gold < GUN_PAIR_COST || freeTons(ship) < GUN_WEIGHT) return false;
  ship.guns += 1;
  ship.gold -= GUN_PAIR_COST;
  return true;
}

export function sellGunPair(ship) {
  if (ship.guns <= 2) return false;
  ship.guns -= 1;
  ship.gold += Math.round(GUN_PAIR_COST * 0.5);
  return true;
}

/** Wages on arrival. Returns what was paid. */
export function payWages(ship) {
  const due = ship.crew * WAGE_PER_HAND;
  const paid = Math.min(ship.gold, due);
  ship.gold -= paid;
  ship.morale = paid >= due ? Math.min(1, ship.morale + 0.1) : Math.max(0.1, ship.morale - 0.25);
  return paid;
}
