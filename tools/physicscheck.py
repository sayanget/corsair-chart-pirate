# Physics/visual check near the coast: opens a real voyage (?start=1) and stages the cases where
# land used to break the picture, using the game's own camera unless a pose is given:
#   1. the Magpie 25 yd off a coast, heading straight out to sea (camera astern over the island),
#      at four bearings round the island, then zoomed in;
#   2. a broadside fired straight into a hillside (balls must burst in dust, not splash inside it);
#   3. bow driven into the coast under full sail (side and top views; the bow must stay off the beach);
#   4. an enemy hidden behind an island (her tag must dim).
# Images go to the folder given (default /tmp/physcheck); numbers and console errors are printed.
import sys, os, threading, http.server, functools, math
from playwright.sync_api import sync_playwright

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = sys.argv[1] if len(sys.argv) > 1 else '/tmp/physcheck'
os.makedirs(OUT, exist_ok=True)

class Q(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a):
        pass

srv = http.server.ThreadingHTTPServer(('127.0.0.1', 8772), functools.partial(Q, directory=os.path.join(ROOT, 'game')))
threading.Thread(target=srv.serve_forever, daemon=True).start()
errors = []

SETUP = """() => {
  const c = window.__corsair, v = c.view;
  v.__realUpdate = v.rig.update;
  v.rig.update = (...a) => { const q = window.__camPose; if (!q) return v.__realUpdate(...a);
    v.camera.position.set(q[0], q[1], q[2]); v.camera.lookAt(q[3], q[4], q[5]); };
  window.__count = { landHit: 0, splash: 0, hit: 0 };
  for (const k of Object.keys(window.__count)) c.world.events.on(k, () => { window.__count[k] += 1; });
}"""

# Place the player d yd off island i's coast on bearing a (from the island), heading `turn` relative to straight out.
PLACE = """([i, a, d, turn, speed, sail]) => {
  const c = window.__corsair, w = c.world, p = w.player, s = w.isles[i];
  const k = (b) => { let r = s.r; for (const l of s.lobes) r += s.r * l.a * Math.sin(l.k * b + l.p); return r; };
  const rr = k(a) + d + p.klass.beam * 0.5;
  p.x = s.x + Math.sin(a) * rr; p.z = s.z - Math.cos(a) * rr;
  p.heading = a + turn; p.speed = speed; p.sail = sail; p.sailSet = sail;
  for (const o of w.ships) if (o !== p && Math.hypot(o.x - p.x, o.z - p.z) < 700) { o.x += 3000; o.alive = o.alive; }
  c.view.rig.snap = true; c.view.rig.orbit = 0; window.__camPose = null;
}"""

def shot(pg, name, wait=1500):
    pg.wait_for_timeout(wait)
    pg.screenshot(path=os.path.join(OUT, name), type='jpeg', quality=78)
    print('shot', name)

def isle(pg, i):
    return pg.evaluate(f"() => {{ const s = window.__corsair.world.isles[{i}]; return {{ x: s.x, z: s.z, r: s.r, h: s.height }}; }}")

with sync_playwright() as p:
    b = p.chromium.launch(channel='chrome', args=['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'])
    pg = b.new_page(viewport={'width': 1280, 'height': 800})
    pg.on('console', lambda m: errors.append(m.text) if m.type == 'error' else None)
    pg.on('pageerror', lambda e: errors.append(str(e)))
    pg.goto('http://127.0.0.1:8772/index.html?seed=1&start=1')
    pg.wait_for_timeout(3000)
    pg.evaluate(SETUP)
    only = os.environ.get('ONLY', '')
    I = 2  # Cindercove, the tall volcano
    if not only or '1' in only:
        for k in range(4):
            pg.evaluate(PLACE, [I, k * math.pi / 2 + 0.4, 25, 0, 0, 0])
            shot(pg, f'1-astern-over-isle-b{k * 90}.jpg')
        pg.evaluate("() => { window.__corsair.view.rig.zoom = 0.55; }")
        pg.evaluate(PLACE, [I, 0.4 + math.pi, 25, 0.3, 0, 0])
        shot(pg, '1-zoomed-in.jpg')
        pg.evaluate("() => { window.__corsair.view.rig.zoom = 1; }")
    if not only or '2' in only:
        # Beam-on 70 yd off, starboard side to the island; fire the starboard battery at the hill.
        pg.evaluate(PLACE, [I, 1.2, 70, math.pi / 2, 0, 0])
        pg.wait_for_timeout(800)
        pg.evaluate("""() => { const c = window.__corsair, w = c.world, p = w.player, s = w.isles[2];
          p.reload.starboard = 0; window.__count.landHit = 0; window.__count.splash = 0;
          c.world.events.emit; c.fire ? c.fire('starboard', s.x, s.z) : null; }""")
        pg.keyboard.press('e')
        shot(pg, '2-broadside-into-isle-a.jpg', 1400)
        shot(pg, '2-broadside-into-isle-b.jpg', 1200)
        print('balls into hill:', pg.evaluate('() => window.__count'))
    if not only or '3' in only:
        pg.evaluate(PLACE, [I, 2.4, 40, math.pi, 24, 2])
        pg.evaluate("() => { window.__drive = setInterval(() => { const p = window.__corsair.world.player; p.speed = 24; }, 50); }")
        pg.wait_for_timeout(5000)
        pg.evaluate("() => clearInterval(window.__drive)")
        st = pg.evaluate("""() => { const w = window.__corsair.world, p = w.player, s = w.isles[2];
          const k = (b) => { let r = s.r; for (const l of s.lobes) r += s.r * l.a * Math.sin(l.k * b + l.p); return r; };
          const L = p.klass.length / 2, bx = p.x + Math.sin(p.heading) * L, bz = p.z - Math.cos(p.heading) * L;
          const a = Math.atan2(bx - s.x, -(bz - s.z));
          return { bowClear: Math.hypot(bx - s.x, bz - s.z) - k(a), speed: p.speed, hull: p.hull }; }""")
        print('bow into coast:', st)
        s = isle(pg, I)
        px, pz = pg.evaluate('() => [window.__corsair.world.player.x, window.__corsair.world.player.z]')
        a = math.atan2(px - s['x'], -(pz - s['z'])) + 0.9
        pg.evaluate(f"() => {{ window.__camPose = [{px + math.sin(a) * 85}, 12, {pz - math.cos(a) * 85}, {px}, 5, {pz}]; }}")
        shot(pg, '3-bow-ashore-side.jpg', 900)
        pg.evaluate(f"() => {{ window.__camPose = [{px + 1}, 160, {pz + 1}, {px}, 0, {pz}]; }}")
        shot(pg, '3-bow-ashore-top.jpg', 900)
        pg.evaluate("() => { window.__camPose = null; }")
    if not only or '4' in only:
        # An enemy straight across the island from us: her tag must dim, not shout over the hill.
        pg.evaluate(PLACE, [I, 0.9, 60, math.pi, 0, 0])
        pg.evaluate("""() => { const w = window.__corsair.world, p = w.player, s = w.isles[2];
          const e = w.ships.find((o) => o !== p && o.alive && o.hostile) || w.ships.find((o) => o !== p && o.alive);
          e.hostile = true;
          const a = Math.atan2(p.x - s.x, -(p.z - s.z)) + Math.PI;
          e.x = s.x + Math.sin(a) * (s.r * 1.3 + 30); e.z = s.z - Math.cos(a) * (s.r * 1.3 + 30); e.speed = 0; e.seen = true; }""")
        shot(pg, '4-enemy-behind-isle.jpg', 2500)
        print('tags:', pg.evaluate("() => [...document.querySelectorAll('#labels .tag')].map((t) => t.className + ' ' + t.style.opacity)"))
    if not only or '5' in only:
        # Force the lens behind the hill (as a mid-turn camera might be): the see-through pass must show her.
        pg.evaluate(PLACE, [I, 0.4, 30, 0, 0, 0])
        s = isle(pg, I)
        px, pz = pg.evaluate('() => [window.__corsair.world.player.x, window.__corsair.world.player.z]')
        dx, dz = px - s['x'], pz - s['z']
        pg.evaluate(f"() => {{ window.__camPose = [{s['x'] - dx * 0.9}, {s['h'] * 0.75}, {s['z'] - dz * 0.9}, {px}, 6, {pz}]; }}")
        shot(pg, '5-ghost-through-hill.jpg', 1500)
        pg.evaluate("() => { window.__camPose = null; }")
    b.close()
print('console errors:', errors if errors else 'none')
