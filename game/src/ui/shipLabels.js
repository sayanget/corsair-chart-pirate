// Labels over every sail in sight. A hostile ship gets a flag-coloured "ENEMY SAIL" plate ("ON THE
// HORIZON" while she is far off), a peaceful one her company's name, a beaten one "STRUCK — BOARD
// HER". Under it: her name, class, guns and range, her hull bar, and a gold BOUNTY badge on the
// Brethren's marked frigate. They float above the mastheads, fade with distance and dim when an
// island stands between the lens and the ship.
import { dist } from '../core/mathUtil.js';
import { FACTIONS } from '../ships/shipClasses.js';
import { isBountyShip } from '../game/bounty.js';
import { visibleRange } from '../world/weather.js';

const LABEL_RANGE = 1300;
const HORIZON = 480;

export function createShipLabels(el) {
  const tags = new Map();
  return {
    draw(world, view) {
      const p = world.player;
      const live = new Set();
      // Rain and spray close the range at which a sail can be made out at all.
      const maxD = visibleRange(world, LABEL_RANGE);
      for (const ship of world.ships) {
        if (ship === p || !ship.alive) continue;
        const d = dist(p.x, p.z, ship.x, ship.z);
        if (d > maxD) continue;
        const pos = view.project(ship.x, ship.klass.length * 1.45 + 8, ship.z);
        if (!pos || pos.x < -100 || pos.x > window.innerWidth + 100 || pos.y < 0) continue;
        live.add(ship.id);
        let tag = tags.get(ship.id);
        if (!tag) {
          tag = document.createElement('div');
          el.appendChild(tag);
          tags.set(ship.id, tag);
        }
        const plate = ship.sinking > 0 ? 'GOING DOWN'
          : ship.struck ? 'STRUCK — BOARD HER'
            : ship.hostile ? (d > HORIZON ? 'ENEMY SAIL ON THE HORIZON' : 'ENEMY SAIL') : FACTIONS[ship.faction].name;
        const bounty = isBountyShip(world, ship) ? `<div class="bounty">BOUNTY ${world.bounty.reward.toLocaleString('en-US')} g</div>` : '';
        const html = `${bounty}<div class="ho">${plate}</div><div class="nm">${ship.name}</div>`
          + `<div class="cl">${ship.klass.label} · ${ship.guns * 2} guns · ${Math.round(d)} yd</div>`
          + `<div class="hp"><i style="width:${Math.round((ship.hull / ship.hullMax) * 100)}%"></i></div><div class="pin"></div>`;
        if (tag.dataset.html !== html) {
          tag.innerHTML = html;
          tag.dataset.html = html;
        }
        // Behind an island the tag is not painted over the hill at full strength: it shrinks and
        // dims until she comes out from behind the land (masthead and hull both hidden).
        const masked = view.occluded(ship.x, ship.klass.length * 1.1, ship.z) && view.occluded(ship.x, 3, ship.z);
        tag.className = `tag ${ship.faction}${ship.struck ? ' struck' : ''}${ship.hostile && !ship.struck ? ' enemy' : ''}${masked ? ' masked' : ''}`;
        // Keep the plate between the side panels (the pin may lean a little off the masthead).
        const half = tag.offsetWidth / 2;
        const compact = el.closest('#hud')?.classList.contains('compact');
        const sideL = compact ? 236 : 326;
        const sideR = compact ? 200 : 284;
        tag.style.left = `${Math.max(sideL + half, Math.min(window.innerWidth - sideR - half, pos.x)).toFixed(1)}px`;
        // Never under the banners across the top of the screen.
        tag.style.top = `${Math.max(compact ? 150 : 212, pos.y).toFixed(1)}px`;
        const fadeFrom = maxD - 400;
        const fade = d > fadeFrom ? Math.max(maxD < LABEL_RANGE ? 0 : 0.5, 1 - (d - fadeFrom) / 600) : 1;
        tag.style.opacity = String(masked ? fade * 0.4 : fade);
      }
      for (const [id, tag] of tags) {
        if (!live.has(id)) {
          tag.remove();
          tags.delete(id);
        }
      }
    },
  };
}
