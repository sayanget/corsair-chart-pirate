// The cannon arc drawn on the water: a glowing fan abeam of the ship that rides the swell (its
// vertices use the same wave function as the sea), with bright edges, range rings and a fill that
// sweeps outward as the guns reload, gold when ready and ember-red while the crews ram home. For
// the side being aimed, dashed ball trajectories arc from the gun ports to the aim point.
import * as THREE from '../../vendor/three.module.min.js';
import { PALETTE } from '../core/config.js';
import { SWELL_GLSL } from './waveShaderChunk.js';
import { GRAVITY } from '../combat/projectiles.js';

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
varying vec2 vPolar;
void main() {
  float r = vPolar.x;
  float side = abs(vPolar.y);
  bool loaded = uProgress >= 1.0;
  float filled = step(r, uProgress);
  // Fill: gold where the guns are ready, ember-red beyond the reload sweep.
  vec3 fillCol = loaded ? uReady : mix(uReload, uReady, filled * 0.6);
  float fill = mix(0.24, 0.55, r) * (loaded ? 1.0 : mix(0.55, 1.0, filled));
  // Edges always burn gold so the fan reads at a glance; a soft glow hugs them.
  float edgeCore = smoothstep(0.9, 0.97, side) + smoothstep(0.95, 0.985, r) + smoothstep(0.05, 0.0, r) * 0.6;
  float edgeGlow = smoothstep(0.8, 1.0, side) * 0.35 + smoothstep(0.88, 1.0, r) * 0.35;
  float rings = 0.0;
  for (int i = 1; i < 4; i++) {
    float rr = float(i) / 4.0;
    float dash = step(0.45, fract(vPolar.y * 9.0 - uTime * 0.6));
    rings += smoothstep(0.014, 0.0, abs(r - rr)) * dash;
  }
  float sweep = loaded ? 0.0 : smoothstep(0.035, 0.0, abs(r - uProgress)) * 1.5;
  float pulse = loaded ? 0.85 + 0.15 * sin(uTime * 5.0) : 1.0;
  vec3 col = mix(fillCol, vec3(1.0, 0.82, 0.25), clamp(edgeCore, 0.0, 1.0) * 0.85);
  col = mix(col, uReady * 1.3, clamp(rings + sweep, 0.0, 1.0) * 0.5);
  float a = fill * uStrength + (edgeCore * 0.95 + edgeGlow + rings * 0.55 + sweep) * uStrength * uStrength;
  gl_FragColor = vec4(col, clamp(a * pulse, 0.0, 0.95));
  #include <colorspace_fragment>
}
`;

function sectorGeometry() {
  const R = 20;
  const A = 36;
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
  };
  const mesh = new THREE.Mesh(sectorGeometry(), new THREE.ShaderMaterial({
    uniforms, vertexShader: VERT, fragmentShader: FRAG, transparent: true, depthWrite: false, side: THREE.DoubleSide,
  }));
  mesh.frustumCulled = false;
  mesh.renderOrder = 3;
  scene.add(mesh);
  return { mesh, uniforms };
}

export function createArcOverlay(scene) {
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
    /**
     * arcs: { port: {bearing, half, near, far, progress, strength}, starboard: {...} } (null hides);
     * aim: { from: [{x,z}], to: {x,z} } for the trajectories, or null.
     */
    update(time, arcs, aim) {
      for (const side of ['port', 'starboard']) {
        const fan = fans[side];
        const a = arcs[side];
        fan.mesh.visible = !!a;
        if (!a) continue;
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
