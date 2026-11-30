// The four hulls that sail the Shoals, each with its own silhouette so you can tell them apart on
// the horizon: the player's two-masted brigantine with cream canvas, the fat ochre-sailed fluyt
// of the Gilded Ledger, the long three-masted Varn frigate in steel-blue, and the black lateen
// sloop of Hask's Ravens.

export const FACTIONS = {
  player: { name: 'Your Crew', color: '#f3e3c3', hostile: false },
  merchant: { name: 'Gilded Ledger Co.', color: '#f0b640', hostile: false },
  navy: { name: 'Varn Admiralty', color: '#8fb6e8', hostile: true },
  pirate: { name: "Hask's Ravens", color: '#ff5b4a', hostile: true },
};

export const SHIP_CLASSES = {
  brigantine: {
    label: 'Brigantine', faction: 'player',
    length: 26, beam: 7.6,
    hull: 140, sails: 100, crewMax: 52, crewNeed: 18,
    guns: 6, gunsMax: 12, hold: 40,
    speed: 30, turn: 0.82, pointing: 0.25, accel: 0.55,
    range: 190,
  },
  fluyt: {
    label: 'Merchant Fluyt', faction: 'merchant',
    length: 25, beam: 9.4,
    hull: 100, sails: 80, crewMax: 26, crewNeed: 10,
    guns: 2, gunsMax: 4, hold: 70,
    speed: 22, turn: 0.5, pointing: 0, accel: 0.35,
    range: 150,
  },
  frigate: {
    label: 'Navy Frigate', faction: 'navy',
    length: 36, beam: 9.2,
    hull: 260, sails: 150, crewMax: 96, crewNeed: 30,
    guns: 9, gunsMax: 14, hold: 50,
    speed: 27, turn: 0.52, pointing: 0, accel: 0.4,
    range: 210,
  },
  sloop: {
    label: 'Raven Sloop', faction: 'pirate',
    length: 20, beam: 6,
    hull: 90, sails: 70, crewMax: 36, crewNeed: 10,
    guns: 4, gunsMax: 6, hold: 30,
    speed: 32, turn: 1.0, pointing: 1, accel: 0.7,
    range: 170,
  },
};

/** Shot types: what each does to hull, rigging and crew, and how far it carries. */
export const SHOT_TYPES = {
  round: { label: 'Round Shot', hull: 1.0, sails: 0.25, crew: 0.15, range: 1.0, key: '1' },
  chain: { label: 'Chain Shot', hull: 0.2, sails: 1.2, crew: 0.1, range: 0.8, key: '2' },
  grape: { label: 'Grapeshot', hull: 0.15, sails: 0.2, crew: 1.0, range: 0.6, key: '3' },
};
