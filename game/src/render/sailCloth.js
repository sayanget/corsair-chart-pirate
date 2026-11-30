// Sail shapes: a square sail hung from a yard and bellied forward by the wind, a triangular
// lateen or jib, and a little flag that ripples. Each is a fine grid so the belly reads as cloth.
import * as THREE from '../../vendor/three.module.min.js';

/** Square sail hanging DOWN from its yard at y=0, width at the head `top`, at the foot `bottom`. */
export function squareSail(top, bottom, height, belly) {
  const g = new THREE.PlaneGeometry(1, 1, 8, 6);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i += 1) {
    const u = p.getX(i); // -0.5..0.5
    const v = p.getY(i) + 0.5; // 0 bottom .. 1 top
    const w = bottom + (top - bottom) * v;
    const y = -(1 - v) * height;
    const bulge = belly * (1 - (2 * u) ** 2) * Math.sin(Math.PI * (0.15 + 0.85 * (1 - v))) ;
    p.setXYZ(i, u * w, y, -bulge);
  }
  g.computeVertexNormals();
  return g;
}

/** Triangle sail between three points, bellied along `axis` (x for fore-and-aft sails), as a fine grid. */
export function triangleSail(a, b, c, belly, axis = 'x') {
  const rows = 7;
  const pos = [];
  const uv = [];
  const pt = (i, j) => {
    // Barycentric grid: i along a->b, j along a->c.
    const s = i / rows;
    const t = j / rows;
    const x = a[0] + (b[0] - a[0]) * s + (c[0] - a[0]) * t;
    const y = a[1] + (b[1] - a[1]) * s + (c[1] - a[1]) * t;
    const z = a[2] + (b[2] - a[2]) * s + (c[2] - a[2]) * t;
    const r = 1 - s - t;
    const bulge = belly * 27 * s * t * r;
    return [x - (axis === 'x' ? bulge : 0), y, z - (axis === 'z' ? bulge : 0), s + t * 0.5, t];
  };
  for (let i = 0; i < rows; i += 1) {
    for (let j = 0; j < rows - i; j += 1) {
      const tri = [pt(i, j), pt(i + 1, j), pt(i, j + 1)];
      for (const q of tri) {
        pos.push(q[0], q[1], q[2]);
        uv.push(q[3], q[4]);
      }
      if (j < rows - i - 1) {
        const tri2 = [pt(i + 1, j), pt(i + 1, j + 1), pt(i, j + 1)];
        for (const q of tri2) {
          pos.push(q[0], q[1], q[2]);
          uv.push(q[3], q[4]);
        }
      }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.computeVertexNormals();
  return g;
}

/** A flag that streams from x=0 along +x; call wave() each frame. */
export function createFlag(width, height, material) {
  const g = new THREE.PlaneGeometry(width, height, 8, 2);
  g.translate(width / 2, 0, 0);
  const base = g.attributes.position.array.slice();
  const mesh = new THREE.Mesh(g, material);
  mesh.userData.wave = (t, strength) => {
    const p = g.attributes.position;
    for (let i = 0; i < p.count; i += 1) {
      const x = base[i * 3];
      const k = x / width;
      p.setZ(i, Math.sin(x * 0.9 - t * 9) * k * 0.9 * strength);
      p.setY(i, base[i * 3 + 1] - k * k * 0.8 * (1 - strength));
    }
    p.needsUpdate = true;
  };
  return mesh;
}
