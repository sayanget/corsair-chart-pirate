// Draws the world as it stands: keeps a model for every ship (made when it appears, dropped when
// it is gone), poses each on the swell with heel, recoil and a sinking list, braces and furls the
// sails to the wind and the order given, streams the flags, and turns the simulation's events
// (muzzle flashes, hits, splashes) into smoke, spray and splinters.
import * as THREE from '../../vendor/three.module.min.js';
import { angleDiff, clamp, forwardOf } from '../core/mathUtil.js';
import { createStage } from './sceneSetup.js';
import { createOcean } from './oceanSurface.js';
import { createSky } from './skyDome.js';
import { createIslands } from './islandMeshes.js';
import { buildShipModel } from './shipMeshes.js';
import { createEffects } from './effects.js';
import { createArcOverlay } from './arcOverlay.js';
import { createCameraRig } from './cameraRig.js';
import { createRandom } from '../core/random.js';

export function createWorldView(canvas, world) {
  const stage = createStage(canvas);
  const { scene, camera, renderer, sunDir } = stage;
  const ocean = createOcean(scene, world.isles, sunDir);
  const sky = createSky(scene, sunDir);
  const islands = createIslands(scene, world.isles, world.seed);
  const fx = createEffects(scene, createRandom(world.seed + 5));
  const arcs = createArcOverlay(scene);
  const rig = createCameraRig(camera);
  const models = new Map();
  const ballMesh = new THREE.InstancedMesh(new THREE.SphereGeometry(1.1, 8, 6), new THREE.MeshStandardMaterial({ color: 0x1a1a1a, roughness: 0.4, metalness: 0.6 }), 400);
  ballMesh.frustumCulled = false;
  scene.add(ballMesh);
  const tmp = new THREE.Object3D();
  const v3 = new THREE.Vector3();
  let emitClock = 0;
  const vr = createRandom(world.seed + 9);

  const ev = world.events;
  ev.on('muzzle', (b) => {
    const sp = Math.hypot(b.vx, b.vz) || 1;
    fx.gunSmoke(b.x, b.y, b.z, b.vx / sp, b.vz / sp);
  });
  ev.on('hit', (h) => {
    fx.hit(h.x, h.y, h.z);
    if (h.ship === world.player) rig.kick(0.45);
  });
  ev.on('broadside', ({ ship }) => {
    if (ship === world.player) rig.kick(0.7);
  });
  ev.on('splash', (s) => fx.splash(s.x, s.z));

  function modelFor(ship) {
    let m = models.get(ship.id);
    if (!m) {
      m = buildShipModel(ship.cls, ship.faction);
      scene.add(m.group);
      models.set(ship.id, m);
    }
    return m;
  }

  function poseShip(ship, m, time) {
    const sink = ship.sinking;
    m.group.position.set(ship.x, ship.bob.h - sink * sink * 0.32, ship.z);
    m.group.rotation.y = -ship.heading;
    m.body.rotation.set(
      ship.bob.pitch + sink * 0.05,
      0,
      ship.bob.roll + ship.heel - ship.recoil * 0.06 + sink * 0.06,
      'YXZ',
    );
    // Square yards brace round toward the wind; fore-and-aft sails belly to leeward.
    const rel = angleDiff(ship.heading, world.wind.dir);
    const brace = clamp(rel * 0.45, -0.6, 0.6);
    const furl = clamp(ship.sailSet / 2, 0.06, 1);
    for (const y of m.yards) {
      y.pivot.rotation.y = -brace;
      y.sail.scale.y = furl;
      y.sail.scale.z = 0.3 + 0.7 * furl;
    }
    const lee = rel > 0 ? 1 : -1;
    for (const s of m.foreAft) {
      s.visible = ship.sailSet > 0.35;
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
    if (ship.fire > 0.05 || ship.sinking > 0) fx.fire(ship.x, 7 - ship.sinking * 0.5, ship.z, Math.max(ship.fire, ship.sinking > 0 ? 0.6 : 0));
  }

  return {
    stage,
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
        for (const b of world.balls) if (b.delay <= 0) fx.ballTrail(b.x, b.y, b.z);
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
    },
    render(time) {
      const c = camera.position;
      ocean.update(time, c.x, c.z);
      sky.update(c.x, c.z);
      fx.setViewport(renderer.domElement.height);
      renderer.render(scene, camera);
    },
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
      return { x: camera.position.x + dir.x * t, z: camera.position.z + dir.z * t };
    },
  };
}
