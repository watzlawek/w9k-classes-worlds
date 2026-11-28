import os
import functools, http.server, socketserver, threading, json
from playwright.sync_api import sync_playwright
class Q(http.server.SimpleHTTPRequestHandler):
    def log_message(self,*a): pass
srv=socketserver.ThreadingTCPServer(('127.0.0.1',0),functools.partial(Q,directory=os.path.abspath(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', '..')))); threading.Thread(target=srv.serve_forever,daemon=True).start()
URL='http://127.0.0.1:%d/bluej.html'%srv.server_address[1]; log={}
with sync_playwright() as pw:
    pg=pw.chromium.launch(executable_path='/opt/pw-browsers/chromium').new_page(viewport={'width':1280,'height':860})
    pg.goto(URL); pg.wait_for_function('window.wgApp && window.WG',timeout=30000); pg.wait_for_timeout(1200)
    comp=lambda: pg.locator('button.wg-compile-btn').filter(visible=True).first.click()
    cls=lambda n: pg.locator('svg g', has=pg.locator('text.bj-class-name', has_text=n)).last
    pg.get_by_role('button',name='Projekt ▾').click(); pg.wait_for_timeout(300); pg.get_by_text('Beispiele',exact=True).hover(); pg.wait_for_timeout(300); pg.get_by_text('Konto (Einstieg)').click(); pg.wait_for_timeout(1200); comp(); pg.wait_for_timeout(1200)
    cls('Konto').click(button='right'); pg.wait_for_timeout(300); pg.locator('.wg-menu-label', has_text='new Konto(String inhaber)').click(); pg.wait_for_timeout(300)
    pg.locator('.wg-overlay input').last.fill('Ada'); pg.locator('.wg-overlay button', has_text='OK').click(); pg.wait_for_timeout(600)
    log['ohne_quotes']=pg.evaluate("Array.from(document.querySelectorAll('.wg-overlay')).map(o=>o.innerText)")
    pg.screenshot(path='shots/c01_ohne_quotes.png')
    if pg.locator('.wg-overlay button', has_text='Abbrechen').count(): pg.locator('.wg-overlay button', has_text='Abbrechen').click()
    # Zaehler
    pg.get_by_role('button',name='Projekt ▾').click(); pg.wait_for_timeout(300); pg.get_by_text('Neues Projekt…').click(); pg.wait_for_timeout(300); pg.keyboard.press('Control+a'); pg.keyboard.type('Zaehler-Test'); pg.keyboard.press('Enter'); pg.wait_for_timeout(1000)
    pg.locator('.bj-toolbar button', has_text='Neue Klasse').click(); pg.wait_for_timeout(300); pg.keyboard.type('Zaehler'); pg.locator('.wg-overlay button', has_text='OK').click(); pg.wait_for_timeout(1200)
    log['rep']=pg.evaluate("""() => { const cm=wgApp.editor.cm; const v=cm.getValue(); const a=v.indexOf('    /**\\n     * Ein Beispiel einer Methode'); const e=v.lastIndexOf('}');
       cm.replaceRange('    /**\\n     * Erhöht den Zähler um 1.\\n     */\\n    public void erhoehen()\\n    {\\n        x = x + 1;\\n    }\\n\\n    /**\\n     * Gibt den Zählerstand zurück.\\n     */\\n    public int gibStand()\\n    {\\n        return x;\\n    }\\n', cm.posFromIndex(a), cm.posFromIndex(e));
       const w=cm.getValue(); const i=w.indexOf('public void erhoehen'); cm.scrollIntoView(cm.posFromIndex(i),200); return w.slice(a-10); }""")
    pg.screenshot(path='shots/c02_zaehler_code.png')
    comp(); pg.wait_for_timeout(1500); log['status']=pg.evaluate("(document.querySelector('.wg-compile-status')||{}).textContent")
    pg.locator('button', has_text='✕').filter(visible=True).first.click(); pg.wait_for_timeout(500)
    cls('Zaehler').click(button='right'); pg.wait_for_timeout(300); pg.locator('.wg-menu-label', has_text='new Zaehler()').click(); pg.wait_for_timeout(300)
    if pg.locator('.wg-overlay').count(): pg.locator('.wg-overlay button', has_text='OK').click()
    pg.wait_for_timeout(500)
    o=pg.locator('.bj-obj').nth(0)
    for k in range(3): o.click(button='right'); pg.wait_for_timeout(250); pg.locator('.wg-menu-label', has_text='void erhoehen()').click(); pg.wait_for_timeout(350)
    o.click(button='right'); pg.wait_for_timeout(250); pg.locator('.wg-menu-label', has_text='int gibStand()').click(); pg.wait_for_timeout(600)
    pg.screenshot(path='shots/c03_zaehler_ergebnis.png')
    log['ergebnis']=pg.evaluate("Array.from(document.querySelectorAll('.wg-overlay')).map(o=>o.innerText)")
    print(json.dumps(log,ensure_ascii=False,indent=1))
