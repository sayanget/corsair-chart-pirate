// Seabirds: flocks of gulls wheeling over the islands and trailing the ships. All the birds are
// one instanced low-poly mesh (white body, pale grey wings with dark tips); the wings beat in the
// vertex shader from a per-bird phase, in bursts between long glides. Every bird's path is a
// function of the world clock and the seed, so a staged frame is the same frame every time.
import * as THREE from '../../vendor/three.module.min.js';
import { createRandom } from '../core/random.js';

const MAX_BIRDS = 120;

/** One gull, nose toward +z, wings along x. `aSpan` is 0 at the body and 1 at a wing tip. */
function gullGeometry() {
  const pos = [];
  const col = [];
  const span = [];
  const WHITE = [0.96, 0.95, 0.92];
  const GREY = [0.72, 0.75, 0.8];
  const TIP = [0.12, 0.12, 0.14];
  const BEAK = [0.95, 0.72, 0.2];
  const tri = (a, b, c, ca, cb, cc) => {
    for (const [p, cl] of [[a, ca], [b, cb], [c, cc]]) {
      pos.push(...p);
      col.push(...cl);
      span.push(Math.min(1, Math.abs(p[0]) / 2.1));
    }
  };
  // Body: a slim double cone with a fanned tail and a yellow beak.
  const nose = [0, 0.02, 0.95];
  const beak = [0, -0.02, 1.2];
  const tail = [0, 0.04, -0.85];
  const ring = [[0.17, 0, 0.15], [0, 0.17, 0.15], [-0.17, 0, 0.15], [0, -0.15, 0.15]];
  for (let i = 0; i < 4; i += 1) {
    const a = ring[i];
    const b = ring[(i + 1) % 4];
    tri(nose, a, b, WHITE, WHITE, WHITE);
    tri(tail, b, a, WHITE, WHITE, WHITE);
    tri(beak, a, b, BEAK, BEAK, BEAK);
  }
  tri(tail, [0.32, 0.05, -1.15], [-0.32, 0.05, -1.15], WHITE, WHITE, WHITE);
  // Wings: an inner panel from the shoulder to the wrist, a swept outer hand to the tip.
  for (const s of [1, -1]) {
    const rootL = [0.12 * s, 0.05, 0.38];
    const rootT = [0.12 * s, 0.05, -0.32];
    const wristL = [1.1 * s, 0.12, 0.3];
    const wristT = [1.1 * s, 0.12, -0.36];
    const tip = [2.1 * s, 0.05, -0.3];
    tri(rootL, rootT, wristL, WHITE, GREY, GREY);
    tri(wristL, rootT, wristT, GREY, GREY, GREY);
    tri(wristL, wristT, tip, GREY, GREY, TIP);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setAttribute('aSpan', new THREE.Float32BufferAttribute(span, 1));
  g.computeVertexNormals();
  return g;
}

export function createSeabirds(scene, world, ground) {
  const rng = createRandom(world.seed * 31 + 7);
  const geo = gullGeometry();
  const phase = new Float32Array(MAX_BIRDS * 2);
  const uTime = { value: 0 };
  const mat = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide });
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = uTime;
    // A touch of their own light so white birds read against a bright sea even when backlit.
    shader.fragmentShader = shader.fragmentShader.replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n totalEmissiveRadiance += diffuseColor.rgb * 0.42;');
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nuniform float uTime;\nattribute float aSpan;\nattribute vec2 aFlap;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
      {
        // Beat in bursts, then glide with the hands dropped in a gull's shallow M.
        float burst = smoothstep(-0.2, 0.5, sin(uTime * 0.45 + aFlap.x * 1.7));
        float beat = sin(uTime * aFlap.y + aFlap.x) * mix(0.12, 1.0, burst);
        float inner = min(aSpan, 0.52);
        float outer = max(aSpan - 0.52, 0.0);
        transformed.y += inner * (0.35 + beat * 1.5) + outer * (beat * 2.3 - 0.75);
        transformed.x *= 1.0 - abs(beat) * 0.08 * aSpan;
      }`);
  };
  const mesh = new THREE.InstancedMesh(geo, mat, MAX_BIRDS);
  mesh.frustumCulled = false;
  scene.add(mesh);

  // Flocks: one wheeling over each of the nearer islands, one trailing the Magpie and one the
  // first other ship afloat. Each bird keeps its own ring, height, pace and wingbeat.
  const flocks = [];
  const addFlock = (kind, n, ref, rMin, rMax, hMin, hMax) => {
    const f = { kind, ref, birds: [] };
    const dir = rng() < 0.5 ? -1 : 1;
    for (let i = 0; i < n; i += 1) {
      f.birds.push({
        a0: rng() * Math.PI * 2,
        r: rng.range(rMin, rMax),
        h: rng.range(hMin, hMax),
        speed: rng.range(11, 17) * (rng() < 0.85 ? dir : -dir),
        wob: rng() * 6.28,
      });
    }
    flocks.push(f);
  };
  addFlock('player', 9, null, 14, 38, 19, 36);
  addFlock('ship', 6, null, 20, 40, 28, 44);
  const isles = [...world.isles].sort((a, b) => Math.hypot(a.x, a.z) - Math.hypot(b.x, b.z)).slice(0, 7);
  for (const isle of isles) addFlock('isle', rng.int(5, 12), isle, isle.r * 0.35, isle.r * 0.95, 55, 100);
  let k = 0;
  for (const f of flocks) {
    for (const b of f.birds) {
      phase[k * 2] = rng() * 6.28;
      phase[k * 2 + 1] = rng.range(7.5, 10.5);
      k += 1;
    }
  }
  geo.setAttribute('aFlap', new THREE.InstancedBufferAttribute(phase, 2));
  const tmp = new THREE.Object3D();
  tmp.rotation.order = 'YXZ';

  return {
    /** Fly every flock to the world clock `time`. */
    update(time) {
      uTime.value = time;
      const player = world.player;
      const other = world.ships.find((s) => s.alive && s !== player && s.sinking === 0);
      let n = 0;
      for (const f of flocks) {
        let cx;
        let cz;
        let base = 0;
        if (f.kind === 'isle') {
          cx = f.ref.x;
          cz = f.ref.z;
        } else {
          const s = f.kind === 'player' ? player : other;
          if (!s || !s.alive) continue;
          cx = s.x;
          cz = s.z;
        }
        for (const b of f.birds) {
          const r = b.r * (1 + 0.14 * Math.sin(time * 0.37 + b.wob));
          const a = b.a0 + (time * b.speed) / b.r;
          const x = cx + Math.cos(a) * r;
          const z = cz + Math.sin(a) * r;
          if (f.kind === 'isle') base = Math.max(0, ground(x, z)) * 0.6 + 10;
          const y = base + b.h + Math.sin(time * 0.5 + b.wob) * 4;
          const s = Math.sign(b.speed);
          tmp.position.set(x, y, z);
          tmp.rotation.set(Math.cos(time * 0.5 + b.wob) * -0.12, Math.atan2(-Math.sin(a) * s, Math.cos(a) * s), s * 0.32);
          tmp.scale.setScalar(f.kind === 'isle' ? 2.2 : 1.8);
          tmp.updateMatrix();
          mesh.setMatrixAt(n, tmp.matrix);
          n += 1;
        }
      }
      mesh.count = n;
      mesh.instanceMatrix.needsUpdate = true;
    },
  };
}
