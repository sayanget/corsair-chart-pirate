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
/** Half-width (yards) of the square the shadow map covers round the focus. */
const SHADOW_HALF = 190;
const SHADOW_SIZE = 2048;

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

  const sunDir = new THREE.Vector3(Math.sin(SUN_AZ) * Math.cos(SUN_EL), Math.sin(SUN_EL), -Math.cos(SUN_AZ) * Math.cos(SUN_EL)).normalize();
  const sun = new THREE.DirectionalLight(0xffc483, 3.1);
  sun.castShadow = true;
  sun.shadow.mapSize.set(SHADOW_SIZE, SHADOW_SIZE);
  const sc = sun.shadow.camera;
  sc.left = -SHADOW_HALF;
  sc.right = SHADOW_HALF;
  sc.top = SHADOW_HALF;
  sc.bottom = -SHADOW_HALF;
  sc.near = 10;
  sc.far = 1600;
  sc.updateProjectionMatrix();
  sun.shadow.bias = -0.0004;
  sun.shadow.normalBias = 0.35;
  sun.shadow.radius = 2.2;
  sun.shadow.intensity = 0.82;
  scene.add(sun, sun.target);
  scene.add(new THREE.HemisphereLight(0xc6dcf2, 0x2f7480, 1.45));
  scene.add(new THREE.AmbientLight(0xffeedd, 0.32));

  // The shadow box rides with the focus (the Magpie), snapped to whole shadow texels in the
  // light's own frame so the edges of the shadows never crawl as she sails.
  const texel = (SHADOW_HALF * 2) / SHADOW_SIZE;
  const right = new THREE.Vector3().crossVectors(sunDir, new THREE.Vector3(0, 1, 0)).normalize();
  const up = new THREE.Vector3().crossVectors(right, sunDir).normalize();
  const f = new THREE.Vector3();
  function followSun(x, y, z) {
    f.set(x, y, z);
    const a = Math.round(f.dot(right) / texel) * texel - f.dot(right);
    const b = Math.round(f.dot(up) / texel) * texel - f.dot(up);
    f.addScaledVector(right, a).addScaledVector(up, b);
    sun.target.position.copy(f);
    sun.position.copy(f).addScaledVector(sunDir, 800);
    sun.target.updateMatrixWorld();
    sun.updateMatrixWorld();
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
  return { renderer, scene, camera, sunDir, sun, followSun, resize };
}
