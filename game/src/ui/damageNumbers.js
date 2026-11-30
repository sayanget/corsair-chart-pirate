// Floating damage numbers: every ball that strikes adds to a tally over the ship it hit ("−12 HULL",
// "−3 CREW", "−6 SAILS") that rises and fades over two seconds. Hits landing within a moment of each
// other on the same ship add up, so a broadside reads as one heavy blow. Timed on the world clock.
const LIFE = 2.4;
const MERGE = 0.9;

export function createDamageNumbers(el, world) {
  const live = [];
  world.events.on('hit', ({ ship, dealt }) => {
    if (!dealt) return;
    let f = live.find((x) => x.ship === ship && world.time - x.t0 < MERGE);
    if (!f) {
      f = { ship, t0: world.time, hull: 0, crew: 0, sails: 0, el: document.createElement('div') };
      f.el.className = `dmg${ship === world.player ? ' ours' : ''}`;
      el.appendChild(f.el);
      live.push(f);
    }
    f.hull += dealt.hull;
    f.crew += dealt.crew;
    f.sails += dealt.sails;
    f.html = null;
  });
  return {
    draw(view) {
      for (let i = live.length - 1; i >= 0; i -= 1) {
        const f = live[i];
        const age = world.time - f.t0;
        if (age > LIFE || age < 0) {
          f.el.remove();
          live.splice(i, 1);
          continue;
        }
        const s = f.ship;
        const pos = view.project(s.x, s.klass.length * 0.75 + age * 5, s.z);
        if (!pos) {
          f.el.style.display = 'none';
          continue;
        }
        if (!f.html) {
          const parts = [];
          if (f.hull >= 0.5) parts.push(`<b class="h">−${Math.round(f.hull)} HULL</b>`);
          if (f.crew >= 1) parts.push(`<b class="c">−${Math.round(f.crew)} CREW</b>`);
          if (f.sails >= 0.5) parts.push(`<b class="s">−${Math.round(f.sails)} SAILS</b>`);
          f.html = parts.join('');
          f.el.innerHTML = f.html;
        }
        f.el.style.display = 'block';
        f.el.style.left = `${pos.x.toFixed(1)}px`;
        f.el.style.top = `${pos.y.toFixed(1)}px`;
        f.el.style.opacity = String(Math.min(1, (LIFE - age) / 0.6));
        f.el.style.transform = `translate(-50%, -100%) scale(${(1 + Math.max(0, 0.25 - age) * 1.6).toFixed(3)})`;
      }
    },
  };
}
