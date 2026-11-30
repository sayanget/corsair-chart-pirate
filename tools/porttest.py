# Browser test of the harbour: sail up to a quay, dock with F, buy a crate, mend, set sail.
import threading, http.server, functools
from playwright.sync_api import sync_playwright
class Q(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
srv = http.server.ThreadingHTTPServer(('127.0.0.1', 8767), functools.partial(Q, directory='game'))
threading.Thread(target=srv.serve_forever, daemon=True).start()
errors = []
with sync_playwright() as p:
    b = p.chromium.launch(channel='chrome', args=['--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist'])
    pg = b.new_page(viewport={'width':1280,'height':800})
    pg.on('console', lambda m: errors.append(m.text) if m.type == 'error' and '404' not in m.text else None)
    pg.on('pageerror', lambda e: errors.append(str(e)))
    pg.goto('http://127.0.0.1:8767/index.html?seed=4&start=1')
    pg.wait_for_timeout(2500)
    pg.evaluate("() => { const w = window.__corsair.world, p = w.player, i = w.isles.find(i => i.port && i.id === 2); p.x = i.port.x; p.z = i.port.z; p.speed = 0; p.sail = 0; p.hull = 90; }")
    pg.wait_for_timeout(800)
    print('prompt:', pg.text_content('#prompt'))
    pg.keyboard.press('f'); pg.wait_for_timeout(800)
    print('port open:', pg.is_visible('#port'), pg.text_content('#port h2'))
    gold0 = pg.evaluate("() => window.__corsair.world.player.gold")
    pg.click('#port button[data-buy="pepper"]'); pg.wait_for_timeout(200)
    pg.click('#port button[data-svc="hull"]'); pg.wait_for_timeout(200)
    st = pg.evaluate("() => { const p = window.__corsair.world.player; return { gold: p.gold, pepper: p.cargo.pepper || 0, hull: p.hull }; }")
    print('gold', gold0, '->', st)
    pg.screenshot(path='/tmp/pt_port.png')
    pg.click('#port button[data-svc="leave"]'); pg.wait_for_timeout(600)
    print('port closed:', not pg.is_visible('#port'), 'sail:', pg.evaluate("() => window.__corsair.world.player.sail"))
    # Lose: sink the Magpie and wait for the end screen.
    pg.evaluate("() => { const p = window.__corsair.world.player; p.hull = 1; p.fire = 1; }")
    pg.wait_for_timeout(20000)
    print('end screen:', pg.is_visible('#overlay'), (pg.text_content('#overlay') or '')[:80])
    pg.screenshot(path='/tmp/pt_end.png')
    b.close()
srv.shutdown()
print('ERRORS:', errors or 'none')
