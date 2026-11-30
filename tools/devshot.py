import sys, threading, http.server, functools
from playwright.sync_api import sync_playwright
root = sys.argv[1]; url = sys.argv[2]; out = sys.argv[3]
H = functools.partial(http.server.SimpleHTTPRequestHandler, directory=root)
class Q(H.func):
    def log_message(self, *a): pass
srv = http.server.ThreadingHTTPServer(('127.0.0.1', 8765), functools.partial(Q, directory=root))
threading.Thread(target=srv.serve_forever, daemon=True).start()
with sync_playwright() as p:
    b = p.chromium.launch(channel='chrome', args=['--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist'])
    pg = b.new_page(viewport={'width':1280,'height':800})
    pg.on('console', lambda m: print('CONSOLE', m.type, m.text) if m.type in ('error','warning') else None)
    pg.on('pageerror', lambda e: print('PAGEERROR', e))
    pg.goto('http://127.0.0.1:8765/' + url)
    pg.wait_for_function('window.__ready === true || window.__shotReady === true', timeout=60000)
    if len(sys.argv) > 4:
        print(pg.evaluate(sys.argv[4]))
    pg.screenshot(path=out)
    b.close()
srv.shutdown()
