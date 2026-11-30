// The chase camera: rides astern and above the Magpie, swings after her heading a beat late so
// a turn reads on screen, orbits with a right-drag, zooms with the wheel, and (C) lifts to a high
// tactical view for a sea fight. It never rolls with the swell, so the horizon stays steady.
import { angleDiff, clamp, wrapAngle } from '../core/mathUtil.js';
import { landHeight } from '../world/archipelago.js';

const CLEAR = 7; // yards of air kept between the sight line and the ground
const PULLS = [1, 0.88, 0.77, 0.67];

/** For a camera `dist` astern on bearing `yaw` at `height`, how high must it sit so the line to
 * the ship clears the land? (Each ground sample s along the line asks y(s) >= ground + CLEAR.) */
function clearHeight(isles, x, z, fx, fz, dist, height, ty) {
  let need = height;
  for (let i = 1; i <= 14; i += 1) {
    const s = i / 14;
    const g = landHeight(isles, x - fx * dist * s, z - fz * dist * s) + CLEAR;
    if (g <= ty) continue;
    need = Math.max(need, ty + (g - ty) / s);
  }
  return need;
}

export function createCameraRig(camera, isles = []) {
  const rig = {
    yaw: 0,
    orbit: 0,
    zoom: 1,
    tactical: false,
    lift: 0,
    shake: 0,
    shakeT: 0,
    x: 0,
    z: 0,
    snap: true,
    pull: 1,
    rise: 0,
  };
  rig.update = (dt, ship, control = { drag: 0, wheel: 0 }, focus = null) => {
    // In a fight, swing the view toward the enemy's side and draw back so a broadside target
    // abeam stays on screen; ease back astern when the sea is clear.
    let combatYaw = 0;
    let combatPull = 0;
    if (focus) {
      const rel = angleDiff(ship.heading, Math.atan2(focus.x - ship.x, -(focus.z - ship.z)));
      combatYaw = clamp(rel * 0.55, -0.85, 0.85);
      combatPull = 1;
    }
    rig.combatYaw = (rig.combatYaw ?? 0) + (combatYaw - (rig.combatYaw ?? 0)) * (1 - Math.exp(-1.6 * dt));
    rig.combatPull = (rig.combatPull ?? 0) + (combatPull - (rig.combatPull ?? 0)) * (1 - Math.exp(-1.2 * dt));
    rig.orbit = wrapAngle(rig.orbit - control.drag * 0.006);
    rig.zoom = clamp(rig.zoom * (1 + control.wheel * 0.08), 0.55, 2.2);
    if (control.drag === 0) rig.orbit *= Math.exp(-0.15 * dt); // drifts back astern
    const k = rig.snap ? 1 : 1 - Math.exp(-2.4 * dt);
    rig.yaw = wrapAngle(rig.yaw + angleDiff(rig.yaw, ship.heading) * k);
    rig.lift += ((rig.tactical ? 1 : 0) - rig.lift) * (rig.snap ? 1 : 1 - Math.exp(-3 * dt));
    rig.x += (ship.x - rig.x) * (rig.snap ? 1 : 1 - Math.exp(-8 * dt));
    rig.z += (ship.z - rig.z) * (rig.snap ? 1 : 1 - Math.exp(-8 * dt));
    const yaw = rig.yaw + rig.orbit + rig.combatYaw;
    const dist = (100 + rig.combatPull * 40 + rig.lift * 120) * rig.zoom;
    const height = (38 + rig.combatPull * 16 + rig.lift * 190) * rig.zoom;
    const fx = Math.sin(yaw);
    const fz = -Math.cos(yaw);
    // Never into a hillside: with land astern, draw in toward the ship and rise over the ridge,
    // choosing the least change that keeps the deck and the guns' arc in sight. Eases in quickly
    // (the ground comes first) and back out slowly, so the view never pops.
    let wantPull = 1;
    let wantRise = 0;
    if (isles.length) {
      let best = null;
      for (const k of PULLS) {
        const need = clearHeight(isles, rig.x, rig.z, fx, fz, dist * k, height * k, 10) - height * k;
        const cost = need + (1 - k) * 130; // rising over the ridge reads better than crowding the deck
        if (!best || cost < best.cost) best = { k, need, cost };
        if (need <= 0.5) break;
      }
      wantPull = best.k;
      wantRise = Math.max(0, best.need);
    }
    const rate = (closer) => (rig.snap ? 1 : 1 - Math.exp(-(closer ? 7 : 1.2) * dt));
    rig.pull += (wantPull - rig.pull) * rate(wantPull < rig.pull);
    rig.rise += (wantRise - rig.rise) * rate(wantRise > rig.rise);
    let cx = rig.x - fx * dist * rig.pull;
    let cz = rig.z - fz * dist * rig.pull;
    let cy = height * rig.pull + rig.rise;
    // Hard floor: whatever the easing, the lens itself stays above the ground under it.
    if (isles.length) cy = Math.max(cy, landHeight(isles, cx, cz) + CLEAR);
    camera.position.set(cx, cy, cz);
    camera.lookAt(rig.x + fx * 30, 8, rig.z + fz * 30);
    rig.snap = false;
    // Gun recoil and hits shake the view for a heartbeat (cannon fire with weight behind it).
    if (rig.shake > 0.001) {
      rig.shakeT += dt * 60;
      const k = rig.shake * rig.shake;
      camera.position.x += Math.sin(rig.shakeT * 1.7) * k * 2.2;
      camera.position.y += Math.sin(rig.shakeT * 2.3 + 1) * k * 1.6;
      camera.rotation.z += Math.sin(rig.shakeT * 1.3 + 2) * k * 0.012;
      rig.shake = Math.max(0, rig.shake - dt * 1.8);
    }
  };
  /** Kick the camera (0..1). */
  rig.kick = (amount) => {
    rig.shake = Math.min(1, rig.shake + amount);
  };
  /** Place the camera exactly (screenshot staging). */
  rig.place = (x, y, z, lx, ly, lz) => {
    camera.position.set(x, y, z);
    camera.lookAt(lx, ly, lz);
  };
  return rig;
}
