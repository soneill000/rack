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
        check(await pg.locator('section.panel').count() == 10, 'ten panels (file, song, playlist, fx, five tracks, add-a-module)')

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
        check([t['id'] for t in st['tracks']] == ['seq','ms-mono','body','stab','stab-2','voice'] and len(st['fx']) == 7 and await pg.locator('section.panel').count() == 11, 'built rack survives a reload')
        # ----- playlist -----
        await pg.evaluate('localStorage.clear()'); await pg.reload(); await pg.wait_for_timeout(400)
        await pg.select_option('#starter', 'minimal'); await pg.click('#load-starter'); await pg.click('#load-starter')
        await pg.click('#arr-from-chain')
        await pg.click('#mode')   # song -> playlist
        check(await pg.evaluate('window.rack.project.mode') == 'arrange', 'mode button reaches the playlist')
        cells = await pg.evaluate('window.rack.project.arr.cells.body.slice(0, 8)')
        check(cells == [-1, -1, 0, 0, 0, 0, 0, 0], f'song chain copied into the playlist ({cells})')
        await pg.click('#arr-loop')
        check(await pg.evaluate('JSON.stringify(window.rack.project.arr.loop)') == '[0,3]', 'loop on (bars 1–4)')
        await pg.locator('.arr-loopctl button').nth(1).click(); await pg.locator('.arr-loopctl button').nth(1).click()
        check(await pg.evaluate('JSON.stringify(window.rack.project.arr.loop)') == '[2,3]', 'loop start stepped to bar 3')
        # paint: Sequence pattern 3 into bar 1, then clear it
        await pg.click('#pat-seq-2')
        c = pg.locator('.acell[data-track="seq"][data-bar="0"]'); await c.click()
        check(await pg.evaluate('window.rack.project.arr.cells.seq[0]') == 2 and await c.text_content() == '3', 'paint a pattern into a bar')
        await c.click(); check(await pg.evaluate('window.rack.project.arr.cells.seq[0]') == -1, 'tap again clears it')
        # automation lane
        await pg.select_option('#auto-param', 'seq|cut'); await pg.click('#auto-add')
        a = pg.locator('.arr .auto').nth(2); bb = await a.bounding_box(); await pg.mouse.click(bb['x'] + 10, bb['y'] + bb['height']*0.2)
        v = await pg.evaluate('window.rack.project.arr.auto[0].v[2]')
        check(v is not None and v > 0.6, f'automation value drawn in bar 3 ({v})')
        await pg.click('#play'); await pg.wait_for_timeout(2600)
        now = await pg.evaluate('[...document.querySelectorAll(".arr .ruler.now")].map(e => e.textContent)')
        check(now in (['3'], ['4']), f'playhead inside the loop ({now})')
        await pg.click('#play'); await pg.wait_for_timeout(200)

        # ----- export (downloads) -----
        async def grab(btn_id, timeout=60000):
            async with pg.expect_download(timeout=timeout) as d: await pg.click(btn_id)
            dl = await d.value; path = os.path.join(OUT, dl.suggested_filename); await dl.save_as(path); return path
        wavp = await grab('#export-wav'); sz = os.path.getsize(wavp)
        check(wavp.endswith('.wav') and sz > 44 + 48000*4*4, f'WAV export ({os.path.basename(wavp)}, {sz//1024} KB)')
        midp = await grab('#export-midi')
        import mido; mf = mido.MidiFile(midp); notes = sum(1 for t in mf.tracks for m in t if m.type == 'note_on')
        check(len(mf.tracks) == 6 and notes > 50, f'MIDI export parses ({len(mf.tracks)} tracks, {notes} notes)')
        zp = await grab('#export-stems', 120000)
        import zipfile; names = zipfile.ZipFile(zp).namelist()
        check(len(names) == 5 and names[0].startswith('01-Sequence'), f'stems zip ({names})')
        jp = await grab('#save-project')
        await pg.evaluate('localStorage.clear()'); await pg.reload(); await pg.wait_for_timeout(400)
        await pg.set_input_files('#open-project', jp); await pg.wait_for_timeout(500)
        st = await pg.evaluate('window.rack.project')
        check(st['mode'] == 'arrange' and st['arr']['loop'] == [2, 3] and len(st['arr']['auto']) == 1, 'saved project opens again (playlist, loop, lane)')

        # ----- audio track -----
        import wave, struct, math
        tone = os.path.join(OUT, 'tone.wav')
        with wave.open(tone, 'wb') as w:
            w.setnchannels(1); w.setsampwidth(2); w.setframerate(44100)
            w.writeframes(b''.join(struct.pack('<h', int(9000*math.sin(i*0.06))) for i in range(44100)))
        await pg.select_option('#add-type', 'audio-clip'); await pg.click('#add-track')
        aid = (await pg.evaluate('window.rack.project.tracks.map(t => t.id)'))[-1]
        await pg.set_input_files('#audio-' + aid, tone); await pg.wait_for_timeout(500)
        lab = await pg.locator(f'section[data-track="{aid}"] .keys .lab').last.text_content()
        check('tone.wav' in lab and '1.0 s' in lab, f'audio file loads ({lab})')
        check(await pg.evaluate(f'window.rack.project.tracks.find(t => t.id === "{aid}").pats[0].s[0]') == 1, 'loading places a start trigger')
        await pg.click('#midi-connect'); await pg.wait_for_timeout(600)
        ms = await pg.locator('.midi-ctl .lab').last.text_content()
        check(len(ms) > 5, f'MIDI connect reports status ({ms})')
        await pg.click('#midi-learn'); await pg.locator('#k-seq-cut').click()
        check('learn' in (await pg.locator('#k-seq-cut').get_attribute('class')), 'MIDI learn arms a knob')
        await pg.click('#midi-learn')

        await pg.evaluate('localStorage.clear()'); await pg.reload(); await pg.wait_for_timeout(400)
        for sk in ['konstrukt', 'hardware', 'bunker', 'rubber']:
            await pg.select_option('#skin', sk); await pg.wait_for_timeout(200)
            if SHOTS: await pg.screenshot(path=os.path.join(OUT, f'body-{sk}.png'), full_page=True)
        await pg.set_viewport_size({'width':390, 'height':800}); await pg.wait_for_timeout(250)
        sw = await pg.evaluate('document.documentElement.scrollWidth')
        check(sw <= 390, f'no sideways scroll on a phone ({sw}px)')
        check(not errs, 'no console errors ' + ('' if not errs else str(errs[:3])))
        await b.close()

        # ----- the studio page: rack picker, your own racks, mixing modules from different racks -----
        b = await p.chromium.launch(args=['--autoplay-policy=no-user-gesture-required'])
        pg = await b.new_page(viewport={'width':1200, 'height':900}); errs3 = []
        pg.on('pageerror', lambda e: errs3.append(str(e)))
        pg.on('console', lambda m: errs3.append(m.text) if m.type == 'error' and 'fonts' not in m.text and 'ERR_' not in m.text else None)
        surl = 'file://' + os.path.join(ROOT, 'dist/studio.html')
        await pg.goto(surl); await pg.evaluate('localStorage.clear(); indexedDB.deleteDatabase("rack-audio")'); await pg.reload(); await pg.wait_for_timeout(500)
        opts = await pg.eval_on_selector_all('#rack-pick option', 'os => os.map(o => o.value)')
        check('body' in opts and 'witch' in opts, f'studio lists the racks ({opts})')
        await pg.select_option('#rack-pick', 'witch'); await pg.wait_for_timeout(500)
        check(await pg.evaluate('document.documentElement.dataset.rack') == 'witch' and await pg.locator('section[data-track="drag"]').count() == 1, 'switch to the Witch Rack')
        await pg.select_option('#starter', 'howls'); await pg.click('#load-starter'); await pg.click('#load-starter')
        await pg.click('#play'); await pg.wait_for_timeout(1500)
        await pg.locator('#hold-tapestop').hover(); await pg.mouse.down(); await pg.wait_for_timeout(300)
        held = await pg.locator('#hold-tapestop').get_attribute('aria-pressed'); await pg.mouse.up(); await pg.click('#play')
        check(held == 'true', 'tape stop holds')
        clip = await pg.evaluate('window.rack.project.uid')
        await pg.wait_for_timeout(500)
        # a Body Rack synth inside the Witch Rack, then save it as your own rack
        await pg.select_option('#add-type', 'ms-mono'); await pg.click('#add-track')
        await pg.click('#rack-save-as'); await pg.fill('#rack-name', 'Coven body'); await pg.click('#rack-name-ok'); await pg.wait_for_timeout(700)
        st = await pg.evaluate('window.rack.project')
        check(st['title'] == 'Coven body' and st['slot'].startswith('mine-') and any(t['type'] == 'ms-mono' for t in st['tracks']), 'save as my rack (with a module from another rack)')
        opts = await pg.eval_on_selector_all('#rack-pick optgroup[label="My racks"] option', 'os => os.map(o => o.textContent)')
        check(opts == ['Coven body'], f'my racks listed ({opts})')
        await pg.select_option('#rack-pick', 'body'); await pg.wait_for_timeout(500)
        check(await pg.evaluate('window.rack.project.rack') == 'body', 'back to the Body Rack')
        await pg.select_option('#rack-pick', st['slot']); await pg.wait_for_timeout(600)
        st2 = await pg.evaluate('window.rack.project')
        check(st2['title'] == 'Coven body' and len(st2['tracks']) == 7, 'my rack reopens as I left it')
        await pg.click('#rack-new'); await pg.fill('#rack-name', 'Blank'); await pg.keyboard.press('Enter'); await pg.wait_for_timeout(600)
        st3 = await pg.evaluate('window.rack.project')
        check(st3['title'] == 'Blank' and len(st3['tracks']) == 0, 'new empty rack')
        await pg.select_option('#add-type', 'trap-kit'); await pg.click('#add-track'); await pg.select_option('#add-type', 'sub-808'); await pg.click('#add-track')
        check(await pg.locator('section[data-track]').count() == 2, 'build an empty rack from the library')
        # audio clips survive a reload
        await pg.select_option('#add-type', 'audio-clip'); await pg.click('#add-track')
        aid = (await pg.evaluate('window.rack.project.tracks.map(t => t.id)'))[-1]
        await pg.set_input_files('#audio-' + aid, os.path.join(OUT, 'tone.wav')); await pg.wait_for_timeout(800)
        await pg.wait_for_timeout(600); await pg.reload(); await pg.wait_for_timeout(1200)
        n = await pg.locator(f'section[data-track="{aid}"]').count()
        if not n: print('   state after reload:', await pg.evaluate('[window.rack.project.slot, window.rack.project.tracks.map(t => t.id)]'))
        lab = await pg.locator(f'section[data-track="{aid}"] .keys .lab').last.text_content() if n else ''
        check('tone.wav' in lab, f'audio clip still there after a reload ({lab})')
        await pg.click('#rack-delete'); await pg.click('#rack-delete'); await pg.wait_for_timeout(500)
        mine = await pg.evaluate('JSON.parse(localStorage.getItem("rack.mine")).map(m => m.name)')
        check(mine == ['Coven body'], f'delete my rack ({mine})')
        check(not errs3, 'no studio errors ' + str(errs3[:3]))
        await b.close()

        # recording with a fake microphone
        b = await p.chromium.launch(args=['--autoplay-policy=no-user-gesture-required', '--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream'])
        pg = await b.new_page(); errs2 = []; pg.on('pageerror', lambda e: errs2.append(str(e)))
        await pg.goto(url); await pg.evaluate('localStorage.clear()'); await pg.reload(); await pg.wait_for_timeout(400)
        await pg.select_option('#add-type', 'audio-clip'); await pg.click('#add-track')
        aid = (await pg.evaluate('window.rack.project.tracks.map(t => t.id)'))[-1]
        await pg.click('#rec-' + aid); await pg.wait_for_timeout(4300); await pg.click('#rec-' + aid); await pg.wait_for_timeout(500)
        lab = await pg.locator(f'section[data-track="{aid}"] .keys .lab').last.text_content()
        secs = float(lab.split('·')[1].strip().split(' ')[0]) if '·' in lab else 0
        bar = 60/124*4
        check(lab.startswith('Take') and abs(secs/bar - round(secs/bar)) < 0.05 and round(secs/bar) >= 1, f'recording a take trimmed to whole bars ({lab})')
        check(not errs2, 'no errors while recording ' + str(errs2[:2]))
        await b.close()
    print(f'{len(fails)} failure(s)' if fails else 'all browser checks passed')
    sys.exit(1 if fails else 0)
asyncio.run(main())
