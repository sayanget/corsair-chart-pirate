// A lofted wooden hull: cross-sections from transom to stem, each a rounded U that narrows to a
// sharp cutwater at the bow, with sheer (the deck rising fore and aft), tumblehome, a painted
// wale stripe, a dark bottom, and a deck laid over the top. Bow points to -Z.
import * as THREE from '../../vendor/three.module.min.js';

/**
 * spec: { length, beam, freeboard, draft, sheer, transom (0..1 width at stern), fullness (bow
 * roundness, 1 = blunt fluyt, 2.5 = fine sloop), hull, stripe, bottom, deck } colours.
 */
export function buildHull(spec) {
  const N = 16;
  const L = spec.length;
  const stations = [];
  for (let i = 0; i <= N; i += 1) {
    const u = i / N - 0.5; // -0.5 stern .. 0.5 bow
    let w;
    if (u < 0) w = spec.transom + (1 - spec.transom) * Math.sqrt(1 - (u / 0.5) ** 2 * 0.98);
    else w = Math.max(0.02, 1 - Math.pow(u / 0.5, spec.fullness));
    const half = (spec.beam / 2) * w;
    const keel = spec.draft * (u > 0.3 ? 1 - (u - 0.3) * 2.2 : u < -0.4 ? 0.8 : 1);
    const top = spec.freeboard + spec.sheer * (u > 0 ? (u / 0.5) ** 2 : (u / 0.5) ** 2 * 0.8);
    const z = -u * L;
    // Half-section, keel to rail.
    stations.push([
      [0, -keel, z],
      [half * 0.55, -keel * 0.85, z],
      [half * 0.92, -keel * 0.35, z],
      [half, spec.freeboard * 0.25, z],
      [half * 0.98, top * 0.62, z],
      [half * 0.9, top, z],
    ]);
  }
  const pos = [];
  const col = [];
  const cHull = new THREE.Color(spec.hull);
  const cStripe = new THREE.Color(spec.stripe);
  const cBottom = new THREE.Color(spec.bottom);
  const cDeck = new THREE.Color(spec.deck);
  const cRail = new THREE.Color(spec.hull).multiplyScalar(0.6);
  const pick = (k) => (k === 0 || k === 1 ? cBottom : k === 3 ? cStripe : k === 4 ? cRail : cHull);
  const quad = (a, b, c, d, color) => {
    pos.push(...a, ...b, ...c, ...a, ...c, ...d);
    for (let i = 0; i < 6; i += 1) col.push(color.r, color.g, color.b);
  };
  for (const side of [1, -1]) {
    for (let i = 0; i < N; i += 1) {
      const s0 = stations[i];
      const s1 = stations[i + 1];
      for (let k = 0; k < s0.length - 1; k += 1) {
        const p = (pt) => [pt[0] * side, pt[1], pt[2]];
        const a = p(s0[k]);
        const b = p(s1[k]);
        const c = p(s1[k + 1]);
        const d = p(s0[k + 1]);
        if (side === 1) quad(a, b, c, d, pick(k));
        else quad(a, d, c, b, pick(k));
      }
    }
  }
  // Deck, sunk a little below the rail.
  for (let i = 0; i < N; i += 1) {
    const a = stations[i][5];
    const b = stations[i + 1][5];
    const dy = -0.6;
    quad([-a[0], a[1] + dy, a[2]], [a[0], a[1] + dy, a[2]], [b[0], b[1] + dy, b[2]], [-b[0], b[1] + dy, b[2]], cDeck);
  }
  // Transom.
  const t = stations[0];
  for (let k = 0; k < t.length - 1; k += 1) {
    quad([-t[k][0], t[k][1], t[k][2]], [-t[k + 1][0], t[k + 1][1], t[k][2]], [t[k + 1][0], t[k + 1][1], t[k][2]], [t[k][0], t[k][1], t[k][2]], k >= 3 ? cStripe : cHull);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.computeVertexNormals();
  return { geometry: g, deckHeight: (u) => spec.freeboard + spec.sheer * (u / 0.5) ** 2 - 0.6 };
}
