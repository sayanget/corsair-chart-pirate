// The WebGL stage: renderer, camera, golden-hour light (a low warm sun that casts real shadows
// and a sky/sea hemisphere fill), horizon haze, and resizing with the window.
// The sun hangs low over the bow of every staged view, a little to the left, so its glitter road
// runs down the sea behind the ships and the masts and sails throw long shadows across the decks.
import * as THREE from '../../vendor/three.module.min.js';
import { PALETTE } from '../core/config.js';

/** Sun azimuth (radians, clockwise from north = -z) and elevation. ?sun=az,el overrides (dev only). */
const SUN = (new URLSearchParams(window.location.search).get('sun') ?? '').split(',').map(Number);
const SUN_AZ = Number.isFinite(SUN[0]) && SUN.length > 1 ? SUN[0] : 2.55;
const SUN_EL = Number.isFinite(SUN[1]) && SUN.length > 1 ? SUN[1] : 0.13;
/** Light levels (the visual pass tunes these). The fill is kept well under the sun so faces
 * turned from the low sun read clearly darker and cooler than the warm sunlit ones. */
export const SUN_INTENSITY = 3.25;
export const HEMI_INTENSITY = 1.05;
export const AMBIENT_INTENSITY = 0.15;
export const SHADOW_STRENGTH = 0.86;
export const SUN_COLOR = 0xffc27d;
export const HEMI_SKY = 0x9ac4f5;
export const HEMI_GROUND = 0x357688;
export const AMBIENT_COLOR = 0x9abbe6;
/** Half-width (yards) of the ground the shadow map covers, centred ahead of the lens. */
const SHADOW_HALF = 340;
const SHADOW_SIZE = 3072;
/** Tallest land (yards) that must receive shadow inside the box. */
const MAX_LAND = 170;
/** How far up-sun of the box casters are caught (a hill this far off still throws its shadow in). */
const CASTER_REACH = 1500;

export function createStage(canvas) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, preserveDrawingBuffer: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.NeutralToneMapping;
  renderer.toneMappingExposure = 1.08;
  // r187 folded PCFSoftShadowMap into PCFShadowMap (a soft Vogel-disc filter); `radius` sets the blur.
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  const scene = new THREE.Scene();
  scene.fog = new THREE.Fog(PALETTE.fog, 1300, 5200);
  const camera = new THREE.PerspectiveCamera(52, 1, 1, 20000);

  // The one sun direction: sky disc, sail rim light, sea glint, baked hill shading and shadows all
  // read this vector (handed out by the world view), so they agree under ?sun= too.
  const sunDir = new THREE.Vector3(Math.sin(SUN_AZ) * Math.cos(SUN_EL), Math.sin(SUN_EL), -Math.cos(SUN_AZ) * Math.cos(SUN_EL)).normalize();
  const sun = new THREE.DirectionalLight(SUN_COLOR, SUN_INTENSITY);
  sun.castShadow = true;
  sun.shadow.mapSize.set(SHADOW_SIZE, SHADOW_SIZE);
  // The light's frame: `right` across the sun's bearing, `up` the light-space vertical.
  const right = new THREE.Vector3().crossVectors(sunDir, new THREE.Vector3(0, 1, 0)).normalize();
  const up = new THREE.Vector3().crossVectors(right, sunDir).normalize();
  // A square of sea +-SHADOW_HALF seen from a low sun is a thin band in light space: +-HALF*sin(el)
  // tall, plus the hills standing in it. Fitting top/bottom to that (not +-HALF) spends the texels
  // where they show, so a 7.5 degree sun still gives crisp shadows along its bearing.
  const sinEl = Math.max(0.05, sunDir.y);
  const cosEl = Math.sqrt(1 - sinEl * sinEl);
  const sc = sun.shadow.camera;
  sc.left = -SHADOW_HALF;
  sc.right = SHADOW_HALF;
  sc.top = SHADOW_HALF * sinEl + MAX_LAND * cosEl;
  sc.bottom = -SHADOW_HALF * sinEl - 12;
  const lightDist = CASTER_REACH + SHADOW_HALF;
  sc.near = 1;
  sc.far = lightDist + SHADOW_HALF * cosEl + 60;
  sc.updateProjectionMatrix();
  // Depth range ~2.2 km: tight bias avoids peter-panning under props while keeping slopes acne-free.
  sun.shadow.bias = -0.00032;
  sun.shadow.normalBias = 0.34;
  sun.shadow.radius = 2.0;
  sun.shadow.intensity = SHADOW_STRENGTH;
  scene.add(sun, sun.target);
  const hemi = new THREE.HemisphereLight(HEMI_SKY, HEMI_GROUND, HEMI_INTENSITY);
  const ambient = new THREE.AmbientLight(AMBIENT_COLOR, AMBIENT_INTENSITY);
  scene.add(hemi, ambient);

  // Snapped to whole shadow texels in the light's own frame, so shadow edges never crawl.
  const texelR = (sc.right - sc.left) / SHADOW_SIZE;
  const texelU = (sc.top - sc.bottom) / SHADOW_SIZE;
  const f = new THREE.Vector3();
  function followSun(x, y, z) {
    f.set(x, y, z);
    const a = Math.round(f.dot(right) / texelR) * texelR - f.dot(right);
    const b = Math.round(f.dot(up) / texelU) * texelU - f.dot(up);
    f.addScaledVector(right, a).addScaledVector(up, b);
    sun.target.position.copy(f);
    sun.position.copy(f).addScaledVector(sunDir, lightDist);
    sun.target.updateMatrixWorld();
    sun.updateMatrixWorld();
  }
  // Centre the box on the sea ahead of the lens: where the view ray meets the water, no further
  // than most of a half-width out, so the near foreground (and the ships in it) stay covered.
  const look = new THREE.Vector3();
  function followView(cam) {
    cam.getWorldDirection(look);
    const flat = Math.hypot(look.x, look.z) || 1;
    const t = look.y < -0.01 ? cam.position.y / -look.y : Infinity;
    const ahead = Math.min(t * flat, SHADOW_HALF * 0.72);
    followSun(cam.position.x + (look.x / flat) * ahead, 0, cam.position.z + (look.z / flat) * ahead);
  }
  followSun(0, 0, 0);

  const resize = () => {
    const w = window.innerWidth;
    const h = window.innerHeight;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
  };
  window.addEventListener('resize', resize);
  resize();
  return { renderer, scene, camera, sunDir, sun, hemi, ambient, followSun, followView, resize };
}
