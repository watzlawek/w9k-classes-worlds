/* W9K Worlds/W9K Classes – Threads im Browser (kooperativ).
 *
 * Java-Threads laufen hier nicht echt parallel, sondern abwechselnd im selben JavaScript-Thread:
 *  - Jeder gestartete Thread ist ein Generator (übersetzte run()-Methode). Der Scheduler (rt.$sched) führt die
 *    Generatoren reihum aus, jeweils bis zum nächsten Unterbrechungspunkt.
 *  - Unterbrechungspunkte: Schleifenköpfe im Thread-Modus (rt.$slice → rt.$PREEMPT nach SLICE_MS Rechenzeit),
 *    Thread.sleep ({sleep}), wartende Bibliotheksaufrufe (rt.Block: join, wait, synchronized, später readLine/accept).
 *  - Der Hauptablauf (Methodenaufruf über das Objektmenü, main, Greenfoot-act) läuft weiter im Runner; er ist der
 *    Thread „main“ und gibt bei rt.$PREEMPT den anderen Threads Rechenzeit (Runner.frame → rt.$sched.pump).
 * Der Compiler schaltet den Thread-Modus nur ein, wenn ein Projekt Threads startet – sonst bleibt alles wie bisher. */
(function () {
  'use strict';
  window.WG = window.WG || {};
  const rt = WG.rt;

  // ---------------------------------------------------------------- Unterbrechung und Warten
  rt.SLICE_MS = 4;
  rt.$PREEMPT = Object.freeze({ preempt: true });
  rt.$sliceEnd = 0;
  /** am Schleifenkopf: Zeitscheibe abgelaufen? (setzt den Endlosschleifen-Wächter zurück, weil der Browser frei bleibt) */
  rt.$slice = function () { if (performance.now() < rt.$sliceEnd) return false; rt.$T.last = 0; return true; };

  /** Wartebedingung: test() → bereit?; get() → Ergebnis beim Fortsetzen (darf werfen); interruptible: interrupt() weckt mit InterruptedException */
  class Block {
    constructor(test, get, label, interruptible) { this.test = test; this.get = get || null; this.label = label || 'Warten'; this.interruptible = !!interruptible; }
  }
  rt.Block = Block;
  rt.$block = (test, get, label, interruptible) => new Block(test, get, label, interruptible);
  /** im Generator: wartenden Aufruf ausführen – liefert den Wert, sobald die Bedingung erfüllt ist */
  rt.$await = function* (v) { if (v instanceof Block) return yield v; return v; };
  /** außerhalb eines Generators (Konstruktor, Lambda, Ereignisbehandlung): nur wenn die Bedingung schon erfüllt ist */
  rt.$awaitSync = function (v) {
    if (!(v instanceof Block)) return v;
    let ok = false; try { ok = v.test(); } catch (e) { ok = true; }
    if (ok) return v.get ? v.get() : undefined;
    throw new rt.IllegalStateException(`${v.label} ist an dieser Stelle nicht möglich (Konstruktor, Lambda, toString oder Ereignisbehandlung) – den Aufruf in eine normale Methode verlegen`);
  };

  // ---------------------------------------------------------------- Monitore (synchronized, wait/notify)
  const MON_OBJ = new WeakMap(), MON_PRIM = new Map();
  function mon(o) {
    if (o === null || o === undefined) throw new rt.NullPointerException('synchronized (null)');
    const store = (typeof o === 'object' || typeof o === 'function') ? MON_OBJ : MON_PRIM;
    let m = store.get(o); if (!m) { m = { owner: null, count: 0, waiters: [] }; store.set(o, m); } return m;
  }
  const free = m => !m.owner || m.owner === rt.$cur || m.owner.$state === 'TERMINATED';
  rt.$monEnter = function (o) { const m = mon(o); if (!free(m)) return false; if (m.owner !== rt.$cur) { m.owner = rt.$cur; m.count = 0; } m.count++; return true; };
  rt.$monBlock = function (o) { const m = mon(o); return new Block(() => free(m), null, 'synchronized'); };
  /** außerhalb eines Generators kann nicht gewartet werden: Monitor nur nehmen, wenn er frei ist */
  rt.$monForce = function (o) { rt.$monEnter(o); };
  rt.$monExit = function (o) { const m = mon(o); if (m.owner !== rt.$cur) return; if (--m.count <= 0) { m.owner = null; m.count = 0; rt.$sched.kick(true); } };
  rt.$objWait = function (o, ms) {
    const m = mon(o), me = rt.$cur;
    if (m.owner !== me) throw new rt.IllegalMonitorStateException('wait() nur innerhalb von synchronized auf demselben Objekt');
    if (ms < 0) throw new rt.IllegalArgumentException('timeout value is negative');
    const saved = m.count; m.owner = null; m.count = 0; rt.$sched.kick(true);
    const w = { thread: me, notified: false, deadline: ms > 0 ? performance.now() + Number(ms) : 0 };
    m.waiters.push(w);
    return new Block(() => (w.notified || (w.deadline && performance.now() >= w.deadline) || me.$interrupted) && free(m),
      () => { const i = m.waiters.indexOf(w); if (i >= 0) m.waiters.splice(i, 1); m.owner = me; m.count = saved; if (me.$interrupted && !w.notified) { me.$interrupted = false; throw new rt.InterruptedException(); } },
      'wait()', false);
  };
  rt.$objNotify = function (o, all) {
    const m = mon(o);
    if (m.owner !== rt.$cur) throw new rt.IllegalMonitorStateException('notify() nur innerhalb von synchronized auf demselben Objekt');
    for (const w of m.waiters) { if (!w.notified) { w.notified = true; if (!all) break; } }
    rt.$sched.kick(true);
  };

  // ---------------------------------------------------------------- java.lang.Thread
  let threadNum = 0, threadId = 1;
  class Thread extends rt.JObject {
    constructor(a, b) {
      super();
      this.$target = null; this.$name = null;
      if (typeof a === 'string') this.$name = a;
      else if (a !== undefined && a !== null) { this.$target = a; if (typeof b === 'string') this.$name = b; }
      if (this.$name === null) this.$name = 'Thread-' + (threadNum++);
      this.$id = ++threadId; this.$state = 'NEW'; this.$daemon = false; this.$prio = 5; this.$interrupted = false;
      this.$gen = null; this.$wait = null; this.$wake = 0;
    }
    run() { const t = this.$target; if (!t) return undefined; return typeof t === 'function' ? t() : t.run(); }
    start() {
      if (this.$state !== 'NEW') throw new rt.IllegalThreadStateException('Thread „' + this.$name + '“ wurde bereits gestartet');
      this.$state = 'RUNNABLE';
      rt.$sched.spawn(this);
    }
    join(ms) {
      const deadline = ms > 0 ? performance.now() + Number(ms) : 0;
      if (this === rt.$cur) return undefined;
      return new Block(() => this.$state !== 'RUNNABLE' || (deadline && performance.now() >= deadline), null, 'join()', true);
    }
    isAlive() { return this.$state === 'RUNNABLE'; }
    interrupt() { this.$interrupted = true; rt.$sched.kick(true); }
    isInterrupted() { return this.$interrupted; }
    static interrupted() { const t = rt.$cur; const v = !!(t && t.$interrupted); if (t) t.$interrupted = false; return v; }
    static currentThread() { return rt.$cur; }
    static activeCount() { return rt.$sched.tasks.length + 1; }
    getName() { return this.$name; }
    setName(n) { this.$name = n; rt.$sched.changed(); }
    getId() { return this.$id; }
    threadId() { return this.$id; }
    setDaemon(d) { if (this.$state !== 'NEW') throw new rt.IllegalThreadStateException(); this.$daemon = !!d; }
    isDaemon() { return this.$daemon; }
    getPriority() { return this.$prio; }
    setPriority(p) { if (p < 1 || p > 10) throw new rt.IllegalArgumentException('Priorität ' + p); this.$prio = p; }
    toString() { return 'Thread[#' + this.$id + ',' + this.$name + ',' + this.$prio + ',main]'; }
  }
  Thread.$javaName = 'Thread';
  rt.Thread = Thread;
  /** der Hauptablauf (Runner) */
  rt.$mainThread = new Thread('main'); threadNum = 0; rt.$mainThread.$id = 1; rt.$mainThread.$state = 'RUNNABLE';
  rt.$cur = rt.$mainThread;

  // ---------------------------------------------------------------- Scheduler
  const now = () => performance.now();
  const channel = typeof MessageChannel !== 'undefined' ? new MessageChannel() : null;
  const S = rt.$sched = {
    tasks: [], rr: 0, pumping: false, timer: null, posted: false, delayMs: 16,
    onError: null, onExit: null, onChange: null, onActivity: null, onAsk: null,
    active() { return this.tasks.length > 0; },
    names() { return this.tasks.map(t => t.$name); },
    changed() { if (this.onChange) this.onChange(this.tasks.length); },
    spawn(th) {
      th.$gen = (function* () { const r = th.run(); if (rt.$isGen(r)) return yield* r; return r; })();
      th.$wait = null; th.$wake = 0;
      this.tasks.push(th); this.changed(); this.kick();
    },
    /** alle Threads beenden (Stopp, Neu übersetzen, VM zurücksetzen) */
    killAll() {
      for (const th of this.tasks) { th.$state = 'TERMINATED'; th.$gen = null; th.$wait = null; }
      this.tasks = []; this.rr = 0;
      if (this.timer) { clearTimeout(this.timer); this.timer = null; }
      rt.$cur = rt.$mainThread; rt.$mainThread.$interrupted = false;
      threadNum = 0; threadId = 1; // neue „VM“: Nummerierung wie in Java ab Thread-0
      this.changed();
    },
    /** Threads ausführen, bis deadline erreicht ist oder alle warten; true, wenn etwas lief */
    pump(deadline) {
      if (this.pumping || !this.tasks.length) return false;
      this.pumping = true; const prev = rt.$cur; let progressed = false;
      try {
        let idle = 0;
        while (this.tasks.length && now() < deadline) {
          if (this.rr >= this.tasks.length) this.rr = 0;
          const th = this.tasks[this.rr];
          const res = this.stepTask(th);
          if (res === 'done') { const i = this.tasks.indexOf(th); if (i >= 0) this.tasks.splice(i, 1); this.changed(); progressed = true; idle = 0; continue; }
          this.rr++;
          if (res === 'ran') { progressed = true; idle = 0; } else if (++idle >= this.tasks.length) break;
        }
      } finally { rt.$cur = prev; this.pumping = false; }
      rt.$flushOut && rt.$flushOut();
      if (progressed && this.onActivity) this.onActivity();
      this.kick();
      return progressed;
    },
    stepTask(th) {
      const t0 = now();
      let resume, thr = null;
      if (th.$wake) {
        if (th.$interrupted) { th.$interrupted = false; th.$wake = 0; thr = new rt.InterruptedException('sleep interrupted'); }
        else if (t0 < th.$wake) return 'wait';
        else th.$wake = 0;
      } else if (th.$wait) {
        const b = th.$wait;
        if (b.interruptible && th.$interrupted) { th.$interrupted = false; th.$wait = null; thr = new rt.InterruptedException(); }
        else {
          let ok; try { ok = b.test(); } catch (e) { ok = true; }
          if (!ok) return 'wait';
          th.$wait = null;
          rt.$cur = th;
          try { resume = b.get ? b.get() : undefined; } catch (e) { thr = e; }
        }
      }
      rt.$cur = th; rt.$sliceEnd = t0 + rt.SLICE_MS; rt.$T.last = 0;
      let r;
      try { r = thr ? th.$gen.throw(thr) : th.$gen.next(resume); }
      catch (e) { this.finish(th, e); return 'done'; }
      if (r.done) { this.finish(th, null); return 'done'; }
      const y = r.value;
      if (y === rt.$PREEMPT) return 'ran';
      if (y instanceof Block) { th.$wait = y; return 'ran'; }
      if (y && y.sleep !== undefined) { th.$wake = now() + Math.max(0.001, +y.sleep || 0); return 'ran'; }
      if (y && y.delay !== undefined) { th.$wake = now() + Math.max(16, this.delayMs * Math.max(0, y.delay)); return 'ran'; }
      if (y && y.ask !== undefined) {
        const st = { done: false, val: '' };
        Promise.resolve(this.onAsk ? this.onAsk(rt.$str(y.ask)) : '').then(a => { st.done = true; st.val = a === null || a === undefined ? '' : String(a); this.kick(true); });
        th.$wait = new Block(() => st.done, () => st.val, 'Eingabe');
        return 'ran';
      }
      return 'ran';
    },
    finish(th, err) {
      th.$state = 'TERMINATED'; th.$gen = null; th.$wait = null; th.$wake = 0;
      if (!err) return;
      if (err && err.$wgControl === 'exit') { setTimeout(() => this.onExit && this.onExit(), 0); return; }
      if (this.onError) this.onError(th, err); else console.error('Exception in thread "' + th.$name + '"', err);
    },
    /** nächsten Durchlauf planen: sofort, wenn ein Thread laufen kann; sonst wenn der früheste Schlaf endet / zum Prüfen der Wartebedingungen */
    kick(immediate) {
      if (!this.tasks.length || this.pumping) return;
      let soon = Infinity; const t = now();
      for (const th of this.tasks) {
        if (th.$wake) soon = Math.min(soon, th.$interrupted ? 0 : Math.max(0, th.$wake - t));
        else if (th.$wait) soon = Math.min(soon, immediate ? 0 : 15); // Wartebedingungen regelmäßig prüfen (Ereignisse rufen zusätzlich kick())
        else soon = 0;
      }
      if (soon === 0 && channel) {
        // Wartebedingung könnte inzwischen erfüllt sein → ohne Verzögerung prüfen
        if (!this.posted) { this.posted = true; channel.port2.postMessage(0); }
        return;
      }
      if (this.timer) { if (soon >= 15) return; clearTimeout(this.timer); }
      this.timer = setTimeout(() => { this.timer = null; this.pump(now() + 8); }, Math.max(0, Math.min(soon, 1000)));
    },
  };
  if (channel) channel.port1.onmessage = () => { S.posted = false; S.pump(now() + 8); };
  if (channel && channel.port1.unref) channel.port1.unref(); // Node (Tests): Prozess nicht offen halten
})();
