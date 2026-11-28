/* W9K Worlds – Compiler Teil 1: Typen, Klassendeklarationen, Member-Auflösung */
(function () {
  'use strict';
  window.WG = window.WG || {};
  const TY = WG.types;
  const LIB = TY.LIB;

  class JavaCompileError extends Error {
    constructor(message, file, line, col) { super(message); this.name = 'JavaCompileError'; this.file = file; this.line = line; this.col = col; }
  }
  WG.JavaCompileError = JavaCompileError;

  const JS_RESERVED = new Set(['arguments', 'eval', 'function', 'var', 'let', 'yield', 'await', 'delete', 'typeof', 'in', 'of', 'with', 'export', 'debugger', 'undefined', 'NaN', 'Infinity', 'prototype', 'constructor', 'async', 'window', 'document', 'rt', 'gf', 'Math', 'String', 'Number', 'Object', 'Array', 'Symbol', 'Map', 'Set', 'Error', 'JSON', 'Date', 'console', 'performance', 'name', 'length', '__proto__', 'then', 'valueOf', 'hasOwnProperty', 'apply', 'call', 'bind', 'toString', 'equals', 'hashCode', 'getClass']);
  const JS_RESERVED_LOCAL = new Set(['arguments', 'eval', 'function', 'var', 'let', 'yield', 'await', 'delete', 'typeof', 'in', 'of', 'with', 'export', 'debugger', 'undefined', 'NaN', 'Infinity', 'async', 'window', 'document', 'rt', 'gf', 'Math', 'String', 'Number', 'Object', 'Array', 'Symbol', 'Map', 'Set', 'Error', 'JSON', 'Date', 'console', 'performance', 'Function', 'Boolean', 'RegExp', 'BigInt', 'Promise', 'Infinity']);
  function safeLocal(n) { return JS_RESERVED_LOCAL.has(n) ? n + '$' : n; }
  function safeMember(n) { return JS_RESERVED.has(n) ? n + '$' : n; }

  // ---------------- type helpers ----------------
  const NUMERIC_RANK = { byte: 1, short: 2, char: 2, int: 3, long: 4, float: 5, double: 6 };
  const t = {
    isPrim: x => x && TY.PRIMS.has(x.name),
    isNumeric: x => x && NUMERIC_RANK[x.name] !== undefined,
    isIntegral: x => x && ['byte', 'short', 'char', 'int', 'long'].includes(x.name),
    isUnknown: x => !x || x.name === '?',
    isNull: x => x && x.name === 'null',
    isArray: x => x && x.name === 'Array',
    isString: x => x && x.name === 'String',
    isBoolean: x => x && x.name === 'boolean',
    isVoid: x => x && x.name === 'void',
    isRef: x => x && !TY.PRIMS.has(x.name),
    unbox(x) { if (!x) return x; const p = TY.BOXES[x.name]; return p ? { name: p } : x; },
    box(x) { if (!x) return x; const b = TY.UNBOX[x.name]; return b ? { name: b, args: [] } : x; },
    numericOrUnboxed(x) { const u = t.unbox(x); return t.isNumeric(u) ? u : null; },
    promote(a, b) {
      a = t.unbox(a); b = t.unbox(b);
      if (t.isUnknown(a) || t.isUnknown(b)) return TY.UNKNOWN;
      if (a.name === 'double' || b.name === 'double') return TY.DOUBLE;
      if (a.name === 'float' || b.name === 'float') return TY.FLOAT;
      if (a.name === 'long' || b.name === 'long') return TY.LONG;
      return TY.INT;
    },
    str(x) {
      if (!x) return '?';
      if (x.name === 'Array') return t.str(x.elem) + '[]';
      if (x.name === '$class') return 'Klasse ' + x.cls.name;
      if (x.args && x.args.length) return x.name + '<' + x.args.map(t.str).join(', ') + '>';
      return x.name;
    },
    eq(a, b) { if (!a || !b) return false; if (a.name !== b.name) return false; if (a.name === 'Array') return t.eq(a.elem, b.elem); return true; },
    defaultValue(x) { if (!x) return 'null'; if (x.name === 'boolean') return 'false'; if (t.isNumeric(x)) return '0'; return 'null'; },
    elemTypeName(x) { if (!x) return 'Object'; if (x.name === 'Array') return t.elemTypeName(x.elem) + '[]'; return x.name === '?' ? 'Object' : x.name; },
  };

  // Levenshtein for suggestions
  function lev(a, b) {
    const m = a.length, n = b.length; if (!m) return n; if (!n) return m;
    const d = Array.from({ length: m + 1 }, (_, i) => [i, ...new Array(n).fill(0)]);
    for (let j = 1; j <= n; j++) d[0][j] = j;
    for (let i = 1; i <= m; i++) for (let j = 1; j <= n; j++) d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1].toLowerCase() === b[j - 1].toLowerCase() ? (a[i - 1] === b[j - 1] ? 0 : 0.5) : 1));
    return d[m][n];
  }
  function suggest(name, candidates) {
    let best = null, bd = 2.5;
    for (const c of new Set(candidates)) { const d = lev(name, c); if (d < bd && c !== name) { bd = d; best = c; } }
    return best;
  }

  const HOOKS = new Set(['act', 'addedToWorld', 'started', 'stopped']);

  // Paket jeder Bibliotheksklasse – für die Einstellung „Imports wie in Java prüfen“ (strictImports)
  const LIB_PACKAGES = (() => {
    const m = {}, add = (pkg, names) => { for (const n of names.split(/\s+/).filter(Boolean)) (m[n] = m[n] || []).push(pkg); };
    add('java.lang', 'Object Class String CharSequence Comparable Iterable Runnable StringBuilder Math Number Integer Long Double Float Short Byte Boolean Character System Thread Enum Record Throwable StackTraceElement Exception Error RuntimeException ' +
      'ArithmeticException ArrayIndexOutOfBoundsException AssertionError ClassCastException ClassNotFoundException CloneNotSupportedException IllegalAccessException IllegalArgumentException IllegalMonitorStateException IllegalStateException ' +
      'IllegalThreadStateException IndexOutOfBoundsException InstantiationException InterruptedException NegativeArraySizeException NullPointerException NumberFormatException OutOfMemoryError StackOverflowError StringIndexOutOfBoundsException UnsupportedOperationException');
    add('java.util', 'Comparator Collection List Set Queue Deque Iterator ListIterator ArrayList LinkedList Stack Vector ArrayDeque PriorityQueue HashSet LinkedHashSet TreeSet Map HashMap LinkedHashMap TreeMap Hashtable Collections Arrays Random Objects Optional Scanner ' +
      'ConcurrentModificationException InputMismatchException NoSuchElementException EventListener EventObject');
    add('java.util.Map', 'Entry');
    add('java.util.function', 'BiConsumer BiFunction BinaryOperator Consumer Function IntBinaryOperator IntConsumer IntFunction IntPredicate IntUnaryOperator Predicate Supplier ToIntFunction UnaryOperator');
    add('java.util.stream', 'Stream IntStream Collectors');
    add('java.io', 'PrintStream InputStream BufferedReader BufferedWriter EOFException IOException InputStreamReader OutputStream OutputStreamWriter PrintWriter Reader Writer');
    add('java.net', 'BindException ConnectException InetAddress ServerSocket Socket SocketException SocketTimeoutException UnknownHostException');
    add('java.awt', 'AWTEvent BasicStroke BorderLayout Color Component Container Dimension EventQueue FlowLayout Font FontMetrics Frame Graphics Graphics2D GridLayout Image Insets LayoutManager Point Polygon Rectangle RenderingHints Shape Stroke Toolkit Window');
    add('java.awt.event', 'ActionEvent ActionListener ItemEvent ItemListener');
    add('java.awt.geom', 'Ellipse2D Line2D Point2D Rectangle2D RectangularShape');
    add('java.awt.image', 'BufferedImage ImageObserver');
    add('javax.swing', 'AbstractButton BorderFactory BoxLayout ButtonGroup DefaultListModel Icon ImageIcon JButton JCheckBox JComboBox JComponent JFrame JLabel JList JOptionPane JPanel JPasswordField JProgressBar JRadioButton JScrollBar JScrollPane JSlider ' +
      'JTextArea JTextField JToggleButton JViewport ListModel ListSelectionModel ScrollPaneConstants SwingConstants SwingUtilities UIManager UnsupportedLookAndFeelException WindowConstants');
    add('javax.swing.border', 'BevelBorder Border CompoundBorder EmptyBorder EtchedBorder LineBorder TitledBorder');
    add('javax.swing.event', 'ChangeEvent ChangeListener ListSelectionEvent ListSelectionListener');
    add('javax.swing.text', 'JTextComponent');
    add('greenfoot', 'Greenfoot Actor World GreenfootImage GreenfootSound MouseInfo UserInfo Color Font');
    return m;
  })();
  class CompilerCore {
    constructor(files, options) {
      this.files = files; // {filename: source}
      this.options = options || {};
      this.classes = {}; // user class descriptors by name
      this.errors = [];
      this.units = [];
    }

    err(msg, node, file) {
      throw new JavaCompileError(msg, file || (node && node.$file) || this.curFile, node ? node.line : 0, node ? node.col : 0);
    }

    // ---------- lookup ----------
    findClass(name) {
      if (!name) return null;
      if (this.classes[name]) return this.classes[name];
      if (LIB[name]) return LIB[name];
      const dot = name.lastIndexOf('.');
      if (dot >= 0) return this.findClass(name.slice(dot + 1));
      return null;
    }
    superOf(cls) { if (!cls || !cls.superName) return null; return cls.isLib ? (LIB[cls.superName] || this.findClass(cls.superName)) : this.findClass(cls.superName); }
    /** Klasse zu einem Typ: Typen aus der Bibliotheksbeschreibung zeigen immer auf die Bibliotheksklasse (auch wenn das Projekt z. B. eine eigene 'List' hat) */
    clsOf(type) { if (!type) return null; if (type.lib && LIB[type.name]) return LIB[type.name]; return this.findClass(type.name); }
    *hierarchy(cls) { // class chain then interfaces
      const seen = new Set();
      const stack = [];
      let c = cls;
      while (c) { if (seen.has(c.name)) break; seen.add(c.name); stack.push(c); c = c.superName ? this.superOf(c) : null; }
      const libOnly = cls && cls.isLib;
      for (const s of stack) yield s;
      // interfaces (breadth)
      const q = []; for (const s of stack) for (const i of (s.interfaces || [])) q.push(i);
      while (q.length) { const n = q.shift(); const nm = typeof n === 'string' ? n : n.name; const ic = libOnly ? (LIB[nm] || this.findClass(nm)) : this.findClass(nm); if (!ic || seen.has(ic.name)) continue; seen.add(ic.name); yield ic; for (const i of ic.interfaces) q.push(i); if (ic.superName && ic.superName !== 'Object') q.push(ic.superName); }
      if (!seen.has('Object')) yield LIB.Object;
    }
    isSubclassOf(cls, ancestorName) {
      if (!cls) return false;
      for (const c of this.hierarchy(cls)) if (c.name === ancestorName) return true;
      return false;
    }
    isTypeSubOf(type, ancestorName) { // type: Type
      if (!type || type.name === '?' ) return true;
      if (type.name === ancestorName) return true;
      const c = this.clsOf(type);
      return c ? this.isSubclassOf(c, ancestorName) : false;
    }
    findField(cls, name) {
      for (const c of this.hierarchy(cls)) { if (c.fields && c.fields[name]) return c.fields[name]; }
      return null;
    }
    allMethodsNamed(cls, name) {
      const res = [];
      for (const c of this.hierarchy(cls)) for (const m of c.methods) if (m.name === name) { if (!res.some(r => this.sameSig(r, m))) res.push(m); }
      return res;
    }
    allMethodNames(cls) { const s = new Set(); for (const c of this.hierarchy(cls)) for (const m of c.methods) s.add(m.name); return [...s]; }
    allFieldNames(cls) { const s = new Set(); for (const c of this.hierarchy(cls)) for (const f of Object.keys(c.fields || {})) s.add(f); return [...s]; }
    sameSig(a, b) {
      if (a.name !== b.name || a.params.length !== b.params.length) return false;
      for (let i = 0; i < a.params.length; i++) { const pa = a.params[i], pb = b.params[i]; if (pa.name !== pb.name && !(t.isUnknown(pa) || t.isUnknown(pb) || pa.isTypeVar || pb.isTypeVar)) return false; if (pa.name === 'Array' && pb.name === 'Array' && !t.eq(pa, pb)) return false; }
      return true;
    }

    // ---------- assignability ----------
    isAssignable(from, to, fromNode, strict) {
      if (!from || !to) return true;
      if (strict && !t.isUnknown(from) && !t.isUnknown(to) && !t.isNull(from) && t.isPrim(from) !== t.isPrim(to)) return false;
      if (t.isUnknown(from) || t.isUnknown(to) || to.isTypeVar || from.isTypeVar) return true;
      if (from.name === '$class' || to.name === '$class') return false;
      if (t.isVoid(from)) return false;
      if (t.isNull(from)) return !t.isPrim(to);
      if (t.isPrim(to)) {
        const f = t.unbox(from);
        if (!t.isPrim(f)) return false;
        if (f.name === to.name) return true;
        if (to.name === 'boolean' || f.name === 'boolean') return false;
        // int constant to byte/short/char
        if (fromNode && fromNode.node === 'literal' && fromNode.litType === 'int' && ['byte', 'short', 'char'].includes(to.name)) return true;
        if (fromNode && fromNode.node === 'literal' && fromNode.litType === 'char' && ['byte', 'short'].includes(to.name)) return true;
        if (f.name === 'char') return ['int', 'long', 'float', 'double'].includes(to.name);
        if (to.name === 'char') return false;
        return NUMERIC_RANK[f.name] < NUMERIC_RANK[to.name];
      }
      // to is reference
      if (t.isPrim(from)) {
        const b = t.box(from);
        if (to.name === 'Object' || to.name === 'Number' && from.name !== 'boolean' && from.name !== 'char' || to.name === 'Comparable') return true;
        if (b.name === to.name) return true;
        // int literal -> Character/Byte/Short? rare; allow int -> Integer/Long/Double? Java doesn't widen+box. allow int->Long/Double leniently? no.
        return false;
      }
      if (to.name === 'Object') return true;
      if (t.isArray(from) || t.isArray(to)) {
        if (!(t.isArray(from) && t.isArray(to))) return to.name === 'Object' || to.name === 'Cloneable' || to.name === 'Serializable';
        if (t.isPrim(from.elem) || t.isPrim(to.elem)) return from.elem.name === to.elem.name;
        return this.isAssignable(from.elem, to.elem);
      }
      if (from.name === to.name) return true;
      if (from.name === 'String') return ['CharSequence', 'Comparable'].includes(to.name);
      const fc = this.clsOf(from);
      if (!fc) return true; // unknown class: lenient
      const tcls = this.clsOf(to);
      if (!tcls) return true; // unresolved type variable
      if (fc.isLib !== tcls.isLib && fc.name === tcls.name) return false; // eigene Klasse 'List' vs. java.util.List
      if (this.isSubclassOf(fc, to.name)) return true;
      // functional lambda marker
      if (from.name === '$lambda') { const tc = this.clsOf(to); return !!(tc && tc.isInterface); }
      return false;
    }
    // Explicit cast permitted?
    isCastable(from, to) {
      if (t.isUnknown(from) || t.isUnknown(to)) return true;
      if (t.isPrim(to) && to.name !== 'boolean') { const f = t.unbox(from); return t.isNumeric(f) || t.isUnknown(f) || from.name === 'Object' || from.name === 'Number'; }
      if (t.isPrim(to)) return t.unbox(from).name === 'boolean' || from.name === 'Object';
      if (t.isPrim(from)) return this.isAssignable(from, to);
      if (this.isAssignable(from, to) || this.isAssignable(to, from)) return true;
      const fc = this.clsOf(from), tc = this.clsOf(to);
      if ((fc && fc.isInterface) || (tc && tc.isInterface)) return true;
      if (!fc || !tc) return true;
      return false;
    }

    // ---------- type resolution ----------
    resolveType(ast, ctx) {
      if (!ast) return TY.UNKNOWN;
      let base;
      const name = ast.name;
      if (name === 'var') base = { name: 'var' };
      else if (TY.PRIMS.has(name)) base = { name };
      else if (ctx && ctx.typeVars && ctx.typeVars.has(name)) base = { name: '?', isTypeVar: true, varName: name };
      else {
        let cls = this.resolveClassName(name, ctx, ast);
        if (!cls) {
          const sug = suggest(name, [...Object.keys(this.classes), ...Object.keys(LIB)].filter(n => !n.includes('.')));
          if (WG.UNSUPPORTED_LIB_TYPES && WG.UNSUPPORTED_LIB_TYPES.has(name)) this.err(`Klasse '${name}' (${WG.UNSUPPORTED_LIB_TYPES.get(name)}) ist in ${WG.APP_NAME || 'W9K Classes'} (noch) nicht verfügbar`, ast);
          this.err(`Klasse oder Typ '${name}' wurde nicht gefunden` + (sug ? ` – meintest du '${sug}'?` : (name[0] === name[0].toLowerCase() ? ' (Typnamen beginnen in Java groß; ist hier ein Tippfehler bei einem primitiven Typ wie int/double/boolean?)' : '')), ast);
        }
        base = { name: cls.name, args: (ast.args || []).map(a => this.resolveType(a, ctx)) };
        if (cls.isLib && this.classes[cls.name]) base.lib = true; // zeigt auf die Bibliotheksklasse, nicht auf die gleichnamige Projektklasse
      }
      let r = base;
      for (let i = 0; i < (ast.dims || 0); i++) r = { name: 'Array', elem: r };
      return r;
    }
    resolveClassName(name, ctx, node) {
      // nested classes of current/outer classes
      if (ctx) {
        let c = ctx.cls;
        while (c) {
          const nested = this.classes[c.name + '.' + name];
          if (nested) return nested;
          for (const h of this.hierarchy(c)) { const n2 = this.classes[h.name + '.' + name]; if (n2) return n2; }
          c = c.outer;
        }
        if (ctx.localClasses) { let s = ctx; while (s) { if (s.localClasses && s.localClasses[name]) return s.localClasses[name]; s = s.parentCtx; } }
      }
      if (!this.classes[name] && this.options.strictImports && !name.includes('.') && !(node && node.qualified)) { // voll qualifiziert (java.util.Random) braucht keinen import
        const lib = this.findClass(name);
        if (lib && lib.isLib && !this.libVisible(name)) {
          const pk = LIB_PACKAGES[name][0];
          this.err(`Klasse '${name}' ist nicht importiert – am Dateianfang ergänzen: import ${pk}.${name};  (oder import ${pk}.*;)`, node);
        }
      }
      // Projektklasse mit gleichem Namen wie eine Bibliotheksklasse (z. B. die NRW-Abiturklassen List, Queue, Stack):
      // wie in Java gewinnt die eigene Klasse – außer die Datei importiert die Bibliotheksklasse ausdrücklich (import java.util.Queue;)
      if (this.classes[name]) { const li = (node && node.qualified && LIB[name]) || this.importedLib(name); if (li) return li; } // java.util.Queue voll qualifiziert
      return this.findClass(name);
    }
    /** strictImports: Ist die Bibliotheksklasse in der aktuellen Datei sichtbar (java.lang, Einzel- oder Stern-Import)? */
    libVisible(name) {
      const pkgs = LIB_PACKAGES[name];
      if (!pkgs || pkgs.includes('java.lang')) return true; // Paket unbekannt → nicht anmahnen
      const cu = this.unitsByFile && this.unitsByFile[this.curFile];
      for (const im of (cu && cu.imports) || []) {
        if (im.isStatic) continue;
        for (const p of pkgs) if (im.star ? im.name === p : im.name === p + '.' + name) return true;
      }
      return false;
    }
    /** Bibliotheksklasse, die die aktuelle Datei per Einzel-Import (kein *, kein static) einbindet */
    importedLib(name) {
      const cu = this.unitsByFile && this.unitsByFile[this.curFile];
      if (!cu || !LIB[name]) return null;
      for (const im of cu.imports || []) if (!im.isStatic && !im.star && String(im.name).split('.').pop() === name) return LIB[name];
      return null;
    }

    // ---------- generics ----------
    typeArgMap(recvType, cls) {
      const map = new Map();
      if (!cls || !cls.typeParams || !cls.typeParams.length) return map;
      if (recvType && recvType.args && recvType.args.length === cls.typeParams.length) cls.typeParams.forEach((p, i) => map.set(p, recvType.args[i]));
      else cls.typeParams.forEach(p => map.set(p, TY.UNKNOWN));
      return map;
    }
    subst(type, map) {
      if (!type || !map || !map.size) return type;
      if (type.name === 'Array') return { name: 'Array', elem: this.subst(type.elem, map) };
      if (map.has(type.name)) { const r = map.get(type.name); return r || TY.UNKNOWN; }
      if (type.args && type.args.length) return { ...type, args: type.args.map(a => this.subst(a, map)) };
      return type;
    }
    inferTypeVars(paramType, argType, vars, map) {
      if (!paramType || !argType || !vars.length) return;
      if (vars.includes(paramType.name)) { if (!map.has(paramType.name) || t.isUnknown(map.get(paramType.name))) map.set(paramType.name, t.isNull(argType) ? TY.UNKNOWN : t.box(argType)); return; }
      if (paramType.name === 'Array' && argType.name === 'Array') return this.inferTypeVars(paramType.elem, argType.elem, vars, map);
      if (paramType.args && argType.args && paramType.args.length === argType.args.length) paramType.args.forEach((p, i) => this.inferTypeVars(p, argType.args[i], vars, map));
      else if (paramType.name === 'Class' && argType.name === 'Class' && paramType.args.length === 1 && argType.args && argType.args.length === 1) this.inferTypeVars(paramType.args[0], argType.args[0], vars, map);
    }

    // ---------- overload resolution ----------
    pickOverload(cands, argTypes, argNodes, what, node, strict) {
      if (strict === undefined) { const r = this.pickOverload(cands, argTypes, argNodes, what, node, true); if (r) return r; return this.pickOverload(cands, argTypes, argNodes, what, node, false); }
      const applicable = cands.filter(m => {
        const n = m.params.length;
        if (m.varargs) { if (argTypes.length < n - 1) return false; } else if (argTypes.length !== n) return false;
        for (let i = 0; i < argTypes.length; i++) {
          let p = m.params[Math.min(i, n - 1)];
          if (m.varargs && i >= n - 1) { if (argTypes.length === n && t.isArray(argTypes[i])) { /* array passed directly */ } else p = p.elem; }
          if (!this.isAssignable(argTypes[i], p, argNodes && argNodes[i], strict)) return false;
        }
        return true;
      });
      if (!applicable.length) return null;
      if (applicable.length === 1) return applicable[0];
      // most specific: prefer non-varargs, then params pairwise assignable to others
      const nonVar = applicable.filter(m => !m.varargs);
      const pool = nonVar.length ? nonVar : applicable;
      const exact = pool.filter(m => m.params.every((p, i) => argTypes[i] && (p.name === argTypes[i].name || (t.isUnknown(argTypes[i])))));
      if (exact.length === 1) return exact[0];
      let best = pool[0];
      for (const m of pool.slice(1)) {
        const mMoreSpecific = m.params.every((p, i) => this.isAssignable(p, best.params[i]));
        const bestMore = best.params.every((p, i) => this.isAssignable(p, m.params[i]));
        if (mMoreSpecific && !bestMore) best = m;
      }
      return best;
    }

    // ---------- declare user classes ----------
    declareAll() {
      const unitsByFile = {};
      for (const [file, src] of Object.entries(this.files)) {
        try {
          const cu = WG.parseJava(src, file);
          unitsByFile[file] = cu;
          for (const td of cu.types) this.declareClass(td, file, null);
        } catch (e) {
          if (e instanceof WG.JavaSyntaxError) this.errors.push({ file, line: e.line, col: e.col, message: e.message, kind: 'syntax' });
          else if (e instanceof JavaCompileError) this.errors.push({ file: e.file || file, line: e.line, col: e.col, message: e.message });
          else throw e;
        }
      }
      this.unitsByFile = unitsByFile;
      if (this.errors.length) return false;
      // resolve supertypes
      for (const cls of Object.values(this.classes)) {
        const d = cls.decl;
        this.curFile = cls.file;
        try {
          const ctx = { cls, typeVars: new Set(cls.typeParams) };
          if (d.kind === 'enum') cls.superName = 'Enum';
          else if (d.kind === 'record') cls.superName = 'Record';
          else if (d.superclass) {
            const st = this.resolveType(d.superclass, { cls: { name: cls.outer ? cls.outer.name : '', outer: cls.outer }, typeVars: ctx.typeVars });
            const sc = this.findClass(st.name);
            if (sc.isInterface) { if (cls.isInterface) { cls.interfaces.push(sc.name); cls.superName = 'Object'; } else this.err(`'${sc.name}' ist ein Interface – 'implements ${sc.name}' statt 'extends' verwenden`, d.superclass); }
            else {
              if (sc.isFinal) this.err(`Von der finalen Klasse '${sc.name}' kann nicht geerbt werden`, d.superclass);
              if (sc.isLib && !['Object', 'Actor', 'World', 'Exception', 'RuntimeException', 'Error', 'Throwable', 'Thread', 'IllegalArgumentException', 'IllegalStateException', 'ArrayList', 'HashMap', 'HashSet', 'Random', 'Comparable'].includes(sc.name) && !sc.name.endsWith('Exception') && !sc.subclassable) this.err(`Von der Bibliotheksklasse '${sc.name}' kann in ${WG.APP_NAME || 'W9K Worlds'} nicht geerbt werden`, d.superclass);
              cls.superName = sc.name;
              cls.superTypeArgs = st.args;
            }
          } else cls.superName = cls.isInterface ? 'Object' : 'Object';
          for (const it of d.interfaces) {
            const itT = this.resolveType(it, { cls: { name: cls.outer ? cls.outer.name : '', outer: cls.outer }, typeVars: ctx.typeVars });
            const ic = this.findClass(itT.name);
            if (!ic.isInterface) this.err(`'${ic.name}' ist kein Interface (für Klassen 'extends' verwenden)`, it);
            cls.interfaces.push(ic.name);
            cls.interfaceTypes = cls.interfaceTypes || []; cls.interfaceTypes.push(itT);
          }
        } catch (e) { this.pushError(e); }
      }
      if (this.errors.length) return false;
      // cycle check
      for (const cls of Object.values(this.classes)) {
        const seen = new Set(); let c = cls;
        while (c) { if (seen.has(c.name)) { this.errors.push({ file: cls.file, line: cls.decl.line, col: cls.decl.col, message: `Zyklische Vererbung bei Klasse '${cls.name}'` }); break; } seen.add(c.name); c = this.superOf(c); }
      }
      if (this.errors.length) return false;
      // topological order (superclasses first)
      const order = []; const visited = new Set();
      const visit = c => { if (!c || c.isLib || visited.has(c.name)) return; visited.add(c.name); visit(this.superOf(c)); if (c.outer) visit(c.outer); order.push(c); };
      for (const cls of Object.values(this.classes)) visit(cls);
      this.order = order;
      // members
      for (const cls of order) { this.curFile = cls.file; try { this.declareMembers(cls); } catch (e) { this.pushError(e); } }
      return this.errors.length === 0;
    }
    pushError(e) {
      if (e instanceof JavaCompileError || e instanceof WG.JavaSyntaxError) this.errors.push({ file: e.file || this.curFile, line: e.line, col: e.col, message: e.message });
      else throw e;
    }

    declareClass(d, file, outer) {
      const fullName = outer ? outer.name + '.' + d.name : d.name;
      if (this.classes[fullName]) this.err(`Klasse '${d.name}' ist doppelt definiert`, d, file);
      if (!outer && ['Object', 'String', 'Math', 'System', 'Integer', 'Double', 'Boolean', 'Character', 'Class', 'Enum', 'Record', 'Throwable', 'Exception', 'RuntimeException', 'Actor', 'World', 'Greenfoot'].includes(d.name)) this.err(`Der Klassenname '${d.name}' ist durch java.lang bzw. die Greenfoot-API fest belegt – bitte anders nennen`, d, file);
      const cls = {
        name: fullName, simpleName: d.name, decl: d, file, outer,
        superName: null, interfaces: [], isInterface: d.kind === 'interface', isAbstract: d.modifiers.has('abstract') || d.kind === 'interface', isEnum: d.kind === 'enum', isRecord: d.kind === 'record',
        typeParams: (d.typeParams || []).map(p => p.name), fields: {}, methods: [], ctors: [], isLib: false,
        jsRef: outer ? (outer.jsRef + '$' + d.name) : d.name, isStaticNested: !!outer && (d.modifiers.has('static') || d.kind !== 'class' || outer.isInterface),
      };
      d.$file = file;
      this.classes[fullName] = cls;
      for (const m of d.members) if (m.node === 'class') this.declareClass(m, file, cls);
      return cls;
    }

    declareMembers(cls) {
      const d = cls.decl;
      const ctx = { cls, typeVars: new Set(cls.typeParams) };
      if (cls.outer && !cls.isStaticNested) { let o = cls.outer; while (o) { o.typeParams.forEach(p => ctx.typeVars.add(p)); o = o.outer; } }
      const libBaseMethods = new Set(); for (const h of this.hierarchy(cls)) if (h.isLib) for (const m of h.methods) libBaseMethods.add(m.name);
      // record components -> fields + accessors
      if (cls.isRecord) {
        for (const rc of d.recordComponents) {
          const ty = this.resolveType(rc.type, ctx);
          cls.fields[rc.name] = { name: rc.name, type: ty, isStatic: false, isFinal: true, jsName: safeMember(rc.name) + '$f', owner: cls.name, line: rc.line };
          cls.methods.push({ name: rc.name, params: [], ret: ty, isStatic: false, jsName: safeMember(rc.name), owner: cls.name, synthetic: 'accessor', decl: null });
        }
        cls.ctors.push({ params: d.recordComponents.map(rc => this.resolveType(rc.type, ctx)), paramNames: d.recordComponents.map(rc => rc.name), decl: null, synthetic: 'record', line: d.line });
      }
      for (const m of d.members) {
        if (m.node === 'field') {
          const baseType = this.resolveType(m.type, ctx);
          for (const dec of m.declarators) {
            let ty = baseType; for (let i = 0; i < dec.dims; i++) ty = { name: 'Array', elem: ty };
            if (cls.fields[dec.name]) this.err(`Attribut '${dec.name}' ist in Klasse '${cls.simpleName}' doppelt definiert`, dec);
            const isStatic = m.modifiers.has('static');
            let jsName = safeMember(dec.name);
            if (libBaseMethods.has(dec.name) || d.members.some(x => x.node === 'method' && x.name === dec.name)) jsName += '$f';
            if (dec.name.startsWith('$')) jsName = '_' + jsName;
            cls.fields[dec.name] = { name: dec.name, type: ty, isStatic, isFinal: m.modifiers.has('final'), jsName, owner: cls.name, decl: dec, fieldDecl: m, line: dec.line, col: dec.col, access: m.modifiers.has('private') ? 'private' : m.modifiers.has('public') ? 'public' : m.modifiers.has('protected') ? 'protected' : 'package' };
          }
        } else if (m.node === 'method') {
          const mctx = { cls, typeVars: new Set([...ctx.typeVars, ...(m.typeParams || []).map(p => p.name)]) };
          const params = m.params.map(p => this.resolveType(p.type, mctx));
          const ret = this.resolveType(m.returnType, mctx);
          const info = { name: m.name, params, paramNames: m.params.map(p => p.name), ret, isStatic: m.modifiers.has('static'), isAbstract: m.modifiers.has('abstract') || (cls.isInterface && !m.body && !m.modifiers.has('static')), varargs: m.params.some(p => p.varargs), decl: m, owner: cls.name, jsName: null, typeParams: (m.typeParams || []).map(p => p.name), access: m.modifiers.has('private') ? 'private' : m.modifiers.has('public') ? 'public' : m.modifiers.has('protected') ? 'protected' : 'package', isDefault: cls.isInterface && !!m.body && !m.modifiers.has('static') };
          if (info.isAbstract && m.body) this.err(`Abstrakte Methode '${m.name}' darf keinen Rumpf haben`, m);
          if (!info.isAbstract && !m.body && !m.modifiers.has('native')) this.err(`Methode '${m.name}' hat keinen Rumpf – 'abstract' ergänzen oder Rumpf { } schreiben`, m);
          if (info.isAbstract && !cls.isAbstract) this.err(`Klasse '${cls.simpleName}' enthält die abstrakte Methode '${m.name}' und muss daher selbst 'abstract' sein`, m);
          if (cls.methods.some(x => this.sameSig(x, info))) this.err(`Methode '${m.name}(${params.map(t.str).join(', ')})' ist in Klasse '${cls.simpleName}' doppelt definiert`, m);
          // overriding?
          let inherited = null;
          for (const h of this.hierarchy(cls)) { if (h === cls) continue; for (const hm of h.methods) if (this.sameSig(hm, info)) { inherited = hm; break; } if (inherited) break; }
          if (inherited) {
            if (inherited.isStatic !== info.isStatic) this.err(`Methode '${m.name}' ${info.isStatic ? 'ist static, überschreibt aber eine Instanzmethode' : 'überschreibt eine statische Methode'} aus '${inherited.owner}'`, m);
            if (!inherited.isStatic) {
              const ir = inherited.ret;
              if (!t.isUnknown(ir) && !ir.isTypeVar && !(t.eq(ir, ret) || (t.isRef(ir) && this.isAssignable(ret, ir)))) this.err(`Methode '${m.name}' überschreibt '${inherited.owner}.${m.name}', hat aber den Rückgabetyp ${t.str(ret)} statt ${t.str(ir)}`, m);
              if (inherited.access === 'public' && info.access !== 'public') this.err(`Methode '${m.name}' überschreibt eine public-Methode aus '${inherited.owner}' und muss daher ebenfalls 'public' sein`, m);
              if (inherited.isFinal) this.err(`Methode '${m.name}' ist in '${inherited.owner}' final und darf nicht überschrieben werden`, m);
            }
            info.jsName = inherited.jsName || inherited.name;
            info.overrides = inherited;
          } else {
            // new signature: mangle if name clashes with other visible method
            const clash = this.allMethodsNamed(cls, m.name).length > 0 || cls.methods.some(x => x.name === m.name);
            let js = safeMember(m.name);
            if (m.name.startsWith('$')) js = '_' + js;
            if (clash) {
              js = safeMember(m.name) + '$' + params.length;
              const arityClash = this.allMethodsNamed(cls, m.name).some(x => x.params.length === params.length) || cls.methods.some(x => x.name === m.name && x.params.length === params.length);
              if (arityClash) js = safeMember(m.name) + '$' + params.map(p => t.str(p).replace(/[^\w]/g, '_')).join('$');
            }
            // avoid clash with internal names of lib base classes (e.g. user method "repaint" exists in World; handled by override path)
            info.jsName = js;
          }
          cls.methods.push(info);
        } else if (m.node === 'ctor') {
          if (m.name !== d.name) this.err(`Konstruktorname '${m.name}' stimmt nicht mit dem Klassennamen '${d.name}' überein`, m);
          const params = m.params.map(p => this.resolveType(p.type, ctx));
          const info = { params, paramNames: m.params.map(p => p.name), varargs: m.params.some(p => p.varargs), decl: m, line: m.line, access: m.modifiers.has('private') ? 'private' : 'public' };
          if (cls.ctors.some(c => this.sameSig({ name: 'c', params: c.params }, { name: 'c', params }))) this.err(`Konstruktor '${d.name}(${params.map(t.str).join(', ')})' ist doppelt definiert`, m);
          cls.ctors.push(info);
          if (cls.isInterface) this.err('Interfaces haben keine Konstruktoren', m);
        }
      }
      if (!cls.ctors.length && !cls.isInterface) cls.ctors.push({ params: [], paramNames: [], decl: null, synthetic: 'default', line: d.line });
      cls.ctors.forEach((c, i) => c.index = i);
      // enum constants as static fields
      if (cls.isEnum) {
        for (const ec of d.enumConstants) cls.fields[ec.name] = { name: ec.name, type: { name: cls.name, args: [] }, isStatic: true, isFinal: true, jsName: safeMember(ec.name), owner: cls.name, isEnumConstant: true, line: ec.line, col: ec.col };
        cls.methods.push({ name: 'values', params: [], ret: { name: 'Array', elem: { name: cls.name, args: [] } }, isStatic: true, jsName: 'values', owner: cls.name, synthetic: 'enum' });
        cls.methods.push({ name: 'valueOf', params: [{ name: 'String', args: [] }], ret: { name: cls.name, args: [] }, isStatic: true, jsName: 'valueOf', owner: cls.name, synthetic: 'enum' });
      }
      // abstract method implementation check for concrete classes
      if (!cls.isAbstract && !cls.isInterface) {
        for (const h of this.hierarchy(cls)) {
          if (h === cls) continue;
          for (const am of h.methods) {
            if (!am.isAbstract) continue;
            let impl = null;
            for (const h2 of this.hierarchy(cls)) { for (const m2 of h2.methods) if (!m2.isAbstract && this.sameSig(m2, am)) { impl = m2; break; } if (impl) break; }
            if (!impl && !(h.isLib && h.isFunctional)) this.err(`Klasse '${cls.simpleName}' ist nicht abstract und implementiert nicht die abstrakte Methode '${am.name}(${am.params.map(t.str).join(', ')})' aus '${h.name}'`, d);
          }
        }
      }
    }

    // ---------- async analysis (Greenfoot.delay / ask) ----------
    /** Thread-Modus: das Projekt startet eigene Threads (Unterklasse von Thread, new Thread(...)) oder ein
     *  Bibliotheksmodul verlangt ihn (options.threadMode). Dann werden Methoden mit Schleifen zu Generatoren mit
     *  Unterbrechungspunkten, damit andere Threads an die Reihe kommen (kooperatives Scheduling, siehe threads.js). */
    detectThreadMode() {
      if (this.options.threadMode) return true;
      for (const cls of this.order) if (!cls.isLib && cls.name !== 'Thread' && this.isSubclassOf(cls, 'Thread')) return true;
      let found = false;
      const walk = node => {
        if (found || !node || typeof node !== 'object') return;
        if (Array.isArray(node)) { for (const n of node) walk(n); return; }
        if (node.node === 'new' && node.type && (WG.types.THREAD_TYPES || new Set(['Thread'])).has(node.type.name)) { found = true; return; }
        for (const k of Object.keys(node)) { if (k === 'line' || k === 'col' || k === '$file' || k === 'modifiers') continue; const v = node[k]; if (v && typeof v === 'object') walk(v); }
      };
      for (const cls of this.order) if (cls.decl) walk(cls.decl.members);
      return found;
    }
    analyzeAsync() {
      // Mark methods that (transitively) call Greenfoot.delay/ask as generators.
      const tm = this.threadMode = this.detectThreadMode();
      const LOOPS = new Set(['while', 'doWhile', 'for', 'forEach']);
      const BLOCKING = WG.types.BLOCKING_NAMES || new Set();
      const methodsAll = [];
      for (const cls of this.order) for (const m of cls.methods) if (m.decl && m.decl.body) methodsAll.push(m);
      const callsOf = new Map();
      const self = this;
      function scan(node, out) {
        if (!node || typeof node !== 'object') return;
        if (Array.isArray(node)) { for (const n of node) scan(n, out); return; }
        if (node.node === 'methodCall') {
          if (node.target && node.target.node === 'name' && node.target.name === 'Greenfoot' && (node.name === 'delay' || node.name === 'ask')) out.direct = true;
          if (node.target && node.target.node === 'name' && node.target.name === 'Thread' && node.name === 'sleep') out.direct = true; // Thread.sleep: echte Pause (Animationen, z. B. Figuren/Leinwand.warte)
          if (node.target && node.target.node === 'name' && WG.types.SLEEP_CALLS && WG.types.SLEEP_CALLS.has(node.target.name + '.' + node.name)) out.direct = true; // z. B. GLOOP: Sys.warte()
          out.names.add(node.name + '/' + node.args.length);
          if (tm && BLOCKING.has(node.name)) out.direct = true; // join(), wait(), readLine(), accept() … warten auf andere Threads
        }
        if (tm && LOOPS.has(node.node)) out.loop = true;
        if (node.node === 'lambda' || node.node === 'class' && node.isAnonymous) { /* lambdas/anon bodies analysed separately via their own methods (anon) */ if (node.node === 'lambda') return; }
        for (const k of Object.keys(node)) { if (k === 'line' || k === 'col' || k === '$file') continue; const v = node[k]; if (v && typeof v === 'object') scan(v, out); }
      }
      for (const m of methodsAll) { const out = { direct: false, loop: false, names: new Set() }; scan(m.decl.body, out); callsOf.set(m, out); m.async = out.direct || (out.loop && this.threadLoopAsync(m)); }
      // anonymous classes inside bodies: collect their methods too
      let changed = true;
      while (changed) {
        changed = false;
        for (const m of methodsAll) {
          if (m.async) continue;
          const out = callsOf.get(m);
          for (const key of out.names) {
            const [name, arity] = key.split('/');
            // any async user method with this name & arity anywhere (conservative: dynamic dispatch)
            if (methodsAll.some(o => o.async && o.name === name && (o.params.length === +arity || o.varargs))) { m.async = true; changed = true; break; }
          }
        }
        // unify overrides: if any method with a given jsName in a hierarchy is async, all are
        for (const m of methodsAll) if (!m.async) { if (methodsAll.some(o => o.async && o.jsName === m.jsName && (self.isSubclassOf(self.findClass(o.owner), m.owner) || self.isSubclassOf(self.findClass(m.owner), o.owner)))) { m.async = true; changed = true; } }
      }
      // abstrakte Methoden / Interface-Methoden: async, wenn eine Implementierung async ist (z. B. processMessage der NRW-Klasse Server,
      // überschrieben in ChatCatzServer); Aufrufe darüber nutzen rt.$toGen, weil andere Implementierungen synchron sein können
      for (const cls of this.order) for (const m of cls.methods) {
        if (m.decl && m.decl.body || m.async) continue;
        if (methodsAll.some(o => o.async && o.jsName === m.jsName && o.params.length === m.params.length && self.isSubclassOf(self.findClass(o.owner), m.owner))) { m.async = true; m.asyncDyn = true; }
      }
      this.asyncByNameArity = new Set(methodsAll.filter(m => m.async).map(m => m.name + '/' + m.params.length));
    }
    /** Im Thread-Modus: Methode mit Schleife wird unterbrechbar (Generator) – außer Rückrufen, die Bibliothekscode
     *  synchron aufruft (toString, compareTo, paint, Listener …); die laufen weiterhin am Stück. */
    threadLoopAsync(m) {
      return !!this.threadMode && !THREAD_SYNC_NAMES.has(m.name);
    }
  }

  const THREAD_SYNC_NAMES = new Set(['toString', 'equals', 'hashCode', 'compareTo', 'compare', 'iterator', 'hasNext', 'paint', 'paintComponent', 'paintComponents', 'update',
    'actionPerformed', 'keyPressed', 'keyReleased', 'keyTyped', 'mouseClicked', 'mousePressed', 'mouseReleased', 'mouseEntered', 'mouseExited', 'mouseMoved', 'mouseDragged', 'mouseWheelMoved',
    'stateChanged', 'itemStateChanged', 'valueChanged', 'windowClosing', 'windowClosed', 'windowOpened', 'focusGained', 'focusLost', 'componentResized', 'started', 'stopped', 'addedToWorld']);
  WG.compilerCore = { LIB_PACKAGES, CompilerCore, t, safeLocal, safeMember, suggest, lev, HOOKS, JS_RESERVED };
})();
