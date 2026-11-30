// The crew: hands to work the sails and to serve the guns. Too few and she tacks sluggishly and
// the guns reload slowly; more hands mean faster broadsides and a stronger boarding party, but
// every hand draws wages at port and weighs on morale when the purse is thin.
import { clamp } from '../core/mathUtil.js';

/** Hands needed to serve every gun on one side at full rate (both sides share them). */
export const HANDS_PER_GUN = 4;

/** Sailing handling 0.55..1 from crew against the hull's minimum. */
export function crewSailFactor(ship) {
  return clamp(0.55 + 0.45 * (ship.crew / ship.crewNeed), 0.55, 1);
}

/** Reload time multiplier (>= 1) from hands left after the sailing watch. */
export function crewReloadFactor(ship) {
  const gunners = Math.max(1, ship.crew - ship.crewNeed * 0.5);
  const need = ship.guns * HANDS_PER_GUN;
  return clamp(need / gunners, 0.75, 3.5);
}

/** Boarding strength: hands times morale. */
export function boardingStrength(ship) {
  return ship.crew * (0.6 + 0.4 * ship.morale) * (ship.faction === 'navy' ? 1.25 : 1);
}

/** Wages a port asks per hand when you dock. */
export const WAGE_PER_HAND = 2;
export const RECRUIT_COST = 35;
