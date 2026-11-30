// The trade goods of the Ember Shoals: what a crate weighs in the hold and what it is worth on an
// average quay. Heavy cheap goods fill a hold fast and slow the ship; light dear ones do not.

export const GOODS = [
  { id: 'rum', name: 'Blackstrap Rum', short: 'Rum', weight: 1.0, base: 30, color: '#8a3b1c' },
  { id: 'sugar', name: 'Cane Sugar', short: 'Sugar', weight: 1.0, base: 20, color: '#e9dfc4' },
  { id: 'timber', name: 'Ironwood Timber', short: 'Timber', weight: 2.0, base: 16, color: '#7a5532' },
  { id: 'pepper', name: 'Emberpepper', short: 'Pepper', weight: 0.5, base: 64, color: '#c8432a' },
  { id: 'silk', name: 'Dusk Silk', short: 'Silk', weight: 0.5, base: 96, color: '#6c4fa3' },
  { id: 'pearls', name: 'Moon Pearls', short: 'Pearls', weight: 0.1, base: 150, color: '#d9e4ec' },
];

export const GOOD_BY_ID = Object.fromEntries(GOODS.map((g) => [g.id, g]));
