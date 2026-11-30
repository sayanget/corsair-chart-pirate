// The chart fills in as you sail: a coarse grid over the whole sea, each cell inked once the ship
// has passed within sight of it. Islands are discovered (and named on the chart) the same way.
import { SEA_HALF, SEA_SIZE } from '../core/config.js';

export const FOG_CELLS = 64;
const CELL = SEA_SIZE / FOG_CELLS;
export const SIGHT_RANGE = 520;

export function createFog() {
  return { cells: new Uint8Array(FOG_CELLS * FOG_CELLS), revealed: 0 };
}

/** Ink every cell within sight of (x, z); returns how many were newly charted. */
export function revealAround(fog, x, z, radius = SIGHT_RANGE) {
  let fresh = 0;
  const c0 = Math.max(0, Math.floor((x - radius + SEA_HALF) / CELL));
  const c1 = Math.min(FOG_CELLS - 1, Math.floor((x + radius + SEA_HALF) / CELL));
  const r0 = Math.max(0, Math.floor((z - radius + SEA_HALF) / CELL));
  const r1 = Math.min(FOG_CELLS - 1, Math.floor((z + radius + SEA_HALF) / CELL));
  for (let r = r0; r <= r1; r += 1) {
    for (let c = c0; c <= c1; c += 1) {
      const cx = -SEA_HALF + (c + 0.5) * CELL;
      const cz = -SEA_HALF + (r + 0.5) * CELL;
      if ((cx - x) ** 2 + (cz - z) ** 2 > radius * radius) continue;
      const i = r * FOG_CELLS + c;
      if (!fog.cells[i]) {
        fog.cells[i] = 1;
        fresh += 1;
      }
    }
  }
  fog.revealed += fresh;
  return fresh;
}

export function isCharted(fog, x, z) {
  const c = Math.floor((x + SEA_HALF) / CELL);
  const r = Math.floor((z + SEA_HALF) / CELL);
  if (c < 0 || r < 0 || c >= FOG_CELLS || r >= FOG_CELLS) return false;
  return fog.cells[r * FOG_CELLS + c] === 1;
}

export const chartedShare = (fog) => fog.revealed / (FOG_CELLS * FOG_CELLS);
