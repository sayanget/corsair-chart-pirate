// WIND & POINT OF SAIL: a north-up brass card with the wind blowing across it, the points of sail
// painted as sectors around the Magpie (the red NO-GO wedge where she would be in irons, then
// close-hauled, beam reach, broad reach and running), and her speed polar: the inked curve whose
// distance from the centre is the share of the wind's drive she gets on that heading. Her heading
// is the crimson needle that reaches out to the curve, with its percentage on the dot. Beside the
// card: speed, heading, wind and the point of sail in words and numbers.
import { compassName } from '../core/mathUtil.js';
import { windFrom, windStrength } from '../sailing/wind.js';
import { angleOffWind, pointOfSailName, sailEfficiency } from '../sailing/pointsOfSail.js';
import { effectivePointing } from '../economy/officers.js';
import { weatherLabel } from '../world/weather.js';

const KNOTS = 0.55; // world units/s to the knots shown
const DEG = Math.PI / 180;

/** The sectors by angle off the wind (degrees), with their colours on the card. */
function sectors(pointing) {
  const noGo = 50 - 12 * pointing;
  return [
    { from: 0, to: noGo, name: 'NO-GO', fill: 'rgba(196,40,24,0.55)' },
    { from: noGo, to: 70, name: 'CLOSE', fill: 'rgba(222,160,40,0.38)' },
    { from: 70, to: 105, name: 'BEAM', fill: 'rgba(120,180,70,0.40)' },
    { from: 105, to: 155, name: 'BROAD', fill: 'rgba(60,150,80,0.48)' },
    { from: 155, to: 180, name: 'RUN', fill: 'rgba(70,140,170,0.42)' },
  ];
}

export function createWindRose(canvas, textEl) {
  const g = canvas.getContext('2d');
  const W = canvas.width;
  const C = W / 2;
  const R = C - 8;
  let lastText = '';
  // Screen direction of a compass bearing on the north-up card.
  const at = (b, r) => [C + Math.sin(b) * r, C - Math.cos(b) * r];

  return {
    draw(world) {
      const p = world.player;
      const wind = world.wind;
      const from = windFrom(wind);
      const pointing = effectivePointing(p);
      g.clearRect(0, 0, W, W);

      // Card.
      const card = g.createRadialGradient(C, C, 4, C, C, R);
      card.addColorStop(0, '#fbf3dc');
      card.addColorStop(1, '#e6cd98');
      g.fillStyle = card;
      g.beginPath();
      g.arc(C, C, R, 0, Math.PI * 2);
      g.fill();

      // Point-of-sail sectors on both tacks, measured from where the wind comes from.
      const RS = R * 0.86;
      for (const s of sectors(pointing)) {
        for (const side of [1, -1]) {
          const a0 = from + side * s.from * DEG;
          const a1 = from + side * s.to * DEG;
          g.fillStyle = s.fill;
          g.beginPath();
          g.moveTo(C, C);
          g.arc(C, C, RS, Math.min(a0, a1) - Math.PI / 2, Math.max(a0, a1) - Math.PI / 2);
          g.closePath();
          g.fill();
        }
      }
      // Sector borders.
      g.strokeStyle = 'rgba(70,40,20,0.45)';
      g.lineWidth = 2;
      for (const s of sectors(pointing)) {
        for (const side of [1, -1]) {
          const [x, y] = at(from + side * s.to * DEG, RS);
          g.beginPath();
          g.moveTo(C, C);
          g.lineTo(x, y);
          g.stroke();
        }
      }

      // The speed polar: radius = share of the wind's drive on each heading.
      g.beginPath();
      for (let i = 0; i <= 144; i += 1) {
        const b = (i / 144) * Math.PI * 2;
        const eff = sailEfficiency(angleOffWind(b, wind), pointing);
        const [x, y] = at(b, RS * (0.08 + 0.92 * eff));
        if (i === 0) g.moveTo(x, y);
        else g.lineTo(x, y);
      }
      g.closePath();
      g.fillStyle = 'rgba(255,250,235,0.45)';
      g.fill();
      g.lineWidth = 4;
      g.strokeStyle = '#3a2414';
      g.stroke();

      // Rim, ticks and cardinal points.
      g.lineWidth = 7;
      g.strokeStyle = '#b48a34';
      g.beginPath();
      g.arc(C, C, R, 0, Math.PI * 2);
      g.stroke();
      g.lineWidth = 2;
      g.strokeStyle = '#5a3a1e';
      g.beginPath();
      g.arc(C, C, R - 5, 0, Math.PI * 2);
      g.stroke();
      for (let i = 0; i < 32; i += 1) {
        const [x0, y0] = at((i / 32) * Math.PI * 2, R - 5);
        const [x1, y1] = at((i / 32) * Math.PI * 2, R - (i % 4 ? 11 : 17));
        g.beginPath();
        g.moveTo(x0, y0);
        g.lineTo(x1, y1);
        g.stroke();
      }
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.font = 'bold 26px Georgia, serif';
      ['N', 'E', 'S', 'W'].forEach((l, i) => {
        const [x, y] = at((i * Math.PI) / 2, R - 30);
        g.fillStyle = i === 0 ? '#a3261c' : '#3a2414';
        g.fillText(l, x, y);
      });

      // Sector names on the tack she is on (the other side mirrors it).
      const tack = Math.sin(p.heading - from) >= 0 ? 1 : -1;
      g.font = 'bold 19px Georgia, serif';
      for (const s of sectors(pointing)) {
        const mid = s.name === 'NO-GO' ? 0 : s.name === 'RUN' ? 180 : (s.from + s.to) / 2;
        const [x, y] = at(from + tack * mid * DEG, RS * (s.name === 'NO-GO' ? 0.62 : 0.82));
        g.lineWidth = 4;
        g.strokeStyle = 'rgba(251,243,220,0.9)';
        g.strokeText(s.name, x, y);
        g.fillStyle = s.name === 'NO-GO' ? '#9c1a10' : '#2a1a0c';
        g.fillText(s.name, x, y);
      }

      // Wind: a blue feathered arrow blowing in from the windward rim toward the centre.
      g.save();
      g.translate(C, C);
      g.rotate(wind.dir);
      g.strokeStyle = '#1f5f86';
      g.fillStyle = '#1f5f86';
      g.lineWidth = 6;
      g.beginPath();
      g.moveTo(0, R * 0.98);
      g.lineTo(0, R * 0.42);
      g.stroke();
      g.beginPath();
      g.moveTo(0, R * 0.3);
      g.lineTo(13, R * 0.48);
      g.lineTo(-13, R * 0.48);
      g.closePath();
      g.fill();
      g.lineWidth = 4;
      const feathers = Math.min(4, Math.max(1, Math.round(windStrength(wind) / 6)));
      for (let k = 0; k < feathers; k += 1) {
        const y = R * 0.95 - k * 13;
        g.beginPath();
        g.moveTo(0, y);
        g.lineTo(-17, y + 14);
        g.stroke();
      }
      g.restore();

      // Heading: needle out to the polar curve, a dot and the percentage there.
      const off = angleOffWind(p.heading, wind);
      const eff = sailEfficiency(off, pointing);
      const reach = RS * (0.08 + 0.92 * eff);
      const [hx, hy] = at(p.heading, reach);
      g.strokeStyle = '#b8231a';
      g.lineWidth = 6;
      g.beginPath();
      g.moveTo(C, C);
      g.lineTo(hx, hy);
      g.stroke();
      // A little hull at the centre, pointing her way.
      g.save();
      g.translate(C, C);
      g.rotate(p.heading);
      g.fillStyle = '#7a4a22';
      g.strokeStyle = '#2a170a';
      g.lineWidth = 2;
      g.beginPath();
      g.moveTo(0, -22);
      g.quadraticCurveTo(10, -6, 7, 16);
      g.lineTo(-7, 16);
      g.quadraticCurveTo(-10, -6, 0, -22);
      g.fill();
      g.stroke();
      g.restore();
      g.fillStyle = '#b8231a';
      g.strokeStyle = '#fff6e0';
      g.lineWidth = 3;
      g.beginPath();
      g.arc(hx, hy, 9, 0, Math.PI * 2);
      g.fill();
      g.stroke();
      const label = `${Math.round(eff * 100)}%`;
      g.font = 'bold 24px Georgia, serif';
      // The percentage rides beside the needle, halfway out, on the side away from the wind.
      const side = Math.sin(p.heading - from) >= 0 ? 1 : -1;
      const [nx, ny] = at(p.heading, reach * 0.55);
      const lx = nx + Math.cos(p.heading) * 30 * side;
      const ly = ny + Math.sin(p.heading) * 30 * side;
      g.lineWidth = 5;
      g.strokeStyle = '#fff6e0';
      g.strokeText(label, lx, ly);
      g.fillStyle = '#8e1b12';
      g.fillText(label, lx, ly);

      const noGo = Math.round(50 - 12 * pointing);
      const text = `<div class="big">${(p.speed * KNOTS).toFixed(1)} kn</div>`
        + `<div class="pos">${pointOfSailName(off, pointing)}</div>`
        + `<div><b>${Math.round(eff * 100)}%</b> of the wind's drive</div>`
        + `<div class="bar windbar"><i style="width:${Math.round(eff * 100)}%"></i></div>`
        + `<div>Heading <b>${compassName(p.heading)}</b> · ${Math.round(off / DEG)}° off</div>`
        + `<div>Wind <b>${windStrength(wind).toFixed(0)} kn</b> from <b>${compassName(from)}</b></div>`
        + `<div class="muted">No-go inside ${noGo}° · Sky: ${weatherLabel(world.weather)}</div>`;
      if (text !== lastText) {
        textEl.innerHTML = text;
        lastText = text;
      }
    },
  };
}

export { KNOTS };
