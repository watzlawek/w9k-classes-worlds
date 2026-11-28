"""Screenshots aus W9K Classes (shots/, erzeugt mit flow.py, check.py und erweiterungen.py) zuschneiden, beschriften und als WebP ablegen."""
import os, sys
from PIL import Image, ImageDraw, ImageFont
SRC, OUT = sys.argv[1], sys.argv[2]
os.makedirs(OUT, exist_ok=True)
FP = '/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf'
F = ImageFont.truetype(FP, 22) if os.path.exists(FP) else ImageFont.load_default()
CROPS = {
 'beispiele': ('b01_beispiele', (790, 0, 1280, 340)),
 'klassenmenu': ('b03_klassenmenu', (330, 100, 760, 410)),
 'new-dialog': ('b04_new_dialog', (400, 250, 880, 610)),
 'objektleiste': ('b05_objektleiste', (0, 40, 1280, 710)),
 'objektmenu': ('b06_objektmenu', (0, 500, 520, 860)),
 'parameter': ('b07_param', (400, 300, 880, 560)),
 'ergebnis': ('b08_ergebnis', (400, 300, 880, 560)),
 'objekt-param': ('b09_objekt_param', (400, 270, 880, 590)),
 'inspektor': ('b10_inspektor', (360, 300, 920, 560)),
 'bank-menu': ('b11_bank_menu', (200, 110, 560, 420)),
 'main-ausgabe': ('b12_main_ausgabe', (0, 726, 700, 860)),
 'editor': ('b13_editor', (0, 40, 1280, 860)),
 'fehler': ('b15_fehler', (0, 40, 1280, 860)),
 'gespeichert-toast': ('b16_gespeichert', (420, 560, 1100, 860)),
 'main-code': ('b17_main_code', (0, 40, 1280, 860)),
 'main-neu': ('b18_main_neu', (0, 40, 1280, 860)),
 'umbenennen': ('b19_umbenennen', (400, 300, 880, 560)),
 'liste': ('b20_liste', (320, 310, 960, 560)),
 'zip-menu': ('b21_zip_menu', (780, 0, 1280, 350)),
 'neues-projekt': ('b22_neu', (400, 300, 880, 560)),
 'leer': ('b23_leer', (0, 0, 1280, 720)),
 'neue-klasse': ('b24_neue_klasse', (400, 240, 880, 620)),
 'klasse-editor': ('b25_klasse_da', (0, 40, 1280, 860)),
 'zaehler-code': ('c02_zaehler_code', (0, 40, 1280, 860)),
 'zaehler-ergebnis': ('c03_zaehler_ergebnis', (0, 0, 1280, 860)),
 'importiert': ('b27_importiert', (0, 0, 1280, 720)),
 'liste2': ('b28_liste2', (320, 280, 960, 590)),
 # Abschnitt 10 Erweiterungen (erweiterungen.py)
 'erweiterungen': ('e01_erweiterungen', (350, 220, 930, 640)),
 'gloop-angebot': ('e02_gloop_angebot', (300, 35, 980, 130)),
 'gloop-spiel': ('e04_gloop_spiel', (40, 72, 842, 703)),
 'beispiele-erweiterungen': ('e05_beispiele_plugins', (330, 30, 1100, 370)),
 'kiw': ('e07_kiw_ergebnis', (0, 0, 1280, 725)),
}
def save(im, name, w=None):
    im = im.convert('RGB')
    if w and im.width > w: im = im.resize((w, round(im.height * w / im.width)), Image.LANCZOS)
    im.save(os.path.join(OUT, name + '.webp'), 'WEBP', quality=80, method=6)
for n, (src, box) in CROPS.items():
    im = Image.open(os.path.join(SRC, src + '.png'))
    save(im.crop(box) if box else im, n, 1100)
# Übersicht mit Nummern (Positionen aus flow.py → log['boxes'])
im = Image.open(os.path.join(SRC, 'b12_main_ausgabe.png')).convert('RGB'); d = ImageDraw.Draw(im)
MARK = [(1, (800, 4, 1278, 38), (785, 21)), (2, (150, 6, 281, 37), (298, 21)), (3, (3, 46, 157, 172), (150, 186)),
        (4, (163, 112, 1277, 594), (1256, 132)), (5, (166, 48, 214, 104), (230, 62)), (6, (3, 600, 1277, 698), (1000, 660)),
        (7, (3, 730, 1277, 857), (1000, 800)), (8, (6, 534, 154, 592), (170, 548))]
for n, box, (x, y) in MARK:
    d.rectangle(box, outline='#ff7a45', width=3)
for n, box, (x, y) in MARK:
    r = 15; d.ellipse((x - r, y - r, x + r, y + r), fill='#ff7a45', outline='white', width=3)
    d.text((x, y), str(n), fill='white', font=F, anchor='mm')
save(im, 'oberflaeche', 1280)
print(len(os.listdir(OUT)), sum(os.path.getsize(os.path.join(OUT, f)) for f in os.listdir(OUT)))
