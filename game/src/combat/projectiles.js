// Cannonballs in flight: simple ballistics (gravity, no drag), a hit test against every hull's
// footprint and against the islands' ground (a ball that meets a hillside bursts in dust and rock,
// it does not fly through), and a splash where they fall short into open water. Each ball waits out its ripple delay first.
import { applyShotHit } from './damage.js';
import { landHeight } from '../world/archipelago.js';

export const GRAVITY = 60;

export function launchBall(world, ball) {
  world.balls.push({ ...ball, age: 0, trail: [] });
}

export function stepProjectiles(world, dt, rng) {
  const keep = [];
  for (const b of world.balls) {
    if (b.delay > 0) {
      b.delay -= dt;
      if (b.delay <= 0) world.events.emit('muzzle', b);
      keep.push(b);
      continue;
    }
    b.age += dt;
    b.x += b.vx * dt;
    b.z += b.vz * dt;
    b.y += b.vy * dt;
    b.vy -= GRAVITY * dt;
    let done = false;
    if (b.y < 12) {
      for (const ship of world.ships) {
        if (ship.id === b.owner || !ship.alive || ship.sinking > 1.5) continue;
        const dx = b.x - ship.x;
        const dz = b.z - ship.z;
        const along = dx * Math.sin(ship.heading) - dz * Math.cos(ship.heading);
        const across = dx * Math.cos(ship.heading) + dz * Math.sin(ship.heading);
        const halfL = ship.klass.length * 0.5;
        const halfB = ship.klass.beam * 0.5 + 1.2;
        const taper = 1 - Math.max(0, along / halfL) ** 2 * 0.7;
        if (Math.abs(along) < halfL && Math.abs(across) < halfB * taper && b.y < 10 + ship.klass.length * 0.4) {
          const dealt = applyShotHit(world, ship, b, rng);
          world.events.emit('hit', { ship, x: b.x, y: Math.max(2, b.y), z: b.z, shot: b.shot, owner: b.owner, dealt });
          done = true;
          break;
        }
      }
    }
    if (!done && b.y < 200) {
      const ground = landHeight(world.isles, b.x, b.z);
      if (ground > 0.2 && b.y <= ground) {
        world.events.emit('landHit', { x: b.x, y: ground, z: b.z, owner: b.owner });
        done = true;
      }
    }
    if (!done && b.y <= 0) {
      world.events.emit('splash', { x: b.x, z: b.z });
      done = true;
    }
    if (!done) keep.push(b);
  }
  world.balls = keep;
}
