/* W9K Worlds – greenfoot.Actor, greenfoot.World, greenfoot.MouseInfo */
(function () {
  'use strict';
  const rt = WG.rt;
  const gf = WG.gf;

  let seq = 0;

  // class image lookup walking the JS prototype chain (user class -> super ...)
  gf.classImageFor = function (ctor) {
    let c = ctor;
    while (c && c !== Function.prototype) {
      const name = c.$javaName;
      if (name) {
        const file = gf.images.classImages.get(name);
        if (file) { const e = gf.images.get(file); if (e) return gf.GreenfootImage.fromEntry(e); }
      }
      c = Object.getPrototypeOf(c);
    }
    return null;
  };

  class Actor extends rt.JObject {
    constructor() {
      super();
      this.$x = 0; this.$y = 0; this.$rotation = 0; this.$world = null; this.$image = null; this.$seq = seq++; this.$sleeping = 0;
      this.$bounds = null;
      let img = gf.classImageFor(this.constructor);
      if (!img && gf.images.defaultActor) img = gf.GreenfootImage.fromEntry(gf.images.defaultActor);
      if (img) this.setImage(img);
    }
    act() { }
    $failIfNotInWorld(what) { if (this.$world === null) throw new rt.IllegalStateException('Actor not in world. An attempt was made to access the actor\'s ' + (what || 'location') + ', but the actor is not in a world (ggf. erst in addedToWorld() statt im Konstruktor darauf zugreifen).'); }
    getX() { this.$failIfNotInWorld(); return this.$x; }
    getY() { this.$failIfNotInWorld(); return this.$y; }
    getRotation() { return this.$rotation; }
    setRotation(r) {
      r = r | 0;
      if (r >= 360) r = r < 720 ? r - 360 : r % 360;
      else if (r < 0) r = r >= -360 ? r + 360 : 360 + (r % 360);
      if (r === 360) r = 0;
      if (this.$rotation !== r) { this.$rotation = r; this.$bounds = null; }
    }
    turnTowards(x, y) { this.$failIfNotInWorld(); const a = Math.atan2(y - this.$y, x - this.$x); this.setRotation(rt.$toInt(a * 180 / Math.PI)); }
    isAtEdge() { this.$failIfNotInWorld(); return this.$x <= 0 || this.$y <= 0 || this.$x >= this.$world.getWidth() - 1 || this.$y >= this.$world.getHeight() - 1; }
    setLocation(x, y) {
      this.$failIfNotInWorld();
      x = x | 0; y = y | 0;
      if (this.$world.$bounded) { x = Math.max(0, Math.min(this.$world.$width - 1, x)); y = Math.max(0, Math.min(this.$world.$height - 1, y)); }
      if (x !== this.$x || y !== this.$y) { this.$x = x; this.$y = y; this.$bounds = null; }
    }
    move(distance) {
      const rad = this.$rotation * Math.PI / 180;
      const dx = Math.round(Math.cos(rad) * distance), dy = Math.round(Math.sin(rad) * distance);
      this.setLocation(this.$x + dx, this.$y + dy);
    }
    turn(amount) { this.setRotation(this.$rotation + amount); }
    sleepFor(n) { this.$sleeping = n; }
    getWorld() { return this.$world; }
    getWorldOfType(cls) { return this.$world; }
    addedToWorld(world) { }
    getImage() { return this.$image; }
    setImage(img) {
      if (typeof img === 'string') { img = new gf.GreenfootImage(img); }
      if (img === undefined) img = null;
      if (img !== null && !(img instanceof gf.GreenfootImage)) throw new rt.IllegalArgumentException('setImage erwartet ein GreenfootImage oder einen Dateinamen');
      this.$image = img; this.$bounds = null;
    }
    // ----- geometry (pixels) -----
    $cellSize() { return this.$world ? this.$world.$cellSize : 1; }
    $cx() { const cs = this.$cellSize(); return this.$x * cs + Math.floor(cs / 2); }
    $cy() { const cs = this.$cellSize(); return this.$y * cs + Math.floor(cs / 2); }
    $corners() {
      // rotated image rectangle corners in world pixels
      const w = this.$image ? this.$image.w : 0, h = this.$image ? this.$image.h : 0;
      const cx = this.$cx(), cy = this.$cy();
      const rad = this.$rotation * Math.PI / 180, c = Math.cos(rad), s = Math.sin(rad);
      const hw = w / 2, hh = h / 2;
      const pts = [[-hw, -hh], [hw, -hh], [hw, hh], [-hw, hh]];
      return pts.map(([x, y]) => [cx + x * c - y * s, cy + x * s + y * c]);
    }
    $getBounds() {
      if (this.$bounds) return this.$bounds;
      const w = this.$image ? this.$image.w : 0, h = this.$image ? this.$image.h : 0;
      let b;
      if (this.$rotation === 0 || !this.$image) { const cx = this.$cx(), cy = this.$cy(); b = { x: cx - w / 2, y: cy - h / 2, w, h, corners: null }; b.corners = [[b.x, b.y], [b.x + w, b.y], [b.x + w, b.y + h], [b.x, b.y + h]]; }
      else { const cs = this.$corners(); const xs = cs.map(p => p[0]), ys = cs.map(p => p[1]); const x0 = Math.min(...xs), y0 = Math.min(...ys); b = { x: x0, y: y0, w: Math.max(...xs) - x0, h: Math.max(...ys) - y0, corners: cs }; }
      this.$bounds = b; return b;
    }
    $containsPoint(px, py) {
      if (!this.$image) return false;
      const b = this.$getBounds();
      if (px < b.x || py < b.y || px > b.x + b.w || py > b.y + b.h) return false;
      if (this.$rotation === 0) return true;
      // rotate point into actor space
      const cx = this.$cx(), cy = this.$cy(); const rad = -this.$rotation * Math.PI / 180, c = Math.cos(rad), s = Math.sin(rad);
      const dx = px - cx, dy = py - cy; const lx = dx * c - dy * s, ly = dx * s + dy * c;
      return Math.abs(lx) <= this.$image.w / 2 && Math.abs(ly) <= this.$image.h / 2;
    }
    intersects(other) {
      if (other === null) throw new rt.NullPointerException('intersects(null)');
      if (!this.$image) { if (!other.$image) return this.$x === other.$x && this.$y === other.$y; return other.$containsPoint(this.$cx(), this.$cy()); }
      if (!other.$image) return this.$containsPoint(other.$cx(), other.$cy());
      const a = this.$getBounds(), b = other.$getBounds();
      if (a.x >= b.x + b.w || b.x >= a.x + a.w || a.y >= b.y + b.h || b.y >= a.y + a.h) return false;
      if (this.$rotation === 0 && other.$rotation === 0) return true;
      return !sepAxis(a.corners, b.corners) && !sepAxis(b.corners, a.corners);
    }
    getNeighbours(distance, diagonal, cls) { this.$failIfNotInWorld(); return this.$world.$getNeighbours(this, distance, diagonal, cls); }
    getObjectsAtOffset(dx, dy, cls) { this.$failIfNotInWorld(); return this.$world.getObjectsAt(this.$x + dx, this.$y + dy, cls); }
    getOneObjectAtOffset(dx, dy, cls) { this.$failIfNotInWorld(); return this.$world.$getOneObjectAt(this, this.$x + dx, this.$y + dy, cls); }
    getObjectsInRange(radius, cls) { this.$failIfNotInWorld(); const l = this.$world.$getObjectsInRange(this.$x, this.$y, radius, cls); l.removeObj(this); return l; }
    getIntersectingObjects(cls) { this.$failIfNotInWorld(); const l = this.$world.$getIntersectingObjects(this, cls); l.removeObj(this); return l; }
    getOneIntersectingObject(cls) { this.$failIfNotInWorld(); return this.$world.$getOneIntersectingObject(this, cls); }
    isTouching(cls) { this.$failIfNotInWorld(); return this.getOneIntersectingObject(cls) !== null; }
    removeTouching(cls) { this.$failIfNotInWorld(); const a = this.getOneIntersectingObject(cls); if (a !== null) this.$world.removeObject(a); }
    toString() { return rt.$className(this.constructor) + '@' + rt.$hashCode(this).toString(16); }
  }
  Actor.$javaName = 'Actor'; Actor.$abstract = true;
  gf.Actor = Actor;

  // separating axis test: is there an edge of polygon A such that all points of B lie outside?
  function sepAxis(pa, pb) {
    for (let i = 0; i < 4; i++) {
      const [x1, y1] = pa[i], [x2, y2] = pa[(i + 1) % 4];
      const nx = y2 - y1, ny = -(x2 - x1);
      let allOutside = true;
      for (const [px, py] of pb) { if ((px - x1) * nx + (py - y1) * ny <= 0) { allOutside = false; break; } }
      if (allOutside) return true;
    }
    return false;
  }
  gf.matchesClass = function (actor, cls) {
    if (cls === null || cls === undefined) return true;
    return rt.$isInstance(cls, actor);
  };

  class World extends rt.JObject {
    constructor(w, h, cellSize, bounded) {
      super();
      if (typeof w !== 'number' || typeof h !== 'number' || typeof cellSize !== 'number') throw new rt.IllegalArgumentException('World(width, height, cellSize) erwartet drei ganze Zahlen');
      if (w <= 0 || h <= 0 || cellSize <= 0) throw new rt.IllegalArgumentException('World dimensions must be greater than 0: ' + w + 'x' + h + ', cellSize ' + cellSize);
      if (w * cellSize > 8000 || h * cellSize > 8000) throw new rt.IllegalArgumentException('Die Welt ist zu groß (' + (w * cellSize) + 'x' + (h * cellSize) + ' Pixel)');
      this.$width = w | 0; this.$height = h | 0; this.$cellSize = cellSize | 0; this.$bounded = bounded === undefined ? true : !!bounded;
      this.$objects = []; this.$actOrder = null; this.$paintOrder = null; this.$texts = new Map(); this.$background = null; this.$bgIsClassImage = true;
      const img = gf.classImageFor(this.constructor);
      if (img) this.setBackground(img);
      if (gf.Greenfoot.$sim) gf.Greenfoot.$sim.worldInitialising(this);
    }
    setBackground(image) {
      if (typeof image === 'string') image = new gf.GreenfootImage(image);
      if (image === null || image === undefined) { this.$background = null; return; }
      const ww = this.getWidthInPixels(), wh = this.getHeightInPixels();
      if (image.w < ww || image.h < wh) {
        const bg = new gf.GreenfootImage(ww, wh);
        bg.setColor(gf.Color.WHITE); bg.fill();
        for (let x = 0; x < ww; x += image.w) for (let y = 0; y < wh; y += image.h) bg.drawImage(image, x, y);
        this.$background = bg;
      } else this.$background = image;
    }
    getBackground() { if (!this.$background) { this.$background = new gf.GreenfootImage(this.getWidthInPixels(), this.getHeightInPixels()); this.$background.setColor(gf.Color.WHITE); this.$background.fill(); } return this.$background; }
    getColorAt(x, y) {
      this.$ensureInside(x, y);
      const cs = this.$cellSize; return this.getBackground().getColorAt(Math.min(x * cs + Math.floor(cs / 2), this.getWidthInPixels() - 1), Math.min(y * cs + Math.floor(cs / 2), this.getHeightInPixels() - 1));
    }
    $ensureInside(x, y) { if (x < 0 || y < 0 || x >= this.$width || y >= this.$height) throw new rt.IndexOutOfBoundsException('The location (' + x + ', ' + y + ') is outside the world bounds (' + this.$width + 'x' + this.$height + ')'); }
    getWidth() { return this.$width; } getHeight() { return this.$height; } getCellSize() { return this.$cellSize; }
    getWidthInPixels() { return this.$width * this.$cellSize; } getHeightInPixels() { return this.$height * this.$cellSize; }
    setPaintOrder(...classes) { if (classes.length === 1 && Array.isArray(classes[0])) classes = classes[0]; this.$paintOrder = classes.length ? classes : null; }
    setActOrder(...classes) { if (classes.length === 1 && Array.isArray(classes[0])) classes = classes[0]; this.$actOrder = classes.length ? classes : null; }
    addObject(actor, x, y) {
      if (actor === null || actor === undefined) throw new rt.NullPointerException('addObject(null, ...)');
      if (!(actor instanceof Actor)) throw new rt.IllegalArgumentException('addObject erwartet einen Actor, nicht ' + rt.$className(rt.$getClass(actor)));
      if (actor.$world !== null) { if (actor.$world === this) return; actor.$world.removeObject(actor); }
      x = x | 0; y = y | 0;
      if (this.$bounded) { x = Math.max(0, Math.min(this.$width - 1, x)); y = Math.max(0, Math.min(this.$height - 1, y)); }
      actor.$x = x; actor.$y = y; actor.$bounds = null; actor.$world = this;
      this.$objects.push(actor);
      this.$order = null;
      const r = actor.addedToWorld(this);
      if (rt.$isGen(r)) gf.Greenfoot.$sim.runHookSync(r);
    }
    removeObject(actor) {
      if (actor === null || actor === undefined || actor.$world !== this) return;
      const i = this.$objects.indexOf(actor);
      if (i >= 0) this.$objects.splice(i, 1);
      actor.$world = null; this.$order = null;
    }
    removeObjects(coll) { if (coll === null) throw new rt.NullPointerException('removeObjects(null)'); for (const a of Array.from(coll)) this.removeObject(a); }
    getObjects(cls) { const l = new rt.ArrayList(); for (const a of this.$objects) if (gf.matchesClass(a, cls)) l.a.push(a); return l; }
    numberOfObjects() { return this.$objects.length; }
    repaint() { if (gf.Greenfoot.$sim) gf.Greenfoot.$sim.requestRepaint(); }
    act() { } started() { } stopped() { }
    getObjectsAt(x, y, cls) {
      const l = new rt.ArrayList(); const cs = this.$cellSize; const px = x * cs + Math.floor(cs / 2), py = y * cs + Math.floor(cs / 2);
      for (const a of this.$objects) { if (!gf.matchesClass(a, cls)) continue; if (a.$image ? a.$containsPoint(px, py) : (a.$x === x && a.$y === y)) l.a.push(a); }
      return l;
    }
    $getOneObjectAt(self, x, y, cls) { const cs = this.$cellSize; const px = x * cs + Math.floor(cs / 2), py = y * cs + Math.floor(cs / 2); for (const a of this.$objects) { if (a === self || !gf.matchesClass(a, cls)) continue; if (a.$image ? a.$containsPoint(px, py) : (a.$x === x && a.$y === y)) return a; } return null; }
    showText(text, x, y) {
      const key = x + ',' + y;
      if (text === null || text === undefined || text === '') this.$texts.delete(key); else this.$texts.set(key, { text: String(text), x, y });
    }
    // ----- collision helpers -----
    $getIntersectingObjects(actor, cls) { const l = new rt.ArrayList(); for (const a of this.$objects) if (a !== actor && gf.matchesClass(a, cls) && actor.intersects(a)) l.a.push(a); return l; }
    $getOneIntersectingObject(actor, cls) { for (const a of this.$objects) if (a !== actor && gf.matchesClass(a, cls) && actor.intersects(a)) return a; return null; }
    $getObjectsInRange(x, y, r, cls) {
      const cs = this.$cellSize; const px = x * cs + Math.floor(cs / 2), py = y * cs + Math.floor(cs / 2); const rp = r * cs;
      const l = new rt.ArrayList();
      for (const a of this.$objects) { if (!gf.matchesClass(a, cls)) continue; const dx = a.$cx() - px, dy = a.$cy() - py; if (Math.trunc(Math.sqrt(dx * dx + dy * dy)) <= rp) l.a.push(a); }
      return l;
    }
    $getNeighbours(actor, distance, diag, cls) {
      if (distance < 0) throw new rt.IllegalArgumentException('Distance must not be less than 0. It was: ' + distance);
      const l = new rt.ArrayList(); const x = actor.$x, y = actor.$y;
      for (const a of this.$objects) {
        if (a === actor || !gf.matchesClass(a, cls)) continue;
        if (a.$x === x && a.$y === y) continue;
        if (diag) { if (Math.abs(a.$x - x) <= distance && Math.abs(a.$y - y) <= distance) l.a.push(a); }
        else if (Math.abs(a.$x - x) + Math.abs(a.$y - y) <= distance) l.a.push(a);
      }
      return l;
    }
    // ordering
    $classRank(a, order) { if (!order) return 0; for (let i = 0; i < order.length; i++) if (gf.matchesClass(a, order[i])) return i; return order.length; }
    $paintList() {
      // later-added on top; with paint order: first class on top
      const list = this.$objects.slice();
      if (!this.$paintOrder) return list;
      const po = this.$paintOrder;
      return list.map((a, i) => [a, i]).sort((p, q) => { const ra = this.$classRank(p[0], po), rb = this.$classRank(q[0], po); if (ra !== rb) return rb - ra; return p[1] - q[1]; }).map(p => p[0]);
    }
    $actList() {
      const list = this.$objects.slice();
      if (!this.$actOrder) return list;
      const ao = this.$actOrder;
      return list.map((a, i) => [a, i]).sort((p, q) => { const ra = this.$classRank(p[0], ao), rb = this.$classRank(q[0], ao); if (ra !== rb) return ra - rb; return p[1] - q[1]; }).map(p => p[0]);
    }
    $actorAtPixel(px, py) { const list = this.$paintList(); for (let i = list.length - 1; i >= 0; i--) if (list[i].$containsPoint(px, py)) return list[i]; return null; }
    toString() { return rt.$className(this.constructor) + '@' + rt.$hashCode(this).toString(16); }
  }
  World.$javaName = 'World'; World.$abstract = true;
  gf.World = World;

  class MouseInfo extends rt.JObject {
    constructor(x, y, actor, button, clickCount) { super(); this.x = x; this.y = y; this.actor = actor; this.button = button; this.clickCount = clickCount; }
    getX() { return this.x; } getY() { return this.y; } getActor() { return this.actor; } getButton() { return this.button; } getClickCount() { return this.clickCount; }
    toString() { return 'MouseInfo. Actor: ' + rt.$str(this.actor) + '  Location: (' + this.x + ',' + this.y + ')  Button: ' + this.button + '  Click count: ' + this.clickCount; }
  }
  MouseInfo.$javaName = 'MouseInfo';
  gf.MouseInfo = MouseInfo;

  // ----- rendering -----
  gf.renderWorld = function (world, canvas) {
    const ww = world.getWidthInPixels(), wh = world.getHeightInPixels();
    if (canvas.width !== ww || canvas.height !== wh) { canvas.width = ww; canvas.height = wh; }
    const ctx = canvas.getContext('2d');
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalAlpha = 1;
    if (world.$background) ctx.drawImage(world.$background.canvas, 0, 0); else { ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, ww, wh); }
    for (const a of world.$paintList()) {
      const img = a.$image; if (!img) continue;
      const cx = a.$cx(), cy = a.$cy();
      ctx.globalAlpha = img.alpha / 255;
      if (a.$rotation === 0) ctx.drawImage(img.canvas, Math.round(cx - img.w / 2), Math.round(cy - img.h / 2));
      else { ctx.save(); ctx.translate(cx, cy); ctx.rotate(a.$rotation * Math.PI / 180); ctx.drawImage(img.canvas, -img.w / 2, -img.h / 2); ctx.restore(); }
    }
    ctx.globalAlpha = 1;
    if (world.$texts.size) {
      const cs = world.$cellSize;
      ctx.font = 'bold 25px Helvetica, Arial, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.lineJoin = 'round';
      for (const t of world.$texts.values()) {
        const px = t.x * cs + cs / 2, py = t.y * cs + cs / 2;
        ctx.lineWidth = 4; ctx.strokeStyle = 'rgba(0,0,0,0.8)'; ctx.strokeText(t.text, px, py);
        ctx.fillStyle = '#fff'; ctx.fillText(t.text, px, py);
      }
      ctx.textAlign = 'start'; ctx.textBaseline = 'alphabetic';
    }
  };
})();
