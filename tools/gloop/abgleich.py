#!/usr/bin/env python3
"""GLOOP-Abgleich: prüft die Schnittstelle der Erweiterung „GLOOP (3D, BETA)“ gegen ihre Referenz.

    python3 tools/gloop/abgleich.py                 # prüfen (läuft auch in ./deploy.sh --release vor dem Hochladen)
    python3 tools/gloop/abgleich.py --liste         # zusätzlich die Zusätze von W9K Classes auflisten
    python3 tools/gloop/abgleich.py --fingerabdruck # Fingerabdruck der Referenz ausgeben (nach einer GEWOLLTEN Änderung)

Was geprüft wird (ohne Browser, nur Python):
 1. plugins/gloop/gloop-referenz.js ist lesbar; „klassen“ enthält weiterhin genau die Signaturen der
    „Klassen- und Methodenübersicht“ zu GLOOP 3.7 der QUA-LiS NRW (22 Klassen, 216 Signaturen, Fingerabdruck).
    So fällt auf, wenn jemand dort versehentlich etwas ändert oder einen Zusatz in den falschen Block schreibt.
 2. Jede Signatur ist lesbar, keine kommt doppelt vor (auch nicht als „zusatz“).
 3. Zu jedem Methodennamen gibt es in plugins/gloop/gloop-rt.js eine Umsetzung (Suche nach „name(…) {“).
 4. Zu jeder Methode gibt es in plugins/gloop/gloop-doku.js einen Text („name/Stelligkeit“).
Die genaue Prüfung zur Laufzeit (Typen, geerbte Methoden, Parameternamen) macht WG.gloop.pruefe() in der Browser-Konsole
von W9K Classes: ohneUmsetzung und ohneText müssen leer sein.

Die Referenz enthält nur Namen, Typen und Parameternamen – keine Texte aus der Originaldokumentation.
Quelle der Übersicht: https://www.qua-lis.nrw.de/schulentwicklung/unterricht/mint/programmierung-mit-gloop
"""
import hashlib
import json
import os
import re
import sys

HIER = os.path.dirname(os.path.abspath(__file__))
REPO = os.path.normpath(os.path.join(HIER, '..', '..'))
PLUGIN = os.path.join(REPO, 'plugins', 'gloop')

KLASSEN_SOLL = 22
SIGNATUREN_SOLL = 216
# SHA-256 über die sortierten Zeilen „Klasse|Oberklasse|Signatur“ des Blocks „klassen“ (Stand: Übersicht GLOOP 3.7, ausgelesen 01.12.2026)
FINGERABDRUCK = 'b517f255d4fe1d2ba37235ead686b7924a57ff05edd9f1883d9fd0e7538bb33d'

# Wartepunkte setzt der Compiler um (gloop.js: SONDER, $ASYNC_SLEEP) – dazu gibt es keine Funktion in gloop-rt.js
WARTEPUNKTE = {'Sys.warte'}

SIG = re.compile(r'^(static\s+)?(?:([\w\[\]]+)\s+)?(\w+)\((.*)\)$')


def lies(pfad):
    with open(pfad, encoding='utf-8') as f:
        return f.read()


def referenz():
    text = lies(os.path.join(PLUGIN, 'gloop-referenz.js'))
    m = re.search(r'/\*JSON-ANFANG\*/(.*)/\*JSON-ENDE\*/', text, re.S)
    if not m:
        sys.exit('GLOOP-Abgleich: In gloop-referenz.js fehlen die Markierungen JSON-ANFANG/JSON-ENDE.')
    try:
        return json.loads(m.group(1))
    except ValueError as e:
        sys.exit(f'GLOOP-Abgleich: Der JSON-Block in gloop-referenz.js ist nicht lesbar: {e}')


def zerlege(sig):
    """'static void f(double pX, GLVektor pV)' → (statisch, Rückgabetyp oder None, Name, [Typen], [Namen])"""
    m = SIG.match(sig.strip())
    if not m:
        return None
    teile = [p.split() for p in m.group(4).split(',')] if m.group(4).strip() else []
    if any(len(t) != 2 for t in teile):
        return None
    return bool(m.group(1)), m.group(2), m.group(3), [t[0] for t in teile], [t[1] for t in teile]


def fingerabdruck(klassen):
    zeilen = sorted(f"{n}|{k.get('ober', '')}|{s}" for n, k in klassen.items() for s in k['signaturen'])
    return hashlib.sha256('\n'.join(zeilen).encode('utf-8')).hexdigest()


def main():
    ref = referenz()
    klassen, zusatz, zusatz_klassen = ref.get('klassen', {}), ref.get('zusatz', {}), ref.get('zusatzKlassen', {})
    fa = fingerabdruck(klassen)
    if '--fingerabdruck' in sys.argv:
        print(fa)
        return 0
    fehler = []
    n_sig = sum(len(k['signaturen']) for k in klassen.values())
    if len(klassen) != KLASSEN_SOLL or n_sig != SIGNATUREN_SOLL:
        fehler.append(f'Referenz: {len(klassen)} Klassen und {n_sig} Signaturen statt {KLASSEN_SOLL} und {SIGNATUREN_SOLL}.')
    if fa != FINGERABDRUCK:
        fehler.append('Referenz: Der Block „klassen“ wurde verändert (Fingerabdruck passt nicht). Zusätze gehören unter „zusatz“. '
                      'War die Änderung gewollt (neue Fassung der Übersicht)? Dann FINGERABDRUCK und die Zahlen in tools/gloop/abgleich.py anpassen '
                      '(python3 tools/gloop/abgleich.py --fingerabdruck).')

    rt = lies(os.path.join(PLUGIN, 'gloop-rt.js'))
    doku = lies(os.path.join(PLUGIN, 'gloop-doku.js'))
    # Tastenmethoden entstehen in gloop-doku.js aus der Tabelle TASTEN, f1…f12 in beiden Dateien aus einer Schleife
    m = re.search(r'const TASTEN = \{(.*?)\};', doku, re.S)
    tasten = set(re.findall(r'(\w+):\s*\'', m.group(1))) if m else set()
    ist_f = re.compile(r'^f([1-9]|1[0-2])$')

    alle = {}
    for n, k in list(klassen.items()) + list(zusatz_klassen.items()):
        alle[n] = [(s, n in zusatz_klassen) for s in k['signaturen']]
    for n, liste in zusatz.items():
        if n not in alle:
            fehler.append(f'zusatz: Klasse {n} gibt es nicht.')
            continue
        alle[n] += [(s, True) for s in liste]

    n_zusatz = 0
    zusatz_liste = []
    for n, liste in alle.items():
        gesehen = set()
        for sig, ist_zusatz in liste:
            z = zerlege(sig)
            if not z:
                fehler.append(f'{n}: Signatur nicht lesbar: {sig}')
                continue
            statisch, ret, name, typen, namen = z
            kurz = f"{name}({','.join(typen)})"
            if kurz in gesehen:
                fehler.append(f'{n}: {kurz} steht doppelt in der Referenz.')
            gesehen.add(kurz)
            if ist_zusatz:
                n_zusatz += 1
                zusatz_liste.append(f'{n}: {sig}')
            if ret is None:
                if name != n:
                    fehler.append(f'{n}: {sig} hat keinen Rückgabetyp, ist aber kein Konstruktor.')
                continue
            hat_umsetzung = (re.search(r'(^|[\s;{}])' + re.escape(name) + r'\s*\([^)]*\)\s*\{', rt, re.M)        # name(…) {
                             or re.search(r'\.prototype\.' + re.escape(name) + r'\s*=\s*function', rt)               # X.prototype.name = function
                             or (ist_f.match(name) and "'f' + i" in rt)                                                # f1…f12 aus einer Schleife
                             or f'{n}.{name}' in WARTEPUNKTE)
            if not hat_umsetzung:
                fehler.append(f'{n}.{name}: keine Umsetzung in gloop-rt.js gefunden.')
            schluessel = f"'{name}/{len(typen)}'"
            if schluessel not in doku and not (len(typen) == 0 and (name in tasten or ist_f.match(name))):
                fehler.append(f'{n}.{name}/{len(typen)}: kein Text in gloop-doku.js gefunden.')

    if '--liste' in sys.argv:
        print('Zusätze von W9K Classes (nicht in der Übersicht GLOOP 3.7):')
        for z in zusatz_liste:
            print('  ' + z)
        for n in zusatz_klassen:
            print(f'  {n}: Klasse ohne eigenen Abschnitt in der Übersicht')
    if fehler:
        print('GLOOP-Abgleich: NICHT in Ordnung.', file=sys.stderr)
        for f in fehler:
            print('  - ' + f, file=sys.stderr)
        return 1
    print(f'GLOOP-Abgleich: {len(klassen)} Klassen und {n_sig} Signaturen wie in der Übersicht GLOOP 3.7, dazu {n_zusatz} Zusatz-Signaturen von W9K Classes – in Ordnung.')
    return 0


if __name__ == '__main__':
    sys.exit(main())
