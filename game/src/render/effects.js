// Particles: gun smoke rolling off a broadside, muzzle flashes, white splash columns where balls
// fall, flying splinters on a hit, flames and black smoke on a burning ship, the volcano's plume
// and the foam of every wake. Two pooled point clouds (soft smoke, glowing fire) draw them all.
import * as THREE from '../../vendor/three.module.min.js';

const VERT = `
attribute float aSize;
attribute float aAlpha;
attribute vec3 aColor;
attribute float aRot;
varying float vAlpha;
varying vec3 vColor;
varying float vRot;
uniform float uScale;
void main() {
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  gl_PointSize = aSize * uScale / max(1.0, -mv.z);
  vAlpha = aAlpha;
  vColor = aColor;
  vRot = aRot;
  gl_Position = projectionMatrix * mv;
}
`;
const FRAG = `
uniform sampler2D uMap;
varying float vAlpha;
varying vec3 vColor;
varying float vRot;
void main() {
  vec2 uv = gl_PointCoord - 0.5;
  float c = cos(vRot);
  float s = sin(vRot);
  uv = vec2(uv.x * c - uv.y * s, uv.x * s + uv.y * c) + 0.5;
  if (uv.x < 0.0 || uv.x > 1.0 || uv.y < 0.0 || uv.y > 1.0) discard;
  vec4 t = texture2D(uMap, uv);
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
  // One crisp jagged broken timber plank/shard silhouette; each particle tumbles at its own angle.
  g.fillStyle = 'rgba(255,255,255,1)';
  g.beginPath();
  g.moveTo(6, 30);
  g.lineTo(18, 23);
  g.lineTo(58, 26);
  g.lineTo(48, 32);
  g.lineTo(54, 38);
  g.lineTo(16, 40);
  g.closePath();
  g.fill();
  return new THREE.CanvasTexture(c);
}

function createLayer(scene, capacity, additive, map, ground = null, order = null) {
  const geo = new THREE.BufferGeometry();
  const pos = new Float32Array(capacity * 3);
  const col = new Float32Array(capacity * 3);
  const size = new Float32Array(capacity);
  const alpha = new Float32Array(capacity);
  const rot = new Float32Array(capacity);
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('aColor', new THREE.BufferAttribute(col, 3));
  geo.setAttribute('aSize', new THREE.BufferAttribute(size, 1));
  geo.setAttribute('aAlpha', new THREE.BufferAttribute(alpha, 1));
  geo.setAttribute('aRot', new THREE.BufferAttribute(rot, 1));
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
  points.renderOrder = order ?? (additive ? 6 : 5);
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
        rot[n] = (p.rot || 0) + (p.spin || 0) * p.age;
        n += 1;
      }
      geo.setDrawRange(0, n);
      for (const key of ['position', 'aColor', 'aSize', 'aAlpha', 'aRot']) geo.attributes[key].needsUpdate = true;
    },
  };
}

export function createEffects(scene, rng, ground = null) {
  const map = puffTexture();
  const smoke = createLayer(scene, 5400, false, map, ground, 5);
  const glow = createLayer(scene, 2600, true, map, ground, 6);
  // Draw splinters after smoke and glow so flying timber stays crisp against bright fireballs.
  const debris = createLayer(scene, 950, false, splinterTexture(), ground, 8);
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
      // Muzzle-flash wall: sunlit warm gunsmoke rolling out from every gun port, backed by rich
      // vivid orange flame jets and tight white-hot cores that stay crisp without blowing out white.
      for (let i = 0; i < 11; i += 1) {
        const v = R(12, 46);
        const shade = R(0.76, 0.94);
        smoke.spawn({
          x: x + dx * R(3, 10), y: y + R(-0.5, 2.2), z: z + dz * R(3, 10),
          vx: dx * v + R(-3.5, 3.5), vy: R(2.2, 9.5), vz: dz * v + R(-3.5, 3.5),
          life: R(3.5, 6.0), size0: R(8.5, 13.5), size1: R(22, 34),
          alpha: R(0.48, 0.70), color: [shade, shade * 0.94, shade * 0.85], windK: 0.14, drag: 1.9,
        });
      }
      // Solid-blended deep orange-gold flame tongues + crisp hot muzzle core.
      for (let i = 0; i < 4; i += 1) {
        const d0 = 2.4 + i * 3.0;
        const col = i === 0 ? [1.0, 0.92, 0.52] : i === 1 ? [1.0, 0.58, 0.10] : [0.98, 0.34, 0.04];
        smoke.spawn({
          x: x + dx * d0, y: y + R(-0.4, 1.4), z: z + dz * d0,
          vx: dx * R(22, 38), vy: R(0.4, 3.2), vz: dz * R(22, 38),
          life: R(0.28, 0.48), size0: 14.5 - i * 1.4, size1: 18 - i * 1.6,
          alpha: 0.95, color: col, windK: 0.04, drag: 3.2,
        });
      }
      for (let i = 0; i < 3; i += 1) {
        const hot = i === 0;
        glow.spawn({
          x: x + dx * (2.2 + i * 3.5), y: y + R(-0.3, 1.0), z: z + dz * (2.2 + i * 3.5),
          vx: dx * (hot ? 18 : 42), vy: R(-0.3, 1.8), vz: dz * (hot ? 18 : 42),
          life: hot ? 0.22 : 0.30, size0: hot ? 18 : 22 - i * 3, size1: 6,
          alpha: hot ? 0.75 : 0.58, color: hot ? [1.0, 0.88, 0.45] : [1.0, 0.42, 0.06], windK: 0, drag: 4.4,
        });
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
      for (let i = 0; i < 28; i += 1) {
        smoke.spawn({ x: x + R(-2.0, 2.0), y: 0.5, z: z + R(-2.0, 2.0), vx: R(-4.5, 4.5), vy: R(24, 56), vz: R(-4.5, 4.5), grav: 38, life: R(1.25, 1.9), size0: R(4.8, 7.8), size1: R(8.5, 14.5), alpha: 0.98, color: [0.98, 0.99, 1], windK: 0, drag: 0.35, floor: 0 });
      }
      for (let i = 0; i < 14; i += 1) {
        const a = (i / 14) * Math.PI * 2;
        smoke.spawn({ x, y: 0.6, z, vx: Math.sin(a) * 13, vy: 0, vz: Math.cos(a) * 13, life: 2.5, size0: 4.8, size1: 13.5, alpha: 0.86, color: [0.96, 0.98, 0.99], windK: 0, drag: 1.6 });
      }
    },
    /** Dark oak shards, bright timber planks and burning splinters flung out on a hull strike or snapping mast. */
    splinters(x, y, z, count = 24) {
      for (let i = 0; i < count; i += 1) {
        const roll = rng();
        const col = roll < 0.20
          ? [1.0, 0.45, 0.06]
          : roll < 0.48
            ? [0.78, 0.52, 0.22]
            : [0.10 + R(0, 0.06), 0.05 + R(0, 0.03), 0.02 + R(0, 0.02)];
        const ang = rng() * Math.PI * 2;
        const spd = R(26, 72);
        debris.spawn({
          x: x + R(-4, 4), y: y + R(2, 8), z: z + R(-4, 4),
          vx: Math.cos(ang) * spd, vy: R(28, 72), vz: Math.sin(ang) * spd,
          grav: 36, life: R(1.3, 2.2), size0: R(5.8, 10.5), size1: R(4.2, 8.0),
          alpha: 1, color: col, windK: 0.06, drag: 0.14, floor: 0.2,
          rot: R(0, Math.PI * 2), spin: R(-9, 9),
        });
      }
      if (count > 25) {
        for (let i = 0; i < 10; i += 1) {
          debris.spawn({
            x: x + R(-5, 5), y: y + R(5, 13), z: z + R(-5, 5),
            vx: R(-40, 40), vy: R(22, 52), vz: R(-40, 40),
            grav: 14, life: R(1.5, 2.4), size0: R(5.5, 9.2), size1: R(4.0, 7.0),
            alpha: 0.96, color: [0.95, 0.87, 0.70], windK: 0.6, drag: 0.85, floor: 0.2,
            rot: R(0, Math.PI * 2), spin: R(-6, 6),
          });
        }
      }
    },
    hit(x, y, z) {
      // Unmistakable broadside explosion: towering dark soot smoke, vivid fiery orange-red
      // fireball column, crisp bright core halo and tumbling splintered timber spray.
      fx.splinters(x, y, z, 28);
      // Boiling dark charcoal smoke column rising high above the blast.
      for (let i = 0; i < 16; i += 1) {
        const s = R(0.08, 0.18);
        smoke.spawn({
          x: x + R(-6, 6), y: y + R(8, 18), z: z + R(-6, 6),
          vx: R(-7, 7), vy: R(16, 34), vz: R(-7, 7),
          life: R(3.4, 5.6), size0: R(15, 25), size1: R(44, 68),
          alpha: 0.88, color: [s, s * 0.88, s * 0.84], windK: 0.4, drag: 0.75,
        });
      }
      // Rich fiery orange-red and golden fireball column (normal-blended for unmistakable colour!).
      for (let i = 0; i < 14; i += 1) {
        const col = i < 4 ? [1.0, 0.78, 0.20] : i < 10 ? [1.0, 0.42, 0.04] : [0.92, 0.18, 0.01];
        smoke.spawn({
          x: x + R(-6, 6), y: y + R(1, 14), z: z + R(-6, 6),
          vx: R(-14, 14), vy: R(14, 38), vz: R(-14, 14),
          life: R(0.55, 1.0), size0: R(18, 30), size1: R(32, 48),
          alpha: 0.98, color: col, windK: 0.08, drag: 1.5,
        });
      }
      // Crisp bright yellow-white inner explosion flash core.
      for (let i = 0; i < 3; i += 1) {
        smoke.spawn({
          x: x + R(-3, 3), y: y + R(2, 7), z: z + R(-3, 3),
          vx: R(-5, 5), vy: R(5, 14), vz: R(-5, 5),
          life: 0.34, size0: R(16, 22), size1: 9,
          alpha: 1, color: [1.0, 0.97, 0.78], windK: 0, drag: 2.0,
        });
      }
      // Radiant golden-orange explosion halo + streaking fiery embers flung wide.
      for (let i = 0; i < 4; i += 1) {
        glow.spawn({
          x: x + R(-4, 4), y: y + R(3, 9), z: z + R(-4, 4),
          vx: R(-8, 8), vy: R(8, 20), vz: R(-8, 8),
          life: R(0.32, 0.48), size0: i < 2 ? 42 : 56, size1: 18,
          alpha: i < 2 ? 0.85 : 0.58, color: i < 2 ? [1.0, 0.86, 0.42] : [1.0, 0.44, 0.06], windK: 0, drag: 2.2,
        });
      }
      for (let i = 0; i < 18; i += 1) {
        const ang = rng() * Math.PI * 2;
        const spd = R(26, 68);
        glow.spawn({
          x: x + R(-3, 3), y: y + R(3, 8), z: z + R(-3, 3),
          vx: Math.cos(ang) * spd, vy: R(24, 62), vz: Math.sin(ang) * spd,
          grav: 30, life: R(0.6, 1.1), size0: R(7, 13), size1: 2.5,
          alpha: 0.96, color: [1.0, 0.56, 0.10], windK: 0.05, drag: 0.5,
        });
      }
    },
    fire(x, y, z, k) {
      glow.spawn({ x: x + R(-2.5, 2.5), y: y + R(0, 3), z: z + R(-2.5, 2.5), vx: R(-1.5, 1.5), vy: R(9, 18), vz: R(-1.5, 1.5), life: R(0.55, 0.95), size0: 14 * k + 6, size1: 3, alpha: 0.72, color: [1, 0.48 + R(0, 0.18), 0.10], windK: 0.25, drag: 0.9 });
      if (k > 0.72) {
        smoke.spawn({ x: x + R(-3, 3), y: y + R(1, 5), z: z + R(-3, 3), vx: R(-2, 2), vy: R(11, 22), vz: R(-2, 2), life: R(0.55, 0.9), size0: 15 * k + 4, size1: 7, alpha: 0.96, color: [1, 0.36 + R(0, 0.22), 0.04], windK: 0.22, drag: 0.9 });
      }
      if (rng() < 0.82) {
        const s = R(0.09, 0.17);
        smoke.spawn({ x: x + R(-2.5, 2.5), y: y + 7, z: z + R(-2.5, 2.5), vx: R(-2, 2), vy: R(12, 21), vz: R(-2, 2), life: R(4.2, 6.4), size0: 15, size1: 54, alpha: 0.82, color: [s, s * 0.88, s * 0.84], windK: 0.55, drag: 0.55 });
      }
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
      smoke.spawn({ x, y, z, vx: 0, vy: 0.3, vz: 0, life: 0.62, size0: 2.3, size1: 4.8, alpha: 0.72, color: [0.98, 0.94, 0.84], windK: 0.08, drag: 0.7 });
      glow.spawn({ x, y, z, vx: 0, vy: 0.15, vz: 0, life: 0.14, size0: 5.2, size1: 1.5, alpha: 0.65, color: [1, 0.66, 0.22], windK: 0, drag: 1.4 });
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
