// The Ember Shoals: nine islands spread to every point of the compass around Saltmarrow, where
// the voyage begins. Ports trade, repair and recruit; wild isles are only rocks and palms; far to
// the north lies Skullbrine Atoll and the Drowned Hoard. A seed jitters shapes and positions.
import { TAU } from '../core/mathUtil.js';

const LAYOUT = [
  { name: 'Saltmarrow', x: 0, z: 380, r: 150, kind: 'port', makes: ['rum', 'sugar'], wants: ['timber', 'silk'] },
  { name: 'Port Gannet', x: 1150, z: -900, r: 170, kind: 'port', makes: ['timber', 'sugar'], wants: ['pepper', 'rum'] },
  { name: 'Cindercove', x: 1500, z: 450, r: 190, kind: 'port', makes: ['pepper'], wants: ['sugar', 'timber'], volcano: true },
  { name: "Widow's Lantern", x: 900, z: 1450, r: 140, kind: 'port', makes: ['silk', 'pearls'], wants: ['rum', 'pepper'] },
  { name: 'Brackwater Keys', x: -350, z: 1600, r: 160, kind: 'port', makes: ['pearls', 'rum'], wants: ['silk', 'timber'] },
  { name: 'Kelpmoor', x: -1450, z: 900, r: 175, kind: 'port', makes: ['timber', 'silk'], wants: ['pearls', 'sugar'] },
  { name: 'Gullwhistle', x: -1550, z: -350, r: 150, kind: 'port', makes: ['sugar', 'pepper'], wants: ['pearls', 'rum'] },
  { name: 'Thornspire Rock', x: -820, z: -1250, r: 120, kind: 'wild' },
  { name: 'Skullbrine Atoll', x: 150, z: -1700, r: 130, kind: 'hoard' },
  { name: 'Cormorant Teeth', x: 420, z: -420, r: 70, kind: 'wild' },
  { name: 'Lone Hen', x: -700, z: 120, r: 60, kind: 'wild' },
  { name: 'Ashbell Skerry', x: 1750, z: -150, r: 70, kind: 'wild' },
];

export function createArchipelago(rng) {
  return LAYOUT.map((spec, index) => {
    const x = spec.x + rng.range(-60, 60) * (index === 0 ? 0 : 1);
    const z = spec.z + rng.range(-60, 60) * (index === 0 ? 0 : 1);
    // A lumpy coastline: radius wobble by angle, used by collision, chart and mesh alike.
    const lobes = [];
    for (let i = 0; i < 4; i += 1) lobes.push({ k: 2 + i, a: rng.range(0.04, 0.14), p: rng.range(0, TAU) });
    const portAngle = index === 0 ? Math.PI * 0.95 : rng.range(0, TAU);
    const isle = {
      id: index,
      name: spec.name,
      kind: spec.kind,
      x, z,
      r: spec.r,
      height: spec.r * rng.range(0.42, 0.62) * (spec.volcano ? 1.5 : 1),
      volcano: !!spec.volcano,
      lobes,
      seed: Math.floor(rng() * 1e9),
      makes: spec.makes ?? [],
      wants: spec.wants ?? [],
      discovered: index === 0,
      port: null,
    };
    if (spec.kind === 'port') {
      const reach = coastRadius(isle, portAngle) + 55;
      isle.port = {
        angle: portAngle,
        x: x + Math.sin(portAngle) * reach,
        z: z - Math.cos(portAngle) * reach,
      };
    }
    return isle;
  });
}

/** The coast's radius at a bearing from the island's centre. */
export function coastRadius(isle, bearing) {
  let k = 1;
  for (const l of isle.lobes) k += l.a * Math.sin(l.k * bearing + l.p);
  return isle.r * k;
}

/** How far (x, z) is inside the coast (positive = aground), and the push-out direction. */
export function coastPenetration(isle, x, z, pad = 0) {
  const dx = x - isle.x;
  const dz = z - isle.z;
  const d = Math.hypot(dx, dz) || 1;
  const bearing = Math.atan2(dx, -dz);
  const depth = coastRadius(isle, bearing) + pad - d;
  return { depth, nx: dx / d, nz: dz / d, d };
}

/** The Drowned Hoard's spot, off Skullbrine Atoll's lagoon. */
export function hoardSpot(isles) {
  const atoll = isles.find((i) => i.kind === 'hoard');
  return { x: atoll.x, z: atoll.z + atoll.r + 70, isle: atoll };
}
