// Island models, grown from each island's own coastline: a faceted hill rising from a sand beach
// through grass and jungle to bare rock (Cindercove a smoking volcano with a glowing crater),
// palms along the shore, boulders, and for port islands a quay, a huddle of red-roofed houses,
// and a striped lighthouse whose lamp marks the harbour from far off.
import * as THREE from '../../vendor/three.module.min.js';
import { PALETTE } from '../core/config.js';
import { createRandom } from '../core/random.js';
import { coastRadius, landHeight } from '../world/archipelago.js';
import { flatMaterial, merged, painted, placed } from './geometryKit.js';

const RINGS = 9;
const SEGS = 40;
const SKIRT_DEPTH = -40;

function landColor(h, height, slope, isle) {
  if (h < 2.6) return PALETTE.sand;
  if (isle.volcano && h > height * 0.55) return h > height * 0.88 ? 0x3a2c28 : 0x6b5a50;
  if (h > height * 0.78 || slope > 1.35) return PALETTE.rock;
  if (h > height * 0.3) return PALETTE.jungle;
  return PALETTE.grass;
}

/** The land itself: concentric rings of faceted terrain under the coast's lumpy outline, closed
 * underneath by a skirt that drops well below the waterline and a flat base cap, so the hill is a
 * solid, watertight body seen from any side. All triangles wind counter-clockwise from outside. */
function buildLand(isle, rng) {
  const verts = [];
  const heightAt = (t, a) => {
    if (t > 1) return -6 * (t - 1) / 0.25 + 0.6;
    const bump = 1 + 0.25 * Math.sin(a * 3 + isle.seed) * (1 - t);
    let h = isle.height * Math.pow(Math.max(0, 1 - t * t), 1.4) * bump;
    if (isle.volcano && t < 0.16) h -= (0.16 - t) * isle.height * 1.6;
    return Math.max(0.6, h + (t > 0.82 ? 0 : 2.5));
  };
  // The summit is one shared apex (not a fan of points at different heights), so the top closes.
  let peak = 0;
  for (let s = 0; s < SEGS; s += 1) peak += heightAt(0, (s / SEGS) * Math.PI * 2) / SEGS;
  const ring = [];
  for (let r = 0; r <= RINGS + 1; r += 1) {
    const t = r <= RINGS ? (r / RINGS) ** 0.8 : 1.25;
    const row = [];
    for (let s = 0; s < SEGS; s += 1) {
      const a = (s / SEGS) * Math.PI * 2;
      const cr = coastRadius(isle, a) * (r === 0 ? 0 : t);
      const jitter = r > 0 && r <= RINGS ? rng.range(-0.04, 0.04) * isle.r : 0;
      const rad = cr + jitter;
      const y = r === 0 ? peak : heightAt(t, a);
      row.push(new THREE.Vector3(Math.sin(a) * rad, y + (r > 1 && r < RINGS - 1 ? rng.range(-2, 2) : 0), -Math.cos(a) * rad));
    }
    ring.push(row);
  }
  // Skirt: straight down from the drowned outer ring to a base far under the swell.
  const outer = ring[RINGS + 1];
  const base = outer.map((v) => new THREE.Vector3(v.x, SKIRT_DEPTH, v.z));
  const colors = [];
  const tri = (a, b, c, fixed) => {
    verts.push(a, b, c);
    let col;
    if (fixed !== undefined) col = new THREE.Color(fixed);
    else {
      const h = (a.y + b.y + c.y) / 3;
      const span = Math.max(1, Math.hypot(a.x - c.x, a.z - c.z));
      const slope = (Math.max(a.y, b.y, c.y) - Math.min(a.y, b.y, c.y)) / span;
      col = new THREE.Color(landColor(h, isle.height, slope, isle));
      col.offsetHSL(0, 0, rng.range(-0.03, 0.03));
    }
    colors.push(col, col, col);
  };
  for (let r = 0; r <= RINGS; r += 1) {
    for (let s = 0; s < SEGS; s += 1) {
      const s2 = (s + 1) % SEGS;
      const a = ring[r][s];
      const b = ring[r][s2];
      const c = ring[r + 1][s];
      const d = ring[r + 1][s2];
      // Bearings run clockwise seen from above (north -> east), so (a, b, c) faces up.
      if (r > 0) tri(a, b, c);
      tri(b, d, c);
    }
  }
  const centre = new THREE.Vector3(0, SKIRT_DEPTH, 0);
  for (let s = 0; s < SEGS; s += 1) {
    const s2 = (s + 1) % SEGS;
    tri(outer[s], outer[s2], base[s], 0x6a5d4c);
    tri(outer[s2], base[s2], base[s], 0x6a5d4c);
    tri(base[s], base[s2], centre, 0x4a4036);
  }
  const g = new THREE.BufferGeometry();
  g.setFromPoints(verts);
  const col = new Float32Array(colors.length * 3);
  colors.forEach((c, i) => c.toArray(col, i * 3));
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  g.computeVertexNormals();
  return { g, heightAt };
}

/** Ground sampler: casts straight down onto the very land geometry that is rendered (props share
 * its local frame, so no transform can drift between the two). Returns the surface height. */
function groundSampler(land) {
  const probe = new THREE.Mesh(land, new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }));
  probe.updateMatrixWorld(true);
  const ray = new THREE.Raycaster();
  const from = new THREE.Vector3();
  const down = new THREE.Vector3(0, -1, 0);
  const at = (x, z) => {
    from.set(x, 1000, z);
    ray.set(from, down);
    const hit = ray.intersectObject(probe, false)[0];
    return hit ? hit.point.y : SKIRT_DEPTH;
  };
  /** Lowest surface point under a footprint: centre plus a ring of samples at the given radius. */
  at.lowest = (x, z, radius, n = 8, rot = 0) => {
    let low = at(x, z);
    for (let i = 0; i < n; i += 1) {
      const a = rot + (i / n) * Math.PI * 2;
      low = Math.min(low, at(x + Math.cos(a) * radius, z + Math.sin(a) * radius));
    }
    return low;
  };
  /** Highest point, to judge how steep a footprint is. */
  at.highest = (x, z, radius, n = 8) => {
    let high = at(x, z);
    for (let i = 0; i < n; i += 1) {
      const a = (i / n) * Math.PI * 2;
      high = Math.max(high, at(x + Math.cos(a) * radius, z + Math.sin(a) * radius));
    }
    return high;
  };
  return at;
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

/** A cottage whose walls start on the lowest ground under its footprint (sunk a little). */
function house(x, z, rot, rng, ground) {
  const w = rng.range(6, 9);
  const d = rng.range(6, 8);
  const h = rng.range(5, 8);
  const y = ground.lowest(x, z, Math.hypot(w, d) / 2, 8, rot) - 0.8;
  // Extra wall height below the floor line fills the gap on a slope; it is buried uphill.
  const wall = painted(new THREE.BoxGeometry(w, h + 0.8, d), rng.pick([0xf1e4c8, 0xe8d3a8, 0xd9c7a6, 0xf5ead2]));
  placed(wall, 0, (h + 0.8) / 2, 0);
  const roof = painted(new THREE.ConeGeometry(Math.max(w, d) * 0.78, 4.5, 4), rng.pick([PALETTE.roof, 0x9c3a26, 0xc35a32]));
  placed(roof, 0, h + 0.8 + 2.2, 0, 0, Math.PI / 4, 0);
  for (const g of [wall, roof]) placed(g, x, y, z, 0, rot, 0);
  return [wall, roof];
}

function lighthouse(x, y, z) {
  const parts = [];
  // A stone footing reaching down into the hill, then five striped courses.
  parts.push(placed(painted(new THREE.CylinderGeometry(4.2, 4.6, 6, 8), 0x8a8073), x, y - 2, z));
  for (let i = 0; i < 5; i += 1) {
    const g = painted(new THREE.CylinderGeometry(3.2 - i * 0.35, 3.5 - i * 0.35, 6, 8), i % 2 ? 0xb83a2a : 0xf4efe4);
    parts.push(placed(g, x, y + 3 + i * 6, z));
  }
  parts.push(placed(painted(new THREE.CylinderGeometry(2.6, 2.6, 0.8, 8), 0x2b2b2b), x, y + 30.4, z));
  parts.push(placed(painted(new THREE.ConeGeometry(2.8, 3.5, 8), 0x3b2b25), x, y + 35.2, z));
  return parts;
}

/** Baked hill shading: how much of the vertex colour survives where a ridge hides the sun (the
 * live shadow map darkens the direct light on top of this inside its box), and the deepest
 * darkening of hollows by the ambient-occlusion term. Tuned by the visual pass. */
export const BAKED_SHADE = 0.66;
export const BAKED_AO = 0.28;

/** Sun visibility 0..1 at a world point: march toward the sun over the archipelago's own height
 * field (the profile the meshes are grown from), with a penumbra that widens with distance so the
 * edge of a hill's shadow is soft. Neighbouring islands shade each other too. */
function sunVisibility(isles, sunDir, x, y, z, topY) {
  const hl = Math.hypot(sunDir.x, sunDir.z) || 1;
  const hx = sunDir.x / hl;
  const hz = sunDir.z / hl;
  const tanEl = Math.max(0.04, sunDir.y / hl);
  let lit = 1;
  for (let d = 3; d < 1600; d += 3 + d * 0.045) {
    const ry = y + 0.8 + d * tanEl;
    if (ry > topY) break;
    const h = landHeight(isles, x + hx * d, z + hz * d);
    if (h < -1) continue;
    lit = Math.min(lit, (ry - h) / (1.2 + d * 0.05));
    if (lit <= 0) return 0;
  }
  return lit * lit * (3 - 2 * lit);
}

/** Darken a merged island mesh's vertex colours by baked sun occlusion and a soft concavity term. */
function bakeSunShade(g, isle, isles, sunDir, topY) {
  const pos = g.attributes.position;
  const col = g.attributes.color;
  const cache = new Map();
  for (let i = 0; i < pos.count; i += 1) {
    const lx = pos.getX(i);
    const y = pos.getY(i);
    const lz = pos.getZ(i);
    if (y < 0.3) continue; // skirt and base under the water
    const key = `${Math.round(lx / 2.5)},${Math.round(y / 2.5)},${Math.round(lz / 2.5)}`;
    let k = cache.get(key);
    if (k === undefined) {
      const x = isle.x + lx;
      const z = isle.z + lz;
      const lit = sunVisibility(isles, sunDir, x, y, z, topY);
      // Concavity: how far the ground round about stands above this point.
      const g0 = landHeight(isles, x, z);
      let around = 0;
      for (let j = 0; j < 6; j += 1) {
        const a = (j / 6) * Math.PI * 2;
        around += landHeight(isles, x + Math.cos(a) * 11, z + Math.sin(a) * 11);
      }
      const hollow = Math.max(0, around / 6 - Math.max(g0, y - 1.5));
      const ao = 1 - Math.min(BAKED_AO, hollow * 0.035);
      const base = (BAKED_SHADE + (1 - BAKED_SHADE) * lit) * ao;
      const shade = 1 - lit;
      // Cool the sun-occluded slopes slightly toward sky-shadow blue while sunlit facets stay warm.
      k = [base * (1 - 0.15 * shade), base * (1 - 0.04 * shade), base * (1 + 0.15 * shade), 0.006 * shade * ao];
      cache.set(key, k);
    }
    col.setXYZ(i, col.getX(i) * k[0], col.getY(i) * k[1], Math.min(1, col.getZ(i) * k[2] + k[3]));
  }
  col.needsUpdate = true;
}

/** Build every island into the scene; returns the lamps (to pulse) and the volcano vents (to smoke). */
export function createIslands(scene, isles, seed, sunDir = null) {
  const lamps = [];
  const vents = [];
  // Closed, outward-wound geometry; DoubleSide is only a safety net for thin props.
  const mat = flatMaterial({ side: THREE.DoubleSide });
  let topY = 0;
  for (const isle of isles) topY = Math.max(topY, isle.height * 1.4 + 10);
  for (const isle of isles) {
    const rng = createRandom(isle.seed ^ seed);
    const { g: land } = buildLand(isle, rng);
    const parts = [land];
    // Every prop is grounded on the rendered land itself, in the island mesh's own local frame.
    const ground = groundSampler(land);
    const polar = (a, rad) => [Math.sin(a) * rad, -Math.cos(a) * rad];
    // Palms ring the beach; boulders scatter the slopes.
    const palms = Math.round(isle.r / 9);
    for (let i = 0; i < palms; i += 1) {
      const a = rng() * Math.PI * 2;
      const t = rng.range(0.62, 0.86);
      const [x, z] = polar(a, coastRadius(isle, a) * t);
      parts.push(...palm(x, ground.lowest(x, z, 1) - 0.6, z, rng));
    }
    for (let i = 0; i < 8; i += 1) {
      const a = rng() * Math.PI * 2;
      const t = rng.range(0.9, 1.05);
      const [x, z] = polar(a, coastRadius(isle, a) * t);
      const size = rng.range(2.5, 6);
      const rock = painted(new THREE.DodecahedronGeometry(size, 0), 0x7d7266);
      parts.push(placed(rock, x, ground.lowest(x, z, size * 0.6, 6) + size * 0.25, z, rng(), rng(), rng()));
    }
    if (isle.port) {
      const a = isle.port.angle;
      const cr = coastRadius(isle, a);
      // The quay: a plank pier from the beach out to the anchorage, its deck just above the water.
      let shore = cr * 0.6;
      while (shore < cr * 1.2 && ground(...polar(a, shore)) > 1.2) shore += 1;
      const start = shore - 8;
      const end = cr + 57;
      const len = end - start;
      const pier = painted(new THREE.BoxGeometry(7, 1.4, len), 0x6e4e30);
      const [px, pz] = polar(a, start + len / 2);
      parts.push(placed(pier, px, 1.5, pz, 0, -a, 0));
      // Pilings: from the sea floor up to the deck's underside.
      for (let rr = shore - 4; rr <= end; rr += 12) {
        for (const side of [-1, 1]) {
          const post = painted(new THREE.CylinderGeometry(0.6, 0.6, 10, 5), 0x4a3320);
          const [x, z] = polar(a, rr);
          parts.push(placed(post, x + Math.cos(a) * 3 * side, -4.2, z + Math.sin(a) * 3 * side));
        }
      }
      for (let k = 0; k < 9; k += 1) {
        // Houses look for a level spot; on a hill they settle on the flattest one tried.
        let best = null;
        for (let tries = 0; tries < 6; tries += 1) {
          const ha = a + rng.range(-0.55, 0.55);
          const [x, z] = polar(ha, coastRadius(isle, ha) * rng.range(0.6, 0.82));
          const rise = ground.highest(x, z, 5) - ground.lowest(x, z, 5);
          if (!best || rise < best.rise) best = { x, z, rise };
          if (rise < 3) break;
        }
        parts.push(...house(best.x, best.z, rng() * 3, rng, ground));
      }
      const la = a + 0.75;
      const [lx, lz] = polar(la, coastRadius(isle, la) * 0.84);
      const ly = ground.lowest(lx, lz, 3.6) - 0.6;
      parts.push(...lighthouse(lx, ly, lz));
      lamps.push(new THREE.Vector3(isle.x + lx, ly + 32.5, isle.z + lz));
    }
    // A lava pool sitting in the crater floor.
    const ventY = isle.volcano ? ground.lowest(0, 0, 12) : 0;
    if (isle.volcano) vents.push(new THREE.Vector3(isle.x, ventY + 2, isle.z));
    const geo = merged(parts.map((p) => (p.attributes.color ? p : painted(p, 0xffffff))));
    if (sunDir) bakeSunShade(geo, isle, isles, sunDir, topY);
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(isle.x, 0, isle.z);
    mesh.layers.enable(1); // the see-through pass redraws the land depth-only
    mesh.castShadow = true;
    mesh.receiveShadow = true;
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
    glow.position.y -= 2.2;
    scene.add(glow);
  }
  return { lamps, vents };
}
