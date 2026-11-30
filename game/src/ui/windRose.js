// The wind rose: a brass compass card showing the Magpie's heading (crimson needle), the wind
// (a blue feathered arrow blowing across the card), the no-go cone where she would be in irons,
// and the best sailing angles as a green arc, with the point of sail and speed beside it.
import { compassName } from '../core/mathUtil.js';
import { windFrom, windStrength } from '../sailing/wind.js';
import { angleOffWind, pointOfSailName, sailEfficiency } from '../sailing/pointsOfSail.js';

const KNOTS = 0.55; // world units/s to the knots shown

export function createWindRose(canvas, textEl) {
  const g = canvas.getContext('2d');
  const W = canvas.width;
  const C = W / 2;
  const R = C - 6;
  let lastText = '';
  return {
    draw(world) {
      const p = world.player;
      const wind = world.wind;
      g.clearRect(0, 0, W, W);
      // Card.
      const card = g.createRadialGradient(C, C, 4, C, C, R);
      card.addColorStop(0, '#fbf1d8');
      card.addColorStop(1, '#e3c993');
      g.fillStyle = card;
      g.beginPath();
      g.arc(C, C, R, 0, Math.PI * 2);
      g.fill();
      g.lineWidth = 4;
      g.strokeStyle = '#b48a34';
      g.stroke();
      g.lineWidth = 1;
      g.strokeStyle = '#5a3a1e';
      g.beginPath();
      g.arc(C, C, R - 4, 0, Math.PI * 2);
      g.stroke();
      // Sailing quality around the card for every heading: red no-go, green fast.
      const from = windFrom(wind);
      for (let i = 0; i < 72; i += 1) {
        const a0 = (i / 72) * Math.PI * 2;
        const a1 = ((i + 1) / 72) * Math.PI * 2;
        const eff = sailEfficiency(angleOffWind(a0 + Math.PI / 72, wind), p.klass.pointing);
        g.strokeStyle = eff < 0.2 ? 'rgba(190,40,25,0.85)' : `rgba(${Math.round(200 - eff * 150)},${Math.round(120 + eff * 60)},60,${0.35 + eff * 0.5})`;
        g.lineWidth = 7;
        g.beginPath();
        g.arc(C, C, R - 11, a0 - Math.PI / 2, a1 - Math.PI / 2);
        g.stroke();
      }
      // Cardinal letters and ticks.
      g.fillStyle = '#3a2414';
      g.font = 'bold 15px Georgia, serif';
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      ['N', 'E', 'S', 'W'].forEach((l, i) => {
        const a = (i * Math.PI) / 2;
        g.fillStyle = i === 0 ? '#a3261c' : '#3a2414';
        g.fillText(l, C + Math.sin(a) * (R - 27), C - Math.cos(a) * (R - 27));
      });
      // Star points.
      for (let i = 0; i < 8; i += 1) {
        const a = (i * Math.PI) / 4;
        const len = i % 2 ? R * 0.34 : R * 0.5;
        g.fillStyle = i % 2 ? 'rgba(120,80,40,0.35)' : 'rgba(90,58,30,0.45)';
        g.beginPath();
        g.moveTo(C + Math.sin(a) * len, C - Math.cos(a) * len);
        g.lineTo(C + Math.sin(a + 0.4) * 9, C - Math.cos(a + 0.4) * 9);
        g.lineTo(C + Math.sin(a - 0.4) * 9, C - Math.cos(a - 0.4) * 9);
        g.fill();
      }
      // Wind arrow: comes in from the wind's side, points the way it blows.
      g.save();
      g.translate(C, C);
      g.rotate(wind.dir);
      g.strokeStyle = '#1f5f86';
      g.fillStyle = '#1f5f86';
      g.lineWidth = 4;
      g.beginPath();
      g.moveTo(0, R * 0.72);
      g.lineTo(0, -R * 0.45);
      g.stroke();
      g.beginPath();
      g.moveTo(0, -R * 0.66);
      g.lineTo(10, -R * 0.4);
      g.lineTo(-10, -R * 0.4);
      g.closePath();
      g.fill();
      g.lineWidth = 3;
      const feathers = Math.min(4, Math.round(windStrength(wind) / 6));
      for (let k = 0; k < feathers; k += 1) {
        const y = R * 0.7 - k * 8;
        g.beginPath();
        g.moveTo(0, y);
        g.lineTo(-11, y + 9);
        g.stroke();
      }
      g.restore();
      // Heading needle.
      g.save();
      g.translate(C, C);
      g.rotate(p.heading);
      g.fillStyle = '#b8231a';
      g.strokeStyle = '#3a120e';
      g.lineWidth = 1.5;
      g.beginPath();
      g.moveTo(0, -R * 0.82);
      g.lineTo(8, 0);
      g.lineTo(0, R * 0.25);
      g.lineTo(-8, 0);
      g.closePath();
      g.fill();
      g.stroke();
      g.restore();
      g.fillStyle = '#c79b3e';
      g.beginPath();
      g.arc(C, C, 6, 0, Math.PI * 2);
      g.fill();
      g.stroke();

      const off = angleOffWind(p.heading, wind);
      const eff = sailEfficiency(off, p.klass.pointing);
      const text = `<div class="big">${(p.speed * KNOTS).toFixed(1)} kn</div>`
        + `<div>Heading <b>${compassName(p.heading)}</b></div>`
        + `<div>Wind ${windStrength(wind).toFixed(0)} kn from <b>${compassName(from)}</b></div>`
        + `<div><b>${pointOfSailName(off, p.klass.pointing)}</b> ${Math.round(eff * 100)}%</div>`;
      if (text !== lastText) {
        textEl.innerHTML = text;
        lastText = text;
      }
    },
  };
}

export { KNOTS };
