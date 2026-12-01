// Draws the world as it stands: keeps a model for every ship (made when it appears, dropped when
// it is gone), poses each on the swell with heel, recoil and a sinking list, braces and furls the
// sails to the wind and the order given, streams the flags, and turns the simulation's events
// (muzzle flashes, hits, splashes, balls striking land) into smoke, spray, splinters and dust.
// When an island hides the Magpie or her arc, a see-through pass draws them as a silhouette.
import * as THREE from '../../vendor/three.module.min.js';
import { angleDiff, clamp, forwardOf } from '../core/mathUtil.js';
import { createStage } from './sceneSetup.js';
import { createOcean } from './oceanSurface.js';
import { createSky } from './skyDome.js';
import { createIslands } from './islandMeshes.js';
import { buildShipModel, setSailSun } from './shipMeshes.js';
import { createSeabirds } from './seabirds.js';
import { createEffects } from './effects.js';
import { createArcOverlay } from './arcOverlay.js';
import { createCameraRig } from './cameraRig.js';
import { applyWeatherVisuals } from './weatherFx.js';
import { createRandom } from '../core/random.js';
import { landHeight, lineHitsLand } from '../world/archipelago.js';

export function createWorldView(canvas, world) {
  const stage = createStage(canvas);
  const { scene, camera, renderer, sunDir } = stage;
  const ocean = createOcean(scene, world.isles, sunDir);
  const sky = createSky(scene, sunDir);
  const islands = createIslands(scene, world.isles, world.seed, sunDir);
  const ground = (x, z) => landHeight(world.isles, x, z);
  const fx = createEffects(scene, createRandom(world.seed + 5), ground);
  const birds = createSeabirds(scene, world, ground);
  setSailSun(sunDir);
  const arcs = createArcOverlay(scene, world.isles);
  const rig = createCameraRig(camera, world.isles);
  const models = new Map();
  const ballMesh = new THREE.InstancedMesh(new THREE.SphereGeometry(1.05, 8, 6), new THREE.MeshStandardMaterial({ color: 0x1a1a1a, roughness: 0.4, metalness: 0.6 }), 400);
  ballMesh.frustumCulled = false;
  scene.add(ballMesh);
  const tmp = new THREE.Object3D();
  const v3 = new THREE.Vector3();
  let emitClock = 0;
  const vr = createRandom(world.seed + 9);
  // See-through pass: when a hill stands between the lens and the Magpie (or her guns' arc), she
  // and the fan are drawn again as a faint silhouette wherever the land hides them. Islands are on
  // layer 1 (redrawn depth-only), the player's hull and rig on layer 2, the ghost fans on layer 3.
  const depthOnly = new THREE.MeshBasicMaterial({ colorWrite: false, side: THREE.DoubleSide });
  const ghostMat = new THREE.MeshBasicMaterial({
    color: 0xfff0cc, transparent: true, opacity: 0.3, depthWrite: false, depthFunc: THREE.GreaterDepth, side: THREE.DoubleSide, fog: false,
  });
  const occluded = (x, y, z) => {
    const c = camera.position;
    return lineHitsLand(world.isles, c.x, c.y, c.z, x, y, z, 0.5) >= 0;
  };
  function needsGhost() {
    const p = world.player;
    if (!p) return false;
    if (occluded(p.x, 4, p.z) || occluded(p.x, p.klass.length * 0.9, p.z)) return true;
    return arcs.points().some((q) => occluded(q.x, 1, q.z));
  }

  const ev = world.events;
  ev.on('muzzle', (b) => {
    const sp = Math.hypot(b.vx, b.vz) || 1;
    fx.gunSmoke(b.x, b.y, b.z, b.vx / sp, b.vz / sp);
  });
  ev.on('hit', (h) => {
    fx.hit(h.x, h.y, h.z);
    if (h.ship === world.player) rig.kick(0.45);
  });
  ev.on('mastDown', ({ ship }) => {
    const f = forwardOf(ship.heading);
    const u = ship.cls === 'frigate' ? 0.27 : 0.18;
    fx.splinters(ship.x + f.x * ship.klass.length * u, 13, ship.z + f.z * ship.klass.length * u, 36);
  });
  ev.on('broadside', ({ ship }) => {
    if (ship === world.player) rig.kick(0.7);
  });
  ev.on('splash', (s) => fx.splash(s.x, s.z));
  ev.on('landHit', (s) => fx.landHit(s.x, s.y, s.z));

  function modelFor(ship) {
    let m = models.get(ship.id);
    if (!m) {
      m = buildShipModel(ship.cls, ship.faction);
      if (ship === world.player) m.group.traverse((o) => o.layers.enable(2));
      scene.add(m.group);
      models.set(ship.id, m);
    }
    return m;
  }

  function poseShip(ship, m, time) {
    const sink = ship.sinking;
    const list = ship.list || 0;
    const md = ship.mastDown || 0;
    const fall = md * md * (3 - 2 * md);
    m.group.position.set(ship.x, ship.bob.h - sink * sink * 0.32, ship.z);
    m.group.rotation.y = -ship.heading;
    m.body.rotation.set(
      ship.bob.pitch + sink * 0.05,
      0,
      ship.bob.roll + ship.heel - ship.recoil * 0.06 + list + sink * 0.06,
      'YXZ',
    );
    if (m.foreMast) {
      const side = ship.mastSide || -1;
      m.foreMast.rotation.set(
        (m.foreMast.userData.baseRake || 0) - fall * 0.90,
        fall * side * 0.26,
        side * fall * 0.98,
        'YXZ',
      );
      if (m.foreRigging) m.foreRigging.visible = md < 0.12;
      if (m.foreSplinter) m.foreSplinter.visible = md > 0.05;
    }
    // Square yards brace round toward the wind; fore-and-aft sails belly to leeward.
    const rel = angleDiff(ship.heading, world.wind.dir);
    const brace = clamp(rel * 0.45, -0.6, 0.6);
    const furl = clamp(ship.sailSet / 2, 0.06, 1);
    for (const y of m.yards) {
      const yf = y.mast === 0 && md > 0.1 ? furl * (1 - 0.16 * fall) : furl;
      y.pivot.rotation.y = -brace;
      y.sail.scale.y = yf;
      y.sail.scale.z = 0.3 + 0.7 * yf;
    }
    const lee = rel > 0 ? 1 : -1;
    for (const s of m.foreAft) {
      s.visible = ship.sailSet > 0.35 && !(s.userData.onFore && md > 0.12);
      s.scale.x = lee * (0.4 + 0.6 * furl);
    }
    m.flagPivot.visible = !ship.struck;
    m.flagPivot.rotation.y = Math.PI / 2 - world.wind.dir + ship.heading;
    m.flag.userData.wave(time + ship.id, clamp(world.wind.speed / 18, 0.3, 1));
  }

  function emitShipEffects(ship, dt) {
    const f = forwardOf(ship.heading);
    const half = ship.klass.length * 0.5;
    if (ship.speed > 4 && ship.sinking === 0) {
      fx.wake(ship.x - f.x * half, ship.z - f.z * half, f.x, f.z, ship.klass.beam);
      if (vr() < ship.speed / 40) fx.bowSpray(ship.x + f.x * half, ship.z + f.z * half, Math.cos(ship.heading), Math.sin(ship.heading), ship.speed);
    }
    if (ship.fire > 0.05 || ship.sinking > 0) {
      const k = Math.max(ship.fire, ship.sinking > 0 ? 0.6 : 0);
      fx.fire(ship.x, 7 - ship.sinking * 0.5, ship.z, k);
      if (ship.fire > 0.75 && ship.sinking === 0) {
        fx.fire(ship.x + f.x * half * 0.36, 9.5, ship.z + f.z * half * 0.36, ship.fire * 1.25);
        fx.fire(ship.x - f.x * half * 0.18, 8.2, ship.z - f.z * half * 0.18, ship.fire * 0.95);
      }
    }
  }

  const view = {
    stage,
    ocean,
    sky,
    /** The weather the frame is drawn in (world.weather; read by render/weatherFx.js). */
    weather: world.weather,
    rig,
    fx,
    arcs,
    camera,
    /** Pose everything for `time`; `dt` drives effects (0 for a frozen frame). */
    sync(time, dt) {
      const alive = new Set();
      for (const ship of world.ships) {
        if (!ship.alive) continue;
        alive.add(ship.id);
        poseShip(ship, modelFor(ship), time);
      }
      for (const [id, m] of models) {
        if (!alive.has(id)) {
          scene.remove(m.group);
          models.delete(id);
        }
      }
      emitClock += dt;
      while (emitClock > 0.05) {
        emitClock -= 0.05;
        for (const ship of world.ships) if (ship.alive) emitShipEffects(ship, 0.05);
        for (const v of islands.vents) if (vr() < 0.3) fx.plume(v.x, v.y, v.z);
        for (const b of world.balls) {
          if (b.delay > 0) continue;
          fx.ballTrail(b.x, b.y, b.z);
          fx.ballTrail(b.x - b.vx * 0.025, b.y - b.vy * 0.025, b.z - b.vz * 0.025);
        }
      }
      let n = 0;
      for (const b of world.balls) {
        if (b.delay > 0 || n >= 400) continue;
        tmp.position.set(b.x, b.y, b.z);
        tmp.updateMatrix();
        ballMesh.setMatrixAt(n, tmp.matrix);
        n += 1;
      }
      ballMesh.count = n;
      ballMesh.instanceMatrix.needsUpdate = true;
      fx.step(dt, world.wind);
      birds.update(time);
    },
    render(time) {
      const c = camera.position;
      ocean.update(time, c.x, c.z);
      sky.update(c.x, c.z, c.y);
      view.weather = world.weather;
      applyWeatherVisuals(view, view.weather);
      // The shadow box covers what the lens sees: the sea and land ahead of the camera.
      stage.followView(camera);
      ocean.useShadow(stage.sun);
      fx.setViewport(renderer.domElement.height);
      renderer.render(scene, camera);
      if (!needsGhost()) return;
      const auto = renderer.autoClear;
      renderer.autoClear = false;
      renderer.clearDepth();
      camera.layers.set(1);
      scene.overrideMaterial = depthOnly;
      renderer.render(scene, camera);
      camera.layers.set(2);
      scene.overrideMaterial = ghostMat;
      renderer.render(scene, camera);
      scene.overrideMaterial = null;
      camera.layers.set(3);
      renderer.render(scene, camera);
      camera.layers.set(0);
      renderer.autoClear = auto;
    },
    /** Is the world point hidden from the lens by an island? */
    occluded,
    /** Screen position (CSS px) of a world point, or null when behind the camera. */
    project(x, y, z) {
      v3.set(x, y, z).project(camera);
      if (v3.z > 1) return null;
      return { x: (v3.x * 0.5 + 0.5) * window.innerWidth, y: (-v3.y * 0.5 + 0.5) * window.innerHeight, depth: v3.z };
    },
    /** World point on the sea under a screen position (normalised -1..1), or null. */
    pickSea(nx, ny) {
      v3.set(nx, ny, 0.5).unproject(camera);
      const dir = v3.sub(camera.position).normalize();
      if (dir.y > -0.001) return null;
      const t = -camera.position.y / dir.y;
      const x = camera.position.x + dir.x * t;
      const z = camera.position.z + dir.z * t;
      // The pointer on a hillside (or the sight line through one) is no aim at the sea.
      if (landHeight(world.isles, x, z) > 0 || occluded(x, 0.5, z)) return null;
      return { x, z };
    },
  };
  return view;
}
