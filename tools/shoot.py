# Re-takes the screenshots from the game's own staged scenes: serves game/ locally, opens each
# shots.json entry (?shot=<name>&seed=N) in headless Chrome at 1280x800, waits for
# window.__shotReady, saves a JPEG into screenshots/ and checks the gate's limits
# (<= 256 KiB, long side <= 1280, short side >= 480). Also writes a 768x480 judge-size preview.
import json, os, sys, threading, http.server, functools, io
from playwright.sync_api import sync_playwright
from PIL import Image

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
GAME = os.path.join(ROOT, 'game')
OUT = os.path.join(ROOT, 'screenshots')
LIMIT = 256 * 1024

class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a):
        pass

def save_jpeg(png_bytes, path):
    img = Image.open(io.BytesIO(png_bytes)).convert('RGB')
    for q in (88, 84, 80, 76, 72, 68, 64):
        buf = io.BytesIO()
        img.save(buf, 'JPEG', quality=q, optimize=True, progressive=True)
        if buf.tell() <= LIMIT:
            with open(path, 'wb') as f:
                f.write(buf.getvalue())
            return q, buf.tell(), img.size
    raise SystemExit(f'{path}: cannot fit under 256 KiB')

def main():
    shots = json.load(open(os.path.join(ROOT, 'shots.json')))
    only = sys.argv[1:]
    os.makedirs(OUT, exist_ok=True)
    srv = http.server.ThreadingHTTPServer(('127.0.0.1', 8770), functools.partial(Quiet, directory=GAME))
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    problems = []
    with sync_playwright() as p:
        browser = p.chromium.launch(channel='chrome', args=['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'])
        for shot in shots:
            if only and not any(o in shot['name'] for o in only):
                continue
            page = browser.new_page(viewport={'width': 1280, 'height': 800})
            page.on('pageerror', lambda e: problems.append(f"{shot['name']}: {e}"))
            page.on('console', lambda m: problems.append(f"{shot['name']}: {m.text}") if m.type == 'error' and '404' not in m.text else None)
            page.goto(f"http://127.0.0.1:8770/index.html{shot['query']}")
            page.wait_for_function('window.__shotReady === true', timeout=120000)
            page.wait_for_timeout(300)
            png = page.screenshot(type='png')
            path = os.path.join(OUT, shot['name'])
            q, size, dims = save_jpeg(png, path)
            Image.open(path).resize((768, 480), Image.LANCZOS).save(f"/tmp/judge-{shot['name']}", quality=90)
            print(f"{shot['name']}: {dims[0]}x{dims[1]} q{q} {size // 1024} KiB")
            page.close()
        browser.close()
    srv.shutdown()
    if problems:
        print('PROBLEMS:', *problems, sep='\n  ')
        sys.exit(1)

main()
