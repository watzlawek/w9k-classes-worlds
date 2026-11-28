/* W9K Worlds/W9K Classes – Editor-Farbschemata: Editor-Grundfarben, Syntaxhervorhebung (mit fett/kursiv) und farbige Blöcke.
 *
 * Ein Schema = Vorlage (PRESETS) + Blockfarben-Stärke + eigene Anpassungen (overrides). Es wird je App-Darstellung
 * (hell/dunkel) in localStorage gespeichert (wg.editor.scheme.<light|dark>); jede Vorlage ist in jeder Darstellung wählbar.
 * Umsetzung über CSS-Variablen am <html>-Element:
 *   --ed-*  Editor-Grundfarben (Hintergrund, Zeilennummern, aktuelle Zeile, Markierung, Cursor, Klammer-Treffer)
 *   --hl-*  Syntaxfarben je Rolle, --hlw-* / --hli-* fett/kursiv
 *   --sc-*  farbige Blöcke
 * Die CSS-Dateien enthalten als Rückfallwerte genau die bisherigen Farben (BlueJ hell, „Dunkel (Standard)“ dunkel).
 * Für die zur Darstellung passende Standardvorlage ohne Anpassungen werden deshalb gar keine Inline-Variablen gesetzt.
 */
(function () {
  'use strict';
  const { h } = WG.ui;

  // ------------------------------------------------------------------ Farbrechnung
  const rgb = c => {
    c = String(c || '').trim();
    if (/^#[0-9a-f]{3}$/i.test(c)) c = '#' + c.slice(1).split('').map(x => x + x).join('');
    const m = /^#([0-9a-f]{6})$/i.exec(c); if (!m) return null;
    const n = parseInt(m[1], 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  };
  const toHex = a => '#' + a.map(v => Math.round(Math.max(0, Math.min(255, v))).toString(16).padStart(2, '0')).join('');
  const mix = (a, b, t) => { const x = rgb(a), y = rgb(b); return x && y ? toHex(x.map((v, i) => v + (y[i] - v) * t)) : a; };
  const lum = c => { const x = rgb(c); if (!x) return 1; const f = v => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); }; return 0.2126 * f(x[0]) + 0.7152 * f(x[1]) + 0.0722 * f(x[2]); };
  const contrast = (a, b) => { const l1 = lum(a), l2 = lum(b); return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05); };
  const rgba = (c, a) => { const x = rgb(c); return x ? `rgba(${x.join(', ')}, ${a})` : c; };
  const isDarkBg = bg => lum(bg) < 0.18;
  const norm = c => { const x = rgb(c); return x ? toHex(x) : String(c || '').toLowerCase(); };

  // ------------------------------------------------------------------ Rollen
  /** Syntax-Rollen: [id, Beschriftung]. Reihenfolge = Anzeige im Dialog */
  const ROLES = [
    ['text', 'Text, Klammern'], ['keyword', 'Modifizierer (public, static …)'], ['control', 'Kontrollwörter (if, for, return …)'],
    ['kwop', 'new, instanceof'], ['self', 'this, super'], ['keyword2', 'class, extends, import …'], ['type', 'Grundtypen (int, void …)'],
    ['atom', 'true, false, null'], ['classname', 'Klassennamen (String, Konto …)'], ['function', 'Methodennamen'],
    ['variable', 'Variablen, Attribute'], ['constant', 'Konstanten (MAX_WERT)'], ['def', 'Namen bei Deklarationen'],
    ['string', 'Zeichenketten "…"'], ['number', 'Zahlen'], ['operator', 'Operatoren (= + < && …)'],
    ['comment', 'Kommentare // /* */'], ['javadoc', 'Javadoc /** */'], ['meta', 'Annotationen (@Override)'],
  ];
  const ROLE_IDS = ROLES.map(r => r[0]);
  const ROLE_LABEL = Object.fromEntries(ROLES);
  /** Farbe erben: Rolle → Elternrolle (muss zu den CSS-Regeln in RULES passen) */
  const COLOR_PARENT = { control: 'keyword', kwop: 'keyword', self: 'keyword', classname: 'text', function: 'text', variable: 'text', constant: 'variable', operator: 'text', javadoc: 'comment' };
  const STYLE_PARENT = { control: 'keyword', kwop: 'keyword', self: 'keyword', keyword2: 'keyword', javadoc: 'comment', constant: 'variable' };
  const BASE_ROLES = ['text', 'keyword', 'keyword2', 'type', 'atom', 'string', 'number', 'comment', 'javadoc', 'meta', 'def'];

  /** Editor-Grundfarben: [id, CSS-Variable, Beschriftung] */
  const ED = [
    ['bg', '--ed-bg', 'Hintergrund'], ['gutterBg', '--ed-gutter-bg', 'Zeilennummern: Hintergrund'], ['gutterFg', '--ed-gutter-fg', 'Zeilennummern: Text'],
    ['gutterActive', '--ed-gutter-active', 'Nummer der aktuellen Zeile'], ['gutterBorder', '--ed-gutter-border', 'Zeilennummern: Trennlinie'],
    ['activeline', '--ed-activeline', 'Aktuelle Zeile'], ['selection', '--ed-selection', 'Markierung'], ['cursor', '--ed-cursor', 'Cursor'],
    ['bracketFg', '--ed-bracket-fg', 'Passende Klammer: Text'], ['bracketBg', '--ed-bracket-bg', 'Passende Klammer: Hintergrund'],
  ];
  const SC = [
    ['class', 'Klasse'], ['method', 'Methode / Konstruktor'], ['if', 'Verzweigung (if, else, switch)'], ['loop', 'Schleife (for, while, do)'],
    ['block', 'Sonstiger Block (try, Lambda …)'], ['body', 'Innenfläche (Rumpf)'], ['border', 'Rahmen'],
  ];
  const SC_IDS = SC.map(s => s[0]);
  const STRENGTHS = [['dezent', 'dezent'], ['normal', 'normal'], ['kraeftig', 'kräftig']];

  // ------------------------------------------------------------------ Vorlagen
  // Blockfarben von BlueJ-Desktop (aus Bildschirmfotos gemessen) und der bisherigen dunklen Darstellung
  const BLUEJ_SC = { class: '#e1f8e1', method: '#fafab4', if: '#e6e6fa', loop: '#f8e1f0', block: '#ececec', body: '#ffffff', border: '#cdcdc4' };
  const BLUEJ_SC_DEZENT = { class: '#eef8ea', method: '#fdfbe0', if: '#f0f0fb', loop: '#fbeef5', block: '#f3f4f5', body: '#ffffff', border: '#e0e0da' };
  const BLUEJ_SC_KRAEFTIG = { class: '#c9efc9', method: '#f6f08a', if: '#d2d2f7', loop: '#f3c9e3', block: '#dedede', body: '#ffffff', border: '#a9a99e' };
  const DARK_SC = { class: '#1f2f22', method: '#302e1b', if: '#24243a', loop: '#33212b', block: '#282b30', body: '#1e2024', border: '#3d434b' };
  const DARK_SC_KRAEFTIG = { class: '#24432a', method: '#45411d', if: '#2c2c55', loop: '#4a2639', block: '#33373d', body: '#1e2024', border: '#555c66' };
  const DARK_SC_DEZENT = Object.fromEntries(Object.entries(DARK_SC).map(([k, v]) => [k, k === 'body' ? v : mix(v, '#1e2024', 0.5)]));
  const BEAMER_SC = { class: '#bfeabf', method: '#f3eb6e', if: '#c4c4f2', loop: '#efbadb', block: '#d4d4d4', body: '#ffffff', border: '#7d7d72' };
  /** Farbton je Blockart; berechnete Blockfarbe = mische(Hintergrund, Farbton, Stärke) */
  const HUES = { class: '#87e387', method: '#ebeb00', if: '#9b9beb', loop: '#e387c3', block: '#b3b3b3' };
  const ALPHA = { light: { dezent: 0.14, normal: 0.25, kraeftig: 0.40 }, dark: { dezent: 0.06, normal: 0.10, kraeftig: 0.18 } };

  const BLUEJ_HL = { text: '#000000', keyword: '#660033', keyword2: '#cc0000', type: '#cc0000', string: '#337733', number: '#000000', atom: '#660033', comment: '#999999', javadoc: '#000099', meta: '#808080', def: '#000000' };
  const DARK_HL = { text: '#d7dae0', keyword: '#cc7832', keyword2: '#e8915a', type: '#e8915a', string: '#6aab73', number: '#6897bb', atom: '#cc7832', comment: '#7a8290', javadoc: '#6f9fd8', meta: '#bbb529', def: '#ffc66d' };
  const BLUEJ_ED = { bg: '#ffffff', gutterBg: '#f7f7f7', gutterBorder: '#dddddd', gutterFg: '#999999', activeline: '#e8f2ff', activelineSc: 'rgba(40, 110, 220, .07)', selection: '#d7d4f0', cursor: '#000000', bracketFg: '#00bb00', bracketBg: 'transparent' };
  const DARK_ED = { bg: '#1e2024', gutterBg: '#1e2024', gutterBorder: '#33373e', gutterFg: '#646b75', activeline: '#262a30', activelineSc: 'rgba(120, 160, 255, .08)', selection: '#264f78', cursor: '#f0f0f0', bracketFg: '#ffffff', bracketBg: '#3a5a3a' };

  // VS Code (microsoft/vscode, extensions/theme-defaults/themes, MIT)
  const VSD = { keyword: '#569cd6', control: '#c586c0', classname: '#4ec9b0', function: '#dcdcaa', variable: '#9cdcfe', def: '#9cdcfe', constant: '#4fc1ff', string: '#ce9178', number: '#b5cea8', comment: '#6a9955', javadoc: '#6a9955', meta: '#dcdcaa' };
  const VSL = { keyword: '#0000ff', control: '#af00db', classname: '#267f99', function: '#795e26', variable: '#001080', def: '#001080', constant: '#0070c1', string: '#a31515', number: '#098658', comment: '#008000', javadoc: '#008000', meta: '#795e26' };
  // Solarized (Ethan Schoonover)
  const SOL = { base03: '#002b36', base02: '#073642', base01: '#586e75', base00: '#657b83', base0: '#839496', base1: '#93a1a1', base2: '#eee8d5', base3: '#fdf6e3', yellow: '#b58900', orange: '#cb4b16', red: '#dc322f', magenta: '#d33682', violet: '#6c71c4', blue: '#268bd2', cyan: '#2aa198', green: '#859900' };
  const solHl = (fg, comment) => ({ text: fg, keyword: SOL.green, type: SOL.yellow, atom: SOL.cyan, classname: SOL.yellow, function: SOL.blue, def: SOL.blue, string: SOL.cyan, number: SOL.cyan, comment, javadoc: comment, meta: SOL.orange });

  const LIST = [];
  const PRESETS = {};
  /** Vorlage anlegen. hl: fehlende Grundrollen werden ergänzt (keyword2/type/atom ← keyword, javadoc ← comment, def ← variable/text, meta ← text) */
  function preset(id, label, group, ed, hl, opt) {
    opt = opt || {};
    hl = Object.assign({}, hl);
    if (!hl.keyword2) hl.keyword2 = hl.keyword; if (!hl.type) hl.type = hl.keyword; if (!hl.atom) hl.atom = hl.keyword;
    if (!hl.javadoc) hl.javadoc = hl.comment; if (!hl.def) hl.def = hl.variable || hl.text; if (!hl.meta) hl.meta = hl.text;
    const p = { id, label, group, ed, hl, alpha: opt.alpha || null, bold: opt.bold || [], italic: opt.italic || [], notBold: opt.notBold || [], notItalic: opt.notItalic || [], blocks: opt.blocks || null, source: opt.source || '' };
    LIST.push(p); PRESETS[id] = p; return p;
  }
  // ---- hell
  preset('bluej', 'BlueJ (Standard)', 'light', BLUEJ_ED, BLUEJ_HL, { blocks: { dezent: BLUEJ_SC_DEZENT, normal: BLUEJ_SC, kraeftig: BLUEJ_SC_KRAEFTIG }, source: 'BlueJ 5/6' });
  preset('bluejplus', 'BlueJ+ (mit Methoden, Klassen, Variablen)', 'light', BLUEJ_ED,
    Object.assign({}, BLUEJ_HL, { control: '#a0119c', classname: '#00737a', function: '#7a4a00', variable: '#1a3d8f' }),
    { blocks: { dezent: BLUEJ_SC_DEZENT, normal: BLUEJ_SC, kraeftig: BLUEJ_SC_KRAEFTIG } });
  preset('vscode-light', 'Im Stil von VS Code Light+', 'light',
    { bg: '#ffffff', gutterBg: '#ffffff', gutterBorder: '#ffffff', gutterFg: '#237893', gutterActive: '#0b216f', activeline: '#f5f5f5', selection: '#add6ff', cursor: '#000000', bracketFg: '#000000', bracketBg: mix('#ffffff', '#006400', 0.1) },
    Object.assign({ text: '#000000', operator: '#000000' }, VSL), { source: 'VS Code light_plus.json' });
  preset('vscode-light-modern', 'Im Stil von VS Code Light Modern', 'light',
    { bg: '#ffffff', gutterBg: '#ffffff', gutterBorder: '#ffffff', gutterFg: '#6e7681', gutterActive: '#171184', activeline: '#f5f5f5', selection: '#add6ff', cursor: '#000000', bracketFg: '#3b3b3b', bracketBg: mix('#ffffff', '#006400', 0.1) },
    Object.assign({ text: '#3b3b3b', operator: '#3b3b3b' }, VSL), { source: 'VS Code light_modern.json' });
  preset('npp', 'Im Stil von Notepad++', 'light',
    { bg: '#ffffff', gutterBg: '#e4e4e4', gutterBorder: '#e4e4e4', gutterFg: '#808080', activeline: '#e8e8ff', selection: '#c0c0c0', cursor: '#8000ff', bracketFg: '#ff0000', bracketBg: '#ffffff' },
    { text: '#000000', keyword: '#8000ff', control: '#0000ff', kwop: '#0000ff', self: '#0000ff', atom: '#0000ff', number: '#ff8000', string: '#808080', operator: '#000080', comment: '#008000', javadoc: '#008080' },
    { bold: ['control', 'kwop', 'self', 'atom', 'operator'], source: 'Notepad++ stylers.model.xml' });
  preset('intellij-light', 'Im Stil von IntelliJ Light', 'light',
    { bg: '#ffffff', gutterBg: '#ffffff', gutterBorder: '#ebecf0', gutterFg: '#aeb3c2', gutterActive: '#767a8a', activeline: '#fcfaed', selection: '#a6d2ff', cursor: '#000000', bracketFg: '#000000', bracketBg: '#93d9d9' },
    { text: '#080808', keyword: '#0033b3', string: '#067d17', number: '#1750eb', comment: '#8c8c8c', javadoc: '#8c8c8c', meta: '#9e880d', constant: '#871094', def: '#00627a' },
    { italic: ['comment', 'constant'], source: 'IntelliJ IDEA Light' });
  preset('eclipse', 'Im Stil von Eclipse (klassisch)', 'light',
    { bg: '#ffffff', gutterBg: '#ffffff', gutterBorder: '#e8e8e8', gutterFg: '#787878', activeline: '#e8f2fe', selection: '#b5d5ff', cursor: '#000000', bracketFg: '#000000', bracketBg: '#dcdcdc' },
    { text: '#000000', keyword: '#7f0055', string: '#2a00ff', number: '#000000', comment: '#3f7f5f', javadoc: '#3f5fbf', meta: '#646464', constant: '#0000c0', def: '#000000' },
    { bold: ['keyword', 'type', 'atom', 'constant'], italic: ['constant'], source: 'Eclipse JDT' });
  preset('solarized-light', 'Solarized hell', 'light',
    { bg: SOL.base3, gutterBg: SOL.base2, gutterBorder: SOL.base2, gutterFg: SOL.base1, gutterActive: SOL.base01, activeline: SOL.base2, selection: '#e4dcc2', cursor: SOL.base00, bracketFg: SOL.red, bracketBg: SOL.base2 },
    solHl(SOL.base00, SOL.base1), { italic: ['comment'], source: 'Solarized' });
  preset('cvd-light', 'Farbenblind-sicher (hell)', 'light',
    { bg: '#ffffff', gutterBg: '#f4f4f4', gutterBorder: '#e0e0e0', gutterFg: '#6e6e6e', gutterActive: '#000000', activeline: '#eef3f8', selection: '#c6dbef', cursor: '#000000', bracketFg: '#000000', bracketBg: '#f0e442' },
    { text: '#000000', keyword: '#0072b2', atom: '#a3497e', string: '#a14600', number: '#a3497e', comment: '#5e6b75', javadoc: '#5e6b75', meta: '#7a5c00', classname: '#007a5a' },
    { bold: ['keyword', 'type'], italic: ['comment'], source: 'Okabe-Ito-Palette (abgedunkelt)' });
  preset('beamer', 'Beamer (hoher Kontrast)', 'light',
    { bg: '#ffffff', gutterBg: '#f0f0f0', gutterBorder: '#bbbbbb', gutterFg: '#555555', gutterActive: '#000000', activeline: '#fff3b0', selection: '#a8c8ff', cursor: '#000000', bracketFg: '#000000', bracketBg: '#ffd54f' },
    { text: '#000000', keyword: '#7a003c', keyword2: '#c00000', type: '#c00000', atom: '#7a003c', string: '#1b6b1b', number: '#000000', comment: '#555555', javadoc: '#00007a', meta: '#555555', def: '#000000' },
    { bold: ['keyword', 'type'], blocks: { dezent: BLUEJ_SC, normal: BEAMER_SC } });
  // ---- dunkel
  preset('dark', 'Dunkel (Standard)', 'dark', DARK_ED, DARK_HL, { blocks: { dezent: DARK_SC_DEZENT, normal: DARK_SC, kraeftig: DARK_SC_KRAEFTIG } });
  preset('vscode-dark', 'Im Stil von VS Code Dark+', 'dark',
    { bg: '#1e1e1e', gutterBg: '#1e1e1e', gutterBorder: '#1e1e1e', gutterFg: '#858585', gutterActive: '#c6c6c6', activeline: '#282828', selection: '#264f78', cursor: '#aeafad', bracketFg: '#d4d4d4', bracketBg: mix('#1e1e1e', '#006400', 0.25) },
    Object.assign({ text: '#d4d4d4', operator: '#d4d4d4' }, VSD), { source: 'VS Code dark_plus.json' });
  preset('vscode-dark-modern', 'Im Stil von VS Code Dark Modern', 'dark',
    { bg: '#1f1f1f', gutterBg: '#1f1f1f', gutterBorder: '#1f1f1f', gutterFg: '#6e7681', gutterActive: '#cccccc', activeline: '#282828', selection: '#264f78', cursor: '#aeafad', bracketFg: '#cccccc', bracketBg: mix('#1f1f1f', '#006400', 0.25) },
    Object.assign({ text: '#cccccc', operator: '#cccccc' }, VSD), { source: 'VS Code dark_modern.json' });
  preset('npp-dark', 'Im Stil von Notepad++ Dark Mode', 'dark',
    { bg: '#3f3f3f', gutterBg: '#0c0c0c', gutterBorder: '#0c0c0c', gutterFg: '#8a8a8a', activeline: '#101010', selection: '#585858', cursor: '#8faf9f', bracketFg: '#f0f9f9', bracketBg: '#5a5a5a' },
    { text: '#dcdccc', keyword: '#cedf99', control: '#dfc47d', kwop: '#dfc47d', self: '#dfc47d', atom: '#dfc47d', number: '#8cd0d3', string: '#cc9393', operator: '#9f9d6d', comment: '#7f9f7f', javadoc: '#7f9f7f' },
    { bold: ['keyword', 'type', 'atom', 'operator', 'comment'], notBold: ['javadoc'], italic: ['comment'], source: 'Notepad++ DarkModeDefault.xml' });
  preset('darcula', 'Im Stil von IntelliJ Darcula', 'dark',
    { bg: '#2b2b2b', gutterBg: '#313335', gutterBorder: '#555555', gutterFg: '#606366', gutterActive: '#a4a3a3', activeline: '#323232', selection: '#214283', cursor: '#bbbbbb', bracketFg: '#ffef28', bracketBg: '#3b514d' },
    { text: '#a9b7c6', keyword: '#cc7832', string: '#6a8759', number: '#6897bb', comment: '#808080', javadoc: '#629755', meta: '#bbb529', constant: '#9876aa', def: '#ffc66d' },
    { italic: ['javadoc', 'constant'], source: 'IntelliJ DefaultColorSchemesManager.xml' });
  preset('solarized-dark', 'Solarized dunkel', 'dark',
    { bg: SOL.base03, gutterBg: SOL.base02, gutterBorder: SOL.base02, gutterFg: SOL.base01, gutterActive: SOL.base1, activeline: SOL.base02, selection: '#274642', cursor: SOL.base0, bracketFg: SOL.red, bracketBg: SOL.base02 },
    solHl(SOL.base0, SOL.base01), { italic: ['comment'], source: 'Solarized' });
  preset('cvd-dark', 'Farbenblind-sicher (dunkel)', 'dark',
    { bg: '#1b1b1b', gutterBg: '#1b1b1b', gutterBorder: '#333333', gutterFg: '#8a8a8a', gutterActive: '#e6e6e6', activeline: '#262626', selection: '#1f4e79', cursor: '#ffffff', bracketFg: '#000000', bracketBg: '#f0e442' },
    { text: '#e6e6e6', keyword: '#56b4e9', atom: '#cc79a7', string: '#e69f00', number: '#cc79a7', comment: '#9a9a9a', javadoc: '#9a9a9a', meta: '#f0e442', classname: '#009e73' },
    { bold: ['keyword', 'type'], italic: ['comment'], source: 'Okabe-Ito-Palette' });
  preset('beamer-dark', 'Beamer dunkel (hoher Kontrast)', 'dark',
    { bg: '#000000', gutterBg: '#000000', gutterBorder: '#444444', gutterFg: '#b0b0b0', gutterActive: '#ffffff', activeline: '#1f1f1f', selection: '#264f78', cursor: '#ffffff', bracketFg: '#000000', bracketBg: '#ffd54f' },
    { text: '#ffffff', keyword: '#ff9d5c', keyword2: '#ffcc66', type: '#ffcc66', atom: '#ff9d5c', string: '#7ee787', number: '#79c0ff', comment: '#b0b0b0', javadoc: '#9ecbff', meta: '#ffe066', def: '#ffffff' },
    { bold: ['keyword', 'type'], alpha: { dezent: 0.12, normal: 0.2, kraeftig: 0.3 } });

  const nativeId = theme => (theme === 'dark' ? 'dark' : 'bluej');

  // ------------------------------------------------------------------ Schema auflösen
  const defaultScheme = theme => ({ preset: nativeId(theme), blocks: 'normal', overrides: {} });

  /** Schema → vollständige Farben {ed, hlOwn, hl (geerbt aufgelöst), bold/italic (eigene, undefined = erbt), sc, dark} */
  function resolve(s) {
    const P = PRESETS[s.preset] || PRESETS.bluej, o = s.overrides || {};
    const ed = Object.assign({}, P.ed);
    for (const [k] of ED) if (o['ed.' + k]) ed[k] = o['ed.' + k];
    const hlOwn = Object.assign({}, P.hl);
    for (const r of ROLE_IDS) if (o['hl.' + r]) hlOwn[r] = o['hl.' + r];
    const fg = hlOwn.text, bg = ed.bg, dark = isDarkBg(bg);
    // fehlende Editor-Grundfarben aus Hintergrund/Text ableiten
    if (!ed.gutterBg) ed.gutterBg = bg; if (!ed.gutterBorder) ed.gutterBorder = mix(bg, fg, 0.12); if (!ed.gutterFg) ed.gutterFg = mix(bg, fg, 0.45);
    if (!ed.activeline) ed.activeline = mix(bg, fg, 0.06); if (!ed.selection) ed.selection = dark ? '#264f78' : '#add6ff';
    if (!ed.cursor) ed.cursor = fg; if (!ed.bracketFg) ed.bracketFg = fg; if (!ed.bracketBg) ed.bracketBg = mix(bg, '#3fb950', 0.25);
    // aktuelle Zeile über farbigen Blöcken: durchscheinend (feste Werte der beiden Standardvorlagen, sonst aus der Textfarbe)
    ed.activelineSc = P.ed.activelineSc && !o['ed.bg'] && !o['hl.text'] ? P.ed.activelineSc : rgba(fg, dark ? 0.07 : 0.05);
    const hl = {};
    const eff = r => hlOwn[r] || (COLOR_PARENT[r] ? eff(COLOR_PARENT[r]) : fg);
    for (const r of ROLE_IDS) hl[r] = eff(r);
    const bold = {}, italic = {};
    for (const r of P.bold) bold[r] = true; for (const r of P.notBold) bold[r] = false;
    for (const r of P.italic) italic[r] = true; for (const r of P.notItalic) italic[r] = false;
    for (const r of ROLE_IDS) { if (typeof o['b.' + r] === 'boolean') bold[r] = o['b.' + r]; if (typeof o['i.' + r] === 'boolean') italic[r] = o['i.' + r]; }
    const effFlag = (m, r) => (m[r] !== undefined ? m[r] : STYLE_PARENT[r] ? effFlag(m, STYLE_PARENT[r]) : false);
    const boldEff = {}, italicEff = {};
    for (const r of ROLE_IDS) { boldEff[r] = effFlag(bold, r); italicEff[r] = effFlag(italic, r); }
    // Blockfarben: feste Werte der Vorlage (solange der Hintergrund nicht geändert wurde) oder aus dem Hintergrund berechnet
    const strength = STRENGTHS.some(x => x[0] === s.blocks) ? s.blocks : 'normal';
    let sc = P.blocks && !o['ed.bg'] && P.blocks[strength] ? Object.assign({}, P.blocks[strength]) : null;
    if (!sc) {
      const a = (P.alpha || ALPHA[dark ? 'dark' : 'light'])[strength]; sc = {};
      for (const k of Object.keys(HUES)) sc[k] = mix(bg, HUES[k], a);
      sc.border = mix(bg, fg, dark ? 0.22 : 0.2);
    }
    sc.body = bg;
    for (const k of SC_IDS) if (o['sc.' + k]) sc[k] = o['sc.' + k];
    return { preset: P, ed, hlOwn, hl, bold, italic, boldEff, italicEff, sc, dark, strength };
  }

  /** Schema → CSS-Variablen (null = nicht gesetzt, die Rolle erbt bzw. CSS-Standard) */
  function varsOf(s) {
    const r = resolve(s), v = {};
    for (const [k, name] of ED) v[name] = r.ed[k] || null;
    v['--ed-activeline-sc'] = r.ed.activelineSc;
    v['--ed-error-bg'] = r.dark ? 'rgba(255, 90, 80, .18)' : 'rgba(255, 90, 80, .12)';
    v['--ws-code-bg'] = r.ed.bg;
    // Methodendeklarationen: wie Methodennamen, sonst wie „Namen bei Deklarationen“ (die beiden Standardvorlagen bleiben wie bisher)
    v['--hl-fndecl'] = r.hlOwn.function ? null : (s.preset !== 'bluej' && s.preset !== 'dark') || (s.overrides || {})['hl.def'] ? r.hlOwn.def : null;
    for (const role of ROLE_IDS) {
      v['--hl-' + role] = r.hlOwn[role] || null;
      v['--hlw-' + role] = r.bold[role] === undefined ? null : r.bold[role] ? 'bold' : 'normal';
      v['--hli-' + role] = r.italic[role] === undefined ? null : r.italic[role] ? 'italic' : 'normal';
    }
    for (const k of SC_IDS) v['--sc-' + k] = r.sc[k];
    return v;
  }

  // ------------------------------------------------------------------ Speichern / Laden
  const KEY = theme => 'wg.editor.scheme.' + (theme === 'dark' ? 'dark' : 'light');
  const OVR_KEY = /^(hl|ed|sc|b|i)\.([A-Za-z]+)$/;
  const COLOR_VAL = /^(#[0-9a-fA-F]{6}|transparent)$/;
  /** nur bekannte Schlüssel und gültige Werte übernehmen (Import, Speicher) */
  function cleanOverrides(o) {
    const out = {};
    for (const [k, v] of Object.entries(o || {})) {
      const m = OVR_KEY.exec(k); if (!m) continue;
      const [, kind, id] = m;
      if (kind === 'b' || kind === 'i') { if (typeof v === 'boolean' && ROLE_IDS.includes(id)) out[k] = v; continue; }
      if (typeof v !== 'string' || !COLOR_VAL.test(v)) continue;
      if ((kind === 'hl' && ROLE_IDS.includes(id)) || (kind === 'ed' && ED.some(e => e[0] === id)) || (kind === 'sc' && SC_IDS.includes(id))) out[k] = v.toLowerCase();
    }
    return out;
  }
  function load(theme) {
    let s = null;
    try { s = JSON.parse(localStorage.getItem(KEY(theme)) || 'null'); } catch (e) { s = null; }
    if (!s) {
      // einmalige Übernahme der bisherigen Einstellung „wg.colors.<theme>“ (eigene Farben ohne Vorlagen-Kennung)
      let old = null; try { old = JSON.parse(localStorage.getItem('wg.colors.' + theme) || 'null'); } catch (e) { old = null; }
      s = defaultScheme(theme);
      if (old && typeof old === 'object') {
        const o = {};
        for (const [k, v] of Object.entries(old)) { const m = /^(hl|sc)-(\w+)$/.exec(k); if (m) o[m[1] + '.' + m[2]] = v; }
        s.overrides = cleanOverrides(o);
        save(theme, s);
        try { localStorage.removeItem('wg.colors.' + theme); } catch (e) { }
      }
    }
    if (!PRESETS[s.preset]) s.preset = nativeId(theme);
    if (!STRENGTHS.some(x => x[0] === s.blocks)) s.blocks = 'normal';
    s.overrides = cleanOverrides(s.overrides);
    return s;
  }
  function save(theme, s) {
    try {
      const d = defaultScheme(theme);
      if (s.preset === d.preset && s.blocks === d.blocks && !Object.keys(s.overrides || {}).length) localStorage.removeItem(KEY(theme));
      else localStorage.setItem(KEY(theme), JSON.stringify({ preset: s.preset, blocks: s.blocks, overrides: s.overrides || {} }));
    } catch (e) { }
  }

  // ------------------------------------------------------------------ Anwenden
  let applied = [];
  /** Schema der aktuellen App-Darstellung als Inline-Variablen setzen – nur Werte, die vom CSS-Standard der Darstellung abweichen */
  function apply() {
    const theme = WG.ui.theme.get();
    const v = varsOf(load(theme)), nat = varsOf(defaultScheme(theme));
    const st = document.documentElement.style;
    for (const name of applied) st.removeProperty(name);
    applied = [];
    for (const name of Object.keys(v)) {
      const val = v[name];
      if (val == null || val === nat[name]) continue;
      st.setProperty(name, val); applied.push(name);
    }
    document.documentElement.classList.toggle('wg-ed-dark', isDarkBg(resolve(load(theme)).ed.bg));
  }
  document.addEventListener('wg-theme', apply);

  // ------------------------------------------------------------------ CSS-Regeln für die Rollen
  const chain = (prefix, roles, last) => roles.reduceRight((acc, r) => (acc ? `var(--${prefix}${r}, ${acc})` : `var(--${prefix}${r})`), last || '');
  const c = (...r) => chain('hl-', r);
  const w = (...r) => chain('hlw-', r, 'normal');
  const it = (...r) => chain('hli-', r, 'normal');
  /** [Selektoren relativ zum Editor/Codeblock, Farbe, Stärke, Stil] – Reihenfolge und Spezifität: Unterrollen nach Grundrollen */
  const RULES = [
    ['', c('text')],
    ['.cm-bracket, .cm-punctuation, .cm-qualifier, .cm-builtin', c('text')],
    ['.cm-keyword', c('keyword'), w('keyword'), it('keyword')],
    ['.cm-keyword.cm-kw2', c('keyword2'), w('keyword2', 'keyword'), it('keyword2', 'keyword')],
    ['.cm-keyword.cm-kwctl', c('control', 'keyword'), w('control', 'keyword'), it('control', 'keyword')],
    ['.cm-keyword.cm-kwop', c('kwop', 'keyword'), w('kwop', 'keyword'), it('kwop', 'keyword')],
    ['.cm-keyword.cm-self', c('self', 'keyword'), w('self', 'keyword'), it('self', 'keyword')],
    ['.cm-type, .cm-variable-3', c('type'), w('type'), it('type')],
    ['.cm-atom', c('atom'), w('atom'), it('atom')],
    ['.cm-string, .cm-string-2', c('string'), w('string'), it('string')],
    ['.cm-number', c('number'), w('number'), it('number')],
    ['.cm-comment', c('comment'), w('comment'), it('comment')],
    ['.cm-comment.cm-javadoc', c('javadoc', 'comment'), w('javadoc', 'comment'), it('javadoc', 'comment')],
    ['.cm-meta', c('meta'), w('meta'), it('meta')],
    ['.cm-def', c('def'), w('def'), it('def')],
    ['.cm-variable, .cm-variable-2, .cm-property', c('variable', 'text'), w('variable'), it('variable')],
    ['.cm-variable.cm-cls', c('classname', 'text'), w('classname'), it('classname')],
    ['.cm-def.cm-cls', c('classname', 'def'), w('classname', 'def'), it('classname', 'def')],
    ['.cm-variable.cm-fn', c('function', 'text'), w('function'), it('function')],
    ['.cm-def.cm-fn', c('function', 'def'), w('function', 'def'), it('function', 'def')],
    ['.cm-variable.cm-fn.cm-decl', c('fndecl', 'function', 'text'), w('function', 'def'), it('function', 'def')],
    ['.cm-variable.cm-const', c('constant', 'variable', 'text'), w('constant', 'variable'), it('constant', 'variable')],
    ['.cm-operator', c('operator', 'text'), w('operator'), it('operator')],
  ];
  const HOSTS = ['.wg-cm-host .cm-s-default', '.ws-code.cm-s-default'];
  function css() {
    return RULES.map(([sel, color, weight, style]) => {
      const sels = HOSTS.map(host => (sel ? sel.split(',').map(x => host + ' ' + x.trim()).join(', ') : host)).join(',\n');
      return sels + ' { color: ' + color + ';' + (weight ? ' font-weight: ' + weight + ';' : '') + (style ? ' font-style: ' + style + ';' : '') + ' }';
    }).join('\n');
  }
  if (!document.getElementById('wg-hl-rules')) document.head.appendChild(h('style', { id: 'wg-hl-rules' }, css()));

  // ------------------------------------------------------------------ CodeMirror-Modus „wg-java“
  /** Eigener Modus auf Basis von text/x-java. Zusätzliche Klassen für die Rollen:
   *  kw2 (class/extends/import …), kwctl (Kontrollwörter), kwop (new/instanceof), self (this/super), javadoc,
   *  cls (Klassenname: beginnt groß), const (nur Großbuchstaben), fn (Methodenname: danach folgt „(“).
   *  Einrückung, Kommentar-Umschalten und Klammern kommen unverändert aus dem Java-Modus. */
  const KW2 = new Set(['class', 'interface', 'enum', 'record', 'extends', 'implements', 'import', 'package', 'throws']);
  const CTRL = new Set(['if', 'else', 'for', 'while', 'do', 'switch', 'case', 'default', 'break', 'continue', 'return', 'throw', 'try', 'catch', 'finally', 'assert']);
  const KWOP = new Set(['new', 'instanceof']);
  const SELF = new Set(['this', 'super']);
  const PRIM = new Set(['byte', 'short', 'int', 'long', 'float', 'double', 'boolean', 'char', 'void', 'var']);
  if (window.CodeMirror && !CodeMirror.modes['wg-java']) {
    CodeMirror.defineMode('wg-java', function (config) {
      const base = CodeMirror.getMode(config, 'text/x-java');
      return Object.assign({}, base, {
        name: 'wg-java',
        startState: (ind) => ({ b: CodeMirror.startState(base, ind), jd: false, prev: '' }),
        copyState: st => ({ b: CodeMirror.copyState(base, st.b), jd: st.jd, prev: st.prev }),
        token(stream, st) {
          const start = stream.pos;
          let style = base.token(stream, st.b);
          const text = stream.string.slice(start, stream.pos);
          const prev = st.prev;
          if (text.trim()) st.prev = style || text;
          if (!style) return style;
          if (/\bcomment\b/.test(style)) {
            if (text.startsWith('/**') && !text.startsWith('/**/')) st.jd = true;
            else if (text.startsWith('/*') || text.startsWith('//')) st.jd = false;
            if (st.jd) style += ' javadoc';
            if (st.jd && /\*\/$/.test(text)) st.jd = false;
          } else if (/\bkeyword\b/.test(style)) {
            if (KW2.has(text)) style += ' kw2';
            else if (CTRL.has(text)) style += ' kwctl';
            else if (KWOP.has(text)) style += ' kwop';
            else if (SELF.has(text)) style += ' self';
          } else {
            if (/\b(type|variable-3)\b/.test(style) && !PRIM.has(text)) style = style.replace(/\b(type|variable-3)\b/, 'variable'); // String, Object … wie BlueJ schwarz
            if (/\b(variable|def)\b/.test(style)) {
              if (/^[A-Z][A-Z0-9_]+$/.test(text) && /[A-Z]/.test(text.slice(1))) style += ' const';
              else if (/^[A-Z]/.test(text)) style += ' cls';
              else if (stream.match(/^\s*\(/, false)) style += /\b(type|cls)\b/.test(prev) || prev === ']' ? ' fn decl' : ' fn'; // „int f(“, „String f(“ = Deklaration
            }
            st.prev = style;
          }
          return style;
        },
        indent: base.indent ? (st, textAfter, line) => base.indent(st.b, textAfter, line) : undefined,
        innerMode: st => ({ state: st.b, mode: base }),
      });
    });
  }
  const MODE = window.CodeMirror && CodeMirror.modes['wg-java'] ? 'wg-java' : 'text/x-java';

  // ------------------------------------------------------------------ Dialog „Editor-Farben“
  const SAMPLE = [
    '/** Ein Konto mit Kontostand. @author Ada */',
    '@SuppressWarnings("unused")',
    'public class Konto extends Object',
    '{',
    '    private static final int MAX_BETRAG = 1000;',
    '    private double stand = 0.5;',
    '    private String name = "Ada";',
    '',
    '    public void einzahlen(int betrag)',
    '    {',
    '        // nur gültige Beträge',
    '        if (betrag > 0 && betrag <= MAX_BETRAG)',
    '        {',
    '            stand = stand + betrag;',
    '        }',
    '        for (int i = 0; i < 3; i++)',
    '        {',
    '            System.out.println(this.name + i);',
    '        }',
    '        boolean ok = new Konto() instanceof Object;',
    '        return;',
    '    }',
    '}',
  ].join('\n');
  const FORMAT = 'webbluej-editor-farben';

  function dialog(app) {
    const theme = WG.ui.theme.get();
    let s = load(theme);
    const ed = app && app.editor;
    const commit = () => { save(theme, s); apply(); refresh(); };
    const setO = (k, v) => { if (v === undefined) delete s.overrides[k]; else s.overrides[k] = v; commit(); };

    // Vorlage und Blockfarben
    const presetSel = h('select', { class: 'wg-input', 'aria-label': 'Vorlage' },
      ...[['light', 'Hell'], ['dark', 'Dunkel']].map(([g, label]) => h('optgroup', { label }, ...LIST.filter(p => p.group === g).map(p => h('option', { value: p.id }, p.label)))));
    presetSel.addEventListener('change', async () => {
      const id = presetSel.value;
      if (Object.keys(s.overrides).length && !(await WG.ui.confirm('Vorlage wechseln', 'Deine eigenen Anpassungen an der bisherigen Vorlage gehen dabei verloren.', 'Wechseln'))) { presetSel.value = s.preset; return; }
      s = { preset: id, blocks: s.blocks, overrides: {} }; commit();
    });
    const blockSel = h('select', { class: 'wg-input', 'aria-label': 'Blockfarben' }, h('option', { value: 'aus' }, 'aus'), ...STRENGTHS.map(([v, l]) => h('option', { value: v }, l)));
    blockSel.addEventListener('change', () => {
      const v = blockSel.value;
      if (v === 'aus') { if (ed) ed.setScopes(false); if (pv.layer) pv.layer.setEnabled(false); refresh(); return; }
      if (ed && !ed.scopesOn) ed.setScopes(true);
      if (pv.layer) pv.layer.setEnabled(true);
      s.blocks = v; commit();
    });
    const changedBadge = h('span', { class: 'wg-color-badge', title: 'Die Vorlage wurde mit eigenen Farben angepasst' }, 'angepasst');

    // Vorschau: echter CodeMirror (nur lesen) mit farbigen Blöcken, Markierung und Klammer-Treffer
    const pvHost = h('div', { class: 'wg-cm-host wg-color-preview' });
    const pv = { cm: null, layer: null };
    const warn = h('div', { class: 'wg-color-warn' });

    // Anpassen
    const inputs = {};
    const colorInput = (key, get) => {
      const inp = h('input', { type: 'color' });
      inp.addEventListener('input', () => setO(key, inp.value.toLowerCase()));
      inputs[key] = { inp, get }; return inp;
    };
    const toggle = (key, label, title, get) => {
      const b = h('button', { type: 'button', class: 'wg-color-flag', title, 'aria-pressed': 'false' }, label);
      b.addEventListener('click', () => setO(key, !get()));
      inputs[key] = { btn: b, get }; return b;
    };
    const edRows = ED.map(([k, , label]) => h('label', { class: 'wg-color-row' }, colorInput('ed.' + k, r => r.ed[k] === 'transparent' ? r.ed.bg : (k === 'gutterActive' && !r.ed[k] ? r.ed.gutterFg : r.ed[k])), h('span', null, label)));
    const roleRows = ROLES.map(([role, label]) => {
      const row = h('div', { class: 'wg-color-row', 'data-role': role },
        colorInput('hl.' + role, r => r.hl[role]),
        toggle('b.' + role, 'F', 'fett', () => resolve(s).boldEff[role]),
        toggle('i.' + role, 'K', 'kursiv', () => resolve(s).italicEff[role]),
        h('span', { class: 'wg-color-label' }, label), h('span', { class: 'wg-color-ratio' }));
      return row;
    });
    const scRows = SC.map(([k, label]) => h('label', { class: 'wg-color-row' }, colorInput('sc.' + k, r => r.sc[k]), h('span', null, label)));
    const details = h('details', { class: 'wg-color-details' }, h('summary', null, 'Farben anpassen'),
      h('div', { class: 'wg-color-cols' },
        h('fieldset', null, h('legend', null, 'Syntax'), ...roleRows),
        h('div', null,
          h('fieldset', null, h('legend', null, 'Editor'), ...edRows),
          h('fieldset', null, h('legend', null, 'Blöcke'), ...scRows))));

    function refresh() {
      const r = resolve(s);
      presetSel.value = s.preset;
      blockSel.value = ed && !ed.scopesOn ? 'aus' : s.blocks;
      changedBadge.style.display = Object.keys(s.overrides).length ? '' : 'none';
      for (const [key, x] of Object.entries(inputs)) {
        const v = x.get(r);
        if (x.inp) { const hx = rgb(v) ? norm(v) : '#000000'; if (x.inp.value.toLowerCase() !== hx) x.inp.value = hx; }
        if (x.btn) { x.btn.classList.toggle('on', !!v); x.btn.setAttribute('aria-pressed', v ? 'true' : 'false'); }
      }
      const low = [];
      for (const row of roleRows) {
        const role = row.dataset.role, own = !!r.hlOwn[role], ratio = contrast(r.hl[role], r.ed.bg);
        row.classList.toggle('inherited', !own);
        row.title = own ? '' : 'Übernimmt die Farbe von „' + ROLE_LABEL[COLOR_PARENT[role] || 'text'] + '“';
        const rt = row.querySelector('.wg-color-ratio');
        rt.textContent = ratio < 4.5 ? '⚠ ' + ratio.toFixed(1).replace('.', ',') + ' : 1' : '';
        rt.title = ratio < 4.5 ? 'Wenig Kontrast zum Hintergrund (empfohlen mindestens 4,5 : 1)' : '';
        if (ratio < 4.5 && (own || role === 'text')) low.push(ROLE_LABEL[role].replace(/\s+(\(|\/\/|\/\*|").*$/, '') + ' ' + ratio.toFixed(1).replace('.', ',') + ' : 1');
      }
      warn.textContent = low.length ? '⚠ Wenig Kontrast zum Hintergrund (empfohlen ≥ 4,5 : 1): ' + low.join(' · ') : 'Alle Syntaxfarben haben genug Kontrast zum Hintergrund (≥ 4,5 : 1).';
      warn.classList.toggle('bad', !!low.length);
      if (pv.layer && pv.layer.enabled) pv.layer.render();
    }

    async function doImport() {
      const files = await WG.ui.pickFile('.json,application/json'); if (!files.length) return;
      let d = null; try { d = JSON.parse(await files[0].text()); } catch (e) { d = null; }
      if (!d || d.format !== FORMAT || !PRESETS[d.preset]) { WG.ui.alert('Import nicht möglich', 'Die Datei enthält kein Editor-Farbschema von W9K Classes/W9K Worlds.'); return; }
      s = { preset: d.preset, blocks: STRENGTHS.some(x => x[0] === d.blocks) ? d.blocks : 'normal', overrides: cleanOverrides(d.overrides) };
      commit(); WG.ui.toast('Farbschema „' + PRESETS[s.preset].label + '“ übernommen');
    }
    function doExport() {
      const d = { format: FORMAT, version: 1, name: PRESETS[s.preset].label + (Object.keys(s.overrides).length ? ' (angepasst)' : ''), preset: s.preset, blocks: s.blocks, overrides: s.overrides };
      WG.ui.download(new Blob([JSON.stringify(d, null, 2) + '\n'], { type: 'application/json' }), 'editor-farben-' + s.preset + '.json');
    }

    const body = h('div', { class: 'wg-colors' },
      h('p', { class: 'wg-small' }, `Gilt, solange die Oberfläche ${theme === 'dark' ? 'dunkel' : 'hell'} ist, und wird in diesem Browser gespeichert. Jede Vorlage ist wählbar – auch ein dunkler Editor in heller Oberfläche.`),
      h('div', { class: 'wg-color-top' },
        h('label', null, 'Vorlage ', presetSel, ' ', changedBadge),
        h('label', null, 'Blockfarben ', blockSel)),
      pvHost, warn, details);
    WG.ui.dialog({
      title: 'Editor-Farben', body, width: '820px',
      ready: () => {
        if (!window.CodeMirror) return;
        pv.cm = CodeMirror(pvHost, { value: SAMPLE, mode: MODE, lineNumbers: true, readOnly: true, indentUnit: 4, styleActiveLine: true, matchBrackets: true });
        if (WG.scopes) { pv.layer = new WG.scopes.ScopeLayer(pv.cm); pv.layer.setEnabled(!ed || ed.scopesOn); }
        // aktuelle Zeile mit Klammer-Treffer, dazu eine Markierung
        pv.cm.setSelections([{ anchor: { line: 11, ch: 12 }, head: { line: 11, ch: 12 } }, { anchor: { line: 13, ch: 12 }, head: { line: 13, ch: 17 } }], 0);
        setTimeout(() => { pv.cm.refresh(); refresh(); }, 0);
      },
      buttons: [
        { label: 'Exportieren…', action: () => { doExport(); return false; } },
        { label: 'Importieren…', action: () => { doImport(); return false; } },
        { label: 'Auf Vorlage zurücksetzen', action: () => { s.overrides = {}; commit(); return false; } },
        { label: 'Fertig', primary: true },
      ],
    });
    refresh();
  }

  WG.colors = {
    apply, dialog, resolve, varsOf, load, save, PRESETS, LIST, ROLES, MODE, FORMAT,
    util: { mix, contrast, lum },
    // Kompatibilität: frühere Standardfarben
    BLUEJ: Object.assign({}, ...Object.entries(BLUEJ_SC).map(([k, v]) => ({ ['sc-' + k]: v })), ...Object.entries(BLUEJ_HL).map(([k, v]) => ({ ['hl-' + k]: v }))),
    DARK: Object.assign({}, ...Object.entries(DARK_SC).map(([k, v]) => ({ ['sc-' + k]: v })), ...Object.entries(DARK_HL).map(([k, v]) => ({ ['hl-' + k]: v }))),
  };
  apply();
})();
