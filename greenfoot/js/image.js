/* W9K Worlds – greenfoot.Color, greenfoot.Font, greenfoot.GreenfootImage (Canvas-basiert) */
(function () {
  'use strict';
  window.WG = window.WG || {};
  const rt = WG.rt;
  const gf = WG.gf = WG.gf || {};

  // ---------- image registry (project images, preloaded by the IDE) ----------
  gf.images = {
    map: new Map(), // filename -> {img, w, h}
    classImages: new Map(), // className -> filename
    defaultActor: null, // {img,w,h}
    clear() { this.map.clear(); this.classImages.clear(); },
    norm(name) { return String(name).replace(/\\/g, '/').replace(/^(\.\/)+/, '').replace(/^images\//i, '').replace(/^.*\//, ''); },
    get(name) { if (!name) return null; name = this.norm(name); let e = this.map.get(name); if (!e) { const k = [...this.map.keys()].find(x => x.toLowerCase() === name.toLowerCase()); if (k) e = this.map.get(k); } return e || null; },
    async load(name, src) {
      const img = new Image();
      await new Promise((res, rej) => { img.onload = () => res(); img.onerror = () => rej(new Error('Bild konnte nicht geladen werden: ' + name)); img.src = src; });
      try { if (img.decode) await img.decode(); } catch (e) { /* ignore */ }
      const e = { img, w: img.naturalWidth || img.width, h: img.naturalHeight || img.height, src };
      this.map.set(name, e);
      return e;
    },
  };

  // greenfoot.Color / greenfoot.Font = gemeinsame AWT-Implementierung (core/js/awt/awt.js)
  const Color = WG.awt.Color, Font = WG.awt.Font;
  gf.Color = Color; gf.Font = Font;

  function mkCanvas(w, h) {
    const c = document.createElement('canvas'); c.width = Math.max(1, w | 0); c.height = Math.max(1, h | 0); return c;
  }

  class GreenfootImage extends rt.JObject {
    constructor(a, b, c, d, e) {
      super();
      this.color = Color.BLACK; this.font = new Font(12); this.alpha = 255;
      if (a instanceof GreenfootImage) { // copy
        this.canvas = mkCanvas(a.getWidth(), a.getHeight()); this.ctx = this.canvas.getContext('2d', { willReadFrequently: true }); this.ctx.drawImage(a.canvas, 0, 0);
        this.color = a.color; this.font = a.font; this.alpha = a.alpha; this.w = a.w; this.h = a.h;
      } else if (typeof a === 'string' && typeof b === 'number') { // text image
        this.initText(a, b, c, d, e);
      } else if (typeof a === 'string') { // filename
        const entry = gf.images.get(a);
        if (!entry) throw new rt.IllegalArgumentException('Could not load image from: ' + a + ' (die Datei muss im Ordner images/ des Szenarios liegen)');
        this.canvas = mkCanvas(entry.w, entry.h); this.ctx = this.canvas.getContext('2d', { willReadFrequently: true }); this.ctx.drawImage(entry.img, 0, 0); this.w = entry.w; this.h = entry.h;
        this.filename = a;
      } else if (typeof a === 'number' && typeof b === 'number') {
        if (a <= 0 || b <= 0) throw new rt.IllegalArgumentException('Width (' + a + ') and height (' + b + ') must be greater than 0');
        this.canvas = mkCanvas(a, b); this.ctx = this.canvas.getContext('2d', { willReadFrequently: true }); this.w = a | 0; this.h = b | 0;
      } else if (a && a.img) { // internal: from registry entry
        this.canvas = mkCanvas(a.w, a.h); this.ctx = this.canvas.getContext('2d', { willReadFrequently: true }); this.ctx.drawImage(a.img, 0, 0); this.w = a.w; this.h = a.h;
      } else throw new rt.IllegalArgumentException('Ungültige Argumente für GreenfootImage');
      this.ctx.imageSmoothingEnabled = true;
    }
    static fromEntry(e) { return new GreenfootImage(e); }
    initText(text, size, fg, bg, outline) {
      if (text === null) text = 'null';
      const lines = String(text).split('\n');
      const font = new Font(true, false, size);
      const meas = document.createElement('canvas').getContext('2d'); meas.font = font.css();
      let w = 1; for (const l of lines) w = Math.max(w, Math.ceil(meas.measureText(l).width));
      const lineH = Math.ceil(size * 1.25);
      const h = Math.max(1, lineH * lines.length);
      this.canvas = mkCanvas(w + 2, h + 2); this.ctx = this.canvas.getContext('2d', { willReadFrequently: true }); this.w = w + 2; this.h = h + 2;
      if (bg && bg.a > 0) { this.ctx.fillStyle = bg.css(); this.ctx.fillRect(0, 0, this.w, this.h); }
      this.ctx.font = font.css(); this.ctx.textBaseline = 'alphabetic';
      lines.forEach((l, i) => {
        const x = Math.floor((this.w - meas.measureText(l).width) / 2);
        const y = Math.round(lineH * (i + 1) - size * 0.25);
        if (outline && outline.a > 0) { this.ctx.lineWidth = Math.max(1, size / 12); this.ctx.strokeStyle = outline.css(); this.ctx.lineJoin = 'round'; this.ctx.strokeText(l, x, y); }
        this.ctx.fillStyle = (fg || Color.BLACK).css(); this.ctx.fillText(l, x, y);
      });
      this.font = font;
    }
    getCanvas() { return this.canvas; }
    getWidth() { return this.w; }
    getHeight() { return this.h; }
    rotate(degrees) {
      const c = mkCanvas(this.w, this.h); const x = c.getContext('2d', { willReadFrequently: true });
      x.translate(this.w / 2, this.h / 2); x.rotate(degrees * Math.PI / 180); x.drawImage(this.canvas, -this.w / 2, -this.h / 2);
      this.canvas = c; this.ctx = x; this.ctx.setTransform(1, 0, 0, 1, 0, 0);
    }
    scale(width, height) {
      if (width <= 0 || height <= 0) throw new rt.IllegalArgumentException('Width (' + width + ') and height (' + height + ') must be greater than 0');
      if (width === this.w && height === this.h) return;
      const c = mkCanvas(width, height); const x = c.getContext('2d', { willReadFrequently: true });
      x.imageSmoothingEnabled = true; x.drawImage(this.canvas, 0, 0, this.w, this.h, 0, 0, width, height);
      this.canvas = c; this.ctx = x; this.w = width | 0; this.h = height | 0;
    }
    mirrorVertically() { const c = mkCanvas(this.w, this.h); const x = c.getContext('2d', { willReadFrequently: true }); x.translate(0, this.h); x.scale(1, -1); x.drawImage(this.canvas, 0, 0); x.setTransform(1, 0, 0, 1, 0, 0); this.canvas = c; this.ctx = x; }
    mirrorHorizontally() { const c = mkCanvas(this.w, this.h); const x = c.getContext('2d', { willReadFrequently: true }); x.translate(this.w, 0); x.scale(-1, 1); x.drawImage(this.canvas, 0, 0); x.setTransform(1, 0, 0, 1, 0, 0); this.canvas = c; this.ctx = x; }
    fill() { this.ctx.fillStyle = this.color.css(); this.ctx.fillRect(0, 0, this.w, this.h); }
    clear() { this.ctx.clearRect(0, 0, this.w, this.h); }
    drawImage(image, x, y) {
      if (image === null) throw new rt.NullPointerException('drawImage: Bild ist null');
      if (image.alpha < 255) { this.ctx.globalAlpha = image.alpha / 255; this.ctx.drawImage(image.canvas, x, y); this.ctx.globalAlpha = 1; }
      else this.ctx.drawImage(image.canvas, x, y);
    }
    setFont(f) { if (f === null) throw new rt.NullPointerException(); this.font = f; }
    getFont() { return this.font; }
    setColor(c) { if (c === null) throw new rt.NullPointerException('setColor(null)'); this.color = c; }
    getColor() { return this.color; }
    getColorAt(x, y) {
      if (x < 0 || y < 0 || x >= this.w || y >= this.h) throw new rt.IndexOutOfBoundsException('The pixel location (' + x + ', ' + y + ') is outside the image bounds (' + this.w + 'x' + this.h + ')');
      const d = this.ctx.getImageData(x, y, 1, 1).data;
      return new Color(d[0], d[1], d[2], d[3]);
    }
    setColorAt(x, y, color) {
      if (x < 0 || y < 0 || x >= this.w || y >= this.h) throw new rt.IndexOutOfBoundsException('The pixel location (' + x + ', ' + y + ') is outside the image bounds (' + this.w + 'x' + this.h + ')');
      const id = this.ctx.createImageData(1, 1); id.data[0] = color.r; id.data[1] = color.g; id.data[2] = color.b; id.data[3] = color.a; this.ctx.putImageData(id, x, y);
    }
    setTransparency(t) { if (t < 0 || t > 255) throw new rt.IllegalArgumentException('The transparency value has to be in the range 0 to 255. It was: ' + t); this.alpha = t; }
    getTransparency() { return this.alpha; }
    fillRect(x, y, w, h) { this.ctx.fillStyle = this.color.css(); this.ctx.fillRect(x, y, w, h); }
    drawRect(x, y, w, h) { this.ctx.strokeStyle = this.color.css(); this.ctx.lineWidth = 1; this.ctx.strokeRect(x + 0.5, y + 0.5, w, h); }
    drawString(s, x, y) { if (s === null) s = 'null'; this.ctx.font = this.font.css(); this.ctx.fillStyle = this.color.css(); this.ctx.textBaseline = 'alphabetic'; const lh = this.font.size * 1.2; String(s).split('\n').forEach((l, i) => this.ctx.fillText(l, x, y + i * lh)); }
    fillOval(x, y, w, h) { this.ctx.fillStyle = this.color.css(); this.ctx.beginPath(); this.ctx.ellipse(x + w / 2, y + h / 2, Math.max(0, w / 2), Math.max(0, h / 2), 0, 0, Math.PI * 2); this.ctx.fill(); }
    drawOval(x, y, w, h) { this.ctx.strokeStyle = this.color.css(); this.ctx.lineWidth = 1; this.ctx.beginPath(); this.ctx.ellipse(x + w / 2 + 0.5, y + h / 2 + 0.5, Math.max(0, w / 2), Math.max(0, h / 2), 0, 0, Math.PI * 2); this.ctx.stroke(); }
    poly(xs, ys, n) { if (xs === null || ys === null) throw new rt.NullPointerException(); if (n > xs.length || n > ys.length) throw new rt.ArrayIndexOutOfBoundsException('nPoints > array length'); this.ctx.beginPath(); for (let i = 0; i < n; i++) { if (i === 0) this.ctx.moveTo(xs[i] + 0.5, ys[i] + 0.5); else this.ctx.lineTo(xs[i] + 0.5, ys[i] + 0.5); } this.ctx.closePath(); }
    fillPolygon(xs, ys, n) { this.poly(xs, ys, n); this.ctx.fillStyle = this.color.css(); this.ctx.fill(); }
    drawPolygon(xs, ys, n) { this.poly(xs, ys, n); this.ctx.strokeStyle = this.color.css(); this.ctx.lineWidth = 1; this.ctx.stroke(); }
    drawLine(x1, y1, x2, y2) { this.ctx.strokeStyle = this.color.css(); this.ctx.lineWidth = 1; this.ctx.beginPath(); this.ctx.moveTo(x1 + 0.5, y1 + 0.5); this.ctx.lineTo(x2 + 0.5, y2 + 0.5); this.ctx.stroke(); }
    drawShape() { throw new rt.UnsupportedOperationException('drawShape(java.awt.Shape) wird in W9K Worlds nicht unterstützt'); }
    toString() { return 'Image file name: ' + (this.filename || 'null') + ' Image width: ' + this.w + ' Image height: ' + this.h; }
  }
  GreenfootImage.$javaName = 'GreenfootImage';
  gf.GreenfootImage = GreenfootImage;
})();
