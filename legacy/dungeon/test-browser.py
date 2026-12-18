import asyncio, sys
from playwright.async_api import async_playwright
async def main():
    async with async_playwright() as p:
        b=await p.chromium.launch(args=['--autoplay-policy=no-user-gesture-required'])
        pg=await b.new_page(viewport={'width':1200,'height':900})
        errs=[]; pg.on('pageerror',lambda e:errs.append(str(e))); pg.on('console',lambda m: errs.append(m.text) if m.type=='error' and 'fonts' not in m.text and 'ERR_' not in m.text else None)
        await pg.goto('file:///home/claude/dungeon/index.html'); await pg.wait_for_timeout(700)
        await pg.select_option('#starter','keller'); await pg.click('#load-starter'); await pg.click('#load-starter')
        await pg.click('#play'); await pg.wait_for_timeout(5200)
        cur=await pg.eval_on_selector_all('.entry', 'es=>es.findIndex(e=>e.classList.contains("cur"))')
        lit=await pg.eval_on_selector_all('.led.now','e=>e.length')
        await pg.click('#play'); await pg.wait_for_timeout(300)
        # edit guitar: set chord brush G major at step 3, cycle strum
        await pg.click('.panel:nth-child(5) .keys .pk >> nth=7'); await pg.select_option('#pad-quality','0')
        await pg.click('.panel:nth-child(5) .grid .cell >> nth=2'); chord=await pg.inner_text('.panel:nth-child(5) .grid .cell >> nth=2')
        await pg.select_option('#s-dr-kit','2'); lane=await pg.inner_text('.lane .nm >> nth=0')
        for sk in sys.argv[1:]:
            await pg.select_option('#skin',sk); await pg.wait_for_timeout(250)
            await pg.screenshot(path=f'd-{sk}.png',full_page=True)
        await pg.set_viewport_size({'width':390,'height':800}); await pg.wait_for_timeout(250)
        sw=await pg.evaluate('document.documentElement.scrollWidth')
        print('cur',cur,'lit',lit,'chord',chord,'lane0',lane,'scrollW',sw,'errs',errs)
        await b.close()
asyncio.run(main())
