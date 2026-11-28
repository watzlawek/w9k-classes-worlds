"""Build „W9K Worlds: Szenarien anlegen, bearbeiten und sichern“ (Tutorial EF, ohne Passwortschutz).

Aufruf (im Ordner, der quellen/ enthält):
    python3 quellen/bilder.py <Screenshot-Ordner> quellen/bilder/web     # nur wenn neue Screenshots (flow.py) vorliegen
    python3 quellen/build.py --skill <Repo>/tools/tutorials/vorlage --tools <WebGreenfoot>/tools/codevorlagen

Ergebnis in build/: Tutorial-W9K-Worlds.html (an SuS), Lehrer-Briefing.html (Lehrkraft).
Platzhalter in body.html: [[BILD name]] → quellen/bilder/web/<name>.webp als data:-URI.
Antworten der Kontrollfragen sind bewusst frei aufklappbar (body.unlocked, keine Verschlüsselung).
"""
import argparse, base64, datetime, html, os, re

Q = os.path.dirname(os.path.abspath(__file__)); BASE = os.path.dirname(Q); OUT = os.path.join(BASE, 'build')
ap = argparse.ArgumentParser(); ap.add_argument('--skill', required=True); ap.add_argument('--tools', required=True); a = ap.parse_args()
SK, TOOLS = a.skill, a.tools
TITEL, DATEI = 'W9K Worlds: Szenarien anlegen, bearbeiten und sichern', 'Tutorial-W9K-Worlds.html'
rd = lambda *p: open(os.path.join(*p), encoding='utf-8').read()

css = rd(SK, 'templates/design-system.css') + rd(Q, 'extra.css') + rd(TOOLS, 'bluej-code.css')
css = re.sub(r'/\*.*?\*/', '', css, flags=re.S); css = re.sub(r'\s+', ' ', css)

def bild(m):
    p = os.path.join(Q, 'bilder', 'web', m.group(1) + '.webp')
    return 'data:image/webp;base64,' + base64.b64encode(open(p, 'rb').read()).decode()

JS = '<script>' + rd(TOOLS, 'bluej-code.js') + '</script>' + """<script>
(function () {
  var lb = document.getElementById('lightbox'), big = lb.querySelector('img');
  document.querySelectorAll('.shot img').forEach(function (im) {
    im.addEventListener('click', function () { big.src = im.src; big.alt = im.alt; lb.hidden = false; });
  });
  lb.addEventListener('click', function () { lb.hidden = true; big.removeAttribute('src'); });
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape') lb.hidden = true; });
  var offen = [];
  window.addEventListener('beforeprint', function () { offen = []; document.querySelectorAll('details.solution:not([open])').forEach(function (d) { d.open = true; offen.push(d); }); });
  window.addEventListener('afterprint', function () { offen.forEach(function (d) { d.open = false; }); });
})();
</script>"""

body = re.sub(r'\[\[BILD ([\w-]+)\]\]', bild, rd(Q, 'body.html'))
assert '[[' not in body, re.findall(r'\[\[[^\]]*\]\]', body)
os.makedirs(OUT, exist_ok=True)
page = ('<!DOCTYPE html><html lang="de"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width, initial-scale=1.0">'
        '<title>' + html.escape(TITEL) + '</title><style>' + css + '</style></head>'
        '<body class="unlocked" data-anrede="sie">' + body + JS + '</body></html>')
open(os.path.join(OUT, DATEI), 'w', encoding='utf-8').write(page)

# Lehrer-Briefing (Skill 7a – auch ohne Passwortschutz)
li = lambda xs: '\n'.join('    <li>' + x + '</li>' for x in xs)
t = re.sub(r'<!-- Lehrer-Briefing.*?-->\n', '', rd(SK, 'templates/lehrer-briefing.html'), count=1, flags=re.S)
werte = {
    'TITEL': html.escape(TITEL), 'STAND': datetime.date.today().strftime('%d.%m.%Y'), 'ORDNER': 'tutorial/',
    'BLAETTER': ('      <tr><td><strong>' + html.escape(TITEL) + '</strong><br><code>' + DATEI + '</code></td>'
                 '<td><span class="tag e1">kein Schutz</span></td><td>–</td>'
                 '<td>Tutorial; Antworten der 9 Kontrollfragen frei aufklappbar (gewünscht). Keine Eingabefelder, kein Speichern.</td></tr>'),
    'VORLAGEN': '',
    'WEITERGABE': li(['<code>' + DATEI + '</code> (Lernplattform, Mail, AirDrop) – enthält alle Bilder, funktioniert offline']),
    'NICHT_WEITERGEBEN': li(['<code>Lehrer-Briefing.html</code> (diese Datei)', '<code>quellen/</code> (nur Arbeitsdateien, nichts Geheimes – aber unnötig)']),
    'HINWEISE': li([
        'Screenshots: echte Aufnahmen aus W9K Worlds (Stand Repo 28.11.2026, Chromium, 1280 px). Sieht die online laufende Fassung online anders aus, Screenshots mit <code>quellen/flow.py</code> neu aufnehmen und neu bauen.',
        'Git wird bewusst nicht erklärt; das Menü <strong>Git ▾</strong> ist auf den Screenshots sichtbar.',
        'Geprüfte Abläufe: Beispiel öffnen, Methode mit Parameter, Inspektor, Koordinaten einblenden (⌗ x|y, Rover auf x = 1, y = 4), Objekt platzieren, Reset, Quelltext ändern + Fehler, Strg+S, Umbenennen, ZIP speichern (Dateiname = Szenarioname), ZIP öffnen (legt <em>immer</em> eine weitere Kopie mit gleichem Namen an), Rückfrage beim erneuten Öffnen eines Beispiels, act() mit fahre() (Act/Run, Kompilieren erzeugt die Welt neu) und act() mit fahre(); drehe("rechts") (Kreis über 4 Felder), Neues Szenario, neue Klasse mit Bild, Welt-Hintergrund, Welt speichern.',
        'Speicherort: IndexedDB des Browsers (automatisch 0,8 s nach jeder Änderung). Geteilte Schul-iPads: Szenarien anderer SuS sind in „Gespeicherte Szenarien“ sichtbar und löschbar – ZIP-Sicherung ist deshalb Pflicht.',
        'Direktlinks aus Arbeitsblättern (z. B. Rover-Blatt) öffnen immer ein neues Szenario; darauf verweist Abschnitt 8.']),
    'BAUEN': 'python3 quellen/build.py --skill ../vorlage --tools ../../../tools/codevorlagen',
    'FRUEHER': ''}
for k, v in werte.items():
    assert t.count('[[' + k + ']]') >= 1, k
    t = t.replace('[[' + k + ']]', v)
assert '[[' not in t
open(os.path.join(OUT, 'Lehrer-Briefing.html'), 'w', encoding='utf-8').write(t)
print('fertig:', DATEI, os.path.getsize(os.path.join(OUT, DATEI)), 'Bytes')
