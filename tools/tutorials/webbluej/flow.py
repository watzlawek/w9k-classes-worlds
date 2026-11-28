import os
"""Screenshots für das W9K-Classes-Tutorial (Playwright, lokales WebGreenfoot-Repo)."""
import functools, http.server, socketserver, threading, json, sys
from playwright.sync_api import sync_playwright
REPO = sys.argv[1] if len(sys.argv) > 1 else os.path.abspath(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', '..'))
class Q(http.server.SimpleHTTPRequestHandler):
    def log_message(self,*a): pass
srv=socketserver.ThreadingTCPServer(('127.0.0.1',0),functools.partial(Q,directory=REPO)); threading.Thread(target=srv.serve_forever,daemon=True).start()
URL='http://127.0.0.1:%d/bluej.html'%srv.server_address[1]
S='shots/'; log={}
def shot(pg,n,wait=450): pg.wait_for_timeout(wait); pg.screenshot(path=S+n+'.png'); print('shot',n)
with sync_playwright() as pw:
    br=pw.chromium.launch(executable_path='/opt/pw-browsers/chromium')
    ctx=br.new_context(viewport={'width':1280,'height':860}, locale='de-DE', accept_downloads=True); pg=ctx.new_page()
    errs=[]; pg.on('pageerror',lambda e: errs.append(str(e)))
    pg.goto(URL); pg.wait_for_function('window.wgApp && window.WG',timeout=30000); pg.wait_for_timeout(1200)
    shot(pg,'b00_start')
    menu=lambda: (pg.get_by_role('button',name='Projekt ▾').click(), pg.wait_for_timeout(300))
    comp=lambda: pg.locator('button.wg-compile-btn').filter(visible=True).first.click()
    cls=lambda n: pg.locator('svg g', has=pg.locator('text.bj-class-name', has_text=n)).last
    menu(); pg.get_by_text('Beispiele',exact=True).hover(); pg.wait_for_timeout(300); shot(pg,'b01_beispiele')
    pg.get_by_text('Konto (Einstieg)').click(); pg.wait_for_timeout(1500); comp(); pg.wait_for_timeout(1500)
    shot(pg,'b02_oberflaeche')
    log['boxes']=pg.evaluate('''() => { const r=e=>{ if(!e) return null; const b=e.getBoundingClientRect(); return [Math.round(b.x),Math.round(b.y),Math.round(b.width),Math.round(b.height)]; };
      const btn=t=>Array.from(document.querySelectorAll('button')).find(b=>b.textContent.trim().startsWith(t) && b.offsetParent);
      return { menu: r(btn('Projekt ▾')), hilfe: r(btn('Hilfe')), name: r(document.querySelector('.wg-projname')), toolbar: r(document.querySelector('.bj-toolbar')),
        diagram: r(document.querySelector('.bj-diagram-scroll')), bench: r(document.querySelector('.bj-bench')), terminal: r(document.querySelector('.wg-term-body')),
        legend: r(document.querySelector('.bj-legend')), status: r(document.querySelector('.wg-compile-status')) }; }''')
    cls('Konto').click(button='right'); shot(pg,'b03_klassenmenu')
    pg.get_by_text('new Konto(String inhaber)').click(); pg.wait_for_timeout(400)
    inputs=pg.locator('.wg-overlay input'); log['n_inputs']=inputs.count()
    inputs.last.fill('"Ada"'); shot(pg,'b04_new_dialog')
    pg.locator('.wg-overlay button', has_text='OK').click(); pg.wait_for_timeout(600)
    cls('Konto').click(button='right'); pg.wait_for_timeout(300); pg.get_by_text('new Konto(String inhaber)').click(); pg.wait_for_timeout(400)
    pg.locator('.wg-overlay input').last.fill('"Alan"'); pg.locator('.wg-overlay button', has_text='OK').click(); pg.wait_for_timeout(600)
    shot(pg,'b05_objektleiste')
    log['objs']=pg.evaluate("Array.from(document.querySelectorAll('.bj-obj')).map(o=>o.dataset.name)")
    o1=pg.locator('.bj-obj').nth(0)
    o1.click(button='right'); shot(pg,'b06_objektmenu')
    pg.get_by_text('void einzahlen(double betrag)').click(); pg.wait_for_timeout(400); pg.locator('.wg-overlay input').last.fill('100'); shot(pg,'b07_param')
    pg.locator('.wg-overlay button', has_text='OK').click(); pg.wait_for_timeout(600)
    o1.click(button='right'); pg.wait_for_timeout(300); pg.get_by_text('double getKontostand()').click(); pg.wait_for_timeout(600); shot(pg,'b08_ergebnis')
    pg.locator('.wg-overlay button', has_text='Schließen').click(); pg.wait_for_timeout(300)
    o1.click(button='right'); pg.wait_for_timeout(300); pg.get_by_text('boolean ueberweisen(Konto ziel, double betrag)').click(); pg.wait_for_timeout(400)
    ins=pg.locator('.wg-overlay input'); log['ueb_inputs']=ins.count(); ins.nth(ins.count()-2).fill(log['objs'][1]); ins.last.fill('40'); shot(pg,'b09_objekt_param')
    pg.locator('.wg-overlay button', has_text='OK').click(); pg.wait_for_timeout(600); shot(pg,'b09b_ueb_ergebnis')
    if pg.locator('.wg-overlay').count(): pg.locator('.wg-overlay button', has_text='Schließen').click(); pg.wait_for_timeout(300)
    pg.locator('.bj-obj').nth(1).dblclick(); pg.wait_for_timeout(600); shot(pg,'b10_inspektor')
    if pg.locator('.wg-overlay').count(): pg.locator('.wg-overlay button', has_text='Schließen').click(); pg.wait_for_timeout(300)
    # main
    cls('Bank').click(button='right'); pg.wait_for_timeout(300); shot(pg,'b11_bank_menu')
    pg.locator('.wg-menu-label', has_text='void main(String[] args)').click(); pg.wait_for_timeout(400)
    if pg.locator('.wg-overlay').count(): shot(pg,'b11b_main_dialog'); pg.locator('.wg-overlay button', has_text='OK').click()
    pg.wait_for_timeout(1500); shot(pg,'b12_main_ausgabe')
    log['term1']=pg.evaluate("document.querySelector('.wg-term-body').innerText")
    # Editor
    cls('Konto').dblclick(); pg.wait_for_timeout(1200)
    REP = """([a,b,ch]) => { const cm=wgApp.editor.cm; const v=cm.getValue(); const i=v.indexOf(a); if(i<0) return false;
      const from=cm.posFromIndex(i), to=cm.posFromIndex(i+a.length); cm.replaceRange(b,from,to); cm.focus();
      cm.setCursor({line:from.line, ch: ch}); cm.scrollIntoView({line:from.line,ch:0},250); return from.line; }"""
    log['rep1']=pg.evaluate(REP, ['" €"', '" Euro"', 20]); pg.wait_for_timeout(300); shot(pg,'b13_editor')
    comp(); pg.wait_for_timeout(1500); shot(pg,'b14_kompiliert')
    log['objs_after_compile']=pg.evaluate("document.querySelectorAll('.bj-obj').length")
    log['rep2']=pg.evaluate(REP, ['kontostand = kontostand + betrag;', 'kontostand = kontostand + betrag', 45]); comp(); pg.wait_for_timeout(1500); shot(pg,'b15_fehler')
    log['fehler']=pg.evaluate("document.querySelector('.wg-term-body').innerText.slice(-300)")
    pg.evaluate(REP, ['kontostand = kontostand + betrag\n', 'kontostand = kontostand + betrag;\n', 45]); comp(); pg.wait_for_timeout(1500)
    log['fix']=pg.evaluate("(document.querySelector('.wg-compile-status')||{}).textContent")
    pg.keyboard.press('Control+s'); shot(pg,'b16_gespeichert',300)
    # main ergänzen
    pg.locator('button', has_text='✕').filter(visible=True).first.click(); pg.wait_for_timeout(600)
    cls('Bank').dblclick(); pg.wait_for_timeout(1000)
    log['rep3']=pg.evaluate(REP, ['        bank.kontenAuflisten();', '        b.einzahlen(25);\n        bank.kontenAuflisten();', 8])
    pg.wait_for_timeout(300); shot(pg,'b17_main_code')
    comp(); pg.wait_for_timeout(1500)
    if pg.locator('.wg-term-head button, button', has_text='Leeren').count(): pg.locator('button', has_text='Leeren').filter(visible=True).first.click()
    pg.locator('button', has_text='✕').filter(visible=True).first.click(); pg.wait_for_timeout(600)
    cls('Bank').click(button='right'); pg.wait_for_timeout(300); pg.locator('.wg-menu-label', has_text='void main(String[] args)').click(); pg.wait_for_timeout(400)
    if pg.locator('.wg-overlay').count(): pg.locator('.wg-overlay button', has_text='OK').click()
    pg.wait_for_timeout(1500); shot(pg,'b18_main_neu'); log['term2']=pg.evaluate("document.querySelector('.wg-term-body').innerText")
    # Umbenennen, Liste, ZIP
    pg.locator('.wg-projname').click(); pg.wait_for_timeout(300); pg.keyboard.press('Control+a'); pg.keyboard.type('Konto-Mustermann'); shot(pg,'b19_umbenennen'); pg.keyboard.press('Enter'); pg.wait_for_timeout(500)
    menu(); pg.get_by_text('Gespeicherte Projekte…').click(); shot(pg,'b20_liste'); pg.locator('.wg-overlay button', has_text='Schließen').click(); pg.wait_for_timeout(300)
    menu(); pg.get_by_text('Als ZIP speichern').hover(); shot(pg,'b21_zip_menu')
    with pg.expect_download() as d: pg.get_by_text('Als ZIP speichern').click()
    zp='/tmp/'+d.value.suggested_filename; d.value.save_as(zp); log['zipname']=d.value.suggested_filename; log['zipitems']=__import__('zipfile').ZipFile(zp).namelist()
    pg.wait_for_timeout(500)
    # Neues Projekt
    menu(); pg.get_by_text('Neues Projekt…').click(); pg.wait_for_timeout(300); pg.keyboard.press('Control+a'); pg.keyboard.type('Zaehler-Mustermann'); shot(pg,'b22_neu'); pg.keyboard.press('Enter'); pg.wait_for_timeout(1200)
    shot(pg,'b23_leer')
    pg.locator('.bj-toolbar button', has_text='Neue Klasse').click(); pg.wait_for_timeout(300); pg.keyboard.type('Zaehler')
    log['kinds']=pg.evaluate("Array.from(document.querySelectorAll('.wg-overlay select')[0].options).map(o=>o.textContent)")
    shot(pg,'b24_neue_klasse'); pg.locator('.wg-overlay button', has_text='OK').click(); pg.wait_for_timeout(1200)
    shot(pg,'b25_klasse_da')
    if pg.locator('button', has_text='✕').filter(visible=True).count(): pg.locator('button', has_text='✕').filter(visible=True).first.click(); pg.wait_for_timeout(500)
    comp(); pg.wait_for_timeout(1500)
    cls('Zaehler').click(button='right'); pg.wait_for_timeout(300); pg.locator('.wg-menu-label', has_text='new Zaehler()').click(); pg.wait_for_timeout(400)
    if pg.locator('.wg-overlay').count(): pg.locator('.wg-overlay button', has_text='OK').click()
    pg.wait_for_timeout(500)
    pg.locator('.bj-obj').nth(0).click(button='right'); pg.wait_for_timeout(300); pg.locator('.wg-menu-label', has_text='int beispielMethode(int y)').click(); pg.wait_for_timeout(300)
    pg.locator('.wg-overlay input').last.fill('5'); pg.locator('.wg-overlay button', has_text='OK').click(); pg.wait_for_timeout(600); shot(pg,'b26_ergebnis_neu')
    if pg.locator('.wg-overlay').count(): pg.locator('.wg-overlay button', has_text='Schließen').click(); pg.wait_for_timeout(300)
    # ZIP öffnen
    menu()
    with pg.expect_file_chooser() as fc: pg.get_by_text('Projekt öffnen (ZIP)…').click()
    fc.value.set_files(zp); pg.wait_for_timeout(2000); shot(pg,'b27_importiert',100)
    menu(); pg.get_by_text('Gespeicherte Projekte…').click(); shot(pg,'b28_liste2')
    log['liste2']=pg.evaluate("Array.from(document.querySelectorAll('.wg-list-row')).map(r=>r.innerText.replace(/\\n/g,' | '))")
    pg.locator('.wg-overlay button', has_text='Schließen').click(); pg.wait_for_timeout(300)
    menu(); pg.get_by_text('Beispiele',exact=True).hover(); pg.wait_for_timeout(300); pg.get_by_text('Konto (Einstieg)').click(); pg.wait_for_timeout(800); shot(pg,'b29_beispiel_erneut')
    log['errs']=errs; print(json.dumps(log,ensure_ascii=False,indent=1))
