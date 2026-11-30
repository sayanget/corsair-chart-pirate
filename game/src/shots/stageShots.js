// Screenshot scenes behind ?shot=<name>&seed=N. Each one sets up the real world with the real
// rules (ships, guns, chart, HUD) at a chosen moment, steps the simulation forward with fixed
// steps so smoke, balls and splashes are where the game would put them, frames the camera, paints
// twice and sets window.__shotReady. Same seed, same frame.
import { STEP } from '../core/config.js';
import { forwardOf, wrapAngle } from '../core/mathUtil.js';
import { stepWorld } from '../game/simulation.js';
import { fireBroadside } from '../combat/broadside.js';
import { aimSolution } from '../combat/aiming.js';
import { spawnShip } from '../ai/encounterSpawner.js';
import { revealAround } from '../world/fogOfWar.js';
import { logLine } from '../game/gameState.js';
import { createPortScreen } from '../ui/portScreen.js';
import { createScreens } from '../ui/screens.js';

const dirOf = (h, d) => {
  const f = forwardOf(h);
  return { x: f.x * d, z: f.z * d };
};

/** Sail a route through the chart, uncovering the sea and naming islands as the game would. */
function exploreRoute(world, points) {
  for (let i = 1; i < points.length; i += 1) {
    const [x0, z0] = points[i - 1];
    const [x1, z1] = points[i];
    const n = Math.ceil(Math.hypot(x1 - x0, z1 - z0) / 60);
    for (let k = 0; k <= n; k += 1) revealAround(world.fog, x0 + ((x1 - x0) * k) / n, z0 + ((z1 - z0) * k) / n);
  }
  for (const isle of world.isles) {
    const charted = points.some(([x, z]) => Math.hypot(x - isle.x, z - isle.z) < 700);
    if (charted && !isle.discovered) {
      isle.discovered = true;
      world.stats.charted += 1;
    }
  }
}

/** A captain some weeks into the voyage: richer, better armed, infamous. */
function seasonedCaptain(world) {
  const p = world.player;
  p.gold = 4380;
  p.crew = 44;
  p.guns = 8;
  p.cargo = { pepper: 12, silk: 9, rum: 8, pearls: 6 };
  p.hull = 118;
  p.sails = 91;
  p.morale = 0.85;
  p.sail = 2;
  p.sailSet = 2;
  world.infamy = 2;
  world.stats = { sunk: 3, prizes: 2, charted: 1, traded: 6 };
}

let activeView = null;

/** Advance the world (and its smoke and spray) by fixed steps, AI held so the scene stays framed. */
function step(world, seconds, opts = { frozenAI: true, noSpawn: true }) {
  const n = Math.round(seconds / STEP);
  for (let i = 0; i < n; i += 1) {
    stepWorld(world, 0, STEP, opts);
    if (activeView) activeView.sync(world.time, STEP);
  }
}

function finish(ctx, paint) {
  let painted = 0;
  const go = () => {
    paint();
    painted += 1;
    if (painted < 3) requestAnimationFrame(go);
    else window.__shotReady = true;
  };
  requestAnimationFrame(go);
}

/** The cover: the Magpie under full sail lets fly her starboard battery at a Varn frigate, a Raven sloop on the horizon. */
function broadsideScene(ctx) {
  const { world, view, hud } = ctx;
  const p = world.player;
  seasonedCaptain(world);
  exploreRoute(world, [[0, 300], [-600, 0], [-1300, -300], [-900, -900], [-200, -800], [200, -300], [900, -700], [1300, 100]]);
  const h = 0.55;
  p.x = 560;
  p.z = -150;
  p.heading = h;
  p.speed = 24;
  world.wind.dir = wrapAngle(h + 2.1);
  world.wind.speed = 17;
  const eo = dirOf(h + Math.PI / 2 - 0.12, 178);
  const frigate = spawnShip(world, 'navy', p.x + eo.x, p.z + eo.z, wrapAngle(h + Math.PI - 0.15), world.rng);
  frigate.speed = 14;
  frigate.hostile = true;
  frigate.seen = true;
  frigate.hull = frigate.hullMax * 0.78;
  const so = dirOf(h + Math.PI / 2 - 0.62, 640);
  const sloop = spawnShip(world, 'pirate', p.x + so.x, p.z + so.z, wrapAngle(h + 2.6), world.rng);
  sloop.hostile = true;
  sloop.seen = true;
  const mo = dirOf(h + 0.45, 1100);
  spawnShip(world, 'merchant', p.x + mo.x, p.z + mo.z, wrapAngle(h - 1.2), world.rng).seen = true;
  step(world, 2.0);
  // The frigate opened first: her shot is falling short around the Magpie.
  fireBroadside(world, frigate, 'port', p.x, p.z, world.rng);
  step(world, 0.85);
  fireBroadside(world, p, 'starboard', frigate.x, frigate.z, world.rng);
  step(world, 0.62);
  logLine(world, `Sail ho! ${frigate.name} (Navy Frigate)`, 'bad');
  logLine(world, `Sail ho! ${sloop.name} (Raven Sloop)`, 'bad');
  logLine(world, 'Starboard battery: fire as she bears!', 'good');
  // Frame from the Magpie's port quarter, looking across her deck down the arc to the frigate.
  const toF = Math.atan2(frigate.x - p.x, -(frigate.z - p.z));
  const back = dirOf(toF - 0.42, -125);
  const look = { x: (frigate.x - p.x) * 0.42, z: (frigate.z - p.z) * 0.42 };
  const sol = aimSolution(world, p, { x: frigate.x, z: frigate.z }, 'starboard');
  finish(ctx, () => {
    view.sync(world.time, 0);
    view.rig.place(p.x + back.x, 50, p.z + back.z, p.x + look.x, 6, p.z + look.z);
    view.arcs.update(world.time, sol.arcs, null);
    hud.show(true);
    hud.draw(view, 1);
    hud.banners.shout('BROADSIDE!', 'Starboard guns — 8 balls away', 0, true);
    view.render(world.time);
  });
}

/** A beaten Ledger fluyt has struck her colours alongside; the boarders are ready. */
function boardingScene(ctx) {
  const { world, view, hud } = ctx;
  const p = world.player;
  seasonedCaptain(world);
  exploreRoute(world, [[0, 300], [700, 700], [1300, 500], [1200, 1300], [400, 1500], [-400, 1300]]);
  const h = 2.6;
  p.x = 520;
  p.z = 900;
  p.heading = h;
  p.speed = 6;
  p.sail = 1;
  p.sailSet = 1;
  p.reload.port = 2.4;
  p.reloadTime.port = 6;
  world.wind.dir = wrapAngle(h + 0.9);
  const off = dirOf(h + Math.PI / 2, 44);
  const prize = spawnShip(world, 'merchant', p.x + off.x, p.z + off.z, wrapAngle(h - 0.25), world.rng);
  prize.name = 'Saffron Purse';
  prize.hull = prize.hullMax * 0.24;
  prize.sails = prize.sailsMax * 0.4;
  prize.struck = true;
  prize.sail = 0;
  prize.sailSet = 0.5;
  prize.fire = 0.8;
  prize.speed = 3;
  prize.seen = true;
  const no = dirOf(h + 1.9, 700);
  const navy = spawnShip(world, 'navy', p.x + no.x, p.z + no.z, wrapAngle(h - 1.2), world.rng);
  navy.hostile = true;
  navy.seen = true;
  step(world, 4);
  logLine(world, 'Chain shot brings down her main topsail!', 'good');
  logLine(world, 'Saffron Purse strikes her colours! Close and press F to board', 'good');
  logLine(world, `Sail ho! ${navy.name} (Navy Frigate)`, 'bad');
  finish(ctx, () => {
    view.sync(world.time, 0);
    const toPrize = h + Math.PI / 2;
    const b = dirOf(toPrize - 0.75, -105);
    view.rig.place(p.x + b.x, 52, p.z + b.z, p.x + off.x * 0.6 + no.x * 0.12, 4, p.z + off.z * 0.6 + no.z * 0.12);
    const sol = aimSolution(world, p, { x: prize.x, z: prize.z }, 'starboard');
    view.arcs.update(world.time, sol.arcs, null);
    hud.show(true);
    hud.draw(view, 1);
    hud.banners.shout('COLOURS STRUCK!', 'Saffron Purse yields \u2014 grapnels away! (F)', 0, true);
    view.render(world.time);
  });
}

/** Moored under Cindercove's smoking volcano, at the market. */
function portScene(ctx) {
  const { world, view } = ctx;
  const p = world.player;
  seasonedCaptain(world);
  exploreRoute(world, [[0, 300], [800, 200], [1400, 300]]);
  const isle = world.isles.find((i) => i.name === 'Cindercove');
  p.x = isle.port.x;
  p.z = isle.port.z;
  p.heading = wrapAngle(isle.port.angle + Math.PI / 2);
  p.speed = 0;
  p.sail = 0;
  p.sailSet = 0;
  p.hull = 96;
  step(world, 1);
  const screens = createScreens({ onResume() {}, onRestart() {} });
  screens.title(false);
  const port = createPortScreen(document.getElementById('port'), world, () => {});
  port.open(isle);
  finish(ctx, () => {
    view.sync(world.time, 0);
    const a = isle.port.angle;
    const out = { x: Math.sin(a), z: -Math.cos(a) };
    // Stand off the quay, the Magpie in the foreground and the town and volcano behind her.
    const cx = p.x + out.x * 150 - out.z * 70;
    const cz = p.z + out.z * 150 + out.x * 70;
    view.rig.place(cx, 34, cz, p.x - out.x * 60 - out.z * 120, 30, p.z - out.z * 60 + out.x * 120);
    view.render(world.time);
  });
}

/** The captain's chart, well explored. */
function chartScene(ctx) {
  const { world, view, hud } = ctx;
  const p = world.player;
  seasonedCaptain(world);
  exploreRoute(world, [[0, 300], [-600, 0], [-1500, -300], [-1500, 900], [-300, 1600], [900, 1400], [1500, 400], [1100, -900], [200, -600], [-800, -1200]]);
  p.x = -500;
  p.z = -1000;
  p.heading = 0.6;
  spawnShip(world, 'pirate', p.x + 300, p.z - 250, 2.5, world.rng);
  spawnShip(world, 'merchant', p.x - 200, p.z + 380, 1.2, world.rng);
  step(world, 1);
  const screens = createScreens({ onResume() {}, onRestart() {} });
  screens.title(false);
  screens.chart(true);
  finish(ctx, () => {
    view.sync(world.time, 0);
    view.rig.update(0, p);
    hud.show(true);
    hud.draw(view, 1);
    hud.drawFullChart();
    view.render(world.time);
  });
}

/** The title card: the Magpie standing out from Saltmarrow under full sail. */
function titleScene(ctx) {
  const { world, view } = ctx;
  const p = world.player;
  const home = world.isles[0];
  const a = home.port.angle;
  p.x = home.port.x + Math.sin(a) * 200;
  p.z = home.port.z - Math.cos(a) * 200;
  p.heading = wrapAngle(a - 1.2);
  p.sail = 2;
  p.sailSet = 2;
  p.speed = 18;
  world.wind.dir = wrapAngle(p.heading + 2.0);
  const so = dirOf(p.heading + 0.5, 700);
  spawnShip(world, 'pirate', p.x + so.x, p.z + so.z, wrapAngle(p.heading + 2.4), world.rng);
  step(world, 2);
  finish(ctx, () => {
    view.sync(world.time, 0);
    const c = dirOf(p.heading + 1.75, 105);
    view.rig.place(p.x + c.x, 20, p.z + c.z, p.x - c.x * 0.4, 26, p.z - c.z * 0.4);
    view.render(world.time);
  });
}

const SCENES = { broadside: broadsideScene, boarding: boardingScene, port: portScene, chart: chartScene, title: titleScene };

export function stageShot(name, ctx) {
  activeView = ctx.view;
  document.getElementById('title').classList.toggle('hidden', name !== 'title');
  (SCENES[name] ?? titleScene)(ctx);
}
