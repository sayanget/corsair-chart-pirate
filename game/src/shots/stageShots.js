// Screenshot scenes behind ?shot=<name>&seed=N. Each one sets up the real world with the real
// rules (ships, guns, chart, HUD) at a chosen moment, steps the simulation forward with fixed
// steps so smoke, balls and splashes are where the game would put them, frames the camera, paints
// twice and sets window.__shotReady. Same seed, same frame.
import { STEP } from '../core/config.js';
import { forwardOf, wrapAngle } from '../core/mathUtil.js';
import { stepWorld } from '../game/simulation.js';
import { fireBroadside } from '../combat/broadside.js';
import { aimSolution, leadPoint } from '../combat/aiming.js';
import { spawnShip } from '../ai/encounterSpawner.js';
import { revealAround } from '../world/fogOfWar.js';
import { logLine } from '../game/gameState.js';
import { createPortScreen } from '../ui/portScreen.js';
import { createScreens } from '../ui/screens.js';
import { makeBountyShip } from '../game/bounty.js';

/** Dev-only framing nudges: ?cam=back,side,up,look (numbers) override a scene's camera. */
const CAM = (new URLSearchParams(window.location.search).get('cam') ?? '').split(',');
const cam = (i, d) => (CAM[i] !== undefined && CAM[i] !== '' && Number.isFinite(Number(CAM[i])) ? Number(CAM[i]) : d);

/** The bearing that looks away from the low sun, so sails and coasts are lit from behind the lens. */
const LIT_BEARING = 2.52;

/** Put the camera `back` units behind (x, z) on a lit bearing (plus `yaw`), `up` high, looking at (x, ly, z). */
function litView(view, x, z, back, up, ly, yaw = 0) {
  const b = LIT_BEARING + yaw;
  view.rig.place(x - Math.sin(b) * back, up, z + Math.cos(b) * back, x, ly, z);
}

const dirOf = (h, d) => {
  const f = forwardOf(h);
  return { x: f.x * d, z: f.z * d };
};

/** Sail a route through the chart, uncovering the sea and naming islands as the game would. */
function exploreRoute(world, points) {
  world.track.length = 0;
  for (let i = 1; i < points.length; i += 1) {
    const [x0, z0] = points[i - 1];
    const [x1, z1] = points[i];
    const n = Math.ceil(Math.hypot(x1 - x0, z1 - z0) / 60);
    for (let k = 0; k <= n; k += 1) {
      const x = x0 + ((x1 - x0) * k) / n;
      const z = z0 + ((z1 - z0) * k) / n;
      revealAround(world.fog, x, z);
      world.track.push({ x, z });
    }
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
  p.officers = { gunner: true, bosun: true, navigator: true };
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

/**
 * The cover: the Magpie under full sail looses her starboard battery into the Brethren's marked
 * frigate, the VNS Resolute, as the frigate's own broadside answers; a Raven sloop on the horizon.
 */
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
  // She starts on the bow and closes on the opposite course, so she is abeam when the guns speak.
  const eo = dirOf(h + Math.PI / 2 - cam(5, 0.7), cam(6, 140));
  const frigate = makeBountyShip(world, spawnShip(world, 'navy', p.x + eo.x, p.z + eo.z, wrapAngle(h + Math.PI - 0.12), world.rng));
  frigate.speed = 14;
  frigate.seen = true;
  frigate.hull = frigate.hullMax * 0.66;
  frigate.fire = 0.4; // an earlier broadside left her smouldering
  frigate.shot = 'chain'; // she fires high, at the Magpie's rigging
  const so = dirOf(h + cam(7, 0.65), cam(8, 750));
  const sloop = spawnShip(world, 'pirate', p.x + so.x, p.z + so.z, wrapAngle(h + 2.6), world.rng);
  sloop.hostile = true;
  sloop.seen = true;
  const mo = dirOf(h + 0.35, 1150);
  spawnShip(world, 'merchant', p.x + mo.x, p.z + mo.z, wrapAngle(h - 1.2), world.rng).seen = true;
  step(world, 1.0);
  // Both broadsides go off together: hers rakes the Magpie, ours smashes into her side.
  const atUs = leadPoint(frigate, p);
  fireBroadside(world, frigate, 'starboard', atUs.x, atUs.z, world.rng);
  step(world, 0.25);
  const lead = leadPoint(p, frigate);
  fireBroadside(world, p, 'starboard', lead.x, lead.z, world.rng);
  step(world, cam(4, 1.5));
  logLine(world, `The marked frigate! ${frigate.name}: ${world.bounty.reward} g bounty`, 'bad');
  logLine(world, `Sail ho! ${sloop.name} (Raven Sloop)`, 'bad');
  logLine(world, 'Starboard battery: fire as she bears!', 'good');
  world.log.splice(0, world.log.length - 3);
  const sol = aimSolution(world, p, { x: frigate.x, z: frigate.z }, 'starboard');
  // Frame from the Magpie's port quarter, looking across her deck down the arc to the frigate.
  const toF = Math.atan2(frigate.x - p.x, -(frigate.z - p.z));
  const back = dirOf(toF + cam(1, -0.8), -cam(0, 115));
  const look = cam(3, 0.5);
  const lx = p.x + (frigate.x - p.x) * look;
  const lz = p.z + (frigate.z - p.z) * look;
  finish(ctx, () => {
    view.sync(world.time, 0);
    view.rig.place(p.x + back.x, cam(2, 46), p.z + back.z, lx, 8, lz);
    view.arcs.update(world.time, sol.arcs, null);
    hud.show(true);
    hud.draw(view, 1, sol);
    hud.banners.shout('BROADSIDE!', `Starboard guns — ${p.guns} balls away`, 0, true);
    view.render(world.time);
  });
}

/** A beaten Ledger fluyt has struck her colours alongside; the boarders are ready. */
function boardingScene(ctx) {
  const { world, view, hud } = ctx;
  const p = world.player;
  seasonedCaptain(world);
  exploreRoute(world, [[0, 300], [700, 700], [1300, 500], [1200, 1300], [400, 1500], [-400, 1300]]);
  const h = 0.95;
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
  const no = dirOf(LIT_BEARING - 0.42, 620);
  const navy = spawnShip(world, 'navy', p.x + no.x, p.z + no.z, wrapAngle(h - 1.2), world.rng);
  navy.hostile = true;
  navy.seen = true;
  step(world, 4);
  logLine(world, 'Chain shot brings down her main topsail!', 'good');
  logLine(world, 'Saffron Purse strikes her colours! Close and press F to board', 'good');
  logLine(world, `Sail ho! ${navy.name} (Navy Frigate)`, 'bad');
  world.log.splice(0, world.log.length - 3);
  finish(ctx, () => {
    view.sync(world.time, 0);
    litView(view, p.x + off.x * 0.5, p.z + off.z * 0.5, 150, 64, 8, -0.15);
    const sol = aimSolution(world, p, { x: prize.x, z: prize.z }, 'starboard');
    view.arcs.update(world.time, sol.arcs, null);
    hud.show(true);
    hud.draw(view, 1, sol);
    hud.banners.shout('COLOURS STRUCK!', 'Saffron Purse yields \u2014 grapnels away! (F)', 0, true);
    view.render(world.time);
  });
}

/** Moored at the quay of a sunlit port, at the market. */
function portScene(ctx) {
  const { world, view, hud } = ctx;
  const p = world.player;
  seasonedCaptain(world);
  exploreRoute(world, [[0, 300], [800, 200], [1400, 300], [-1400, 800]]);
  // The port whose quay faces the sun shows its town lit.
  const sunward = LIT_BEARING - Math.PI;
  const ports = world.isles.filter((i) => i.port);
  const face = (i) => Math.cos(i.port.angle - sunward);
  const isle = ports.reduce((a, b) => (face(b) > face(a) ? b : a));
  isle.discovered = true;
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
  delete p.officers.navigator; // a navigator waits in the tavern
  world.dockedAt = isle;
  const port = createPortScreen(document.getElementById('port'), world, () => {});
  port.open(isle);
  hud.portMode(true);
  finish(ctx, () => {
    view.sync(world.time, 0);
    // The town, the quay and the Magpie in the band above the market sheet.
    const b = LIT_BEARING + cam(0, 0.3);
    const D = cam(1, 260);
    const tx = p.x + Math.sin(b + Math.PI / 2) * cam(3, -40) - Math.sin(b) * cam(5, 0);
    const tz = p.z - Math.cos(b + Math.PI / 2) * cam(3, -40) + Math.cos(b) * cam(5, 0);
    view.rig.place(p.x - Math.sin(b) * D, cam(2, 45), p.z + Math.cos(b) * D, tx, cam(4, -55), tz);
    hud.draw(view, 1, null);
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
  const marked = makeBountyShip(world, spawnShip(world, 'navy', p.x + 650, p.z + 120, 4.2, world.rng));
  marked.seen = true;
  spawnShip(world, 'merchant', p.x - 200, p.z + 380, 1.2, world.rng);
  step(world, 1);
  logLine(world, 'Land ho! Ashbell Skerry charted (+120 fee)', 'good');
  logLine(world, `The marked frigate ${marked.name} prowls to the east`, 'bad');
  logLine(world, 'Pearls fetch 233 at Kelpmoor: set a course south-west', 'info');
  world.log.splice(0, world.log.length - 3);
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

/** The title card: the Magpie under full sail off Cindercove's volcano, sun on her canvas. */
function titleScene(ctx) {
  const { world, view } = ctx;
  const p = world.player;
  const isle = world.isles.find((i) => i.volcano);
  const sunward = LIT_BEARING - Math.PI;
  p.x = isle.x + Math.sin(sunward) * (isle.r + 300);
  p.z = isle.z - Math.cos(sunward) * (isle.r + 300);
  p.heading = wrapAngle(sunward + 0.9);
  p.sail = 2;
  p.sailSet = 2;
  p.speed = 18;
  world.wind.dir = wrapAngle(p.heading + 2.2);
  step(world, 1.5);
  finish(ctx, () => {
    view.sync(world.time, 0);
    // The Magpie on the right half, beside the title and the articles on the left.
    const b = LIT_BEARING + 0.35;
    const lx = p.x + Math.sin(b - Math.PI / 2) * 60;
    const lz = p.z - Math.cos(b - Math.PI / 2) * 60;
    view.rig.place(p.x - Math.sin(b) * 110, 30, p.z + Math.cos(b) * 110, lx, 26, lz);
    view.render(world.time);
  });
}

const SCENES = { broadside: broadsideScene, boarding: boardingScene, port: portScene, chart: chartScene, title: titleScene };

export function stageShot(name, ctx) {
  activeView = ctx.view;
  document.getElementById('title').classList.toggle('hidden', name !== 'title');
  (SCENES[name] ?? titleScene)(ctx);
}
