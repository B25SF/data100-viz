"""Check that every number flies onto the same text it took off from.

Visits every step of every tab with window.__flyLog switched on, then prints each flight
whose source TeX differs from its destination TeX.

    python tools/flycheck.py

Needs the app served on :8765 (npm run serve), and: pip install playwright && playwright install chromium
"""
import asyncio
from playwright.async_api import async_playwright

URL = 'http://localhost:8765/index.html'
WEBGL = ['--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist']  # WebGL without a GPU


async def main():
    async with async_playwright() as p:
        browser = await p.chromium.launch(args=WEBGL)
        page = await browser.new_page(viewport={'width': 1280, 'height': 1000})
        await page.goto(URL)
        await page.wait_for_function('window.__goTo && !window.__busy()', timeout=60000)
        await page.evaluate('window.__flyLog = []')
        n_tabs = await page.evaluate('document.querySelectorAll("#tabs button").length')
        for tab in range(n_tabs):
            step = 0
            while True:
                await page.evaluate(f'window.__goTo({tab}, {step}, true)')
                await page.wait_for_function('!window.__busy()', timeout=120000)
                if await page.evaluate('window.__cur()') != [tab, step]:
                    break  # past the last step of this tab
                step += 1
        log = await page.evaluate('window.__flyLog')
        await browser.close()

    bad = [(src, dst, where) for src, dst, where in log if src.replace(' ', '') != dst.replace(' ', '')]
    print(f'{len(log)} flights, {len(bad)} where source and destination differ:')
    for src, dst, where in bad:
        print(f'  {where}:  {src}  →  {dst}')

asyncio.run(main())
