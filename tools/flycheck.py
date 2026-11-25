"""Audit that every flight lands on the same text it took off from.

Walks every step of every tab, collects window.__flyLog ([src, dst, 'section:step'] triples)
and prints the pairs whose source and destination TeX differ.

    python tools/flycheck.py            # mismatches only
    python tools/flycheck.py --all      # dump the full log as JSON

Needs a server for the project on :8765 (or set VIZ_URL).
"""
import asyncio, json, sys
from playwright.async_api import async_playwright
from _common import URL, launch


async def main():
    async with async_playwright() as p:
        b = await launch(p)
        pg = await b.new_page(viewport={'width': 1280, 'height': 1000})
        await pg.goto(URL)
        await pg.wait_for_function('window.__goTo && !window.__busy()', timeout=60000)
        await pg.evaluate('window.__flyLog=[]')
        n_tabs = await pg.evaluate('document.querySelectorAll("#tabs button").length')
        for si in range(n_tabs):
            k = 0
            while True:
                at = await pg.evaluate(f'(async()=>{{ await window.__goTo({si},{k},true); return window.__cur(); }})()')
                await pg.wait_for_function('!window.__busy()', timeout=120000)
                if at[0] != si or at[1] != k:
                    break  # ran past the last step of this tab
                k += 1
        log = await pg.evaluate('window.__flyLog')
        await b.close()
    norm = lambda s: str(s).replace(' ', '')
    if '--all' in sys.argv:
        print(json.dumps(log, indent=1))
    bad = [e for e in log if norm(e[0]) != norm(e[1])]
    print(f'{len(log)} flights, {len(bad)} mismatched')
    for src, dst, where in bad:
        print(f'  {where}: {src!r} -> {dst!r}')

asyncio.run(main())
