// Weather visuals driven purely by world.weather (no Math.random — deterministic from seeds and
// weather.nextFlash). In clear weather every colour, light, fog distance and shader uniform stays
// identical to the golden default. In squalls and storms: darker, lower storm clouds and grey sky,
// dimmed cool sun, closing grey fog, choppy whitecaps on higher swell, driving rain streaks and
// occasional forked lightning strikes that briefly light up the clouds, rain and sea.
import * as THREE from '../../vendor/three.module.min.js';
import { PALETTE } from '../core/config.js';
import { clamp } from '../core/mathUtil.js';
import { createRandom } from '../core/random.js';
import {
  AMBIENT_COLOR,
  AMBIENT_INTENSITY,
  HEMI_GROUND,
  HEMI_INTENSITY,
  HEMI_SKY,
  SHADOW_STRENGTH,
  SUN_COLOR,
  SUN_INTENSITY,
} from './sceneSetup.js';

const RAIN_VERT = `
attribute vec2 aCorner;
attribute vec4 aMeta;
attribute vec3 aBox;
uniform float uTime;
uniform vec2 uWind;
uniform float uRain;
uniform float uFlash;
varying vec2 vUv;
varying float vAlpha;
void main() {
  if (aMeta.w > uRain) {
    gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
    vAlpha = 0.0;
    vUv = vec2(0.0);
    return;
  }
  vec3 drift = vec3(uWind.x, -aMeta.z, uWind.y) * uTime;
  vec3 rel = fract(position + (drift - cameraPosition) / aBox) - 0.5;
  vec3 center = cameraPosition + rel * aBox;
  float dist = length(center - cameraPosition);
  vec3 vel = normalize(vec3(uWind.x, -aMeta.z, uWind.y));
  vec3 viewDir = normalize(center - cameraPosition);
  vec3 side = cross(vel, viewDir);
  float sl = length(side);
  side = sl > 0.001 ? side / sl : vec3(1.0, 0.0, 0.0);
  vec3 wp = center + vel * ((aCorner.y - 0.5) * aMeta.x) + side * (aCorner.x * aMeta.y);
  gl_Position = projectionMatrix * viewMatrix * vec4(wp, 1.0);
  vUv = vec2(aCorner.x * 0.5 + 0.5, aCorner.y);
  float nearFade = smoothstep(18.0, 34.0, dist);
  float farFade = 1.0 - smoothstep(aBox.x * 0.34, aBox.x * 0.5, dist);
  float aboveSea = smoothstep(-2.0, 4.0, center.y);
  vAlpha = nearFade * farFade * aboveSea * (0.36 + 0.28 * uRain + 0.16 * uFlash);
}
`;

const RAIN_FRAG = `
uniform float uFlash;
varying vec2 vUv;
varying float vAlpha;
void main() {
  float across = 1.0 - abs(vUv.x * 2.0 - 1.0);
  across = pow(clamp(across, 0.0, 1.0), 1.9);
  float along = smoothstep(0.0, 0.42, vUv.y) * smoothstep(1.0, 0.86, vUv.y);
  float a = across * along * vAlpha;
  if (a < 0.01) discard;
  vec3 col = mix(vec3(0.74, 0.84, 0.94), vec3(0.95, 0.98, 1.0), uFlash);
  gl_FragColor = vec4(col, a);
  #include <colorspace_fragment>
}
`;

function buildRain(scene) {
  const rng = createRandom(901);
  const nearCount = 620;
  const farCount = 1040;
  const total = nearCount + farCount;
  const seeds = new Float32Array(total * 4 * 3);
  const corners = new Float32Array(total * 4 * 2);
  const metas = new Float32Array(total * 4 * 4);
  const boxes = new Float32Array(total * 4 * 3);
  const indices = new Uint32Array(total * 6);
  const quad = [[-1, 0], [1, 0], [1, 1], [-1, 1]];

  for (let i = 0; i < total; i += 1) {
    const near = i < nearCount;
    const sx = rng();
    const sy = rng();
    const sz = rng();
    const len = near ? rng.range(3.8, 6.8) : rng.range(5.8, 10.0);
    const halfW = near ? rng.range(0.052, 0.085) : rng.range(0.085, 0.14);
    const speed = near ? rng.range(58, 82) : rng.range(66, 94);
    // Distribute drop thresholds across both near and far so light rain scales evenly.
    const thresh = (i % 97) / 97;
    const bx = near ? 120 : 230;
    const by = near ? 68 : 110;
    const bz = near ? 120 : 230;
    const v0 = i * 4;
    for (let c = 0; c < 4; c += 1) {
      const vi = v0 + c;
      seeds[vi * 3] = sx;
      seeds[vi * 3 + 1] = sy;
      seeds[vi * 3 + 2] = sz;
      corners[vi * 2] = quad[c][0];
      corners[vi * 2 + 1] = quad[c][1];
      metas[vi * 4] = len;
      metas[vi * 4 + 1] = halfW;
      metas[vi * 4 + 2] = speed;
      metas[vi * 4 + 3] = thresh;
      boxes[vi * 3] = bx;
      boxes[vi * 3 + 1] = by;
      boxes[vi * 3 + 2] = bz;
    }
    const idx = i * 6;
    indices[idx] = v0;
    indices[idx + 1] = v0 + 1;
    indices[idx + 2] = v0 + 2;
    indices[idx + 3] = v0;
    indices[idx + 4] = v0 + 2;
    indices[idx + 5] = v0 + 3;
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(seeds, 3));
  geo.setAttribute('aCorner', new THREE.BufferAttribute(corners, 2));
  geo.setAttribute('aMeta', new THREE.BufferAttribute(metas, 4));
  geo.setAttribute('aBox', new THREE.BufferAttribute(boxes, 3));
  geo.setIndex(new THREE.BufferAttribute(indices, 1));

  const uniforms = {
    uTime: { value: 0 },
    uWind: { value: new THREE.Vector2(18, -11) },
    uRain: { value: 0 },
    uFlash: { value: 0 },
  };
  const mat = new THREE.ShaderMaterial({
    uniforms,
    vertexShader: RAIN_VERT,
    fragmentShader: RAIN_FRAG,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.frustumCulled = false;
  mesh.renderOrder = 35;
  mesh.visible = false;
  scene.add(mesh);
  return { mesh, uniforms };
}

/** Paint a sharp, multi-forked jagged lightning bolt into a canvas (deterministic from rng). */
function paintBolt(rng) {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 512;
  const g = c.getContext('2d');
  const main = [];
  let x = 256 + rng.range(-26, 26);
  const segs = 24;
  for (let i = 0; i <= segs; i += 1) {
    const t = i / segs;
    const y = 24 + t * 472;
    if (i > 0) x = clamp(x + rng.range(-28, 28), 76, 436);
    main.push([x, y]);
  }
  const branches = [];
  for (let b = 0; b < 6; b += 1) {
    const startIdx = rng.int(3, 18);
    const [bx0, by0] = main[startIdx];
    const dir = b % 2 === 0 ? -1 : 1;
    const pts = [[bx0, by0]];
    let bx = bx0;
    let by = by0;
    const steps = rng.int(5, 9);
    for (let s = 1; s <= steps; s += 1) {
      bx += dir * rng.range(10, 26) + rng.range(-8, 8);
      by += rng.range(14, 28);
      pts.push([bx, by]);
    }
    branches.push(pts);
    // Small secondary twig off major forks.
    if (b < 3 && pts.length > 3) {
      const twig = [pts[2]];
      let tx = pts[2][0];
      let ty = pts[2][1];
      for (let s = 0; s < 3; s += 1) {
        tx -= dir * rng.range(8, 18);
        ty += rng.range(14, 24);
        twig.push([tx, ty]);
      }
      branches.push(twig);
    }
  }
  const strokePath = (pts, width, color) => {
    g.strokeStyle = color;
    g.lineWidth = width;
    g.lineCap = 'round';
    g.lineJoin = 'round';
    g.beginPath();
    pts.forEach(([px, py], i) => (i === 0 ? g.moveTo(px, py) : g.lineTo(px, py)));
    g.stroke();
  };
  const passes = [
    [24, 'rgba(105, 162, 255, 0.16)', 10],
    [11, 'rgba(145, 205, 255, 0.42)', 4.8],
    [5.0, 'rgba(215, 238, 255, 0.88)', 2.2],
    [2.2, 'rgba(255, 255, 255, 1.0)', 1.1],
  ];
  for (const [wMain, col, wBranch] of passes) {
    for (const br of branches) strokePath(br, wBranch, col);
    strokePath(main, wMain, col);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function paintCloudBurst() {
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const g = c.getContext('2d');
  const grad = g.createRadialGradient(128, 128, 4, 128, 128, 126);
  grad.addColorStop(0, 'rgba(240, 248, 255, 0.95)');
  grad.addColorStop(0.25, 'rgba(170, 212, 255, 0.62)');
  grad.addColorStop(0.6, 'rgba(110, 155, 235, 0.20)');
  grad.addColorStop(1, 'rgba(90, 130, 210, 0)');
  g.fillStyle = grad;
  g.fillRect(0, 0, 256, 256);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function buildLightning(scene) {
  const rng = createRandom(907);
  const textures = [0, 1, 2, 3].map(() => paintBolt(rng));
  const boltMat = new THREE.SpriteMaterial({
    map: textures[0],
    blending: THREE.AdditiveBlending,
    transparent: true,
    depthWrite: false,
    fog: false,
    opacity: 0,
  });
  const bolt = new THREE.Sprite(boltMat);
  bolt.scale.set(340, 380, 1);
  bolt.renderOrder = 45;
  bolt.frustumCulled = false;
  bolt.visible = false;

  const burstMat = new THREE.SpriteMaterial({
    map: paintCloudBurst(),
    blending: THREE.AdditiveBlending,
    transparent: true,
    depthWrite: false,
    fog: false,
    opacity: 0,
  });
  const burst = new THREE.Sprite(burstMat);
  burst.scale.set(540, 280, 1);
  burst.renderOrder = 44;
  burst.frustumCulled = false;
  burst.visible = false;

  scene.add(burst, bolt);
  return { bolt, boltMat, burst, burstMat, textures };
}

const fract = (x) => x - Math.floor(x);
const hash1 = (n) => fract(Math.sin(n * 127.1 + 311.7) * 43758.5453123);
const hash2 = (n) => fract(Math.sin(n * 269.5 + 183.3) * 43758.5453123);

const BASE = {
  fog: new THREE.Color(PALETTE.fog),
  zenith: new THREE.Color(PALETTE.skyZenith),
  horizon: new THREE.Color(PALETTE.skyHorizon),
  sunGlow: new THREE.Color(PALETTE.sunGlow),
  seaDeep: new THREE.Color(PALETTE.seaDeep),
  seaMid: new THREE.Color(PALETTE.seaMid),
  seaShallow: new THREE.Color(PALETTE.seaShallow),
  sunLight: new THREE.Color(SUN_COLOR),
  hemiSky: new THREE.Color(HEMI_SKY),
  hemiGround: new THREE.Color(HEMI_GROUND),
  ambient: new THREE.Color(AMBIENT_COLOR),
};

const STORM = {
  fog: new THREE.Color(0x3f5060),
  zenith: new THREE.Color(0x111c28),
  horizon: new THREE.Color(0x374756),
  sunGlow: new THREE.Color(0x7c93aa),
  seaDeep: new THREE.Color(0x091d2b),
  seaMid: new THREE.Color(0x153747),
  seaShallow: new THREE.Color(0x235260),
  sunLight: new THREE.Color(0x7f9bb8),
  hemiSky: new THREE.Color(0x556c86),
  hemiGround: new THREE.Color(0x152b38),
  ambient: new THREE.Color(0x506780),
  flashCol: new THREE.Color(0xcce4ff),
};

function ensureFx(view) {
  if (!view._wx) {
    const scene = view.stage.scene;
    view._wx = {
      rain: buildRain(scene),
      lightning: buildLightning(scene),
      look: new THREE.Vector3(),
      zenith: new THREE.Color(),
      horizon: new THREE.Color(),
      sunCol: new THREE.Color(),
      fogCol: new THREE.Color(),
      seaDeep: new THREE.Color(),
      seaMid: new THREE.Color(),
      seaShallow: new THREE.Color(),
    };
  }
  return view._wx;
}

/** Called once a frame by the world view before rendering. In clear weather nothing changes. */
export function applyWeatherVisuals(view, weather) {
  if (!weather) return;
  const wx = ensureFx(view);
  const overcast = clamp((weather.cloud - 0.1) / 0.9, 0, 1);
  const extraCaps = clamp((weather.whitecaps - 0.05) / 0.95, 0, 1);
  const rain = clamp(weather.rain || 0, 0, 1);
  const flash = weather.lightning > 0.05 ? clamp(weather.flash || 0, 0, 1) : 0;

  // Sky, fog, sea and light colours (exact PALETTE / clear constants when overcast === 0 && flash === 0).
  wx.fogCol.copy(BASE.fog).lerp(STORM.fog, overcast);
  wx.zenith.copy(BASE.zenith).lerp(STORM.zenith, overcast);
  wx.horizon.copy(BASE.horizon).lerp(STORM.horizon, overcast);
  wx.sunCol.copy(BASE.sunGlow).lerp(STORM.sunGlow, overcast);
  wx.seaDeep.copy(BASE.seaDeep).lerp(STORM.seaDeep, overcast * 0.85);
  wx.seaMid.copy(BASE.seaMid).lerp(STORM.seaMid, overcast * 0.85);
  wx.seaShallow.copy(BASE.seaShallow).lerp(STORM.seaShallow, overcast * 0.72);
  if (flash > 0.001) {
    wx.fogCol.lerp(STORM.flashCol, flash * 0.14);
    wx.horizon.lerp(STORM.flashCol, flash * 0.16);
    wx.sunCol.lerp(STORM.flashCol, flash * 0.45);
  }

  const vis = weather.visibility;
  const fog = view.stage.scene.fog;
  if (fog) {
    fog.near = vis / 2; // 1300 yd in clear weather
    fog.far = vis * 2; // 5200 yd in clear weather
    fog.color.copy(wx.fogCol);
  }

  if (view.sky?.setWeather) {
    view.sky.setWeather(overcast, flash, wx.zenith, wx.horizon, wx.sunCol, wx.fogCol);
  }

  // Dim and cool the directional sun and fill lights under overcast; kick bright on lightning.
  const { sun, hemi, ambient } = view.stage;
  if (sun) {
    sun.color.copy(BASE.sunLight).lerp(STORM.sunLight, overcast);
    if (flash > 0.001) sun.color.lerp(STORM.flashCol, flash * 0.72);
    sun.intensity = SUN_INTENSITY * (1 - 0.76 * overcast) + flash * 1.15;
    sun.shadow.intensity = SHADOW_STRENGTH * (1 - 0.62 * overcast);
  }
  if (hemi) {
    hemi.color.copy(BASE.hemiSky).lerp(STORM.hemiSky, overcast);
    hemi.groundColor.copy(BASE.hemiGround).lerp(STORM.hemiGround, overcast);
    if (flash > 0.001) {
      hemi.color.lerp(STORM.flashCol, flash * 0.55);
      hemi.groundColor.lerp(STORM.flashCol, flash * 0.2);
    }
    hemi.intensity = HEMI_INTENSITY * (1 - 0.24 * overcast) + flash * 0.65;
  }
  if (ambient) {
    ambient.color.copy(BASE.ambient).lerp(STORM.ambient, overcast);
    if (flash > 0.001) ambient.color.lerp(STORM.flashCol, flash * 0.5);
    ambient.intensity = AMBIENT_INTENSITY * (1 + 0.12 * overcast) + flash * 0.28;
  }

  // Ocean uniforms: swell, whitecaps, fog, sky reflection and stormy sea tint.
  const u = view.ocean?.uniforms;
  if (u) {
    if (u.uWaveScale) u.uWaveScale.value = weather.swell;
    if (u.uWhitecaps) u.uWhitecaps.value = extraCaps;
    if (u.uFogNear) u.uFogNear.value = (vis * 900) / 2600;
    if (u.uFogFar) u.uFogFar.value = vis * 2;
    if (u.uFog) u.uFog.value.copy(wx.fogCol);
    if (u.uSkyZenith) u.uSkyZenith.value.copy(wx.zenith);
    if (u.uSkyHorizon) u.uSkyHorizon.value.copy(wx.horizon);
    if (u.uSun) {
      u.uSun.value.copy(wx.sunCol).multiplyScalar(1 - 0.72 * overcast + flash * 0.55);
    }
    if (u.uDeep) u.uDeep.value.copy(wx.seaDeep);
    if (u.uMid) u.uMid.value.copy(wx.seaMid);
    if (u.uShallow) u.uShallow.value.copy(wx.seaShallow);
  }

  // Driving rain streaks anchored around the camera.
  const rm = wx.rain;
  rm.mesh.visible = rain > 0.01;
  if (rm.mesh.visible) {
    const gust = 16 + clamp(weather.gust || 0, -6, 14) * 0.9;
    rm.uniforms.uTime.value = weather.time || 0;
    rm.uniforms.uWind.value.set(gust * 0.85, -gust * 0.52);
    rm.uniforms.uRain.value = rain;
    rm.uniforms.uFlash.value = flash;
  }

  // Forked lightning bolt sprite & cloud-burst glow, placed deterministically per strike.
  const lt = wx.lightning;
  const showBolt = flash > 0.02;
  lt.bolt.visible = showBolt;
  lt.burst.visible = showBolt;
  if (showBolt) {
    const cam = view.stage.camera;
    cam.getWorldDirection(wx.look);
    const camBear = Math.atan2(wx.look.x, -wx.look.z);
    const strikeKey = Math.round((weather.nextFlash || 1) * 100);
    const h1 = hash1(strikeKey);
    const h2 = hash2(strikeKey);
    const side = h1 < 0.5 ? -1 : 1;
    const bearing = camBear + side * (0.18 + h2 * 0.13);
    const dist = 1080;
    const bx = cam.position.x + Math.sin(bearing) * dist;
    const bz = cam.position.z - Math.cos(bearing) * dist;
    const texIdx = Math.floor(h1 * 4) % lt.textures.length;
    if (lt.boltMat.map !== lt.textures[texIdx]) {
      lt.boltMat.map = lt.textures[texIdx];
      lt.boltMat.needsUpdate = true;
    }
    const op = Math.min(1, Math.pow(flash, 0.45));
    lt.bolt.position.set(bx, 132, bz);
    lt.boltMat.opacity = op;
    lt.burst.position.set(bx, 295, bz);
    lt.burstMat.opacity = op * 0.88;
  }
}
