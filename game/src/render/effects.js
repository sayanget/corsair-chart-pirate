// Particles: gun smoke rolling off a broadside, muzzle flashes, white splash columns where balls
// fall, flying splinters on a hit, flames and black smoke on a burning ship, the volcano's plume
// and the foam of every wake. Two pooled point clouds (soft smoke, glowing fire) draw them all.
import * as THREE from '../../vendor/three.module.min.js';

const VERT = `
attribute float aSize;
attribute float aAlpha;
attribute vec3 aColor;
varying float vAlpha;
varying vec3 vColor;
uniform float uScale;
void main() {
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  gl_PointSize = aSize * uScale / max(1.0, -mv.z);
  vAlpha = aAlpha;
  vColor = aColor;
  gl_Position = projectionMatrix * mv;
}
`;
const FRAG = `
uniform sampler2D uMap;
varying float vAlpha;
varying vec3 vColor;
void main() {
  vec4 t = texture2D(uMap, gl_PointCoord);
  gl_FragColor = vec4(vColor, t.a * vAlpha);
  #include <colorspace_fragment>
}
`;

function puffTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d');
  const grad = g.createRadialGradient(32, 32, 2, 32, 32, 31);
  grad.addColorStop(0, 'rgba(255,255,255,1)');
  grad.addColorStop(0.45, 'rgba(255,255,255,0.75)');
  grad.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = grad;
  g.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(c);
}

function splinterTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d');
  g.fillStyle = 'rgba(255,255,255,1)';
  g.beginPath();
  g.moveTo(8, 22);
  g.lineTo(54, 10);
  g.lineTo(58, 20);
  g.lineTo(14, 34);
  g.closePath();
  g.fill();
  g.fillStyle = 'rgba(220,220,220,0.92)';
  g.beginPath();
  g.moveTo(14, 46);
  g.lineTo(48, 34);
  g.lineTo(52, 42);
  g.lineTo(20, 56);
  g.closePath();
  g.fill();
  return new THREE.CanvasTexture(c);
}

function createLayer(scene, capacity, additive, map, ground = null) {
  const geo = new THREE.BufferGeometry();
  const pos = new Float32Array(capacity * 3);
  const col = new Float32Array(capacity * 3);
  const size = new Float32Array(capacity);
  const alpha = new Float32Array(capacity);
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('aColor', new THREE.BufferAttribute(col, 3));
  geo.setAttribute('aSize', new THREE.BufferAttribute(size, 1));
  geo.setAttribute('aAlpha', new THREE.BufferAttribute(alpha, 1));
  const mat = new THREE.ShaderMaterial({
    uniforms: { uMap: { value: map }, uScale: { value: 800 } },
    vertexShader: VERT,
    fragmentShader: FRAG,
    transparent: true,
    depthWrite: false,
    blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending,
  });
  const points = new THREE.Points(geo, mat);
  points.frustumCulled = false;
  points.renderOrder = additive ? 6 : 5;
  scene.add(points);
  const parts = [];
  return {
    mat,
    spawn(p) {
      if (parts.length >= capacity) parts.shift();
      parts.push({ age: 0, grav: 0, drag: 0.6, ...p });
    },
    step(dt, windX, windZ) {
      let n = 0;
      for (let i = parts.length - 1; i >= 0; i -= 1) {
        const p = parts[i];
        p.age += dt;
        if (p.age >= p.life) {
          parts.splice(i, 1);
          continue;
        }
        p.vy -= p.grav * dt;
        const k = Math.exp(-p.drag * dt);
        p.vx = p.vx * k + windX * p.windK * dt;
        p.vz = p.vz * k + windZ * p.windK * dt;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.z += p.vz * dt;
        if (p.floor !== undefined && p.y < p.floor) {
          p.y = p.floor;
          p.vy = 0;
        }
        // Smoke and spray never pass into a hillside: they ride up over the ground and thin out.
        if (ground && p.y < 140) {
          const g = ground(p.x, p.z);
          if (g > 0 && p.y < g + 1) {
            p.y = g + 1;
            p.vy = Math.max(p.vy, 0);
            p.age += dt * 3;
          }
        }
      }
      for (const p of parts) {
        const t = p.age / p.life;
        pos[n * 3] = p.x;
        pos[n * 3 + 1] = p.y;
        pos[n * 3 + 2] = p.z;
        const c = p.color;
        col[n * 3] = c[0];
        col[n * 3 + 1] = c[1];
        col[n * 3 + 2] = c[2];
        size[n] = p.size0 + (p.size1 - p.size0) * Math.sqrt(t);
        alpha[n] = p.alpha * (t < 0.08 ? t / 0.08 : 1 - (t - 0.08) / 0.92);
        n += 1;
      }
      geo.setDrawRange(0, n);
      for (const key of ['position', 'aColor', 'aSize', 'aAlpha']) geo.attributes[key].needsUpdate = true;
    },
  };
}

export function createEffects(scene, rng, ground = null) {
  const map = puffTexture();
  const smoke = createLayer(scene, 3600, false, map, ground);
  const debris = createLayer(scene, 500, false, splinterTexture(), ground);
  const glow = createLayer(scene, 1400, true, map, ground);
  const R = (a, b) => a + (b - a) * rng();
  const fx = {
    smoke,
    debris,
    glow,
    setViewport(height) {
      smoke.mat.uniforms.uScale.value = height * 0.42;
      debris.mat.uniforms.uScale.value = height * 0.42;
      glow.mat.uniforms.uScale.value = height * 0.42;
    },
    gunSmoke(x, y, z, dx, dz) {
      // A broadside's bank of smoke: a fast jet out of the port, then billowy puffs that hug the
      // broadside without turning into an opaque white sheet, with a warm flame-lit muzzle core.
      for (let i = 0; i < 10; i += 1) {
        const v = R(5, 34);
        const shade = R(0.68, 0.9);
        smoke.spawn({ x, y, z, vx: dx * v + R(-3, 3), vy: R(1.5, 7), vz: dz * v + R(-3, 3), life: R(4, 7), size0: R(6.5, 10), size1: R(18, 30), alpha: R(0.32, 0.48), color: [shade, shade * 0.97, shade * 0.92], windK: 0.14, drag: 1.7 });
      }
      for (let i = 0; i < 3; i += 1) {
        smoke.spawn({ x: x + dx * 3.5, y: y + 1, z: z + dz * 3.5, vx: dx * 10, vy: R(0.5, 2.5), vz: dz * 10, life: R(0.85, 1.4), size0: 9, size1: 19, alpha: 0.85, color: [1, 0.62, 0.24], windK: 0.06, drag: 2.3 });
      }
      for (let i = 0; i < 4; i += 1) {
        glow.spawn({ x: x + dx * i * 2.2, y, z: z + dz * i * 2.2, vx: dx * 34, vy: 0, vz: dz * 34, life: 0.3, size0: 26 - i * 4, size1: 8, alpha: 0.95, color: [1, 0.56, 0.16], windK: 0, drag: 6 });
      }
    },
    /** A ball striking land: a fan of rock chips and earth thrown up, then a slow brown dust cloud. */
    landHit(x, y, z) {
      for (let i = 0; i < 16; i += 1) {
        const a = rng() * Math.PI * 2;
        const v = R(6, 20);
        smoke.spawn({ x, y: y + 0.5, z, vx: Math.sin(a) * v, vy: R(10, 26), vz: Math.cos(a) * v, grav: 42, life: R(0.8, 1.4), size0: R(1.8, 3.2), size1: 1.4, alpha: 1, color: [0.32 + R(0, 0.1), 0.27 + R(0, 0.08), 0.2], windK: 0, drag: 0.3, floor: y - 1 });
      }
      for (let i = 0; i < 7; i += 1) {
        smoke.spawn({ x: x + R(-3, 3), y: y + R(0, 3), z: z + R(-3, 3), vx: R(-3, 3), vy: R(2, 7), vz: R(-3, 3), life: R(2.4, 4), size0: R(6, 10), size1: R(20, 32), alpha: 0.6, color: [0.6, 0.5, 0.38], windK: 0.35, drag: 1 });
      }
      glow.spawn({ x, y: y + 1, z, vx: 0, vy: 0, vz: 0, life: 0.25, size0: 9, size1: 16, alpha: 0.7, color: [1, 0.7, 0.4], windK: 0, drag: 0 });
    },
    splash(x, z) {
      for (let i = 0; i < 24; i += 1) {
        smoke.spawn({ x: x + R(-1.6, 1.6), y: 0.5, z: z + R(-1.6, 1.6), vx: R(-4, 4), vy: R(18, 44), vz: R(-4, 4), grav: 36, life: R(1.2, 1.8), size0: R(4.2, 6.8), size1: R(7.5, 13), alpha: 0.98, color: [0.98, 0.99, 1], windK: 0, drag: 0.35, floor: 0 });
      }
      for (let i = 0; i < 12; i += 1) {
        const a = (i / 12) * Math.PI * 2;
        smoke.spawn({ x, y: 0.6, z, vx: Math.sin(a) * 11, vy: 0, vz: Math.cos(a) * 11, life: 2.4, size0: 4.2, size1: 11.5, alpha: 0.82, color: [0.96, 0.98, 0.99], windK: 0, drag: 1.7 });
      }
    },
    /** Dark oak shards and splintered timber flung out on a hull strike or snapping mast. */
    splinters(x, y, z, count = 24) {
      for (let i = 0; i < count; i += 1) {
        const pale = rng() < 0.25;
        const col = pale ? [0.72, 0.50, 0.22] : [0.16 + R(0, 0.08), 0.09 + R(0, 0.04), 0.04 + R(0, 0.03)];
        debris.spawn({
          x: x + R(-3, 3), y: y + R(1, 4), z: z + R(-3, 3),
          vx: R(-32, 32), vy: R(20, 48), vz: R(-32, 32),
          grav: 40, life: R(1.1, 1.9), size0: R(5.4, 9.4), size1: R(3.8, 6.4),
          alpha: 1, color: col, windK: 0.05, drag: 0.2, floor: 0.2,
        });
      }
      if (count > 25) {
        for (let i = 0; i < 10; i += 1) {
          debris.spawn({
            x: x + R(-4, 4), y: y + R(2, 8), z: z + R(-4, 4),
            vx: R(-20, 20), vy: R(10, 28), vz: R(-20, 20),
            grav: 14, life: R(1.5, 2.4), size0: R(5.5, 9), size1: R(4.2, 6.5),
            alpha: 0.95, color: [0.94, 0.86, 0.70], windK: 0.7, drag: 1.2, floor: 0.2,
          });
        }
      }
    },
    hit(x, y, z) {
      // Splinters (dark oak and pale shards flying wide), a fiery orange impact burst and dark smoke.
      fx.splinters(x, y, z, 28);
      for (let i = 0; i < 9; i += 1) {
        glow.spawn({ x, y: y + 1.5, z, vx: R(-16, 16), vy: R(5, 19), vz: R(-16, 16), life: R(0.35, 0.65), size0: i < 2 ? 22 : 11, size1: 4, alpha: 0.8, color: [1, 0.36, 0.05], windK: 0, drag: 2.3 });
      }
      for (let i = 0; i < 8; i += 1) {
        smoke.spawn({ x, y: y + 1, z, vx: R(-4, 4), vy: R(3, 9), vz: R(-4, 4), life: R(2.4, 3.8), size0: 10, size1: 28, alpha: 0.72, color: [0.20, 0.17, 0.15], windK: 0.4, drag: 1 });
      }
    },
    fire(x, y, z, k) {
      glow.spawn({ x: x + R(-2, 2), y, z: z + R(-2, 2), vx: R(-1, 1), vy: R(6, 12), vz: R(-1, 1), life: R(0.5, 0.9), size0: 14 * k + 6, size1: 3, alpha: 0.95, color: [1, 0.48 + R(0, 0.2), 0.15], windK: 0.3, drag: 1 });
      if (k > 0.85) smoke.spawn({ x: x + R(-2.5, 2.5), y: y + 1, z: z + R(-2.5, 2.5), vx: R(-1.5, 1.5), vy: R(7, 14), vz: R(-1.5, 1.5), life: R(0.45, 0.8), size0: 11 * k, size1: 3, alpha: 0.92, color: [1, 0.38 + R(0, 0.16), 0.06], windK: 0.25, drag: 1 });
      if (rng() < 0.6) smoke.spawn({ x, y: y + 4, z, vx: 0, vy: R(6, 10), vz: 0, life: R(4, 6), size0: 10, size1: 42, alpha: 0.6, color: [0.16, 0.14, 0.13], windK: 0.6, drag: 0.6 });
    },
    plume(x, y, z) {
      smoke.spawn({ x: x + R(-5, 5), y, z: z + R(-5, 5), vx: R(-2, 2), vy: R(6, 10), vz: R(-2, 2), life: R(14, 20), size0: 30, size1: 140, alpha: 0.5, color: [0.45, 0.4, 0.38], windK: 0.25, drag: 0.2 });
    },
    wake(x, z, dx, dz, w) {
      smoke.spawn({ x: x + dz * w * R(-0.5, 0.5), y: 0.6, z: z - dx * w * R(-0.5, 0.5), vx: 0, vy: 0, vz: 0, life: R(3, 5), size0: R(3, 4.5), size1: R(9, 13), alpha: 0.4, color: [0.94, 0.97, 0.96], windK: 0, drag: 0 });
    },
    bowSpray(x, z, sx, sz, v) {
      for (const s of [1, -1]) {
        smoke.spawn({ x, y: 0.8, z, vx: sx * s * v * 0.3, vy: R(2, 5), vz: sz * s * v * 0.3, grav: 12, life: R(0.6, 1.1), size0: 3, size1: 8, alpha: 0.7, color: [0.97, 0.99, 1], windK: 0, drag: 1, floor: 0.4 });
      }
    },
    ballTrail(x, y, z) {
      smoke.spawn({ x, y, z, vx: 0, vy: 0.35, vz: 0, life: 0.85, size0: 2.9, size1: 6.4, alpha: 0.7, color: [0.98, 0.95, 0.88], windK: 0.1, drag: 0.65 });
    },
    step(dt, wind) {
      const wx = Math.sin(wind.dir) * wind.speed * 0.6;
      const wz = -Math.cos(wind.dir) * wind.speed * 0.6;
      smoke.step(dt, wx, wz);
      debris.step(dt, wx, wz);
      glow.step(dt, wx, wz);
    },
  };
  return fx;
}
