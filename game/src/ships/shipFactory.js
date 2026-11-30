// Makes a ship's state: where it is, how it is set, what it carries. Everything else (physics,
// guns, AI, rendering) reads and writes these plain fields.
import { SHIP_CLASSES } from './shipClasses.js';

let nextId = 1;

export function createShip(classId, opts = {}) {
  const c = SHIP_CLASSES[classId];
  return {
    id: nextId++,
    cls: classId,
    klass: c,
    faction: opts.faction ?? c.faction,
    name: opts.name ?? c.label,
    x: opts.x ?? 0,
    z: opts.z ?? 0,
    heading: opts.heading ?? 0,
    speed: opts.speed ?? 0,
    vx: 0,
    vz: 0,
    rudder: 0,
    sail: opts.sail ?? 2, // 0 furled, 1 reefed (half), 2 full
    sailSet: opts.sail ?? 2, // smoothed canvas fraction 0..2 for drawing
    hull: c.hull,
    hullMax: c.hull,
    sails: c.sails,
    sailsMax: c.sails,
    crew: opts.crew ?? Math.round(c.crewMax * 0.8),
    crewMax: c.crewMax,
    crewNeed: c.crewNeed,
    morale: 0.8,
    guns: opts.guns ?? c.guns,
    gunsMax: c.gunsMax,
    holdMax: c.hold,
    cargo: opts.cargo ?? {},
    gold: opts.gold ?? 0,
    shot: 'round',
    reload: { port: 0, starboard: 0 },
    reloadTime: { port: 1, starboard: 1 },
    struck: false,
    sinking: 0,
    alive: true,
    hostile: opts.hostile ?? false,
    heel: 0,
    bob: { h: 0, pitch: 0, roll: 0 },
    recoil: 0,
    hitFlash: 0,
    fire: 0,
    ai: null,
    seen: false,
  };
}
