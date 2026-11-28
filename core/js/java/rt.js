/* W9K Worlds – Java-Laufzeitbibliothek (java.lang / java.util – Teilmenge) */
(function () {
  'use strict';
  window.WG = window.WG || {};
  const rt = {};
  WG.rt = rt;

  // ---------------- exceptions ----------------
  class Throwable extends Error {
    constructor(a, b) {
      let msg = null, cause = null;
      if (a instanceof Throwable) { cause = a; msg = a.toString(); }
      else { if (a !== undefined && a !== null) msg = rt.$str(a); if (b instanceof Throwable) cause = b; }
      super(msg === null ? '' : msg);
      this.$msg = msg; this.$cause = cause;
      this.name = this.constructor.$javaName || this.constructor.name;
    }
    getMessage() { return this.$msg; }
    getCause() { return this.$cause; }
    toString() { const n = rt.$className(this.constructor); return this.$msg === null ? n : n + ': ' + this.$msg; }
    printStackTrace() { rt.System.err.println(this.toString() + (this.$javaTrace ? '\n' + this.$javaTrace : '')); }
  }
  Throwable.$javaName = 'Throwable';
  rt.Throwable = Throwable;
  function exc(name, sup, pkg) { const c = class extends sup { }; Object.defineProperty(c, 'name', { value: name }); c.$javaName = name; c.$javaPkg = pkg || 'java.lang'; rt[name] = c; return c; }
  exc('Exception', Throwable); exc('Error', Throwable);
  exc('RuntimeException', rt.Exception);
  exc('ArithmeticException', rt.RuntimeException); exc('NullPointerException', rt.RuntimeException);
  exc('IndexOutOfBoundsException', rt.RuntimeException); exc('ArrayIndexOutOfBoundsException', rt.IndexOutOfBoundsException); exc('StringIndexOutOfBoundsException', rt.IndexOutOfBoundsException);
  exc('IllegalArgumentException', rt.RuntimeException); exc('IllegalStateException', rt.RuntimeException); exc('NumberFormatException', rt.IllegalArgumentException);
  exc('ClassCastException', rt.RuntimeException); exc('UnsupportedOperationException', rt.RuntimeException); exc('ConcurrentModificationException', rt.RuntimeException, 'java.util');
  exc('NoSuchElementException', rt.RuntimeException, 'java.util'); exc('InputMismatchException', rt.NoSuchElementException, 'java.util'); exc('NegativeArraySizeException', rt.RuntimeException);
  exc('StackOverflowError', rt.Error); exc('OutOfMemoryError', rt.Error); exc('AssertionError', rt.Error); exc('InterruptedException', rt.Exception); exc('IOException', rt.Exception, 'java.io'); exc('CloneNotSupportedException', rt.Exception);
  exc('InternalError', rt.Error);
  exc('IllegalThreadStateException', rt.IllegalArgumentException); exc('IllegalMonitorStateException', rt.RuntimeException);

  // Convert any thrown JS value into a Java Throwable
  rt.$wrap = function (e) {
    if (e instanceof Throwable) return e;
    if (e && e.$wgControl) throw e; // internal control-flow signals pass through
    let je;
    if (e instanceof TypeError) {
      let m = String(e.message);
      let detail = '';
      const mm = m.match(/Cannot read propert(?:y|ies) of (null|undefined) \(reading '([^']+)'\)/) || m.match(/(null|undefined) has no properties/) || m.match(/\.(\w+) is not a function/) || m.match(/Cannot set propert(?:y|ies) of (null|undefined) \(setting '([^']+)'\)/);
      if (mm && mm[2]) detail = 'Zugriff auf "' + mm[2].replace(/\$\d+$/, '') + '" – die Variable ist null (kein Objekt)';
      else if (/null|undefined/.test(m)) detail = 'Es wurde auf eine Variable zugegriffen, die null ist';
      else detail = m;
      je = new rt.NullPointerException(detail);
    } else if (e instanceof RangeError && /call stack/i.test(e.message)) {
      je = new rt.StackOverflowError('Zu tiefe Rekursion (ruft sich eine Methode endlos selbst auf?)');
    } else if (e instanceof RangeError) {
      je = new rt.IllegalArgumentException(e.message);
    } else {
      je = new rt.InternalError(e && e.message ? e.message : String(e));
    }
    je.$jsError = e;
    return je;
  };
  rt.$isJavaThrowable = e => e instanceof Throwable;
  rt.$exit = function (code) { const e = new Error('System.exit(' + code + ')'); e.$wgControl = 'exit'; throw e; };

  // ---------------- control-flow / hang detection ----------------
  rt.$T = { n: 0, last: 0, limit: 8000, check() { const now = performance.now(); if (!rt.$T.last) rt.$T.last = now; if (now - rt.$T.last > rt.$T.limit) { rt.$T.last = 0; const e = new rt.InternalError('Das Programm reagiert seit ' + Math.round(rt.$T.limit / 1000) + ' Sekunden nicht – vermutlich eine Endlosschleife. Die Ausführung wurde abgebrochen.'); e.$hang = true; throw e; } } };
  rt.$resetHang = function () { rt.$T.last = 0; rt.$T.n = 0; };

  // ---------------- numerics ----------------
  rt.$idiv = function (a, b) { if (b === 0) throw new rt.ArithmeticException('/ by zero'); return (a / b) | 0; };
  rt.$imod = function (a, b) { if (b === 0) throw new rt.ArithmeticException('/ by zero'); return a % b; };
  rt.$ldiv = function (a, b) { if (b === 0) throw new rt.ArithmeticException('/ by zero'); return Math.trunc(a / b); };
  rt.$toInt = function (d) { if (Number.isNaN(d)) return 0; if (d >= 2147483647) return 2147483647; if (d <= -2147483648) return -2147483648; return Math.trunc(d); };
  rt.$toLong = function (d) { if (Number.isNaN(d)) return 0; return Math.trunc(d); };
  rt.$toShort = d => ((d | 0) << 16) >> 16;
  rt.$toByte = d => ((d | 0) << 24) >> 24;
  rt.$toChar = d => (d | 0) & 0xFFFF;
  rt.$floorMod = (a, b) => { if (b === 0) throw new rt.ArithmeticException('/ by zero'); return ((a % b) + b) % b; };
  rt.$addExact = (a, b) => { const r = a + b; if (r > 2147483647 || r < -2147483648) throw new rt.ArithmeticException('integer overflow'); return r; };
  rt.$toIntExact = a => { if (a > 2147483647 || a < -2147483648) throw new rt.ArithmeticException('integer overflow'); return a; };
  rt.$rint = d => { const r = Math.round(d); return (Math.abs(d % 1) === 0.5 && r % 2 !== 0) ? r - 1 : r; };
  rt.$cmp = (a, b) => a < b ? -1 : a > b ? 1 : 0;
  rt.$lmul = (a, b) => Number(BigInt.asIntN(64, BigInt(Math.trunc(a)) * BigInt(Math.trunc(b))));
  // dynamic (type unknown at compile time) arithmetic
  rt.$add = function (a, b) {
    if (a instanceof Box) a = a.v; if (b instanceof Box) b = b.v;
    if (typeof a === 'string' || typeof b === 'string' || (a !== null && typeof a === 'object') || (b !== null && typeof b === 'object')) return rt.$str(a) + rt.$str(b);
    const r = a + b; return (Number.isInteger(a) && Number.isInteger(b)) ? (r | 0) : r;
  };
  rt.$div = function (a, b) { a = rt.$ub(a); b = rt.$ub(b); if (Number.isInteger(a) && Number.isInteger(b)) return rt.$idiv(a, b); return a / b; };
  rt.$mod = function (a, b) { a = rt.$ub(a); b = rt.$ub(b); if (Number.isInteger(a) && Number.isInteger(b)) return rt.$imod(a, b); return a % b; };

  // ---------------- boxing of double/float/char (keeps Java's toString format) ----------------
  class Box { constructor(v, kind) { this.v = v; this.kind = kind; } valueOf() { return this.v; } toString() { return this.kind === 'char' ? String.fromCharCode(this.v) : rt.$dstr(this.v); } equals(o) { return o instanceof Box ? (o.kind === this.kind && o.v === this.v) : o === this.v; } hashCode() { return rt.$hashCode(this.v); } compareTo(o) { return rt.$cmp(this.v, +o); } doubleValue() { return this.v; } intValue() { return rt.$toInt(this.v); } floatValue() { return this.v; } longValue() { return Math.trunc(this.v); } charValue() { return this.v; } isNaN() { return Number.isNaN(this.v); } }
  rt.Box = Box;
  rt.$box = function (v, kind) { if (v === null || v === undefined) return null; if (v instanceof Box) return v; return new Box(v, kind); };
  rt.$unbox = function (v) { if (v === null || v === undefined) throw new rt.NullPointerException('Ein null-Wert kann nicht in einen primitiven Wert umgewandelt werden (Auto-Unboxing)'); return v instanceof Box ? v.v : v; };
  rt.$ub = v => (v instanceof Box ? v.v : v);
  // Referenzvergleich '==' mit Box-Objekten: Java cached Character <= 127 (und kleine Integer) → gleiche Werte sind dieselbe Referenz
  rt.$refEq = (a, b) => a === b || (a instanceof Box && b instanceof Box && a.kind === b.kind && a.v === b.v && (a.kind === 'char' ? a.v <= 127 : false)) || ((a instanceof Box) !== (b instanceof Box) && a !== null && b !== null && a !== undefined && b !== undefined && typeof (a instanceof Box ? b : a) === 'number' && rt.$ub(a) === rt.$ub(b));

  // ---------------- strings ----------------
  rt.$dstr = function (d) {
    if (Number.isNaN(d)) return 'NaN';
    if (d === Infinity) return 'Infinity'; if (d === -Infinity) return '-Infinity';
    if (d === 0) return (1 / d === -Infinity) ? '-0.0' : '0.0';
    const abs = Math.abs(d);
    if (abs >= 1e-3 && abs < 1e7) {
      let s = String(d);
      if (s.indexOf('e') >= 0) s = d.toFixed(20).replace(/0+$/, '');
      if (s.indexOf('.') < 0) s += '.0';
      return s;
    }
    // scientific: Java style 1.0E7, 1.234E-5
    let s = d.toExponential();
    let [mant, exp] = s.split('e');
    if (mant.indexOf('.') < 0) mant += '.0';
    exp = exp.replace('+', '');
    return mant + 'E' + exp;
  };
  rt.$fstr = function (d) { if (!Number.isFinite(d)) return rt.$dstr(d); const f = Math.fround(d); for (let k = 1; k <= 9; k++) { const c = parseFloat(f.toPrecision(k)); if (Math.fround(c) === f) return rt.$dstr(c); } return rt.$dstr(f); };
  rt.$str = function (v) {
    if (v === null || v === undefined) return 'null';
    switch (typeof v) {
      case 'string': return v;
      case 'number': return Number.isInteger(v) ? String(v) : rt.$dstr(v);
      case 'boolean': return String(v);
      case 'function': return (v.$isInterface ? 'interface ' : 'class ') + rt.$className(v);
      case 'object':
        if (Array.isArray(v)) return rt.$arrayTypeCode(v) + '@' + rt.$hashCode(v).toString(16);
        if (typeof v.toString === 'function' && v.toString !== Object.prototype.toString) { const s = v.toString(); return s === null || s === undefined ? 'null' : String(s); }
        return rt.$className(v.constructor) + '@' + rt.$hashCode(v).toString(16);
    }
    return String(v);
  };
  rt.$arrayTypeCode = function (a) { const t = a.$elemType; const codes = { int: '[I', double: '[D', boolean: '[Z', char: '[C', long: '[J', float: '[F', byte: '[B', short: '[S', String: '[Ljava.lang.String;' }; return codes[t] || ('[L' + (t || 'java.lang.Object') + ';'); };
  rt.$strOf = s => (s === null ? 'null' : String(s));
  rt.$toStr = v => { if (v === null || v === undefined) throw new rt.NullPointerException('toString() auf null aufgerufen'); return rt.$str(v); };
  rt.$charAt = function (s, i) { if (s === null) throw new rt.NullPointerException('charAt auf null-String'); if (i < 0 || i >= s.length) throw new rt.StringIndexOutOfBoundsException('Index ' + i + ' out of bounds for length ' + s.length); return s.charCodeAt(i); };
  rt.$substring = function (s, a, b) { if (b === undefined) b = s.length; if (a < 0 || b > s.length || a > b) throw new rt.StringIndexOutOfBoundsException('begin ' + a + ', end ' + b + ', length ' + s.length); return s.substring(a, b); };
  rt.$equals = function (a, b) {
    if (a === null || a === undefined) throw new rt.NullPointerException('equals() auf null aufgerufen');
    if (a === b) return true;
    if (typeof a === 'object' && typeof a.equals === 'function' && a.equals !== rt.JObject.prototype.equals) return !!a.equals(b);
    return false;
  };
  rt.$equalsIgnoreCase = (a, b) => (b !== null && b !== undefined && a.toLowerCase() === String(b).toLowerCase());
  rt.$strCompare = function (a, b) { const n = Math.min(a.length, b.length); for (let i = 0; i < n; i++) { const d = a.charCodeAt(i) - b.charCodeAt(i); if (d) return d; } return a.length - b.length; };
  rt.$split = function (s, re, limit) {
    let parts;
    if (re.length === 1 && !/[.$|()\[{^?*+\\]/.test(re)) parts = s.split(re);
    else if (re.length === 2 && re[0] === '\\' && !/[0-9a-zA-Z]/.test(re[1])) parts = s.split(re[1]);
    else parts = s.split(new RegExp(re));
    if (limit && limit > 0 && parts.length > limit) { const head = parts.slice(0, limit - 1); const idx = head.reduce((n, p) => n + p.length, 0); let rest = s; let pos = 0; for (let k = 0; k < limit - 1; k++) { const m = s.indexOf(parts[k], pos); pos = m + parts[k].length; } /* approximate */ parts = head.concat([s.slice(pos).replace(new RegExp('^' + re), '')]); void idx; void rest; }
    if (!limit) while (parts.length > 1 && parts[parts.length - 1] === '') parts.pop();
    if (parts.length && parts[0] === '' && s.length && parts.length > 1 && re !== '') { /* Java keeps leading empty string unless match at position 0 with zero width */ }
    parts.$elemType = 'String';
    return parts;
  };
  rt.$toCharArray = s => { const a = Array.from(s, c => c.charCodeAt(0)); a.$elemType = 'char'; return a; };
  rt.$charsToStr = a => String.fromCharCode(...a);
  rt.$hashCode = function (v) {
    if (v === null || v === undefined) return 0;
    if (typeof v === 'string') { let h = 0; for (let i = 0; i < v.length; i++) h = (31 * h + v.charCodeAt(i)) | 0; return h; }
    if (typeof v === 'number') return Number.isInteger(v) ? (v | 0) : (Math.floor(v * 1000003) | 0);
    if (typeof v === 'boolean') return v ? 1231 : 1237;
    if (typeof v === 'object' && typeof v.hashCode === 'function' && v.hashCode !== rt.JObject.prototype.hashCode) return v.hashCode() | 0;
    if (Array.isArray(v) && v.$hashArr) { let h = 1; for (const x of v) h = (31 * h + rt.$hashCode(x)) | 0; return h; }
    if (!v.$idHash) { Object.defineProperty(v, '$idHash', { value: (Math.floor(Math.random() * 0x7fffffff)) | 0, enumerable: false }); }
    return v.$idHash;
  };
  rt.$isDigit = c => c >= 48 && c <= 57;
  rt.$isLetter = c => /\p{L}/u.test(String.fromCharCode(c));
  rt.$isWhitespace = c => /\s/.test(String.fromCharCode(c));
  rt.$isUpper = c => { const s = String.fromCharCode(c); return s !== s.toLowerCase() && s === s.toUpperCase(); };
  rt.$isLower = c => { const s = String.fromCharCode(c); return s !== s.toUpperCase() && s === s.toLowerCase(); };
  rt.$toUpper = c => String.fromCharCode(c).toUpperCase().charCodeAt(0);
  rt.$toLower = c => String.fromCharCode(c).toLowerCase().charCodeAt(0);
  rt.$numericValue = c => { if (c >= 48 && c <= 57) return c - 48; if (c >= 97 && c <= 122) return c - 97 + 10; if (c >= 65 && c <= 90) return c - 65 + 10; return -1; };
  rt.$parseInt = function (s, radix) {
    if (s === null) throw new rt.NumberFormatException('Cannot parse null string: null');
    const t = String(s);
    const re = radix && radix !== 10 ? null : /^[+-]?\d+$/;
    if (re && !re.test(t)) throw new rt.NumberFormatException('For input string: "' + t + '"' + (/^\s|\s$/.test(t) ? ' (Leerzeichen am Rand – trim() verwenden?)' : ''));
    const v = parseInt(t, radix || 10);
    if (Number.isNaN(v)) throw new rt.NumberFormatException('For input string: "' + t + '"');
    if (v > 2147483647 || v < -2147483648) throw new rt.NumberFormatException('For input string: "' + t + '" (zu groß für int)');
    return v;
  };
  rt.$parseDouble = function (s) {
    if (s === null) throw new rt.NullPointerException();
    const t = String(s).trim();
    if (!/^[+-]?(\d+\.?\d*|\.\d+)([eE][+-]?\d+)?[fFdD]?$/.test(t) && !/^[+-]?(NaN|Infinity)$/.test(t)) throw new rt.NumberFormatException('For input string: "' + s + '"');
    return parseFloat(t.replace(/[fFdD]$/, ''));
  };
  rt.$parseBoolean = s => s !== null && String(s).toLowerCase() === 'true';
  rt.$requireNonNull = v => { if (v === null || v === undefined) throw new rt.NullPointerException(); return v; };

  // printf / String.format
  rt.$format = function (fmt, args) {
    if (fmt === null) throw new rt.NullPointerException();
    args = args || [];
    let ai = 0;
    return String(fmt).replace(/%(\d+\$)?([-#+ 0,(]*)(\d+)?(\.\d+)?([a-zA-Z%])/g, (m, argIdx, flags, width, prec, conv) => {
      if (conv === 'n') return '\n';
      if (conv === '%') return '%';
      let arg = argIdx ? args[parseInt(argIdx) - 1] : args[ai++];
      const isChar = arg instanceof rt.Box && arg.kind === 'char';
      if (arg instanceof rt.Box) arg = arg.v;
      let s;
      const p = prec ? parseInt(prec.slice(1)) : null;
      switch (conv) {
        case 'd': if (isChar) throw new rt.IllegalArgumentException('%d erwartet eine Ganzzahl, erhalten: char'); if (typeof arg !== 'number' || !Number.isInteger(arg)) throw new rt.IllegalArgumentException('%d erwartet eine Ganzzahl, erhalten: ' + rt.$str(arg)); s = String(Math.trunc(arg)); if (flags.includes(',')) s = s.replace(/\B(?=(\d{3})+(?!\d))/g, ','); if (flags.includes('+') && arg >= 0) s = '+' + s; break;
        case 'f': if (typeof arg !== 'number') throw new rt.IllegalArgumentException('%f erwartet eine Gleitkommazahl, erhalten: ' + rt.$str(arg)); s = arg.toFixed(p === null ? 6 : p); if (flags.includes(',')) { const [a, b] = s.split('.'); s = a.replace(/\B(?=(\d{3})+(?!\d))/g, ',') + (b !== undefined ? '.' + b : ''); } if (flags.includes('+') && arg >= 0) s = '+' + s; break;
        case 'e': case 'E': s = arg.toExponential(p === null ? 6 : p).replace(/e([+-])(\d)$/, 'e$10$2'); if (conv === 'E') s = s.toUpperCase(); break;
        case 's': case 'S': s = rt.$str(arg); if (p !== null) s = s.slice(0, p); if (conv === 'S') s = s.toUpperCase(); break;
        case 'c': s = typeof arg === 'number' ? String.fromCharCode(arg) : rt.$str(arg); break;
        case 'b': case 'B': s = String(arg !== null && arg !== undefined && arg !== false); break;
        case 'x': case 'X': s = (arg >>> 0).toString(16); if (conv === 'X') s = s.toUpperCase(); break;
        case 'o': s = (arg >>> 0).toString(8); break;
        default: s = rt.$str(arg);
      }
      if (width) { const w = parseInt(width); if (flags.includes('-')) s = s.padEnd(w); else if (flags.includes('0') && /[dfxXeo]/.test(conv)) { const neg = s.startsWith('-') || s.startsWith('+'); s = neg ? s[0] + s.slice(1).padStart(w - 1, '0') : s.padStart(w, '0'); } else s = s.padStart(w); }
      return s;
    });
  };
  rt.$join = function (sep, items) { const arr = Array.isArray(items) ? items : Array.from(items); return arr.map(rt.$str).join(rt.$str(sep)); };

  // ---------------- Object / Class ----------------
  class JObject {
    toString() { return rt.$className(this.constructor) + '@' + rt.$hashCode(this).toString(16); }
    equals(o) { return this === o; }
    hashCode() { return rt.$hashCode(this); }
    getClass() { return this.constructor; }
  }
  rt.JObject = JObject;
  rt.$classFullName = function (c) {
    if (c && c.$ifaceName) return c.$ifaceName;
    if (c && c.$isBoxClass) return 'java.lang.' + c.$javaName;
    if (c && c.$javaPkg) return c.$javaPkg + '.' + c.$javaName;
    if (c && (c === rt.ArrayList || c === rt.HashMap || c === rt.HashSet || c === rt.Random || c === rt.Stack || c === rt.TreeMap || c === rt.TreeSet)) return 'java.util.' + c.$javaName;
    if (c && c.$javaName && !c.$meta && typeof c === 'function' && WG.gf && Object.values(WG.gf).includes(c)) return 'greenfoot.' + c.$javaName;
    return rt.$className(c);
  };
  rt.$className = function (c) {
    if (!c) return 'null';
    if (c.$ifaceName) return c.$ifaceName;
    if (c.$javaName && typeof c !== 'function') return c.$javaName;
    if (typeof c !== 'function') return rt.$className(c.constructor);
    if (c.$javaName) return c.$javaName;
    if (c === String || c === rt.JString) return 'String';
    if (c === Number) return 'Number';
    if (c === Boolean) return 'Boolean';
    if (c === Array) return 'Object[]';
    return c.name;
  };
  rt.$getClass = function (v) {
    if (v === null || v === undefined) throw new rt.NullPointerException('getClass() auf null');
    if (v instanceof rt.Box) return v.kind === 'char' ? rt.JCharacter : rt.JDouble;
    if (typeof v === 'string') return rt.JString;
    if (typeof v === 'number') return Number.isInteger(v) ? rt.JInteger : rt.JDouble;
    if (typeof v === 'boolean') return rt.JBoolean;
    return v.constructor;
  };
  rt.$isInstance = function (cls, v) {
    if (v === null || v === undefined) return false;
    if (cls && cls.$ifaceName) return rt.$implements(v, cls.$ifaceName);
    if (cls === rt.JString) return typeof v === 'string';
    if (cls === rt.JInteger) return typeof v === 'number' && Number.isInteger(v);
    if (cls === rt.JDouble || cls === Number) return typeof v === 'number' || (v instanceof rt.Box && v.kind !== 'char');
    if (cls === rt.JCharacter) return v instanceof rt.Box && v.kind === 'char';
    if (cls === rt.JBoolean) return typeof v === 'boolean';
    if (cls === rt.JObject || cls === Object) return true;
    if (typeof cls === 'function') return v instanceof cls;
    return false;
  };
  rt.$implements = function (v, iface) {
    if (v === null || v === undefined) return false;
    if (typeof v === 'string') return ['CharSequence', 'Comparable'].includes(iface);
    if (typeof v === 'number' || typeof v === 'boolean') return iface === 'Comparable';
    if (typeof v === 'function') return ['Runnable', 'Comparator', 'Predicate', 'Consumer', 'Function', 'Supplier', 'BiFunction', 'BiConsumer', 'UnaryOperator', 'BinaryOperator'].includes(iface) || true;
    let c = v.constructor;
    while (c && c !== Function.prototype) { if (c.$interfaces && c.$interfaces.includes(iface)) return true; c = Object.getPrototypeOf(c); }
    return false;
  };
  rt.$iface = function (name) { return { $ifaceName: name, $isInterface: true, toString() { return 'interface ' + name; } }; };
  rt.$cast = function (v, cls, name) {
    if (v === null || v === undefined) return null;
    if (rt.$isInstance(cls, v)) return v;
    throw new rt.ClassCastException('class ' + rt.$className(rt.$getClass(v)) + ' cannot be cast to class ' + (name || rt.$className(cls)));
  };
  // dynamic member call (static type unknown)
  rt.$dyn = function (obj, name, args) {
    if (obj === null || obj === undefined) throw new rt.NullPointerException('Methode "' + name + '" auf null aufgerufen');
    if (obj instanceof rt.Box) { if (typeof obj[name] === 'function') return obj[name](...args); obj = obj.v; }
    if (typeof obj === 'string') { const m = rt.$stringMethods[name]; if (m) return m(obj, ...args); }
    if (typeof obj === 'number') { if (name === 'intValue') return rt.$toInt(obj); if (name === 'doubleValue') return obj; if (name === 'toString') return rt.$str(obj); if (name === 'equals') return obj === args[0]; if (name === 'compareTo') return rt.$cmp(obj, args[0]); if (name === 'hashCode') return rt.$hashCode(obj); }
    if (typeof obj === 'boolean') { if (name === 'toString') return String(obj); if (name === 'equals') return obj === args[0]; if (name === 'booleanValue') return obj; }
    if (typeof obj === 'function' && typeof obj[name] !== 'function') { // lambda called via functional interface method
      return obj(...args);
    }
    let f = obj[name];
    if (typeof f !== 'function') { f = obj[name + '$' + args.length]; }
    if (typeof f !== 'function') {
      // try mangled by arity with any type code
      const proto = obj; for (const k of rt.$allKeys(proto)) { if (k.startsWith(name + '$') && typeof obj[k] === 'function') { f = obj[k]; break; } }
    }
    if (typeof f !== 'function') { if (name === 'toString') return rt.$str(obj); if (name === 'equals') return rt.$equals(obj, args[0]); if (name === 'hashCode') return rt.$hashCode(obj); if (name === 'getClass') return rt.$getClass(obj); if (name === 'length' && Array.isArray(obj)) return obj.length; throw new rt.InternalError('Methode "' + name + '" existiert nicht für ' + rt.$className(rt.$getClass(obj))); }
    return f.apply(obj, args);
  };
  rt.$allKeys = function (o) { const keys = new Set(); let p = o; while (p && p !== Object.prototype) { for (const k of Object.getOwnPropertyNames(p)) keys.add(k); p = Object.getPrototypeOf(p); } return keys; };
  rt.$stringMethods = {
    length: s => s.length, charAt: rt.$charAt, substring: rt.$substring, indexOf: (s, x, f) => s.indexOf(typeof x === 'number' ? String.fromCharCode(x) : x, f), lastIndexOf: (s, x) => s.lastIndexOf(typeof x === 'number' ? String.fromCharCode(x) : x),
    equals: (s, o) => s === o, equalsIgnoreCase: rt.$equalsIgnoreCase, compareTo: rt.$strCompare, toUpperCase: s => s.toUpperCase(), toLowerCase: s => s.toLowerCase(), trim: s => s.trim(), strip: s => s.trim(), isEmpty: s => s.length === 0, isBlank: s => s.trim().length === 0,
    contains: (s, x) => s.includes(x), startsWith: (s, x) => s.startsWith(x), endsWith: (s, x) => s.endsWith(x), replace: (s, a, b) => s.split(typeof a === 'number' ? String.fromCharCode(a) : a).join(typeof b === 'number' ? String.fromCharCode(b) : b), split: rt.$split, concat: (s, x) => s + x, toCharArray: rt.$toCharArray, repeat: (s, n) => s.repeat(n), hashCode: rt.$hashCode, toString: s => s, replaceAll: (s, a, b) => s.replace(new RegExp(a, 'g'), b), matches: (s, r) => new RegExp('^(?:' + r + ')$').test(s),
  };
  rt.$callFn = function (f, name, ...args) { if (typeof f === 'function') return f(...args); return rt.$dyn(f, name, args); };
  rt.$fieldGet = function (obj, name) { if (obj === null || obj === undefined) throw new rt.NullPointerException('Zugriff auf "' + name + '" – das Objekt ist null'); if (name === 'length' && (Array.isArray(obj) || typeof obj === 'string')) return obj.length; return obj[name]; };

  // boxed type markers (used for getClass()/instanceof)
  rt.JString = { $javaName: 'String', $isBoxClass: true, toString() { return 'class java.lang.String'; } };
  rt.JInteger = { $javaName: 'Integer', $isBoxClass: true, toString() { return 'class java.lang.Integer'; } };
  rt.JDouble = { $javaName: 'Double', $isBoxClass: true, toString() { return 'class java.lang.Double'; } };
  rt.JLong = rt.JInteger; rt.JBoolean = { $javaName: 'Boolean', $isBoxClass: true, toString() { return 'class java.lang.Boolean'; } };
  rt.JCharacter = { $javaName: 'Character', $isBoxClass: true, toString() { return 'class java.lang.Character'; } };
  rt.JClass = { $javaName: 'Class' };
  rt.Comparable = rt.$iface('Comparable'); rt.Iterable = rt.$iface('Iterable'); rt.Runnable = rt.$iface('Runnable'); rt.Comparator = rt.$iface('Comparator');
  rt.Collection = rt.$iface('Collection'); rt.List = rt.$iface('List'); rt.Set = rt.$iface('Set'); rt.Map = rt.$iface('Map'); rt.Queue = rt.$iface('Queue'); rt.Deque = rt.$iface('Deque'); rt.Iterator = rt.$iface('Iterator'); rt.MapEntry = rt.$iface('Map.Entry');

  // ---------------- arrays ----------------
  const DEFAULTS = { int: 0, long: 0, double: 0, float: 0, short: 0, byte: 0, char: 0, boolean: false };
  rt.$newArray = function (elemType, dims, depth) {
    depth = depth || 0;
    const n = dims[depth];
    if (n === undefined) return null;
    if (n < 0) throw new rt.NegativeArraySizeException(String(n));
    const a = new Array(n);
    if (depth === dims.length - 1) { const def = DEFAULTS[elemType]; a.fill(def === undefined ? null : def); a.$elemType = elemType; }
    else { for (let i = 0; i < n; i++) a[i] = rt.$newArray(elemType, dims, depth + 1); a.$elemType = elemType + '[]'.repeat(dims.length - depth - 1); }
    return a;
  };
  rt.$arr = function (elemType, items) { items.$elemType = elemType; return items; };
  rt.$ai = function (a, i) { if (a === null || a === undefined) throw new rt.NullPointerException('Array-Zugriff auf null'); if (i < 0 || i >= a.length || !Number.isInteger(i)) throw new rt.ArrayIndexOutOfBoundsException('Index ' + i + ' out of bounds for length ' + a.length); return a[i]; };
  rt.$as = function (a, i, v) { if (a === null || a === undefined) throw new rt.NullPointerException('Array-Zugriff auf null'); if (i < 0 || i >= a.length || !Number.isInteger(i)) throw new rt.ArrayIndexOutOfBoundsException('Index ' + i + ' out of bounds for length ' + a.length); return (a[i] = v); };
  rt.$achk = function (a, i) { if (a === null || a === undefined) throw new rt.NullPointerException('Array-Zugriff auf null'); if (i < 0 || i >= a.length || !Number.isInteger(i)) throw new rt.ArrayIndexOutOfBoundsException('Index ' + i + ' out of bounds for length ' + a.length); return i; };
  rt.$alen = function (a) { if (a === null || a === undefined) throw new rt.NullPointerException('length von null-Array'); return a.length; };
  rt.$arraycopy = function (src, sp, dst, dp, n) { if (src === null || dst === null) throw new rt.NullPointerException(); if (sp < 0 || dp < 0 || n < 0 || sp + n > src.length || dp + n > dst.length) throw new rt.ArrayIndexOutOfBoundsException('arraycopy: last source index ' + (sp + n) + ' out of bounds for length ' + src.length); const tmp = src.slice(sp, sp + n); for (let i = 0; i < n; i++) dst[dp + i] = tmp[i]; };
  rt.$iter = function (v) { if (v === null || v === undefined) throw new rt.NullPointerException('for-each über null'); return v; };

  // ---------------- collections ----------------
  function keyOf(k) { if (k === null || k === undefined) return 'n:'; if (k instanceof rt.Box) return (k.kind === 'char' ? 'c:' : 'd:') + k.v; const t = typeof k; if (t === 'string') return 's:' + k; if (t === 'number') return 'd:' + k; if (t === 'boolean') return 'b:' + k; if (k instanceof rt.Enum) return 'e:' + rt.$className(k.constructor) + ':' + k.$name; if (typeof k.hashCode === 'function' && k.hashCode !== JObject.prototype.hashCode) return 'h:' + k.hashCode(); return k; }

  class Iter {
    constructor(list) { this.list = list; this.i = 0; this.expected = list.$mod; this.last = -1; }
    hasNext() { return this.i !== this.list.a.length; }
    next() { if (this.list.$mod !== this.expected) throw new rt.ConcurrentModificationException('Die Liste wurde während des Durchlaufens (for-each) verändert – Elemente nicht in der Schleife entfernen/hinzufügen'); if (this.i >= this.list.a.length) throw new rt.NoSuchElementException(); this.last = this.i; return this.list.a[this.i++]; }
    remove() { if (this.last < 0) throw new rt.IllegalStateException(); this.list.a.splice(this.last, 1); this.i = this.last; this.last = -1; this.expected = ++this.list.$mod; }
    hasPrevious() { return this.i > 0; }
    previous() { return this.list.a[--this.i]; }
    set(v) { this.list.a[this.last] = v; }
    add(v) { this.list.a.splice(this.i++, 0, v); this.expected = ++this.list.$mod; }
    [Symbol.iterator]() { return { next: () => this.hasNext() ? { value: this.next(), done: false } : { value: undefined, done: true } }; }
  }
  Iter.$interfaces = ['Iterator', 'ListIterator'];
  rt.Iter = Iter;

  class ArrayList extends JObject {
    constructor(src) { super(); this.a = []; this.$mod = 0; if (src) { if (Array.isArray(src)) this.a = src.slice(); else if (src instanceof ArrayList) this.a = src.a.slice(); else if (src && typeof src[Symbol.iterator] === 'function') this.a = Array.from(src); } }
    static of(items) { const l = new ArrayList(); l.a = Array.from(items); return l; }
    size() { return this.a.length; }
    isEmpty() { return this.a.length === 0; }
    chk(i, len) { if (i < 0 || i >= (len === undefined ? this.a.length : len) || !Number.isInteger(i)) throw new rt.IndexOutOfBoundsException('Index ' + i + ' out of bounds for length ' + this.a.length); }
    get(i) { this.chk(i); return this.a[i]; }
    set(i, v) { this.chk(i); const o = this.a[i]; this.a[i] = v; return o; }
    add(v) { this.a.push(v); this.$mod++; return true; }
    addAt(i, v) { this.chk(i, this.a.length + 1); this.a.splice(i, 0, v); this.$mod++; }
    remove(x) { return Number.isInteger(x) ? this.removeAt(x) : this.removeObj(x); }
    removeAt(i) { this.chk(i); const o = this.a.splice(i, 1)[0]; this.$mod++; return o; }
    removeObj(o) { const i = this.indexOf(o); if (i < 0) return false; this.a.splice(i, 1); this.$mod++; return true; }
    indexOf(o) { for (let i = 0; i < this.a.length; i++) if (rt.$objEq(this.a[i], o)) return i; return -1; }
    lastIndexOf(o) { for (let i = this.a.length - 1; i >= 0; i--) if (rt.$objEq(this.a[i], o)) return i; return -1; }
    contains(o) { return this.indexOf(o) >= 0; }
    clear() { this.a.length = 0; this.$mod++; }
    addAll(c) { let n = 0; for (const x of c) { this.a.push(x); n++; } this.$mod++; return n > 0; }
    removeAll(c) { const before = this.a.length; const other = Array.from(c); this.a = this.a.filter(x => !other.some(y => rt.$objEq(x, y))); this.$mod++; return this.a.length !== before; }
    retainAll(c) { const before = this.a.length; const other = Array.from(c); this.a = this.a.filter(x => other.some(y => rt.$objEq(x, y))); this.$mod++; return this.a.length !== before; }
    containsAll(c) { for (const x of c) if (!this.contains(x)) return false; return true; }
    removeIf(p) { const before = this.a.length; this.a = this.a.filter(x => !rt.$callFn(p, 'test', x)); this.$mod++; return this.a.length !== before; }
    forEach(f) { for (const x of this.a.slice()) rt.$callFn(f, 'accept', x); }
    iterator() { return new Iter(this); }
    listIterator() { return new Iter(this); }
    toArray() { const r = this.a.slice(); r.$elemType = 'Object'; return r; }
    subList(a, b) { if (a < 0 || b > this.a.length || a > b) throw new rt.IndexOutOfBoundsException('fromIndex ' + a + ', toIndex ' + b); return ArrayList.of(this.a.slice(a, b)); }
    sort(cmp) { rt.Collections.sort(this, cmp); }
    stream() { return rt.Stream.of(this.a); }
    getFirst() { if (!this.a.length) throw new rt.NoSuchElementException(); return this.a[0]; }
    getLast() { if (!this.a.length) throw new rt.NoSuchElementException(); return this.a[this.a.length - 1]; }
    removeFirst() { if (!this.a.length) throw new rt.NoSuchElementException(); this.$mod++; return this.a.shift(); }
    removeLast() { if (!this.a.length) throw new rt.NoSuchElementException(); this.$mod++; return this.a.pop(); }
    addFirst(v) { this.a.unshift(v); this.$mod++; }
    addLast(v) { this.a.push(v); this.$mod++; }
    peekFirst() { return this.a.length ? this.a[0] : null; }
    peekLast() { return this.a.length ? this.a[this.a.length - 1] : null; }
    pollFirst() { return this.a.length ? (this.$mod++, this.a.shift()) : null; }
    pollLast() { return this.a.length ? (this.$mod++, this.a.pop()) : null; }
    offer(v) { return this.add(v); }
    poll() { return this.pollFirst(); }
    peek() { return this.peekFirst(); }
    push(v) { this.addFirst(v); }
    pop() { return this.removeFirst(); }
    element() { return this.getFirst(); }
    equals(o) { if (!(o instanceof ArrayList) || o.a.length !== this.a.length) return false; for (let i = 0; i < this.a.length; i++) if (!rt.$objEq(this.a[i], o.a[i])) return false; return true; }
    hashCode() { let h = 1; for (const x of this.a) h = (31 * h + rt.$hashCode(x)) | 0; return h; }
    toString() { return '[' + this.a.map(x => x === this ? '(this Collection)' : rt.$str(x)).join(', ') + ']'; }
    [Symbol.iterator]() { return new Iter(this)[Symbol.iterator](); }
  }
  ArrayList.$interfaces = ['List', 'Collection', 'Iterable', 'Deque', 'Queue'];
  ArrayList.$javaName = 'ArrayList';
  rt.ArrayList = ArrayList;
  rt.$objEq = function (a, b) { if (a === b) return true; if (a === null || a === undefined || b === null || b === undefined) return false; if (a instanceof rt.Box) return a.equals(b); if (b instanceof rt.Box) return b.equals(a); if (typeof a === 'object' && typeof a.equals === 'function') return !!a.equals(b); return false; };

  class Stack extends ArrayList {
    push(v) { this.a.push(v); this.$mod++; return v; }
    pop() { if (!this.a.length) throw new rt.NoSuchElementException('Stack ist leer'); this.$mod++; return this.a.pop(); }
    peek() { if (!this.a.length) throw new rt.NoSuchElementException('Stack ist leer'); return this.a[this.a.length - 1]; }
    empty() { return this.a.length === 0; }
    search(o) { const i = this.lastIndexOf(o); return i < 0 ? -1 : this.a.length - i; }
  }
  Stack.$javaName = 'Stack'; rt.Stack = Stack;

  class PriorityQueue extends ArrayList {
    constructor(cmp) { super(); this.cmp = cmp || null; }
    add(v) { this.a.push(v); this.a.sort(rt.$comparatorFn(this.cmp)); this.$mod++; return true; }
    offer(v) { return this.add(v); }
    poll() { return this.a.length ? (this.$mod++, this.a.shift()) : null; }
    peek() { return this.a.length ? this.a[0] : null; }
    remove(x) { if (x === undefined) { if (!this.a.length) throw new rt.NoSuchElementException(); return this.poll(); } return this.removeObj(x); }
  }
  PriorityQueue.$javaName = 'PriorityQueue'; rt.PriorityQueue = PriorityQueue;

  class HashSet extends JObject {
    constructor(src) { super(); this.m = new Map(); this.$mod = 0; if (src) for (const x of src) this.add(x); }
    static of(items) { return new HashSet(items); }
    add(v) { const k = keyOf(v); if (this.m.has(k)) return false; this.m.set(k, v); this.$mod++; return true; }
    contains(v) { return this.m.has(keyOf(v)); }
    remove(v) { const r = this.m.delete(keyOf(v)); if (r) this.$mod++; return r; }
    removeObj(v) { return this.remove(v); }
    size() { return this.m.size; }
    isEmpty() { return this.m.size === 0; }
    clear() { this.m.clear(); this.$mod++; }
    addAll(c) { let ch = false; for (const x of c) ch = this.add(x) || ch; return ch; }
    removeAll(c) { let ch = false; for (const x of c) ch = this.remove(x) || ch; return ch; }
    retainAll(c) { const keep = new HashSet(c); let ch = false; for (const v of Array.from(this.m.values())) if (!keep.contains(v)) { this.remove(v); ch = true; } return ch; }
    containsAll(c) { for (const x of c) if (!this.contains(x)) return false; return true; }
    removeIf(p) { let ch = false; for (const v of Array.from(this.m.values())) if (rt.$callFn(p, 'test', v)) { this.remove(v); ch = true; } return ch; }
    forEach(f) { for (const v of Array.from(this.m.values())) rt.$callFn(f, 'accept', v); }
    iterator() { return new Iter(ArrayList.of(this.m.values())); }
    toArray() { const r = Array.from(this.m.values()); r.$elemType = 'Object'; return r; }
    stream() { return rt.Stream.of(Array.from(this.m.values())); }
    toString() { return '[' + Array.from(this.m.values()).map(rt.$str).join(', ') + ']'; }
    equals(o) { return o instanceof HashSet && o.size() === this.size() && this.containsAll(o); }
    [Symbol.iterator]() { return this.m.values(); }
  }
  HashSet.$interfaces = ['Set', 'Collection', 'Iterable']; HashSet.$javaName = 'HashSet'; rt.HashSet = HashSet;
  class TreeSet extends HashSet {
    constructor(src) { super(); this.cmp = null; if (src && typeof src === 'function') this.cmp = src; else if (src && src.compare) this.cmp = src; else if (src) for (const x of src) this.add(x); }
    sorted() { return Array.from(this.m.values()).sort(rt.$comparatorFn(this.cmp)); }
    first() { const s = this.sorted(); if (!s.length) throw new rt.NoSuchElementException(); return s[0]; }
    last() { const s = this.sorted(); if (!s.length) throw new rt.NoSuchElementException(); return s[s.length - 1]; }
    iterator() { return new Iter(ArrayList.of(this.sorted())); }
    toString() { return '[' + this.sorted().map(rt.$str).join(', ') + ']'; }
    toArray() { const r = this.sorted(); r.$elemType = 'Object'; return r; }
    [Symbol.iterator]() { return this.sorted()[Symbol.iterator](); }
  }
  TreeSet.$javaName = 'TreeSet'; rt.TreeSet = TreeSet;

  class MapEntry extends JObject {
    constructor(map, k, v) { super(); this.map = map; this.k = k; this.v = v; }
    getKey() { return this.k; } getValue() { return this.v; }
    setValue(v) { const o = this.v; this.v = v; this.map.put(this.k, v); return o; }
    toString() { return rt.$str(this.k) + '=' + rt.$str(this.v); }
  }
  MapEntry.$interfaces = ['Map.Entry']; rt.MapEntryImpl = MapEntry;
  class HashMap extends JObject {
    constructor(src) { super(); this.m = new Map(); if (src instanceof HashMap) for (const [k, e] of src.m) this.m.set(k, { k: e.k, v: e.v }); }
    static of(items) { const m = new HashMap(); for (let i = 0; i + 1 < items.length; i += 2) m.put(items[i], items[i + 1]); return m; }
    get(k) { const e = this.m.get(keyOf(k)); return e ? e.v : null; }
    getOrDefault(k, d) { const e = this.m.get(keyOf(k)); return e ? e.v : d; }
    put(k, v) { const kk = keyOf(k); const e = this.m.get(kk); if (e) { const o = e.v; e.v = v; return o; } this.m.set(kk, { k, v }); return null; }
    putIfAbsent(k, v) { const e = this.m.get(keyOf(k)); if (e && e.v !== null) return e.v; this.put(k, v); return null; }
    putAll(o) { for (const [, e] of o.m) this.put(e.k, e.v); }
    remove(k) { const kk = keyOf(k); const e = this.m.get(kk); if (!e) return null; this.m.delete(kk); return e.v; }
    containsKey(k) { return this.m.has(keyOf(k)); }
    containsValue(v) { for (const e of this.m.values()) if (rt.$objEq(e.v, v)) return true; return false; }
    size() { return this.m.size; } isEmpty() { return this.m.size === 0; } clear() { this.m.clear(); }
    keySet() { const s = new HashSet(); for (const e of this.m.values()) s.add(e.k); return s; }
    values() { return ArrayList.of(Array.from(this.m.values(), e => e.v)); }
    entrySet() { return ArrayList.of(Array.from(this.m.values(), e => new MapEntry(this, e.k, e.v))); }
    forEach(f) { for (const e of Array.from(this.m.values())) rt.$callFn(f, 'accept', e.k, e.v); }
    merge(k, v, f) { const old = this.get(k); const nv = old === null ? v : rt.$callFn(f, 'apply', old, v); if (nv === null) this.remove(k); else this.put(k, nv); return nv; }
    computeIfAbsent(k, f) { if (!this.containsKey(k)) { const v = rt.$callFn(f, 'apply', k); if (v !== null) this.put(k, v); return v; } return this.get(k); }
    toString() { return '{' + Array.from(this.m.values(), e => rt.$str(e.k) + '=' + rt.$str(e.v)).join(', ') + '}'; }
    equals(o) { if (!(o instanceof HashMap) || o.size() !== this.size()) return false; for (const e of this.m.values()) if (!o.containsKey(e.k) || !rt.$objEq(o.get(e.k), e.v)) return false; return true; }
  }
  HashMap.$interfaces = ['Map']; HashMap.$javaName = 'HashMap'; rt.HashMap = HashMap;
  class TreeMap extends HashMap {
    sortedEntries() { return Array.from(this.m.values()).sort((a, b) => rt.$naturalOrder(a.k, b.k)); }
    keySet() { const s = new TreeSet(); for (const e of this.m.values()) s.add(e.k); return s; }
    values() { return ArrayList.of(this.sortedEntries().map(e => e.v)); }
    entrySet() { return ArrayList.of(this.sortedEntries().map(e => new MapEntry(this, e.k, e.v))); }
    firstKey() { const s = this.sortedEntries(); if (!s.length) throw new rt.NoSuchElementException(); return s[0].k; }
    lastKey() { const s = this.sortedEntries(); if (!s.length) throw new rt.NoSuchElementException(); return s[s.length - 1].k; }
    toString() { return '{' + this.sortedEntries().map(e => rt.$str(e.k) + '=' + rt.$str(e.v)).join(', ') + '}'; }
  }
  TreeMap.$javaName = 'TreeMap'; rt.TreeMap = TreeMap;

  rt.$naturalOrder = function (a, b) {
    if (a === null || b === null) throw new rt.NullPointerException('Vergleich mit null');
    if (a instanceof rt.Box) a = a.v; if (b instanceof rt.Box) b = b.v;
    if (typeof a === 'number' || typeof a === 'boolean') return rt.$cmp(a, b);
    if (typeof a === 'string') return rt.$strCompare(a, b);
    if (a instanceof rt.Enum) return a.$ordinal - b.$ordinal;
    if (typeof a.compareTo === 'function') return a.compareTo(b);
    throw new rt.ClassCastException('class ' + rt.$className(a.constructor) + ' cannot be cast to class java.lang.Comparable (compareTo fehlt / implements Comparable fehlt)');
  };
  rt.$comparatorFn = function (cmp) { if (!cmp) return rt.$naturalOrder; if (typeof cmp === 'function') return (a, b) => cmp(a, b); return (a, b) => cmp.compare(a, b); };
  rt.$reversedComparator = cmp => { const f = rt.$comparatorFn(cmp); return (a, b) => f(b, a); };
  rt.$comparingInt = f => (a, b) => rt.$cmp(rt.$callFn(f, 'applyAsInt', a), rt.$callFn(f, 'applyAsInt', b));
  rt.$comparing = f => (a, b) => rt.$naturalOrder(rt.$callFn(f, 'apply', a), rt.$callFn(f, 'apply', b));
  rt.$thenComparing = (c1, c2) => { const f1 = rt.$comparatorFn(c1), f2 = rt.$comparatorFn(c2); return (a, b) => f1(a, b) || f2(a, b); };
  rt.Collections = {
    sort(list, cmp) { if (list === null) throw new rt.NullPointerException(); list.a.sort(rt.$comparatorFn(cmp)); list.$mod++; },
    shuffle(list, rnd) { const a = list.a; for (let i = a.length - 1; i > 0; i--) { const j = rnd ? rnd.nextInt(i + 1) : Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } list.$mod++; },
    reverse(list) { list.a.reverse(); list.$mod++; },
    max(c) { const arr = Array.from(c); if (!arr.length) throw new rt.NoSuchElementException(); return arr.reduce((m, x) => rt.$naturalOrder(x, m) > 0 ? x : m); },
    min(c) { const arr = Array.from(c); if (!arr.length) throw new rt.NoSuchElementException(); return arr.reduce((m, x) => rt.$naturalOrder(x, m) < 0 ? x : m); },
    swap(list, i, j) { list.chk(i); list.chk(j); [list.a[i], list.a[j]] = [list.a[j], list.a[i]]; },
    frequency(c, o) { let n = 0; for (const x of c) if (rt.$objEq(x, o)) n++; return n; },
  };
  rt.Arrays = {
    toString(a, kind) { if (a === null) return 'null'; return '[' + a.map(x => kind === 'char' ? String.fromCharCode(x) : kind === 'double' ? rt.$dstr(x) : rt.$str(x)).join(', ') + ']'; },
    deepToString(a) { if (a === null) return 'null'; return '[' + a.map(x => Array.isArray(x) ? rt.Arrays.deepToString(x) : rt.$str(x)).join(', ') + ']'; },
    sort(a, cmp) { if (a === null) throw new rt.NullPointerException(); if (a.length && typeof a[0] === 'number' && !cmp) a.sort((x, y) => x - y); else a.sort(rt.$comparatorFn(cmp)); },
    sortRange(a, from, to) { const part = a.slice(from, to).sort((x, y) => x - y); for (let i = 0; i < part.length; i++) a[from + i] = part[i]; },
    copyOf(a, n, def) { const r = a.slice(0, n); while (r.length < n) r.push(def); r.$elemType = a.$elemType; return r; },
    equals(a, b) { if (a === b) return true; if (a === null || b === null || a.length !== b.length) return false; for (let i = 0; i < a.length; i++) if (!rt.$objEq(a[i], b[i]) && a[i] !== b[i]) return false; return true; },
    binarySearch(a, key) { let lo = 0, hi = a.length - 1; while (lo <= hi) { const mid = (lo + hi) >>> 1; if (a[mid] < key) lo = mid + 1; else if (a[mid] > key) hi = mid - 1; else return mid; } return -(lo + 1); },
  };
  rt.Objects = {};

  class Optional extends JObject {
    constructor(v) { super(); this.v = v; }
    static of(v) { if (v === null) throw new rt.NullPointerException(); return new Optional(v); }
    static ofNullable(v) { return new Optional(v); }
    static empty() { return new Optional(null); }
    isPresent() { return this.v !== null; } isEmpty() { return this.v === null; }
    get() { if (this.v === null) throw new rt.NoSuchElementException('No value present'); return this.v; }
    orElse(d) { return this.v === null ? d : this.v; }
    ifPresent(f) { if (this.v !== null) rt.$callFn(f, 'accept', this.v); }
    toString() { return this.v === null ? 'Optional.empty' : 'Optional[' + rt.$str(this.v) + ']'; }
  }
  rt.Optional = Optional;
  class Stream extends JObject {
    constructor(a) { super(); this.a = a; }
    static of(a) { return new Stream(Array.from(a)); }
    static range(a, b) { const r = []; for (let i = a; i < b; i++) r.push(i); return new Stream(r); }
    filter(p) { return new Stream(this.a.filter(x => rt.$callFn(p, 'test', x))); }
    map(f) { return new Stream(this.a.map(x => rt.$callFn(f, 'apply', x))); }
    forEach(f) { for (const x of this.a) rt.$callFn(f, 'accept', x); }
    count() { return this.a.length; }
    toList() { return ArrayList.of(this.a); }
    toArray() { const r = this.a.slice(); r.$elemType = 'Object'; return r; }
    sorted(cmp) { return new Stream(this.a.slice().sort(rt.$comparatorFn(cmp))); }
    findFirst() { return this.a.length ? Optional.of(this.a[0]) : Optional.empty(); }
    anyMatch(p) { return this.a.some(x => rt.$callFn(p, 'test', x)); }
    allMatch(p) { return this.a.every(x => rt.$callFn(p, 'test', x)); }
    noneMatch(p) { return !this.anyMatch(p); }
    limit(n) { return new Stream(this.a.slice(0, n)); }
    distinct() { return new Stream(Array.from(new HashSet(this.a))); }
    sum() { return this.a.reduce((s, x) => s + x, 0); }
    average() { return this.a.length ? Optional.of(this.sum() / this.a.length) : Optional.empty(); }
    max(cmp) { return this.a.length ? Optional.of(this.a.reduce((m, x) => rt.$comparatorFn(cmp)(x, m) > 0 ? x : m)) : Optional.empty(); }
    min(cmp) { return this.a.length ? Optional.of(this.a.reduce((m, x) => rt.$comparatorFn(cmp)(x, m) < 0 ? x : m)) : Optional.empty(); }
    reduce(f) { return this.a.length ? Optional.of(this.a.reduce((acc, x) => rt.$callFn(f, 'apply', acc, x))) : Optional.empty(); }
    reduce2(init, f) { return this.a.reduce((acc, x) => rt.$callFn(f, 'apply', acc, x), init); }
  }
  rt.Stream = Stream; rt.Collectors = {};

  class StringBuilder extends JObject {
    constructor(s) { super(); this.s = s === undefined || s === null || typeof s === 'number' ? '' : String(s); }
    append(x) { this.s += x; return this; }
    insert(i, x) { this.s = this.s.slice(0, i) + x + this.s.slice(i); return this; }
    reverse() { this.s = Array.from(this.s).reverse().join(''); return this; }
    length() { return this.s.length; }
    toString() { return this.s; }
    deleteCharAt(i) { if (i < 0 || i >= this.s.length) throw new rt.StringIndexOutOfBoundsException('index ' + i + ',length ' + this.s.length); this.s = this.s.slice(0, i) + this.s.slice(i + 1); return this; }
    delete(a, b) { this.s = this.s.slice(0, a) + this.s.slice(Math.min(b, this.s.length)); return this; }
    setLength(n) { this.s = this.s.slice(0, n).padEnd(n, '\0'); }
    setCharAt(i, c) { if (i < 0 || i >= this.s.length) throw new rt.StringIndexOutOfBoundsException('index ' + i); this.s = this.s.slice(0, i) + String.fromCharCode(c) + this.s.slice(i + 1); }
  }
  rt.StringBuilder = StringBuilder;

  // java.util.Random (LCG like Java's for reproducibility with seeds)
  class Random extends JObject {
    constructor(seed) { super(); this.setSeed(seed === undefined ? Date.now() ^ Math.floor(Math.random() * 1e9) : seed); }
    setSeed(seed) { this.seed = (BigInt(Math.trunc(seed)) ^ 0x5DEECE66Dn) & ((1n << 48n) - 1n); this.haveGauss = false; }
    nextBits(bits) { this.seed = (this.seed * 0x5DEECE66Dn + 0xBn) & ((1n << 48n) - 1n); return Number(BigInt.asIntN(32, this.seed >> BigInt(48 - bits))); }
    nextInt(n) {
      if (n === undefined) return this.nextBits(32);
      if (n <= 0) throw new rt.IllegalArgumentException('bound must be positive');
      if ((n & -n) === n) return Number((BigInt(n) * BigInt(this.nextBits(31))) >> 31n);
      let bits, val; do { bits = this.nextBits(31); val = bits % n; } while (bits - val + (n - 1) < 0 || bits - val + (n - 1) > 2147483647); return val;
    }
    nextIntRange(a, b) { return a + this.nextInt(b - a); }
    nextDouble() { return (this.nextBits(26) * 134217728 + this.nextBits(27)) / 9007199254740992; }
    nextBoolean() { return this.nextBits(1) !== 0; }
    nextLong() { return this.nextBits(32) * 4294967296 + this.nextBits(32); }
    nextGaussian() { if (this.haveGauss) { this.haveGauss = false; return this.nextGauss; } let v1, v2, s; do { v1 = 2 * this.nextDouble() - 1; v2 = 2 * this.nextDouble() - 1; s = v1 * v1 + v2 * v2; } while (s >= 1 || s === 0); const mul = Math.sqrt(-2 * Math.log(s) / s); this.nextGauss = v2 * mul; this.haveGauss = true; return v1 * mul; }
  }
  rt.Random = Random;

  // Enum base
  class Enum extends JObject {
    constructor(name, ordinal) { super(); this.$name = name; this.$ordinal = ordinal; }
    name() { return this.$name; } ordinal() { return this.$ordinal; } toString() { return this.$name; }
    compareTo(o) { return this.$ordinal - o.$ordinal; }
    static $valueOf(cls, s) { const v = cls.values().find(x => x.$name === s); if (!v) throw new rt.IllegalArgumentException('No enum constant ' + rt.$className(cls) + '.' + s); return v; }
  }
  rt.Enum = Enum;

  // System / IO
  class PrintStream extends JObject {
    constructor(kind) { super(); this.kind = kind; this.buf = ''; }
    print(s) { this.buf += s; const i = this.buf.lastIndexOf('\n'); if (i >= 0) { rt.$out(this.buf.slice(0, i + 1), this.kind); this.buf = this.buf.slice(i + 1); } else if (this.buf.length > 2000) { rt.$out(this.buf, this.kind); this.buf = ''; } else { rt.$outPartial && rt.$outPartial(this.buf, this.kind); } }
    println(s) { this.print(s + '\n'); }
    printf(fmt, args) { this.print(rt.$format(fmt, args)); return this; }
    flush() { if (this.buf) { rt.$out(this.buf, this.kind); this.buf = ''; } }
  }
  rt.PrintStream = PrintStream;
  rt.$out = function (s, kind) { console.log(s); }; // replaced by the IDE
  rt.$outPartial = null;
  rt.System = { out: new PrintStream('out'), err: new PrintStream('err'), in: {} };
  rt.$flushOut = function () { rt.System.out.flush(); rt.System.err.flush(); };
  rt.InputStream = class { };
  rt.Scanner = class Scanner extends JObject {
    constructor(src) { super(); this.src = typeof src === 'string' ? src : null; this.tokens = this.src !== null ? this.src.split(/\s+/).filter(Boolean) : null; }
    nextLine() { if (this.src !== null) { const i = this.src.indexOf('\n'); const l = i < 0 ? this.src : this.src.slice(0, i); this.src = i < 0 ? '' : this.src.slice(i + 1); return l; } return rt.$syncInput('Eingabe:'); }
    next() { if (this.tokens) return this.tokens.shift(); return rt.$syncInput('Eingabe:'); }
    nextInt() { const t = this.next(); try { return rt.$parseInt(t); } catch (e) { throw new rt.InputMismatchException('For input string: "' + t + '"'); } }
    nextDouble() { return rt.$parseDouble(this.next()); }
    nextBoolean() { return rt.$parseBoolean(this.next()); }
    hasNext() { return this.tokens ? this.tokens.length > 0 : true; }
    hasNextInt() { return this.tokens ? /^[+-]?\d+$/.test(this.tokens[0] || '') : true; }
    hasNextLine() { return this.tokens ? this.src.length > 0 : true; }
    close() { }
  };
  rt.$syncInput = function (prompt) { const r = window.prompt(prompt); return r === null ? '' : r; };
  rt.$threadSleep = function (ms) { /* no-op in browser; Greenfoot.delay is the proper way */ };
  rt.$getProperty = k => ({ 'line.separator': '\n', 'user.name': 'student', 'os.name': navigator.platform, 'java.version': '17-webgreenfoot' })[k] || null;

  // Run a possibly-generator result synchronously (used from constructors, lambdas, toString ...)
  rt.$isGen = v => v !== null && typeof v === 'object' && typeof v.next === 'function' && typeof v[Symbol.iterator] === 'function' && !(v instanceof Iter);
  rt.$runSync = function (v) {
    if (!rt.$isGen(v)) return v;
    let r = v.next();
    while (!r.done) {
      const y = r.value;
      let resume;
      if (y === rt.$PREEMPT) { rt.$sliceEnd = performance.now() + (rt.SLICE_MS || 4); r = v.next(); continue; } // Thread-Modus: hier ohne Wechsel weiterlaufen
      if (rt.Block && y instanceof rt.Block) { let val, err = null; try { val = rt.$awaitSync(y); } catch (e) { err = e; } r = err ? v.throw(err) : v.next(val); continue; }
      if (y && y.ask !== undefined) resume = rt.$syncInput(y.ask);
      else if (y && y.sleep !== undefined) resume = undefined; // Thread.sleep in Konstruktor/Lambda: ohne Pause
      else if (y && y.delay !== undefined) { if (!rt.$warnedSyncDelay) { rt.$warnedSyncDelay = true; rt.System.err.println('Hinweis: Greenfoot.delay() wirkt nur in act() und daraus aufgerufenen Methoden, nicht in Konstruktoren oder Lambdas.'); } resume = undefined; }
      r = v.next(resume);
    }
    return r.value;
  };
  rt.$asyncHook = function (v) { return v; };
})();
(function () {
  const rt = WG.rt;
  rt.$ainc = function (a, i, delta, postfix, kind) {
    rt.$achk(a, i);
    const old = a[i]; let nv = old + delta;
    if (kind === 'int') nv = nv | 0; else if (kind === 'char') nv = nv & 0xFFFF; else if (kind === 'byte') nv = (nv << 24) >> 24; else if (kind === 'short') nv = (nv << 16) >> 16;
    a[i] = nv; return postfix ? old : nv;
  };
  rt.$toGen = function (v) { if (rt.$isGen(v)) return v; return (function* () { return v; })(); };
  rt.$newDyn = function (cls, args) { if (cls.$javaName !== undefined && cls.prototype && cls.prototype.$ctor0 !== undefined || cls.toString().startsWith('class')) { return new cls(0, ...args); } return new cls(...args); };
  rt.$mixin = function (cls, defaults) { for (const k of Object.keys(defaults || {})) if (!(k in cls.prototype)) cls.prototype[k] = defaults[k]; };
})();
