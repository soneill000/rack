"""Browser checks for a built rack (default dist/body.html): song chain, LEDs, edits, presets, patch bay,
kit relabel, save/reload, migration of an old save, skins, phone width. Screenshots go to tests/out/.
    python3 tests/browser.py [dist/body.html] [--shots]"""
import asyncio, json, os, sys
from playwright.async_api import async_playwright
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
page_path = next((a for a in sys.argv[1:] if not a.startswith('--')), 'dist/body.html')
SHOTS = '--shots' in sys.argv
OUT = os.path.join(ROOT, 'tests', 'out'); os.makedirs(OUT, exist_ok=True)
fails = []
def check(ok, msg):
    print(('ok   ' if ok else 'FAIL ') + msg)
    if not ok: fails.append(msg)

async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(args=['--autoplay-policy=no-user-gesture-required'])
        ctx = await b.new_context(viewport={'width':1200, 'height':900})
        pg = await ctx.new_page()
        errs = []
        pg.on('pageerror', lambda e: errs.append(str(e)))
        pg.on('console', lambda m: errs.append(m.text) if m.type == 'error' and 'fonts' not in m.text and 'ERR_' not in m.text else None)
        url = 'file://' + os.path.join(ROOT, page_path)
        await pg.goto(url); await pg.wait_for_timeout(600)
        check(await pg.locator('section.panel').count() == 7, 'seven panels (song, fx, five tracks)')

        # starter + song chain
        await pg.select_option('#starter', 'minsynth'); await pg.click('#load-starter'); await pg.click('#load-starter')
        await pg.click('#play'); await pg.wait_for_timeout(4600)   # 128 bpm: first section is 2 bars = 3.75 s
        cur = await pg.eval_on_selector_all('.entry', 'es => es.findIndex(e => e.classList.contains("cur"))')
        check(cur == 1, f'song chain advanced to section 2 (got {cur + 1})')
        lit = await pg.eval_on_selector_all('.led.now', 'e => e.length')
        check(lit >= 5, f'step LEDs lit on every grid ({lit})')
        await pg.click('#play'); await pg.wait_for_timeout(200)

        # note entry on the Sequence: pick step 3, play G
        seq = pg.locator('section[data-track="seq"]')
        await seq.locator('.grid .cell').nth(2).click(); await seq.locator('.keys .pk').nth(7).click()
        check((await seq.locator('.grid .cell').nth(2).inner_text()).startswith('G'), 'note entry on Sequence')
        # preset loads its cables
        await pg.select_option('#preset-seq', '9')
        await pg.click('#bay-seq')
        cables = await seq.locator('.clist .cable').count()
        check(cables == 1, f'S&H preset loads one cable ({cables})')
        await seq.locator('.jack.out').nth(1).click(); await seq.locator('.jack.in').nth(5).click()
        check(await seq.locator('.clist .cable').count() == 2, 'patching EG 1 → Peak adds a cable')
        # kit change relabels lanes
        await pg.select_option('#s-body-kit', '2')
        lane = await pg.locator('section[data-track="body"] .lane .nm').nth(2).text_content()
        check(lane == 'Clave', f'rhythm-box kit relabels lane 3 ({lane})')
        # knob drag changes a param
        k = pg.locator('#k-seq-cut'); bb = await k.bounding_box()
        await pg.mouse.move(bb['x'] + bb['width']/2, bb['y'] + 15); await pg.mouse.down(); await pg.mouse.move(bb['x'] + bb['width']/2, bb['y'] - 30); await pg.mouse.up()
        v = await pg.evaluate('window.rack.project.tracks[0].params.cut')
        check(v > 0.5, f'dragging Sequence cutoff up ({v:.2f})')

        # save + reload keeps edits
        await pg.wait_for_timeout(600); await pg.reload(); await pg.wait_for_timeout(500)
        st = await pg.evaluate('window.rack.project')
        check(st['tracks'][0]['params']['cut'] > 0.5 and len(st['tracks'][0]['ext']['patch']) == 2, 'edits survive a reload')

        # an old Body Rack save (v2, flat keys) migrates
        old = await pg.evaluate('''() => { localStorage.clear(); return true; }''')
        legacy_state = json.dumps({'v':2, 'bpm':133, 'skin':'bunker', 'mode':'song', 'params':{'sq.cut':.9, 'fx.verb':.8, 'm2.snd':.66, 'bm.3':1, 'g.dtime':6},
            'patch':{'sq':[[0,3,.3]], 'ld':[]}, 'pname':{'sq':8, 'ld':10}, 'bay':{'sq':True, 'ld':False},
            'dev':[{'cur':1, 'pats':[{'n':[33]*16, 'a':[0]*16}]*8}, {'cur':0, 'pats':[{'n':[0]*16, 'a':[0]*16}]*8}, {'cur':2, 'pats':[{'l':[[2]+[0]*15]*7}]*8},
                   {'cur':0, 'pats':[{'n':[0]*16}]*8}, {'cur':0, 'pats':[{'v':[0]*16}]*8}],
            'chain':[{'p':[1,-1,2,-1,-1], 'bars':2}]})
        await pg.evaluate(f'localStorage.setItem("bodyrack.v1", {json.dumps(legacy_state)})')
        await pg.reload(); await pg.wait_for_timeout(500)
        st = await pg.evaluate('window.rack.project')
        tr = {t['id']: t for t in st['tracks']}; fx = {f['id']: f for f in st['fx']}
        ok = (st['bpm'] == 133 and tr['seq']['params']['cut'] == .9 and fx['verb']['params']['level'] == .8 and tr['body']['params']['mix.snd'] == .66
              and tr['body']['params']['mute.3'] == 1 and fx['echo']['params']['time'] == 6 and tr['seq']['cur'] == 1 and st['chain'][0]['p']['body'] == 2
              and tr['seq']['ext']['pname'] == 8 and await pg.evaluate('document.documentElement.dataset.skin') == 'bunker')
        check(ok, 'old v2 save migrates (tempo, params, mutes, effects, chain, preset, skin)')
        check(await pg.locator('#bay-seq').get_attribute('aria-pressed') == 'true', 'migrated patch bay open state')

        await pg.evaluate('localStorage.clear()'); await pg.reload(); await pg.wait_for_timeout(400)
        for sk in ['konstrukt', 'hardware', 'bunker', 'rubber']:
            await pg.select_option('#skin', sk); await pg.wait_for_timeout(200)
            if SHOTS: await pg.screenshot(path=os.path.join(OUT, f'body-{sk}.png'), full_page=True)
        await pg.set_viewport_size({'width':390, 'height':800}); await pg.wait_for_timeout(250)
        sw = await pg.evaluate('document.documentElement.scrollWidth')
        check(sw <= 390, f'no sideways scroll on a phone ({sw}px)')
        check(not errs, 'no console errors ' + ('' if not errs else str(errs[:3])))
        await b.close()
    print(f'{len(fails)} failure(s)' if fails else 'all browser checks passed')
    sys.exit(1 if fails else 0)
asyncio.run(main())
