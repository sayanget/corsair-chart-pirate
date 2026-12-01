// The sky: a dome shaded from a deep afternoon blue overhead to warm gold at the horizon with a
// glowing low sun, and a ring of painted cumulus clouds (drawn into canvases at start-up) standing
// along the horizon in every direction.
import * as THREE from '../../vendor/three.module.min.js';
import { PALETTE } from '../core/config.js';
import { createRandom } from '../core/random.js';

const VERT = `
varying vec3 vDir;
void main() {
  vDir = normalize((modelMatrix * vec4(position, 1.0)).xyz - cameraPosition);
  gl_Position = projectionMatrix * viewMatrix * modelMatrix * vec4(position, 1.0);
  gl_Position.z = gl_Position.w * 0.99999;
}
`;

const FRAG = `
uniform vec3 uZenith;
uniform vec3 uHorizon;
uniform vec3 uSun;
uniform vec3 uSunDir;
uniform vec3 uFog;
uniform float uOvercast;
uniform float uFlash;
varying vec3 vDir;
void main() {
  vec3 d = normalize(vDir);
  float h = clamp(d.y, 0.0, 1.0);
  vec3 col = mix(uHorizon, uZenith, pow(smoothstep(0.0, 0.42, h), 0.6));
  col = mix(uFog, col, smoothstep(-0.02, 0.06, d.y));
  float s = max(dot(d, uSunDir), 0.0);
  float sunVis = 1.0 - uOvercast * 0.92;
  col += uSun * (pow(s, 900.0) * 8.0 + pow(s, 30.0) * 0.45 + pow(s, 4.0) * 0.18) * sunVis;
  // Soft crepuscular rays fanning out round the sun.
  vec3 sx = normalize(cross(uSunDir, vec3(0.0, 1.0, 0.0)));
  vec3 sy = cross(sx, uSunDir);
  vec3 off = d - uSunDir * dot(d, uSunDir);
  float ang = atan(dot(off, sy), dot(off, sx));
  float rays = pow(0.5 + 0.5 * sin(ang * 13.0) * sin(ang * 7.0 + 1.3), 3.0);
  col += uSun * rays * pow(s, 14.0) * 0.32 * smoothstep(-0.02, 0.1, d.y) * sunVis;
  if (uOvercast > 0.001) {
    // Low brooding storm-cloud canopy overhead, lit along cloud seams during a lightning flash.
    vec2 uv = d.xz / (max(d.y, 0.05) + 0.22);
    float b1 = 0.5 + 0.5 * sin(uv.x * 2.2 + sin(uv.y * 1.8)) * cos(uv.y * 2.5 - sin(uv.x * 1.4));
    float b2 = 0.5 + 0.5 * sin(uv.x * 5.4 - uv.y * 3.2) * cos(uv.y * 4.8 + uv.x * 2.7);
    float deck = clamp(b1 * 0.65 + b2 * 0.35, 0.0, 1.0);
    float skyMask = smoothstep(0.01, 0.24, d.y);
    vec3 darkCloud = mix(uZenith * 0.5, uHorizon * 0.95, deck);
    col = mix(col, darkCloud, uOvercast * 0.72 * skyMask);
    if (uFlash > 0.001) {
      float rim = pow(deck, 1.8) * smoothstep(0.02, 0.36, d.y);
      col += vec3(0.50, 0.70, 1.0) * uFlash * (0.10 + 0.55 * rim);
    }
  }
  gl_FragColor = vec4(col, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}
`;

/** Paint one soft cumulus into a canvas: overlapping puffs, lit warm from above, shaded beneath. */
function paintCloud(rng) {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 256;
  const g = c.getContext('2d');
  const puffs = [];
  const n = rng.int(9, 15);
  for (let i = 0; i < n; i += 1) {
    const x = 90 + rng() * 332;
    const r = rng.range(36, 78) * (1 - Math.abs(x - 256) / 400);
    puffs.push({ x, y: 170 - r * rng.range(0.5, 1.1), r });
  }
  // Shadowed underside first, then the lit tops.
  for (const pass of [0, 1]) {
    for (const p of puffs) {
      const grad = g.createRadialGradient(p.x - p.r * 0.2, p.y - p.r * 0.35 - pass * 6, p.r * 0.1, p.x, p.y, p.r);
      if (pass === 0) {
        grad.addColorStop(0, 'rgba(206,176,170,0.95)');
        grad.addColorStop(1, 'rgba(190,160,165,0)');
      } else {
        grad.addColorStop(0, 'rgba(255,250,238,1)');
        grad.addColorStop(0.55, 'rgba(255,233,200,0.8)');
        grad.addColorStop(1, 'rgba(250,215,180,0)');
      }
      g.fillStyle = grad;
      g.beginPath();
      g.arc(p.x, p.y + (pass === 0 ? 10 : -4), p.r, 0, Math.PI * 2);
      g.fill();
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createSky(scene, sunDir) {
  const dome = new THREE.Mesh(
    new THREE.SphereGeometry(9000, 32, 16),
    new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      uniforms: {
        uZenith: { value: new THREE.Color(PALETTE.skyZenith) },
        uHorizon: { value: new THREE.Color(PALETTE.skyHorizon) },
        uSun: { value: new THREE.Color(PALETTE.sunGlow) },
        uSunDir: { value: sunDir.clone() },
        uFog: { value: new THREE.Color(PALETTE.fog) },
        uOvercast: { value: 0 },
        uFlash: { value: 0 },
      },
      vertexShader: VERT,
      fragmentShader: FRAG,
    }),
  );
  dome.frustumCulled = false;
  dome.renderOrder = -10;
  scene.add(dome);

  const rng = createRandom(77);
  const textures = [0, 1, 2, 3].map(() => paintCloud(rng));
  const clouds = new THREE.Group();
  for (let i = 0; i < 26; i += 1) {
    const baseOp = rng.range(0.75, 1);
    const mat = new THREE.SpriteMaterial({ map: rng.pick(textures), transparent: true, depthWrite: false, fog: false, opacity: baseOp });
    const s = new THREE.Sprite(mat);
    const a = (i / 26) * Math.PI * 2 + rng.range(-0.1, 0.1);
    const r = rng.range(4200, 6200);
    const w = rng.range(900, 1900);
    const y = rng.range(260, 900);
    s.scale.set(w, w * 0.5, 1);
    s.position.set(Math.sin(a) * r, y, -Math.cos(a) * r);
    s.userData = { baseY: y, baseW: w, baseH: w * 0.5, baseOp };
    clouds.add(s);
  }
  scene.add(clouds);

  // A bloom-like halo over everything near the sun: one additive sprite, painted once.
  const gc = document.createElement('canvas');
  gc.width = 256;
  gc.height = 256;
  const g = gc.getContext('2d');
  const halo = g.createRadialGradient(128, 128, 0, 128, 128, 128);
  halo.addColorStop(0, 'rgba(255,246,220,1)');
  halo.addColorStop(0.06, 'rgba(255,226,170,0.85)');
  halo.addColorStop(0.22, 'rgba(255,190,120,0.32)');
  halo.addColorStop(0.55, 'rgba(255,160,90,0.08)');
  halo.addColorStop(1, 'rgba(255,150,80,0)');
  g.fillStyle = halo;
  g.fillRect(0, 0, 256, 256);
  g.globalCompositeOperation = 'lighter';
  for (let i = 0; i < 18; i += 1) {
    const a = (i / 18) * Math.PI * 2 + rng.range(-0.12, 0.12);
    const len = rng.range(70, 125);
    const ray = g.createLinearGradient(128, 128, 128 + Math.cos(a) * len, 128 + Math.sin(a) * len);
    ray.addColorStop(0, 'rgba(255,225,170,0.22)');
    ray.addColorStop(1, 'rgba(255,200,140,0)');
    g.strokeStyle = ray;
    g.lineWidth = rng.range(3, 8);
    g.beginPath();
    g.moveTo(128, 128);
    g.lineTo(128 + Math.cos(a) * len, 128 + Math.sin(a) * len);
    g.stroke();
  }
  const glowTex = new THREE.CanvasTexture(gc);
  glowTex.colorSpace = THREE.SRGBColorSpace;
  const glow = new THREE.Sprite(new THREE.SpriteMaterial({
    map: glowTex, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, depthTest: false, fog: false, opacity: 0.75,
  }));
  glow.scale.set(5200, 5200, 1);
  glow.renderOrder = 50;
  glow.frustumCulled = false;
  const glowAt = sunDir.clone().multiplyScalar(8000);
  scene.add(glow);

  // Heavy low-hanging storm deck: hidden in clear weather, rolls across the upper sky in squalls/storms.
  const srng = createRandom(177);
  const stormClouds = new THREE.Group();
  for (let i = 0; i < 28; i += 1) {
    const baseOp = srng.range(0.82, 0.98);
    const mat = new THREE.SpriteMaterial({ map: srng.pick(textures), transparent: true, depthWrite: false, fog: false, opacity: 0 });
    const s = new THREE.Sprite(mat);
    const a = (i / 28) * Math.PI * 2 + srng.range(-0.1, 0.1);
    const r = srng.range(2000, 3600);
    const w = srng.range(1800, 3200);
    const y = srng.range(260, 780);
    s.scale.set(w, w * 0.55, 1);
    s.position.set(Math.sin(a) * r, y, -Math.cos(a) * r);
    s.userData = { baseY: y, baseOp };
    stormClouds.add(s);
  }
  stormClouds.visible = false;
  scene.add(stormClouds);

  const uniforms = dome.material.uniforms;
  const clearCloud = new THREE.Color(0xffffff);
  const darkCloud = new THREE.Color(0x283340);
  const heavyCloud = new THREE.Color(0x1b2430);
  const flashCloud = new THREE.Color(0x8eb8eb);
  const tmpCol = new THREE.Color();

  return {
    uniforms,
    update(cx, cz, cy = 0) {
      dome.position.set(cx, 0, cz);
      clouds.position.set(cx, 0, cz);
      stormClouds.position.set(cx, 0, cz);
      glow.position.set(cx + glowAt.x, cy + glowAt.y, cz + glowAt.z);
    },
    setWeather(overcast, flash, zenith, horizon, sunCol, fogCol) {
      uniforms.uZenith.value.copy(zenith);
      uniforms.uHorizon.value.copy(horizon);
      uniforms.uSun.value.copy(sunCol);
      uniforms.uFog.value.copy(fogCol);
      uniforms.uOvercast.value = overcast;
      uniforms.uFlash.value = flash;
      const gOp = 0.75 * Math.max(0, 1 - overcast * 0.96);
      glow.material.opacity = gOp;
      glow.visible = gOp > 0.015;
      tmpCol.copy(clearCloud).lerp(darkCloud, overcast);
      if (flash > 0.001) tmpCol.lerp(flashCloud, flash * 0.28);
      for (const s of clouds.children) {
        const u = s.userData;
        s.material.color.copy(tmpCol);
        s.material.opacity = u.baseOp + (1 - u.baseOp) * overcast * 0.75;
        s.position.y = u.baseY * (1 - overcast * 0.45);
        s.scale.set(u.baseW * (1 + overcast * 0.35), u.baseH * (1 + overcast * 0.55), 1);
      }
      stormClouds.visible = overcast > 0.04;
      if (stormClouds.visible) {
        tmpCol.copy(heavyCloud);
        if (flash > 0.001) tmpCol.lerp(flashCloud, flash * 0.32);
        for (const s of stormClouds.children) {
          const u = s.userData;
          s.material.color.copy(tmpCol);
          s.material.opacity = u.baseOp * Math.min(1, overcast * 1.15);
          s.position.y = u.baseY * (1 - overcast * 0.22);
        }
      }
    },
  };
}
