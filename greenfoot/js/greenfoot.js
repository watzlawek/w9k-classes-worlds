/* W9K Worlds – greenfoot.Greenfoot, GreenfootSound, UserInfo und die Simulations-Steuerung */
(function () {
  'use strict';
  const rt = WG.rt;
  const gf = WG.gf;

  // ---------------- sounds ----------------
  gf.sounds = {
    map: new Map(), // filename -> src (data/blob url)
    clear() { this.map.clear(); },
    get(name) { name = String(name).replace(/\\/g, '/').replace(/^(\.\/)+/, '').replace(/^sounds\//i, '').replace(/^.*\//, ''); let s = this.map.get(name); if (!s) { const k = [...this.map.keys()].find(x => x.toLowerCase() === name.toLowerCase()); if (k) s = this.map.get(k); } return s || null; },
    active: new Set(),
    stopAll() { for (const a of this.active) { try { a.pause(); a.currentTime = 0; } catch (e) { } } this.active.clear(); },
  };
  class GreenfootSound extends rt.JObject {
    constructor(filename) {
      super();
      if (filename === null) throw new rt.NullPointerException('GreenfootSound(null)');
      const src = gf.sounds.get(filename);
      if (!src) throw new rt.IllegalArgumentException('Could not load sound: ' + filename + ' (die Datei muss im Ordner sounds/ des Szenarios liegen)');
      this.filename = filename; this.audio = new Audio(src); this.volume = 100; this.loop = false;
      this.audio.addEventListener('ended', () => { if (!this.loop) gf.sounds.active.delete(this.audio); });
    }
    $play() { gf.sounds.active.add(this.audio); const p = this.audio.play(); if (p && p.catch) p.catch(() => { }); }
    play() { this.loop = false; this.audio.loop = false; if (!this.audio.paused) this.audio.currentTime = 0; this.$play(); }
    playLoop() { this.loop = true; this.audio.loop = true; this.$play(); }
    stop() { this.audio.pause(); this.audio.currentTime = 0; gf.sounds.active.delete(this.audio); }
    pause() { this.audio.pause(); }
    isPlaying() { return !this.audio.paused && !this.audio.ended; }
    getVolume() { return this.volume; }
    setVolume(level) { if (level < 0 || level > 100) throw new rt.IllegalArgumentException('Volume must be between 0 and 100: ' + level); this.volume = level; this.audio.volume = level / 100; }
    toString() { return 'GreenfootSound: ' + this.filename + (this.isPlaying() ? ' (playing)' : ''); }
  }
  GreenfootSound.$javaName = 'GreenfootSound';
  gf.GreenfootSound = GreenfootSound;

  // ---------------- UserInfo (localStorage) ----------------
  class UserInfo extends rt.JObject {
    constructor(name) { super(); this.userName = name; this.ints = new Array(10).fill(0); this.strings = new Array(5).fill(''); this.score = 0; }
    static key() { return 'webgreenfoot.userinfo.' + (gf.scenarioId || 'default'); }
    static isStorageAvailable() { try { return !!window.localStorage; } catch (e) { return false; } }
    static getMyInfo() {
      if (!UserInfo.isStorageAvailable()) return null;
      try { const raw = localStorage.getItem(UserInfo.key()); const u = new UserInfo(gf.userName || 'Spieler'); if (raw) { const d = JSON.parse(raw); u.ints = d.ints; u.strings = d.strings; u.score = d.score; } return u; } catch (e) { return null; }
    }
    getUserName() { return this.userName; }
    getInt(i) { if (i < 0 || i >= 10) throw new rt.IndexOutOfBoundsException('UserInfo int index ' + i + ' (0-9 erlaubt)'); return this.ints[i]; }
    getString(i) { if (i < 0 || i >= 5) throw new rt.IndexOutOfBoundsException('UserInfo string index ' + i + ' (0-4 erlaubt)'); return this.strings[i]; }
    setInt(i, v) { if (i < 0 || i >= 10) throw new rt.IndexOutOfBoundsException('UserInfo int index ' + i); this.ints[i] = v | 0; }
    setString(i, v) { if (i < 0 || i >= 5) throw new rt.IndexOutOfBoundsException('UserInfo string index ' + i); if (v !== null && v.length > 50) throw new rt.IllegalArgumentException('UserInfo strings dürfen höchstens 50 Zeichen lang sein'); this.strings[i] = v; }
    getScore() { return this.score; } setScore(s) { this.score = s | 0; }
    getRank() { return 1; }
    store() { try { localStorage.setItem(UserInfo.key(), JSON.stringify({ ints: this.ints, strings: this.strings, score: this.score })); return true; } catch (e) { return false; } }
    static getTop(n) { const l = new rt.ArrayList(); const me = UserInfo.getMyInfo(); if (me && n > 0) l.a.push(me); return l; }
    static getNearby(n) { return UserInfo.getTop(n); }
    getUserImage() { const img = new gf.GreenfootImage(50, 50); img.setColor(new gf.Color(120, 160, 220)); img.fill(); return img; }
  }
  UserInfo.$javaName = 'UserInfo';
  gf.UserInfo = UserInfo;

  // ---------------- key names ----------------
  const KEYMAP = { ArrowUp: 'up', ArrowDown: 'down', ArrowLeft: 'left', ArrowRight: 'right', ' ': 'space', Enter: 'enter', Escape: 'escape', Backspace: 'backspace', Tab: 'tab', Shift: 'shift', Control: 'control', Alt: 'alt', Delete: 'delete', Home: 'home', End: 'end', PageUp: 'page_up', PageDown: 'page_down', Insert: 'insert', CapsLock: 'caps_lock', Meta: 'meta' };
  gf.keyName = function (ev) {
    if (KEYMAP[ev.key]) return KEYMAP[ev.key];
    if (/^F\d{1,2}$/.test(ev.key)) return ev.key;
    if (ev.key.length === 1) return ev.key.toLowerCase();
    return ev.key.toLowerCase();
  };

  // ---------------- simulation ----------------
  const MAX_SPEED = 100;
  function calcDelayMs(speed) {
    const raw = MAX_SPEED - speed;
    const min = 30 * 1000, max = 10000 * 1000 * 1000; // ns
    const a = Math.pow(max / min, 1 / (MAX_SPEED - 1));
    if (raw <= 0) return 0;
    return Math.pow(a, raw - 1) * min / 1e6;
  }

  class Simulation extends WG.Runner {
    constructor() {
      super();
      this.world = null; this.pendingWorld = undefined; this.running = false; this.gen = null; this.resumeVal = undefined;
      this.speed = 50; this.delayMs = calcDelayMs(50); this.nextTime = 0; this.stopAfterCycle = false; this.waitingAsk = false; this.invokeMode = null;
      this.keys = new Set(); this.lastKey = null; this.pendingEvents = []; this.cycleEvents = []; this.lastMouse = null;
      this.dirty = true; this.rafId = 0; this.cycles = 0;
      this.onError = () => { }; this.onStateChange = () => { }; this.onRepaint = () => { }; this.onAsk = async () => ''; this.onWorldChanged = () => { }; this.onInvokeResult = () => { };
      this.lineMap = null; this.lineOffset = 0;
      this.frame = this.frame.bind(this);
    }
    requestRepaint() { this.dirty = true; if (!this.running) this.scheduleFrame(); }
    scheduleFrame() { if (!this.rafId) this.rafId = requestAnimationFrame(this.frame); }
    worldInitialising(w) { if (!this.world || this.world !== w) { if (this.running && this.gen) this.pendingWorld = w; else this.setWorld(w); } }
    setWorld(w) {
      if (this.running && this.gen && w !== this.world) { this.pendingWorld = w; return; }
      this.world = w; this.gen = null; this.pendingWorld = undefined; this.dirty = true; this.onWorldChanged(w); this.scheduleFrame();
    }
    setSpeed(s) { s = Math.max(1, Math.min(100, s | 0)); if (s !== this.speed) { this.speed = s; this.delayMs = calcDelayMs(s); this.onStateChange(); } }
    getSpeed() { return this.speed; }

    start() {
      if (this.running || !this.world) return;
      rt.$resetHang();
      this.running = true; this.stopAfterCycle = false; this.nextTime = 0;
      try { const r = this.world.started(); if (rt.$isGen(r)) rt.$runSync(r); } catch (e) { this.handleError(e); return; }
      this.onStateChange(); this.scheduleFrame();
    }
    act() {
      if (this.running || !this.world) return;
      rt.$resetHang();
      this.running = true; this.stopAfterCycle = true; this.nextTime = 0;
      try { const r = this.world.started(); if (rt.$isGen(r)) rt.$runSync(r); } catch (e) { this.handleError(e); return; }
      this.onStateChange(); this.scheduleFrame();
    }
    pause(silent) {
      if (!this.running) return;
      this.running = false; this.stopAfterCycle = false;
      if (this.invokeMode) { this.invokeMode = null; }
      else if (this.world) { try { const r = this.world.stopped(); if (rt.$isGen(r)) rt.$runSync(r); } catch (e) { if (!silent) this.handleError(e); } }
      this.dirty = true; this.onStateChange(); this.scheduleFrame();
    }
    stop() { this.pause(); }
    discard() { this.running = false; this.gen = null; this.invokeMode = null; this.waitingAsk = false; this.blocked = null; this.resumeThrow = null; if (rt.$sched) rt.$sched.killAll(); this.pendingEvents = []; this.cycleEvents = []; this.keys.clear(); gf.sounds.stopAll(); this.onStateChange(); }

    // invoke a user method interactively (context menu)
    invoke(fn, label) {
      if (this.running) return;
      rt.$resetHang();
      let r;
      try { r = fn(); } catch (e) { this.handleError(e); return; }
      if (rt.$isGen(r)) {
        this.invokeMode = { label }; this.gen = r; this.running = true; this.stopAfterCycle = true; this.nextTime = 0; this.onStateChange(); this.scheduleFrame();
      } else { this.onInvokeResult(label, r); this.requestRepaint(); }
    }
    runHookSync(g) { return rt.$runSync(g); }

    *cycle() {
      const w = this.world;
      this.cycleEvents = this.pendingEvents; this.pendingEvents = [];
      const r = w.act(); if (rt.$isGen(r)) yield* r;
      for (const a of w.$actList()) {
        if (a.$world !== w) continue;
        if (a.$sleeping > 0) { a.$sleeping--; continue; }
        const ar = a.act(); if (rt.$isGen(ar)) yield* ar;
        if (this.pendingWorld !== undefined && this.pendingWorld !== w) break;
      }
    }
    step(now) {
      if (!this.gen) { if (!this.world) { this.pause(); return 'done'; } this.gen = this.cycle(); }
      let r;
      if (!this.mainReady()) return 'blocked';
      try { r = this.genNext(this.gen); }
      catch (e) { this.gen = null; this.handleError(e); return 'error'; }
      if (r.done) {
        if (this.invokeMode) { const im = this.invokeMode; this.gen = null; this.running = false; this.invokeMode = null; this.dirty = true; this.onInvokeResult(im.label, r.value); this.onStateChange(); return 'done'; }
        this.gen = null; this.cycles++; this.dirty = true;
        if (this.pendingWorld !== undefined) { const nw = this.pendingWorld; this.pendingWorld = undefined; this.world = nw; this.onWorldChanged(nw); }
        rt.$flushOut();
        return 'done';
      }
      const y = r.value;
      if (y === rt.$PREEMPT) return 'preempt';
      if (rt.Block && y instanceof rt.Block) { this.blocked = y; return 'blocked'; }
      if (y && y.sleep !== undefined) { this.dirty = true; this.nextTime = now + Math.max(0, +y.sleep || 0); return 'delay'; }
      if (y && y.delay !== undefined) { this.dirty = true; this.nextTime = now + Math.max(this.delayMs * Math.max(0, y.delay), 16); return 'delay'; }
      if (y && y.ask !== undefined) {
        this.waitingAsk = true; this.dirty = true;
        Promise.resolve(this.onAsk(rt.$str(y.ask))).then(ans => { this.waitingAsk = false; this.resumeVal = ans === null || ans === undefined ? '' : String(ans); this.scheduleFrame(); });
        return 'ask';
      }
      return 'yield';
    }
    frame() {
      this.rafId = 0;
      if (this.running && !this.waitingAsk) {
        const start = performance.now();
        let now = start;
        const budget = start + 12;
        let guard = 0;
        while (this.running && !this.waitingAsk && now >= this.nextTime) {
          const res = this.step(now);
          now = performance.now();
          if (res === 'done') {
            this.nextTime = now + this.delayMs;
            if (this.stopAfterCycle) { this.pause(); break; }
          } else if (res === 'delay' || res === 'ask' || res === 'error') break;
          else if (res === 'blocked') { this.pumpThreads(Math.max(1, budget - now)); now = performance.now(); if (!this.mainReady()) break; continue; }
          else if (res === 'preempt') { this.pumpThreads(rt.SLICE_MS || 4); now = performance.now(); }
          if (now > budget || ++guard > 100000) break;
        }
      }
      if (this.dirty) { this.dirty = false; this.onRepaint(); }
      if (this.running) this.scheduleFrame();
    }

    // ---- input ----
    keyDown(ev) { const n = gf.keyName(ev); this.keys.add(n); }
    keyUp(ev) { const n = gf.keyName(ev); this.keys.delete(n); this.lastKey = n; }
    clearKeys() { this.keys.clear(); }
    mouseEvent(type, x, y, button, actor, clickCount) {
      const ev = { type, x, y, button, actor, clickCount };
      this.pendingEvents.push(ev); this.lastMouse = ev;
      if (this.pendingEvents.length > 500) this.pendingEvents.splice(0, this.pendingEvents.length - 500);
    }
    mouseQuery(type, obj) {
      for (let i = this.cycleEvents.length - 1; i >= 0; i--) {
        const ev = this.cycleEvents[i];
        if (ev.type !== type) continue;
        if (obj === null || obj === undefined) return true;
        if (obj instanceof gf.World) { if (ev.actor === null) return true; continue; }
        if (ev.actor === obj) return true;
      }
      return false;
    }
    getMouseInfo() {
      const ev = this.cycleEvents.length ? this.cycleEvents[this.cycleEvents.length - 1] : null;
      if (!ev) return null;
      return new gf.MouseInfo(ev.x, ev.y, ev.actor, ev.button, ev.clickCount);
    }
  }
  gf.Simulation = Simulation;

  // ---------------- Greenfoot static class ----------------
  const Greenfoot = {
    $javaName: 'Greenfoot',
    $sim: new Simulation(),
    setWorld(w) { if (w === null) throw new rt.NullPointerException('Greenfoot.setWorld(null)'); if (!(w instanceof gf.World)) throw new rt.IllegalArgumentException('setWorld erwartet eine World'); Greenfoot.$sim.setWorld(w); },
    getKey() { const k = Greenfoot.$sim.lastKey; Greenfoot.$sim.lastKey = null; return k; },
    isKeyDown(name) { if (name === null) throw new rt.NullPointerException('isKeyDown(null)'); return Greenfoot.$sim.keys.has(String(name).toLowerCase()) || Greenfoot.$sim.keys.has(String(name)); },
    delay(n) { /* handled by the compiler (generator yield) */ },
    setSpeed(s) { Greenfoot.$sim.setSpeed(s); },
    stop() { const s = Greenfoot.$sim; if (s.running) s.stopAfterCycle = true; s.requestRepaint(); },
    start() { const s = Greenfoot.$sim; if (!s.running) setTimeout(() => s.start(), 0); else s.stopAfterCycle = false; },
    getRandomNumber(limit) { if (limit <= 0) throw new rt.IllegalArgumentException('bound must be positive: ' + limit); return Math.floor(Math.random() * limit); },
    playSound(file) { const s = new GreenfootSound(file); s.play(); },
    mousePressed(obj) { return Greenfoot.$sim.mouseQuery('pressed', obj); },
    mouseClicked(obj) { return Greenfoot.$sim.mouseQuery('clicked', obj); },
    mouseDragged(obj) { return Greenfoot.$sim.mouseQuery('dragged', obj); },
    mouseDragEnded(obj) { return Greenfoot.$sim.mouseQuery('dragEnded', obj); },
    mouseMoved(obj) { return Greenfoot.$sim.mouseQuery('moved', obj); },
    getMouseInfo() { return Greenfoot.$sim.getMouseInfo(); },
    getMicLevel() { return 0; },
    ask(prompt) { return rt.$syncInput(rt.$str(prompt)); },
    toString() { return 'class greenfoot.Greenfoot'; },
  };
  gf.Greenfoot = Greenfoot;
})();
