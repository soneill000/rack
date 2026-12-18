import asyncio, sys
from playwright.async_api import async_playwright
async def main():
    async with async_playwright() as p:
        b=await p.chromium.launch(args=['--autoplay-policy=no-user-gesture-required'])
        pg=await b.new_page(viewport={'width':1200,'height':900})
        errs=[]; pg.on('pageerror',lambda e:errs.append(str(e))); pg.on('console',lambda m: errs.append(m.text) if m.type=='error' and 'fonts' not in m.text and 'ERR_' not in m.text else None)
        await pg.goto('file:///home/claude/witch/index.html'); await pg.wait_for_timeout(700)
        await pg.select_option('#starter','club'); await pg.click('#load-starter'); await pg.click('#load-starter')
        await pg.click('#play'); await pg.wait_for_timeout(4400)
        cur=await pg.eval_on_selector_all('.entry', 'es=>es.findIndex(e=>e.classList.contains("cur"))')
        lit=await pg.eval_on_selector_all('.led.now','e=>e.length')
        tp=pg.locator('#tapestop'); await tp.hover(); await pg.mouse.down(); await pg.wait_for_timeout(300); pressed=await tp.get_attribute('aria-pressed'); await pg.mouse.up()
        osd=await pg.inner_text('.osd')
        await pg.click('#play'); await pg.wait_for_timeout(300)
        # drag: brush slice 5, set step 2; voice: put a note; drums: cycle hat step to roll
        await pg.click('.panel:nth-child(4) .keys .pk >> nth=4'); await pg.click('.panel:nth-child(4) .grid .cell >> nth=1'); sl=await pg.inner_text('.panel:nth-child(4) .grid .cell >> nth=1')
        await pg.select_option('#s-dg-src','1'); await pg.wait_for_timeout(400)
        h=pg.locator('.panel:nth-child(9) .grid .hit').nth(3*16+1)
        for _ in range(4): await h.click()
        roll=await h.inner_text()
        for sk in sys.argv[1:]:
            await pg.select_option('#skin',sk); await pg.wait_for_timeout(250)
            await pg.screenshot(path=f'w-{sk}.png',full_page=True)
        await pg.set_viewport_size({'width':390,'height':800}); await pg.wait_for_timeout(250)
        sw=await pg.evaluate('document.documentElement.scrollWidth')
        await pg.screenshot(path='w-phone.png')
        print('cur',cur,'lit',lit,'tapestop',pressed,'osd',osd,'slice',sl,'roll',roll,'scrollW',sw,'errs',errs)
        await b.close()
asyncio.run(main())
