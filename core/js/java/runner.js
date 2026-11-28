/* W9K Worlds/W9K Classes – Runner: führt übersetzten Benutzercode aus (Generatoren für delay/ask),
 * bildet JS-Stacktraces auf Java-Quellzeilen ab. Die Greenfoot-Simulation erweitert diese Klasse. */
(function () {
  'use strict';
  window.WG = window.WG || {};
  const rt = WG.rt;

  class Runner {
    constructor() {
      this.running = false; this.gen = null; this.resumeVal = undefined; this.waitingAsk = false; this.invokeMode = null; this.nextTime = 0;
      this.lineMap = null; this.lineOffset = 2;
      this.onError = () => { }; this.onExit = () => { }; this.onStateChange = () => { }; this.onAsk = async () => ''; this.onInvokeResult = () => { }; this.onRepaint = () => { };
      this.rafId = 0;
      this.frame = this.frame.bind(this);
    }
    scheduleFrame() { if (!this.rafId) this.rafId = requestAnimationFrame(this.frame); }
    requestRepaint() { this.dirty = true; this.scheduleFrame(); }
    discard() { this.running = false; this.gen = null; this.invokeMode = null; this.waitingAsk = false; this.blocked = null; this.resumeThrow = null; if (rt.$sched) rt.$sched.killAll(); this.onStateChange(); }
    /** Hauptablauf wartet (join, wait, synchronized, später readLine …)? true = darf weiterlaufen */
    mainReady() {
      const b = this.blocked; if (!b) return true;
      const me = rt.$mainThread;
      if (b.interruptible && me && me.$interrupted) { me.$interrupted = false; this.blocked = null; this.resumeThrow = new rt.InterruptedException(); return true; }
      let ok; try { ok = b.test(); } catch (e) { ok = true; }
      if (!ok) return false;
      this.blocked = null; rt.$cur = me;
      try { this.resumeVal = b.get ? b.get() : undefined; } catch (e) { this.resumeThrow = e; }
      return true;
    }
    /** einen Schritt des Generators als Thread „main“ ausführen */
    genNext(gen) {
      if (rt.$mainThread) { rt.$cur = rt.$mainThread; rt.$sliceEnd = performance.now() + (rt.SLICE_MS || 4); }
      const rv = this.resumeVal; this.resumeVal = undefined;
      const th = this.resumeThrow; this.resumeThrow = null;
      return th ? gen.throw(th) : gen.next(rv);
    }
    /** andere Threads kurz laufen lassen (nach einer Unterbrechung des Hauptablaufs) */
    pumpThreads(ms) { if (rt.$sched && rt.$sched.active()) { rt.$sched.pump(performance.now() + ms); if (rt.$mainThread) rt.$cur = rt.$mainThread; } }
    stop() { this.discard(); }

    /** Interaktiver Aufruf (Kontextmenü, Code Pad, main()). fn liefert Wert oder Generator. */
    invoke(fn, label) {
      if (this.running) return;
      rt.$resetHang();
      let r;
      try { r = fn(); } catch (e) { this.handleError(e); return; }
      rt.$flushOut();
      if (rt.$isGen(r)) {
        this.invokeMode = { label }; this.gen = r; this.running = true; this.stopAfterCycle = true; this.nextTime = 0; this.onStateChange(); this.scheduleFrame();
      } else { this.onInvokeResult(label, r); this.requestRepaint(); }
    }
    /** Ein Schritt des aktuellen Generators; Rückgabe: 'done' | 'delay' | 'ask' | 'error' | 'yield' */
    step(now) {
      if (!this.gen) return 'done';
      let r;
      if (!this.mainReady()) return 'blocked';
      try { r = this.genNext(this.gen); }
      catch (e) { this.gen = null; this.handleError(e); return 'error'; }
      if (r.done) {
        const im = this.invokeMode; this.gen = null; this.running = false; this.invokeMode = null; this.dirty = true;
        rt.$flushOut();
        if (im) this.onInvokeResult(im.label, r.value);
        this.onStateChange();
        return 'done';
      }
      const y = r.value;
      if (y === rt.$PREEMPT) return 'preempt';
      if (rt.Block && y instanceof rt.Block) { this.blocked = y; return 'blocked'; }
      if (y && y.sleep !== undefined) {
        // Thread.sleep: Zeit fortlaufend ab dem geplanten Zeitpunkt zählen (nicht ab Bildwechsel), damit z. B. 300 × sleep(10)
        // wie in Java ca. 3 s dauert; mehrere kurze Pausen können in einen Bildwechsel fallen.
        const base = this.sleepEnd && now - this.sleepEnd < 100 ? this.sleepEnd : now;
        this.nextTime = this.sleepEnd = base + Math.max(0, +y.sleep || 0); this.dirty = true; return 'sleep';
      }
      if (y && y.delay !== undefined) { this.dirty = true; this.nextTime = now + Math.max((this.delayMs || 16) * Math.max(0, y.delay), 16); return 'delay'; }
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
        const start = performance.now(); let now = start; const budget = start + 12; let guard = 0;
        while (this.running && !this.waitingAsk && now >= this.nextTime) {
          const res = this.step(now); now = performance.now();
          if (res === 'done' || res === 'delay' || res === 'ask' || res === 'error') break;
          if (res === 'blocked') { this.pumpThreads(Math.max(1, budget - now)); now = performance.now(); if (!this.mainReady()) break; continue; }
          if (res === 'preempt') { this.pumpThreads(rt.SLICE_MS || 4); now = performance.now(); }
          if (res === 'sleep' && now < this.nextTime) break;
          if (now > budget || ++guard > 100000) break;
        }
      }
      if (this.dirty) { this.dirty = false; this.onRepaint(); }
      if (this.running) this.scheduleFrame();
    }

    // ---- Fehler ----
    handleError(e) {
      if (e && e.$wgControl === 'exit') { this.running = false; this.gen = null; this.invokeMode = null; this.onStateChange(); this.onExit(); return; }
      const je = rt.$wrap(e);
      const loc = this.mapStack(e && e.$jsError ? e.$jsError : e);
      this.running = false; this.gen = null; this.invokeMode = null; this.dirty = true;
      rt.$flushOut();
      this.onStateChange();
      this.onError(je, loc);
      this.scheduleFrame();
    }
    mapStack(e) {
      const frames = [];
      if (!e || !e.stack || !this.lineMap) return frames;
      for (const line of String(e.stack).split('\n')) {
        if (!/webgreenfoot-user\.js|<anonymous>|Function/.test(line)) continue;
        const m = /(\d+):(\d+)\)?\s*$/.exec(line.trim());
        if (!m) continue;
        const jsLine = parseInt(m[1]) - this.lineOffset;
        const entry = this.lineMap[jsLine];
        const fn = (/at\s+([\w$.<>*]+)\s/.exec(line) || /^([\w$.<>*]+)@/.exec(line.trim()) || [])[1] || '';
        if (entry) frames.push({ file: entry.file, line: entry.line, fn: fn.replace(/^(eval|Object\.eval)$/, '').replace(/^\*?/, '').replace(/\.\$c_[\w$]+?_\d+$/, ' (Konstruktor)').replace(/^Function\./, '') });
      }
      return frames;
    }
  }
  WG.Runner = Runner;

  /** Übersetzten Code laden; liefert {mod, lineOffset} oder wirft. */
  WG.loadCompiled = function (res, gf) {
    const fn = new Function('rt', 'gf', res.js + '\n//# sourceURL=webgreenfoot-user.js');
    const mod = fn(rt, gf || WG.gf || {});
    let lineOffset = 2;
    try { const f = new Function('rt', 'gf', 'throw new Error("probe");\n//# sourceURL=webgreenfoot-probe.js'); f(rt, gf); } catch (e) { const m = /probe\.js:(\d+):/.exec(e.stack || '') || /:(\d+):\d+\)?\s*$/m.exec((e.stack || '').split('\n').find(l => /probe/.test(l)) || ''); if (m) lineOffset = parseInt(m[1]); }
    return { mod, lineOffset };
  };
})();
