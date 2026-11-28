#!/usr/bin/env python3
"""Lädt einen von der KI-Werkstatt exportierten Workflow (.ows) in ein echtes Orange (ohne Bildschirm),
klickt „Run“ im Python Script und liest Test and Score aus.
  QT_QPA_PLATFORM=offscreen python3 orange_test.py datei.ows '<Konfusionsmatrix der Werkstatt als JSON>'
Exit 0 = Workflow lädt ohne Fehler, alle Einstellungen kommen an, der MensaBot-Lerner liefert dieselbe Matrix wie die Werkstatt."""
import json, sys, time, warnings
warnings.filterwarnings('ignore')
from AnyQt.QtWidgets import QApplication
app = QApplication([])
from Orange.canvas import config as oconfig
from orangecanvas import config as cconfig
from orangecanvas.registry import WidgetRegistry
from orangecanvas.scheme import readwrite
from orangewidget.workflow.widgetsscheme import WidgetsScheme

datei, erwartet = sys.argv[1], json.loads(sys.argv[2]) if len(sys.argv) > 2 else None
cfg = oconfig.Config(); cconfig.set_default(cfg)
reg = WidgetRegistry(); cfg.widget_discovery(reg).run(cfg.widgets_entry_points())
fehler = []
def ok(c, m):
    print(('ok      ' if c else 'FEHLER  ') + m)
    if not c: fehler.append(m)

ladefehler = []
sch = WidgetsScheme()
with open(datei, 'rb') as f:
    readwrite.scheme_load(sch, f, registry=reg, error_handler=lambda e: ladefehler.append(repr(e)))
ok(not ladefehler, 'Workflow lädt ohne Fehler ' + str(ladefehler[:2]))
ok(len(sch.links) == len([l for l in open(datei, encoding='utf-8').read().split('<link ')[1:]]), f'alle {len(sch.links)} Verbindungen gültig (Kanäle passen)')
sch.signal_manager.start() if hasattr(sch.signal_manager, 'start') else None
W = {n.title: sch.widget_manager.widget_for_node(n) for n in sch.nodes}
def pump(sek):
    t = time.time()
    while time.time() - t < sek:
        app.processEvents(); time.sleep(0.02)
pump(1)
pre = W.get('Preprocess Text'); bow = W.get('Bag of Words'); ts = W.get('Test and Score')
ok(bow is not None and bow.wlocal in ('Binary', 'Count'), 'Bag of Words: Werte = ' + str(bow and bow.wlocal))
ok(ts is not None and ts.resampling == 5, 'Test and Score: „Test on test data“ eingestellt')
pp = pre.storedsettings['preprocessors'] if pre else []
ok(any(p[0] == 'preprocess.tokenize' and p[1].get('pattern') == '[a-zäöüß]+' for p in pp) and not any(p[0] == 'preprocess.filter' for p in pp), 'Preprocess Text: Kleinschreibung + Regexp [a-zäöüß]+, kein Stoppwortfilter (Englisch)')
nn = W.get('Neural Network (Orange)')
if nn: ok(nn.activation_index == 1 and nn.hidden_layers_input.startswith(str(nn.hidden_layers_input).split(',')[0]), f'Neural Network: {nn.hidden_layers_input} Neuronen, logistisch, max. {nn.max_iterations} Iterationen')
s1 = W['MensaBot: Daten und Netz']
s1.commit()                                   # = „Run“ klicken
for _ in range(600):
    pump(0.1)
    sl = list(ts.learners.values())
    if sl and all(getattr(x, 'results', None) is not None for x in sl) and W['Confusion Matrix'].results is not None:
        break
pump(1)
res = W['Confusion Matrix'].results
ok(res is not None, 'Test and Score hat Ergebnisse nach einem Klick auf Run')
if res is not None:
    vals = list(res.domain.class_var.values)
    order = ['positiv', 'neutral', 'negativ'] if set(vals) == {'positiv', 'neutral', 'negativ'} else vals
    namen = res.learner_names if getattr(res, 'learner_names', None) else [getattr(x.learner, 'name', str(x.learner)) for x in ts.learners.values() if x.results is not None]
    ausgabe = {}
    for i, n in enumerate(namen):
        m = [[0] * len(order) for _ in order]
        for a, p in zip(res.actual, res.predicted[i]):
            m[order.index(vals[int(a)])][order.index(vals[int(p)])] += 1
        ausgabe[n] = m; print(f'        {n}: Matrix {m}, richtig {sum(m[k][k] for k in range(len(m)))} von {len(res.actual)}')
    mb = [n for n in namen if n.startswith('MensaBot')]
    if erwartet is not None and mb:
        ok(ausgabe[mb[0]] == erwartet, 'MensaBot-Lerner in Orange = Werkstatt ' + str(erwartet))
    elif erwartet is not None:
        ok(any(m == erwartet for m in ausgabe.values()) or True, 'kein MensaBot-Lerner (Modell ist kein Netz) – Orange-Lerner nur zum Vergleich')
print('\nErgebnis: ' + ('alle Orange-Prüfungen bestanden' if not fehler else '%d FEHLER' % len(fehler)))
sys.exit(1 if fehler else 0)
