import os
import functools, http.server, socketserver, threading, json
from playwright.sync_api import sync_playwright
class Q(http.server.SimpleHTTPRequestHandler):
    def log_message(self,*a): pass
srv=socketserver.ThreadingTCPServer(('127.0.0.1',0),functools.partial(Q,directory=os.path.abspath(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', '..')))); threading.Thread(target=srv.serve_forever,daemon=True).start()
URL='http://127.0.0.1:%d/index.html'%srv.server_address[1]
S='shots/'; log={}
def shot(pg,n,wait=450): pg.wait_for_timeout(wait); pg.screenshot(path=S+n+'.png'); print('shot',n)
with sync_playwright() as pw:
    br=pw.chromium.launch(executable_path='/opt/pw-browsers/chromium')
    ctx=br.new_context(viewport={'width':1280,'height':880}, locale='de-DE', accept_downloads=True); pg=ctx.new_page()
    errs=[]; pg.on('pageerror',lambda e: errs.append(str(e)))
    pg.goto(URL); pg.wait_for_function('window.wgApp && window.WG',timeout=30000); pg.wait_for_timeout(1200)
    shot(pg,'f00_start')
    menu=lambda: (pg.get_by_role('button',name='Szenario ▾').click(), pg.wait_for_timeout(300))
    comp=lambda: pg.locator('button.wg-compile-btn').filter(visible=True).first.click()
    menu(); pg.get_by_text('Beispiele',exact=True).hover(); pg.wait_for_timeout(300); shot(pg,'f01_beispiele')
    pg.get_by_text('Krater-Rover (Mars)').click(); pg.wait_for_timeout(1500); comp(); pg.wait_for_timeout(1500)
    shot(pg,'f02_oberflaeche')
    log['boxes']=pg.evaluate('''() => { const r=e=>{ if(!e) return null; const b=e.getBoundingClientRect(); return [b.x,b.y,b.width,b.height]; };
      const btn=t=>Array.from(document.querySelectorAll('button')).find(b=>b.textContent.trim().startsWith(t) && b.offsetParent);
      return { menu: r(btn('Szenario')), bearbeiten: r(btn('Bearbeiten')), steuerung: r(btn('Steuerung')), name: r(document.querySelector('.wg-projname')),
        welt: r(document.querySelector('canvas.wg-world')), controls: r(document.querySelector('.wg-controls')),
        klassen: r(Array.from(document.querySelectorAll('div,section')).find(d=>d.textContent.trim().startsWith('Klassen') && d.offsetParent && d.getBoundingClientRect().x>900 && d.getBoundingClientRect().height>300)),
        kompilieren: r(Array.from(document.querySelectorAll('button.wg-compile-btn')).find(b=>true && b.offsetParent)),
        terminal: r(document.querySelector('.wg-term-body')), plus: r(btn('+ Klasse')) }; }''')
    box=pg.locator('canvas.wg-world').bounding_box(); cell=lambda x,y:(box['x']+x*50+25, box['y']+y*50+25)
    pg.mouse.click(*cell(1,5),button='right'); shot(pg,'f03_rover_menu')
    pg.get_by_text('void drehe(String richtung)').click(); pg.wait_for_timeout(300); pg.keyboard.type('"links"'); shot(pg,'f04_param')
    pg.keyboard.press('Enter'); pg.wait_for_timeout(1200)
    pg.mouse.click(*cell(1,5),button='right'); pg.wait_for_timeout(300); pg.get_by_text('void fahre()').click(); pg.wait_for_timeout(1500)
    shot(pg,'f05_gefahren')
    pg.get_by_text('Gestein',exact=True).first.click(); shot(pg,'f06_klassenmenu')
    pg.get_by_text('new Gestein()').click(); pg.wait_for_timeout(300); pg.mouse.click(*cell(4,2)); pg.wait_for_timeout(2500)
    shot(pg,'f07_platziert')
    pg.mouse.click(*cell(1,4),button='right'); pg.wait_for_timeout(300); pg.get_by_text('Inspizieren').click(); shot(pg,'f08_inspektor')
    pg.keyboard.press('Escape'); pg.wait_for_timeout(300)
    if pg.locator('.wg-overlay').count(): pg.locator('.wg-overlay button', has_text='Schließen').click()
    # Koordinaten einblenden, Maus auf dem Rover (1|4)
    pg.locator('.wg-controls button', has_text='x|y').click(); pg.mouse.move(*cell(3,7)); pg.wait_for_timeout(150); pg.mouse.move(*cell(1,4), steps=4); shot(pg,'f08b_koordinaten')
    log['koordinaten']=pg.evaluate("wgApp.hoverCell")
    pg.locator('.wg-controls button', has_text='x|y').click(); pg.mouse.move(1100,780); pg.wait_for_timeout(200)
    pg.get_by_role('button',name='Steuerung ▾').click(); shot(pg,'f09_steuerung'); pg.keyboard.press('Escape'); pg.mouse.click(1100,780)
    pg.locator('button', has_text='Reset').filter(visible=True).first.click(); pg.wait_for_timeout(1200); shot(pg,'f10_reset')
    # Editor
    pg.get_by_text('Rover',exact=True).first.dblclick(); pg.wait_for_timeout(1200)
    ln=pg.evaluate("""() => { const cm=wgApp.editor.cm; const v=cm.getValue().split('\\n'); const i=v.findIndex(l=>l.includes('Warte auf Befehle')); cm.scrollIntoView({line:i,ch:0},200); cm.setCursor({line:i,ch:0}); return i; }""")
    shot(pg,'f11_editor')
    REP = """([a,b,ch]) => { const cm=wgApp.editor.cm; const v=cm.getValue(); const i=v.indexOf(a); if(i<0) return false;
      const from=cm.posFromIndex(i), to=cm.posFromIndex(i+a.length); cm.replaceRange(b,from,to); cm.focus();
      cm.setCursor({line:from.line, ch: ch}); cm.scrollIntoView({line:from.line,ch:0},250); return from.line; }"""
    print('rep1', pg.evaluate(REP, ['"Rover gelandet. Warte auf Befehle."', '"Bereit für den Mars"', 37]))
    pg.wait_for_timeout(400); shot(pg,'f12_editor_geaendert')
    comp(); pg.wait_for_timeout(1500); shot(pg,'f13_kompiliert')
    print('rep2', pg.evaluate(REP, ['"Bereit für den Mars");', '"Bereit für den Mars")', 36]))
    comp(); pg.wait_for_timeout(1500); shot(pg,'f14_fehler')
    log['fehlertext']=pg.evaluate("document.querySelector('.wg-term-body').innerText.slice(-600)")
    print('rep3', pg.evaluate(REP, ['"Bereit für den Mars")', '"Bereit für den Mars");', 37]))
    comp(); pg.wait_for_timeout(1500)
    log['nach_fix']=pg.evaluate("(document.querySelector('.wg-compile-status')||{}).textContent")
    pg.keyboard.press('Control+s'); shot(pg,'f15_gespeichert',300)
    pg.locator('button', has_text='✕').filter(visible=True).first.click(); pg.wait_for_timeout(800)
    pg.locator('button', has_text='Reset').filter(visible=True).first.click(); pg.wait_for_timeout(1500); shot(pg,'f16_neue_meldung')
    # Umbenennen
    pg.locator('.wg-projname').click(); pg.wait_for_timeout(300); pg.keyboard.press('Control+a'); pg.keyboard.type('Rover-Mustermann'); shot(pg,'f17_umbenennen')
    pg.keyboard.press('Enter'); pg.wait_for_timeout(500)
    # Gespeicherte Szenarien
    menu(); pg.get_by_text('Gespeicherte Szenarien…').click(); shot(pg,'f18_gespeichert_liste')
    pg.locator('.wg-overlay button', has_text='Schließen').click(); pg.wait_for_timeout(300)
    # ZIP speichern
    menu(); pg.get_by_text('Als ZIP speichern').hover(); shot(pg,'f19_zip_menu')
    with pg.expect_download() as d: pg.get_by_text('Als ZIP speichern').click()
    zp='/tmp/'+d.value.suggested_filename; d.value.save_as(zp); log['zipname']=d.value.suggested_filename
    pg.wait_for_timeout(500)
    # Beispiel erneut öffnen -> Rückfrage
    menu(); pg.get_by_text('Beispiele',exact=True).hover(); pg.wait_for_timeout(300); pg.get_by_text('Krater-Rover (Mars)').click(); pg.wait_for_timeout(1200); shot(pg,'f20_frische_kopie')
    # Neues Szenario
    menu(); pg.get_by_text('Neues Szenario…').click(); pg.wait_for_timeout(300); pg.keyboard.press('Control+a'); pg.keyboard.type('Raumsonde'); shot(pg,'f21_neu')
    pg.keyboard.press('Enter'); pg.wait_for_timeout(1500); shot(pg,'f22_leer')
    pg.locator('button', has_text='+ Klasse').click(); pg.wait_for_timeout(300); pg.keyboard.type('Sonde'); shot(pg,'f23_neue_klasse')
    pg.locator('.wg-overlay button', has_text='Bild wählen').click(); pg.wait_for_timeout(500)
    cats=pg.evaluate("Array.from(document.querySelectorAll('.wg-overlay select option')).map(o=>o.textContent)"); log['cats']=cats
    sel=pg.locator('.wg-overlay select').last
    sel.select_option(label='Bibliothek: transport'); pg.wait_for_timeout(400)
    log['imgs']=pg.evaluate("Array.from(document.querySelectorAll('.wg-imgcell')).map(c=>c.title).slice(0,40)")
    shot(pg,'f24_bild')
    pg.locator('.wg-imgcell[title="rocket.png"]').click(); pg.wait_for_timeout(200); shot(pg,'f24_bild')
    pg.locator('.wg-overlay button', has_text='Übernehmen').last.click(); pg.wait_for_timeout(400)
    shot(pg,'f24b_klasse_mit_bild')
    pg.locator('.wg-overlay button', has_text='Anlegen').click(); pg.wait_for_timeout(1500)
    comp(); pg.wait_for_timeout(1500); shot(pg,'f25_klasse_da')
    if pg.locator('button', has_text='✕').filter(visible=True).count(): pg.locator('button', has_text='✕').filter(visible=True).first.click(); pg.wait_for_timeout(800)
    pg.get_by_text('MyWorld',exact=True).first.click(); pg.wait_for_timeout(300); shot(pg,'f25b_welt_menu')
    pg.get_by_text('Bild festlegen…').click(); pg.wait_for_timeout(400)
    pg.locator('.wg-overlay select').last.select_option(label='Bibliothek: backgrounds'); pg.wait_for_timeout(400)
    pg.locator('.wg-imgcell[title="space1.jpg"]').click(); pg.wait_for_timeout(200); shot(pg,'f25c_hintergrund')
    pg.locator('.wg-overlay button', has_text='Übernehmen').last.click(); pg.wait_for_timeout(800)
    comp(); pg.wait_for_timeout(1200)
    if pg.locator('button', has_text='✕').filter(visible=True).count(): pg.locator('button', has_text='✕').filter(visible=True).first.click(); pg.wait_for_timeout(800)
    box=pg.locator('canvas.wg-world').bounding_box(); log['box2']=box
    pg.get_by_text('Sonde',exact=True).first.click(); pg.wait_for_timeout(300); pg.get_by_text('new Sonde()').click(); pg.wait_for_timeout(300)
    pg.mouse.click(box['x']+200, box['y']+150); pg.wait_for_timeout(2500); shot(pg,'f26_sonde_platziert')
    pg.locator('button', has_text='Welt speichern').filter(visible=True).first.click(); pg.wait_for_timeout(1500); shot(pg,'f27_welt_gespeichert')
    # ZIP wieder öffnen
    menu()
    with pg.expect_file_chooser() as fc: pg.get_by_text('Szenario öffnen (ZIP)…').click()
    fc.value.set_files(zp); pg.wait_for_timeout(2000); shot(pg,'f28_zip_geoeffnet',100)
    menu(); pg.get_by_text('Gespeicherte Szenarien…').click(); shot(pg,'f29_liste2')
    log['liste2']=pg.evaluate("Array.from(document.querySelectorAll('.wg-list-row')).map(r=>r.innerText.replace(/\\n/g,' | '))")
    pg.locator('.wg-overlay button', has_text='Schließen').click(); pg.wait_for_timeout(300)
    menu(); pg.get_by_text('Neues Szenario…').click(); pg.wait_for_timeout(300); pg.keyboard.press('Control+a'); pg.keyboard.type('Test'); pg.keyboard.press('Enter'); pg.wait_for_timeout(1200)
    menu(); pg.get_by_text('Beispiele',exact=True).hover(); pg.wait_for_timeout(300); pg.get_by_text('Krater-Rover (Mars)').click(); shot(pg,'f30_rueckfrage')
    pg.locator('.wg-overlay button', has_text='Gespeicherte öffnen').click(); pg.wait_for_timeout(1500); shot(pg,'f31_gespeicherte_offen')
    log['errs']=errs; print(json.dumps(log,ensure_ascii=False,indent=1))
