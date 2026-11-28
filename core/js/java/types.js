/* W9K Worlds – Typbibliothek: Signaturen der verfügbaren Java- und Greenfoot-Klassen.
 * Signatur-DSL:  "[static] [<T>] Rückgabetyp name(ParamTyp, ...) [=> JS-Template]"
 * Im Template steht $0 für den Empfänger, $1..$n für Argumente, $* für alle Argumente.
 */
(function () {
  'use strict';
  window.WG = window.WG || {};

  const T = {
    prim(name) { return { name }; },
    ref(name, args) { return { name, args: args || [] }; },
    array(elem) { return { name: 'Array', elem }; },
  };
  const INT = T.prim('int'), LONG = T.prim('long'), DOUBLE = T.prim('double'), FLOAT = T.prim('float'),
    BOOLEAN = T.prim('boolean'), CHAR = T.prim('char'), BYTE = T.prim('byte'), SHORT = T.prim('short'), VOID = T.prim('void');
  const UNKNOWN = { name: '?' };
  const NULL = { name: 'null' };

  const PRIMS = new Set(['int', 'long', 'double', 'float', 'boolean', 'char', 'byte', 'short', 'void']);
  const BOXES = { Integer: 'int', Long: 'long', Double: 'double', Float: 'float', Boolean: 'boolean', Character: 'char', Byte: 'byte', Short: 'short' };
  const UNBOX = Object.fromEntries(Object.entries(BOXES).map(([k, v]) => [v, k]));

  // ---- parse a type string like "List<A>", "int[]", "Class<? extends Actor>" ----
  function parseTypeStr(s, pos) {
    pos = pos || { i: 0 };
    s = s.trim();
    let i = pos.i;
    const readName = () => { let j = i; while (j < s.length && /[\w.?]/.test(s[j])) j++; const n = s.slice(i, j); i = j; return n; };
    const skipWs = () => { while (s[i] === ' ') i++; };
    skipWs();
    let name = readName();
    if (name === '?') { skipWs(); if (s.startsWith('extends', i)) { i += 7; skipWs(); name = readName(); } else if (s.startsWith('super', i)) { i += 5; skipWs(); name = readName(); } else name = 'Object'; }
    let args = [];
    skipWs();
    if (s[i] === '<') {
      i++;
      for (;;) {
        const sub = { i }; const t = parseTypeStrInner(s, sub); i = sub.i; args.push(t);
        skipWs();
        if (s[i] === ',') { i++; continue; }
        if (s[i] === '>') { i++; break; }
        throw new Error('bad type ' + s);
      }
    }
    let dims = 0;
    skipWs();
    while (s[i] === '[' && s[i + 1] === ']') { dims++; i += 2; skipWs(); }
    if (s.startsWith('...', i)) { dims++; i += 3; }
    pos.i = i;
    let t = PRIMS.has(name) ? T.prim(name) : Object.assign(T.ref(name, args), { lib: true });
    while (dims-- > 0) t = T.array(t);
    return t;
  }
  function parseTypeStrInner(s, pos) { const t = parseTypeStr(s, pos); return t; }

  function parseSig(sig) {
    // "[static] [<A,B>] RetType name(P1, P2) [=> template]"
    let template = null;
    const arrow = sig.indexOf('=>');
    if (arrow >= 0) { template = sig.slice(arrow + 2).trim(); sig = sig.slice(0, arrow).trim(); }
    let isStatic = false, typeParams = [];
    sig = sig.trim();
    if (sig.startsWith('static ')) { isStatic = true; sig = sig.slice(7).trim(); }
    if (sig.startsWith('<')) { const e = sig.indexOf('>'); typeParams = sig.slice(1, e).split(',').map(x => x.trim()); sig = sig.slice(e + 1).trim(); }
    const paren = sig.indexOf('(');
    const head = sig.slice(0, paren).trim();
    const paramsStr = sig.slice(paren + 1, sig.lastIndexOf(')')).trim();
    const sp = head.lastIndexOf(' ');
    const retStr = head.slice(0, sp).trim(), name = head.slice(sp + 1).trim();
    const ret = parseTypeStr(retStr);
    const params = [];
    let varargs = false;
    if (paramsStr) {
      // split on top-level commas
      let depth = 0, cur = '';
      for (const ch of paramsStr) {
        if (ch === '<') depth++; else if (ch === '>') depth--;
        if (ch === ',' && depth === 0) { params.push(cur.trim()); cur = ''; } else cur += ch;
      }
      params.push(cur.trim());
    }
    const ptypes = params.map(p => { if (p.endsWith('...')) varargs = true; return parseTypeStr(p); });
    return { name, ret, params: ptypes, isStatic, typeParams, template, varargs };
  }

  const LIB = {};
  function cls(name, superName, spec) {
    const d = {
      name, superName, interfaces: spec.interfaces || [], isInterface: !!spec.isInterface, isAbstract: !!spec.isAbstract,
      typeParams: spec.typeParams || [], jsRef: spec.js, isLib: true,
      fields: {}, methods: [], ctors: [], ctorTemplate: spec.ctorTemplate || null, isFinal: !!spec.isFinal,
    };
    for (const f of (spec.fields || [])) {
      // "static Color RED => gf.Color.RED"  or "int length => $0.length"
      let [decl, tmpl] = f.split('=>').map(x => x.trim());
      let isStatic = false;
      if (decl.startsWith('static ')) { isStatic = true; decl = decl.slice(7).trim(); }
      const sp = decl.lastIndexOf(' ');
      const type = parseTypeStr(decl.slice(0, sp)); const fname = decl.slice(sp + 1);
      d.fields[fname] = { name: fname, type, isStatic, template: tmpl || null, isFinal: !!tmpl || isStatic, jsName: fname, owner: name, access: 'public' };
    }
    for (const m of (spec.methods || [])) { const sig = parseSig(m); sig.jsName = sig.name; sig.owner = name; sig.access = (spec.protectedMethods || []).includes(sig.name) ? 'protected' : 'public'; d.methods.push(sig); }
    for (const c of (spec.ctors || [])) { const sig = parseSig('void $ctor' + c); d.ctors.push({ params: sig.params, varargs: sig.varargs, template: sig.template }); }
    LIB[name] = d;
    return d;
  }

  // ---------------- java.lang ----------------
  cls('Object', null, {
    js: 'rt.JObject', ctors: ['()'],
    methods: [
      'String toString() => rt.$toStr($0)',
      'boolean equals(Object) => rt.$equals($0,$1)',
      'int hashCode() => rt.$hashCode($0)',
      'Class<?> getClass() => rt.$getClass($0)',
      'void wait() => rt.$objWait($0,0)', 'void wait(long) => rt.$objWait($0,$1)', 'void notify() => rt.$objNotify($0,false)', 'void notifyAll() => rt.$objNotify($0,true)',
    ]
  });
  cls('Class', 'Object', { js: 'rt.JClass', typeParams: ['T'], methods: [
    'String getName() => rt.$classFullName($0)', 'String getSimpleName() => rt.$className($0)',
    'boolean isInstance(Object) => rt.$isInstance($0,$1)',
  ] });
  cls('String', 'Object', {
    js: 'rt.JString', interfaces: ['Comparable', 'CharSequence'], isFinal: true,
    ctors: ['() => ""', '(String) => rt.$strOf($1)', '(char[]) => rt.$charsToStr($1)'],
    methods: [
      'int length() => $0.length',
      'char charAt(int) => rt.$charAt($0,$1)',
      'String substring(int) => rt.$substring($0,$1)',
      'String substring(int,int) => rt.$substring($0,$1,$2)',
      'int indexOf(String) => $0.indexOf($1)',
      'int indexOf(char) => $0.indexOf(String.fromCharCode($1))',
      'int indexOf(String,int) => $0.indexOf($1,$2)',
      'int indexOf(char,int) => $0.indexOf(String.fromCharCode($1),$2)',
      'int lastIndexOf(String) => $0.lastIndexOf($1)',
      'int lastIndexOf(char) => $0.lastIndexOf(String.fromCharCode($1))',
      'boolean equals(Object) => rt.$equals($0,$1)',
      'boolean equalsIgnoreCase(String) => rt.$equalsIgnoreCase($0,$1)',
      'int compareTo(String) => rt.$strCompare($0,$1)',
      'int compareToIgnoreCase(String) => rt.$strCompare($0.toLowerCase(),$1.toLowerCase())',
      'String toUpperCase() => $0.toUpperCase()',
      'String toLowerCase() => $0.toLowerCase()',
      'String trim() => $0.trim()',
      'String strip() => $0.trim()',
      'boolean isEmpty() => ($0.length===0)',
      'boolean isBlank() => ($0.trim().length===0)',
      'boolean contains(CharSequence) => $0.includes($1)',
      'boolean startsWith(String) => $0.startsWith($1)',
      'boolean endsWith(String) => $0.endsWith($1)',
      'String replace(CharSequence,CharSequence) => $0.split($1).join($2)',
      'String replace(char,char) => $0.split(String.fromCharCode($1)).join(String.fromCharCode($2))',
      'String replaceAll(String,String) => $0.replace(new RegExp($1,"g"),$2)',
      'String replaceFirst(String,String) => $0.replace(new RegExp($1),$2)',
      'String[] split(String) => rt.$split($0,$1)',
      'String[] split(String,int) => rt.$split($0,$1,$2)',
      'String concat(String) => ($0+$1)',
      'char[] toCharArray() => rt.$toCharArray($0)',
      'String repeat(int) => $0.repeat($1)',
      'int hashCode() => rt.$hashCode($0)',
      'String toString() => $0',
      'boolean matches(String) => new RegExp("^(?:"+$1+")$").test($0)',
      'String intern() => $0',
      'static String valueOf(Object) => rt.$str($1)',
      'static String valueOf(int) => String($1)',
      'static String valueOf(double) => rt.$dstr($1)',
      'static String valueOf(boolean) => String($1)',
      'static String valueOf(char) => String.fromCharCode($1)',
      'static String valueOf(char[]) => rt.$charsToStr($1)',
      'static String format(String,Object...) => rt.$format($1,$2)',
      'static String join(CharSequence,Object...) => rt.$join($1,$2)', 'static String join(CharSequence,String[]) => rt.$join($1,$2)',
      'static String join(CharSequence,Iterable<?>) => rt.$join($1,$2)',
    ]
  });
  cls('CharSequence', 'Object', { js: 'rt.JString', isInterface: true, methods: ['int length() => $0.length', 'char charAt(int) => rt.$charAt($0,$1)', 'String toString() => rt.$str($0)'] });
  cls('Comparable', 'Object', { js: 'rt.Comparable', isInterface: true, typeParams: ['T'], methods: ['int compareTo(T)'] });
  cls('Iterable', 'Object', { js: 'rt.Iterable', isInterface: true, typeParams: ['T'], methods: ['Iterator<T> iterator() => $0.iterator()'] });
  cls('Runnable', 'Object', { js: 'rt.Runnable', isInterface: true, methods: ['void run()'] });
  cls('Comparator', 'Object', { js: 'rt.Comparator', isInterface: true, typeParams: ['T'], methods: ['int compare(T,T)'] });
  cls('StringBuilder', 'Object', {
    js: 'rt.StringBuilder', ctors: ['()', '(String)', '(int) => new rt.StringBuilder()'],
    methods: ['StringBuilder append(Object) => $0.append(rt.$str($1))', 'StringBuilder append(int) => $0.append(String($1))', 'StringBuilder append(double) => $0.append(rt.$dstr($1))', 'StringBuilder append(char) => $0.append(String.fromCharCode($1))', 'StringBuilder append(boolean) => $0.append(String($1))', 'StringBuilder append(String) => $0.append(rt.$str($1))',
      'StringBuilder insert(int,Object) => $0.insert($1,rt.$str($2))', 'StringBuilder insert(int,char) => $0.insert($1,String.fromCharCode($2))',
      'StringBuilder reverse()', 'int length() => $0.length()', 'char charAt(int) => rt.$charAt($0.toString(),$1)', 'String toString()', 'StringBuilder deleteCharAt(int)', 'StringBuilder delete(int,int)', 'void setLength(int)', 'void setCharAt(int,char)', 'int indexOf(String) => $0.toString().indexOf($1)']
  });
  cls('Math', 'Object', {
    js: 'Math', isFinal: true,
    fields: ['static double PI => Math.PI', 'static double E => Math.E'],
    methods: [
      'static int abs(int) => Math.abs($1)', 'static long abs(long) => Math.abs($1)', 'static double abs(double) => Math.abs($1)', 'static float abs(float) => Math.abs($1)',
      'static int max(int,int) => Math.max($1,$2)', 'static long max(long,long) => Math.max($1,$2)', 'static double max(double,double) => Math.max($1,$2)',
      'static int min(int,int) => Math.min($1,$2)', 'static long min(long,long) => Math.min($1,$2)', 'static double min(double,double) => Math.min($1,$2)',
      'static double sqrt(double) => Math.sqrt($1)', 'static double cbrt(double) => Math.cbrt($1)', 'static double pow(double,double) => Math.pow($1,$2)',
      'static double sin(double) => Math.sin($1)', 'static double cos(double) => Math.cos($1)', 'static double tan(double) => Math.tan($1)',
      'static double asin(double) => Math.asin($1)', 'static double acos(double) => Math.acos($1)', 'static double atan(double) => Math.atan($1)', 'static double atan2(double,double) => Math.atan2($1,$2)',
      'static double toRadians(double) => ($1*Math.PI/180)', 'static double toDegrees(double) => ($1*180/Math.PI)',
      'static double floor(double) => Math.floor($1)', 'static double ceil(double) => Math.ceil($1)', 'static double rint(double) => rt.$rint($1)',
      'static long round(double) => Math.round($1)', 'static int round(float) => Math.round($1)',
      'static double random() => Math.random()', 'static double exp(double) => Math.exp($1)', 'static double log(double) => Math.log($1)', 'static double log10(double) => Math.log10($1)',
      'static double hypot(double,double) => Math.hypot($1,$2)', 'static double signum(double) => Math.sign($1)',
      'static int floorMod(int,int) => rt.$floorMod($1,$2)', 'static int floorDiv(int,int) => Math.floor($1/$2)',
      'static int addExact(int,int) => rt.$addExact($1,$2)', 'static int toIntExact(long) => rt.$toIntExact($1)',
    ]
  });
  cls('Number', 'Object', { js: 'Number', isAbstract: true, methods: ['int intValue() => rt.$toInt($0)', 'double doubleValue() => (+$0)', 'long longValue() => Math.trunc($0)', 'float floatValue() => (+$0)'] });
  cls('Integer', 'Number', {
    js: 'rt.JInteger', interfaces: ['Comparable'], isFinal: true, ctors: ['(int) => $1'],
    fields: ['static int MAX_VALUE => 2147483647', 'static int MIN_VALUE => (-2147483648)'],
    methods: ['static int parseInt(String) => rt.$parseInt($1)', 'static int parseInt(String,int) => rt.$parseInt($1,$2)', 'static Integer valueOf(int) => $1', 'static Integer valueOf(String) => rt.$parseInt($1)',
      'static String toString(int) => String($1)', 'static String toString(int,int) => ($1).toString($2)', 'static String toBinaryString(int) => (($1)>>>0).toString(2)', 'static String toHexString(int) => (($1)>>>0).toString(16)',
      'static int compare(int,int) => rt.$cmp($1,$2)', 'static int max(int,int) => Math.max($1,$2)', 'static int min(int,int) => Math.min($1,$2)', 'static int sum(int,int) => (($1+$2)|0)', 'static int signum(int) => Math.sign($1)', 'static int abs(int) => Math.abs($1)',
      'int intValue() => $0', 'String toString() => String($0)', 'boolean equals(Object) => ($0===$1)', 'int compareTo(Integer) => rt.$cmp($0,$1)', 'int hashCode() => $0']
  });
  cls('Long', 'Number', { js: 'rt.JLong', interfaces: ['Comparable'], isFinal: true, fields: ['static long MAX_VALUE => 9223372036854775807', 'static long MIN_VALUE => (-9223372036854775808)'],
    methods: ['static long parseLong(String) => rt.$parseInt($1)', 'static Long valueOf(long) => $1', 'static String toString(long) => String($1)', 'long longValue() => $0', 'String toString() => String($0)', 'static int compare(long,long) => rt.$cmp($1,$2)'] });
  cls('Double', 'Number', {
    js: 'rt.JDouble', interfaces: ['Comparable'], isFinal: true, ctors: ['(double) => rt.$box($1,"double")'],
    fields: ['static double MAX_VALUE => Number.MAX_VALUE', 'static double MIN_VALUE => Number.MIN_VALUE', 'static double POSITIVE_INFINITY => Infinity', 'static double NEGATIVE_INFINITY => (-Infinity)', 'static double NaN => NaN'],
    methods: ['static double parseDouble(String) => rt.$parseDouble($1)', 'static Double valueOf(double) => rt.$box($1,"double")', 'static Double valueOf(String) => rt.$box(rt.$parseDouble($1),"double")', 'static String toString(double) => rt.$dstr($1)',
      'static int compare(double,double) => rt.$cmp($1,$2)', 'static boolean isNaN(double) => Number.isNaN($1)', 'static boolean isInfinite(double) => (!Number.isFinite($1)&&!Number.isNaN($1))', 'static double max(double,double) => Math.max($1,$2)', 'static double min(double,double) => Math.min($1,$2)',
      'double doubleValue() => rt.$ub($0)', 'int intValue() => rt.$toInt(rt.$ub($0))', 'String toString() => rt.$dstr(rt.$ub($0))', 'boolean isNaN() => Number.isNaN(rt.$ub($0))', 'int compareTo(Double) => rt.$cmp(rt.$ub($0),rt.$ub($1))', 'boolean equals(Object) => rt.$equals($0,$1)']
  });
  cls('Float', 'Number', { js: 'rt.JDouble', interfaces: ['Comparable'], isFinal: true, fields: ['static float MAX_VALUE => 3.4028234663852886e38'],
    methods: ['static float parseFloat(String) => rt.$parseDouble($1)', 'static Float valueOf(float) => rt.$box($1,"double")', 'static String toString(float) => rt.$dstr($1)', 'float floatValue() => rt.$ub($0)', 'String toString() => rt.$dstr(rt.$ub($0))'] });
  cls('Short', 'Number', { js: 'rt.JInteger', fields: ['static short MAX_VALUE => 32767', 'static short MIN_VALUE => (-32768)'], methods: ['static short parseShort(String) => rt.$parseInt($1)'] });
  cls('Byte', 'Number', { js: 'rt.JInteger', fields: ['static byte MAX_VALUE => 127', 'static byte MIN_VALUE => (-128)'], methods: ['static byte parseByte(String) => rt.$parseInt($1)'] });
  cls('Boolean', 'Object', { js: 'rt.JBoolean', interfaces: ['Comparable'], isFinal: true, fields: ['static Boolean TRUE => true', 'static Boolean FALSE => false'],
    methods: ['static boolean parseBoolean(String) => rt.$parseBoolean($1)', 'static Boolean valueOf(boolean) => $1', 'static Boolean valueOf(String) => rt.$parseBoolean($1)', 'static String toString(boolean) => String($1)', 'boolean booleanValue() => $0', 'String toString() => String($0)', 'boolean equals(Object) => ($0===$1)', 'static int compare(boolean,boolean) => rt.$cmp($1?1:0,$2?1:0)'] });
  cls('Character', 'Object', {
    js: 'rt.JCharacter', interfaces: ['Comparable'], isFinal: true, ctors: ['(char) => rt.$box($1,"char")'],
    fields: ['static char MAX_VALUE => 65535', 'static char MIN_VALUE => 0'],
    methods: ['static boolean isDigit(char) => rt.$isDigit($1)', 'static boolean isLetter(char) => rt.$isLetter($1)', 'static boolean isLetterOrDigit(char) => (rt.$isLetter($1)||rt.$isDigit($1))', 'static boolean isAlphabetic(int) => rt.$isLetter($1)',
      'static boolean isWhitespace(char) => rt.$isWhitespace($1)', 'static boolean isSpaceChar(char) => ($1===32)', 'static boolean isUpperCase(char) => rt.$isUpper($1)', 'static boolean isLowerCase(char) => rt.$isLower($1)',
      'static char toUpperCase(char) => rt.$toUpper($1)', 'static char toLowerCase(char) => rt.$toLower($1)', 'static int getNumericValue(char) => rt.$numericValue($1)', 'static String toString(char) => String.fromCharCode($1)', 'static Character valueOf(char) => rt.$box($1,"char")', 'static int compare(char,char) => rt.$cmp($1,$2)',
      'static boolean isDigit(int) => rt.$isDigit($1)', 'static boolean isLetter(int) => rt.$isLetter($1)', 'static boolean isWhitespace(int) => rt.$isWhitespace($1)', 'static char toUpperCase(int) => rt.$toUpper($1)', 'static char toLowerCase(int) => rt.$toLower($1)',
      'char charValue() => rt.$ub($0)', 'String toString() => String.fromCharCode(rt.$ub($0))', 'boolean equals(Object) => rt.$equals($0,$1)', 'int compareTo(Character) => rt.$cmp(rt.$ub($0),rt.$ub($1))']
  });
  cls('System', 'Object', {
    js: 'rt.System', isFinal: true,
    fields: ['static PrintStream out => rt.System.out', 'static PrintStream err => rt.System.err', 'static InputStream in => rt.System.in'],
    methods: ['static long currentTimeMillis() => Date.now()', 'static long nanoTime() => Math.round(performance.now()*1e6)', 'static void exit(int) => rt.$exit($1)', 'static String lineSeparator() => "\\n"', 'static void arraycopy(Object,int,Object,int,int) => rt.$arraycopy($1,$2,$3,$4,$5)', 'static String getProperty(String) => rt.$getProperty($1)', 'static int identityHashCode(Object) => rt.$hashCode($1)']
  });
  cls('PrintStream', 'Object', {
    js: 'rt.PrintStream',
    methods: ['void println() => $0.println("")', 'void println(Object) => $0.println(rt.$str($1))', 'void println(String) => $0.println(rt.$str($1))', 'void println(int) => $0.println(String($1))', 'void println(long) => $0.println(String($1))', 'void println(double) => $0.println(rt.$dstr($1))', 'void println(float) => $0.println(rt.$dstr($1))', 'void println(boolean) => $0.println(String($1))', 'void println(char) => $0.println(String.fromCharCode($1))', 'void println(char[]) => $0.println(rt.$charsToStr($1))',
      'void print(Object) => $0.print(rt.$str($1))', 'void print(String) => $0.print(rt.$str($1))', 'void print(int) => $0.print(String($1))', 'void print(long) => $0.print(String($1))', 'void print(double) => $0.print(rt.$dstr($1))', 'void print(float) => $0.print(rt.$dstr($1))', 'void print(boolean) => $0.print(String($1))', 'void print(char) => $0.print(String.fromCharCode($1))',
      'PrintStream printf(String,Object...) => $0.printf($1,$2)', 'PrintStream format(String,Object...) => $0.printf($1,$2)', 'void flush() => undefined']
  });
  cls('InputStream', 'Object', { js: 'rt.InputStream' });
  cls('Scanner', 'Object', { js: 'rt.Scanner', ctors: ['(InputStream)', '(String)'], methods: ['String nextLine()', 'int nextInt()', 'double nextDouble()', 'String next()', 'boolean nextBoolean()', 'boolean hasNext()', 'boolean hasNextInt()', 'boolean hasNextLine()', 'void close()'] });
  // Threads: kooperativ im Browser (core/js/java/threads.js); join/wait warten echt (blocking), sleep über den Runner
  cls('Thread', 'Object', { js: 'rt.Thread', interfaces: ['Runnable'], ctors: ['()', '(Runnable)', '(String)', '(Runnable,String)'],
    fields: ['static int MIN_PRIORITY => 1', 'static int NORM_PRIORITY => 5', 'static int MAX_PRIORITY => 10'],
    methods: ['static void sleep(long) => $ASYNC_SLEEP', 'static void sleep(long,int) => $ASYNC_SLEEP', 'static Thread currentThread() => rt.Thread.currentThread()', 'static boolean interrupted() => rt.Thread.interrupted()',
      'static void onSpinWait() => undefined', 'static int activeCount() => rt.Thread.activeCount()',
      'void start()', 'void run()', 'void join()', 'void join(long)', 'boolean isAlive()', 'void interrupt()', 'boolean isInterrupted()',
      'String getName()', 'void setName(String)', 'long getId()', 'long threadId()', 'void setDaemon(boolean)', 'boolean isDaemon()', 'int getPriority()', 'void setPriority(int)', 'String toString()'] });
  cls('Enum', 'Object', { js: 'rt.Enum', typeParams: ['E'], interfaces: ['Comparable'], isAbstract: true, methods: ['String name()', 'int ordinal()', 'String toString()', 'int compareTo(E) => ($0.$ordinal - $1.$ordinal)', 'boolean equals(Object) => ($0===$1)', 'int hashCode() => $0.$ordinal'] });
  cls('Record', 'Object', { js: 'rt.JObject', isAbstract: true });

  // exceptions
  cls('Throwable', 'Object', { js: 'rt.Throwable', ctors: ['()', '(String)', '(String,Throwable)', '(Throwable)'], methods: ['String getMessage()', 'String toString()', 'void printStackTrace()', 'Throwable getCause()', 'String getLocalizedMessage() => $0.getMessage()', 'StackTraceElement[] getStackTrace() => []'] });
  cls('StackTraceElement', 'Object', { js: 'rt.JObject' });
  for (const [n, s] of [['Exception', 'Throwable'], ['Error', 'Throwable'], ['RuntimeException', 'Exception'], ['ArithmeticException', 'RuntimeException'], ['NullPointerException', 'RuntimeException'],
    ['IndexOutOfBoundsException', 'RuntimeException'], ['ArrayIndexOutOfBoundsException', 'IndexOutOfBoundsException'], ['StringIndexOutOfBoundsException', 'IndexOutOfBoundsException'],
    ['IllegalArgumentException', 'RuntimeException'], ['IllegalStateException', 'RuntimeException'], ['NumberFormatException', 'IllegalArgumentException'], ['ClassCastException', 'RuntimeException'],
    ['UnsupportedOperationException', 'RuntimeException'], ['ConcurrentModificationException', 'RuntimeException'], ['NoSuchElementException', 'RuntimeException'], ['InputMismatchException', 'NoSuchElementException'], ['NegativeArraySizeException', 'RuntimeException'],
    ['StackOverflowError', 'Error'], ['OutOfMemoryError', 'Error'], ['AssertionError', 'Error'], ['InterruptedException', 'Exception'], ['IllegalThreadStateException', 'IllegalArgumentException'], ['IllegalMonitorStateException', 'RuntimeException'], ['IOException', 'Exception'], ['CloneNotSupportedException', 'Exception']]) {
    cls(n, s, { js: 'rt.' + n, ctors: ['()', '(String)', '(String,Throwable)', '(Throwable)'] });
  }

  // ---------------- java.util ----------------
  cls('Collection', 'Object', { js: 'rt.Collection', isInterface: true, typeParams: ['E'], interfaces: ['Iterable'], methods: [
    'int size()', 'boolean isEmpty()', 'boolean contains(Object)', 'boolean add(E)', 'boolean remove(Object) => $0.removeObj($1)', 'void clear()', 'boolean addAll(Collection<? extends E>)', 'boolean removeAll(Collection<?>)', 'boolean containsAll(Collection<?>)', 'Iterator<E> iterator()', 'Object[] toArray()', 'Stream<E> stream()', 'boolean removeIf(Predicate<? super E>)', 'void forEach(Consumer<? super E>)',
  ] });
  cls('List', 'Object', { js: 'rt.List', isInterface: true, typeParams: ['E'], interfaces: ['Collection'], methods: [
    'E get(int)', 'E set(int,E)', 'E remove(int) => $0.removeAt($1)', 'void add(int,E) => $0.addAt($1,$2)', 'int indexOf(Object)', 'int lastIndexOf(Object)', 'List<E> subList(int,int)', 'void sort(Comparator<? super E>)', 'E getFirst()', 'E getLast()', 'E removeFirst()', 'E removeLast()',
    'static <T> List<T> of(T...) => rt.ArrayList.of($1)', 'static <T> List<T> copyOf(Collection<T>) => new rt.ArrayList($1)',
  ] });
  cls('Set', 'Object', { js: 'rt.Set', isInterface: true, typeParams: ['E'], interfaces: ['Collection'], methods: ['static <T> Set<T> of(T...) => rt.HashSet.of($1)'] });
  cls('Queue', 'Object', { js: 'rt.Queue', isInterface: true, typeParams: ['E'], interfaces: ['Collection'], methods: ['boolean offer(E)', 'E poll()', 'E peek()', 'E remove() => $0.removeFirst()', 'E element() => $0.getFirst()'] });
  cls('Deque', 'Object', { js: 'rt.Deque', isInterface: true, typeParams: ['E'], interfaces: ['Queue'], methods: ['void addFirst(E)', 'void addLast(E)', 'E removeFirst()', 'E removeLast()', 'E peekFirst()', 'E peekLast()', 'void push(E)', 'E pop()', 'E pollFirst()', 'E pollLast()'] });
  cls('Iterator', 'Object', { js: 'rt.Iterator', isInterface: true, typeParams: ['E'], methods: ['boolean hasNext()', 'E next()', 'void remove()'] });
  cls('ListIterator', 'Object', { js: 'rt.Iterator', isInterface: true, typeParams: ['E'], interfaces: ['Iterator'], methods: ['boolean hasPrevious()', 'E previous()', 'void set(E)', 'void add(E)'] });
  cls('ArrayList', 'Object', { js: 'rt.ArrayList', typeParams: ['E'], interfaces: ['List'], ctors: ['()', '(int) => new rt.ArrayList()', '(Collection<? extends E>)'], methods: ['void ensureCapacity(int) => undefined', 'void trimToSize() => undefined'] });
  cls('LinkedList', 'Object', { js: 'rt.ArrayList', typeParams: ['E'], interfaces: ['List', 'Deque'], ctors: ['()', '(Collection<? extends E>)'] });
  cls('Stack', 'Object', { js: 'rt.Stack', typeParams: ['E'], interfaces: ['List'], ctors: ['()'], methods: ['E push(E)', 'E pop()', 'E peek()', 'boolean empty() => $0.isEmpty()', 'int search(Object)'] });
  cls('Vector', 'Object', { js: 'rt.ArrayList', typeParams: ['E'], interfaces: ['List'], ctors: ['()'] });
  cls('ArrayDeque', 'Object', { js: 'rt.ArrayList', typeParams: ['E'], interfaces: ['Deque'], ctors: ['()', '(int) => new rt.ArrayList()'] });
  cls('PriorityQueue', 'Object', { js: 'rt.PriorityQueue', typeParams: ['E'], interfaces: ['Queue'], ctors: ['()', '(Comparator<? super E>)', '(int,Comparator<? super E>) => new rt.PriorityQueue($2)'] });
  cls('HashSet', 'Object', { js: 'rt.HashSet', typeParams: ['E'], interfaces: ['Set'], ctors: ['()', '(Collection<? extends E>)', '(int) => new rt.HashSet()'] });
  cls('LinkedHashSet', 'Object', { js: 'rt.HashSet', typeParams: ['E'], interfaces: ['Set'], ctors: ['()', '(Collection<? extends E>)'] });
  cls('TreeSet', 'Object', { js: 'rt.TreeSet', typeParams: ['E'], interfaces: ['Set'], ctors: ['()', '(Collection<? extends E>)', '(Comparator<? super E>)'], methods: ['E first()', 'E last()'] });
  cls('Map', 'Object', { js: 'rt.Map', isInterface: true, typeParams: ['K', 'V'], methods: [
    'V get(Object)', 'V put(K,V)', 'V remove(Object)', 'boolean containsKey(Object)', 'boolean containsValue(Object)', 'int size()', 'boolean isEmpty()', 'void clear()', 'Set<K> keySet()', 'Collection<V> values()', 'Set<Map.Entry<K,V>> entrySet()', 'V getOrDefault(Object,V)', 'V putIfAbsent(K,V)', 'void putAll(Map<? extends K,? extends V>)', 'void forEach(BiConsumer<? super K,? super V>)', 'V merge(K,V,BiFunction<? super V,? super V,? extends V>)', 'V computeIfAbsent(K,Function<? super K,? extends V>)',
    'static <K,V> Map<K,V> of(Object...) => rt.HashMap.of($1)',
  ] });
  cls('Map.Entry', 'Object', { js: 'rt.MapEntry', isInterface: true, typeParams: ['K', 'V'], methods: ['K getKey()', 'V getValue()', 'V setValue(V)'] });
  LIB['Entry'] = LIB['Map.Entry'];
  cls('HashMap', 'Object', { js: 'rt.HashMap', typeParams: ['K', 'V'], interfaces: ['Map'], ctors: ['()', '(Map<? extends K,? extends V>)', '(int) => new rt.HashMap()'] });
  cls('LinkedHashMap', 'Object', { js: 'rt.HashMap', typeParams: ['K', 'V'], interfaces: ['Map'], ctors: ['()', '(Map<? extends K,? extends V>)'] });
  cls('TreeMap', 'Object', { js: 'rt.TreeMap', typeParams: ['K', 'V'], interfaces: ['Map'], ctors: ['()', '(Map<? extends K,? extends V>)'], methods: ['K firstKey()', 'K lastKey()'] });
  cls('Hashtable', 'Object', { js: 'rt.HashMap', typeParams: ['K', 'V'], interfaces: ['Map'], ctors: ['()'] });
  cls('Collections', 'Object', { js: 'rt.Collections', methods: [
    'static <T> void sort(List<T>) => rt.Collections.sort($1)', 'static <T> void sort(List<T>,Comparator<? super T>) => rt.Collections.sort($1,$2)', 'static void shuffle(List<?>) => rt.Collections.shuffle($1)', 'static void shuffle(List<?>,Random) => rt.Collections.shuffle($1,$2)',
    'static void reverse(List<?>) => rt.Collections.reverse($1)', 'static <T> T max(Collection<? extends T>) => rt.Collections.max($1)', 'static <T> T min(Collection<? extends T>) => rt.Collections.min($1)', 'static <T> List<T> emptyList() => new rt.ArrayList()', 'static <T> List<T> unmodifiableList(List<? extends T>) => $1', 'static void swap(List<?>,int,int) => rt.Collections.swap($1,$2,$3)', 'static int frequency(Collection<?>,Object) => rt.Collections.frequency($1,$2)', 'static <T> List<T> singletonList(T) => rt.ArrayList.of([$1])',
  ] });
  cls('Arrays', 'Object', { js: 'rt.Arrays', methods: [
    'static String toString(Object[]) => rt.Arrays.toString($1)', 'static String toString(int[]) => rt.Arrays.toString($1)', 'static String toString(double[]) => rt.Arrays.toString($1,"double")', 'static String toString(boolean[]) => rt.Arrays.toString($1)', 'static String toString(char[]) => rt.Arrays.toString($1,"char")', 'static String toString(long[]) => rt.Arrays.toString($1)',
    'static String deepToString(Object[]) => rt.Arrays.deepToString($1)',
    'static void sort(int[]) => rt.Arrays.sort($1)', 'static void sort(double[]) => rt.Arrays.sort($1)', 'static void sort(char[]) => rt.Arrays.sort($1)', 'static void sort(long[]) => rt.Arrays.sort($1)', 'static void sort(Object[]) => rt.Arrays.sort($1)', 'static <T> void sort(T[],Comparator<? super T>) => rt.Arrays.sort($1,$2)', 'static void sort(int[],int,int) => rt.Arrays.sortRange($1,$2,$3)',
    'static void fill(int[],int) => $1.fill($2)', 'static void fill(double[],double) => $1.fill($2)', 'static void fill(boolean[],boolean) => $1.fill($2)', 'static void fill(char[],char) => $1.fill($2)', 'static void fill(Object[],Object) => $1.fill($2)', 'static void fill(long[],long) => $1.fill($2)',
    'static <T> List<T> asList(T...) => rt.ArrayList.of($1)', 'static int[] copyOf(int[],int) => rt.Arrays.copyOf($1,$2,0)', 'static double[] copyOf(double[],int) => rt.Arrays.copyOf($1,$2,0)', 'static <T> T[] copyOf(T[],int) => rt.Arrays.copyOf($1,$2,null)', 'static int[] copyOfRange(int[],int,int) => $1.slice($2,$3)', 'static <T> T[] copyOfRange(T[],int,int) => $1.slice($2,$3)',
    'static boolean equals(int[],int[]) => rt.Arrays.equals($1,$2)', 'static boolean equals(Object[],Object[]) => rt.Arrays.equals($1,$2)', 'static boolean equals(double[],double[]) => rt.Arrays.equals($1,$2)', 'static boolean equals(char[],char[]) => rt.Arrays.equals($1,$2)', 'static boolean equals(boolean[],boolean[]) => rt.Arrays.equals($1,$2)',
    'static int binarySearch(int[],int) => rt.Arrays.binarySearch($1,$2)', 'static <T> Stream<T> stream(T[]) => rt.Stream.of($1)', 'static IntStream stream(int[]) => rt.Stream.of($1)',
  ] });
  cls('Random', 'Object', { js: 'rt.Random', ctors: ['()', '(long)'], methods: ['int nextInt(int)', 'int nextInt()', 'int nextInt(int,int) => $0.nextIntRange($1,$2)', 'double nextDouble()', 'boolean nextBoolean()', 'long nextLong()', 'float nextFloat() => $0.nextDouble()', 'double nextGaussian()', 'void setSeed(long)'] });
  cls('Objects', 'Object', { js: 'rt.Objects', methods: ['static boolean equals(Object,Object) => rt.$objEq($1,$2)', 'static int hash(Object...) => rt.$hashCode($1)', 'static boolean isNull(Object) => ($1==null)', 'static boolean nonNull(Object) => ($1!=null)', 'static String toString(Object) => rt.$str($1)', 'static <T> T requireNonNull(T) => rt.$requireNonNull($1)', 'static int hashCode(Object) => rt.$hashCode($1)'] });
  cls('Optional', 'Object', { js: 'rt.Optional', typeParams: ['T'], methods: ['boolean isPresent()', 'boolean isEmpty()', 'T get()', 'T orElse(T)', 'static <T> Optional<T> of(T) => rt.Optional.of($1)', 'static <T> Optional<T> empty() => rt.Optional.empty()', 'static <T> Optional<T> ofNullable(T) => rt.Optional.ofNullable($1)', 'void ifPresent(Consumer<? super T>)'] });
  // functional interfaces (lambdas compile to JS functions; calling them invokes directly)
  for (const [n, tp, ms] of [['Predicate', ['T'], ['boolean test(T) => $0($1)']], ['Consumer', ['T'], ['void accept(T) => $0($1)']], ['BiConsumer', ['T', 'U'], ['void accept(T,U) => $0($1,$2)']], ['Function', ['T', 'R'], ['R apply(T) => $0($1)']], ['BiFunction', ['T', 'U', 'R'], ['R apply(T,U) => $0($1,$2)']], ['Supplier', ['T'], ['T get() => $0()']], ['UnaryOperator', ['T'], ['T apply(T) => $0($1)']], ['BinaryOperator', ['T'], ['T apply(T,T) => $0($1,$2)']], ['IntPredicate', [], ['boolean test(int) => $0($1)']], ['IntFunction', ['R'], ['R apply(int) => $0($1)']], ['IntUnaryOperator', [], ['int applyAsInt(int) => $0($1)']], ['IntBinaryOperator', [], ['int applyAsInt(int,int) => $0($1,$2)']], ['ToIntFunction', ['T'], ['int applyAsInt(T) => $0($1)']], ['IntConsumer', [], ['void accept(int) => $0($1)']]]) {
    cls(n, 'Object', { js: 'Function', isInterface: true, typeParams: tp, methods: ms, isFunctional: true });
    LIB[n].isFunctional = true;
  }
  LIB.Runnable.isFunctional = true; LIB.Runnable.methods[0].template = '$0()';
  LIB.Comparator.isFunctional = true; LIB.Comparator.methods[0].template = 'rt.$callFn($0,"compare",$1,$2)';
  LIB.Comparator.methods.push(parseSig('Comparator<T> reversed() => rt.$reversedComparator($0)'), parseSig('static <T> Comparator<T> naturalOrder() => rt.$naturalOrder'), parseSig('static <T> Comparator<T> comparingInt(ToIntFunction<? super T>) => rt.$comparingInt($1)'), parseSig('static <T> Comparator<T> comparing(Function<? super T,?>) => rt.$comparing($1)'), parseSig('Comparator<T> thenComparing(Comparator<? super T>) => rt.$thenComparing($0,$1)'));
  LIB.Comparator.methods.forEach(m => { m.jsName = m.name; m.owner = 'Comparator'; });
  cls('Stream', 'Object', { js: 'rt.Stream', typeParams: ['T'], methods: ['Stream<T> filter(Predicate<? super T>)', '<R> Stream<R> map(Function<? super T,? extends R>)', 'void forEach(Consumer<? super T>)', 'long count()', 'List<T> toList()', 'Object collect(Object) => $0.toList()', 'Stream<T> sorted()', 'Stream<T> sorted(Comparator<? super T>)', 'Optional<T> findFirst()', 'boolean anyMatch(Predicate<? super T>)', 'boolean allMatch(Predicate<? super T>)', 'boolean noneMatch(Predicate<? super T>)', 'Stream<T> limit(long)', 'Stream<T> distinct()', 'int sum()', 'Optional<T> max(Comparator<? super T>)', 'Optional<T> min(Comparator<? super T>)', 'IntStream mapToInt(ToIntFunction<? super T>) => $0.map($1)', 'Object[] toArray()', 'Optional<T> reduce(BinaryOperator<T>)', 'T reduce(T,BinaryOperator<T>) => $0.reduce2($1,$2)'] });
  cls('IntStream', 'Stream', { js: 'rt.Stream', methods: ['static IntStream range(int,int) => rt.Stream.range($1,$2)', 'static IntStream rangeClosed(int,int) => rt.Stream.range($1,$2+1)', 'int sum()', 'double average() => $0.average()', 'Optional<Integer> max() => $0.max()', 'Optional<Integer> min() => $0.min()', 'int[] toArray()'] });
  cls('Collectors', 'Object', { js: 'rt.Collectors', methods: ['static Object toList() => null'] });

  // ---------------- greenfoot ----------------
  cls('Greenfoot', 'Object', {
    js: 'gf.Greenfoot', isFinal: true,
    methods: [
      'static void setWorld(World) => gf.Greenfoot.setWorld($1)', 'static String getKey() => gf.Greenfoot.getKey()', 'static boolean isKeyDown(String) => gf.Greenfoot.isKeyDown($1)',
      'static void delay(int) => $ASYNC_DELAY', 'static void setSpeed(int) => gf.Greenfoot.setSpeed($1)', 'static void stop() => gf.Greenfoot.stop()', 'static void start() => gf.Greenfoot.start()',
      'static int getRandomNumber(int) => gf.Greenfoot.getRandomNumber($1)', 'static void playSound(String) => gf.Greenfoot.playSound($1)',
      'static boolean mousePressed(Object) => gf.Greenfoot.mousePressed($1)', 'static boolean mouseClicked(Object) => gf.Greenfoot.mouseClicked($1)', 'static boolean mouseDragged(Object) => gf.Greenfoot.mouseDragged($1)', 'static boolean mouseDragEnded(Object) => gf.Greenfoot.mouseDragEnded($1)', 'static boolean mouseMoved(Object) => gf.Greenfoot.mouseMoved($1)',
      'static MouseInfo getMouseInfo() => gf.Greenfoot.getMouseInfo()', 'static int getMicLevel() => gf.Greenfoot.getMicLevel()', 'static String ask(String) => $ASYNC_ASK',
    ]
  });
  cls('Actor', 'Object', {
    js: 'gf.Actor', isAbstract: true, ctors: ['()'], protectedMethods: ['addedToWorld', 'intersects', 'getNeighbours', 'getObjectsAtOffset', 'getOneObjectAtOffset', 'getObjectsInRange', 'getIntersectingObjects', 'getOneIntersectingObject', 'isTouching', 'removeTouching'],
    methods: [
      'void act()', 'int getX()', 'int getY()', 'int getRotation()', 'void setRotation(int)', 'void turnTowards(int,int)', 'boolean isAtEdge()', 'void setLocation(int,int)', 'void move(int)', 'void turn(int)', 'void sleepFor(int)',
      'World getWorld()', '<W> W getWorldOfType(Class<W>)', 'void addedToWorld(World)', 'GreenfootImage getImage()', 'void setImage(String)', 'void setImage(GreenfootImage)',
      'boolean intersects(Actor)', '<A> List<A> getNeighbours(int,boolean,Class<A>)', '<A> List<A> getObjectsAtOffset(int,int,Class<A>)', 'Actor getOneObjectAtOffset(int,int,Class<?>)', '<A> List<A> getObjectsInRange(int,Class<A>)',
      '<A> List<A> getIntersectingObjects(Class<A>)', 'Actor getOneIntersectingObject(Class<?>)', 'boolean isTouching(Class<?>)', 'void removeTouching(Class<?>)',
    ]
  });
  cls('World', 'Object', {
    js: 'gf.World', isAbstract: true, ctors: ['(int,int,int)', '(int,int,int,boolean)'],
    methods: [
      'void setBackground(GreenfootImage)', 'void setBackground(String)', 'GreenfootImage getBackground()', 'Color getColorAt(int,int)', 'int getWidth()', 'int getHeight()', 'int getCellSize()',
      'void setPaintOrder(Class<?>...)', 'void setActOrder(Class<?>...)', 'void addObject(Actor,int,int)', 'void removeObject(Actor)', 'void removeObjects(Collection<? extends Actor>)', '<A> List<A> getObjects(Class<A>)', 'int numberOfObjects()', 'void repaint()',
      'void act()', 'void started()', 'void stopped()', '<A> List<A> getObjectsAt(int,int,Class<A>)', 'void showText(String,int,int)',
    ]
  });
  cls('GreenfootImage', 'Object', {
    js: 'gf.GreenfootImage', ctors: ['(String)', '(int,int)', '(GreenfootImage)', '(String,int,Color,Color)', '(String,int,Color,Color,Color)'],
    methods: [
      'int getWidth()', 'int getHeight()', 'void rotate(int)', 'void scale(int,int)', 'void mirrorVertically()', 'void mirrorHorizontally()', 'void fill()', 'void drawImage(GreenfootImage,int,int)', 'void setFont(Font)', 'Font getFont()',
      'void setColor(Color)', 'Color getColor()', 'Color getColorAt(int,int)', 'void setColorAt(int,int,Color)', 'void setTransparency(int)', 'int getTransparency()', 'void fillRect(int,int,int,int)', 'void clear()', 'void drawRect(int,int,int,int)', 'void drawString(String,int,int)',
      'void fillOval(int,int,int,int)', 'void drawOval(int,int,int,int)', 'void fillPolygon(int[],int[],int)', 'void drawPolygon(int[],int[],int)', 'void drawLine(int,int,int,int)', 'String toString()',
      'Object getAwtImage() => $0.getCanvas()',
    ]
  });
  cls('GreenfootSound', 'Object', { js: 'gf.GreenfootSound', ctors: ['(String)'], methods: ['void play()', 'void playLoop()', 'void stop()', 'void pause()', 'boolean isPlaying()', 'int getVolume()', 'void setVolume(int)', 'String toString()'] });
  cls('MouseInfo', 'Object', { js: 'gf.MouseInfo', methods: ['int getX()', 'int getY()', 'Actor getActor()', 'int getButton()', 'int getClickCount()', 'String toString()'] });
  cls('Color', 'Object', {
    js: 'gf.Color', ctors: ['(int,int,int)', '(int,int,int,int)'],
    fields: ['WHITE', 'LIGHT_GRAY', 'GRAY', 'DARK_GRAY', 'BLACK', 'RED', 'PINK', 'ORANGE', 'YELLOW', 'GREEN', 'MAGENTA', 'CYAN', 'BLUE'].map(c => `static Color ${c} => gf.Color.${c}`),
    methods: ['Color brighter()', 'Color darker()', 'boolean equals(Object)', 'int getRed()', 'int getGreen()', 'int getBlue()', 'int getAlpha()', 'int hashCode()', 'String toString()']
  });
  cls('Font', 'Object', { js: 'gf.Font', ctors: ['(String,boolean,boolean,int)', '(boolean,boolean,int)', '(String,int)', '(int)'], methods: ['boolean isPlain()', 'boolean isBold()', 'boolean isItalic()', 'String getName()', 'int getSize()', 'Font deriveFont(float)', 'boolean equals(Object)', 'int hashCode()', 'String toString()'] });
  cls('UserInfo', 'Object', { js: 'gf.UserInfo', methods: ['String getUserName()', 'int getInt(int)', 'String getString(int)', 'void setInt(int,int)', 'void setString(int,String)', 'int getScore()', 'void setScore(int)', 'int getRank()', 'static boolean isStorageAvailable() => gf.UserInfo.isStorageAvailable()', 'static UserInfo getMyInfo() => gf.UserInfo.getMyInfo()', 'boolean store()', 'static List getTop(int) => gf.UserInfo.getTop($1)', 'static List getNearby(int) => gf.UserInfo.getNearby($1)', 'GreenfootImage getUserImage()'] });

  // Bibliotheksmethoden, die auf andere Threads warten: der Compiler macht Aufrufer zu Generatoren (nur im Thread-Modus)
  const BLOCKING_NAMES = new Set();
  function markBlocking(clsName, names) { for (const m of LIB[clsName].methods) if (names.includes(m.name)) { m.blocking = true; BLOCKING_NAMES.add(m.name); } }
  markBlocking('Thread', ['join']); markBlocking('Object', ['wait']);
  // Klassen, deren Erzeugung den Thread-Modus einschaltet (Bibliotheksmodule ergänzen z. B. Socket)
  const THREAD_TYPES = new Set(['Thread']);
  // statische Wartepunkte wie Thread.sleep aus Bibliotheksmodulen ("Klasse.methode", z. B. GLOOP: Sys.warte) – Aufrufer werden Generatoren
  const SLEEP_CALLS = new Set();
  WG.types = { THREAD_TYPES, SLEEP_CALLS, BLOCKING_NAMES, markBlocking, LIB, cls, T, INT, LONG, DOUBLE, FLOAT, BOOLEAN, CHAR, BYTE, SHORT, VOID, UNKNOWN, NULL, PRIMS, BOXES, UNBOX, parseTypeStr, parseSig };
})();
