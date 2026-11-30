// The bottom bar: the port and starboard batteries with their reload gauges (gold when ready),
// and between them hull, canvas and the sail setting from furled to full.
import { arcRange } from '../combat/cannonArc.js';

const pct = (v) => `${Math.max(0, Math.min(100, v * 100)).toFixed(0)}%`;
const SETS = ['Furled', 'Reefed', 'Full Sail'];

export function createShipStatusBar(el) {
  let last = '';
  const gun = (p, side, arrow) => {
    const left = p.reload[side];
    const ready = left <= 0;
    const frac = ready ? 1 : 1 - left / p.reloadTime[side];
    return `<div class="gun ${ready ? 'ready' : ''}">${side === 'port' ? `${arrow} Port` : `Starboard ${arrow}`}
      <div class="gauge"><i style="width:${pct(frac)}"></i></div>
      <div class="lbl">${ready ? `READY · ${p.guns} guns · ${Math.round(arcRange(p))} yd` : `reloading ${left.toFixed(1)} s`} · ${side === 'port' ? 'Q' : 'E'}</div></div>`;
  };
  return {
    draw(world) {
      const p = world.player;
      const html = `${gun(p, 'port', '◀')}
        <div class="mid">
          <div class="lab"><span>Hull</span><span>${Math.ceil(p.hull)} / ${p.hullMax}</span></div>
          <div class="bar hull"><i style="width:${pct(p.hull / p.hullMax)}"></i></div>
          <div class="lab"><span>Canvas</span><span>${Math.ceil(p.sails)} / ${p.sailsMax}</span></div>
          <div class="bar sails"><i style="width:${pct(p.sails / p.sailsMax)}"></i></div>
          <div class="sailset">${SETS.map((s, i) => `<span class="${p.sail === i ? 'on' : ''}">${s}</span>`).join('')}</div>
        </div>
        ${gun(p, 'starboard', '▶')}`;
      if (html !== last) {
        el.innerHTML = html;
        last = html;
      }
    },
  };
}
