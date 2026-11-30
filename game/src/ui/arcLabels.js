// Words on the water for the cannon arc of the battery being aimed: a plate at the fan's far edge
// ("STARBOARD CANNON ARC", range, guns, shot and READY or the reload countdown) and range marks at
// the dashed rings along its leading edge, so the arc reads as a gunnery chart, not a glow. The
// plate warns when land masks the arc and dims when a hill hides the fan from view.
import { reloadSeconds } from '../combat/broadside.js';
import { SHOT_TYPES } from '../ships/shipClasses.js';

const RINGS = [0.25, 0.5];

export function createArcLabels(el) {
  const plate = document.createElement('div');
  plate.className = 'arc-tag';
  el.appendChild(plate);
  const ticks = RINGS.map(() => {
    const t = document.createElement('div');
    t.className = 'arc-tick';
    el.appendChild(t);
    return t;
  });
  let last = '';
  const hide = () => {
    plate.style.display = 'none';
    for (const t of ticks) t.style.display = 'none';
  };
  return {
    /** `aim` is the aim solution ({ side, arcs }) or null to hide. */
    draw(world, view, aim) {
      if (!aim || !aim.arcs?.[aim.side]) return hide();
      const p = world.player;
      const a = aim.arcs[aim.side];
      const W = window.innerWidth;
      const compact = el.closest('#hud')?.classList.contains('compact');
      const L = compact ? 236 : 320;
      const Rm = compact ? 200 : 300;
      const H = window.innerHeight;
      const along = (b, r) => view.project(a.x + Math.sin(b) * r, 1, a.z - Math.cos(b) * r);
      // The plate hangs under the far corner nearest the camera, clear of the fan's middle where
      // the target usually is; the range marks run along that same edge.
      const corners = [1, -1].map((k) => ({ k, pos: along(a.bearing + k * a.half, a.far) })).filter((c) => c.pos);
      const corner = corners.sort((u, v) => v.pos.y - u.pos.y)[0];
      if (!corner || corner.pos.y < 60 || corner.pos.y > H - 120) plate.style.display = 'none';
      else {
        const ready = a.progress >= 1;
        const left = p.reload[aim.side];
        const html = `<b>${aim.side === 'port' ? '◀ PORT' : 'STARBOARD ▶'} CANNON ARC</b>`
          + `<span>range ${Math.round(a.far)} yd · ${p.guns} guns · ${SHOT_TYPES[p.shot].label}</span>`
          + ((a.blocked ?? 0) > 0.2 ? '<span class="land">land in the line of fire</span>' : '')
          + `<span class="${ready ? 'rdy' : 'rel'}">${ready ? `READY — fire ${aim.side === 'port' ? 'Q' : 'E'}` : `reloading ${left.toFixed(1)} of ${reloadSeconds(p).toFixed(1)} s`}</span>`;
        if (html !== last) {
          plate.innerHTML = html;
          last = html;
        }
        // Masked: land fills most of the arc, or a hill hides the fan from the lens.
        const mid = along(a.bearing, (a.near + a.far) / 2);
        const masked = (a.blocked ?? 0) > 0.5 || (mid && view.occluded(a.x + Math.sin(a.bearing) * (a.near + a.far) / 2, 1, a.z - Math.cos(a.bearing) * (a.near + a.far) / 2));
        plate.className = `arc-tag${ready ? ' ready' : ''}${masked ? ' masked' : ''}`;
        plate.style.display = 'block';
        // Keep the plate clear of the side panels.
        plate.style.left = `${Math.max(L + 150, Math.min(W - Rm - 30, corner.pos.x)).toFixed(1)}px`;
        plate.style.top = `${corner.pos.y.toFixed(1)}px`;
      }
      // Range marks on the plate's edge, short of it (any that would sit under the plate hide).
      const sign = corner ? corner.k : 1;
      const box = plate.style.display === 'none' ? null : plate.getBoundingClientRect();
      RINGS.forEach((k, i) => {
        const r = a.near + (a.far - a.near) * k;
        const pos = along(a.bearing + sign * a.half * 1.1, r);
        const t = ticks[i];
        if (!pos || pos.x < L || pos.x > W - Rm || pos.y < 40 || pos.y > H - 40) {
          t.style.display = 'none';
          return;
        }
        if (box && pos.x > box.left - 40 && pos.x < box.right + 40 && pos.y > box.top - 14 && pos.y < box.bottom + 14) {
          t.style.display = 'none';
          return;
        }
        t.textContent = `${Math.round(r)} yd`;
        t.style.display = 'block';
        t.style.left = `${pos.x.toFixed(1)}px`;
        t.style.top = `${pos.y.toFixed(1)}px`;
      });
    },
  };
}
