// Wires the sound to the voyage: every broadside, hit, splash, prize and port bell the
// simulation announces plays here, softer the farther it is from the Magpie.
import { createSoundEngine } from './soundEngine.js';
import { createSfx } from './sfx.js';
import { createSeaAmbience } from './seaAmbience.js';
import { createShanty } from './shantyTune.js';
import { dist } from '../core/mathUtil.js';

export function createSoundBoard() {
  const engine = createSoundEngine();
  const sfx = createSfx(engine);
  const amb = createSeaAmbience(engine);
  const shanty = createShanty(engine);
  engine.onStart.push(() => shanty.start());
  let world = null;
  const falloff = (x, z) => (world ? Math.max(0.08, 1 - dist(world.player.x, world.player.z, x, z) / 1400) : 1);

  return {
    engine,
    sfx,
    start: () => engine.start(),
    attach(w) {
      world = w;
      const ev = w.events;
      ev.on('broadside', ({ ship, guns }) => {
        const v = falloff(ship.x, ship.z);
        for (let i = 0; i < Math.min(guns, 6); i += 1) sfx.cannon(v * (i === 0 ? 1 : 0.55), i * 0.08);
      });
      ev.on('hit', (h) => sfx.crunch(0.6 * falloff(h.x, h.z)));
      ev.on('splash', (s) => sfx.splash(0.35 * falloff(s.x, s.z)));
      ev.on('landHit', (s) => sfx.thud(0.6 * falloff(s.x, s.z)));
      ev.on('sailSet', () => sfx.creak());
      ev.on('prize', () => sfx.coins());
      ev.on('hoard', () => sfx.coins());
      ev.on('trade', () => sfx.coins());
      ev.on('discovered', () => sfx.bell());
      ev.on('docked', () => sfx.bell());
    },
    update() {
      if (!world) return;
      amb.update(world);
      shanty.update();
    },
  };
}
