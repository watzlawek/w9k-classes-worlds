"""Screenshots aus W9K Worlds (shots/, erzeugt mit flow.py) zuschneiden, beschriften und als WebP ablegen."""
import os, sys
from PIL import Image, ImageDraw, ImageFont
SRC, OUT = sys.argv[1], sys.argv[2]
os.makedirs(OUT, exist_ok=True)
F = ImageFont.truetype('/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf', 22) if os.path.exists('/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf') else ImageFont.load_default()
CROPS = {   # Name: (Quelle, Ausschnitt oder None)
 'beispiele': ('f01_beispiele', (600, 0, 1280, 290)),
 'rover-menu': ('f03_rover_menu', (40, 130, 760, 760)),
 'parameter': ('f04_param', (300, 230, 980, 640)),
 'inspektor': ('f08_inspektor', (340, 270, 940, 610)),
 'koordinaten': ('f08b_koordinaten', (0, 40, 980, 730)),
 'klassenmenu': ('f06_klassenmenu', (880, 40, 1280, 560)),
 'platziert': ('f07_platziert', (0, 40, 1280, 730)),
 'steuerung': ('f09_steuerung', (760, 0, 1280, 300)),
 'editor': ('f12_editor_geaendert', (0, 40, 1280, 880)),
 'fehler': ('f14_fehler', (0, 40, 1280, 880)),
 'neue-meldung': ('f16_neue_meldung', (0, 40, 980, 420)),
 'gespeichert-toast': ('f15_gespeichert', (560, 560, 1280, 880)),
 'umbenennen': ('f17_umbenennen', (400, 300, 880, 580)),
 'liste': ('f18_gespeichert_liste', (320, 320, 960, 560)),
 'zip-menu': ('f19_zip_menu', (780, 0, 1280, 380)),
 'importiert': ('f28_zip_geoeffnet', (0, 40, 1280, 730)),
 'liste2': ('f29_liste2', (300, 280, 980, 640)),
 'rueckfrage': ('f30_rueckfrage', (400, 300, 880, 580)),
 'neues-szenario': ('f21_neu', (400, 300, 880, 580)),
 'leer': ('f22_leer', (0, 0, 1280, 730)),
 'neue-klasse': ('f23_neue_klasse', (400, 250, 880, 630)),
 'bild-waehlen': ('f24_bild', (300, 130, 980, 750)),
 'welt-menu': ('f25b_welt_menu', (880, 40, 1280, 420)),
 'hintergrund': ('f25c_hintergrund', (300, 130, 980, 750)),
 'sonde': ('f26_sonde_platziert', (0, 0, 1280, 730)),
 'act-code': ('a01_act_code', (0, 40, 980, 600)),
 'act-drei': ('a03_drei_act', (0, 40, 980, 730)),
 'act-rand': ('a04_run_rand4', (0, 40, 980, 730)),
 'welt-gespeichert': ('f27_welt_gespeichert', (0, 40, 980, 730)),
}
def save(im, name, w=None):
    im = im.convert('RGB')
    if w and im.width > w: im = im.resize((w, round(im.height * w / im.width)), Image.LANCZOS)
    im.save(os.path.join(OUT, name + '.webp'), 'WEBP', quality=80, method=6)
for n, (src, box) in CROPS.items():
    im = Image.open(os.path.join(SRC, src + '.png'))
    save(im.crop(box) if box else im, n, 1100)
# Übersicht mit Nummern (Positionen aus flow.py → log['boxes'])
im = Image.open(os.path.join(SRC, 'f02_oberflaeche.png')).convert('RGB'); d = ImageDraw.Draw(im)
MARK = [(1, (795, 4, 1278, 38), (781, 21)), (2, (145, 6, 292, 36), (308, 21)), (3, (88, 56, 892, 660), (112, 640)),
        (4, (2, 668, 978, 724), (960, 696)), (5, (982, 82, 1278, 560), (1260, 545)), (6, (989, 654, 1272, 691), (1258, 640)),
        (7, (2, 746, 1278, 878), (640, 812)), (8, (1170, 46, 1246, 75), (1156, 61))]
for n, box, (x, y) in MARK:
    d.rectangle(box, outline='#ff7a45', width=3)
for n, box, (x, y) in MARK:
    r = 15; d.ellipse((x - r, y - r, x + r, y + r), fill='#ff7a45', outline='white', width=3)
    d.text((x, y), str(n), fill='white', font=F, anchor='mm')
save(im, 'oberflaeche', 1280)
print(sorted(os.listdir(OUT)), sum(os.path.getsize(os.path.join(OUT, f)) for f in os.listdir(OUT)))
