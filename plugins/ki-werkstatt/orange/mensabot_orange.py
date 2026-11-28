# MensaBot-Netz für Orange – rechnet bitgleich wie das Java-Projekt MensaBot und die KI-Werkstatt (W9K Classes).
#
# Verwendung in Orange (Widget „Python Script“): Dieses Skript einfügen und ausführen. Es gibt einen Lerner aus
# (Ausgang „Learner“), der in „Test and Score“ gesteckt wird – neben andere Lerner, z. B. „Neural Network“.
# Der Lerner liest den Text der Sätze selbst (Spalte „Text“) und baut das Wörterbuch nach R1–R3 nur aus den
# Trainingsdaten. Er braucht deshalb weder „Preprocess Text“ noch „Bag of Words“ und normalisiert nichts.
#
#   – java.util.Random nachgebaut (Startgewichte), exp nach fdlibm (= Java StrictMath.exp),
#   – Netz mit einer verdeckten Schicht, Sigmoid, quadratischer Fehler, Gradientenabstieg Satz für Satz.
#
# Einstellungen unten anpassen. Ohne Orange (python3 mensabot_orange.py) läuft ein kleiner Selbsttest.

VERDECKT = 8
LERNRATE = 0.5
DURCHLAEUFE = 100
STARTWERT = 42
KLASSEN = ['positiv', 'neutral', 'negativ']   # Reihenfolge wie Klassifikator.KLASSEN (wichtig für Gleichstände)
SCHRITTE = []   # Aufbereitung nach dem Tokenisieren wie in der Werkstatt, z. B. [('stopp', 'der die das'), ('stamm',), ('bigramme', True)]

import math
import struct

# ------------------------------------------------------------------ java.util.Random
_MULT, _ADD, _MASK = 0x5DEECE66D, 0xB, (1 << 48) - 1


class JavaRandom:
    def __init__(self, seed):
        self.seed = (seed ^ _MULT) & _MASK

    def next(self, bits):
        self.seed = (self.seed * _MULT + _ADD) & _MASK
        r = self.seed >> (48 - bits)
        return r - (1 << 32) if r >= (1 << 31) else r      # (int) wie in Java

    def next_double(self):
        return ((self.next(26) << 27) + self.next(27)) * (1.0 / (1 << 53))


# ------------------------------------------------------------------ exp nach fdlibm (e_exp.c) = StrictMath.exp
def _hi(x):
    return struct.unpack('>q', struct.pack('>d', x))[0] >> 32


def _lo(x):
    return struct.unpack('>q', struct.pack('>d', x))[0] & 0xffffffff


def _set_hi(x, hi):
    b = struct.unpack('>q', struct.pack('>d', x))[0]
    b = ((hi & 0xffffffff) << 32) | (b & 0xffffffff)
    if b >= 1 << 63:
        b -= 1 << 64
    return struct.unpack('>d', struct.pack('>q', b))[0]


_ln2HI = (6.93147180369123816490e-01, -6.93147180369123816490e-01)
_ln2LO = (1.90821492927058770002e-10, -1.90821492927058770002e-10)
_halF = (0.5, -0.5)
_huge, _twom1000 = 1.0e+300, 9.33263618503218878990e-302
_o_thr, _u_thr = 7.09782712893383973096e+02, -7.45133219101941108420e+02
_invln2 = 1.44269504088896338700e+00
_P1, _P2, _P3, _P4, _P5 = 1.66666666666666019037e-01, -2.77777777770155933842e-03, 6.61375632143793436117e-05, -1.65339022054652515390e-06, 4.13813679705723846039e-08


def exp(x):
    hi = lo = 0.0
    k = 0
    hx = _hi(x) & 0xffffffff
    xsb = (hx >> 31) & 1
    hx &= 0x7fffffff
    if hx >= 0x40862E42:
        if hx >= 0x7ff00000:
            if ((hx & 0xfffff) | _lo(x)) != 0:
                return x + x
            return x if xsb == 0 else 0.0
        if x > _o_thr:
            return math.inf
        if x < _u_thr:
            return 0.0
    if hx > 0x3fd62e42:
        if hx < 0x3FF0A2B2:
            hi = x - _ln2HI[xsb]
            lo = _ln2LO[xsb]
            k = 1 - xsb - xsb
        else:
            k = int(_invln2 * x + _halF[xsb])          # int() schneidet ab wie (int) in C
            t = float(k)
            hi = x - t * _ln2HI[0]
            lo = t * _ln2LO[0]
        x = hi - lo
    elif hx < 0x3e300000:
        if _huge + x > 1.0:
            return 1.0 + x
    else:
        k = 0
    t = x * x
    c = x - t * (_P1 + t * (_P2 + t * (_P3 + t * (_P4 + t * _P5))))
    if k == 0:
        return 1.0 - ((x * c) / (c - 2.0) - x)
    y = 1.0 - ((lo - (x * c) / (2.0 - c)) - hi)
    if k >= -1021:
        return _set_hi(y, _hi(y) + (k << 20))
    return _set_hi(y, _hi(y) + ((k + 1000) << 20)) * _twom1000


def sigmoid(z):
    return 1.0 / (1.0 + exp(-z))


# ------------------------------------------------------------------ Wörterbuch (R1–R3)
def ist_buchstabe(c):
    return 'a' <= c <= 'z' or c in 'äöüß'


def tokenisiere(text):
    woerter, wort = [], ''
    for c in str(text).lower():
        if ist_buchstabe(c):
            wort += c
        else:
            if wort:
                woerter.append(wort)
            wort = ''
    if wort:
        woerter.append(wort)
    return woerter


ENDUNGEN = ['ungen', 'ung', 'heit', 'keit', 'lich', 'isch', 'ern', 'em', 'en', 'er', 'es', 'e', 's', 'n']


def stamm(w):
    if len(w) <= 4:
        return w
    for e in ENDUNGEN:
        if w.endswith(e) and len(w) - len(e) >= 3:
            return w[:len(w) - len(e)]
    return w


def aufbereiten(text, schritte=None):
    """R1 und danach die Schritte der Werkstatt (Stoppwörter, Stemming, Bigramme) – in derselben Reihenfolge"""
    t = tokenisiere(text)
    for s in (SCHRITTE if schritte is None else schritte):
        if s[0] == 'stopp':
            weg = set(w for w in str(s[1]).lower().replace(',', ' ').replace(';', ' ').split() if w)
            t = [w for w in t if w not in weg]
        elif s[0] == 'stamm':
            t = [stamm(w) for w in t]
        elif s[0] == 'bigramme':
            t = (list(t) if s[1] else []) + [t[i] + '_' + t[i + 1] for i in range(len(t) - 1)]
    return t


class Woerterbuch:
    def __init__(self):
        self.woerter, self.index = [], {}

    def fuege_hinzu(self, text):
        for w in aufbereiten(text):
            if w not in self.index:
                self.index[w] = len(self.woerter)
                self.woerter.append(w)

    def merkmale(self, text):
        v = [0.0] * len(self.woerter)
        for w in aufbereiten(text):
            i = self.index.get(w)
            if i is not None:
                v[i] = 1.0
        return v


# ------------------------------------------------------------------ Netz (wie Netz.java)
def neuron(e, g, b):
    z = b
    for i in range(len(e)):
        z = z + e[i] * g[i]
    return sigmoid(z)


class Netz:
    def __init__(self, n_ein, n_verdeckt, n_aus, startwert):
        r = JavaRandom(startwert)
        self.w1 = [[r.next_double() - 0.5 for _ in range(n_ein)] for _ in range(n_verdeckt)]
        self.b1 = [r.next_double() - 0.5 for _ in range(n_verdeckt)]
        self.w2 = [[r.next_double() - 0.5 for _ in range(n_verdeckt)] for _ in range(n_aus)]
        self.b2 = [r.next_double() - 0.5 for _ in range(n_aus)]
        self.verdeckt = None

    def vorwaerts(self, e):
        self.verdeckt = [neuron(e, self.w1[j], self.b1[j]) for j in range(len(self.w1))]
        return [neuron(self.verdeckt, self.w2[k], self.b2[k]) for k in range(len(self.w2))]

    def trainiere_schritt(self, e, ziel, lr):
        aus = self.vorwaerts(e)
        v = self.verdeckt
        fehler = 0.0
        d_aus = [0.0] * len(aus)
        for k in range(len(aus)):
            fehler = fehler + (aus[k] - ziel[k]) * (aus[k] - ziel[k])
            d_aus[k] = (aus[k] - ziel[k]) * aus[k] * (1 - aus[k])
        d_v = [0.0] * len(v)
        for j in range(len(v)):
            s = 0.0
            for k in range(len(aus)):
                s = s + d_aus[k] * self.w2[k][j]
            d_v[j] = s * v[j] * (1 - v[j])
        for k in range(len(aus)):
            for j in range(len(v)):
                self.w2[k][j] = self.w2[k][j] - lr * d_aus[k] * v[j]
            self.b2[k] = self.b2[k] - lr * d_aus[k]
        for j in range(len(v)):
            row = self.w1[j]
            for i in range(len(e)):
                if e[i] != 0:
                    row[i] = row[i] - lr * d_v[j] * e[i]
            self.b1[j] = self.b1[j] - lr * d_v[j]
        return fehler / len(aus)


def gib_klasse(a):
    m = 0
    for i in range(1, len(a)):
        if a[i] > a[m]:
            m = i
    return m


def trainiere(texte, labels, verdeckt=VERDECKT, durchlaeufe=DURCHLAEUFE, lernrate=LERNRATE, startwert=STARTWERT, klassen=KLASSEN):
    wb = Woerterbuch()
    for t in texte:
        wb.fuege_hinzu(t)
    netz = Netz(len(wb.woerter), verdeckt, len(klassen), startwert)
    ein = [wb.merkmale(t) for t in texte]
    ziele = [[1.0 if k == l else 0.0 for k in klassen] for l in labels]
    mittel = 0.0
    for _ in range(durchlaeufe):
        summe = 0.0
        for i in range(len(ein)):
            summe = summe + netz.trainiere_schritt(ein[i], ziele[i], lernrate)
        mittel = summe / len(ein)
    return wb, netz, mittel


# ------------------------------------------------------------------ Orange: Lerner und Modell
try:
    import numpy as np
    from Orange.base import Learner, Model
    from Orange.data import Domain, StringVariable

    def _texte(data):
        for var in list(data.domain.metas) + list(data.domain.attributes):
            if isinstance(var, StringVariable) and var.name.lower() in ('text', 'satz', 'rückmeldung'):
                return var, [str(x) for x in data.get_column(var)]
        for var in data.domain.metas:
            if isinstance(var, StringVariable):
                return var, [str(x) for x in data.get_column(var)]
        raise ValueError('MensaBot-Netz: keine Text-Spalte gefunden')

    class MensaBotModell(Model):
        def __init__(self, domain, wb, netz, reihenfolge):
            super().__init__(domain)
            self.wb, self.netz, self.reihenfolge = wb, netz, reihenfolge   # reihenfolge: Klasse (KLASSEN) -> Wert in Orange

        def predict_storage(self, data):
            _, texte = _texte(data)
            n = len(self.domain.class_var.values)
            probs = np.zeros((len(texte), n))
            werte = np.zeros(len(texte))
            for z, t in enumerate(texte):
                a = self.netz.vorwaerts(self.wb.merkmale(t))
                k = gib_klasse(a)
                werte[z] = self.reihenfolge[k]
                s = sum(a)
                for i, x in enumerate(a):
                    probs[z, self.reihenfolge[i]] = x / s if s else 0
            return werte, probs

    class MensaBotLerner(Learner):
        name = 'MensaBot-Netz (wie Java)'
        preprocessors = []          # wichtig: kein Normalize, keine Umwandlung – das Netz rechnet mit Text

        def __init__(self, verdeckt=VERDECKT, durchlaeufe=DURCHLAEUFE, lernrate=LERNRATE, startwert=STARTWERT):
            super().__init__()
            self.verdeckt, self.durchlaeufe, self.lernrate, self.startwert = verdeckt, durchlaeufe, lernrate, startwert

        def fit_storage(self, data):
            cv = data.domain.class_var
            if cv is None or not cv.is_discrete:
                raise ValueError('MensaBot-Netz braucht eine Zielspalte (Label) mit Klassen')
            fehlend = [k for k in KLASSEN if k not in cv.values]
            klassen = KLASSEN if not fehlend else list(cv.values)
            var, texte = _texte(data)
            y = data.get_column(cv)
            labels = [cv.values[int(v)] for v in y]
            wb, netz, _ = trainiere(texte, labels, self.verdeckt, self.durchlaeufe, self.lernrate, self.startwert, klassen)
            domain = Domain([], cv, metas=[var])       # nur Text und Klasse – Testdaten brauchen keine Bag-of-Words-Spalten
            return MensaBotModell(domain, wb, netz, [cv.values.index(k) for k in klassen])

    out_learner = MensaBotLerner()
except ImportError:
    pass


if __name__ == '__main__':
    import json, os, sys
    # Selbsttest gegen die Java-Referenz (tools/ki-werkstatt/referenz-java.json) – Aufruf: python3 mensabot_orange.py <Datensatz.java> <referenz-java.json>
    if len(sys.argv) < 3:
        print('Aufruf: python3 mensabot_orange.py <MensaBot/Datensatz.java> <tools/ki-werkstatt/referenz-java.json>')
        sys.exit(2)
    import re
    src = open(sys.argv[1], encoding='utf-8').read()
    arr = lambda n: re.findall(r'"((?:[^"\\]|\\.)*)"', re.search(n + r'\s*=\s*\{([\s\S]*?)\};', src).group(1))
    trT, trL, teT = arr('TRAINING_TEXTE'), arr('TRAINING_LABELS'), arr('TEST_TEXTE')
    ref = json.load(open(sys.argv[2]))
    hx = lambda d: '%x' % (struct.unpack('>Q', struct.pack('>d', d))[0])
    fehler = 0
    for e in ref['laeufe']['strict']:
        v, d, lr, s = e['cfg']
        wb, netz, mittel = trainiere(trT, trL, v, d, lr, s)
        ist = {'woerter': len(wb.woerter), 'fehler': hx(mittel), 'test': [[hx(x) for x in netz.vorwaerts(wb.merkmale(t))] for t in teT]}
        ok = ist == e['res']
        fehler += not ok
        print(('ok      ' if ok else 'FEHLER  ') + 'Lauf %s bitgleich mit Java + StrictMath.exp' % '/'.join(map(str, e['cfg'])))
    sys.exit(1 if fehler else 0)
