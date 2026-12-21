import asyncio, json, sys, http.server, threading, functools
from playwright.async_api import async_playwright
SITE = sys.argv[1]
srv = http.server.ThreadingHTTPServer(('127.0.0.1', 8765), functools.partial(http.server.SimpleHTTPRequestHandler, directory=SITE))
threading.Thread(target=srv.serve_forever, daemon=True).start()
def stats(f, s, fs, ss): return {"chain_stats": {"funded_txo_count": f, "spent_txo_count": s, "funded_txo_sum": fs, "spent_txo_sum": ss, "tx_count": f+s},
    "mempool_stats": {"funded_txo_count": 0, "spent_txo_count": 0, "funded_txo_sum": 0, "spent_txo_sum": 0, "tx_count": 0}}
MOCK = {"3J98t1WpEZ73CNmQviecrnyiWrnqRhWNLy": stats(5, 3, 300000000, 150000000),
        "bc1qxy2kgdygjrsqtzq2n0yrf2493p83kkfjhx0wlh": stats(2, 0, 50000000, 0),
        "bc1p5d7rjq7g6rdk2yhzks9smlaqtedr4dekq08ge8ztwac72sfr9rusxg3297": stats(1, 0, 10000000, 0)}
async def main():
    errs = []
    async with async_playwright() as p:
        import os
        kw = {'executable_path': '/usr/bin/google-chrome'} if os.path.exists('/usr/bin/google-chrome') else {}
        b = await p.chromium.launch(args=['--no-sandbox'], **kw)
        for vp, name in [({'width': 1280, 'height': 900}, 'desk'), ({'width': 390, 'height': 844}, 'mob')]:
            ctx = await b.new_context(viewport=vp)
            async def route(r):
                a = r.request.url.rsplit('/', 1)[-1]
                if a in MOCK: await r.fulfill(status=200, content_type='application/json', body=json.dumps(MOCK[a]), headers={'access-control-allow-origin': '*'})
                else: await r.fulfill(status=500, body='x')
            await ctx.route('https://mempool.space/**', route)
            await ctx.route('https://blockstream.info/**', route)
            pg = await ctx.new_page()
            pg.on('console', lambda m: m.type == 'error' and errs.append(m.text))
            pg.on('pageerror', lambda e: errs.append(str(e)))
            await pg.goto('http://127.0.0.1:8765/')
            await pg.click('#example'); await pg.click('#check')
            await pg.wait_for_function("document.querySelectorAll('#results .result').length===3", timeout=15000)
            print(name, 'badges:', await pg.eval_on_selector_all('#results .badge', 'e=>e.map(x=>x.textContent)'))
            print(name, 'summary:', await pg.eval_on_selector_all('#summary .stat', 'e=>e.map(x=>x.innerText.replace(/\\n/g," "))'))
            await pg.screenshot(path=f'/tmp/bqc-{name}-checker.png', full_page=True)
            await pg.goto('http://127.0.0.1:8765/post-quantum-signatures.html')
            await pg.click('#go')
            await pg.wait_for_function("!document.getElementById('tamper').disabled", timeout=60000)
            print(name, 'sign:', await pg.eval_on_selector_all('.card .badge', 'e=>e.map(x=>x.textContent)'))
            await pg.click('#tamper')
            await pg.wait_for_function("document.querySelectorAll('#c-slh p').length>=2", timeout=60000)
            print(name, 'after tamper:', await pg.eval_on_selector_all('.card .body p', 'e=>e.map(x=>x.innerText)'))
            await pg.screenshot(path=f'/tmp/bqc-{name}-sign.png', full_page=True)
            await pg.goto('http://127.0.0.1:8765/quantum-bitcoin-explained.html')
            await pg.screenshot(path=f'/tmp/bqc-{name}-explained.png', full_page=True)
            await ctx.close()
        await b.close()
    print('ERRORS:', errs)
asyncio.run(main())
