// The WebGL stage: renderer, camera, golden-hour light (a low warm sun and a sky/sea hemisphere
// fill), horizon haze, and resizing with the window.
import * as THREE from '../../vendor/three.module.min.js';
import { PALETTE } from '../core/config.js';

export function createStage(canvas) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, preserveDrawingBuffer: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.NeutralToneMapping;
  renderer.toneMappingExposure = 1.05;
  const scene = new THREE.Scene();
  scene.fog = new THREE.Fog(PALETTE.fog, 1300, 5200);
  const camera = new THREE.PerspectiveCamera(52, 1, 1, 20000);

  const sunDir = new THREE.Vector3(-0.55, 0.32, -0.77).normalize();
  const sun = new THREE.DirectionalLight(0xffe2b0, 2.6);
  sun.position.copy(sunDir).multiplyScalar(1000);
  scene.add(sun);
  scene.add(new THREE.HemisphereLight(0xbfd8f0, 0x2c6f78, 1.25));
  scene.add(new THREE.AmbientLight(0xfff0dc, 0.25));

  const resize = () => {
    const w = window.innerWidth;
    const h = window.innerHeight;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
  };
  window.addEventListener('resize', resize);
  resize();
  return { renderer, scene, camera, sunDir, resize };
}
