"""Screenshot steps headlessly into tools/shots/.

    python tools/jump.py 0:0,0:3,2:5      # tab:step pairs, both counted from 0

Needs the app served on :8765 (npm run serve), and: pip install playwright && playwright install chromium
"""
import asyncio, os, sys
from playwright.async_api import async_playwright

URL = 'http://localhost:8765/index.html'
SHOTS = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'shots')
WEBGL = ['--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist']  # WebGL without a GPU


async def main(targets):
    os.makedirs(SHOTS, exist_ok=True)
    async with async_playwright() as p:
        browser = await p.chromium.launch(args=WEBGL)
        page = await browser.new_page(viewport={'width': 1280, 'height': 1000})
        await page.goto(URL)
        await page.wait_for_function('window.__goTo && !window.__busy()', timeout=60000)
        for tab, step in targets:
            await page.evaluate(f'window.__goTo({tab}, {step}, true)')
            await page.wait_for_function('!window.__busy()', timeout=120000)
            await page.wait_for_timeout(800)  # let the crossfade finish
            path = os.path.join(SHOTS, f'j{tab}_{step:02d}.png')
            await page.screenshot(path=path)
            print(path, 'error:', await page.evaluate('window.__err || null'))
        await browser.close()

if len(sys.argv) < 2:
    sys.exit(__doc__)
asyncio.run(main([tuple(map(int, t.split(':'))) for t in sys.argv[1].split(',')]))
