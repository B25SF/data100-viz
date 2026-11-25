"""Jump to section:step targets and screenshot each into tools/shots/.

    python tools/jump.py 0:0,0:3          # jump straight to each step (FAST replay)
    python tools/jump.py 0:3 anim         # land on step-1, then animate into the step

Needs a server for the project on :8765 (or set VIZ_URL).
"""
import asyncio, os, sys
from playwright.async_api import async_playwright
from _common import URL, HERE, launch

SHOTS = os.path.join(HERE, 'shots')


async def idle(pg):
    for _ in range(1500):
        await asyncio.sleep(0.2)
        try:
            if not await asyncio.wait_for(pg.evaluate('window.__busy()'), 20):
                break
        except Exception:
            pass
    await asyncio.sleep(0.8)


async def main():
    if len(sys.argv) < 2:
        sys.exit(__doc__)
    os.makedirs(SHOTS, exist_ok=True)
    targets = [tuple(map(int, x.split(':'))) for x in sys.argv[1].split(',')]
    animate = len(sys.argv) > 2
    async with async_playwright() as p:
        b = await launch(p)
        pg = await b.new_page(viewport={'width': 1280, 'height': 1000})
        errs = []
        pg.on('pageerror', lambda e: errs.append(str(e)[:200]))
        await pg.goto(URL)
        await pg.wait_for_function('window.__goTo && window.__busy', timeout=60000)
        await idle(pg)
        for si, i in targets:
            if i > 0 and animate:
                await pg.evaluate(f'setTimeout(()=>window.__goTo({si},{i-1},true),0)'); await idle(pg)
                await pg.evaluate(f'setTimeout(()=>window.__goTo({si},{i}),0)'); await idle(pg)
            else:
                await pg.evaluate(f'setTimeout(()=>window.__goTo({si},{i},true),0)'); await idle(pg)
            print(si, i, await pg.evaluate('[window.__cur(), window.__err||null]'), flush=True)
            await pg.screenshot(path=os.path.join(SHOTS, f'j{si}_{i:02d}.png'), timeout=120000)
        print('errors:', errs or 'none')
        await b.close()

asyncio.run(main())
