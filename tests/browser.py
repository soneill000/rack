"""Browser checks for a built rack (default dist/body.html): song chain, LEDs, edits, presets, patch bay,
kit relabel, save/reload, migration of an old save, skins, phone width. Screenshots go to tests/out/.
Given dist/dungeon.html it runs the Dungeon Rack's checks instead.
    python3 tests/browser.py [dist/body.html | dist/dungeon.html] [--shots]"""
import asyncio, json, os, sys, pathlib
if hasattr(sys.stdout, 'reconfigure'): sys.stdout.reconfigure(encoding='utf-8')   # Windows consoles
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
        url = pathlib.Path(ROOT, page_path).as_uri()
        await pg.goto(url); await pg.wait_for_timeout(600)
        check(await pg.locator('section.panel').count() == 11, 'eleven panels (file, song, playlist, fx, modulation, five tracks, add-a-module)')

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
        check([t['id'] for t in st['tracks']] == ['seq','ms-mono','body','stab','stab-2','voice'] and len(st['fx']) == 7 and await pg.locator('section.panel').count() == 12, 'built rack survives a reload')
        # ----- pedals: effects on one track, under its module -----
        await pg.select_option('#add-pedal-body', 'filter-bank'); await pg.click('#add-pedal-btn-body')
        await pg.select_option('#add-pedal-body', 'drive'); await pg.click('#add-pedal-btn-body')
        ped = await pg.evaluate('window.rack.project.tracks.find(t => t.id === "body").ins.map(f => f.id)')
        check(len(ped) == 2 and ped[0].startswith('filter-bank') and await pg.locator('section[data-track="body"] .pedals .fxbox').count() == 2, f'add two pedals to a track ({ped})')
        check(await pg.locator('section[data-track="seq"] .pedals .fxbox').count() == 0, 'other tracks keep no pedals')
        await pg.locator(f'.pedals .fxbox[data-fx="{ped[1]}"] button[aria-label="Move Drive earlier"]').click()
        ped2 = await pg.evaluate('window.rack.project.tracks.find(t => t.id === "body").ins.map(f => f.id)')
        check(ped2 == [ped[1], ped[0]], f'reorder pedals ({ped2})')
        await pg.locator(f'.pedals .fxbox[data-fx="{ped[0]}"] .knob').first.click()
        await pg.locator(f'#k-{ped[1]}-amount').focus(); await pg.keyboard.press('ArrowUp'); await pg.keyboard.press('ArrowUp')
        check(await pg.evaluate(f'window.rack.project.tracks.find(t => t.id === "body").ins.find(f => f.id === "{ped[1]}").params.amount') > 0.03, 'pedal knob edits its own params')
        await pg.click('#play'); await pg.wait_for_timeout(1000); await pg.click('#play')
        await pg.wait_for_timeout(600); await pg.reload(); await pg.wait_for_timeout(500)
        check(await pg.evaluate('window.rack.project.tracks.find(t => t.id === "body").ins.length') == 2 and await pg.locator('section[data-track="body"] .pedals .fxbox').count() == 2, 'pedals survive a reload')
        await pg.locator(f'.pedals .fxbox[data-fx="{ped[1]}"] button[aria-label="Remove Drive"]').click()
        check(await pg.evaluate('window.rack.project.tracks.find(t => t.id === "body").ins.length') == 1, 'remove a pedal')
        # ----- modulation: an LFO patched to a knob -----
        await pg.select_option('#add-mod', 'lfo'); await pg.click('#add-mod-btn')
        mid = await pg.evaluate('window.rack.project.mods.map(m => m.id)')
        check(mid == ['lfo'] and await pg.locator('.modbox[data-mod="lfo"]').count() == 1, f'add an LFO source ({mid})')
        await pg.locator('#cable-dst').focus()
        await pg.select_option('#cable-dst', 'seq|cut'); await pg.click('#cable-add')
        cab = await pg.evaluate('window.rack.project.cables')
        check(len(cab) == 1 and cab[0]['src'] == 'lfo' and cab[0]['dst'] == 'seq' and cab[0]['k'] == 'cut', f'patch a cable to Sequence cutoff ({cab})')
        check('modded' in (await pg.locator('#k-seq-cut').get_attribute('class')), 'patched knob is marked')
        await pg.locator('#cable-amt-0').fill('-0.4')
        check(await pg.evaluate('window.rack.project.cables[0].amt') == -0.4, 'cable amount edits')
        await pg.select_option('#add-mod', 'step-mod'); await pg.click('#add-mod-btn')
        check(await pg.locator('.modbox[data-mod="step-mod"] input[type=range]').count() == 16, 'step mod shows sixteen steps')
        await pg.locator('#mod-step-step-mod-3').fill('1')
        check(await pg.evaluate('window.rack.project.mods.find(m => m.id === "step-mod").params.v3') == 1, 'step value edits')
        await pg.click('#play'); await pg.wait_for_timeout(1000); await pg.click('#play')
        await pg.wait_for_timeout(600); await pg.reload(); await pg.wait_for_timeout(500)
        check(await pg.evaluate('window.rack.project.mods.length') == 2 and await pg.evaluate('window.rack.project.cables.length') == 1 and await pg.locator('.mcable').count() == 1, 'sources and cables survive a reload')
        await pg.locator('#cable-rm-0').click()
        check(await pg.evaluate('window.rack.project.cables.length') == 0 and 'modded' not in (await pg.locator('#k-seq-cut').get_attribute('class')), 'remove a cable')
        await pg.locator('#cable-dst').focus(); await pg.select_option('#cable-dst', 'seq|cut'); await pg.click('#cable-add')
        await pg.locator('.modbox[data-mod="lfo"] button[aria-label="Remove LFO"]').click()
        check(await pg.evaluate('window.rack.project.cables.length') == 0 and await pg.evaluate('window.rack.project.mods.length') == 1, 'removing a source drops its cables')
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
        surl = pathlib.Path(ROOT, 'dist/studio.html').as_uri()
        await pg.goto(surl); await pg.evaluate('localStorage.clear(); indexedDB.deleteDatabase("rack-audio")'); await pg.reload(); await pg.wait_for_timeout(500)
        opts = await pg.eval_on_selector_all('#rack-pick option', 'os => os.map(o => o.value)')
        check('body' in opts and 'witch' in opts and 'dungeon' in opts, f'studio lists the racks ({opts})')
        await pg.select_option('#rack-pick', 'dungeon'); await pg.wait_for_timeout(500)
        check(await pg.evaluate('document.documentElement.dataset.rack') == 'dungeon' and await pg.locator('section[data-track="atmos"]').count() == 1
              and await pg.locator('.scene > .s-dungeon').evaluate('e => getComputedStyle(e).display') == 'inline', 'switch to the Dungeon Rack (scene drawn)')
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
def tone_wav():
    import wave, struct, math
    path = os.path.join(OUT, 'tone.wav')
    with wave.open(path, 'wb') as w:
        w.setnchannels(1); w.setsampwidth(2); w.setframerate(44100)
        w.writeframes(b''.join(struct.pack('<h', int(9000*math.sin(i*0.06))) for i in range(44100)))
    return path

# ----- the Dungeon Rack page -----
async def dungeon():
    async with async_playwright() as p:
        b = await p.chromium.launch(args=['--autoplay-policy=no-user-gesture-required'])
        pg = await b.new_page(viewport={'width':1200, 'height':900})
        errs = []
        pg.on('pageerror', lambda e: errs.append(str(e)))
        pg.on('console', lambda m: errs.append(m.text) if m.type == 'error' and 'fonts' not in m.text and 'ERR_' not in m.text else None)
        url = pathlib.Path(ROOT, page_path).as_uri()
        await pg.goto(url); await pg.evaluate('localStorage.clear(); indexedDB.deleteDatabase("rack-audio")'); await pg.reload(); await pg.wait_for_timeout(600)
        check(await pg.locator('section.panel').count() == 12, 'twelve panels (file, song, playlist, fx, modulation, six tracks, add-a-module)')
        st = await pg.evaluate('window.rack.project')
        check([t['type'] for t in st['tracks']] == ['home-keys','home-pad','chip-channel','drone-bass','dungeon-kit','atmosphere'], 'six Dungeon modules')
        check([f['type'] for f in st['fx']] == ['crush','filter','ensemble','echo','hall-reverb'] and [f['type'] for f in st['master']] == ['cassette'], 'the Vault: bus effects and the cassette')
        nos = await pg.eval_on_selector_all('section[data-track] .plate .no', 'es => es.map(e => e.textContent)')
        check(nos == ['I','II','III','IV','V','VI'], f'roman numerals ({nos})')
        check(await pg.locator('#s-echo-time option[value="12"]').count() == 1, 'echo offers 3/4')

        # starter + song chain (Keller: 126 bpm, first section 2 bars = 3.8 s)
        await pg.select_option('#starter', 'keller'); await pg.click('#load-starter'); await pg.click('#load-starter')
        await pg.click('#play'); await pg.wait_for_timeout(4700)
        cur = await pg.eval_on_selector_all('.entry', 'es => es.findIndex(e => e.classList.contains("cur"))')
        check(cur == 1, f'song chain advanced to section 2 (got {cur + 1})')
        lit = await pg.eval_on_selector_all('.led.now', 'e => e.length')
        check(lit >= 6, f'step LEDs lit on every grid ({lit})')
        await pg.click('#play'); await pg.wait_for_timeout(200)

        # Pad: G major brush at step 3
        pad = pg.locator('section[data-track="pad"]')
        await pad.locator('.keys .pk').nth(7).click(); await pg.select_option('#quality-pad', '0')
        await pad.locator('.grid .cell').nth(2).click()
        check(await pad.locator('.grid .cell').nth(2).inner_text() == 'G', 'pad chord brush places G major')
        # Keys: step 3, A
        keys = pg.locator('section[data-track="keys"]')
        await keys.locator('.grid .cell').nth(2).click(); await keys.locator('.keys .pk').nth(9).click()
        check((await keys.locator('.grid .cell').nth(2).inner_text()).startswith('A'), 'note entry on Keys')
        # voice preset follows the picker
        await pg.select_option('#s-keys-inst', '6')
        kp = await pg.evaluate('window.rack.project.tracks[0].params')
        check(kp['inst'] == 6 and kp['att'] == 0 and kp['tone'] == .6, 'Keys voice loads its preset (harpsichord)')
        # kits relabel lanes
        await pg.select_option('#s-drums-kit', '2')
        lanes = await pg.locator('section[data-track="drums"] .lane .nm').all_text_contents()
        check(lanes[0] == 'Kick' and lanes[5] == 'Blip', f'8-bit kit relabels lanes ({lanes})')
        await pg.select_option('#s-drums-kit', '0')
        lanes = await pg.locator('section[data-track="drums"] .lane .nm').all_text_contents()
        dp = await pg.evaluate('window.rack.project.tracks[4].params')
        check(lanes[0] == 'War drum' and lanes[6] == 'Gong' and dp['dark'] == .3, f'war drums kit relabels and loads its settings ({lanes[0]}, {lanes[6]})')
        hits = pg.locator('section[data-track="drums"] .hit')
        await hits.nth(16*4 + 1).click(); c1 = await hits.nth(16*4 + 1).get_attribute('class')
        await hits.nth(16*4 + 1).click(); c2 = await hits.nth(16*4 + 1).get_attribute('class')
        check('loud' in c1 and 'soft' in c2, 'drum step cycles loud → soft')
        # Atmosphere: slice brush 3 at step 1, then a tape
        at = pg.locator('section[data-track="atmos"]')
        await at.locator('.keys .pk').nth(2).click(); await at.locator('.grid .cell').nth(0).click()
        check(await at.locator('.grid .cell').nth(0).inner_text() == '3', 'atmosphere slice painted')
        await pg.set_input_files('#tape-atmos', tone_wav()); await pg.wait_for_timeout(600)
        check('tone.wav' in ' '.join(await at.locator('.note').all_text_contents()), 'tape loads into the Atmosphere')
        # knob drag
        k = pg.locator('#k-keys-tone'); await k.scroll_into_view_if_needed(); bb = await k.bounding_box()
        await pg.mouse.move(bb['x'] + bb['width']/2, bb['y'] + 15); await pg.mouse.down(); await pg.mouse.move(bb['x'] + bb['width']/2, bb['y'] + 70); await pg.mouse.up()
        v = await pg.evaluate('window.rack.project.tracks[0].params.tone')
        check(v < 0.4, f'dragging Keys tone down ({v:.2f})')
        # save + reload keeps edits (and the tape)
        await pg.wait_for_timeout(700); await pg.reload(); await pg.wait_for_timeout(900)
        st = await pg.evaluate('window.rack.project')
        tr = {t['id']: t for t in st['tracks']}
        check(tr['keys']['params']['tone'] < 0.4 and tr['keys']['params']['inst'] == 6 and tr['atmos']['pats'][tr['atmos']['cur']]['v'][0] == 3, 'edits survive a reload')
        check('tone.wav' in ' '.join(await pg.locator('section[data-track="atmos"] .note').all_text_contents()), 'tape survives a reload')

        # an old Dungeon Rack save (v1, flat keys) migrates
        await pg.evaluate('localStorage.clear()')
        empty = lambda key, n: {key: [0]*n}
        legacy_state = {'v':1, 'bpm':66, 'skin':'keller', 'mode':'song',
            'params':{'k.inst':7, 'k.tone':.6, 'p.reg':-1, 'ch.wave':3, 'bs.inst':2, 'dr.kit':1, 'dr.timp':41, 'at.tex':6, 'fx.hall':.8, 'fx.wow':.1, 'g.dtime':12, 'fx.ret':.5, 'dm.3':1, 'm4.snd':.66, 'm0.lvl':.4},
            'dev':[{'cur':2, 'pats':[{'n':[62]+[-1]*15}]*8}, {'cur':0, 'pats':[{'r':[3]+[0]*15, 'q':[1]+[0]*15}]*8}, {'cur':0, 'pats':[empty('n', 16)]*8},
                   {'cur':1, 'pats':[{'n':[38]*16}]*8}, {'cur':0, 'pats':[{'l':[[2]+[0]*15]*7}]*8}, {'cur':0, 'pats':[empty('v', 16)]*8}],
            'chain':[{'p':[2,0,-1,1,0,-1], 'bars':2}]}
        await pg.evaluate(f'localStorage.setItem("dungeonrack.v1", {json.dumps(json.dumps(legacy_state))})')
        await pg.reload(); await pg.wait_for_timeout(600)
        st = await pg.evaluate('window.rack.project')
        tr = {t['id']: t for t in st['tracks']}; fx = {f['id']: f for f in st['fx']}
        ok = (st['bpm'] == 66 and tr['keys']['params']['inst'] == 7 and tr['keys']['params']['att'] == .2 and tr['pad']['params']['reg'] == -1 and tr['chip']['params']['wave'] == 3
              and tr['drums']['params']['kit'] == 1 and tr['drums']['params']['timp'] == 41 and tr['drums']['params']['mute.3'] == 1 and tr['drums']['params']['mix.snd'] == .66
              and tr['keys']['params']['mix.lvl'] == .4 and tr['atmos']['params']['tex'] == 6 and fx['hall']['params']['level'] == .8 and fx['echo']['params']['time'] == 12
              and st['master'][0]['params']['wow'] == .1 and st['g']['ret'] == .5 and tr['keys']['cur'] == 2 and st['chain'][0]['p']['bass'] == 1 and st['chain'][0]['p']['chip'] == -1
              and await pg.evaluate('document.documentElement.dataset.skin') == 'keller')
        check(ok, 'old v1 save migrates (tempo, voices, kit, mutes, mix, effects, chain, skin)')
        lanes = await pg.locator('section[data-track="drums"] .lane .nm').all_text_contents()
        check(lanes[1] == 'Clap' and await pg.locator('#s-echo-time').input_value() == '12', 'migrated kit labels and echo time shown')

        # skins: each one draws its own scene
        await pg.evaluate('localStorage.clear()'); await pg.reload(); await pg.wait_for_timeout(400)
        for sk, g in [('dungeon','dungeon'), ('kvlt','kvlt'), ('keller','keller'), ('quest','quest'), ('crypt8','crypt')]:
            await pg.select_option('#skin', sk); await pg.wait_for_timeout(200)
            shown = await pg.eval_on_selector_all('.scene > g', 'gs => gs.filter(g => getComputedStyle(g).display !== "none").map(g => g.getAttribute("class"))')
            check(shown == ['s-' + g], f'{sk} skin shows its scene ({shown})')
            if SHOTS: await pg.screenshot(path=os.path.join(OUT, f'dungeon-{sk}.png'), full_page=True)
        await pg.set_viewport_size({'width':390, 'height':800}); await pg.wait_for_timeout(250)
        sw = await pg.evaluate('document.documentElement.scrollWidth')
        check(sw <= 390, f'no sideways scroll on a phone ({sw}px)')
        check(not errs, 'no console errors ' + ('' if not errs else str(errs[:3])))
        await b.close()
    print(f'{len(fails)} failure(s)' if fails else 'all browser checks passed')
    sys.exit(1 if fails else 0)

if 'dungeon' in os.path.basename(page_path): asyncio.run(dungeon())
else: asyncio.run(main())
