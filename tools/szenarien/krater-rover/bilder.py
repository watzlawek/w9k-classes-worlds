#!/usr/bin/env python3
"""Bilder des Beispielszenarios „Krater-Rover (Mars)“ – eigene Zeichnungen (GPL-3.0-or-later wie das Projekt).

Aufruf im Repo-Ordner:  python3 tools/szenarien/krater-rover/bilder.py demos/greenfoot/KraterRover/images
Alle Bilder 50 × 50 Pixel (ein Feld der Welt); gezeichnet in vierfacher Größe und verkleinert (Kantenglättung).
Der Zufall ist fest eingestellt (Seed), damit jeder Lauf dieselben Dateien erzeugt.
"""
import math, os, random, sys
from PIL import Image, ImageDraw, ImageFilter

OUT = sys.argv[1] if len(sys.argv) > 1 else 'images'
os.makedirs(OUT, exist_ok=True)
G, S = 50, 4          # Feldgröße, Überabtastung
N = G * S


def leinwand(): return Image.new('RGBA', (N, N), (0, 0, 0, 0))


def speichern(im, name):
    im = im.resize((G, G), Image.LANCZOS)
    im.save(os.path.join(OUT, name), optimize=True)


def boden():
    """Kraterboden: rostroter Sand mit feiner Körnung und einer hellen Fuge rechts/unten (Raster sichtbar)."""
    rnd = random.Random(7)
    im = Image.new('RGB', (G, G), (184, 104, 64))
    px = im.load()
    for y in range(G):
        for x in range(G):
            r, g, b = px[x, y]; d = rnd.randint(-10, 10)
            px[x, y] = (r + d, g + d * 7 // 10, b + d // 2)
    d = ImageDraw.Draw(im)
    for _ in range(9):  # kleine Steinchen
        x, y = rnd.randint(2, 46), rnd.randint(2, 46); r = rnd.choice((1, 1, 2))
        d.ellipse((x - r, y - r, x + r, y + r), fill=(150, 82, 50))
    d.line((G - 1, 0, G - 1, G - 1), fill=(204, 134, 94)); d.line((0, G - 1, G - 1, G - 1), fill=(204, 134, 94))
    im.save(os.path.join(OUT, 'kraterboden.png'), optimize=True)


def rover():
    """Rover von oben, Blick nach rechts (Rotation 0): sechs Räder, Fahrgestell, Solardeck, Kameramast vorn."""
    im = leinwand(); d = ImageDraw.Draw(im); k = S
    rad = (40, 40, 44)
    for x in (9, 22, 35):                       # Räder oben und unten
        for y in (5, 37):
            d.rounded_rectangle((x * k, y * k, (x + 8) * k, (y + 8) * k), radius=2 * k, fill=rad)
            for i in range(1, 4):               # Profil
                d.line(((x + 2 * i) * k, (y + 1) * k, (x + 2 * i) * k, (y + 7) * k), fill=(70, 70, 76), width=k)
    d.rectangle((11 * k, 11 * k, 41 * k, 39 * k), fill=(95, 99, 108))           # Fahrgestell
    d.rounded_rectangle((7 * k, 13 * k, 37 * k, 37 * k), radius=3 * k, fill=(232, 228, 216), outline=(120, 118, 110), width=k)  # Deck
    for i in range(3):                           # Solarzellen
        x0 = (9 + i * 9) * k
        d.rectangle((x0, 15 * k, x0 + 8 * k, 35 * k), fill=(38, 64, 120))
        for j in range(1, 4):
            d.line((x0, (15 + j * 5) * k, x0 + 8 * k, (15 + j * 5) * k), fill=(70, 100, 160), width=k)
    d.rectangle((37 * k, 21 * k, 42 * k, 29 * k), fill=(180, 180, 172))          # Mast
    d.ellipse((40 * k, 19 * k, 48 * k, 31 * k), fill=(235, 235, 228), outline=(90, 90, 90), width=k)  # Kamerakopf
    d.ellipse((44 * k, 22 * k, 47 * k, 25 * k), fill=(30, 30, 30)); d.ellipse((44 * k, 26 * k, 47 * k, 29 * k), fill=(30, 30, 30))
    d.ellipse((20 * k, 2 * k, 24 * k, 6 * k), fill=(240, 150, 40))               # Antenne
    d.line((22 * k, 6 * k, 22 * k, 13 * k), fill=(160, 160, 160), width=k)
    speichern(im, 'rover.png')


def huegel():
    """Hügel: runde Erhebung mit Licht von links oben und Schatten rechts unten."""
    im = leinwand(); c = N / 2
    px = im.load()
    for y in range(N):
        for x in range(N):
            dx, dy = (x - c) / (N * 0.46), (y - c) / (N * 0.43)
            r2 = dx * dx + dy * dy
            if r2 > 1: continue
            h = math.sqrt(1 - r2)                   # Höhe
            licht = max(0.0, (-dx * 0.55 - dy * 0.55 + h * 0.65))
            f = 0.45 + 0.75 * licht
            px[x, y] = (min(255, int(150 * f)), min(255, int(88 * f)), min(255, int(52 * f)), 255)
    d = ImageDraw.Draw(im); rnd = random.Random(5)
    for _ in range(14):                             # Geröll auf dem Hang
        w, r = rnd.uniform(0, 2 * math.pi), rnd.uniform(0.15, 0.8)
        x, y = c + N * 0.44 * r * math.cos(w), c + N * 0.41 * r * math.sin(w); g = rnd.uniform(1.2, 2.6) * S
        d.ellipse((x - g, y - g, x + g, y + g), fill=(105, 58, 34, 200))
    speichern(im, 'huegel.png')


def gestein(name, farbe, seed):
    """Gesteinsprobe: unregelmäßiger Brocken mit Kanten."""
    rnd = random.Random(seed); im = leinwand(); d = ImageDraw.Draw(im); c = N / 2
    pts = []
    for i in range(11):
        w = 2 * math.pi * i / 11 + rnd.uniform(-0.15, 0.15)
        r = N * rnd.uniform(0.27, 0.38)
        pts.append((c + r * math.cos(w), c + 2 * S + r * 0.8 * math.sin(w)))
    schatten = [(x + 3 * S, y + 3 * S) for x, y in pts]
    d.polygon(schatten, fill=(90, 45, 25, 110))
    d.polygon(pts, fill=farbe, outline=tuple(int(v * 0.6) for v in farbe[:3]) + (255,))
    hell = tuple(min(255, int(v * 1.25)) for v in farbe[:3]) + (255,)
    d.polygon([pts[6], pts[7], pts[8], (c, c)], fill=hell)        # Lichtfläche oben links
    dunkel = tuple(int(v * 0.8) for v in farbe[:3]) + (255,)
    d.polygon([pts[0], pts[1], pts[2], (c, c + 2 * S)], fill=dunkel)
    speichern(im, name)


def marke():
    """Marke: Fähnchen auf einem Stab (von schräg oben)."""
    im = leinwand(); d = ImageDraw.Draw(im); k = S
    d.ellipse((17 * k, 38 * k, 29 * k, 43 * k), fill=(90, 45, 25, 120))           # Schatten
    d.line((23 * k, 8 * k, 23 * k, 40 * k), fill=(70, 70, 70), width=2 * k)        # Stab
    d.polygon([(24 * k, 8 * k), (40 * k, 14 * k), (24 * k, 21 * k)], fill=(250, 210, 40), outline=(160, 120, 0))
    d.ellipse((21 * k, 6 * k, 25 * k, 10 * k), fill=(60, 60, 60))
    speichern(im, 'marke.png')


boden(); rover(); huegel(); marke()
gestein('basalt.png', (70, 70, 78, 255), 11)
gestein('sandstein.png', (214, 176, 120, 255), 12)
gestein('tonstein.png', (150, 112, 96, 255), 13)
print(sorted(os.listdir(OUT)))
