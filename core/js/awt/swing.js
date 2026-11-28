/* W9K Worlds/W9K Classes – javax.swing-Teilmenge auf HTML: Komponenten, Layout-Manager, Fenster (JFrame) als
 * schwebende Fenster in der Seite, ActionListener/ChangeListener, JOptionPane.showMessageDialog.
 * Interne Felder/Methoden beginnen mit '$' (keine Kollision mit Attributen von Schülerklassen). */
(function () {
  'use strict';
  const rt = WG.rt, awt = WG.awt;
  const { Color, Font, Dimension, Point, Rectangle, Insets, Graphics2D } = awt;
  const javaCls = awt.$cls;
  const mk = (tag, cls) => { const e = document.createElement(tag); if (cls) e.className = cls; return e; };
  const TITLE_H = 29; // Höhe der Titelleiste (Fensterdekoration) in px
  const PANEL_BG = new Color(238, 238, 238);

  // ------------------------------------------------------------ Ausnahmen (für try/catch in Vorlagen)
  for (const [n, sup] of [['UnsupportedLookAndFeelException', 'Exception'], ['ClassNotFoundException', 'Exception'], ['InstantiationException', 'Exception'], ['IllegalAccessException', 'Exception']]) {
    const c = class extends rt[sup] { }; javaCls(c, n, n === 'UnsupportedLookAndFeelException' ? 'javax.swing' : 'java.lang'); rt[n] = c;
  }

  // ------------------------------------------------------------ Ereignisse
  class EventObject extends rt.JObject {
    constructor(src) { super(); this.$src = src; }
    getSource() { return this.$src; }
    toString() { return rt.$classFullName(this.constructor) + '[source=' + rt.$str(this.$src) + ']'; }
  }
  javaCls(EventObject, 'EventObject', 'java.util'); awt.EventObject = EventObject;
  class AWTEvent extends EventObject { constructor(src, id) { super(src); this.$id = id | 0; } getID() { return this.$id; } }
  javaCls(AWTEvent, 'AWTEvent', 'java.awt'); awt.AWTEvent = AWTEvent;
  class ActionEvent extends AWTEvent {
    constructor(src, id, cmd, when, mods) { super(src, id === undefined ? 1001 : id); this.$cmd = cmd === undefined ? null : cmd; this.$when = when || Date.now(); this.$mods = mods | 0; }
    getActionCommand() { return this.$cmd; } getWhen() { return this.$when; } getModifiers() { return this.$mods; }
    paramString() { return 'ACTION_PERFORMED,cmd=' + this.$cmd; }
  }
  javaCls(ActionEvent, 'ActionEvent', 'java.awt.event'); awt.ActionEvent = ActionEvent; ActionEvent.ACTION_PERFORMED = 1001;
  class ChangeEvent extends EventObject { }
  javaCls(ChangeEvent, 'ChangeEvent', 'javax.swing.event'); awt.ChangeEvent = ChangeEvent;

  // ------------------------------------------------------------ Layout-/Paint-Planung
  const pendingLayout = new Set(), pendingPaint = new Set(); let flushId = 0;
  function flush() {
    flushId = 0;
    for (const w of Array.from(pendingLayout)) { pendingLayout.delete(w); try { w.$layoutNow(); } catch (e) { console.error(e); } }
    for (const c of Array.from(pendingPaint)) { pendingPaint.delete(c); try { c.$paintNow(); } catch (e) { console.error(e); } }
  }
  const schedule = () => { if (!flushId) flushId = requestAnimationFrame(flush); };
  awt.$scheduleLayout = w => { if (w && w.$layoutNow) { pendingLayout.add(w); schedule(); } };
  awt.$schedulePaint = c => { pendingPaint.add(c); schedule(); };

  // ------------------------------------------------------------ Component
  class Component extends rt.JObject {
    constructor() {
      super();
      this.$el = this.$createEl(); this.$el.classList.add('awt-comp'); this.$el.$comp = this;
      this.$parent = null; this.$x = 0; this.$y = 0; this.$w = 0; this.$h = 0; this.$boundsSet = false;
      this.$visible = true; this.$enabled = true; this.$font = null; this.$fg = null; this.$bg = null; this.$opaque = this.$defaultOpaque();
      this.$prefSize = null; this.$minSize = null; this.$maxSize = null; this.$listeners = new Map(); this.$name = null;
    }
    $createEl() { return mk('div'); }
    $defaultOpaque() { return false; }
    $control() { return null; }
    // --- Listener
    $addL(type, l) { if (l === null || l === undefined) return; const a = this.$listeners.get(type) || []; a.push(l); this.$listeners.set(type, a); }
    $removeL(type, l) { const a = this.$listeners.get(type); if (!a) return; const i = a.indexOf(l); if (i >= 0) a.splice(i, 1); }
    $fire(type, method, ev) { const ls = this.$listeners.get(type); if (!ls || !ls.length) return; for (const l of ls.slice()) awt.dispatch(() => rt.$callFn(l, method, ev), method); }
    // --- Geometrie
    setBounds(x, y, w, h) { if (x instanceof Rectangle) { h = x.height; w = x.width; y = x.y; x = x.x; } this.$x = x | 0; this.$y = y | 0; this.$w = w | 0; this.$h = h | 0; this.$boundsSet = true; this.$applyBounds(); this.$relayoutParent(); }
    $setBoundsInternal(x, y, w, h) { const changed = this.$w !== (w | 0) || this.$h !== (h | 0); this.$x = x | 0; this.$y = y | 0; this.$w = w | 0; this.$h = h | 0; this.$applyBounds(changed); }
    $applyBounds(sizeChanged) { const s = this.$el.style; s.left = this.$x + 'px'; s.top = this.$y + 'px'; s.width = Math.max(0, this.$w) + 'px'; s.height = Math.max(0, this.$h) + 'px'; if (sizeChanged !== false) this.$sized(); }
    $sized() { }
    setLocation(x, y) { if (x instanceof Point) { y = x.y; x = x.x; } this.setBounds(x, y, this.$w, this.$h); }
    setSize(w, h) { if (w instanceof Dimension) { h = w.height; w = w.width; } this.setBounds(this.$x, this.$y, w, h); }
    getX() { return this.$x; } getY() { return this.$y; } getWidth() { return this.$w; } getHeight() { return this.$h; }
    getSize() { return new Dimension(this.$w, this.$h); } getLocation() { return new Point(this.$x, this.$y); } getBounds() { return new Rectangle(this.$x, this.$y, this.$w, this.$h); }
    getLocationOnScreen() { const r = this.$el.getBoundingClientRect(); const a = awt.wm.areaRect(); return new Point(Math.round(r.left - a.left), Math.round(r.top - a.top)); }
    setPreferredSize(d) { this.$prefSize = d ? new Dimension(d) : null; this.$relayoutParent(); }
    getPreferredSize() { if (this.$prefSize) return new Dimension(this.$prefSize); return this.$measure(); }
    setMinimumSize(d) { this.$minSize = d ? new Dimension(d) : null; } getMinimumSize() { return this.$minSize ? new Dimension(this.$minSize) : this.getPreferredSize(); }
    setMaximumSize(d) { this.$maxSize = d ? new Dimension(d) : null; } getMaximumSize() { return this.$maxSize ? new Dimension(this.$maxSize) : new Dimension(32767, 32767); }
    isPreferredSizeSet() { return !!this.$prefSize; }
    /** natürliche Größe des DOM-Elements (ohne feste Breite/Höhe) */
    $measure() {
      const e = this.$el, s = e.style; const ow = s.width, oh = s.height;
      s.width = 'auto'; s.height = 'auto';
      const w = e.offsetWidth, h = e.offsetHeight;
      s.width = ow; s.height = oh;
      return new Dimension(w, h);
    }
    // --- Zustand
    setVisible(v) { this.$visible = !!v; this.$el.style.display = v ? '' : 'none'; this.$relayoutParent(); }
    isVisible() { return this.$visible; } isShowing() { return this.$visible && this.$el.isConnected; } isDisplayable() { return this.$el.isConnected; }
    setEnabled(v) { this.$enabled = !!v; this.$el.classList.toggle('awt-disabled', !v); const c = this.$control(); if (c) c.disabled = !this.$enabled; }
    isEnabled() { return this.$enabled; }
    setFont(f) { this.$font = f || null; this.$el.style.font = f ? f.css() : ''; this.$relayoutParent(); this.repaint(); }
    getFont() { return this.$font || (this.$parent ? this.$parent.getFont() : Font.$default); }
    getFontMetrics(f) { return new awt.FontMetrics(f || this.getFont()); }
    setForeground(c) { this.$fg = c || null; this.$el.style.color = c ? c.css() : ''; this.repaint(); }
    getForeground() { return this.$fg || (this.$parent ? this.$parent.getForeground() : Color.BLACK); }
    setBackground(c) { this.$bg = c || null; this.$applyBg(); this.repaint(); }
    $applyBg() { this.$el.style.background = (this.$bg && this.$opaque) ? this.$bg.css() : ''; const ctl = this.$control(); if (ctl && ctl !== this.$el) ctl.style.background = this.$bg ? this.$bg.css() : ''; }
    getBackground() { return this.$bg || (this.$parent ? this.$parent.getBackground() : PANEL_BG); }
    setOpaque(o) { this.$opaque = !!o; this.$applyBg(); } isOpaque() { return this.$opaque; }
    setName(n) { this.$name = n; } getName() { return this.$name; }
    setToolTipText(t) { this.$el.title = t === null || t === undefined ? '' : rt.$str(t); } getToolTipText() { return this.$el.title || null; }
    setCursor() { } getCursor() { return null; } setFocusable() { } isFocusable() { return true; }
    requestFocus() { const c = this.$control() || this.$el; try { c.focus(); } catch (e) { } } requestFocusInWindow() { this.requestFocus(); return true; }
    hasFocus() { return document.activeElement === (this.$control() || this.$el); } isFocusOwner() { return this.hasFocus(); }
    getParent() { return this.$parent; }
    $window() { let c = this; while (c && !(c instanceof Window)) c = c.$parent; return c; }
    repaint() { this.$repaint(); }
    $repaint() { if (this.$parent) this.$parent.$repaint(); }
    revalidate() { this.$relayoutParent(); } validate() { this.$relayoutParent(); } invalidate() { } doLayout() { }
    $relayoutParent() { const w = this.$window(); if (w) awt.$scheduleLayout(w); }
    paint(g) { } update(g) { this.paint(g); } paintAll(g) { this.paint(g); }
    getGraphics() { return null; }
    /** Offscreen-Bild (Doppelpufferung wie in der BlueJ-Leinwand); Größe mindestens 1×1 */
    createImage(w, h) { return new awt.BufferedImage(Math.max(1, w | 0), Math.max(1, h | 0), 2); }
    getToolkit() { return awt.Toolkit.getDefaultToolkit(); }
    contains(x, y) { if (x instanceof Point) { y = x.y; x = x.x; } return x >= 0 && y >= 0 && x < this.$w && y < this.$h; }
    toString() { return rt.$className(this.constructor) + '[' + (this.$name ? this.$name + ',' : '') + this.$x + ',' + this.$y + ',' + this.$w + 'x' + this.$h + ']'; }
  }
  javaCls(Component, 'Component', 'java.awt'); awt.Component = Component;

  // ------------------------------------------------------------ Container
  class Container extends Component {
    constructor() { super(); this.$children = []; this.$layout = null; this.$constraints = new Map(); }
    add(a, b, c) {
      let comp, constraint = null, index = -1;
      if (typeof a === 'string') { constraint = a; comp = b; }
      else { comp = a; if (typeof b === 'number') index = b; else if (b !== undefined && b !== null) { constraint = b; if (typeof c === 'number') index = c; } }
      if (!(comp instanceof Component)) throw new rt.IllegalArgumentException('add(): Das Argument ist keine Komponente (Component)');
      if (comp === this) throw new rt.IllegalArgumentException('adding container\'s parent to itself');
      if (comp.$parent) comp.$parent.remove(comp);
      comp.$parent = this;
      if (index >= 0 && index < this.$children.length) { this.$children.splice(index, 0, comp); this.$el.insertBefore(comp.$el, this.$children[index + 1].$el); }
      else { this.$children.push(comp); this.$el.appendChild(comp.$el); }
      if (constraint !== null) this.$constraints.set(comp, constraint);
      if (!comp.$boundsSet && !this.$layout) comp.$setBoundsInternal(0, 0, 0, 0);
      this.$relayoutParent(); return comp;
    }
    remove(c) { if (typeof c === 'number') c = this.$children[c]; const i = this.$children.indexOf(c); if (i < 0) return; this.$children.splice(i, 1); c.$parent = null; c.$el.remove(); this.$constraints.delete(c); this.$relayoutParent(); }
    removeAll() { for (const c of this.$children.slice()) this.remove(c); }
    getComponents() { return rt.$arr ? rt.$arr('Component', this.$children.slice()) : this.$children.slice(); } getComponent(i) { if (i < 0 || i >= this.$children.length) throw new rt.ArrayIndexOutOfBoundsException('No such child: ' + i); return this.$children[i]; } getComponentCount() { return this.$children.length; }
    getComponentAt(x, y) { if (x instanceof Point) { y = x.y; x = x.x; } for (let i = this.$children.length - 1; i >= 0; i--) { const c = this.$children[i]; if (c.$visible && c.contains(x - c.$x, y - c.$y)) return c; } return this.contains(x, y) ? this : null; }
    isAncestorOf(c) { while (c) { if (c.$parent === this) return true; c = c.$parent; } return false; }
    setLayout(l) { this.$layout = l || null; this.$relayoutParent(); } getLayout() { return this.$layout; }
    getInsets() { return new Insets(0, 0, 0, 0); } getInsets$() { return this.getInsets(); }
    $inner() { const i = this.getInsets(); return { x: i.left, y: i.top, w: Math.max(0, this.$w - i.left - i.right), h: Math.max(0, this.$h - i.top - i.bottom) }; }
    getPreferredSize() {
      if (this.$prefSize) return new Dimension(this.$prefSize);
      const i = this.getInsets();
      if (this.$layout) { const d = this.$layout.$pref(this); return new Dimension(d.width + i.left + i.right, d.height + i.top + i.bottom); }
      if (this.$children.length) { let w = 0, h = 0; for (const c of this.$children) if (c.$visible) { w = Math.max(w, c.$x + c.$w); h = Math.max(h, c.$y + c.$h); } return new Dimension(w + i.left + i.right, h + i.top + i.bottom); }
      const d = this.$measure(); return new Dimension(d.width + i.left + i.right, d.height + i.top + i.bottom); // Blatt-Komponente (JLabel, JButton …): natürliche DOM-Größe
    }
    doLayout() { this.$doLayout(); } validate() { this.$doLayout(); }
    $doLayout() {
      if (this.$layout) this.$layout.$layout(this);
      for (const c of this.$children) if (c instanceof Container) c.$doLayout();
    }
    $sized() { super.$sized(); }
    paintComponents(g) { }
  }
  javaCls(Container, 'Container', 'java.awt'); awt.Container = Container;
  const visibleChildren = c => c.$children.filter(x => x.$visible);
  const prefOf = c => { const d = c.getPreferredSize(); const mn = c.$minSize; if (mn) { d.width = Math.max(d.width, mn.width); d.height = Math.max(d.height, mn.height); } return d; };

  // ------------------------------------------------------------ Layout-Manager
  class LayoutManager extends rt.JObject { $pref(c) { return new Dimension(0, 0); } $layout(c) { } }
  javaCls(LayoutManager, 'LayoutManager', 'java.awt'); awt.LayoutManager = LayoutManager;

  class FlowLayout extends LayoutManager {
    constructor(align, hgap, vgap) { super(); this.$align = align === undefined ? 1 : align; this.$hgap = hgap === undefined ? 5 : hgap; this.$vgap = vgap === undefined ? 5 : vgap; }
    setAlignment(a) { this.$align = a; } getAlignment() { return this.$align; } setHgap(g) { this.$hgap = g; } setVgap(g) { this.$vgap = g; } getHgap() { return this.$hgap; } getVgap() { return this.$vgap; }
    $pref(c) { let w = 0, h = 0, n = 0; for (const ch of visibleChildren(c)) { const d = prefOf(ch); w += d.width; h = Math.max(h, d.height); n++; } return new Dimension(w + this.$hgap * (n + 1), h + this.$vgap * 2); }
    $layout(c) {
      const in_ = c.$inner(); const maxW = in_.w; let rows = [], row = [], rowW = 0, rowH = 0;
      for (const ch of visibleChildren(c)) {
        const d = prefOf(ch); ch.$pd = d;
        if (row.length && rowW + this.$hgap + d.width > maxW - 2 * this.$hgap) { rows.push({ row, rowW, rowH }); row = []; rowW = 0; rowH = 0; }
        if (row.length) rowW += this.$hgap;
        rowW += d.width; rowH = Math.max(rowH, d.height); row.push(ch);
      }
      if (row.length) rows.push({ row, rowW, rowH });
      let y = in_.y + this.$vgap;
      for (const r of rows) {
        let x = in_.x + (this.$align === 0 || this.$align === 3 ? this.$hgap : this.$align === 2 || this.$align === 4 ? maxW - r.rowW - this.$hgap : Math.floor((maxW - r.rowW) / 2));
        for (const ch of r.row) { const d = ch.$pd; ch.$setBoundsInternal(x, y + Math.floor((r.rowH - d.height) / 2), d.width, d.height); x += d.width + this.$hgap; }
        y += r.rowH + this.$vgap;
      }
    }
  }
  javaCls(FlowLayout, 'FlowLayout', 'java.awt'); awt.FlowLayout = FlowLayout; Object.assign(FlowLayout, { LEFT: 0, CENTER: 1, RIGHT: 2, LEADING: 3, TRAILING: 4 });

  class BorderLayout extends LayoutManager {
    constructor(hgap, vgap) { super(); this.$hgap = hgap | 0; this.$vgap = vgap | 0; }
    setHgap(g) { this.$hgap = g; } setVgap(g) { this.$vgap = g; } getHgap() { return this.$hgap; } getVgap() { return this.$vgap; }
    $slot(c, ch) { const k = c.$constraints.get(ch); const s = k === undefined || k === null ? 'Center' : String(k); return ({ 'North': 'N', 'South': 'S', 'East': 'E', 'West': 'W', 'Center': 'C', 'First': 'N', 'Last': 'S', 'Before': 'W', 'After': 'E' })[s] || 'C'; }
    $parts(c) { const p = {}; for (const ch of visibleChildren(c)) p[this.$slot(c, ch)] = ch; return p; }
    $pref(c) {
      const p = this.$parts(c); const d = k => p[k] ? prefOf(p[k]) : new Dimension(0, 0);
      const n = d('N'), s = d('S'), e = d('E'), w = d('W'), m = d('C');
      const midW = w.width + m.width + e.width + (w.width ? this.$hgap : 0) + (e.width ? this.$hgap : 0);
      const midH = Math.max(w.height, m.height, e.height);
      return new Dimension(Math.max(n.width, s.width, midW), n.height + s.height + midH + (n.height ? this.$vgap : 0) + (s.height ? this.$vgap : 0));
    }
    $layout(c) {
      const p = this.$parts(c); const r = c.$inner(); let top = r.y, bottom = r.y + r.h, left = r.x, right = r.x + r.w;
      if (p.N) { const d = prefOf(p.N); p.N.$setBoundsInternal(left, top, right - left, d.height); top += d.height + this.$vgap; }
      if (p.S) { const d = prefOf(p.S); p.S.$setBoundsInternal(left, bottom - d.height, right - left, d.height); bottom -= d.height + this.$vgap; }
      if (p.E) { const d = prefOf(p.E); p.E.$setBoundsInternal(right - d.width, top, d.width, bottom - top); right -= d.width + this.$hgap; }
      if (p.W) { const d = prefOf(p.W); p.W.$setBoundsInternal(left, top, d.width, bottom - top); left += d.width + this.$hgap; }
      if (p.C) p.C.$setBoundsInternal(left, top, Math.max(0, right - left), Math.max(0, bottom - top));
    }
  }
  javaCls(BorderLayout, 'BorderLayout', 'java.awt'); awt.BorderLayout = BorderLayout;
  Object.assign(BorderLayout, { NORTH: 'North', SOUTH: 'South', EAST: 'East', WEST: 'West', CENTER: 'Center', PAGE_START: 'First', PAGE_END: 'Last', LINE_START: 'Before', LINE_END: 'After' });

  class GridLayout extends LayoutManager {
    constructor(rows, cols, hgap, vgap) { super(); this.$rows = rows === undefined ? 1 : rows | 0; this.$cols = cols | 0; this.$hgap = hgap | 0; this.$vgap = vgap | 0; if (this.$rows === 0 && this.$cols === 0) throw new rt.IllegalArgumentException('rows and cols cannot both be zero'); }
    setRows(r) { this.$rows = r; } setColumns(c) { this.$cols = c; } getRows() { return this.$rows; } getColumns() { return this.$cols; } setHgap(g) { this.$hgap = g; } setVgap(g) { this.$vgap = g; }
    $grid(n) { let rows = this.$rows, cols = this.$cols; if (rows > 0) cols = Math.ceil(n / rows); else rows = Math.ceil(n / cols); return { rows: Math.max(1, rows), cols: Math.max(1, cols) }; }
    $pref(c) { const ch = visibleChildren(c); const g = this.$grid(ch.length); let w = 0, h = 0; for (const x of ch) { const d = prefOf(x); w = Math.max(w, d.width); h = Math.max(h, d.height); } return new Dimension(g.cols * w + (g.cols - 1) * this.$hgap, g.rows * h + (g.rows - 1) * this.$vgap); }
    $layout(c) {
      const ch = visibleChildren(c); if (!ch.length) return; const g = this.$grid(ch.length); const r = c.$inner();
      const cw = (r.w - (g.cols - 1) * this.$hgap) / g.cols, rh = (r.h - (g.rows - 1) * this.$vgap) / g.rows;
      ch.forEach((x, i) => { const col = i % g.cols, row = Math.floor(i / g.cols); x.$setBoundsInternal(Math.round(r.x + col * (cw + this.$hgap)), Math.round(r.y + row * (rh + this.$vgap)), Math.round(cw), Math.round(rh)); });
    }
  }
  javaCls(GridLayout, 'GridLayout', 'java.awt'); awt.GridLayout = GridLayout;

  class BoxLayout extends LayoutManager {
    constructor(target, axis) { super(); this.$axis = axis | 0; }
    $pref(c) { let w = 0, h = 0; const vert = this.$axis === 1 || this.$axis === 3; for (const ch of visibleChildren(c)) { const d = prefOf(ch); if (vert) { w = Math.max(w, d.width); h += d.height; } else { w += d.width; h = Math.max(h, d.height); } } return new Dimension(w, h); }
    $layout(c) {
      const r = c.$inner(); const vert = this.$axis === 1 || this.$axis === 3; const ch = visibleChildren(c); if (!ch.length) return;
      const ds = ch.map(prefOf); const total = ds.reduce((a, d) => a + (vert ? d.height : d.width), 0);
      const extra = Math.max(0, (vert ? r.h : r.w) - total); const flex = ch.filter(x => !x.$maxSize || (vert ? x.$maxSize.height : x.$maxSize.width) > 1000).length;
      let pos = vert ? r.y : r.x;
      ch.forEach((x, i) => {
        const d = ds[i]; const mx = x.$maxSize; const grow = flex && (!mx || (vert ? mx.height : mx.width) > 1000) ? extra / flex : 0;
        if (vert) { const w = Math.min(r.w, mx ? mx.width : r.w); x.$setBoundsInternal(r.x + Math.floor((r.w - w) / 2), Math.round(pos), w, Math.round(d.height + grow)); pos += d.height + grow; }
        else { const h = Math.min(r.h, mx ? mx.height : r.h); x.$setBoundsInternal(Math.round(pos), r.y + Math.floor((r.h - h) / 2), Math.round(d.width + grow), h); pos += d.width + grow; }
      });
    }
  }
  javaCls(BoxLayout, 'BoxLayout', 'javax.swing'); awt.BoxLayout = BoxLayout; Object.assign(BoxLayout, { X_AXIS: 0, Y_AXIS: 1, LINE_AXIS: 2, PAGE_AXIS: 3 });

  // ------------------------------------------------------------ Rahmen (Border)
  class Border extends rt.JObject { constructor() { super(); this.$insets = new Insets(0, 0, 0, 0); } getBorderInsets() { return this.$insets; } $apply(el) { } $title() { return null; } }
  javaCls(Border, 'Border', 'javax.swing.border'); awt.Border = Border;
  class EmptyBorder extends Border { constructor(t, l, b, r) { super(); if (t instanceof Insets) { this.$insets = new Insets(t.top, t.left, t.bottom, t.right); } else this.$insets = new Insets(t, l, b, r); } }
  javaCls(EmptyBorder, 'EmptyBorder', 'javax.swing.border'); awt.EmptyBorder = EmptyBorder;
  class LineBorder extends Border { constructor(color, thick, rounded) { super(); this.$color = color || Color.BLACK; this.$thick = thick === undefined ? 1 : thick | 0; this.$rounded = !!rounded; this.$insets = new Insets(this.$thick, this.$thick, this.$thick, this.$thick); } getLineColor() { return this.$color; } getThickness() { return this.$thick; } $apply(el) { el.style.border = `${this.$thick}px solid ${this.$color.css()}`; if (this.$rounded) el.style.borderRadius = '4px'; } }
  javaCls(LineBorder, 'LineBorder', 'javax.swing.border'); awt.LineBorder = LineBorder;
  class EtchedBorder extends Border { constructor(type) { super(); this.$type = type | 0; this.$insets = new Insets(2, 2, 2, 2); } $apply(el) { el.style.border = `2px ${this.$type === 0 ? 'groove' : 'ridge'} #d8d8d8`; } }
  javaCls(EtchedBorder, 'EtchedBorder', 'javax.swing.border'); awt.EtchedBorder = EtchedBorder;
  class BevelBorder extends Border { constructor(type) { super(); this.$type = type | 0; this.$insets = new Insets(2, 2, 2, 2); } $apply(el) { el.style.border = `2px ${this.$type === 0 ? 'outset' : 'inset'} #e0e0e0`; } }
  javaCls(BevelBorder, 'BevelBorder', 'javax.swing.border'); awt.BevelBorder = BevelBorder;
  class TitledBorder extends Border {
    constructor(a, b) { super(); if (a instanceof Border) { this.$inner = a; this.$text = b === undefined ? '' : rt.$str(b); } else { this.$inner = new EtchedBorder(0); this.$text = a === undefined ? '' : rt.$str(a); } this.$insets = new Insets(18, 6, 4, 6); }
    setTitle(t) { this.$text = rt.$str(t); } getTitle() { return this.$text; }
    $apply(el) { this.$inner.$apply(el); el.style.borderTopWidth = '2px'; } $title() { return this.$text; }
  }
  javaCls(TitledBorder, 'TitledBorder', 'javax.swing.border'); awt.TitledBorder = TitledBorder;
  class CompoundBorder extends Border { constructor(o, i) { super(); this.$outer = o; this.$innerB = i; const a = o ? o.$insets : new Insets(0, 0, 0, 0), b = i ? i.$insets : new Insets(0, 0, 0, 0); this.$insets = new Insets(a.top + b.top, a.left + b.left, a.bottom + b.bottom, a.right + b.right); } $apply(el) { if (this.$outer) this.$outer.$apply(el); } $title() { return this.$outer && this.$outer.$title(); } }
  javaCls(CompoundBorder, 'CompoundBorder', 'javax.swing.border'); awt.CompoundBorder = CompoundBorder;
  class BorderFactory extends rt.JObject {
    static createEmptyBorder(t, l, b, r) { return t === undefined ? new EmptyBorder(0, 0, 0, 0) : new EmptyBorder(t, l, b, r); }
    static createLineBorder(c, t, r) { return new LineBorder(c, t, r); }
    static createTitledBorder(a, b) { return new TitledBorder(a, b); }
    static createEtchedBorder(t) { return new EtchedBorder(t); }
    static createRaisedBevelBorder() { return new BevelBorder(0); } static createLoweredBevelBorder() { return new BevelBorder(1); } static createBevelBorder(t) { return new BevelBorder(t); }
    static createCompoundBorder(o, i) { return new CompoundBorder(o, i); }
    static createMatteBorder(t, l, b, r, c) { const bd = new EmptyBorder(t, l, b, r); bd.$color = c; bd.$apply = el => { el.style.borderStyle = 'solid'; el.style.borderColor = c.css(); el.style.borderWidth = `${t}px ${r}px ${b}px ${l}px`; }; return bd; }
  }
  javaCls(BorderFactory, 'BorderFactory', 'javax.swing'); awt.BorderFactory = BorderFactory;

  // ------------------------------------------------------------ JComponent
  class JComponent extends Container {
    constructor() {
      super(); this.$border = null; this.$titleEl = null;
      // eigenes Zeichnen? (paint/paintComponent in der Schülerklasse überschrieben)
      this.$custom = this.paint !== JComponent.prototype.paint || this.paintComponent !== JComponent.prototype.paintComponent;
      if (this.$custom) { this.$canvas = mk('canvas', 'awt-canvas'); this.$el.insertBefore(this.$canvas, this.$el.firstChild); }
    }
    setBorder(b) {
      this.$border = b || null; const s = this.$el.style; s.border = ''; s.borderRadius = '';
      if (this.$titleEl) { this.$titleEl.remove(); this.$titleEl = null; }
      if (b) { b.$apply(this.$el); const t = b.$title(); if (t !== null && t !== undefined) { this.$titleEl = mk('div', 'awt-border-title'); this.$titleEl.textContent = t; this.$el.appendChild(this.$titleEl); } }
      this.$relayoutParent();
    }
    getBorder() { return this.$border; }
    getInsets() { return this.$border ? this.$border.getBorderInsets() : new Insets(0, 0, 0, 0); }
    $sized() { super.$sized(); if (this.$custom) this.$repaint(); }
    $repaint() { if (this.$custom) awt.$schedulePaint(this); else super.$repaint(); }
    $paintNow() {
      if (!this.$custom || !this.$el.isConnected) return;
      const cv = this.$canvas; const dpr = window.devicePixelRatio || 1; const w = Math.max(1, this.$w), h = Math.max(1, this.$h);
      if (cv.width !== Math.round(w * dpr) || cv.height !== Math.round(h * dpr)) { cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr); }
      cv.style.width = w + 'px'; cv.style.height = h + 'px';
      const ctx = cv.getContext('2d'); ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.clearRect(0, 0, w, h);
      const g = new Graphics2D(ctx, w, h); g.$font = this.getFont(); g.$color = this.getForeground(); g.$bg = this.getBackground();
      ctx.save();
      awt.runUser(() => { const r = this.paint(g); if (rt.$isGen(r)) rt.$runSync(r); }, 'in paint/paintComponent von ' + rt.$className(this.constructor));
      ctx.restore();
    }
    paint(g) { this.paintComponent(g); this.paintBorder(g); this.paintChildren(g); }
    paintComponent(g) { if (this.$opaque && this.$bg) { const c = g.getColor(); g.setColor(this.$bg); g.fillRect(0, 0, this.$w, this.$h); g.setColor(c); } }
    paintBorder(g) { } paintChildren(g) { }
    repaint(a, b, c, d) { this.$repaint(); }
    getGraphics() { if (!this.$custom) return null; const ctx = this.$canvas.getContext('2d'); const dpr = window.devicePixelRatio || 1; ctx.setTransform(dpr, 0, 0, dpr, 0, 0); const g = new Graphics2D(ctx, this.$w, this.$h); g.$font = this.getFont(); g.$color = this.getForeground(); return g; }
    setAlignmentX() { } setAlignmentY() { } getAlignmentX() { return 0.5; } getAlignmentY() { return 0.5; }
    setDoubleBuffered() { } putClientProperty() { } getClientProperty() { return null; } setInheritsPopupMenu() { }
    getRootPane() { return null; } getTopLevelAncestor() { return this.$window(); }
    updateUI() { } setUI() { } grabFocus() { this.requestFocus(); }
  }
  javaCls(JComponent, 'JComponent', 'javax.swing'); awt.JComponent = JComponent;

  class JPanel extends JComponent {
    constructor(a, b) { super(); this.$opaque = true; this.$bg = PANEL_BG; this.$applyBg(); this.$layout = a instanceof LayoutManager ? a : new FlowLayout(); this.$el.classList.add('awt-panel'); }
    $defaultOpaque() { return true; }
    getBackground() { return this.$bg || PANEL_BG; }
  }
  javaCls(JPanel, 'JPanel', 'javax.swing'); awt.JPanel = JPanel;

  // ------------------------------------------------------------ JLabel
  const ALIGN_CSS = { 0: 'center', 2: 'flex-start', 4: 'flex-end', 10: 'flex-start', 11: 'flex-end' }; // CENTER, LEFT, RIGHT, LEADING, TRAILING
  const setText = (el, t) => { t = t === null || t === undefined ? '' : rt.$str(t); if (/^\s*<html>/i.test(t)) { el.innerHTML = ''; const tmp = mk('div'); tmp.innerHTML = t.replace(/<\/?html>/gi, ''); for (const bad of tmp.querySelectorAll('script,iframe,object,embed,link,style')) bad.remove(); for (const x of tmp.querySelectorAll('*')) for (const a of Array.from(x.attributes)) if (/^on/i.test(a.name) || /javascript:/i.test(a.value)) x.removeAttribute(a.name); el.append(...tmp.childNodes); } else el.textContent = t; };
  class JLabel extends JComponent {
    constructor(a, b, c) {
      super(); this.$el.classList.add('awt-label'); this.$textEl = mk('span', 'awt-label-text'); this.$el.appendChild(this.$textEl);
      this.$text = ''; this.$halign = 10; this.$valign = 0; this.$icon = null;
      if (a instanceof Icon) { this.$icon = a; if (typeof b === 'number') this.$halign = b; else this.$halign = 0; }
      else if (a !== undefined) { this.$text = rt.$str(a); if (b instanceof Icon) { this.$icon = b; this.$halign = c === undefined ? 0 : c; } else if (typeof b === 'number') this.$halign = b; }
      this.$render();
    }
    $render() { setText(this.$textEl, this.$text); this.$el.style.justifyContent = ALIGN_CSS[this.$halign] || 'flex-start'; this.$el.style.alignItems = this.$valign === 1 ? 'flex-start' : this.$valign === 3 ? 'flex-end' : 'center'; if (this.$iconEl) this.$iconEl.remove(); this.$iconEl = null; if (this.$icon) { this.$iconEl = this.$icon.$el(); this.$iconEl.classList.add('awt-icon'); this.$el.insertBefore(this.$iconEl, this.$textEl); } }
    setText(t) { this.$text = t === null || t === undefined ? '' : rt.$str(t); this.$render(); this.$relayoutParent(); } getText() { return this.$text; }
    setIcon(i) { this.$icon = i || null; this.$render(); this.$relayoutParent(); } getIcon() { return this.$icon; }
    setHorizontalAlignment(a) { this.$halign = a; this.$render(); } getHorizontalAlignment() { return this.$halign; }
    setVerticalAlignment(a) { this.$valign = a; this.$render(); } getVerticalAlignment() { return this.$valign; }
    setHorizontalTextPosition() { } setVerticalTextPosition() { } setIconTextGap(g) { this.$el.style.gap = (g | 0) + 'px'; } setLabelFor() { } setDisplayedMnemonic() { }
  }
  javaCls(JLabel, 'JLabel', 'javax.swing'); awt.JLabel = JLabel;

  // ------------------------------------------------------------ Icons (ImageIcon aus Projektbildern / GreenfootImage / BufferedImage)
  class Icon extends rt.JObject { getIconWidth() { return 0; } getIconHeight() { return 0; } $el() { return mk('span'); } }
  javaCls(Icon, 'Icon', 'javax.swing'); awt.Icon = Icon;
  class ImageIcon extends Icon {
    constructor(src, desc) {
      super(); this.$desc = typeof desc === 'string' ? desc : null; this.$src = null; this.$w = 0; this.$h = 0;
      if (typeof src === 'string') { const e = awt.host && awt.host.image ? awt.host.image(src) : null; if (e) { this.$src = e.img; this.$w = e.w; this.$h = e.h; } else this.$missing = src; }
      else { const c = awt.$imageSource(src); if (c) { this.$src = c; this.$w = c.width; this.$h = c.height; } }
    }
    getIconWidth() { return this.$w; } getIconHeight() { return this.$h; } getImage() { return this.$src ? new awt.Image(this.$src) : null; } getDescription() { return this.$desc; } setDescription(d) { this.$desc = d; }
    getImageLoadStatus() { return this.$src ? 8 : 4; }
    $el() { const e = mk('span', 'awt-imgicon'); if (this.$src) { const i = this.$src instanceof HTMLCanvasElement ? (() => { const im = new Image(); im.src = this.$src.toDataURL(); return im; })() : this.$src.cloneNode(); i.width = this.$w; i.height = this.$h; e.appendChild(i); } else { e.textContent = '🖼'; e.title = 'Bild nicht gefunden: ' + this.$missing; } return e; }
    paintIcon(c, g, x, y) { if (this.$src) g.drawImage(this.getImage(), x, y); }
    toString() { return this.$desc || (this.$missing ? 'ImageIcon(' + this.$missing + ')' : 'ImageIcon'); }
  }
  javaCls(ImageIcon, 'ImageIcon', 'javax.swing'); awt.ImageIcon = ImageIcon;

  // ------------------------------------------------------------ Buttons
  class AbstractButton extends JComponent {
    constructor() { super(); this.$text = ''; this.$cmd = null; this.$selected = false; this.$group = null; this.$icon = null; }
    $fireAction() { this.$fire('action', 'actionPerformed', new ActionEvent(this, 1001, this.getActionCommand())); }
    addActionListener(l) { this.$addL('action', l); } removeActionListener(l) { this.$removeL('action', l); }
    addChangeListener(l) { this.$addL('change', l); } removeChangeListener(l) { this.$removeL('change', l); }
    setText(t) { this.$text = t === null || t === undefined ? '' : rt.$str(t); this.$render(); this.$relayoutParent(); } getText() { return this.$text; }
    setActionCommand(c) { this.$cmd = c; } getActionCommand() { return this.$cmd === null ? this.$text : this.$cmd; }
    setIcon(i) { this.$icon = i || null; this.$render(); this.$relayoutParent(); } getIcon() { return this.$icon; }
    setSelected(b) { const was = this.$selected; this.$selected = !!b; this.$syncSelected(); if (this.$selected && this.$group) this.$group.$select(this); if (was !== this.$selected) this.$fire('change', 'stateChanged', new ChangeEvent(this)); }
    isSelected() { return this.$selected; }
    $syncSelected() { }
    setMnemonic() { } setToolTipText(t) { super.setToolTipText(t); } setHorizontalAlignment(a) { this.$el.style.textAlign = a === 2 || a === 10 ? 'left' : a === 4 || a === 11 ? 'right' : 'center'; } setVerticalAlignment() { } setHorizontalTextPosition() { } setVerticalTextPosition() { }
    setMargin() { } setFocusPainted() { } setBorderPainted() { } setContentAreaFilled(b) { this.$el.classList.toggle('awt-flat', !b); } setRolloverEnabled() {}
    doClick() { if (this.$enabled) this.$click(); }
    $click() { this.$fireAction(); }
    $render() { }
  }
  javaCls(AbstractButton, 'AbstractButton', 'javax.swing'); awt.AbstractButton = AbstractButton;

  class JButton extends AbstractButton {
    constructor(a, b) { super(); if (a instanceof Icon) this.$icon = a; else if (a !== undefined && a !== null) { this.$text = rt.$str(a); if (b instanceof Icon) this.$icon = b; } this.$render(); this.$el.addEventListener('click', () => { if (this.$enabled) this.$click(); }); }
    $createEl() { return mk('button', 'awt-button'); } $control() { return this.$el; }
    $render() { setText(this.$el, this.$text); if (this.$icon) { const ie = this.$icon.$el(); ie.classList.add('awt-icon'); this.$el.insertBefore(ie, this.$el.firstChild); } }
    setDefaultCapable() { }
  }
  javaCls(JButton, 'JButton', 'javax.swing'); awt.JButton = JButton;

  class JToggleButton extends AbstractButton {
    constructor(a, b) { super(); if (typeof a === 'string') this.$text = a; if (typeof b === 'boolean') this.$selected = b; if (typeof a === 'boolean') this.$selected = a; this.$build(); this.$render(); }
    $createEl() { return mk('label', 'awt-check'); }
    $build() { this.$input = mk('input'); this.$input.type = this.$inputType(); this.$textEl = mk('span', 'awt-check-text'); this.$el.append(this.$input, this.$textEl); this.$input.addEventListener('click', ev => { if (!this.$enabled) { ev.preventDefault(); return; } }); this.$input.addEventListener('change', () => { this.$selected = this.$input.checked; if (this.$selected && this.$group) this.$group.$select(this); this.$fire('change', 'stateChanged', new ChangeEvent(this)); this.$fire('item', 'itemStateChanged', new ChangeEvent(this)); this.$fireAction(); }); }
    $inputType() { return 'checkbox'; } $control() { return this.$input; }
    $render() { setText(this.$textEl, this.$text); this.$input.checked = this.$selected; }
    $syncSelected() { this.$input.checked = this.$selected; }
    $click() { this.$input.click(); }
    addItemListener(l) { this.$addL('item', l); } removeItemListener(l) { this.$removeL('item', l); }
  }
  javaCls(JToggleButton, 'JToggleButton', 'javax.swing'); awt.JToggleButton = JToggleButton;
  class JCheckBox extends JToggleButton { }
  javaCls(JCheckBox, 'JCheckBox', 'javax.swing'); awt.JCheckBox = JCheckBox;
  class JRadioButton extends JToggleButton { $inputType() { return 'radio'; } $click() { if (!this.$selected) this.$input.click(); } }
  javaCls(JRadioButton, 'JRadioButton', 'javax.swing'); awt.JRadioButton = JRadioButton;
  let groupSeq = 0;
  class ButtonGroup extends rt.JObject {
    constructor() { super(); this.$buttons = []; this.$id = 'awt-group-' + (++groupSeq); }
    add(b) { if (!b) return; this.$buttons.push(b); b.$group = this; if (b.$input && b.$input.type === 'radio') b.$input.name = this.$id; if (b.$selected) this.$select(b); }
    remove(b) { const i = this.$buttons.indexOf(b); if (i >= 0) this.$buttons.splice(i, 1); if (b) { b.$group = null; if (b.$input) b.$input.name = ''; } }
    $select(sel) { for (const b of this.$buttons) if (b !== sel && b.$selected) { b.$selected = false; b.$syncSelected(); } }
    clearSelection() { for (const b of this.$buttons) { b.$selected = false; b.$syncSelected(); } }
    getButtonCount() { return this.$buttons.length; } getElements() { return rt.ArrayList.of(this.$buttons.slice()).iterator(); }
    getSelection() { const b = this.$buttons.find(x => x.$selected); return b ? b : null; } isSelected(m) { return !!m && m.$selected; } setSelected(m, b) { if (m) m.setSelected(b); }
  }
  javaCls(ButtonGroup, 'ButtonGroup', 'javax.swing'); awt.ButtonGroup = ButtonGroup;

  // ------------------------------------------------------------ Textkomponenten
  class JTextComponent extends JComponent {
    constructor() { super(); this.$input = this.$el; }
    $control() { return this.$input; }
    setText(t) { this.$input.value = t === null || t === undefined ? '' : rt.$str(t); } getText() { return this.$input.value; }
    setEditable(b) { this.$input.readOnly = !b; this.$el.classList.toggle('awt-readonly', !b); } isEditable() { return !this.$input.readOnly; }
    selectAll() { try { this.$input.select(); } catch (e) { } } select(a, b) { try { this.$input.setSelectionRange(a, b); } catch (e) { } }
    setCaretPosition(p) { try { this.$input.setSelectionRange(p, p); } catch (e) { } } getCaretPosition() { return this.$input.selectionStart || 0; }
    getSelectedText() { const s = this.$input.selectionStart, e = this.$input.selectionEnd; return s === e ? null : this.$input.value.slice(s, e); }
    replaceSelection(t) { const s = this.$input.selectionStart, e = this.$input.selectionEnd; const v = this.$input.value; this.$input.value = v.slice(0, s) + rt.$str(t) + v.slice(e); }
    cut() { } copy() { } paste() { }
    setMargin() { } setCaretColor(c) { this.$input.style.caretColor = c ? c.css() : ''; } setSelectionColor() { } setDisabledTextColor() {}
    addActionListener(l) { this.$addL('action', l); } removeActionListener(l) { this.$removeL('action', l); }
  }
  javaCls(JTextComponent, 'JTextComponent', 'javax.swing.text'); awt.JTextComponent = JTextComponent;

  class JTextField extends JTextComponent {
    constructor(a, b) {
      super(); this.$cols = 0;
      if (typeof a === 'string') { this.$input.value = a; if (typeof b === 'number') this.$cols = b; } else if (typeof a === 'number') this.$cols = a;
      this.$input.addEventListener('keydown', ev => { if (ev.key === 'Enter') { ev.preventDefault(); this.$fire('action', 'actionPerformed', new ActionEvent(this, 1001, this.$input.value)); } });
    }
    $createEl() { const i = mk('input', 'awt-textfield'); i.type = this.$type(); return i; }
    $type() { return 'text'; }
    setColumns(c) { this.$cols = c | 0; this.$relayoutParent(); } getColumns() { return this.$cols; }
    $measure() { const f = this.getFont(); const cw = new awt.FontMetrics(f).charWidth('m'); const h = Math.max(22, Math.round(f.size * 1.3) + 8); const w = this.$cols > 0 ? this.$cols * cw + 8 : Math.max(40, new awt.FontMetrics(f).stringWidth(this.$input.value) + 12); return new Dimension(w, h); }
    setHorizontalAlignment(a) { this.$input.style.textAlign = a === 0 ? 'center' : a === 4 || a === 11 ? 'right' : 'left'; }
    getActionCommand() { return this.$input.value; } setActionCommand() { }
  }
  javaCls(JTextField, 'JTextField', 'javax.swing'); awt.JTextField = JTextField;
  class JPasswordField extends JTextField {
    $type() { return 'password'; }
    getPassword() { return rt.$toCharArray(this.$input.value); } setEchoChar() { } getEchoChar() { return 42; }
  }
  javaCls(JPasswordField, 'JPasswordField', 'javax.swing'); awt.JPasswordField = JPasswordField;
  class JTextArea extends JTextComponent {
    constructor(a, b, c) {
      super(); this.$rows = 0; this.$cols = 0;
      if (typeof a === 'string') { this.$input.value = a; if (typeof b === 'number') { this.$rows = b; this.$cols = c | 0; } }
      else if (typeof a === 'number') { this.$rows = a; this.$cols = b | 0; }
      this.$input.wrap = 'off';
    }
    $createEl() { return mk('textarea', 'awt-textarea'); }
    append(t) { this.$input.value += rt.$str(t); this.$input.scrollTop = this.$input.scrollHeight; }
    insert(t, pos) { const v = this.$input.value; this.$input.value = v.slice(0, pos) + rt.$str(t) + v.slice(pos); }
    replaceRange(t, s, e) { const v = this.$input.value; this.$input.value = v.slice(0, s) + rt.$str(t) + v.slice(e); }
    setLineWrap(b) { this.$input.wrap = b ? 'soft' : 'off'; } getLineWrap() { return this.$input.wrap === 'soft'; } setWrapStyleWord() { }
    setRows(r) { this.$rows = r | 0; this.$relayoutParent(); } getRows() { return this.$rows; } setColumns(c) { this.$cols = c | 0; this.$relayoutParent(); } getColumns() { return this.$cols; }
    getLineCount() { return this.$input.value.split('\n').length; } setTabSize() { }
    getLineStartOffset(l) { const lines = this.$input.value.split('\n'); let o = 0; for (let i = 0; i < l; i++) o += lines[i].length + 1; return o; }
    setCaretPosition(p) { super.setCaretPosition(p); if (p >= this.$input.value.length) this.$input.scrollTop = this.$input.scrollHeight; }
    $measure() { const f = this.getFont(); const fm = new awt.FontMetrics(f); const lines = this.$input.value.split('\n'); const rows = this.$rows > 0 ? this.$rows : Math.max(1, lines.length); const cols = this.$cols > 0 ? this.$cols * fm.charWidth('m') : Math.max(60, ...lines.map(l => fm.stringWidth(l))); return new Dimension(cols + 8, rows * Math.round(f.size * 1.3) + 6); }
  }
  javaCls(JTextArea, 'JTextArea', 'javax.swing'); awt.JTextArea = JTextArea;

  // ------------------------------------------------------------ JComboBox / JList / DefaultListModel
  class JComboBox extends JComponent {
    constructor(items) {
      super(); this.$items = []; this.$el.addEventListener('change', () => { this.$fire('item', 'itemStateChanged', new ChangeEvent(this)); this.$fire('action', 'actionPerformed', new ActionEvent(this, 1001, 'comboBoxChanged')); });
      if (items) { const arr = items instanceof rt.ArrayList ? Array.from(items) : Array.isArray(items) ? items : (items.$arr || []); for (const it of arr) this.addItem(it); }
    }
    $createEl() { return mk('select', 'awt-combo'); } $control() { return this.$el; }
    $render() { const sel = this.$el.selectedIndex; this.$el.innerHTML = ''; for (const it of this.$items) { const o = mk('option'); o.textContent = rt.$str(it); this.$el.appendChild(o); } this.$el.selectedIndex = Math.min(sel < 0 ? 0 : sel, this.$items.length - 1); this.$relayoutParent(); }
    addItem(o) { this.$items.push(o); this.$render(); } insertItemAt(o, i) { this.$items.splice(i, 0, o); this.$render(); }
    removeItem(o) { const i = this.$items.findIndex(x => rt.$equals(x, o)); if (i >= 0) { this.$items.splice(i, 1); this.$render(); } } removeItemAt(i) { this.$items.splice(i, 1); this.$render(); } removeAllItems() { this.$items = []; this.$render(); }
    getItemCount() { return this.$items.length; } getItemAt(i) { return i >= 0 && i < this.$items.length ? this.$items[i] : null; }
    getSelectedItem() { const i = this.$el.selectedIndex; return i >= 0 ? this.$items[i] : null; } getSelectedIndex() { return this.$el.selectedIndex; }
    setSelectedIndex(i) { if (i < -1 || i >= this.$items.length) throw new rt.IllegalArgumentException('setSelectedIndex: ' + i + ' out of bounds'); this.$el.selectedIndex = i; this.$fire('action', 'actionPerformed', new ActionEvent(this, 1001, 'comboBoxChanged')); }
    setSelectedItem(o) { const i = this.$items.findIndex(x => rt.$equals(x, o)); this.$el.selectedIndex = i; this.$fire('action', 'actionPerformed', new ActionEvent(this, 1001, 'comboBoxChanged')); }
    setEditable() { } isEditable() { return false; } setMaximumRowCount() { } addActionListener(l) { this.$addL('action', l); } removeActionListener(l) { this.$removeL('action', l); } addItemListener(l) { this.$addL('item', l); } removeItemListener(l) { this.$removeL('item', l); }
    setModel() { } getModel() { return this; } getSize() { return this.$items.length; } getElementAt(i) { return this.$items[i]; }
    $measure() { const d = super.$measure(); return new Dimension(Math.max(d.width, 60), Math.max(d.height, 24)); }
  }
  javaCls(JComboBox, 'JComboBox', 'javax.swing'); awt.JComboBox = JComboBox;

  class DefaultListModel extends rt.JObject {
    constructor() { super(); this.$arr = []; this.$views = new Set(); }
    $notify() { for (const v of this.$views) v.$render(); }
    addElement(e) { this.$arr.push(e); this.$notify(); } add(i, e) { this.$arr.splice(i, 0, e); this.$notify(); } insertElementAt(e, i) { this.add(i, e); }
    removeElement(o) { const i = this.indexOf(o); if (i < 0) return false; this.$arr.splice(i, 1); this.$notify(); return true; }
    removeElementAt(i) { this.$chk(i); this.$arr.splice(i, 1); this.$notify(); } remove(i) { this.$chk(i); const e = this.$arr.splice(i, 1)[0]; this.$notify(); return e; }
    removeAllElements() { this.$arr = []; this.$notify(); } clear() { this.removeAllElements(); }
    $chk(i) { if (i < 0 || i >= this.$arr.length) throw new rt.ArrayIndexOutOfBoundsException('Index: ' + i + ', Size: ' + this.$arr.length); }
    getElementAt(i) { this.$chk(i); return this.$arr[i]; } get(i) { return this.getElementAt(i); } elementAt(i) { return this.getElementAt(i); }
    set(i, e) { this.$chk(i); const o = this.$arr[i]; this.$arr[i] = e; this.$notify(); return o; } setElementAt(e, i) { this.set(i, e); }
    getSize() { return this.$arr.length; } size() { return this.$arr.length; } isEmpty() { return !this.$arr.length; }
    contains(o) { return this.indexOf(o) >= 0; } indexOf(o) { return this.$arr.findIndex(x => rt.$equals(x, o)); } lastIndexOf(o) { for (let i = this.$arr.length - 1; i >= 0; i--) if (rt.$equals(this.$arr[i], o)) return i; return -1; }
    firstElement() { if (!this.$arr.length) throw new rt.NoSuchElementException(); return this.$arr[0]; } lastElement() { if (!this.$arr.length) throw new rt.NoSuchElementException(); return this.$arr[this.$arr.length - 1]; }
    toArray() { return rt.$arr ? rt.$arr('Object', this.$arr.slice()) : this.$arr.slice(); } elements() { return rt.ArrayList.of(this.$arr.slice()).iterator(); }
    toString() { return '[' + this.$arr.map(x => rt.$str(x)).join(', ') + ']'; }
  }
  javaCls(DefaultListModel, 'DefaultListModel', 'javax.swing'); awt.DefaultListModel = DefaultListModel;

  class JList extends JComponent {
    constructor(data) {
      super(); this.$model = new DefaultListModel(); this.$sel = new Set(); this.$mode = 2; this.$visRows = 8; this.$model.$views.add(this);
      if (data instanceof DefaultListModel) this.setModel(data); else if (data) this.setListData(data);
      this.$el.addEventListener('click', ev => { const row = ev.target.closest('.awt-list-item'); if (!row || !this.$enabled) return; const i = +row.dataset.i; if (this.$mode === 0 || !(ev.ctrlKey || ev.metaKey || ev.shiftKey)) { this.$sel = new Set([i]); } else if (ev.shiftKey && this.$anchor !== undefined) { const a = Math.min(this.$anchor, i), b = Math.max(this.$anchor, i); if (this.$mode === 1) this.$sel = new Set(); for (let k = a; k <= b; k++) this.$sel.add(k); } else { if (this.$sel.has(i)) this.$sel.delete(i); else this.$sel.add(i); } this.$anchor = i; this.$paintSel(); this.$fire('selection', 'valueChanged', new ChangeEvent(this)); });
    }
    $createEl() { return mk('div', 'awt-list'); }
    $render() { this.$el.innerHTML = ''; const n = this.$model.getSize(); for (let i = 0; i < n; i++) { const r = mk('div', 'awt-list-item'); r.dataset.i = i; r.textContent = rt.$str(this.$model.getElementAt(i)); this.$el.appendChild(r); } for (const i of Array.from(this.$sel)) if (i >= n) this.$sel.delete(i); this.$paintSel(); this.$relayoutParent(); }
    $paintSel() { for (const r of this.$el.children) r.classList.toggle('sel', this.$sel.has(+r.dataset.i)); }
    setModel(m) { if (this.$model) this.$model.$views.delete(this); this.$model = m; m.$views.add(this); this.$sel = new Set(); this.$render(); } getModel() { return this.$model; }
    setListData(d) { const m = new DefaultListModel(); const arr = d instanceof rt.ArrayList ? Array.from(d) : Array.isArray(d) ? d : []; m.$arr = arr.slice(); this.setModel(m); }
    getSelectedIndex() { return this.$sel.size ? Math.min(...this.$sel) : -1; } getSelectedValue() { const i = this.getSelectedIndex(); return i < 0 ? null : this.$model.getElementAt(i); }
    getSelectedIndices() { return rt.$arr ? rt.$arr('int', Array.from(this.$sel).sort((a, b) => a - b)) : Array.from(this.$sel).sort((a, b) => a - b); }
    getSelectedValuesList() { return rt.ArrayList.of(Array.from(this.$sel).sort((a, b) => a - b).map(i => this.$model.getElementAt(i))); }
    setSelectedIndex(i) { this.$sel = i < 0 ? new Set() : new Set([i]); this.$paintSel(); this.$fire('selection', 'valueChanged', new ChangeEvent(this)); } setSelectedIndices(a) { this.$sel = new Set(Array.from(a)); this.$paintSel(); }
    setSelectedValue(o) { const i = this.$model.indexOf(o); this.setSelectedIndex(i); } clearSelection() { this.$sel = new Set(); this.$paintSel(); } isSelectionEmpty() { return !this.$sel.size; } isSelectedIndex(i) { return this.$sel.has(i); }
    setSelectionMode(m) { this.$mode = m | 0; } getSelectionMode() { return this.$mode; } setVisibleRowCount(n) { this.$visRows = n | 0; this.$relayoutParent(); } getVisibleRowCount() { return this.$visRows; }
    ensureIndexIsVisible(i) { const r = this.$el.children[i]; if (r) r.scrollIntoView({ block: 'nearest' }); } setLayoutOrientation() { } setFixedCellWidth() { } setFixedCellHeight() { } setCellRenderer() { }
    addListSelectionListener(l) { this.$addL('selection', l); } removeListSelectionListener(l) { this.$removeL('selection', l); }
    getSelectionBackground() { return new Color(51, 153, 255); } setSelectionBackground() { } setSelectionForeground() { }
    $measure() { const f = this.getFont(); const fm = new awt.FontMetrics(f); let w = 40; for (let i = 0; i < this.$model.getSize(); i++) w = Math.max(w, fm.stringWidth(this.$model.getElementAt(i)) + 12); const rowH = Math.round(f.size * 1.3) + 4; return new Dimension(w, rowH * (this.$visRows > 0 ? this.$visRows : Math.max(1, this.$model.getSize())) + 4); }
  }
  javaCls(JList, 'JList', 'javax.swing'); awt.JList = JList;
  class ListSelectionModel extends rt.JObject { }
  javaCls(ListSelectionModel, 'ListSelectionModel', 'javax.swing'); awt.ListSelectionModel = ListSelectionModel; Object.assign(ListSelectionModel, { SINGLE_SELECTION: 0, SINGLE_INTERVAL_SELECTION: 1, MULTIPLE_INTERVAL_SELECTION: 2 });

  // ------------------------------------------------------------ JScrollPane
  class JViewport extends rt.JObject { constructor(sp) { super(); this.$sp = sp; } getView() { return this.$sp.$view; } setView(v) { this.$sp.setViewportView(v); } getViewPosition() { return new Point(this.$sp.$el.scrollLeft, this.$sp.$el.scrollTop); } setViewPosition(p) { this.$sp.$el.scrollLeft = p.x; this.$sp.$el.scrollTop = p.y; } getExtentSize() { return new Dimension(this.$sp.$el.clientWidth, this.$sp.$el.clientHeight); } getViewSize() { return this.$sp.$view ? this.$sp.$view.getSize() : new Dimension(0, 0); } }
  javaCls(JViewport, 'JViewport', 'javax.swing'); awt.JViewport = JViewport;
  class JScrollPane extends JComponent {
    constructor(view, vsb, hsb) { super(); this.$view = null; this.$viewport = new JViewport(this); this.$el.classList.add('awt-scroll'); if (view instanceof Component) this.setViewportView(view); else if (typeof view === 'number') { hsb = vsb; vsb = view; } if (vsb !== undefined) this.setVerticalScrollBarPolicy(vsb); if (hsb !== undefined) this.setHorizontalScrollBarPolicy(hsb); if (!this.$border) { this.$el.style.border = '1px solid #a9a9a9'; } }
    setViewportView(v) { if (this.$view) super.remove(this.$view); this.$view = v; if (v) super.add(v); } getViewport() { return this.$viewport; } getView() { return this.$view; }
    setVerticalScrollBarPolicy(p) { this.$el.style.overflowY = p === 21 ? 'hidden' : p === 22 ? 'scroll' : 'auto'; } setHorizontalScrollBarPolicy(p) { this.$el.style.overflowX = p === 31 ? 'hidden' : p === 32 ? 'scroll' : 'auto'; }
    getVerticalScrollBar() { return new JScrollBar(this, true); } getHorizontalScrollBar() { return new JScrollBar(this, false); }
    setViewportBorder() { } setColumnHeaderView() { } setRowHeaderView() { } setWheelScrollingEnabled() { }
    getInsets() { return new Insets(1, 1, 1, 1); }
    $doLayout() {
      const v = this.$view; if (!v) return;
      const r = this.$inner(); const d = prefOf(v);
      if (v instanceof JTextComponent) v.$setBoundsInternal(0, 0, r.w, r.h);                 // Textfelder/-bereiche scrollen selbst
      else if (v instanceof JList) v.$setBoundsInternal(0, 0, r.w, Math.max(r.h, d.height));
      else v.$setBoundsInternal(0, 0, Math.max(d.width, r.w), Math.max(d.height, r.h));
      if (v instanceof Container) v.$doLayout();
    }
    getPreferredSize() { if (this.$prefSize) return new Dimension(this.$prefSize); const d = this.$view ? prefOf(this.$view) : new Dimension(100, 100); return new Dimension(d.width + 4, d.height + 4); }
  }
  javaCls(JScrollPane, 'JScrollPane', 'javax.swing'); awt.JScrollPane = JScrollPane;
  Object.assign(JScrollPane, { VERTICAL_SCROLLBAR_AS_NEEDED: 20, VERTICAL_SCROLLBAR_NEVER: 21, VERTICAL_SCROLLBAR_ALWAYS: 22, HORIZONTAL_SCROLLBAR_AS_NEEDED: 30, HORIZONTAL_SCROLLBAR_NEVER: 31, HORIZONTAL_SCROLLBAR_ALWAYS: 32 });
  class JScrollBar extends rt.JObject { constructor(sp, vert) { super(); this.$sp = sp; this.$vert = vert; } getValue() { return this.$vert ? this.$sp.$el.scrollTop : this.$sp.$el.scrollLeft; } setValue(v) { if (this.$vert) this.$sp.$el.scrollTop = v; else this.$sp.$el.scrollLeft = v; } getMaximum() { return this.$vert ? this.$sp.$el.scrollHeight : this.$sp.$el.scrollWidth; } getMinimum() { return 0; } setUnitIncrement() { } setBlockIncrement() { } }
  javaCls(JScrollBar, 'JScrollBar', 'javax.swing'); awt.JScrollBar = JScrollBar;

  // ------------------------------------------------------------ JSlider
  class JSlider extends JComponent {
    constructor(a, b, c, d) {
      super(); let orient = 0, min = 0, max = 100, val = 50;
      if (d !== undefined) { orient = a; min = b; max = c; val = d; } else if (c !== undefined) { min = a; max = b; val = c; } else if (b !== undefined) { min = a; max = b; val = Math.round((a + b) / 2); } else if (a !== undefined) orient = a;
      this.$input.min = min; this.$input.max = max; this.$input.value = val; this.$input.step = 1; this.$orient = orient; this.$el.classList.toggle('vertical', orient === 1);
      this.$input.addEventListener('input', () => this.$fire('change', 'stateChanged', new ChangeEvent(this)));
    }
    $createEl() { const d = mk('div', 'awt-slider'); this.$input = mk('input'); this.$input.type = 'range'; d.appendChild(this.$input); return d; } $control() { return this.$input; }
    getValue() { return +this.$input.value; } setValue(v) { v = Math.max(+this.$input.min, Math.min(+this.$input.max, v | 0)); if (+this.$input.value !== v) { this.$input.value = v; this.$fire('change', 'stateChanged', new ChangeEvent(this)); } }
    getMinimum() { return +this.$input.min; } setMinimum(v) { this.$input.min = v; } getMaximum() { return +this.$input.max; } setMaximum(v) { this.$input.max = v; }
    setOrientation(o) { this.$orient = o; this.$el.classList.toggle('vertical', o === 1); } getOrientation() { return this.$orient; }
    setMajorTickSpacing(n) { this.$major = n; } setMinorTickSpacing(n) { this.$minor = n; } getMajorTickSpacing() { return this.$major | 0; } setPaintTicks() { } setPaintLabels() { } setPaintTrack() { } setSnapToTicks(b) { this.$input.step = b && (this.$minor || this.$major) ? (this.$minor || this.$major) : 1; } setInverted(b) { this.$el.style.transform = b ? 'scaleX(-1)' : ''; }
    getValueIsAdjusting() { return false; } setExtent() { } getExtent() { return 0; } setLabelTable() { } createStandardLabels() { return null; }
    addChangeListener(l) { this.$addL('change', l); } removeChangeListener(l) { this.$removeL('change', l); }
    $measure() { return this.$orient === 1 ? new Dimension(24, 160) : new Dimension(160, 24); }
  }
  javaCls(JSlider, 'JSlider', 'javax.swing'); awt.JSlider = JSlider; JSlider.HORIZONTAL = 0; JSlider.VERTICAL = 1;

  class JProgressBar extends JComponent {
    constructor(a, b) { super(); this.$min = 0; this.$max = 100; if (b !== undefined) { this.$min = a; this.$max = b; } this.$val = 0; this.$str = false; this.$bar = mk('div', 'awt-progress-bar'); this.$txt = mk('div', 'awt-progress-text'); this.$el.append(this.$bar, this.$txt); this.$render(); }
    $createEl() { return mk('div', 'awt-progress'); }
    $render() { const p = this.$max > this.$min ? (this.$val - this.$min) / (this.$max - this.$min) : 0; this.$bar.style.width = Math.round(p * 100) + '%'; this.$txt.textContent = this.$str ? (this.$text !== undefined && this.$text !== null ? this.$text : Math.round(p * 100) + ' %') : ''; }
    getValue() { return this.$val; } setValue(v) { this.$val = Math.max(this.$min, Math.min(this.$max, v | 0)); this.$render(); this.$fire('change', 'stateChanged', new ChangeEvent(this)); }
    getMinimum() { return this.$min; } setMinimum(v) { this.$min = v; this.$render(); } getMaximum() { return this.$max; } setMaximum(v) { this.$max = v; this.$render(); }
    setStringPainted(b) { this.$str = !!b; this.$render(); } isStringPainted() { return this.$str; } setString(s) { this.$text = s; this.$render(); } getString() { return this.$txt.textContent; } getPercentComplete() { return this.$max > this.$min ? (this.$val - this.$min) / (this.$max - this.$min) : 0; }
    setIndeterminate(b) { this.$el.classList.toggle('indeterminate', !!b); } setOrientation() { } setBorderPainted() { }
    addChangeListener(l) { this.$addL('change', l); } removeChangeListener(l) { this.$removeL('change', l); }
    $measure() { return new Dimension(146, 18); }
  }
  javaCls(JProgressBar, 'JProgressBar', 'javax.swing'); awt.JProgressBar = JProgressBar;

  // ------------------------------------------------------------ Fenster
  class Window extends Container {
    constructor(owner) {
      super(); this.$visible = false; this.$title = ''; this.$resizable = true; this.$closeOp = 1; this.$undecorated = false; this.$maximized = null; this.$zoom = 1; this.$sizeSet = false; this.$locSet = false; this.$owner = owner || null;
      this.$layout = new BorderLayout(); this.$opaque = true; this.$bg = PANEL_BG; this.$applyBg();
      this.$buildChrome();
      awt.wm.register(this);
    }
    $buildChrome() {
      this.$frameEl = mk('div', 'awt-frame'); this.$frameEl.$comp = this;
      this.$titleBar = mk('div', 'awt-titlebar');
      this.$titleText = mk('span', 'awt-title'); this.$titleBtns = mk('span', 'awt-title-btns');
      this.$zoomSel = mk('select', 'awt-zoom'); this.$zoomSel.title = 'Zoom (Fenster ist größer als der Arbeitsbereich)';
      for (const [v, t] of [['fit', 'Anpassen'], ['1', '100 %'], ['0.75', '75 %'], ['0.5', '50 %'], ['0.33', '33 %']]) { const o = mk('option'); o.value = v; o.textContent = t; this.$zoomSel.appendChild(o); }
      this.$zoomSel.addEventListener('change', () => { this.$zoomMode = this.$zoomSel.value; this.$applyFrame(); }); this.$zoomSel.addEventListener('pointerdown', e => e.stopPropagation());
      this.$maxBtn = mk('button', 'awt-tbtn'); this.$maxBtn.textContent = '▢'; this.$maxBtn.title = 'Maximieren / Wiederherstellen'; this.$maxBtn.addEventListener('click', e => { e.stopPropagation(); this.$toggleMax(); });
      this.$closeBtn = mk('button', 'awt-tbtn awt-close'); this.$closeBtn.textContent = '✕'; this.$closeBtn.title = 'Schließen'; this.$closeBtn.addEventListener('click', e => { e.stopPropagation(); this.$close(); });
      for (const b of [this.$maxBtn, this.$closeBtn]) b.addEventListener('pointerdown', e => e.stopPropagation());
      this.$titleBtns.append(this.$zoomSel, this.$maxBtn, this.$closeBtn);
      this.$titleBar.append(this.$titleText, this.$titleBtns);
      this.$contentBox = mk('div', 'awt-content');
      this.$contentBox.appendChild(this.$el); this.$el.classList.add('awt-root');
      this.$frameEl.append(this.$titleBar, this.$contentBox);
      this.$frameEl.addEventListener('pointerdown', () => awt.wm.focus(this), true);
      this.$titleBar.addEventListener('dblclick', e => { if (!e.target.closest('button,select')) this.$toggleMax(); });
      awt.wm.makeDraggable(this);
    }
    // --- Größe/Position (Außenmaße inkl. Titelleiste, wie in Java)
    $titleH() { return this.$undecorated ? 0 : TITLE_H; }
    getInsets() { return new Insets(this.$titleH() + 1, 1, 1, 1); }
    setBounds(x, y, w, h) { if (x instanceof Rectangle) { h = x.height; w = x.width; y = x.y; x = x.x; } this.$x = x | 0; this.$y = y | 0; this.$w = w | 0; this.$h = h | 0; this.$sizeSet = true; this.$locSet = true; this.$applyFrame(); }
    setSize(w, h) { if (w instanceof Dimension) { h = w.height; w = w.width; } this.$w = w | 0; this.$h = h | 0; this.$sizeSet = true; this.$applyFrame(); }
    setLocation(x, y) { if (x instanceof Point) { y = x.y; x = x.x; } this.$x = x | 0; this.$y = y | 0; this.$locSet = true; this.$applyFrame(); }
    setLocationRelativeTo(c) { const a = awt.wm.area(); let cx = a.width / 2, cy = a.height / 2; if (c instanceof Component) { const w = c.$window(); if (w && w.$visible) { const p = c.getLocationOnScreen(); cx = p.x + c.$w / 2; cy = p.y + c.$h / 2; } } this.$x = Math.max(0, Math.round(cx - this.$w / 2)); this.$y = Math.max(0, Math.round(cy - this.$h / 2)); this.$locSet = true; this.$applyFrame(); }
    setLocationByPlatform() { }
    pack() { const d = this.$contentPane().getPreferredSize(); this.$w = Math.max(d.width + 2, this.$minSize ? this.$minSize.width : 0, 120); this.$h = Math.max(d.height + this.$titleH() + 2, this.$minSize ? this.$minSize.height : 0); this.$sizeSet = true; this.$applyFrame(); }
    $contentPane() { return this; }
    $applyFrame() {
      const f = this.$frameEl.style; const a = awt.wm.area();
      let w = this.$w, h = this.$h, x = this.$x, y = this.$y;
      if (this.$maximized) { x = 0; y = 0; w = a.width; h = a.height; }
      // Zoom: Fenster größer als der Arbeitsbereich → verkleinert darstellen
      const tooBig = w > a.width || h > a.height;
      this.$zoomSel.style.display = tooBig && !this.$maximized ? '' : 'none';
      let z = 1;
      if (tooBig && !this.$maximized) { const mode = this.$zoomMode || 'fit'; z = mode === 'fit' ? Math.min(1, (a.width - 8) / w, (a.height - 8) / h) : parseFloat(mode); this.$zoomSel.value = mode; }
      this.$zoom = z;
      const th = this.$titleH(); const cw = w - 2, ch = h - th - 2;
      f.left = x + 'px'; f.top = y + 'px'; f.width = Math.round(cw * z + 2) + 'px'; f.height = Math.round(ch * z + th + 2) + 'px';
      this.$titleBar.style.display = this.$undecorated ? 'none' : '';
      this.$contentBox.style.width = Math.max(0, cw) + 'px'; this.$contentBox.style.height = Math.max(0, ch) + 'px'; this.$contentBox.style.transform = z !== 1 ? `scale(${z})` : '';
      this.$el.style.left = '0px'; this.$el.style.top = '0px'; this.$el.style.width = Math.max(0, cw) + 'px'; this.$el.style.height = Math.max(0, ch) + 'px';
      const cp = this.$contentPane(); if (cp !== this) cp.$setBoundsInternal(0, 0, Math.max(0, cw), Math.max(0, ch));
      this.$frameEl.classList.toggle('maximized', !!this.$maximized);
      if (this.$visible) awt.$scheduleLayout(this);
    }
    $inner() { const th = this.$titleH(); return { x: 0, y: 0, w: Math.max(0, this.$w - 2), h: Math.max(0, this.$h - th - 2) }; }
    $layoutNow() { if (!this.$visible) return; this.$doLayout(); this.$repaintAll(); }
    $repaintAll() { const walk = c => { if (c.$custom) awt.$schedulePaint(c); if (c.$children) for (const k of c.$children) walk(k); }; walk(this.$contentPane()); }
    $repaint() { this.$repaintAll(); } repaint() { this.$repaintAll(); }
    $relayoutParent() { awt.$scheduleLayout(this); }
    $window() { return this; }
    // --- Sichtbarkeit
    setVisible(v) {
      v = !!v; if (v === this.$visible && v) { awt.wm.focus(this); return; }
      this.$visible = v;
      if (v) {
        if (!this.$sizeSet) this.pack();
        if (!this.$locSet) awt.wm.cascade(this);
        awt.wm.show(this); this.$applyFrame(); this.$layoutNow(); awt.wm.focus(this);
        this.$fire('window', 'windowOpened', new EventObject(this));
      } else awt.wm.hide(this);
    }
    show() { this.setVisible(true); } hide() { this.setVisible(false); }
    isVisible() { return this.$visible; } isShowing() { return this.$visible; } isDisplayable() { return true; }
    dispose() { this.$visible = false; awt.wm.remove(this); this.$fire('window', 'windowClosed', new EventObject(this)); }
    toFront() { awt.wm.focus(this); } toBack() { awt.wm.toBack(this); } isActive() { return awt.wm.active === this; } isFocused() { return this.isActive(); }
    setAlwaysOnTop() { } isAlwaysOnTop() { return false; } setOpacity() { } setIconImage() { } setIconImages() { } setType() { }
    getOwner() { return this.$owner; } getOwnedWindows() { return []; } setFocusableWindowState() { } getMostRecentFocusOwner() { return null; }
    addWindowListener(l) { this.$addL('window', l); } removeWindowListener(l) { this.$removeL('window', l); }
    // --- Fensterdekoration
    $toggleMax() { if (this.$maximized) this.$maximized = null; else this.$maximized = { x: this.$x, y: this.$y }; this.$applyFrame(); }
    $close() {
      this.$fire('window', 'windowClosing', new EventObject(this));
      switch (this.$closeOp) {
        case 0: break;
        case 1: this.setVisible(false); break;
        case 2: this.dispose(); break;
        case 3: this.dispose(); awt.host && awt.host.exit && awt.host.exit(); break;
      }
    }
    $setTitle(t) { this.$title = t === null || t === undefined ? '' : rt.$str(t); this.$titleText.textContent = this.$title; awt.wm.changed(); }
  }
  javaCls(Window, 'Window', 'java.awt'); awt.Window = Window;

  class Frame extends Window {
    constructor(title) { super(); if (title !== undefined && title !== null) this.$setTitle(title); }
    setTitle(t) { this.$setTitle(t); } getTitle() { return this.$title; }
    setResizable(b) { this.$resizable = !!b; this.$maxBtn.style.display = b ? '' : 'none'; } isResizable() { return this.$resizable; }
    setUndecorated(b) { this.$undecorated = !!b; this.$applyFrame(); } isUndecorated() { return this.$undecorated; }
    setExtendedState(s) { if ((s & 6) === 6) { if (!this.$maximized) this.$toggleMax(); } else if (this.$maximized) this.$toggleMax(); } getExtendedState() { return this.$maximized ? 6 : 0; } setState() { } getState() { return 0; }
    setMenuBar() { } setIconImage() { } setMaximizedBounds() { }
  }
  javaCls(Frame, 'Frame', 'java.awt'); awt.Frame = Frame; Object.assign(Frame, { NORMAL: 0, ICONIFIED: 1, MAXIMIZED_HORIZ: 2, MAXIMIZED_VERT: 4, MAXIMIZED_BOTH: 6 });

  class JFrame extends Frame {
    constructor(title) {
      super(title);
      this.$cp = new JPanel(new BorderLayout()); this.$cp.$parent = this; this.$cp.$el.classList.add('awt-contentpane');
      this.$children = [this.$cp]; this.$el.appendChild(this.$cp.$el); this.$layout = null;
      this.$closeOp = 1; this.$menuBar = null;
    }
    $contentPane() { return this.$cp; }
    getContentPane() { return this.$cp; } setContentPane(c) { if (!(c instanceof Container)) throw new rt.IllegalArgumentException('contentPane cannot be set to null.'); this.$cp.$el.remove(); this.$cp.$parent = null; this.$cp = c; c.$parent = this; this.$children = [c]; this.$el.appendChild(c.$el); c.$el.classList.add('awt-contentpane'); this.$applyFrame(); }
    getRootPane() { return this; } getLayeredPane() { return this; } getGlassPane() { return this; }
    // Delegation an die ContentPane (seit Java 5)
    add(a, b, c) { return this.$cp.add(a, b, c); } remove(c) { this.$cp.remove(c); } removeAll() { this.$cp.removeAll(); }
    setLayout(l) { this.$cp.setLayout(l); } getLayout() { return this.$cp.getLayout(); }
    getComponents() { return this.$cp.getComponents(); } getComponentCount() { return this.$cp.getComponentCount(); } getComponent(i) { return this.$cp.getComponent(i); }
    setBackground(c) { super.setBackground(c); this.$cp.setBackground(c); }
    setDefaultCloseOperation(op) { this.$closeOp = op | 0; } getDefaultCloseOperation() { return this.$closeOp; }
    setJMenuBar(m) { this.$menuBar = m; } getJMenuBar() { return this.$menuBar; }
    getPreferredSize() { const d = this.$cp.getPreferredSize(); return new Dimension(d.width + 2, d.height + this.$titleH() + 2); }
    setDefaultLookAndFeelDecorated() { } static setDefaultLookAndFeelDecorated() { }
    update(g) { } paint(g) { }
  }
  javaCls(JFrame, 'JFrame', 'javax.swing'); awt.JFrame = JFrame;
  Object.assign(JFrame, { DO_NOTHING_ON_CLOSE: 0, HIDE_ON_CLOSE: 1, DISPOSE_ON_CLOSE: 2, EXIT_ON_CLOSE: 3 });
  awt.WindowConstants = { DO_NOTHING_ON_CLOSE: 0, HIDE_ON_CLOSE: 1, DISPOSE_ON_CLOSE: 2, EXIT_ON_CLOSE: 3 };
  awt.SwingConstants = { CENTER: 0, TOP: 1, LEFT: 2, BOTTOM: 3, RIGHT: 4, NORTH: 1, NORTH_EAST: 2, EAST: 3, SOUTH_EAST: 4, SOUTH: 5, SOUTH_WEST: 6, WEST: 7, NORTH_WEST: 8, HORIZONTAL: 0, VERTICAL: 1, LEADING: 10, TRAILING: 11, NEXT: 12, PREVIOUS: 13 };

  // ------------------------------------------------------------ Fenstermanager (schwebende Fenster in der Seite)
  const wm = awt.wm = {
    frames: [], visible: [], active: null, desktop: null, onChange: null, cascadeN: 0, zBase: 10,
    ensure() { if (this.desktop) return this.desktop; const d = mk('div', 'awt-desktop'); document.body.appendChild(d); this.desktop = d; window.addEventListener('resize', () => { for (const f of this.visible) f.$applyFrame(); }); return d; },
    area() { const d = this.ensure(); return { width: d.clientWidth || window.innerWidth, height: d.clientHeight || window.innerHeight }; },
    areaRect() { return this.ensure().getBoundingClientRect(); },
    register(f) { this.frames.push(f); const d = this.ensure(); f.$frameEl.classList.add('hidden'); d.appendChild(f.$frameEl); },
    show(f) { if (!this.visible.includes(f)) this.visible.push(f); f.$frameEl.classList.remove('hidden'); this.changed(); },
    hide(f) { const i = this.visible.indexOf(f); if (i >= 0) this.visible.splice(i, 1); f.$frameEl.classList.add('hidden'); if (this.active === f) { this.active = null; const top = this.visible[this.visible.length - 1]; if (top) this.focus(top); } this.changed(); },
    remove(f) { this.hide(f); const i = this.frames.indexOf(f); if (i >= 0) this.frames.splice(i, 1); f.$frameEl.remove(); this.changed(); },
    focus(f) { if (!f || !f.$visible) return; const i = this.visible.indexOf(f); if (i >= 0) { this.visible.splice(i, 1); this.visible.push(f); } this.visible.forEach((x, k) => { x.$frameEl.style.zIndex = this.zBase + k; x.$frameEl.classList.toggle('active', x === f); }); if (this.active !== f) { const prev = this.active; this.active = f; if (prev) prev.$fire('window', 'windowDeactivated', new EventObject(prev)); f.$fire('window', 'windowActivated', new EventObject(f)); } },
    toBack(f) { const i = this.visible.indexOf(f); if (i >= 0) { this.visible.splice(i, 1); this.visible.unshift(f); } this.visible.forEach((x, k) => { x.$frameEl.style.zIndex = this.zBase + k; }); },
    cascade(f) { const a = this.area(); const n = this.cascadeN++ % 8; f.$x = Math.max(0, Math.min(40 + n * 28, a.width - f.$w - 10)); f.$y = Math.max(0, Math.min(30 + n * 28, a.height - f.$h - 10)); },
    closeAll() { for (const f of this.frames.slice()) { try { f.$visible = false; this.hide(f); f.$frameEl.remove(); } catch (e) { } } this.frames = []; this.visible = []; this.active = null; this.cascadeN = 0; pendingLayout.clear(); pendingPaint.clear(); this.changed(); },
    changed() { if (this.onChange) try { this.onChange(this.visible.slice()); } catch (e) { console.error(e); } },
    makeDraggable(f) {
      const bar = f.$titleBar; let drag = null;
      bar.addEventListener('pointerdown', e => { if (e.button !== 0 || e.target.closest('button,select') || f.$maximized) return; drag = { id: e.pointerId, dx: e.clientX - f.$frameEl.offsetLeft, dy: e.clientY - f.$frameEl.offsetTop }; try { bar.setPointerCapture(e.pointerId); } catch (err) { } e.preventDefault(); });
      bar.addEventListener('pointermove', e => { if (!drag || e.pointerId !== drag.id) return; const a = this.area(); const fw = f.$frameEl.offsetWidth; f.$x = Math.round(Math.max(-fw + 60, Math.min(a.width - 60, e.clientX - drag.dx))); f.$y = Math.round(Math.max(0, Math.min(a.height - TITLE_H, e.clientY - drag.dy))); f.$locSet = true; f.$frameEl.style.left = f.$x + 'px'; f.$frameEl.style.top = f.$y + 'px'; });
      const up = e => { if (drag && e.pointerId === drag.id) { drag = null; try { bar.releasePointerCapture(e.pointerId); } catch (err) { } } };
      bar.addEventListener('pointerup', up); bar.addEventListener('pointercancel', up);
    },
  };

  // ------------------------------------------------------------ JOptionPane (1.5a: nur showMessageDialog; Eingabedialoge folgen asynchron in 1.5b)
  class JOptionPane extends rt.JObject {
    static showMessageDialog(parent, message, title, type) {
      const ui = WG.ui; const t = title === undefined || title === null ? 'Meldung' : rt.$str(title);
      const icon = ({ 0: '⛔', 1: 'ℹ️', 2: '⚠️', 3: '❓' })[type === undefined ? 1 : type] || '';
      const body = ui.h('div', { class: 'awt-optionpane' }, icon ? ui.h('span', { class: 'awt-option-icon' }, icon) : null, ui.h('div', { class: 'awt-option-msg' }, message instanceof Component ? message.$el : rt.$str(message)));
      ui.dialog({ title: t, body, buttons: [{ label: 'OK', primary: true }] });
    }
  }
  javaCls(JOptionPane, 'JOptionPane', 'javax.swing'); awt.JOptionPane = JOptionPane;
  Object.assign(JOptionPane, { ERROR_MESSAGE: 0, INFORMATION_MESSAGE: 1, WARNING_MESSAGE: 2, QUESTION_MESSAGE: 3, PLAIN_MESSAGE: -1, YES_NO_OPTION: 0, YES_NO_CANCEL_OPTION: 1, OK_CANCEL_OPTION: 2, YES_OPTION: 0, NO_OPTION: 1, CANCEL_OPTION: 2, OK_OPTION: 0, CLOSED_OPTION: -1 });

  // ------------------------------------------------------------ SwingUtilities / UIManager / EventQueue
  class SwingUtilities extends rt.JObject {
    static invokeLater(r) { setTimeout(() => awt.dispatch(() => rt.$callFn(r, 'run'), 'run'), 0); }
    static invokeAndWait(r) { awt.dispatch(() => rt.$callFn(r, 'run'), 'run'); }
    static isEventDispatchThread() { return true; }
    static updateComponentTreeUI() { }
    static getWindowAncestor(c) { return c ? c.$window() : null; } static getRoot(c) { return c ? c.$window() : null; }
    static getAncestorOfClass(cls, c) { let p = c ? c.$parent : null; while (p && !(p instanceof cls)) p = p.$parent; return p || null; }
  }
  javaCls(SwingUtilities, 'SwingUtilities', 'javax.swing'); awt.SwingUtilities = SwingUtilities;
  class EventQueue extends rt.JObject { static invokeLater(r) { SwingUtilities.invokeLater(r); } static invokeAndWait(r) { SwingUtilities.invokeAndWait(r); } static isDispatchThread() { return true; } }
  javaCls(EventQueue, 'EventQueue', 'java.awt'); awt.EventQueue = EventQueue;
  class UIManager extends rt.JObject {
    static setLookAndFeel() { } static getSystemLookAndFeelClassName() { return 'javax.swing.plaf.metal.MetalLookAndFeel'; } static getCrossPlatformLookAndFeelClassName() { return 'javax.swing.plaf.metal.MetalLookAndFeel'; }
    static put() { return null; } static get(k) { return k === 'Panel.background' ? PANEL_BG : null; } static getInstalledLookAndFeels() { return []; } static getLookAndFeel() { return null; }
    static getColor(k) { return k === 'Panel.background' ? PANEL_BG : Color.BLACK; } static getFont() { return Font.$default; }
  }
  javaCls(UIManager, 'UIManager', 'javax.swing'); awt.UIManager = UIManager;

  // ------------------------------------------------------------ Hilfen
  /** Benutzercode synchron ausführen (paint); Fehler an die IDE melden */
  awt.runUser = function (fn, where) {
    try { fn(); rt.$flushOut && rt.$flushOut(); } catch (e) { rt.$flushOut && rt.$flushOut(); awt.reportError(e, where); }
  };
})();
