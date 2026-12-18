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
        check(await pg.locator('section.panel').count() == 8, 'eight panels (song, fx, five tracks, add-a-module)')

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

        # ----- rack builder -----
        await pg.evaluate('localStorage.clear()'); await pg.reload(); await pg.wait_for_timeout(400)
        await pg.select_option('#add-type', 'stab'); await pg.click('#add-track')
        ids = await pg.evaluate('window.rack.project.tracks.map(t => t.id)')
        check(ids == ['seq','lead','body','stab','voice','stab-2'], f'add a second Stab ({ids})')
        new = pg.locator('section[data-track="stab-2"]')
        check(await new.locator('h2').text_content() == 'Stab 2' and 'mstab' in (await new.get_attribute('class')), 'new track named and styled')
        await new.locator('.grid .cell').nth(0).click(); await new.locator('.keys .pk').nth(9).click()
        check(await pg.evaluate('window.rack.project.tracks[5].pats[0].n[0]') == 57, 'new track takes notes')
        await new.locator('button[aria-label="Move Stab 2 up"]').click()
        ids = await pg.evaluate('window.rack.project.tracks.map(t => t.id)')
        check(ids[4] == 'stab-2', f'move up ({ids})')
        await pg.locator('section[data-track="seq"] button[aria-label="Duplicate Sequence"]').click()
        ids = await pg.evaluate('window.rack.project.tracks.map(t => t.id)')
        st = await pg.evaluate('window.rack.project')
        check(ids[1] == 'ms-mono' and st['tracks'][1]['params']['cut'] == st['tracks'][0]['params']['cut'] and all('ms-mono' in e['p'] for e in st['chain']), f'duplicate keeps sound and song sections ({ids[:3]})')
        await pg.click('#rm-lead'); await pg.click('#rm-lead')
        ids = await pg.evaluate('window.rack.project.tracks.map(t => t.id)')
        check('lead' not in ids and all('lead' not in e['p'] for e in (await pg.evaluate('window.rack.project.chain'))), 'remove (two clicks) drops track and its song rows')
        await pg.select_option('#look-body', 'mvoice')
        check('mvoice' in (await pg.locator('section[data-track="body"]').get_attribute('class')), 'per-module look')
        h2 = pg.locator('section[data-track="voice"] h2'); await h2.click(); await pg.keyboard.press('Control+A'); await pg.keyboard.type('Shouts'); await pg.keyboard.press('Enter')
        check(await pg.evaluate('window.rack.project.tracks.find(t => t.id === "voice").name') == 'Shouts', 'rename a track in place')
        ep = await pg.locator('.entry').first.locator('.ep').all_inner_texts()
        check(any(t.startswith('Voc') for t in ep) and len(ep) == 6, f'song chain shows the rebuilt rack ({ep})')
        await pg.select_option('#add-fx', 'echo'); await pg.click('#add-fx-btn')
        fx = await pg.evaluate('window.rack.project.fx.map(f => f.id)')
        check(fx[-1] == 'echo-2', f'add a second echo ({fx})')
        await pg.locator('.fxbox[data-fx="echo-2"] button[aria-label="Move Echo earlier"]').click()
        await pg.locator('.fxbox[data-fx="drive"] button[aria-label="Remove Drive"]').click()
        fx = await pg.evaluate('window.rack.project.fx.map(f => f.id)')
        check(fx == ['ring','crush','filter','chorus','echo','echo-2','verb'], f'reorder and remove effects ({fx})')
        await pg.click('#play'); await pg.wait_for_timeout(1200); await pg.click('#play')
        await pg.wait_for_timeout(600); await pg.reload(); await pg.wait_for_timeout(500)
        st = await pg.evaluate('window.rack.project')
        check([t['id'] for t in st['tracks']] == ['seq','ms-mono','body','stab','stab-2','voice'] and len(st['fx']) == 7 and await pg.locator('section.panel').count() == 9, 'built rack survives a reload')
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
