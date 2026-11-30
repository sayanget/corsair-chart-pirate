// Draws the sea chart on a 2D canvas, used for both the corner minimap and the full chart (M):
// aged parchment, watercolour sea only where you have sailed (the rest left as blank hatched
// paper), inked coastlines with hill shading, anchors and names for discovered ports, the rumoured
// X of the Drowned Hoard, sails in sight, the Magpie's own arrow and a compass rose.
import { SEA_HALF } from '../core/config.js';
import { coastRadius, hoardSpot } from '../world/archipelago.js';
import { FOG_CELLS, SIGHT_RANGE } from '../world/fogOfWar.js';
import { FACTIONS } from '../ships/shipClasses.js';
import { dist } from '../core/mathUtil.js';
import { isBountyShip } from '../game/bounty.js';

const CELL = (SEA_HALF * 2) / FOG_CELLS;
const scratches = new Map();
function scratch(w, h) {
  const key = `${w}x${h}`;
  if (!scratches.has(key)) {
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    scratches.set(key, c);
  }
  return scratches.get(key);
}

function compassRose(g, x, y, r) {
  g.save();
  g.translate(x, y);
  g.strokeStyle = 'rgba(90,50,20,0.8)';
  g.lineWidth = 1;
  g.beginPath();
  g.arc(0, 0, r * 0.62, 0, Math.PI * 2);
  g.stroke();
  for (let i = 0; i < 8; i += 1) {
    const a = (i * Math.PI) / 4;
    const len = i % 2 ? r * 0.6 : r;
    g.fillStyle = i === 0 ? '#a3261c' : i % 2 ? 'rgba(90,50,20,0.55)' : 'rgba(58,36,20,0.85)';
    g.beginPath();
    g.moveTo(Math.sin(a) * len, -Math.cos(a) * len);
    g.lineTo(Math.sin(a + 0.35) * r * 0.18, -Math.cos(a + 0.35) * r * 0.18);
    g.lineTo(Math.sin(a - 0.35) * r * 0.18, -Math.cos(a - 0.35) * r * 0.18);
    g.closePath();
    g.fill();
  }
  g.fillStyle = '#a3261c';
  g.font = `bold ${Math.round(r * 0.45)}px Georgia, serif`;
  g.textAlign = 'center';
  g.fillText('N', 0, -r - 3);
  g.restore();
}

/**
 * Draw the chart. view: { cx, cz, radius, w, h, names, detail } maps the world square of
 * half-size `radius` around (cx, cz) onto the canvas.
 */
export function drawChart(g, world, view) {
  const { w, h } = view;
  const s = w / (view.radius * 2);
  const X = (x) => (x - view.cx) * s + w / 2;
  const Y = (z) => (z - view.cz) * s + h / 2;

  // Parchment.
  const bg = g.createRadialGradient(w * 0.45, h * 0.4, w * 0.1, w / 2, h / 2, w * 0.75);
  bg.addColorStop(0, '#f4e6c4');
  bg.addColorStop(1, '#d8bd88');
  g.fillStyle = bg;
  g.fillRect(0, 0, w, h);

  // Charted water, cell by cell, painted opaque on a scratch canvas and laid on as a soft
  // watercolour wash (so cells blend into one inked sea rather than a grid).
  const wash = scratch(w, h);
  const wg = wash.getContext('2d');
  wg.clearRect(0, 0, w, h);
  wg.fillStyle = '#3f97a6';
  const fog = world.fog.cells;
  const c0 = Math.max(0, Math.floor((view.cx - view.radius + SEA_HALF) / CELL));
  const c1 = Math.min(FOG_CELLS - 1, Math.floor((view.cx + view.radius + SEA_HALF) / CELL));
  const r0 = Math.max(0, Math.floor((view.cz - view.radius + SEA_HALF) / CELL));
  const r1 = Math.min(FOG_CELLS - 1, Math.floor((view.cz + view.radius + SEA_HALF) / CELL));
  const cs = CELL * s;
  for (let r = r0; r <= r1; r += 1) {
    for (let c = c0; c <= c1; c += 1) {
      if (!fog[r * FOG_CELLS + c]) continue;
      wg.beginPath();
      wg.arc(X(-SEA_HALF + (c + 0.5) * CELL), Y(-SEA_HALF + (r + 0.5) * CELL), cs * 0.85, 0, Math.PI * 2);
      wg.fill();
    }
  }
  g.save();
  g.globalAlpha = 0.7;
  g.filter = `blur(${Math.max(1, cs * 0.25).toFixed(1)}px)`;
  g.drawImage(wash, 0, 0);
  g.restore();

  // A darker wash nearer the ship, the water you can see now.
  const p = world.player;
  const sight = g.createRadialGradient(X(p.x), Y(p.z), 0, X(p.x), Y(p.z), SIGHT_RANGE * s);
  sight.addColorStop(0, 'rgba(30,110,140,0.35)');
  sight.addColorStop(1, 'rgba(30,110,140,0)');
  g.fillStyle = sight;
  g.fillRect(0, 0, w, h);

  // Graticule.
  g.strokeStyle = 'rgba(90,55,25,0.22)';
  g.lineWidth = 1;
  for (let k = -SEA_HALF; k <= SEA_HALF; k += 600) {
    g.beginPath();
    g.moveTo(X(k), 0);
    g.lineTo(X(k), h);
    g.moveTo(0, Y(k));
    g.lineTo(w, Y(k));
    g.stroke();
  }
  // The chart's edge.
  g.strokeStyle = 'rgba(90,40,20,0.7)';
  g.setLineDash([4, 3]);
  g.strokeRect(X(-SEA_HALF), Y(-SEA_HALF), SEA_HALF * 2 * s, SEA_HALF * 2 * s);
  g.setLineDash([]);

  // Islands: only those charted (or partly seen) are inked.
  for (const isle of world.isles) {
    const seen = isle.discovered || dist(p.x, p.z, isle.x, isle.z) < SIGHT_RANGE + isle.r;
    if (!seen) continue;
    g.beginPath();
    for (let i = 0; i <= 36; i += 1) {
      const a = (i / 36) * Math.PI * 2;
      const rr = coastRadius(isle, a);
      const x = X(isle.x + Math.sin(a) * rr);
      const y = Y(isle.z - Math.cos(a) * rr);
      if (i === 0) g.moveTo(x, y);
      else g.lineTo(x, y);
    }
    g.closePath();
    g.fillStyle = '#e8d197';
    g.fill();
    g.lineWidth = Math.max(1, 1.6 * s * 6);
    g.strokeStyle = '#5a3a1e';
    g.stroke();
    // Hill shading.
    g.fillStyle = isle.volcano ? 'rgba(110,70,50,0.75)' : 'rgba(80,120,50,0.7)';
    g.beginPath();
    g.arc(X(isle.x), Y(isle.z), isle.r * 0.5 * s, 0, Math.PI * 2);
    g.fill();
    g.strokeStyle = 'rgba(60,40,20,0.6)';
    g.lineWidth = 1;
    g.beginPath();
    g.moveTo(X(isle.x) - isle.r * 0.3 * s, Y(isle.z) + isle.r * 0.15 * s);
    g.lineTo(X(isle.x), Y(isle.z) - isle.r * 0.3 * s);
    g.lineTo(X(isle.x) + isle.r * 0.3 * s, Y(isle.z) + isle.r * 0.15 * s);
    g.stroke();
    if (isle.port) {
      const ax = X(isle.port.x);
      const ay = Y(isle.port.z);
      g.strokeStyle = '#a3261c';
      g.lineWidth = 2;
      g.beginPath();
      g.arc(ax, ay - 1, 3, 0, Math.PI * 2);
      g.moveTo(ax, ay + 2);
      g.lineTo(ax, ay + 9);
      g.moveTo(ax - 4, ay + 6);
      g.quadraticCurveTo(ax, ay + 11, ax + 4, ay + 6);
      g.stroke();
    }
    if (view.names && isle.discovered) {
      g.font = `${view.detail ? 17 : 12}px 'Pirata One', 'IM FELL English SC', Georgia, serif`;
      g.textAlign = 'center';
      g.fillStyle = '#3a2414';
      g.fillText(isle.name, X(isle.x), Y(isle.z) + isle.r * s + (view.detail ? 18 : 12));
    }
  }

  // Uncharted water is named as such on the big chart.
  if (view.detail) {
    g.font = "italic 17px 'IM FELL English', Georgia, serif";
    g.textAlign = 'center';
    g.fillStyle = 'rgba(90,55,25,0.55)';
    for (const [fx, fz] of [[-1500, -1700], [1500, -1650], [-1700, 1750], [1650, 1750], [0, -2000], [1900, 400], [-1950, 300], [200, 1950]]) {
      const c = Math.floor((fx + SEA_HALF) / CELL);
      const r = Math.floor((fz + SEA_HALF) / CELL);
      if (!world.fog.cells[r * FOG_CELLS + c]) g.fillText('Uncharted waters', X(fx), Y(fz));
    }
  }

  // The Magpie's course so far, a dotted crimson line.
  if (world.track?.length > 1) {
    g.save();
    g.strokeStyle = 'rgba(163,38,28,0.75)';
    g.lineWidth = view.detail ? 2.2 : 1.6;
    g.setLineDash(view.detail ? [5, 5] : [3, 4]);
    g.beginPath();
    world.track.forEach((t, i) => (i ? g.lineTo(X(t.x), Y(t.z)) : g.moveTo(X(t.x), Y(t.z))));
    g.lineTo(X(world.player.x), Y(world.player.z));
    g.stroke();
    g.restore();
  }

  // The rumoured X.
  if (!world.hoardTaken) {
    const hs = hoardSpot(world.isles);
    const x = X(hs.x);
    const y = Y(hs.z);
    g.strokeStyle = '#b3241a';
    g.lineWidth = 3;
    g.beginPath();
    g.moveTo(x - 6, y - 6);
    g.lineTo(x + 6, y + 6);
    g.moveTo(x + 6, y - 6);
    g.lineTo(x - 6, y + 6);
    g.stroke();
    if (view.names) {
      g.font = `italic ${view.detail ? 15 : 11}px Georgia, serif`;
      g.fillStyle = '#b3241a';
      g.fillText('Drowned Hoard?', x, y + 18);
    }
  }

  // Sails in sight.
  for (const ship of world.ships) {
    if (ship === p || !ship.alive || dist(p.x, p.z, ship.x, ship.z) > SIGHT_RANGE * 1.8) continue;
    const x = X(ship.x);
    const y = Y(ship.z);
    g.save();
    g.translate(x, y);
    g.rotate(ship.heading);
    g.fillStyle = FACTIONS[ship.faction].color;
    g.strokeStyle = '#1b120a';
    g.lineWidth = 1.5;
    g.beginPath();
    g.moveTo(0, -7);
    g.lineTo(4.5, 5);
    g.lineTo(-4.5, 5);
    g.closePath();
    g.fill();
    g.stroke();
    g.restore();
    if (isBountyShip(world, ship)) {
      g.strokeStyle = '#c08a1a';
      g.lineWidth = 2.5;
      g.beginPath();
      g.arc(x, y, view.detail ? 13 : 10, 0, Math.PI * 2);
      g.stroke();
      if (view.detail) {
        g.font = "bold 14px Georgia, serif";
        g.fillStyle = '#8a5a06';
        g.textAlign = 'center';
        g.fillText(`BOUNTY: ${ship.name}`, x, y - 18);
      }
    }
  }

  // The Magpie, with her wake line.
  g.save();
  g.translate(X(p.x), Y(p.z));
  g.rotate(p.heading);
  g.fillStyle = '#c8261a';
  g.strokeStyle = '#fff3dc';
  g.lineWidth = 2;
  g.beginPath();
  g.moveTo(0, -11);
  g.lineTo(7, 8);
  g.lineTo(0, 4);
  g.lineTo(-7, 8);
  g.closePath();
  g.fill();
  g.stroke();
  g.restore();

  // Wind arrow across the top-left corner.
  const wd = world.wind.dir;
  const wx = 26;
  const wy = 26;
  g.save();
  g.translate(wx, wy);
  g.rotate(wd);
  g.strokeStyle = '#1d4f6a';
  g.fillStyle = '#1d4f6a';
  g.lineWidth = 2.5;
  g.beginPath();
  g.moveTo(0, 13);
  g.lineTo(0, -10);
  g.stroke();
  g.beginPath();
  g.moveTo(0, -15);
  g.lineTo(5, -6);
  g.lineTo(-5, -6);
  g.closePath();
  g.fill();
  for (const k of [6, 11]) {
    g.beginPath();
    g.moveTo(0, k);
    g.lineTo(-6, k + 5);
    g.stroke();
  }
  g.restore();
  compassRose(g, w - 26, h - 24, view.detail ? 30 : 17);

  // Vignette edge, like a worn sheet.
  const vg = g.createRadialGradient(w / 2, h / 2, w * 0.35, w / 2, h / 2, w * 0.72);
  vg.addColorStop(0, 'rgba(90,50,20,0)');
  vg.addColorStop(1, 'rgba(90,50,20,0.35)');
  g.fillStyle = vg;
  g.fillRect(0, 0, w, h);
}
