#!/usr/bin/env python3
"""Ein Beispielszenario aus demos/greenfoot/<Ordner> in greenfoot/data/scenarios.js einbetten (Szenario ▾ → Beispiele).

Aufruf im Repo-Ordner:
    python3 tools/szenarien/einbetten.py demos/greenfoot/KraterRover --id kraterrover --name "Krater-Rover (Mars)"
    python3 tools/szenarien/einbetten.py --entfernen lta

Ein vorhandener Eintrag mit derselben id wird ersetzt (Position bleibt), sonst hinten angehängt.
--ersetzt <id>: den Eintrag <id> an dieser Stelle durch das neue Szenario ersetzen.
Übernommen werden *.java, images/*, sounds/*, README.TXT und project.greenfoot.
"""
import argparse, base64, json, mimetypes, os, re, sys

DATEI = 'greenfoot/data/scenarios.js'
MIME = {'.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.gif': 'image/gif', '.wav': 'audio/wav', '.mp3': 'audio/mpeg'}


def lesen():
    t = open(DATEI, encoding='utf-8').read()
    m = re.search(r'WG\.SCENARIOS=(\[.*\]);?\s*$', t, re.S)
    if not m: sys.exit(f'{DATEI}: WG.SCENARIOS=[…] nicht gefunden')
    return t[:m.start(1)], json.loads(m.group(1))


def schreiben(kopf, liste):
    open(DATEI, 'w', encoding='utf-8').write(kopf + json.dumps(liste, ensure_ascii=False, separators=(',', ':')) + ';\n')


def daten_uri(pfad):
    return f'data:{MIME.get(os.path.splitext(pfad)[1].lower(), "application/octet-stream")};base64,' + base64.b64encode(open(pfad, 'rb').read()).decode()


def eintrag(ordner, sid, name):
    def ordnerdateien(u):
        p = os.path.join(ordner, u)
        return {n: daten_uri(os.path.join(p, n)) for n in sorted(os.listdir(p))} if os.path.isdir(p) else {}
    text = lambda n: open(os.path.join(ordner, n), encoding='utf-8').read() if os.path.exists(os.path.join(ordner, n)) else ''
    files = {n: text(n) for n in sorted(os.listdir(ordner)) if n.endswith('.java')}
    if not files: sys.exit(f'{ordner}: keine .java-Dateien')
    return {'id': sid, 'name': name, 'files': files, 'images': ordnerdateien('images'), 'sounds': ordnerdateien('sounds'),
            'props': {}, 'readme': text('README.TXT'), 'project': text('project.greenfoot')}


def main():
    ap = argparse.ArgumentParser(); ap.add_argument('ordner', nargs='?'); ap.add_argument('--id'); ap.add_argument('--name')
    ap.add_argument('--ersetzt'); ap.add_argument('--entfernen')
    a = ap.parse_args()
    kopf, liste = lesen()
    if a.entfernen:
        neu = [s for s in liste if s['id'] != a.entfernen]
        if len(neu) == len(liste): sys.exit(f'{a.entfernen}: nicht vorhanden')
        schreiben(kopf, neu); print(f'entfernt: {a.entfernen}'); return
    if not (a.ordner and a.id and a.name): ap.error('ordner, --id und --name angeben')
    e = eintrag(a.ordner, a.id, a.name)
    ids = [s['id'] for s in liste]
    ziel = a.ersetzt if a.ersetzt in ids else a.id
    if ziel in ids:
        liste[ids.index(ziel)] = e
        if a.ersetzt and a.id in ids and a.id != a.ersetzt: liste = [s for i, s in enumerate(liste) if not (s['id'] == a.id and i != ids.index(ziel))]
    else: liste.append(e)
    schreiben(kopf, liste)
    print(f'eingebettet: {a.id} ({len(e["files"])} Klassen, {len(e["images"])} Bilder) → {DATEI}')


if __name__ == '__main__':
    main()
