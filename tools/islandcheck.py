# Island solidity check: opens a real voyage, takes over the camera and photographs islands from
# all round (high, mid, low at the waterline, close on the port houses, over the summit), then
# turns the player's ship 180 degrees under the game's own camera and shoots again. Images go to
# the folder given (default /tmp/islandcheck); console errors are reported at the end.
import sys, os, threading, http.server, functools, math
from playwright.sync_api import sync_playwright

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = sys.argv[1] if len(sys.argv) > 1 else '/tmp/islandcheck'
os.makedirs(OUT, exist_ok=True)

class Q(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a):
        pass

srv = http.server.ThreadingHTTPServer(('127.0.0.1', 8771), functools.partial(Q, directory=os.path.join(ROOT, 'game')))
threading.Thread(target=srv.serve_forever, daemon=True).start()
errors = []

HOOK = """() => {
  const v = window.__corsair.view;
  v.__realUpdate = v.rig.update; v.__realPlace = v.rig.place;
  const pose = () => { const c = window.__camPose; if (!c) return false;
    v.camera.position.set(c[0], c[1], c[2]); v.camera.lookAt(c[3], c[4], c[5]); return true; };
  v.rig.update = (...a) => { if (!pose()) v.__realUpdate(...a); };
  v.rig.place = (...a) => { if (!pose()) v.__realPlace(...a); };
}"""

def isle(pg, i):
    return pg.evaluate(f"() => {{ const s = window.__corsair.world.isles[{i}]; return {{ name: s.name, x: s.x, z: s.z, r: s.r, h: s.height, port: s.port }}; }}")

def shoot(pg, name, pose):
    pg.evaluate(f"() => {{ window.__camPose = {list(pose)}; }}")
    pg.wait_for_timeout(500)
    pg.screenshot(path=os.path.join(OUT, name), type='jpeg', quality=80)
    print('shot', name)

with sync_playwright() as p:
    b = p.chromium.launch(channel='chrome', args=['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'])
    pg = b.new_page(viewport={'width': 1280, 'height': 800})
    pg.on('console', lambda m: errors.append(m.text) if m.type == 'error' and 'Failed to load resource' not in m.text else None)
    pg.on('pageerror', lambda e: errors.append(str(e)))
    pg.goto('http://127.0.0.1:8771/index.html?seed=1&start=1')
    pg.wait_for_timeout(3000)
    pg.on('response', lambda r: errors.append(f'404 {r.url}') if r.status == 404 and not r.url.endswith('favicon.ico') else None)
    pg.evaluate(HOOK)
    # The HUD is hidden while the camera is ours, so the terrain is unobstructed.
    pg.add_style_tag(content='body.islandcheck > *:not(#sea) { display: none !important; }')
    pg.evaluate("() => document.body.classList.add('islandcheck')")
    n = 0
    for idx in (0, 2):  # Saltmarrow (start port) and Cindercove (the volcano)
        s = isle(pg, idx)
        cx, cz, r, h = s['x'], s['z'], s['r'], s['h']
        for k in range(6):  # all round, alternating mid and low-at-the-waterline
            a = k / 6 * math.tau
            low = k % 2 == 1
            d = r + (110 if low else 230)
            y = 3 if low else 70
            n += 1
            shoot(pg, f'{n:02d}-{s["name"].split()[0].lower()}-az{k * 60}-{"low" if low else "mid"}.jpg',
                  (cx + math.sin(a) * d, y, cz - math.cos(a) * d, cx, h * 0.35, cz))
        # Over the summit, looking down the far slope (any inside-out faces would show here).
        n += 1
        shoot(pg, f'{n:02d}-{s["name"].split()[0].lower()}-summit.jpg', (cx - r * 0.2, h + 60, cz + r * 0.2, cx + r * 0.6, 0, cz - r * 0.6))
        if s['port']:
            pa = s['port'] and math.atan2(s['port']['x'] - cx, -(s['port']['z'] - cz))
            for side, off in (('left', -0.5), ('right', 0.5)):
                a = pa + off
                d = r + 70
                n += 1
                shoot(pg, f'{n:02d}-{s["name"].split()[0].lower()}-houses-{side}.jpg',
                      (cx + math.sin(a) * d, 14, cz - math.cos(a) * d, cx + math.sin(pa) * r * 0.7, 10, cz - math.cos(pa) * r * 0.7))
    # Hand the camera back and turn the player's ship 180 degrees with the helm.
    pg.evaluate("() => { window.__camPose = null; document.body.classList.remove('islandcheck'); }")
    # Put her 160 yd off Cindercove's coast, beam-on to the island, so the turn sweeps the camera past it.
    pg.evaluate("""() => { const w = window.__corsair.world, p = w.player, s = w.isles[2];
      const a = Math.atan2(p.x - s.x, -(p.z - s.z)) + Math.PI; const d = s.r + 160;
      p.x = s.x + Math.sin(a) * d; p.z = s.z - Math.cos(a) * d; p.heading = a + Math.PI / 2; p.speed = 2; }""")
    pg.keyboard.press('s'); pg.wait_for_timeout(1500)
    h0 = pg.evaluate('() => window.__corsair.world.player.heading')
    n += 1; pg.screenshot(path=os.path.join(OUT, f'{n:02d}-play-before-turn.jpg'), type='jpeg', quality=80)
    pg.keyboard.down('d'); mid = False
    for _ in range(60):
        pg.wait_for_timeout(500)
        h = pg.evaluate('() => window.__corsair.world.player.heading')
        turned = abs((h - h0 + math.pi) % math.tau - math.pi)
        if turned > 1.5 and not mid:
            mid = True; n += 1; pg.screenshot(path=os.path.join(OUT, f'{n:02d}-play-mid-turn.jpg'), type='jpeg', quality=80)
        if turned > 3.0:
            break
    pg.keyboard.up('d')
    pg.wait_for_timeout(1500)
    print('turned by', round(turned, 2), 'rad')
    n += 1; pg.screenshot(path=os.path.join(OUT, f'{n:02d}-play-after-180.jpg'), type='jpeg', quality=80)
    b.close()
srv.shutdown()
print('ERRORS:', errors if errors else 'none')
