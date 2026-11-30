// The chase camera: rides astern and above the Magpie, swings after her heading a beat late so
// a turn reads on screen, orbits with a right-drag, zooms with the wheel, and (C) lifts to a high
// tactical view for a sea fight. It never rolls with the swell, so the horizon stays steady.
import { angleDiff, clamp, wrapAngle } from '../core/mathUtil.js';

export function createCameraRig(camera) {
  const rig = {
    yaw: 0,
    orbit: 0,
    zoom: 1,
    tactical: false,
    lift: 0,
    x: 0,
    z: 0,
    snap: true,
  };
  rig.update = (dt, ship, control = { drag: 0, wheel: 0 }) => {
    rig.orbit = wrapAngle(rig.orbit - control.drag * 0.006);
    rig.zoom = clamp(rig.zoom * (1 + control.wheel * 0.08), 0.55, 2.2);
    if (control.drag === 0) rig.orbit *= Math.exp(-0.15 * dt); // drifts back astern
    const k = rig.snap ? 1 : 1 - Math.exp(-2.4 * dt);
    rig.yaw = wrapAngle(rig.yaw + angleDiff(rig.yaw, ship.heading) * k);
    rig.lift += ((rig.tactical ? 1 : 0) - rig.lift) * (rig.snap ? 1 : 1 - Math.exp(-3 * dt));
    rig.x += (ship.x - rig.x) * (rig.snap ? 1 : 1 - Math.exp(-8 * dt));
    rig.z += (ship.z - rig.z) * (rig.snap ? 1 : 1 - Math.exp(-8 * dt));
    rig.snap = false;
    const yaw = rig.yaw + rig.orbit;
    const dist = (88 + rig.lift * 120) * rig.zoom;
    const height = (34 + rig.lift * 190) * rig.zoom;
    const fx = Math.sin(yaw);
    const fz = -Math.cos(yaw);
    camera.position.set(rig.x - fx * dist, height, rig.z - fz * dist);
    camera.lookAt(rig.x + fx * 30, 8, rig.z + fz * 30);
  };
  /** Place the camera exactly (screenshot staging). */
  rig.place = (x, y, z, lx, ly, lz) => {
    camera.position.set(x, y, z);
    camera.lookAt(lx, ly, lz);
  };
  return rig;
}
