// Tunable numbers shared by every system: the size of the charted sea, the fixed simulation step,
// the goal, and the palette the renderer and the HUD both paint with.

/** Fixed simulation step in seconds (the world always advances in these). */
export const STEP = 1 / 60;

/** The charted sea is a square of this many world units, centred on the origin. */
export const SEA_SIZE = 4200;
export const SEA_HALF = SEA_SIZE / 2;

/** Doubloons the captain must hold to buy the Lantern Charter and win. */
export const GOAL_GOLD = 10000;

/** How many hostile or prize sails the sea keeps alive around the player. */
export const MAX_SAILS = 6;

/** Distance under which a port can be entered, and the speed under which it lets you dock. */
export const DOCK_RANGE = 120;
export const DOCK_SPEED = 9;

/** Distance under which a struck ship can be boarded. */
export const BOARD_RANGE = 46;

export const PALETTE = {
  skyZenith: 0x2a4f9c,
  skyHorizon: 0xffb070,
  sunGlow: 0xffa850,
  fog: 0xf2bf8a,
  seaDeep: 0x07344b,
  seaMid: 0x0e6884,
  seaShallow: 0x37c4bb,
  foam: 0xf6f1e2,
  sand: 0xe6cf95,
  grass: 0x5a9a3a,
  jungle: 0x2f6e2d,
  rock: 0x8c7d6a,
  roof: 0xb4442c,
  arcReady: 0xff2418,
  arcReload: 0xb8461e,
};
