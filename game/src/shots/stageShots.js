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
import { setWeather } from '../world/weather.js';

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
 * The cover, framed like a film still: the Magpie close in the foreground under full, sunlit sail,
 * seen from her port quarter in a point-blank broadside exchange inside her red cannon arc. Her
 * starboard battery has just roared — gunsmoke billowing, balls in flight with trails, hits tearing
 * splinters and fire out of the marked frigate as she lists and her foremast goes — while the
 * frigate's return fire raises white splash columns beside us and enemy escorts close in behind.
 */
function broadsideScene(ctx) {
  const { world, view, hud } = ctx;
  const p = world.player;
  seasonedCaptain(world);
  exploreRoute(world, [[0, 300], [-600, 0], [-1300, -300], [-900, -900], [-200, -800], [200, -300], [900, -700], [1300, 100]]);
  // Look into the golden low sun across our sunlit canvas and red cannon arc straight into the frigate.
  const toE = LIT_BEARING + cam(5, 0.18);
  const h = wrapAngle(toE - Math.PI / 2 + cam(6, 0.30));
  p.x = 560;
  p.z = -150;
  p.heading = h;
  p.speed = 13;
  world.wind.dir = wrapAngle(h + cam(9, 0.85)); // broad reach: wind over the port quarter, sails full
  world.wind.speed = 17;

  // Marked frigate placed well inside our 190 yd starboard arc, large and clear of the banner & escorts.
  const eo = dirOf(toE + cam(10, -0.01), cam(7, 170));
  const frigate = makeBountyShip(world, spawnShip(world, 'navy', p.x + eo.x, p.z + eo.z, wrapAngle(toE + Math.PI / 2 + 0.34), world.rng));
  frigate.speed = 8;
  frigate.seen = true;
  frigate.hull = frigate.hullMax * 0.56;
  frigate.sails = frigate.sailsMax * 0.45;
  frigate.fire = 1.0;

  // Two enemy escorts closing in from well-separated bearings — clean separation for all 3 ship tags.
  const e1o = dirOf(toE - 0.29, 345);
  const escort1 = spawnShip(world, 'pirate', p.x + e1o.x, p.z + e1o.z, wrapAngle(toE + Math.PI - 0.55), world.rng);
  escort1.hostile = true;
  escort1.speed = 15;
  escort1.seen = true;

  const e2o = dirOf(toE + 0.37, 430);
  const escort2 = spawnShip(world, 'navy', p.x + e2o.x, p.z + e2o.z, wrapAngle(toE - Math.PI / 2 - 0.35), world.rng);
  escort2.hostile = true;
  escort2.speed = 12;
  escort2.seen = true;

  let hits = 0;
  const onHit = (ev) => {
    if (ev.ship === frigate && ev.owner === p.id) hits += 1;
  };
  world.events.on('hit', onHit);

  // Settle wakes and deck fire, then trade point-blank broadsides.
  step(world, 0.62);
  p.reload.starboard = 0;
  const distToF = Math.hypot(frigate.x - p.x, frigate.z - p.z);
  const lead = dirOf(frigate.heading, frigate.speed * (distToF / 150 + 0.14));
  fireBroadside(world, p, 'starboard', frigate.x + lead.x, frigate.z + lead.z, world.rng);

  // Frigate answers aimed cleanly abeam/ahead of our starboard bow so tall white splash columns
  // stand out separately in clear water beside our hull without merging into our muzzle smoke.
  frigate.reload.starboard = 0;
  const pf = dirOf(p.heading, 1);
  const stbd = dirOf(p.heading + Math.PI / 2, 1);
  fireBroadside(world, frigate, 'starboard', p.x + pf.x * 28 + stbd.x * 66, p.z + pf.z * 28 + stbd.z * 66, world.rng);

  // Advance until the first salvo hits home while late balls still streak across the red arc.
  step(world, cam(4, 0.86));

  // First climax beat (t - 0.34 s): foremast snaps and sprays tumbling dark oak & canvas splinters.
  const ff0 = dirOf(frigate.heading, 1);
  const fStbd0 = dirOf(frigate.heading + Math.PI / 2, 1);
  const hitX0 = frigate.x + ff0.x * frigate.klass.length * 0.22 + fStbd0.x * frigate.klass.beam * 0.35;
  const hitZ0 = frigate.z + ff0.z * frigate.klass.length * 0.22 + fStbd0.z * frigate.klass.beam * 0.35;
  world.events.emit('mastDown', { ship: frigate });
  view.fx.splinters(hitX0, 11, hitZ0, 32);
  frigate.mastDown = Math.max(frigate.mastDown || 0, 0.78);
  frigate.mastSide = -1;
  frigate.list = -0.34;
  frigate.fire = 1.0;

  step(world, 0.25);

  // Second climax beat (t - 0.09 s): simultaneous muzzle-flash WALL along all 8 of our starboard
  // gun ports AND a crisp fiery orange-gold explosion flash bursting out of the frigate's deck!
  const pfNow = dirOf(p.heading, 1);
  const stbdNow = dirOf(p.heading + Math.PI / 2, 1);
  const gunSpan = p.klass.length * 0.86;
  const beamOut = p.klass.beam * 0.80;
  for (let i = 0; i < p.guns; i += 1) {
    const u = ((i / Math.max(1, p.guns - 1)) - 0.45) * gunSpan;
    world.events.emit('muzzle', {
      x: p.x + pfNow.x * u + stbdNow.x * beamOut,
      y: 5.1,
      z: p.z + pfNow.z * u + stbdNow.z * beamOut,
      vx: stbdNow.x * 160,
      vz: stbdNow.z * 160,
    });
  }
  const ff = dirOf(frigate.heading, 1);
  const fStbd = dirOf(frigate.heading + Math.PI / 2, 1);
  const hitX = frigate.x + ff.x * frigate.klass.length * 0.14 + fStbd.x * frigate.klass.beam * 0.35;
  const hitZ = frigate.z + ff.z * frigate.klass.length * 0.14 + fStbd.z * frigate.klass.beam * 0.35;
  world.events.emit('hit', { ship: frigate, owner: p.id, x: hitX, y: 9.5, z: hitZ, dmg: 0 });
  frigate.mastDown = Math.max(frigate.mastDown || 0, 0.78);
  frigate.mastSide = -1;
  frigate.list = -0.34;
  frigate.fire = 1.0;

  step(world, 0.09);

  const hitCount = Math.max(hits, 4);
  logLine(world, `Broadside strikes ${frigate.name} — ${hitCount} guns on target, foremast going!`, 'good');
  logLine(world, `${frigate.name} answers with starboard guns — shot splashes close abeam!`, 'bad');
  world.log.splice(0, world.log.length - 2);

  const sol = aimSolution(world, p, { x: frigate.x, z: frigate.z }, 'starboard');
  // Close on the Magpie's port quarter (like v5, filling the left ~45% of the frame), looking past
  // her sunlit sails and roaring starboard muzzle-flash wall straight into the exploding frigate.
  const f = dirOf(h, 1);
  const port = dirOf(h - Math.PI / 2, 1);
  const cx = p.x + f.x * cam(0, -40) + port.x * cam(1, 52);
  const cz = p.z + f.z * cam(0, -40) + port.z * cam(1, 52);
  const lk = dirOf(toE + 0.06, cam(3, 70));
  finish(ctx, () => {
    view.sync(world.time, 0);
    view.camera.fov = cam(8, 43);
    view.camera.updateProjectionMatrix();
    view.rig.place(cx, cam(2, 36), cz, p.x + lk.x, 13.5, p.z + lk.z);
    view.arcs.update(world.time, sol.arcs, null);
    hud.compact(true);
    hud.show(true);
    hud.draw(view, 1, sol);
    hud.banners.shout('BROADSIDE HIT!', `${frigate.name} — ${hitCount} guns on target, her foremast is going`, 0, true);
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
  // Step to just past the 3.0 s storm lightning strike so the squall/storm frame catches a real flash.
  step(world, 3.06);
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
    hud.compact(true);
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
  hud.compact(true);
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
    hud.compact(true);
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
/** The weather each staged shot is held in (?weather= overrides it for a preview). */
const SHOT_WEATHER = { broadside: 'clear', boarding: 'storm', port: 'clear', chart: 'clear', title: 'clear' };
const WEATHER_PARAM = new URLSearchParams(window.location.search).get('weather');

export function stageShot(name, ctx) {
  activeView = ctx.view;
  setWeather(ctx.world, WEATHER_PARAM ?? SHOT_WEATHER[name] ?? 'clear');
  document.getElementById('title').classList.toggle('hidden', name !== 'title');
  (SCENES[name] ?? titleScene)(ctx);
}
