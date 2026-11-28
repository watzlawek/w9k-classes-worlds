#!/usr/bin/env python3
"""Eigene App-Symbole für W9K Classes und W9K Worlds (ersetzen die BlueJ-/Greenfoot-Logos).

Aufruf im Repo-Ordner:  python3 tools/umbenennung/symbole.py
Schreibt: core/data/icons.js (gleiche Schlüssel wie bisher, damit sich am Code nichts ändert),
          bluej/data/favicon.png (48 px), greenfoot/data/favicon.png (32 px).
Gezeichnet mit Pillow in 8-facher Auflösung und dann verkleinert (glatte Kanten).
  Classes: blaues Feld, zwei Klassenkästen mit Vererbungspfeil (Klassendiagramm)
  Worlds:  grünes Feld, Weltkugel mit Längen- und Breitenkreisen
"""
import base64, io, json, os
from PIL import Image, ImageDraw

S = 8  # Überabtastung

def feld(n, farbe1, farbe2):
    N = n * S
    im = Image.new('RGBA', (N, N), (0, 0, 0, 0))
    d = ImageDraw.Draw(im)
    # Verlauf von oben (farbe1) nach unten (farbe2) in einem abgerundeten Quadrat
    maske = Image.new('L', (N, N), 0)
    ImageDraw.Draw(maske).rounded_rectangle([0, 0, N - 1, N - 1], radius=int(N * 0.22), fill=255)
    verlauf = Image.new('RGBA', (N, N))
    vd = ImageDraw.Draw(verlauf)
    for y in range(N):
        t = y / (N - 1)
        vd.line([(0, y), (N, y)], fill=tuple(int(farbe1[i] + (farbe2[i] - farbe1[i]) * t) for i in range(3)) + (255,))
    im.paste(verlauf, (0, 0), maske)
    return im, d, N

def classes(n):
    im, d, N = feld(n, (74, 144, 217), (35, 92, 160))
    w = N * 0.06  # Linienstärke
    weiss = (255, 255, 255, 255)
    def kasten(x0, y0, x1, y1):
        d.rounded_rectangle([x0, y0, x1, y1], radius=N * 0.03, fill=(255, 255, 255, 235), outline=weiss, width=int(w * 0.6))
        yk = y0 + (y1 - y0) * 0.38
        d.line([(x0, yk), (x1, yk)], fill=(35, 92, 160, 255), width=int(w * 0.55))
    # oben: Oberklasse, unten: Unterklasse, dazwischen Pfeil mit offener Dreiecksspitze (Vererbung)
    kasten(N * 0.27, N * 0.14, N * 0.73, N * 0.40)
    kasten(N * 0.27, N * 0.62, N * 0.73, N * 0.88)
    cx = N * 0.5
    d.line([(cx, N * 0.62), (cx, N * 0.50)], fill=weiss, width=int(w))
    d.polygon([(cx, N * 0.41), (cx - N * 0.09, N * 0.52), (cx + N * 0.09, N * 0.52)], fill=weiss)
    return im.resize((n, n), Image.LANCZOS)

def worlds(n):
    im, d, N = feld(n, (98, 190, 96), (36, 124, 58))
    w = int(N * 0.055)
    weiss = (255, 255, 255, 255)
    c, r = N / 2, N * 0.33
    d.ellipse([c - r, c - r, c + r, c + r], outline=weiss, width=w)
    d.ellipse([c - r * 0.45, c - r, c + r * 0.45, c + r], outline=weiss, width=int(w * 0.8))  # Längenkreis
    d.line([(c, c - r), (c, c + r)], fill=weiss, width=int(w * 0.8))
    d.line([(c - r, c), (c + r, c)], fill=weiss, width=int(w * 0.8))                           # Äquator
    for f in (-0.5, 0.5):                                                                         # Breitenkreise
        y = c + f * r; hb = (r * r - (f * r) ** 2) ** 0.5
        d.line([(c - hb, y), (c + hb, y)], fill=weiss, width=int(w * 0.7))
    return im.resize((n, n), Image.LANCZOS)

def data_uri(im):
    b = io.BytesIO(); im.save(b, 'PNG', optimize=True)
    return 'data:image/png;base64,' + base64.b64encode(b.getvalue()).decode()

def main():
    ikonen = {'greenfoot-icon-128.png': data_uri(worlds(128)), 'greenfoot-icon-32.png': data_uri(worlds(32)),
              'greenfoot-icon-16.png': data_uri(worlds(16)), 'bluej-icon.png': data_uri(classes(48))}
    with open('core/data/icons.js', 'w', encoding='utf-8') as f:
        f.write('window.WG=window.WG||{};WG.ICONS=' + json.dumps(ikonen, separators=(',', ':')) + ';\n')
    classes(48).save('bluej/data/favicon.png', optimize=True)
    worlds(32).save('greenfoot/data/favicon.png', optimize=True)
    if os.environ.get('VORSCHAU'):
        v = Image.new('RGBA', (128 * 2 + 48 + 32 + 16 + 60, 140), 'white'); x = 10
        for im in (classes(128), worlds(128), classes(48), worlds(32), worlds(16)):
            v.paste(im, (x, 6), im); x += im.size[0] + 10
        v.save(os.environ['VORSCHAU'])
    print('Symbole geschrieben: core/data/icons.js, bluej/data/favicon.png, greenfoot/data/favicon.png')

if __name__ == '__main__':
    main()
