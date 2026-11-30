// Island models, grown from each island's own coastline: a faceted hill rising from a sand beach
// through grass and jungle to bare rock (Cindercove a smoking volcano with a glowing crater),
// palms along the shore, boulders, and for port islands a quay, a huddle of red-roofed houses,
// and a striped lighthouse whose lamp marks the harbour from far off.
import * as THREE from '../../vendor/three.module.min.js';
import { PALETTE } from '../core/config.js';
import { createRandom } from '../core/random.js';
import { coastRadius } from '../world/archipelago.js';
import { flatMaterial, merged, painted, placed } from './geometryKit.js';

const RINGS = 9;
const SEGS = 40;

function landColor(h, height, slope, isle) {
  if (h < 2.6) return PALETTE.sand;
  if (isle.volcano && h > height * 0.55) return h > height * 0.88 ? 0x3a2c28 : 0x6b5a50;
  if (h > height * 0.78 || slope > 1.35) return PALETTE.rock;
  if (h > height * 0.3) return PALETTE.jungle;
  return PALETTE.grass;
}

/** The land itself: concentric rings of faceted terrain under the coast's lumpy outline. */
function buildLand(isle, rng) {
  const verts = [];
  const heightAt = (t, a) => {
    if (t > 1) return -6 * (t - 1) / 0.25 + 0.6;
    const bump = 1 + 0.25 * Math.sin(a * 3 + isle.seed) * (1 - t);
    let h = isle.height * Math.pow(Math.max(0, 1 - t * t), 1.4) * bump;
    if (isle.volcano && t < 0.16) h -= (0.16 - t) * isle.height * 1.6;
    return Math.max(0.6, h + (t > 0.82 ? 0 : 2.5));
  };
  const ring = [];
  for (let r = 0; r <= RINGS + 1; r += 1) {
    const t = r <= RINGS ? (r / RINGS) ** 0.8 : 1.25;
    const row = [];
    for (let s = 0; s < SEGS; s += 1) {
      const a = (s / SEGS) * Math.PI * 2;
      const cr = coastRadius(isle, a) * (r === 0 ? 0 : t);
      const jitter = r > 0 && r <= RINGS ? rng.range(-0.04, 0.04) * isle.r : 0;
      const rad = cr + jitter;
      row.push(new THREE.Vector3(Math.sin(a) * rad, heightAt(t, a) + (r > 1 && r < RINGS - 1 ? rng.range(-2, 2) : 0), -Math.cos(a) * rad));
    }
    ring.push(row);
  }
  const colors = [];
  const tri = (a, b, c) => {
    verts.push(a, b, c);
    const h = (a.y + b.y + c.y) / 3;
    const span = Math.max(1, Math.hypot(a.x - c.x, a.z - c.z));
    const slope = (Math.max(a.y, b.y, c.y) - Math.min(a.y, b.y, c.y)) / span;
    const col = new THREE.Color(landColor(h, isle.height, slope, isle));
    col.offsetHSL(0, 0, rng.range(-0.03, 0.03));
    colors.push(col, col, col);
  };
  for (let r = 0; r <= RINGS; r += 1) {
    for (let s = 0; s < SEGS; s += 1) {
      const s2 = (s + 1) % SEGS;
      const a = ring[r][s];
      const b = ring[r][s2];
      const c = ring[r + 1][s];
      const d = ring[r + 1][s2];
      if (r > 0) tri(a, c, b);
      tri(b, c, d);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setFromPoints(verts);
  const col = new Float32Array(colors.length * 3);
  colors.forEach((c, i) => c.toArray(col, i * 3));
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  return { g, heightAt };
}

/** A palm: a leaning, segmented trunk and a crown of drooping fronds. */
function palm(x, y, z, rng) {
  const parts = [];
  const lean = rng.range(0.15, 0.45);
  const dir = rng.range(0, Math.PI * 2);
  const h = rng.range(13, 20);
  let px = x;
  let pz = z;
  let py = y;
  for (let i = 0; i < 4; i += 1) {
    const seg = painted(new THREE.CylinderGeometry(0.55, 0.75, h / 4, 5), i % 2 ? 0x8a6a45 : 0x7a5b3a);
    const k = lean * (i / 4);
    placed(seg, px, py + h / 8, pz, Math.cos(dir) * k, 0, Math.sin(dir) * k);
    parts.push(seg);
    px += Math.sin(dir) * k * h / 4;
    pz += Math.cos(dir) * k * h / 4;
    py += h / 4;
  }
  for (let f = 0; f < 7; f += 1) {
    const a = (f / 7) * Math.PI * 2 + rng.range(-0.2, 0.2);
    const frond = painted(new THREE.ConeGeometry(1.4, 9, 3), f % 2 ? 0x3f8f34 : 0x5aa83c);
    placed(frond, 0, 4.5, 0);
    placed(frond, px, py, pz, 0, -a, 1.95 + rng.range(-0.15, 0.15));
    parts.push(frond);
  }
  return parts;
}

function house(x, y, z, rot, rng) {
  const w = rng.range(6, 9);
  const d = rng.range(6, 8);
  const h = rng.range(5, 8);
  const wall = painted(new THREE.BoxGeometry(w, h, d), rng.pick([0xf1e4c8, 0xe8d3a8, 0xd9c7a6, 0xf5ead2]));
  placed(wall, 0, h / 2, 0);
  const roof = painted(new THREE.ConeGeometry(Math.max(w, d) * 0.78, 4.5, 4), rng.pick([PALETTE.roof, 0x9c3a26, 0xc35a32]));
  placed(roof, 0, h + 2.2, 0, 0, Math.PI / 4, 0);
  for (const g of [wall, roof]) placed(g, x, y, z, 0, rot, 0);
  return [wall, roof];
}

function lighthouse(x, y, z) {
  const parts = [];
  for (let i = 0; i < 5; i += 1) {
    const g = painted(new THREE.CylinderGeometry(3.2 - i * 0.35, 3.5 - i * 0.35, 6, 8), i % 2 ? 0xb83a2a : 0xf4efe4);
    parts.push(placed(g, x, y + 3 + i * 6, z));
  }
  parts.push(placed(painted(new THREE.CylinderGeometry(2.6, 2.6, 0.8, 8), 0x2b2b2b), x, y + 30.4, z));
  parts.push(placed(painted(new THREE.ConeGeometry(2.8, 3.5, 8), 0x3b2b25), x, y + 35.2, z));
  return parts;
}

/** Build every island into the scene; returns the lamps (to pulse) and the volcano vents (to smoke). */
export function createIslands(scene, isles, seed) {
  const lamps = [];
  const vents = [];
  const mat = flatMaterial();
  for (const isle of isles) {
    const rng = createRandom(isle.seed ^ seed);
    const { g: land, heightAt } = buildLand(isle, rng);
    const parts = [land];
    const ground = (bearing, t) => heightAt(t, bearing);
    // Palms ring the beach; boulders scatter the slopes.
    const palms = Math.round(isle.r / 9);
    for (let i = 0; i < palms; i += 1) {
      const a = rng() * Math.PI * 2;
      const t = rng.range(0.62, 0.86);
      const cr = coastRadius(isle, a) * t;
      parts.push(...palm(Math.sin(a) * cr, ground(a, t) - 0.5, -Math.cos(a) * cr, rng));
    }
    for (let i = 0; i < 8; i += 1) {
      const a = rng() * Math.PI * 2;
      const t = rng.range(0.9, 1.05);
      const cr = coastRadius(isle, a) * t;
      const rock = painted(new THREE.DodecahedronGeometry(rng.range(2.5, 6), 0), 0x7d7266);
      parts.push(placed(rock, Math.sin(a) * cr, 0.5, -Math.cos(a) * cr, rng(), rng(), rng()));
    }
    if (isle.port) {
      const a = isle.port.angle;
      const cr = coastRadius(isle, a);
      // The quay: a plank pier out to the anchorage.
      const pier = painted(new THREE.BoxGeometry(7, 1.4, 70), 0x6e4e30);
      parts.push(placed(pier, Math.sin(a) * (cr + 22), 1.6, -Math.cos(a) * (cr + 22), 0, -a, 0));
      for (let k = 0; k < 6; k += 1) {
        const post = painted(new THREE.CylinderGeometry(0.6, 0.6, 7, 5), 0x4a3320);
        const rr = cr - 8 + k * 12;
        parts.push(placed(post, Math.sin(a) * rr + Math.cos(a) * 4, -1.5, -Math.cos(a) * rr + Math.sin(a) * 4));
      }
      for (let k = 0; k < 9; k += 1) {
        const ha = a + rng.range(-0.55, 0.55);
        const t = rng.range(0.6, 0.82);
        const hr = coastRadius(isle, ha) * t;
        parts.push(...house(Math.sin(ha) * hr, ground(ha, t) - 0.8, -Math.cos(ha) * hr, rng() * 3, rng));
      }
      const la = a + 0.75;
      const lr = coastRadius(isle, la) * 0.84;
      const lx = Math.sin(la) * lr;
      const lz = -Math.cos(la) * lr;
      const ly = ground(la, 0.84) - 0.5;
      parts.push(...lighthouse(lx, ly, lz));
      lamps.push(new THREE.Vector3(isle.x + lx, ly + 32.5, isle.z + lz));
    }
    if (isle.volcano) vents.push(new THREE.Vector3(isle.x, isle.height * 0.86, isle.z));
    const mesh = new THREE.Mesh(merged(parts.map((p) => (p.attributes.color ? p : painted(p, 0xffffff)))), mat);
    mesh.position.set(isle.x, 0, isle.z);
    scene.add(mesh);
  }
  // Lamps: warm glowing spheres the eye picks out against the sky.
  const lampMat = new THREE.MeshBasicMaterial({ color: 0xfff1b0 });
  for (const p of lamps) {
    const m = new THREE.Mesh(new THREE.SphereGeometry(2.2, 8, 6), lampMat);
    m.position.copy(p);
    scene.add(m);
  }
  for (const v of vents) {
    const glow = new THREE.Mesh(new THREE.CylinderGeometry(9, 14, 3, 10), new THREE.MeshBasicMaterial({ color: 0xff7a2a }));
    glow.position.copy(v);
    glow.position.y -= 3;
    scene.add(glow);
  }
  return { lamps, vents };
}
