import os
import functools, http.server, socketserver, threading
from playwright.sync_api import sync_playwright
class Q(http.server.SimpleHTTPRequestHandler):
    def log_message(self,*a): pass
srv=socketserver.ThreadingTCPServer(('127.0.0.1',0),functools.partial(Q,directory=os.path.abspath(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', '..')))); threading.Thread(target=srv.serve_forever,daemon=True).start()
with sync_playwright() as pw:
    pg=pw.chromium.launch(executable_path='/opt/pw-browsers/chromium').new_page(viewport={'width':1280,'height':860})
    pg.goto('http://127.0.0.1:%d/bluej.html'%srv.server_address[1]); pg.wait_for_function('window.wgApp && window.WG',timeout=30000); pg.wait_for_timeout(1000)
    comp=lambda: pg.locator('button.wg-compile-btn').filter(visible=True).first.click()
    cls=lambda n: pg.locator('svg g', has=pg.locator('text.bj-class-name', has_text=n)).last
    pg.get_by_role('button',name='Projekt ▾').click(); pg.wait_for_timeout(300); pg.get_by_text('Beispiele',exact=True).hover(); pg.wait_for_timeout(300); pg.get_by_text('Konto (Einstieg)').click(); pg.wait_for_timeout(1000)
    cls('Bank').dblclick(); pg.wait_for_timeout(800)
    print(pg.evaluate("""() => { const cm=wgApp.editor.cm; const v=cm.getValue(); const a='        System.out.println("Gesamt: " + bank.gesamtvermoegen());'; const i=v.indexOf(a)+a.length;
      cm.replaceRange('\\n        System.out.println("Ada hat " + a.getKontostand() + " Euro");', cm.posFromIndex(i)); return i; }"""))
    comp(); pg.wait_for_timeout(1500); pg.locator('button', has_text='✕').filter(visible=True).first.click(); pg.wait_for_timeout(500)
    cls('Bank').click(button='right'); pg.wait_for_timeout(300); pg.locator('.wg-menu-label', has_text='void main(String[] args)').click(); pg.wait_for_timeout(1500)
    print(pg.evaluate("document.querySelector('.wg-term-body').innerText"))
    pg.get_by_role('button',name='Projekt ▾').click(); pg.wait_for_timeout(300); pg.get_by_text('Projekt duplizieren').click(); pg.wait_for_timeout(800); print(pg.evaluate("document.querySelector('.wg-projname').textContent"))
