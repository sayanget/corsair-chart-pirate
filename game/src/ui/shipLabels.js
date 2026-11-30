// Labels over every sail in sight: a "SAIL HO!" flag-coloured plate for a hostile ship (or the
// flag's name for a peaceful one, "STRUCK" for a beaten one), the ship's name, class and range,
// and her hull. They float above the mastheads and fade with distance.
import { dist } from '../core/mathUtil.js';
import { FACTIONS } from '../ships/shipClasses.js';

const LABEL_RANGE = 1300;

export function createShipLabels(el) {
  const tags = new Map();
  return {
    draw(world, view) {
      const p = world.player;
      const live = new Set();
      for (const ship of world.ships) {
        if (ship === p || !ship.alive) continue;
        const d = dist(p.x, p.z, ship.x, ship.z);
        if (d > LABEL_RANGE) continue;
        const pos = view.project(ship.x, ship.klass.length * 1.45 + 8, ship.z);
        if (!pos || pos.x < -100 || pos.x > window.innerWidth + 100 || pos.y < 0) continue;
        live.add(ship.id);
        let tag = tags.get(ship.id);
        if (!tag) {
          tag = document.createElement('div');
          el.appendChild(tag);
          tags.set(ship.id, tag);
        }
        const plate = ship.struck ? 'STRUCK — BOARD HER' : ship.hostile ? 'SAIL HO!' : FACTIONS[ship.faction].name;
        const html = `<div class="ho">${plate}</div><div class="nm">${ship.name}</div>`
          + `<div class="cl">${ship.klass.label} · ${FACTIONS[ship.faction].name} · ${Math.round(d)} yd</div>`
          + `<div class="hp"><i style="width:${Math.round((ship.hull / ship.hullMax) * 100)}%"></i></div><div class="pin"></div>`;
        if (tag.dataset.html !== html) {
          tag.innerHTML = html;
          tag.dataset.html = html;
        }
        tag.className = `tag ${ship.faction}${ship.struck ? ' struck' : ''}`;
        tag.style.left = `${pos.x.toFixed(1)}px`;
        tag.style.top = `${pos.y.toFixed(1)}px`;
        tag.style.opacity = d > 900 ? String(Math.max(0.4, 1 - (d - 900) / 600)) : '1';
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
