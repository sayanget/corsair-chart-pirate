// The cannon arc drawn on the water: a red fan abeam of the ship that rides the swell (its
// vertices use the same wave function as the sea), outlined in bold red dashes over a dark
// keyline, with range ticks on both edges, a light red wash and a sweep that runs outward as the
// guns reload. Where an island stands in the line of fire the fan stops at the shore (the balls
// would bury themselves in it) and fades beyond; a ghost copy shows through hills that hide it. For the side being aimed, dashed ball trajectories arc from the gun ports to the aim point.
import * as THREE from '../../vendor/three.module.min.js';
import { PALETTE } from '../core/config.js';
import { SWELL_GLSL } from './waveShaderChunk.js';
import { GRAVITY } from '../combat/projectiles.js';
import { landHeight } from '../world/archipelago.js';

const COLS = 36;

const VERT = `
attribute vec2 aPolar; // (radius 0..1, angle -1..1)
uniform vec2 uOrigin;
uniform float uBearing;
uniform float uHalf;
uniform float uNear;
uniform float uFar;
uniform float uTime;
varying vec2 vPolar;
${SWELL_GLSL}
void main() {
  float r = mix(uNear, uFar, aPolar.x);
  float a = uBearing + aPolar.y * uHalf;
  vec2 p = uOrigin + vec2(sin(a), -cos(a)) * r;
  vec3 n;
  vec3 d = swellDisplace(p, uTime, 1.0, n);
  vPolar = aPolar;
  gl_Position = projectionMatrix * viewMatrix * vec4(p.x + d.x, d.y + 0.9, p.y + d.z, 1.0);
}
`;

const FRAG = `
uniform vec3 uReady;
uniform vec3 uReload;
uniform float uProgress;
uniform float uStrength;
uniform float uTime;
uniform float uGhost;
uniform float uClip[COLS + 1];
varying vec2 vPolar;
// Screen-space distance (in pixels) from a polar coordinate to a value, for crisp ink lines.
float px(float v, float target) { return abs(v - target) / max(fwidth(v), 1e-5); }
float ink(float d, float w) { return 1.0 - smoothstep(w, w + 1.2, d); }
float clipAt(float u) {
  float f = clamp(u, 0.0, 1.0) * float(COLS);
  int i = int(min(floor(f), float(COLS - 1)));
  return mix(uClip[i], uClip[i + 1], f - float(i));
}
void main() {
  float r = vPolar.x;
  float side = abs(vPolar.y);
  bool loaded = uProgress >= 1.0;
  float filled = step(r, uProgress);
  // Land in the line of fire: past the first ground along each bearing the balls cannot fly.
  float clip = clipAt(vPolar.y * 0.5 + 0.5);
  float open = 1.0 - smoothstep(clip - 0.004, clip + 0.004, r);
  // A light red wash, deeper toward the far rim; ember where the crews are still ramming home.
  vec3 fillCol = loaded ? uReady : mix(uReload, uReady, filled * 0.6);
  float fill = mix(0.26, 0.42, r) * (loaded ? 1.0 : mix(0.7, 1.0, filled));
  // The outline: bold red dashes marching outward along both edges and round the far rim, laid on
  // a thin dark keyline so they hold against foam and glitter.
  float dSide = px(side, 1.0);
  float dRim = min(px(r, 1.0), px(r, 0.0));
  float dashR = step(0.42, fract(r * 9.0 - uTime * 0.35));
  float dashA = step(0.42, fract(vPolar.y * 8.0 + 0.21));
  float rule = max(ink(dSide, 4.2) * dashR, ink(dRim, 4.2) * dashA);
  float keyline = ink(min(dSide, dRim), 6.0) * (1.0 - rule);
  // Range ticks: heavy marks across each edge at every quarter, and a fine dashed ring inside.
  float ticks = 0.0;
  float rings = 0.0;
  for (int i = 1; i < 4; i++) {
    float rr = float(i) / 4.0;
    ticks += ink(px(r, rr), 3.0) * step(0.86, side);
    rings += ink(px(r, rr), 0.9) * step(0.5, fract(vPolar.y * 12.0)) * (1.0 - step(0.88, side));
  }
  float sweep = loaded ? 0.0 : ink(px(r, uProgress), 2.0);
  float shore = clip < 0.999 ? ink(px(r, clip), 2.0) * step(0.5, fract(vPolar.y * 14.0)) : 0.0;
  float pulse = loaded ? 0.9 + 0.1 * sin(uTime * 5.0) : 1.0;
  vec3 col = fillCol;
  col = mix(col, vec3(1.0, 0.9, 0.85), rings * 0.6);
  col = mix(col, vec3(0.2, 0.03, 0.02), keyline * 0.85);
  col = mix(col, vec3(1.0, 0.16, 0.1), max(rule, ticks));
  col = mix(col, vec3(1.0, 0.75, 0.4), sweep);
  col = mix(col, vec3(0.25, 0.12, 0.05), shore);
  float k = uStrength * uStrength; // the side not being aimed is only a faint ghost
  float a = fill * uStrength * pulse + (max(rule, ticks) * 1.0 + keyline * 0.5 + rings * 0.45 + sweep) * k;
  a *= mix(0.12, 1.0, open);
  a += shore * 0.8 * k;
  gl_FragColor = vec4(col, clamp(a * uGhost, 0.0, 0.97));
  #include <colorspace_fragment>
}
`;

function sectorGeometry() {
  const R = 20;
  const A = COLS;
  const polar = [];
  const index = [];
  for (let i = 0; i <= R; i += 1) for (let j = 0; j <= A; j += 1) polar.push(i / R, (j / A) * 2 - 1);
  for (let i = 0; i < R; i += 1) {
    for (let j = 0; j < A; j += 1) {
      const a = i * (A + 1) + j;
      const b = a + A + 1;
      index.push(a, b, a + 1, a + 1, b, b + 1);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('aPolar', new THREE.Float32BufferAttribute(polar, 2));
  g.setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array((polar.length / 2) * 3), 3));
  g.setIndex(index);
  return g;
}

function createFan(scene) {
  const uniforms = {
    uOrigin: { value: new THREE.Vector2() },
    uBearing: { value: 0 },
    uHalf: { value: 0.5 },
    uNear: { value: 14 },
    uFar: { value: 190 },
    uTime: { value: 0 },
    uReady: { value: new THREE.Color(PALETTE.arcReady) },
    uReload: { value: new THREE.Color(PALETTE.arcReload) },
    uProgress: { value: 1 },
    uStrength: { value: 1 },
    uClip: { value: new Array(COLS + 1).fill(1) },
    uGhost: { value: 1 },
  };
  const geo = sectorGeometry();
  const make = (ghost) => new THREE.ShaderMaterial({
    uniforms: ghost ? { ...uniforms, uGhost: { value: 0.5 } } : uniforms,
    defines: { COLS },
    vertexShader: VERT,
    fragmentShader: FRAG,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    depthFunc: ghost ? THREE.GreaterDepth : THREE.LessEqualDepth,
  });
  const mesh = new THREE.Mesh(geo, make(false));
  mesh.frustumCulled = false;
  mesh.renderOrder = 3;
  scene.add(mesh);
  // Its ghost, drawn only in the see-through pass (layer 3) where a hill hides the water.
  const ghost = new THREE.Mesh(geo, make(true));
  ghost.frustumCulled = false;
  ghost.layers.set(3);
  scene.add(ghost);
  return { mesh, ghost, uniforms };
}

/** Along each of the fan's bearings, the fraction of its range before the first land (1 = clear).
 * Returns the mean blocked share too. */
function clipFan(isles, a, out) {
  const near = isles.filter((s) => Math.hypot(s.x - a.x, s.z - a.z) < a.far + s.r * 1.9);
  let blocked = 0;
  for (let j = 0; j <= COLS; j += 1) {
    const b = a.bearing + ((j / COLS) * 2 - 1) * a.half;
    const sx = Math.sin(b);
    const sz = -Math.cos(b);
    let f = 1;
    if (near.length) {
      for (let i = 0; i <= 28; i += 1) {
        const t = i / 28;
        const r = a.near + (a.far - a.near) * t;
        if (landHeight(near, a.x + sx * r, a.z + sz * r) > 0.4) {
          f = Math.max(0, t - 0.5 / 28);
          break;
        }
      }
    }
    out[j] = f;
    blocked += 1 - f;
  }
  return blocked / (COLS + 1);
}

export function createArcOverlay(scene, isles = []) {
  const fans = { port: createFan(scene), starboard: createFan(scene) };
  const dashMat = new THREE.LineDashedMaterial({ color: 0xfff0c8, dashSize: 3, gapSize: 2.2, transparent: true, opacity: 0.9, depthWrite: false });
  const paths = [];
  for (let i = 0; i < 5; i += 1) {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(24 * 3), 3));
    const line = new THREE.Line(g, dashMat);
    line.frustumCulled = false;
    line.renderOrder = 4;
    scene.add(line);
    paths.push(line);
  }
  const marker = new THREE.Mesh(
    new THREE.RingGeometry(5, 7.5, 32).rotateX(-Math.PI / 2),
    new THREE.MeshBasicMaterial({ color: 0xfff0c8, transparent: true, opacity: 0.9, depthWrite: false }),
  );
  marker.renderOrder = 4;
  scene.add(marker);

  return {
    /** A few points on the visible fans (for the see-through test). */
    points() {
      const out = [];
      for (const side of ['port', 'starboard']) {
        const f = fans[side];
        if (!f.mesh.visible) continue;
        const u = f.uniforms;
        const o = u.uOrigin.value;
        for (const [k, rk] of [[0, 0.5], [-0.8, 0.9], [0.8, 0.9]]) {
          const b = u.uBearing.value + k * u.uHalf.value;
          const r = u.uNear.value + (u.uFar.value - u.uNear.value) * rk;
          out.push({ x: o.x + Math.sin(b) * r, z: o.y - Math.cos(b) * r });
        }
      }
      return out;
    },
    /**
     * arcs: { port: {bearing, half, near, far, progress, strength}, starboard: {...} } (null hides);
     * aim: { from: [{x,z}], to: {x,z} } for the trajectories, or null.
     */
    update(time, arcs, aim) {
      for (const side of ['port', 'starboard']) {
        const fan = fans[side];
        const a = arcs[side];
        fan.mesh.visible = !!a;
        fan.ghost.visible = !!a;
        if (!a) continue;
        a.blocked = clipFan(isles, a, fan.uniforms.uClip.value);
        const u = fan.uniforms;
        u.uOrigin.value.set(a.x, a.z);
        u.uBearing.value = a.bearing;
        u.uHalf.value = a.half;
        u.uNear.value = a.near;
        u.uFar.value = a.far;
        u.uTime.value = time;
        u.uProgress.value = a.progress;
        u.uStrength.value = a.strength;
      }
      marker.visible = !!aim;
      for (const line of paths) line.visible = false;
      if (!aim) return;
      marker.position.set(aim.to.x, 1.2, aim.to.z);
      marker.scale.setScalar(1 + 0.1 * Math.sin(time * 6));
      aim.from.forEach((f, i) => {
        if (i >= paths.length) return;
        const line = paths[i];
        const p = line.geometry.attributes.position;
        const dx = aim.to.x + (aim.spread?.[i] ?? 0) * aim.perpX - f.x;
        const dz = aim.to.z + (aim.spread?.[i] ?? 0) * aim.perpZ - f.z;
        const d = Math.hypot(dx, dz);
        const T = d / 150;
        const vy = (GRAVITY * T) / 2;
        for (let k = 0; k < 24; k += 1) {
          const t = (k / 23) * T;
          p.setXYZ(k, f.x + (dx * k) / 23, 3.2 + vy * t - 0.5 * GRAVITY * t * t, f.z + (dz * k) / 23);
        }
        p.needsUpdate = true;
        line.computeLineDistances();
        line.visible = true;
      });
    },
  };
}
