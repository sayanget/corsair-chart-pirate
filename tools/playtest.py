# Headless play-test: start a voyage, sail, trim, fire both batteries, open the chart and help,
# and report state changes plus any console errors or page errors.
import sys, threading, http.server, functools, json, time
from playwright.sync_api import sync_playwright
root = sys.argv[1] if len(sys.argv) > 1 else 'game'
class Q(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
srv = http.server.ThreadingHTTPServer(('127.0.0.1', 8766), functools.partial(Q, directory=root))
threading.Thread(target=srv.serve_forever, daemon=True).start()
errors = []
def snap(pg):
    return pg.evaluate("""() => { const w = window.__corsair.world, p = w.player;
      return { t: +w.time.toFixed(1), x: +p.x.toFixed(0), z: +p.z.toFixed(0), heading: +p.heading.toFixed(2), speed: +p.speed.toFixed(1), sail: p.sail,
        reload: [+p.reload.port.toFixed(1), +p.reload.starboard.toFixed(1)], balls: w.balls.length, ships: w.ships.map(s => s.cls + ':' + Math.round(s.hull)).join(' '),
        gold: Math.round(p.gold), hull: Math.round(p.hull), log: w.log.map(l => l.text).slice(-3) }; }""")
with sync_playwright() as p:
    b = p.chromium.launch(channel='chrome', args=['--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist','--autoplay-policy=no-user-gesture-required'])
    pg = b.new_page(viewport={'width':1280,'height':800})
    pg.on('console', lambda m: errors.append(m.text) if m.type == 'error' and '404' not in m.text else None)
    pg.on('pageerror', lambda e: errors.append(str(e)))
    pg.goto('http://127.0.0.1:8766/index.html?seed=3')
    pg.wait_for_timeout(2500)
    print('title visible:', pg.is_visible('#title'))
    pg.keyboard.press('Enter'); pg.wait_for_timeout(500)
    print('hud visible:', pg.is_visible('#hud'), 'title hidden:', not pg.is_visible('#title'))
    print('start', snap(pg))
    pg.keyboard.press('w'); pg.wait_for_timeout(3000)
    print('after W', snap(pg))
    pg.keyboard.down('d'); pg.wait_for_timeout(2000); pg.keyboard.up('d')
    print('after D', snap(pg))
    pg.keyboard.press('e'); pg.wait_for_timeout(300)
    print('after E', snap(pg))
    pg.mouse.move(300, 450); pg.wait_for_timeout(200); pg.mouse.down(); pg.mouse.up(); pg.wait_for_timeout(300)
    print('after click', snap(pg))
    pg.keyboard.press('2'); pg.keyboard.press('m'); pg.wait_for_timeout(400)
    print('chart visible:', pg.is_visible('#fullChart'))
    pg.screenshot(path='/tmp/pt_chart.png')
    pg.keyboard.press('m'); pg.keyboard.press('h'); pg.wait_for_timeout(300)
    print('help visible:', pg.is_visible('#overlay'))
    pg.keyboard.press('h'); pg.wait_for_timeout(300)
    for i in range(int(sys.argv[2]) if len(sys.argv) > 2 else 6):
        pg.keyboard.down('a' if i % 2 else 'd'); pg.wait_for_timeout(1500); pg.keyboard.up('a' if i % 2 else 'd')
        pg.keyboard.press('q' if i % 2 else 'e'); pg.wait_for_timeout(2500)
        print('loop', i, snap(pg))
    pg.screenshot(path='/tmp/pt_play.png')
    print('fps check:', pg.evaluate("() => new Promise(r => { let n = 0; const t0 = performance.now(); const f = () => { n++; if (performance.now() - t0 < 2000) requestAnimationFrame(f); else r(n / 2); }; requestAnimationFrame(f); })"))
    b.close()
srv.shutdown()
print('ERRORS:', errors if errors else 'none')
