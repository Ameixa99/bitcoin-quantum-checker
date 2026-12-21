# End-to-end test of the Ethereum and Solana pages with mocked RPC replies (run: python3 test/browser_multichain.py docs)
import asyncio, json, sys, os, http.server, threading, functools
from playwright.async_api import async_playwright
SITE = sys.argv[1]
srv = http.server.ThreadingHTTPServer(('127.0.0.1', 8766), functools.partial(http.server.SimpleHTTPRequestHandler, directory=SITE))
threading.Thread(target=srv.serve_forever, daemon=True).start()
CORS = {'access-control-allow-origin': '*', 'access-control-allow-headers': 'content-type'}
async def eth_route(r):
    if r.request.method == 'OPTIONS': return await r.fulfill(status=204, headers=CORS)
    req = json.loads(r.request.post_data); addr = req[0]['params'][0]
    zero = addr == '0x' + '0' * 40
    res = {1: hex(0 if zero else 7), 2: hex(10**21 if zero else 3 * 10**18), 3: '0x' if zero else '0x6080'}
    await r.fulfill(status=200, content_type='application/json', headers=CORS, body=json.dumps([{'jsonrpc': '2.0', 'id': x['id'], 'result': res[x['id']]} for x in req]))
async def sol_route(r):
    if r.request.method == 'OPTIONS': return await r.fulfill(status=204, headers=CORS)
    req = json.loads(r.request.post_data); addr = req['params'][0]
    val = {'lamports': 5 * 10**9, 'owner': '11111111111111111111111111111111', 'executable': False, 'data': ['', 'base64'], 'rentEpoch': 0}
    if addr.startswith('So1'): val = dict(val, owner='TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA', lamports=10**9)
    await r.fulfill(status=200, content_type='application/json', headers=CORS, body=json.dumps({'jsonrpc': '2.0', 'id': 1, 'result': {'context': {'slot': 1}, 'value': val}}))
async def main():
    errs = []
    async with async_playwright() as p:
        kw = {'executable_path': '/usr/bin/google-chrome'} if os.path.exists('/usr/bin/google-chrome') else {}
        b = await p.chromium.launch(args=['--no-sandbox'], **kw)
        for vp, name in [({'width': 1280, 'height': 900}, 'desk'), ({'width': 390, 'height': 844}, 'mob')]:
            ctx = await b.new_context(viewport=vp)
            for h in ['https://ethereum-rpc.publicnode.com/**', 'https://eth.drpc.org/**', 'https://1rpc.io/**']: await ctx.route(h, eth_route)
            for h in ['https://solana-rpc.publicnode.com/**', 'https://api.mainnet-beta.solana.com/**']: await ctx.route(h, sol_route)
            pg = await ctx.new_page()
            pg.on('console', lambda m: m.type == 'error' and errs.append(m.text)); pg.on('pageerror', lambda e: errs.append(str(e)))
            for page, n in [('ethereum-quantum-checker.html', 2), ('solana-quantum-checker.html', 2)]:
                await pg.goto('http://127.0.0.1:8766/' + page)
                await pg.click('#example'); await pg.click('#check')
                await pg.wait_for_function("document.querySelectorAll('#results .result').length===%d" % n, timeout=15000)
                print(name, page, await pg.eval_on_selector_all('#results .badge', 'e=>e.map(x=>x.textContent)'),
                      await pg.eval_on_selector_all('#summary .stat', 'e=>e.map(x=>x.innerText.replace(/\\n/g," "))'))
                await pg.screenshot(path='/tmp/bqc-%s-%s.png' % (name, page.split('-')[0]), full_page=True)
            await ctx.close()
        await b.close()
    print('ERRORS:', errs)
asyncio.run(main())
