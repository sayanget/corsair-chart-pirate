// The Magpie's officers, signed on in port taverns. Each has one perk that the rules read
// directly: the master gunner drills faster reloads, the bosun keeps her nimble on the helm and
// knots torn canvas back together at sea, and the navigator squeezes more speed out of every
// point of sail and lets her point a little higher into the wind.

export const OFFICERS = {
  gunner: { title: 'Master Gunner', name: 'Ida Flint', cost: 450, perk: '−15% reload', icon: 'gun' },
  bosun: { title: 'Bosun', name: 'Old Teague', cost: 380, perk: '+15% helm · mends canvas', icon: 'knot' },
  navigator: { title: 'Navigator', name: 'Senna Vale', cost: 520, perk: '+6% speed · 8° closer to wind', icon: 'star' },
};

export const OFFICER_IDS = Object.keys(OFFICERS);

const has = (ship, id) => !!ship.officers?.[id];

/** Reload multiplier from the master gunner. */
export const gunnerReloadFactor = (ship) => (has(ship, 'gunner') ? 0.85 : 1);

/** Helm (turn rate) multiplier from the bosun. */
export const bosunHelmFactor = (ship) => (has(ship, 'bosun') ? 1.15 : 1);

/** Canvas the bosun's sailmakers mend per second at sea. */
export const bosunMendRate = (ship) => (has(ship, 'bosun') ? 0.35 : 0);

/** Speed multiplier from the navigator. */
export const navigatorSpeedFactor = (ship) => (has(ship, 'navigator') ? 1.06 : 1);

/** Extra pointing (0..1 scale used by the points of sail) from the navigator: about 8 degrees. */
export const navigatorPointing = (ship) => (has(ship, 'navigator') ? 0.67 : 0);

/** The rig's pointing ability with the navigator aboard. */
export const effectivePointing = (ship) => Math.min(1.4, ship.klass.pointing + navigatorPointing(ship));

/** Sign an officer on. Returns false if already aboard or the purse is short. */
export function hireOfficer(ship, id) {
  const o = OFFICERS[id];
  if (!o || has(ship, id) || ship.gold < o.cost) return false;
  ship.officers = { ...(ship.officers ?? {}), [id]: true };
  ship.gold -= o.cost;
  return true;
}
