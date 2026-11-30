# A minute and more of real play in headless Chrome, checking that the round-2 systems work live:
# sail and trim, fire both batteries at a ship the AI sails, watch the arc plate and the damage
# numbers, dock at a quay, buy and sell, hire an officer (and see its perk change the reload), set
# sail, beat a merchant until she strikes, board her with F, and meet the bounty frigate. Reports
# any console error or page error at the end.
import threading, http.server, functools, json
from playwright.sync_api import sync_playwright
class Q(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
srv = http.server.ThreadingHTTPServer(('127.0.0.1', 8768), functools.partial(Q, directory='game'))
threading.Thread(target=srv.serve_forever, daemon=True).start()
errors = []
W = "window.__corsair.world"
def ev(pg, js): return pg.evaluate(f"() => {{ const w = {W}, p = w.player; {js} }}")
with sync_playwright() as pw:
    b = pw.chromium.launch(channel='chrome', args=['--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist','--autoplay-policy=no-user-gesture-required'])
    pg = b.new_page(viewport={'width':1280,'height':800})
    pg.on('console', lambda m: errors.append(m.text) if m.type == 'error' and '404' not in m.text else None)
    pg.on('pageerror', lambda e: errors.append(str(e)))
    pg.goto('http://127.0.0.1:8768/index.html?seed=7')
    pg.wait_for_timeout(2000)
    pg.keyboard.press('Enter'); pg.wait_for_timeout(400)
    print('at sea, hud:', pg.is_visible('#hud'), '| goals:', pg.text_content('#goals .goal b'))
    # Sail: more canvas, helm both ways.
    pg.keyboard.press('w'); pg.wait_for_timeout(2500)
    h0 = ev(pg, "return p.heading;")
    pg.keyboard.down('d'); pg.wait_for_timeout(1200); pg.keyboard.up('d')
    print('helm turned', round(ev(pg, "return p.heading;") - h0, 2), 'rad; speed', round(ev(pg, "return p.speed;"), 1))
    print('wind panel:', pg.text_content('#roseText .pos'), '|', pg.text_content('#roseText div:nth-child(3)'))
    # A Raven sloop off the starboard beam; fire at her.
    ev(pg, "const f = { x: Math.cos(p.heading), z: Math.sin(p.heading) }; const s = w.ships.find(s => s !== p); return 0;")
    pg.evaluate(f"""async () => {{ const m = await import('./src/ai/encounterSpawner.js'); const w = {W}, p = w.player;
      const s = m.spawnShip(w, 'pirate', p.x + Math.cos(p.heading) * 120, p.z + Math.sin(p.heading) * 120, p.heading + Math.PI, w.rng); s.hostile = true; window.__target = s.id; }}""")
    pg.wait_for_timeout(300)
    pg.keyboard.press('e'); pg.wait_for_timeout(250)
    print('arc plate:', (pg.text_content('.arc-tag') or '').strip()[:70])
    pg.wait_for_timeout(1500)
    print('damage numbers seen:', pg.evaluate("() => [...document.querySelectorAll('.dmg')].map(d => d.textContent).join(' | ')") or 'none (missed)')
    print('enemy tag:', pg.evaluate("() => [...document.querySelectorAll('.tag .ho')].map(d => d.textContent).join(', ')"))
    for i in range(10):
        pg.keyboard.down('a' if i % 2 else 'd'); pg.wait_for_timeout(1200); pg.keyboard.up('a' if i % 2 else 'd')
        pg.keyboard.press('q' if i % 2 else 'e'); pg.wait_for_timeout(1800)
    print('after fight: hull', round(ev(pg, "return p.hull;")), 'crew', ev(pg, "return p.crew;"), 'target', ev(pg, "const s = w.ships.find(s => s.id === window.__target); return s ? Math.round(s.hull) + (s.struck ? ' struck' : '') : 'gone';"))
    # Dock at a port and trade.
    ev(pg, "const i = w.isles.find(i => i.port && i.id === 3); i.discovered = true; p.x = i.port.x; p.z = i.port.z; p.speed = 0; p.sail = 0; p.gold = 2000; p.hull = Math.min(p.hull, 100); return 0;")
    pg.wait_for_timeout(600)
    print('prompt:', pg.text_content('#prompt'))
    pg.keyboard.press('f'); pg.wait_for_timeout(600)
    print('port:', pg.text_content('#port h2'), '| goals panel visible in port:', pg.is_visible('#goals'), '| chart hidden:', not pg.is_visible('#chartBox'))
    print('trade runs:', (pg.text_content('#port .run') or '').strip()[:80])
    r0 = ev(pg, "return p.reloadTime;")
    gold0 = ev(pg, "return Math.round(p.gold);")
    pg.click('#port button[data-buy="silk"]'); pg.click('#port button[data-buy="silk"]')
    pg.click('#port button[data-sell="rum"]')
    pg.click('#port button[data-hire="gunner"]')
    pg.click('#port button[data-svc="hull"]')
    pg.wait_for_timeout(200)
    print('gold', gold0, '->', ev(pg, "return Math.round(p.gold);"), '| cargo', ev(pg, "return JSON.stringify(p.cargo);"), '| officers', ev(pg, "return JSON.stringify(p.officers || {});"))
    print('crew panel reload line:', pg.text_content('#crewCargo .sub'))
    pg.screenshot(path='/tmp/vt_port.png')
    pg.click('#port button[data-svc="leave"]'); pg.wait_for_timeout(500)
    print('back at sea:', not pg.is_visible('#port'), '| arc labels visible again:', pg.is_visible('#shipBars'))
    # A struck merchant alongside: board her.
    pg.evaluate(f"""async () => {{ const m = await import('./src/ai/encounterSpawner.js'); const w = {W}, p = w.player;
      const s = m.spawnShip(w, 'merchant', p.x + Math.cos(p.heading) * 40, p.z + Math.sin(p.heading) * 40, p.heading, w.rng); s.struck = true; s.sail = 0; }}""")
    ev(pg, "p.sail = 0; p.speed = 0; return 0;")
    pg.wait_for_timeout(500)
    print('prompt:', pg.text_content('#prompt'))
    prizes0 = ev(pg, "return w.stats.prizes;")
    pg.keyboard.press('f'); pg.wait_for_timeout(600)
    print('boarded: prizes', prizes0, '->', ev(pg, "return w.stats.prizes;"), '| log:', ev(pg, "return w.log.slice(-2).map(l => l.text).join(' / ');"))
    # The bounty frigate: spawn her through the spawner's own path, then sink her.
    pg.evaluate(f"""async () => {{ const m = await import('./src/ai/encounterSpawner.js'); const bm = await import('./src/game/bounty.js'); const w = {W}, p = w.player;
      const s = bm.makeBountyShip(w, m.spawnShip(w, 'navy', p.x + 300, p.z, 0, w.rng)); window.__bounty = s.id; }}""")
    pg.wait_for_timeout(800)
    print('bounty tag:', pg.evaluate("() => [...document.querySelectorAll('.tag .bounty')].map(d => d.textContent).join(', ')"), '| goals:', pg.text_content('#goals .goal-sub'))
    g0 = ev(pg, "return Math.round(p.gold);")
    ev(pg, "const s = w.ships.find(s => s.id === window.__bounty); s.hull = 0.5; s.fire = 1; return 0;")
    pg.wait_for_timeout(1500)
    print('bounty claimed:', ev(pg, "return w.bounty.claimed;"), 'gold', g0, '->', ev(pg, "return Math.round(p.gold);"))
    pg.keyboard.press('m'); pg.wait_for_timeout(400)
    print('chart open:', pg.is_visible('#fullChart')); pg.screenshot(path='/tmp/vt_chart.png')
    pg.keyboard.press('m'); pg.wait_for_timeout(300)
    # Then just sail on for a while with the spawner running.
    for i in range(16):
        pg.keyboard.down('d' if i % 3 else 'a'); pg.wait_for_timeout(1500); pg.keyboard.up('d' if i % 3 else 'a')
        pg.keyboard.press('e' if i % 2 else 'q'); pg.wait_for_timeout(1500)
    print('time at sea', round(ev(pg, "return w.time;")), 's | ships', ev(pg, "return w.ships.length;"), '| track fixes', ev(pg, "return w.track.length;"))
    pg.screenshot(path='/tmp/vt_end.png')
    b.close()
srv.shutdown()
print('ERRORS:', errors or 'none')
