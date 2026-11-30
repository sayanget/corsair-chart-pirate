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
varying vec3 vDir;
void main() {
  vec3 d = normalize(vDir);
  float h = clamp(d.y, 0.0, 1.0);
  vec3 col = mix(uHorizon, uZenith, pow(smoothstep(0.0, 0.42, h), 0.6));
  col = mix(uFog, col, smoothstep(-0.02, 0.06, d.y));
  float s = max(dot(d, uSunDir), 0.0);
  col += uSun * (pow(s, 900.0) * 8.0 + pow(s, 30.0) * 0.45 + pow(s, 4.0) * 0.18);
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
    const mat = new THREE.SpriteMaterial({ map: rng.pick(textures), transparent: true, depthWrite: false, fog: false, opacity: rng.range(0.75, 1) });
    const s = new THREE.Sprite(mat);
    const a = (i / 26) * Math.PI * 2 + rng.range(-0.1, 0.1);
    const r = rng.range(4200, 6200);
    const w = rng.range(900, 1900);
    s.scale.set(w, w * 0.5, 1);
    s.position.set(Math.sin(a) * r, rng.range(260, 900), -Math.cos(a) * r);
    clouds.add(s);
  }
  scene.add(clouds);
  return {
    update(cx, cz) {
      dome.position.set(cx, 0, cz);
      clouds.position.set(cx, 0, cz);
    },
  };
}
