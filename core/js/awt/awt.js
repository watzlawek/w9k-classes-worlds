/* W9K Worlds/W9K Classes – java.awt-Grundlagen auf Canvas: Color, Font, Geometrie (Dimension, Point, Rectangle,
 * Ellipse2D/Rectangle2D/Line2D), Graphics/Graphics2D, FontMetrics, Toolkit.
 * Die Swing-Komponenten (JFrame, JPanel, …) stehen in swing.js. Alle internen Felder/Methoden beginnen mit '$',
 * damit sie nicht mit Attributen/Methoden von Schülerklassen kollidieren. */
(function () {
  'use strict';
  window.WG = window.WG || {};
  const rt = WG.rt;
  const awt = WG.awt = WG.awt || {};
  const javaCls = (c, name, pkg) => { c.$javaName = name; c.$javaPkg = pkg; Object.defineProperty(c, 'name', { value: name }); return c; };
  awt.$cls = javaCls;

  // ------------------------------------------------------------ Color
  class Color extends rt.JObject {
    constructor(r, g, b, a) {
      super();
      if (typeof r === 'number' && g === undefined) { // Color(int rgb)
        const v = r | 0; r = (v >> 16) & 255; g = (v >> 8) & 255; b = v & 255;
      }
      const chk = (v, n) => { if (!Number.isInteger(v) || v < 0 || v > 255) throw new rt.IllegalArgumentException('Color parameter outside of expected range: ' + n + ' (' + v + ')'); };
      chk(r, 'Red'); chk(g, 'Green'); chk(b, 'Blue'); if (a === undefined) a = 255; chk(a, 'Alpha');
      this.r = r; this.g = g; this.b = b; this.a = a;
    }
    static $f(r, g, b, a) { const c = v => Math.round(Math.min(1, Math.max(0, v)) * 255); return new Color(c(r), c(g), c(b), a === undefined ? 255 : c(a)); }
    static $rgba(v, hasAlpha) { v = v | 0; return new Color((v >> 16) & 255, (v >> 8) & 255, v & 255, hasAlpha ? (v >>> 24) & 255 : 255); }
    static decode(s) { const v = parseInt(String(s).replace(/^#/, '0x'), 16); if (Number.isNaN(v)) throw new rt.NumberFormatException('For input string: "' + s + '"'); return Color.$rgba(v, false); }
    getRed() { return this.r; } getGreen() { return this.g; } getBlue() { return this.b; } getAlpha() { return this.a; }
    getRGB() { return ((this.a << 24) | (this.r << 16) | (this.g << 8) | this.b) | 0; }
    brighter() {
      let r = this.r, g = this.g, b = this.b;
      const i = Math.floor(1 / (1 - 0.7));
      if (r === 0 && g === 0 && b === 0) return new Color(i, i, i, this.a);
      if (r > 0 && r < i) r = i; if (g > 0 && g < i) g = i; if (b > 0 && b < i) b = i;
      return new Color(Math.min(Math.floor(r / 0.7), 255), Math.min(Math.floor(g / 0.7), 255), Math.min(Math.floor(b / 0.7), 255), this.a);
    }
    darker() { return new Color(Math.max(Math.floor(this.r * 0.7), 0), Math.max(Math.floor(this.g * 0.7), 0), Math.max(Math.floor(this.b * 0.7), 0), this.a); }
    equals(o) { return o instanceof Color && o.r === this.r && o.g === this.g && o.b === this.b && o.a === this.a; }
    hashCode() { return this.getRGB(); }
    toString() { return WG.gf ? 'Color{r=' + this.r + ', g=' + this.g + ', b=' + this.b + ', a=' + this.a + '}' : 'java.awt.Color[r=' + this.r + ',g=' + this.g + ',b=' + this.b + ']'; } // greenfoot.Color bzw. java.awt.Color
    css() { return this.a === 255 ? `rgb(${this.r},${this.g},${this.b})` : `rgba(${this.r},${this.g},${this.b},${this.a / 255})`; }
  }
  javaCls(Color, 'Color', 'java.awt');
  const consts = {
    WHITE: [255, 255, 255], LIGHT_GRAY: [192, 192, 192], GRAY: [128, 128, 128], DARK_GRAY: [64, 64, 64], BLACK: [0, 0, 0],
    RED: [255, 0, 0], PINK: [255, 175, 175], ORANGE: [255, 200, 0], YELLOW: [255, 255, 0], GREEN: [0, 255, 0], MAGENTA: [255, 0, 255], CYAN: [0, 255, 255], BLUE: [0, 0, 255],
  };
  for (const [k, v] of Object.entries(consts)) { Color[k] = new Color(...v); Color[k.toLowerCase().replace('_g', 'G')] = Color[k]; }
  awt.Color = Color;

  // ------------------------------------------------------------ Font
  class Font extends rt.JObject {
    constructor(a, b, c, d) {
      super();
      if (typeof a === 'string' && typeof b === 'boolean') { this.name = a; this.bold = b; this.italic = c; this.size = d; }        // greenfoot.Font(name, bold, italic, size)
      else if (typeof a === 'boolean') { this.name = 'SansSerif'; this.bold = a; this.italic = b; this.size = c; }                     // greenfoot.Font(bold, italic, size)
      else if (typeof a === 'string' && typeof b === 'number' && typeof c === 'number') { this.name = a; this.bold = (b & 1) !== 0; this.italic = (b & 2) !== 0; this.size = c; } // java.awt.Font(name, style, size)
      else if (typeof a === 'string') { this.name = a; this.bold = false; this.italic = false; this.size = b; }                        // greenfoot.Font(name, size)
      else { this.name = 'SansSerif'; this.bold = false; this.italic = false; this.size = a; }                                          // greenfoot.Font(size)
      if (this.size === undefined || this.size === null) this.size = 12;
      this.size = Math.round(this.size);
    }
    isPlain() { return !this.bold && !this.italic; } isBold() { return this.bold; } isItalic() { return this.italic; }
    getName() { return this.name; } getFamily() { return this.name; } getFontName() { return this.name; } getSize() { return this.size; } getSize2D() { return this.size; }
    getStyle() { return (this.bold ? 1 : 0) | (this.italic ? 2 : 0); }
    deriveFont(a, b) {
      if (b !== undefined) return new Font(this.name, a, Math.round(b));          // deriveFont(style, size)
      return new Font(this.name, this.bold, this.italic, Math.round(a));          // deriveFont(size)
    }
    $deriveStyle(style) { return new Font(this.name, style, this.size); }
    equals(o) { return o instanceof Font && o.name === this.name && o.bold === this.bold && o.italic === this.italic && o.size === this.size; }
    hashCode() { return rt.$hashCode(this.toString()); }
    toString() { return WG.gf ? 'Font{name=' + this.name + ', bold=' + this.bold + ', italic=' + this.italic + ', size=' + this.size + '}' : 'java.awt.Font[family=' + this.name + ',name=' + this.name + ',style=' + (this.isPlain() ? 'plain' : (this.bold ? 'bold' : '') + (this.italic ? 'italic' : '')) + ',size=' + this.size + ']'; }
    css() {
      const fam = ({ 'SansSerif': 'Helvetica, Arial, sans-serif', 'Serif': 'Georgia, "Times New Roman", serif', 'Monospaced': '"Courier New", monospace', 'Dialog': 'Helvetica, Arial, sans-serif', 'DialogInput': '"Courier New", monospace', 'MS Sans Serif': 'Tahoma, Helvetica, Arial, sans-serif' })[this.name] || `"${this.name}", Helvetica, Arial, sans-serif`;
      return `${this.italic ? 'italic ' : ''}${this.bold ? 'bold ' : ''}${this.size}px ${fam}`;
    }
  }
  javaCls(Font, 'Font', 'java.awt');
  Font.PLAIN = 0; Font.BOLD = 1; Font.ITALIC = 2;
  Font.$default = new Font('Dialog', 0, 12);
  awt.Font = Font;

  // ------------------------------------------------------------ Geometrie
  class Dimension extends rt.JObject {
    constructor(w, h) { super(); if (w instanceof Dimension) { h = w.height; w = w.width; } this.width = w | 0; this.height = h | 0; }
    getWidth() { return this.width; } getHeight() { return this.height; } getSize() { return new Dimension(this); }
    setSize(w, h) { if (w instanceof Dimension) { h = w.height; w = w.width; } this.width = w | 0; this.height = h | 0; }
    equals(o) { return o instanceof Dimension && o.width === this.width && o.height === this.height; }
    hashCode() { return (this.width * 31 + this.height) | 0; }
    toString() { return 'java.awt.Dimension[width=' + this.width + ',height=' + this.height + ']'; }
  }
  javaCls(Dimension, 'Dimension', 'java.awt'); awt.Dimension = Dimension;

  class Point extends rt.JObject {
    constructor(x, y) { super(); if (x instanceof Point) { y = x.y; x = x.x; } this.x = x | 0; this.y = y | 0; }
    getX() { return this.x; } getY() { return this.y; } getLocation() { return new Point(this); }
    setLocation(x, y) { if (x instanceof Point) { y = x.y; x = x.x; } this.x = Math.round(x); this.y = Math.round(y); }
    move(x, y) { this.x = x | 0; this.y = y | 0; } translate(dx, dy) { this.x += dx | 0; this.y += dy | 0; }
    distance(x, y) { if (x instanceof Point) { y = x.y; x = x.x; } return Math.hypot(this.x - x, this.y - y); }
    equals(o) { return o instanceof Point && o.x === this.x && o.y === this.y; }
    hashCode() { return (this.x * 31 + this.y) | 0; }
    toString() { return 'java.awt.Point[x=' + this.x + ',y=' + this.y + ']'; }
  }
  javaCls(Point, 'Point', 'java.awt'); awt.Point = Point;

  class Rectangle extends rt.JObject {
    constructor(a, b, c, d) {
      super();
      if (a instanceof Rectangle) { this.x = a.x; this.y = a.y; this.width = a.width; this.height = a.height; }
      else if (a instanceof Point && b instanceof Dimension) { this.x = a.x; this.y = a.y; this.width = b.width; this.height = b.height; }
      else if (a instanceof Dimension) { this.x = 0; this.y = 0; this.width = a.width; this.height = a.height; }
      else if (a instanceof Point) { this.x = a.x; this.y = a.y; this.width = 0; this.height = 0; }
      else if (c === undefined) { this.x = 0; this.y = 0; this.width = (a | 0); this.height = (b | 0); }
      else { this.x = a | 0; this.y = b | 0; this.width = c | 0; this.height = d | 0; }
      if (a === undefined) { this.x = this.y = this.width = this.height = 0; }
    }
    getX() { return this.x; } getY() { return this.y; } getWidth() { return this.width; } getHeight() { return this.height; }
    getLocation() { return new Point(this.x, this.y); } getSize() { return new Dimension(this.width, this.height); } getBounds() { return new Rectangle(this); }
    setBounds(x, y, w, h) { if (x instanceof Rectangle) { this.x = x.x; this.y = x.y; this.width = x.width; this.height = x.height; return; } this.x = x | 0; this.y = y | 0; this.width = w | 0; this.height = h | 0; }
    setLocation(x, y) { if (x instanceof Point) { y = x.y; x = x.x; } this.x = x | 0; this.y = y | 0; } setSize(w, h) { if (w instanceof Dimension) { h = w.height; w = w.width; } this.width = w | 0; this.height = h | 0; }
    translate(dx, dy) { this.x += dx | 0; this.y += dy | 0; }
    getCenterX() { return this.x + this.width / 2; } getCenterY() { return this.y + this.height / 2; }
    getMinX() { return this.x; } getMinY() { return this.y; } getMaxX() { return this.x + this.width; } getMaxY() { return this.y + this.height; }
    isEmpty() { return this.width <= 0 || this.height <= 0; }
    contains(x, y, w, h) {
      if (x instanceof Point) { y = x.y; x = x.x; }
      if (x instanceof Rectangle) { w = x.width; h = x.height; y = x.y; x = x.x; }
      if (w === undefined) return x >= this.x && y >= this.y && x < this.x + this.width && y < this.y + this.height;
      return x >= this.x && y >= this.y && x + w <= this.x + this.width && y + h <= this.y + this.height;
    }
    intersects(r) { return !(r.x >= this.x + this.width || r.x + r.width <= this.x || r.y >= this.y + this.height || r.y + r.height <= this.y) && !this.isEmpty() && !r.isEmpty(); }
    intersection(r) { const x1 = Math.max(this.x, r.x), y1 = Math.max(this.y, r.y), x2 = Math.min(this.x + this.width, r.x + r.width), y2 = Math.min(this.y + this.height, r.y + r.height); return new Rectangle(x1, y1, Math.max(0, x2 - x1), Math.max(0, y2 - y1)); }
    union(r) { const x1 = Math.min(this.x, r.x), y1 = Math.min(this.y, r.y), x2 = Math.max(this.x + this.width, r.x + r.width), y2 = Math.max(this.y + this.height, r.y + r.height); return new Rectangle(x1, y1, x2 - x1, y2 - y1); }
    grow(h, v) { this.x -= h; this.y -= v; this.width += 2 * h; this.height += 2 * v; }
    equals(o) { return o instanceof Rectangle && o.x === this.x && o.y === this.y && o.width === this.width && o.height === this.height; }
    hashCode() { return rt.$hashCode(this.toString()); }
    toString() { return 'java.awt.Rectangle[x=' + this.x + ',y=' + this.y + ',width=' + this.width + ',height=' + this.height + ']'; }
    $path(ctx) { ctx.rect(this.x, this.y, this.width, this.height); }
  }
  javaCls(Rectangle, 'Rectangle', 'java.awt'); awt.Rectangle = Rectangle;

  class Insets extends rt.JObject {
    constructor(t, l, b, r) { super(); this.top = t | 0; this.left = l | 0; this.bottom = b | 0; this.right = r | 0; }
    toString() { return 'java.awt.Insets[top=' + this.top + ',left=' + this.left + ',bottom=' + this.bottom + ',right=' + this.right + ']'; }
  }
  javaCls(Insets, 'Insets', 'java.awt'); awt.Insets = Insets;

  // java.awt.geom – Double-Varianten (Float wird auf dieselbe Klasse abgebildet)
  class RectangularShape extends rt.JObject {
    constructor(x, y, w, h) { super(); this.x = +x || 0; this.y = +y || 0; this.width = +w || 0; this.height = +h || 0; }
    getX() { return this.x; } getY() { return this.y; } getWidth() { return this.width; } getHeight() { return this.height; }
    getMinX() { return this.x; } getMinY() { return this.y; } getMaxX() { return this.x + this.width; } getMaxY() { return this.y + this.height; }
    getCenterX() { return this.x + this.width / 2; } getCenterY() { return this.y + this.height / 2; }
    isEmpty() { return this.width <= 0 || this.height <= 0; }
    setFrame(x, y, w, h) { this.x = +x; this.y = +y; this.width = +w; this.height = +h; }
    setFrameFromCenter(cx, cy, ex, ey) { const hw = Math.abs(ex - cx), hh = Math.abs(ey - cy); this.setFrame(cx - hw, cy - hh, hw * 2, hh * 2); }
    getBounds() { return new Rectangle(Math.floor(this.x), Math.floor(this.y), Math.ceil(this.width), Math.ceil(this.height)); }
    getBounds2D() { return new Rectangle2D(this.x, this.y, this.width, this.height); }
    toString() { return rt.$classFullName(this.constructor) + '[x=' + rt.$dstr(this.x) + ',y=' + rt.$dstr(this.y) + ',w=' + rt.$dstr(this.width) + ',h=' + rt.$dstr(this.height) + ']'; }
  }
  javaCls(RectangularShape, 'RectangularShape', 'java.awt.geom'); awt.RectangularShape = RectangularShape;
  class Rectangle2D extends RectangularShape {
    contains(x, y) { if (x instanceof Point2D) { y = x.y; x = x.x; } return x >= this.x && y >= this.y && x < this.x + this.width && y < this.y + this.height; }
    intersects(x, y, w, h) { if (x instanceof RectangularShape) { w = x.width; h = x.height; y = x.y; x = x.x; } return x < this.x + this.width && x + w > this.x && y < this.y + this.height && y + h > this.y; }
    $path(ctx) { ctx.rect(this.x, this.y, this.width, this.height); }
  }
  javaCls(Rectangle2D, 'Rectangle2D', 'java.awt.geom'); awt.Rectangle2D = Rectangle2D; Rectangle2D.Double = Rectangle2D; Rectangle2D.Float = Rectangle2D;
  class Ellipse2D extends RectangularShape {
    contains(x, y) { if (x instanceof Point2D) { y = x.y; x = x.x; } const nx = (x - this.x) / this.width - 0.5, ny = (y - this.y) / this.height - 0.5; return nx * nx + ny * ny < 0.25; }
    $path(ctx) { ctx.ellipse(this.x + this.width / 2, this.y + this.height / 2, Math.max(0, this.width / 2), Math.max(0, this.height / 2), 0, 0, Math.PI * 2); }
  }
  javaCls(Ellipse2D, 'Ellipse2D', 'java.awt.geom'); awt.Ellipse2D = Ellipse2D; Ellipse2D.Double = Ellipse2D; Ellipse2D.Float = Ellipse2D;
  class Point2D extends rt.JObject {
    constructor(x, y) { super(); this.x = +x || 0; this.y = +y || 0; }
    getX() { return this.x; } getY() { return this.y; } setLocation(x, y) { if (x instanceof Point2D) { y = x.y; x = x.x; } this.x = +x; this.y = +y; }
    distance(x, y) { if (x instanceof Point2D) { y = x.y; x = x.x; } return Math.hypot(this.x - x, this.y - y); }
    equals(o) { return o instanceof Point2D && o.x === this.x && o.y === this.y; }
    toString() { return 'Point2D.Double[' + rt.$dstr(this.x) + ', ' + rt.$dstr(this.y) + ']'; }
  }
  javaCls(Point2D, 'Point2D', 'java.awt.geom'); awt.Point2D = Point2D; Point2D.Double = Point2D; Point2D.Float = Point2D;
  class Line2D extends rt.JObject {
    constructor(x1, y1, x2, y2) { super(); if (x1 instanceof Point2D) { x2 = y1.x; y2 = y1.y; y1 = x1.y; x1 = x1.x; } this.x1 = +x1 || 0; this.y1 = +y1 || 0; this.x2 = +x2 || 0; this.y2 = +y2 || 0; }
    getX1() { return this.x1; } getY1() { return this.y1; } getX2() { return this.x2; } getY2() { return this.y2; }
    getP1() { return new Point2D(this.x1, this.y1); } getP2() { return new Point2D(this.x2, this.y2); }
    setLine(x1, y1, x2, y2) { this.x1 = +x1; this.y1 = +y1; this.x2 = +x2; this.y2 = +y2; }
    getBounds() { const x = Math.min(this.x1, this.x2), y = Math.min(this.y1, this.y2); return new Rectangle(Math.floor(x), Math.floor(y), Math.ceil(Math.abs(this.x2 - this.x1)), Math.ceil(Math.abs(this.y2 - this.y1))); }
    $path(ctx) { ctx.moveTo(this.x1, this.y1); ctx.lineTo(this.x2, this.y2); }
    toString() { return 'Line2D.Double[(' + rt.$dstr(this.x1) + ', ' + rt.$dstr(this.y1) + ') - (' + rt.$dstr(this.x2) + ', ' + rt.$dstr(this.y2) + ')]'; }
  }
  javaCls(Line2D, 'Line2D', 'java.awt.geom'); awt.Line2D = Line2D; Line2D.Double = Line2D; Line2D.Float = Line2D;
  class Polygon extends rt.JObject {
    constructor(xs, ys, n) { super(); this.xpoints = xs ? Array.from(xs.slice(0, n)) : []; this.ypoints = ys ? Array.from(ys.slice(0, n)) : []; this.npoints = this.xpoints.length; }
    addPoint(x, y) { this.xpoints.push(x | 0); this.ypoints.push(y | 0); this.npoints++; }
    reset() { this.xpoints = []; this.ypoints = []; this.npoints = 0; }
    translate(dx, dy) { for (let i = 0; i < this.npoints; i++) { this.xpoints[i] += dx; this.ypoints[i] += dy; } }
    getBounds() { if (!this.npoints) return new Rectangle(); const x1 = Math.min(...this.xpoints), y1 = Math.min(...this.ypoints); return new Rectangle(x1, y1, Math.max(...this.xpoints) - x1, Math.max(...this.ypoints) - y1); }
    contains(x, y) { if (x instanceof Point) { y = x.y; x = x.x; } let inside = false; for (let i = 0, j = this.npoints - 1; i < this.npoints; j = i++) { const xi = this.xpoints[i], yi = this.ypoints[i], xj = this.xpoints[j], yj = this.ypoints[j]; if (((yi > y) !== (yj > y)) && (x < (xj - xi) * (y - yi) / (yj - yi) + xi)) inside = !inside; } return inside; }
    $path(ctx) { for (let i = 0; i < this.npoints; i++) { if (i) ctx.lineTo(this.xpoints[i], this.ypoints[i]); else ctx.moveTo(this.xpoints[i], this.ypoints[i]); } ctx.closePath(); }
  }
  javaCls(Polygon, 'Polygon', 'java.awt'); awt.Polygon = Polygon;

  class BasicStroke extends rt.JObject {
    constructor(w, cap, join) { super(); this.width = w === undefined ? 1 : +w; this.cap = cap === undefined ? 2 : cap; this.join = join === undefined ? 0 : join; }
    getLineWidth() { return this.width; }
    $apply(ctx) { ctx.lineWidth = this.width; ctx.lineCap = ['butt', 'round', 'square'][this.cap] || 'square'; ctx.lineJoin = ['miter', 'round', 'bevel'][this.join] || 'miter'; }
  }
  javaCls(BasicStroke, 'BasicStroke', 'java.awt'); awt.BasicStroke = BasicStroke;
  BasicStroke.CAP_BUTT = 0; BasicStroke.CAP_ROUND = 1; BasicStroke.CAP_SQUARE = 2; BasicStroke.JOIN_MITER = 0; BasicStroke.JOIN_ROUND = 1; BasicStroke.JOIN_BEVEL = 2;

  // ------------------------------------------------------------ Image (Canvas-gestützt; auch für GreenfootImage.getAwtImage)
  class Image extends rt.JObject {
    constructor(canvas) { super(); this.$canvas = canvas; }
    getWidth() { return this.$canvas.width; } getHeight() { return this.$canvas.height; }
    getGraphics() { return new Graphics2D(this.$canvas.getContext('2d')); }
    createGraphics() { return this.getGraphics(); }
    getScaledInstance(w, h) { const c = document.createElement('canvas'); c.width = Math.max(1, w | 0); c.height = Math.max(1, h | 0); c.getContext('2d').drawImage(this.$canvas, 0, 0, c.width, c.height); return new Image(c); }
  }
  javaCls(Image, 'Image', 'java.awt'); awt.Image = Image;
  class BufferedImage extends Image {
    constructor(w, h, type) { const c = document.createElement('canvas'); c.width = Math.max(1, w | 0); c.height = Math.max(1, h | 0); super(c); this.$type = type; }
    getRGB(x, y) { const d = this.$canvas.getContext('2d').getImageData(x, y, 1, 1).data; return ((d[3] << 24) | (d[0] << 16) | (d[1] << 8) | d[2]) | 0; }
    setRGB(x, y, rgb) { const ctx = this.$canvas.getContext('2d'); const id = ctx.createImageData(1, 1); id.data[0] = (rgb >> 16) & 255; id.data[1] = (rgb >> 8) & 255; id.data[2] = rgb & 255; id.data[3] = (rgb >>> 24) & 255; ctx.putImageData(id, x, y); }
  }
  javaCls(BufferedImage, 'BufferedImage', 'java.awt.image'); awt.BufferedImage = BufferedImage;
  BufferedImage.TYPE_INT_RGB = 1; BufferedImage.TYPE_INT_ARGB = 2;
  awt.$imageSource = img => { if (!img) return null; if (img.$canvas) return img.$canvas; if (img.canvas) return img.canvas; if (img instanceof HTMLCanvasElement || img instanceof HTMLImageElement) return img; return null; };

  // ------------------------------------------------------------ FontMetrics
  const measureCtx = document.createElement('canvas').getContext('2d');
  class FontMetrics extends rt.JObject {
    constructor(font) { super(); this.$font = font || Font.$default; }
    getFont() { return this.$font; }
    stringWidth(s) { measureCtx.font = this.$font.css(); return Math.ceil(measureCtx.measureText(rt.$str(s)).width); }
    charWidth(c) { return this.stringWidth(typeof c === 'number' ? String.fromCharCode(c) : c); }
    getAscent() { return Math.round(this.$font.size * 0.92); } getDescent() { return Math.round(this.$font.size * 0.22); } getLeading() { return Math.round(this.$font.size * 0.1); }
    getHeight() { return this.getAscent() + this.getDescent() + this.getLeading(); } getMaxAscent() { return this.getAscent(); } getMaxDescent() { return this.getDescent(); }
    getStringBounds(s) { return new Rectangle2D(0, -this.getAscent(), this.stringWidth(s), this.getHeight()); }
  }
  javaCls(FontMetrics, 'FontMetrics', 'java.awt'); awt.FontMetrics = FontMetrics;

  // ------------------------------------------------------------ Graphics / Graphics2D
  class Graphics extends rt.JObject {
    constructor(ctx, w, h) {
      super();
      this.$ctx = ctx; this.$w = w === undefined ? ctx.canvas.width : w; this.$h = h === undefined ? ctx.canvas.height : h;
      this.$color = Color.BLACK; this.$font = Font.$default; this.$stroke = null; this.$tx = 0; this.$ty = 0;
      ctx.lineWidth = 1; ctx.textBaseline = 'alphabetic';
    }
    $fill() { this.$ctx.fillStyle = this.$color.css(); }
    $strokeStyle() { this.$ctx.strokeStyle = this.$color.css(); if (!this.$stroke) this.$ctx.lineWidth = 1; }
    get $off() { return this.$stroke && this.$stroke.width !== 1 ? 0 : 0.5; }
    setColor(c) { if (c) this.$color = c; } getColor() { return this.$color; }
    setPaint(c) { this.setColor(c); } getPaint() { return this.$color; }
    setFont(f) { if (f) this.$font = f; } getFont() { return this.$font; }
    getFontMetrics(f) { return new FontMetrics(f || this.$font); }
    setBackground(c) { this.$bg = c; } getBackground() { return this.$bg || Color.WHITE; }
    translate(x, y) { this.$ctx.translate(x, y); this.$tx += x; this.$ty += y; }
    rotate(theta, x, y) { if (x !== undefined) { this.$ctx.translate(x, y); this.$ctx.rotate(theta); this.$ctx.translate(-x, -y); } else this.$ctx.rotate(theta); }
    scale(sx, sy) { this.$ctx.scale(sx, sy); }
    setStroke(s) { this.$stroke = s; if (s && s.$apply) s.$apply(this.$ctx); else this.$ctx.lineWidth = 1; } getStroke() { return this.$stroke || new BasicStroke(1); }
    setRenderingHint() { } setRenderingHints() { } getRenderingHint() { return null; }
    setClip(x, y, w, h) { this.$ctx.beginPath(); if (x && x.$path) x.$path(this.$ctx); else this.$ctx.rect(x, y, w, h); this.$ctx.clip(); } clipRect(x, y, w, h) { this.setClip(x, y, w, h); } getClip() { return null; } getClipBounds() { return new Rectangle(0, 0, this.$w, this.$h); }
    create() { const g = new this.constructor(this.$ctx, this.$w, this.$h); g.$color = this.$color; g.$font = this.$font; g.$stroke = this.$stroke; this.$ctx.save(); g.$saved = true; return g; }
    dispose() { if (this.$saved) { this.$ctx.restore(); this.$saved = false; } }
    drawLine(x1, y1, x2, y2) { const c = this.$ctx, o = this.$off; this.$strokeStyle(); c.beginPath(); c.moveTo(x1 + o, y1 + o); c.lineTo(x2 + o, y2 + o); c.stroke(); }
    drawRect(x, y, w, h) { const c = this.$ctx, o = this.$off; this.$strokeStyle(); c.strokeRect(x + o, y + o, w, h); }
    fillRect(x, y, w, h) { this.$fill(); this.$ctx.fillRect(x, y, w, h); }
    clearRect(x, y, w, h) { this.$ctx.clearRect(x, y, w, h); if (this.$bg) { this.$ctx.fillStyle = this.$bg.css(); this.$ctx.fillRect(x, y, w, h); } }
    drawOval(x, y, w, h) { const c = this.$ctx, o = this.$off; this.$strokeStyle(); c.beginPath(); c.ellipse(x + w / 2 + o, y + h / 2 + o, Math.max(0, w / 2), Math.max(0, h / 2), 0, 0, Math.PI * 2); c.stroke(); }
    fillOval(x, y, w, h) { const c = this.$ctx; this.$fill(); c.beginPath(); c.ellipse(x + w / 2, y + h / 2, Math.max(0, w / 2), Math.max(0, h / 2), 0, 0, Math.PI * 2); c.fill(); }
    $arc(x, y, w, h, start, extent, fill) {
      const c = this.$ctx; const a0 = -start * Math.PI / 180, a1 = -(start + extent) * Math.PI / 180;
      c.beginPath(); if (fill) c.moveTo(x + w / 2, y + h / 2);
      c.ellipse(x + w / 2, y + h / 2, Math.max(0, w / 2), Math.max(0, h / 2), 0, a0, a1, extent > 0);
      if (fill) { c.closePath(); this.$fill(); c.fill(); } else { this.$strokeStyle(); c.stroke(); }
    }
    drawArc(x, y, w, h, s, e) { this.$arc(x, y, w, h, s, e, false); } fillArc(x, y, w, h, s, e) { this.$arc(x, y, w, h, s, e, true); }
    $roundRect(x, y, w, h, aw, ah, fill) { const c = this.$ctx, o = fill ? 0 : this.$off; c.beginPath(); if (c.roundRect) c.roundRect(x + o, y + o, w, h, [Math.min(aw / 2, w / 2, ah / 2, h / 2)]); else c.rect(x + o, y + o, w, h); if (fill) { this.$fill(); c.fill(); } else { this.$strokeStyle(); c.stroke(); } }
    drawRoundRect(x, y, w, h, aw, ah) { this.$roundRect(x, y, w, h, aw, ah, false); } fillRoundRect(x, y, w, h, aw, ah) { this.$roundRect(x, y, w, h, aw, ah, true); }
    $poly(xs, ys, n, close, fill) { const c = this.$ctx, o = fill ? 0 : this.$off; if (xs instanceof Polygon) { n = xs.npoints; ys = xs.ypoints; xs = xs.xpoints; } c.beginPath(); for (let i = 0; i < n; i++) { if (i) c.lineTo(xs[i] + o, ys[i] + o); else c.moveTo(xs[i] + o, ys[i] + o); } if (close) c.closePath(); if (fill) { this.$fill(); c.fill(); } else { this.$strokeStyle(); c.stroke(); } }
    drawPolygon(xs, ys, n) { this.$poly(xs, ys, n, true, false); } fillPolygon(xs, ys, n) { this.$poly(xs, ys, n, true, true); } drawPolyline(xs, ys, n) { this.$poly(xs, ys, n, false, false); }
    drawString(s, x, y) { const c = this.$ctx; this.$fill(); c.font = this.$font.css(); c.textBaseline = 'alphabetic'; c.textAlign = 'left'; c.fillText(rt.$str(s), x, y); }
    drawChars(chars, off, len, x, y) { this.drawString(rt.$charsToStr(chars.slice(off, off + len)), x, y); }
    drawImage(img, x, y, a, b, c2, d) {
      const src = awt.$imageSource(img); if (!src) return true;
      if (typeof a === 'number' && typeof b === 'number') this.$ctx.drawImage(src, x, y, a, b); else this.$ctx.drawImage(src, x, y);
      return true;
    }
    draw(shape) { const c = this.$ctx; this.$strokeStyle(); c.beginPath(); shape.$path(c); c.stroke(); }
    fill(shape) { const c = this.$ctx; this.$fill(); c.beginPath(); shape.$path(c); c.fill(); }
    toString() { return 'java.awt.Graphics2D'; }
  }
  javaCls(Graphics, 'Graphics', 'java.awt'); awt.Graphics = Graphics;
  class Graphics2D extends Graphics { }
  javaCls(Graphics2D, 'Graphics2D', 'java.awt'); awt.Graphics2D = Graphics2D;
  class RenderingHints extends rt.JObject { }
  javaCls(RenderingHints, 'RenderingHints', 'java.awt'); awt.RenderingHints = RenderingHints;
  for (const k of ['KEY_ANTIALIASING', 'VALUE_ANTIALIAS_ON', 'VALUE_ANTIALIAS_OFF', 'KEY_TEXT_ANTIALIASING', 'VALUE_TEXT_ANTIALIAS_ON', 'KEY_RENDERING', 'VALUE_RENDER_QUALITY', 'KEY_STROKE_CONTROL', 'VALUE_STROKE_PURE']) RenderingHints[k] = k;

  // ------------------------------------------------------------ Toolkit
  class Toolkit extends rt.JObject {
    static getDefaultToolkit() { return Toolkit.$inst || (Toolkit.$inst = new Toolkit()); }
    getScreenSize() { const d = awt.host && awt.host.screenSize ? awt.host.screenSize() : { width: window.innerWidth, height: window.innerHeight }; return new Dimension(d.width, d.height); }
    getScreenResolution() { return 96; }
    beep() { try { const ac = new (window.AudioContext || window.webkitAudioContext)(); const o = ac.createOscillator(); const g = ac.createGain(); o.connect(g); g.connect(ac.destination); o.frequency.value = 800; g.gain.value = 0.1; o.start(); o.stop(ac.currentTime + 0.12); } catch (e) { } }
    sync() { }
  }
  javaCls(Toolkit, 'Toolkit', 'java.awt'); awt.Toolkit = Toolkit;

  // ------------------------------------------------------------ Host-Anbindung (wird von der IDE gesetzt)
  awt.host = null;
  /** Benutzercode aus Ereignissen/paint ausführen: über den Runner (Fehler mit Java-Zeilen), sonst direkt. */
  awt.dispatch = function (fn, label) {
    const host = awt.host;
    if (host && host.dispatch) return host.dispatch(fn, label);
    try { const r = fn(); if (rt.$isGen(r)) rt.$runSync(r); rt.$flushOut && rt.$flushOut(); } catch (e) { console.error(e); }
  };
  awt.reportError = function (e, where) { const host = awt.host; if (host && host.reportError) host.reportError(e, where); else console.error(e); };
})();
