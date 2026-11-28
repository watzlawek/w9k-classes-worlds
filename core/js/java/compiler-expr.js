/* W9K Worlds – Compiler Teil 2: Ausdrücke */
(function () {
  'use strict';
  const { CompilerCore, t, safeLocal, suggest, HOOKS } = WG.compilerCore;
  const TY = WG.types;
  const LIB = TY.LIB;
  const P = CompilerCore.prototype;

  class Scope {
    constructor(parent, kind) { this.parent = parent; this.vars = new Map(); this.kind = kind || 'block'; }
    lookup(name) { let s = this; while (s) { if (s.vars.has(name)) return s.vars.get(name); s = s.parent; } return null; }
    declare(name, info) { this.vars.set(name, info); }
    hasInMethod(name) { let s = this; while (s) { if (s.vars.has(name)) return true; if (s.kind === 'method') break; s = s.parent; } return false; }
  }
  WG.compilerCore.Scope = Scope;

  // Build a child context
  P.childCtx = function (ctx, over) { const c = Object.assign({}, ctx, over || {}); c.parentCtx = ctx; return c; };

  P.strConv = function (code, type) {
    if (t.isString(type)) return code;
    if (t.isUnknown(type)) return `rt.$str(${code})`;
    switch (type.name) {
      case 'int': case 'long': case 'short': case 'byte': case 'boolean': return code;
      case 'double': return `rt.$dstr(${code})`;
      case 'float': return `rt.$fstr(${code})`;
      case 'char': return `String.fromCharCode(${code})`;
      case 'Double': return `rt.$str(${code})`;
      case 'Character': return `rt.$str(${code})`;
      case 'null': return '"null"';
      default: return `rt.$str(${code})`;
    }
  };

  // Convert value for assignment to target type (implicit conversions)
  P.convertAssign = function (r, toType, node, what) {
    const from = r.type;
    if (!this.isAssignable(from, toType, node)) {
      const f = t.unbox(from);
      if (t.isNumeric(f) && t.isNumeric(toType)) this.err(`Inkompatible Typen: möglicher Genauigkeitsverlust bei Umwandlung von ${t.str(from)} in ${t.str(toType)}${what ? ' (' + what + ')' : ''} – ggf. explizit casten: (${t.str(toType)})`, node);
      if (t.isString(toType) && !t.isPrim(from) && false) { }
      let hint = '';
      if (t.isString(toType) && t.isPrim(from)) hint = ` – z. B. "" + ${node && node.node === 'name' ? node.name : 'wert'} oder String.valueOf(...) verwenden`;
      else if (toType.name === 'char' && t.isString(from)) hint = " – ein einzelnes Zeichen wird in einfache Anführungszeichen gesetzt: 'a' (oder text.charAt(0))";
      else if (t.isPrim(toType) && t.isString(from)) hint = ` – z. B. ${toType.name === 'int' ? 'Integer.parseInt(...)' : toType.name === 'double' ? 'Double.parseDouble(...)' : toType.name === 'boolean' ? 'Boolean.parseBoolean(...) oder text.equals("...")' : 'eine Parse-Methode'} verwenden`;
      else if (t.isBoolean(toType) && t.isNumeric(from)) hint = ' – in Java ist eine Zahl kein Wahrheitswert; Vergleich schreiben, z. B. x != 0';
      else if (t.isRef(from) && t.isRef(toType) && !t.isNull(from) && this.isAssignable(toType, from)) hint = ` – ${t.str(toType)} ist eine Unterklasse von ${t.str(from)}; ein expliziter Cast ist nötig: (${t.str(toType)}) …`;
      this.err(`Inkompatible Typen: ${t.str(from)} kann nicht in ${t.str(toType)} umgewandelt werden${what ? ' (' + what + ')' : ''}` + hint, node);
    }
    let code = r.code;
    const f = t.unbox(from);
    if (t.isNumeric(toType) && t.isNumeric(f) && from.name !== toType.name) {
      // widening is value-preserving in JS; int literal -> char fine
      if (toType.name === 'char' && f.name !== 'char') code = `(${code} & 0xFFFF)`;
    }
    // boxing: double/float/char into reference context keep their Java representation
    if (t.isPrim(from) && !t.isPrim(toType) && !t.isUnknown(toType) && ['double', 'float', 'char'].includes(from.name)) code = `rt.$box(${code}, ${JSON.stringify(from.name === 'char' ? 'char' : 'double')})`;
    else if (t.isPrim(from) && t.isUnknown(toType) && ['double', 'float', 'char'].includes(from.name)) code = `rt.$box(${code}, ${JSON.stringify(from.name === 'char' ? 'char' : 'double')})`;
    // unboxing
    if (t.isPrim(toType) && !t.isPrim(from) && !t.isNull(from)) code = (from.name === 'Double' || from.name === 'Float' || from.name === 'Character' || from.name === 'Object' || from.name === 'Number' || from.name === 'Comparable') ? `rt.$unbox(${code})` : code;
    return code;
  };

  P.lookupName = function (name, ctx, node) {
    // returns {kind:'local'|'field'|'static'|'class', ...}
    const local = ctx.scope.lookup(name);
    if (local) return { kind: 'local', info: local };
    // fields of current class chain and outer classes
    let c = ctx, hops = [];
    while (c) {
      const f = this.findField(c.cls, name);
      if (f) return { kind: f.isStatic ? 'static' : 'field', field: f, viaCtx: c, hops: hops.slice() };
      if (!c.outer) break;
      hops.push(c.outerVar);
      c = c.outer;
    }
    const cls = this.resolveClassName(name, ctx, node);
    if (cls) return { kind: 'class', cls };
    return null;
  };

  P.classRef = function (cls) {
    if (cls.isLib) return cls.jsRef;
    return cls.jsRef;
  };
  P.typeOfClass = function (cls) { return { name: cls.name, args: [] }; };

  P.thisRef = function (ctx, targetCtx) {
    // reference to 'this' of targetCtx from within ctx (through outer hops)
    if (ctx === targetCtx || !targetCtx) return 'this';
    let c = ctx, path = 'this';
    while (c && c !== targetCtx) { if (!c.outer) break; path = c.outerVar; c = c.outer; }
    return path;
  };

  // ------------------------------------------------------------------
  P.cx = function (e, ctx, expected) {
    switch (e.node) {
      case 'literal': return this.cxLiteral(e);
      case 'paren': { const r = this.cx(e.expr, ctx, expected); return { code: `(${r.code})`, type: r.type, isType: r.isType, cls: r.cls }; }
      case 'name': return this.cxName(e, ctx);
      case 'this': {
        if (ctx.isStatic) this.err("'this' kann in einer statischen Methode nicht verwendet werden", e);
        if (e.qualifier) { const q = this.cx(e.qualifier, ctx); if (!q.isType) this.err("Klassenname vor '.this' erwartet", e); let c = ctx; while (c && c.cls !== q.cls) c = c.outer; if (!c) this.err(`'${q.cls.name}.this' ist hier nicht verfügbar`, e); return { code: this.thisRef(ctx, c), type: this.typeOfClass(q.cls) }; }
        return { code: 'this', type: this.typeOfClass(ctx.cls) };
      }
      case 'super': { if (ctx.isStatic) this.err("'super' kann in einer statischen Methode nicht verwendet werden", e); const sc = this.superOf(ctx.cls); return { code: 'super', type: sc ? this.typeOfClass(sc) : TY.UNKNOWN, isSuper: true }; }
      case 'fieldAccess': return this.cxFieldAccess(e, ctx);
      case 'methodCall': return this.cxMethodCall(e, ctx);
      case 'new': return this.cxNew(e, ctx);
      case 'newArray': return this.cxNewArray(e, ctx);
      case 'arrayInit': {
        if (!expected || !t.isArray(expected)) this.err('Array-Initialisierer { ... } ist hier nur mit Array-Typ erlaubt (z. B. int[] a = {1, 2})', e);
        return this.cxArrayInit(e, ctx, expected);
      }
      case 'index': {
        const a = this.cx(e.target, ctx); const i = this.cx(e.index, ctx);
        if (!t.isArray(a.type) && !t.isUnknown(a.type)) this.err(`Index-Zugriff [ ] ist nur auf Arrays möglich, nicht auf ${t.str(a.type)}` + (this.isTypeSubOf(a.type, 'List') ? ' – bei Listen .get(i) verwenden' : ''), e);
        if (!t.isUnknown(i.type) && !t.isIntegral(t.unbox(i.type)) || (i.type && i.type.name === 'long')) this.err(`Array-Index muss vom Typ int sein, nicht ${t.str(i.type)}`, e.index);
        return { code: `rt.$ai(${a.code}, ${i.code})`, type: t.isArray(a.type) ? a.type.elem : TY.UNKNOWN };
      }
      case 'unary': return this.cxUnary(e, ctx);
      case 'postfix': return this.cxIncDec(e, ctx, true);
      case 'binary': return this.cxBinary(e, ctx);
      case 'assign': return this.cxAssign(e, ctx);
      case 'cond': {
        const c = this.cx(e.cond, ctx); this.requireBoolean(c, e.cond, 'Bedingung des ?:-Operators');
        const a = this.cx(e.then, ctx, expected), b = this.cx(e.else, ctx, expected);
        let type;
        const ua = t.unbox(a.type), ub = t.unbox(b.type);
        if (t.isNumeric(ua) && t.isNumeric(ub)) type = ua.name === ub.name ? ua : t.promote(ua, ub);
        else if (t.isNull(a.type)) type = b.type; else if (t.isNull(b.type)) type = a.type;
        else if (t.eq(a.type, b.type)) type = a.type;
        else if (this.isAssignable(a.type, b.type)) type = b.type; else if (this.isAssignable(b.type, a.type)) type = a.type;
        else type = TY.UNKNOWN;
        return { code: `(${c.code} ? ${a.code} : ${b.code})`, type };
      }
      case 'cast': return this.cxCast(e, ctx);
      case 'instanceof': return this.cxInstanceof(e, ctx);
      case 'classLit': {
        const ty = this.resolveType(e.type, ctx);
        return { code: this.classLiteral(ty), type: { name: 'Class', args: [t.box(ty)] } };
      }
      case 'lambda': return this.cxLambda(e, ctx, expected);
      case 'methodRef': return this.cxMethodRef(e, ctx, expected);
      case 'switchExpr': return this.cxSwitchExpr(e, ctx, expected);
      case 'ctorCall': this.err(`'${e.kind}(...)' ist nur als erste Anweisung in einem Konstruktor erlaubt`, e);
    }
    this.err('Nicht unterstützter Ausdruck: ' + e.node, e);
  };

  P.classLiteral = function (ty) {
    if (t.isArray(ty)) return 'Array';
    if (t.isPrim(ty)) return ({ int: 'rt.JInteger', double: 'rt.JDouble', boolean: 'rt.JBoolean', char: 'rt.JCharacter', long: 'rt.JLong', float: 'rt.JDouble' })[ty.name] || 'rt.JObject';
    if (t.isUnknown(ty)) return 'rt.JObject';
    const cls = this.clsOf(ty);
    if (!cls) return 'rt.JObject';
    if (cls.isInterface) return cls.isLib ? (cls.jsRef && cls.jsRef !== 'Function' ? cls.jsRef : `rt.$iface(${JSON.stringify(cls.name)})`) : cls.jsRef;
    return this.classRef(cls);
  };

  P.cxLiteral = function (e) {
    switch (e.litType) {
      case 'int': return { code: e.value < 0 ? `(${e.value})` : String(e.value), type: TY.INT, isConst: true };
      case 'long': return { code: e.value < 0 ? `(${e.value})` : String(e.value), type: TY.LONG, isConst: true };
      case 'double': { let s = String(e.value); if (!/[.eE]/.test(s) && Number.isFinite(e.value)) s += '.0'; return { code: e.value < 0 ? `(${s})` : s, type: TY.DOUBLE, isConst: true }; }
      case 'float': { let s = String(e.value); if (!/[.eE]/.test(s) && Number.isFinite(e.value)) s += '.0'; return { code: e.value < 0 ? `(${s})` : s, type: TY.FLOAT, isConst: true }; }
      case 'boolean': return { code: String(e.value), type: TY.BOOLEAN, isConst: true };
      case 'char': return { code: String(e.value), type: TY.CHAR, isConst: true };
      case 'String': return { code: JSON.stringify(e.value), type: { name: 'String', args: [] }, isConst: true };
      case 'null': return { code: 'null', type: TY.NULL };
    }
  };

  P.cxName = function (e, ctx) {
    const r = this.lookupName(e.name, ctx, e);
    if (!r) {
      const cands = [];
      let s = ctx.scope; while (s) { for (const k of s.vars.keys()) cands.push(k); s = s.parent; }
      cands.push(...this.allFieldNames(ctx.cls), ...Object.keys(this.classes), ...Object.keys(LIB).filter(k => !k.includes('.')));
      const sug = suggest(e.name, cands);
      const methodSame = this.allMethodsNamed(ctx.cls, e.name).length ? ` – '${e.name}' ist eine Methode; Aufruf mit Klammern: ${e.name}(...)` : '';
      this.err(`Variable oder Klasse '${e.name}' wurde nicht gefunden` + (sug ? ` – meintest du '${sug}'?` : methodSame || ' (Variable deklarieren oder Schreibweise prüfen; Java unterscheidet Groß-/Kleinschreibung)'), e);
    }
    switch (r.kind) {
      case 'local': return { code: r.info.jsName, type: r.info.type, isLocal: true, local: r.info };
      case 'field': {
        if (ctx.isStatic && r.viaCtx === ctx) this.err(`Auf das Attribut '${e.name}' kann aus einer statischen Methode nicht zugegriffen werden (es gehört zu einem Objekt)`, e);
        const base = this.thisRef(ctx, r.viaCtx);
        return { code: `${base}.${r.field.jsName}`, type: r.field.type, field: r.field, isLValue: true };
      }
      case 'static': return { code: this.staticFieldRef(r.field), type: r.field.type, field: r.field, isLValue: !r.field.template };
      case 'class': return { code: this.classRef(r.cls), type: { name: '$class', cls: r.cls }, isType: true, cls: r.cls };
    }
  };

  P.staticFieldRef = function (f) {
    if (f.template) return f.template;
    const owner = this.findClass(f.owner);
    return `${this.classRef(owner)}.${f.jsName}`;
  };

  P.cxFieldAccess = function (e, ctx) {
    const tg = this.cx(e.target, ctx);
    if (tg.isType) {
      const cls = tg.cls;
      const f = this.findField(cls, e.name);
      if (f) {
        if (!f.isStatic) this.err(`'${e.name}' ist kein statisches Attribut von '${cls.name}' – Zugriff nur über ein Objekt möglich`, e);
        return { code: this.staticFieldRef(f), type: f.type, field: f, isLValue: !f.template && !f.isEnumConstant };
      }
      const nested = this.classes[cls.name + '.' + e.name];
      if (nested) return { code: this.classRef(nested), type: { name: '$class', cls: nested }, isType: true, cls: nested };
      const sug = suggest(e.name, this.allFieldNames(cls));
      this.err(`Statisches Attribut '${e.name}' in Klasse '${cls.name}' nicht gefunden` + (sug ? ` – meintest du '${sug}'?` : (this.allMethodsNamed(cls, e.name).length ? ` – '${e.name}' ist eine Methode: ${e.name}(...)` : '')), e);
    }
    if (tg.isSuper) {
      const f = this.findField(this.superOf(ctx.cls), e.name);
      if (!f) this.err(`Attribut '${e.name}' in der Oberklasse nicht gefunden`, e);
      return { code: `this.${f.jsName}`, type: f.type, field: f, isLValue: true };
    }
    const ty = tg.type;
    if (t.isPrim(ty)) this.err(`${t.str(ty)} ist ein primitiver Typ und hat keine Attribute (.${e.name})`, e);
    if (t.isArray(ty)) {
      if (e.name === 'length') return { code: `${tg.code}.length`, type: TY.INT };
      this.err(`Arrays haben kein Attribut '${e.name}'` + (e.name === 'size' ? " – bei Arrays 'length' (ohne Klammern) verwenden" : ''), e);
    }
    if (t.isUnknown(ty)) return { code: `rt.$fieldGet(${tg.code}, ${JSON.stringify(e.name)})`, type: TY.UNKNOWN };
    const cls = this.clsOf(ty);
    if (!cls) return { code: `${tg.code}.${e.name}`, type: TY.UNKNOWN };
    const f = this.findField(cls, e.name);
    if (!f) {
      if (ty.name === 'String' && e.name === 'length') this.err("Bei Strings ist length eine Methode: .length()", e);
      const sug = suggest(e.name, this.allFieldNames(cls));
      const m = this.allMethodsNamed(cls, e.name);
      this.err(`Attribut '${e.name}' in Klasse '${cls.name}' nicht gefunden` + (sug ? ` – meintest du '${sug}'?` : m.length ? ` – '${e.name}' ist eine Methode: .${e.name}(...)` : ''), e);
    }
    if (f.access === 'private' && f.owner !== ctx.cls.name && !this.isOuterOf(ctx, f.owner) && !this.sameTopLevel(ctx, f.owner)) this.err(`Attribut '${e.name}' ist in '${f.owner}' private und von außen nicht zugänglich (Getter verwenden)`, e);
    if (f.isStatic) return { code: `(${tg.code}, ${this.staticFieldRef(f)})`, type: f.type, field: f };
    const map = this.typeArgMap(ty, cls);
    if (f.template) return { code: f.template.replace(/\$0/g, `(${tg.code})`), type: this.subst(f.type, map) };
    return { code: `${tg.code}.${f.jsName}`, type: this.subst(f.type, map), field: f, isLValue: true };
  };
  P.isOuterOf = function (ctx, clsName) { let c = ctx; while (c) { if (c.cls.name === clsName) return true; c = c.outer; } return false; };
  // private ist innerhalb derselben äußersten Klasse zugänglich (auch zwischen innerer und äußerer Klasse)
  P.sameTopLevel = function (ctx, ownerName) { const top = n => String(n).split('.')[0].split('$')[0]; let c = ctx; while (c) { if (top(c.cls.name) === top(ownerName)) return true; c = c.outer; } return false; };

  // ---------------- method calls ----------------
  P.cxArgs = function (args, ctx, paramTypes) {
    return args.map((a, i) => this.cx(a, ctx, paramTypes ? paramTypes[i] : undefined));
  };
  P.applyTemplate = function (tmpl, recv, argCodes) {
    return tmpl.replace(/\$\*/g, argCodes.join(', ')).replace(/\$(\d+)/g, (m, n) => n === '0' ? recv : (argCodes[n - 1] !== undefined ? argCodes[n - 1] : 'undefined'));
  };
  P.packArgs = function (m, argRs, argNodes, ctx) {
    // handle varargs packing + conversions; returns array of codes
    const n = m.params.length;
    const codes = [];
    for (let i = 0; i < argRs.length; i++) {
      if (m.varargs && i >= n - 1) break;
      codes.push(this.convertAssign(argRs[i], m.params[i], argNodes[i], `Argument ${i + 1} von ${m.name}`));
    }
    if (m.varargs) {
      const rest = argRs.slice(n - 1);
      const vt = m.params[n - 1];
      if (rest.length === 1 && t.isArray(rest[0].type) && this.isAssignable(rest[0].type, vt)) codes.push(rest[0].code);
      else if (rest.length === 1 && t.isNull(rest[0].type)) codes.push('null');
      else codes.push(`rt.$arr(${JSON.stringify(t.elemTypeName(vt.elem))}, [${rest.map((r, i) => this.convertAssign(r, vt.elem, argNodes[n - 1 + i], `Argument ${n + i} von ${m.name}`)).join(', ')}])`);
    }
    return codes;
  };
  P.methodNotFound = function (cls, name, argTypes, node, isStaticCtx) {
    const same = this.allMethodsNamed(cls, name);
    if (same.length) {
      const sigs = same.map(m => `${m.name}(${m.params.map(t.str).join(', ')})`).join(' oder ');
      this.err(`Methode '${name}' in '${cls.name}' kann nicht mit den Argumenten (${argTypes.map(t.str).join(', ')}) aufgerufen werden – erwartet wird ${sigs}`, node);
    }
    const sug = suggest(name, this.allMethodNames(cls));
    const fieldSame = this.findField(cls, name) ? ` – '${name}' ist ein Attribut, keine Methode (ohne Klammern verwenden)` : '';
    this.err(`Methode '${name}(${argTypes.map(t.str).join(', ')})' in Klasse '${cls.name}' nicht gefunden` + (sug ? ` – meintest du '${sug}'?` : fieldSame), node);
  };

  P.finishCall = function (m, callCode, ctx, node, isLibHook) {
    // Bibliotheksaufruf, der auf andere Threads wartet (join, wait, readLine …): im Generator echt warten
    if (m && m.blocking) return ctx.isGenerator ? `(yield* rt.$await(${callCode}))` : `rt.$awaitSync(${callCode})`;
    // Runnable.run()/Thread.run() können im Thread-Modus Generatoren liefern (Lambdas, überschriebenes run)
    if (m && this.threadMode && m.name === 'run' && (m.owner === 'Runnable' || m.owner === 'Thread')) return ctx.isGenerator ? `(yield* rt.$toGen(${callCode}))` : `rt.$runSync(${callCode})`;
    if (m && m.asyncDyn) return ctx.isGenerator ? `(yield* rt.$toGen(${callCode}))` : `rt.$runSync(${callCode})`;
    // wrap async calls
    if (m && m.async) {
      return ctx.isGenerator ? `(yield* ${callCode})` : `rt.$runSync(${callCode})`;
    }
    if (isLibHook) return ctx.isGenerator ? `(yield* rt.$toGen(${callCode}))` : `rt.$runSync(${callCode})`;
    return callCode;
  };

  P.cxMethodCall = function (e, ctx) {
    // ---- unqualified ----
    if (!e.target) {
      const argRs = this.cxArgs(e.args, ctx);
      const argTypes = argRs.map(r => r.type);
      let c = ctx;
      while (c) {
        const cands = this.allMethodsNamed(c.cls, e.name);
        if (cands.length) {
          const m = this.pickOverload(cands, argTypes, e.args, e.name, e);
          if (!m) this.methodNotFound(c.cls, e.name, argTypes, e);
          if (!m.isStatic && ctx.isStatic && c === ctx) this.err(`Die Instanzmethode '${e.name}' kann aus einer statischen Methode nicht aufgerufen werden (kein Objekt vorhanden)`, e);
          const argRs2 = this.retypeLambdas(argRs, e.args, m, ctx, new Map());
          const codes = this.packArgs(m, argRs2, e.args, ctx);
          let code;
          const owner = this.findClass(m.owner);
          if (m.isStatic) {
            code = m.template ? this.applyTemplate(m.template, null, codes) : `${this.classRef(owner)}.${m.jsName}(${codes.join(', ')})`;
            if (m.template === '$ASYNC_DELAY' || m.template === '$ASYNC_ASK' || m.template === '$ASYNC_SLEEP') code = this.asyncIntrinsic(m, codes, ctx);
          } else {
            const base = this.thisRef(ctx, c);
            code = m.template ? this.applyTemplate(m.template, base, codes) : `${base}.${m.jsName}(${codes.join(', ')})`;
          }
          const ret = this.substMethodRet(m, argTypes, new Map());
          return { code: this.finishCall(m, code, ctx, e, owner.isLib && HOOKS.has(m.name)), type: ret };
        }
        c = c.outer;
      }
      const sug = suggest(e.name, this.allMethodNames(ctx.cls));
      const threadHint = ['start', 'join', 'interrupt', 'isAlive', 'setDaemon', 'isInterrupted'].includes(e.name) && this.isSubclassOf(ctx.cls, 'Thread') ? ` – eigene Threads (Thread.start) werden in ${WG.APP_NAME || 'W9K Classes'} noch nicht unterstützt` : '';
      const hint = threadHint || (sug ? ` – meintest du '${sug}'?` : (WG.APP_NAME !== 'W9K Classes' && LIB.Greenfoot && LIB.Greenfoot.methods.some(m => m.name === e.name) ? ` – '${e.name}' ist eine statische Methode der Klasse Greenfoot: Greenfoot.${e.name}(...)` : (LIB.Math.methods.some(m => m.name === e.name) ? ` – meintest du Math.${e.name}(...)?` : (e.name === 'println' || e.name === 'print' ? ' – System.out.println(...) schreiben' : ''))));
      this.err(`Methode '${e.name}(${argTypes.map(t.str).join(', ')})' wurde in Klasse '${ctx.cls.simpleName || ctx.cls.name}' (und ihren Oberklassen) nicht gefunden` + hint, e);
    }
    // ---- qualified ----
    const tg = this.cx(e.target, ctx);
    const argRs = this.cxArgs(e.args, ctx);
    const argTypes = argRs.map(r => r.type);
    if (tg.isType) {
      const cls = tg.cls;
      const cands = this.allMethodsNamed(cls, e.name);
      if (!cands.length) {
        const sug = suggest(e.name, this.allMethodNames(cls));
        this.err(`Statische Methode '${e.name}' in Klasse '${cls.name}' nicht gefunden` + (sug ? ` – meintest du '${sug}'?` : ''), e);
      }
      const m = this.pickOverload(cands, argTypes, e.args, e.name, e);
      if (!m) this.methodNotFound(cls, e.name, argTypes, e);
      if (!m.isStatic) this.err(`'${e.name}' ist keine statische Methode – sie muss über ein Objekt aufgerufen werden, z. B. ${cls.name.toLowerCase()}.${e.name}(...)` + (cls.name === ctx.cls.name ? ` (oder einfach ${e.name}(...))` : ''), e);
      const argRs2 = this.retypeLambdas(argRs, e.args, m, ctx, new Map());
      const codes = this.packArgs(m, argRs2, e.args, ctx);
      let code;
      if (m.template === '$ASYNC_DELAY' || m.template === '$ASYNC_ASK' || m.template === '$ASYNC_SLEEP') code = this.asyncIntrinsic(m, codes, ctx);
      else code = m.template ? this.applyTemplate(m.template, null, codes) : `${this.classRef(this.findClass(m.owner))}.${m.jsName}(${codes.join(', ')})`;
      return { code: this.finishCall(m, code, ctx, e, false), type: this.substMethodRet(m, argTypes, new Map()) };
    }
    const ty = tg.type;
    if (t.isPrim(ty)) this.err(`${t.str(ty)} ist ein primitiver Typ – darauf können keine Methoden aufgerufen werden (.${e.name}())` + (ty.name === 'int' && e.name === 'length' ? '' : ''), e);
    if (t.isArray(ty)) {
      if (e.name === 'length') this.err("Bei Arrays ist length ein Attribut: .length (ohne Klammern)", e);
      if (e.name === 'clone' && !e.args.length) return { code: `rt.$arr(${JSON.stringify(t.elemTypeName(ty.elem))}, ${tg.code}.slice())`, type: ty };
      if (e.name === 'equals') return { code: `(${tg.code} === ${argRs[0].code})`, type: TY.BOOLEAN };
      if (e.name === 'toString') return { code: `rt.$str(${tg.code})`, type: { name: 'String', args: [] } };
      this.err(`Arrays haben keine Methode '${e.name}'` + (e.name === 'size' || e.name === 'get' || e.name === 'add' ? ` – '${e.name}' gibt es bei Listen (ArrayList), nicht bei Arrays` : ''), e);
    }
    if (tg.isSuper) {
      const sc = this.superOf(ctx.cls);
      const cands = this.allMethodsNamed(sc, e.name);
      if (!cands.length) this.methodNotFound(sc, e.name, argTypes, e);
      const m = this.pickOverload(cands, argTypes, e.args, e.name, e);
      if (!m) this.methodNotFound(sc, e.name, argTypes, e);
      if (m.isAbstract) this.err(`'super.${e.name}()' ist nicht möglich: die Methode ist in '${m.owner}' abstrakt`, e);
      const codes = this.packArgs(m, argRs, e.args, ctx);
      const owner = this.findClass(m.owner);
      const code = m.template && owner.isLib ? this.applyTemplate(m.template, 'this', codes) : `super.${m.jsName}(${codes.join(', ')})`;
      if (ctx.isLambda) this.err("'super.' kann innerhalb eines Lambda-Ausdrucks nicht verwendet werden", e);
      return { code: this.finishCall(m, code, ctx, e, owner.isLib && HOOKS.has(m.name)), type: this.substMethodRet(m, argTypes, this.typeArgMap({ name: sc.name, args: ctx.cls.superTypeArgs || [] }, sc)) };
    }
    if (t.isUnknown(ty) || ty.name === '$lambda') {
      // dynamic
      const codes = argRs.map(r => r.code);
      const isAsync = this.asyncByNameArity && this.asyncByNameArity.has(e.name + '/' + e.args.length);
      let code = `rt.$dyn(${tg.code}, ${JSON.stringify(e.name)}, [${codes.join(', ')}])`;
      if (isAsync) code = ctx.isGenerator ? `(yield* rt.$toGen(${code}))` : `rt.$runSync(${code})`;
      else if (HOOKS.has(e.name)) code = ctx.isGenerator ? `(yield* rt.$toGen(${code}))` : `rt.$runSync(${code})`;
      return { code, type: TY.UNKNOWN };
    }
    const cls = this.clsOf(ty);
    if (!cls) return { code: `rt.$dyn(${tg.code}, ${JSON.stringify(e.name)}, [${argRs.map(r => r.code).join(', ')}])`, type: TY.UNKNOWN };
    if (ty.name === 'Class') {
      // Class<T> methods
      const m = LIB.Class.methods.find(x => x.name === e.name) || LIB.Object.methods.find(x => x.name === e.name);
      if (!m) this.err(`Methode '${e.name}' für Class nicht verfügbar`, e);
      return { code: this.applyTemplate(m.template, tg.code, argRs.map(r => r.code)), type: m.ret.name === 'Class' ? { name: 'Class', args: [TY.UNKNOWN] } : m.ret };
    }
    const cands = this.allMethodsNamed(cls, e.name);
    if (!cands.length) this.methodNotFound(cls, e.name, argTypes, e);
    const map = this.typeArgMap(ty, cls);
    // substitute receiver generics into candidate param types for overload resolution
    const candsSub = cands.map(m => Object.assign({}, m, { params: m.params.map(p => this.subst(p, map)), $orig: m }));
    let m = this.pickOverload(candsSub, argTypes, e.args, e.name, e);
    if (!m) this.methodNotFound(cls, e.name, argTypes, e);
    const orig = m.$orig;
    if (orig.access === 'private' && orig.owner !== ctx.cls.name && !this.isOuterOf(ctx, orig.owner) && !this.sameTopLevel(ctx, orig.owner)) this.err(`Methode '${e.name}' ist in '${orig.owner}' private und kann von außen nicht aufgerufen werden`, e);
    if (orig.access === 'protected' && !orig.owner.match(/^(Actor|World)$/) === false && false) { }
    const argRs2 = this.retypeLambdas(argRs, e.args, m, ctx, map);
    const codes = this.packArgs(m, argRs2, e.args, ctx);
    const owner = this.findClass(orig.owner);
    let code;
    if (orig.isStatic) code = orig.template ? this.applyTemplate(orig.template, null, codes) : `${this.classRef(owner)}.${orig.jsName}(${codes.join(', ')})`;
    else if (orig.template && owner.isLib) code = this.applyTemplate(orig.template, tg.code, codes);
    else code = `${tg.code}.${orig.jsName}(${codes.join(', ')})`;
    const ret = this.substMethodRet(m, argTypes, map);
    return { code: this.finishCall(orig, code, ctx, e, owner.isLib && HOOKS.has(orig.name) && !cls.isLib === false ? owner.isLib && HOOKS.has(orig.name) : false), type: ret };
  };

  P.asyncIntrinsic = function (m, codes, ctx) {
    if (m.template === '$ASYNC_SLEEP') { const ms = codes.length ? codes[0] : '16'; return ctx.isGenerator ? `(yield {sleep: ${ms}})` : `rt.$threadSleep(${ms})`; } // ohne Argument (Sys.warte()): ein Bild
    if (m.template === '$ASYNC_DELAY') return ctx.isGenerator ? `(yield {delay: ${codes[0]}})` : `rt.$runSync((function*(){ yield {delay: ${codes[0]}}; })())`;
    return ctx.isGenerator ? `(yield {ask: ${codes[0]}})` : `rt.$syncInput(${codes[0]})`;
  };

  P.substMethodRet = function (m, argTypes, recvMap) {
    let ret = m.ret;
    const vars = m.typeParams || [];
    const map = new Map(recvMap);
    if (vars.length) { m.params.forEach((p, i) => { if (argTypes[i]) this.inferTypeVars(p, argTypes[i], vars, map); }); for (const v of vars) if (!map.has(v)) map.set(v, TY.UNKNOWN); }
    ret = this.subst(ret, map);
    if (ret && ret.isTypeVar) return TY.UNKNOWN;
    return ret;
  };

  // Lambdas passed as args: re-compile with parameter types from the functional interface
  P.retypeLambdas = function (argRs, argNodes, m, ctx, map) {
    return argRs.map((r, i) => {
      const node = argNodes[i];
      if (!node || (node.node !== 'lambda' && node.node !== 'methodRef')) return r;
      let pt = m.params[Math.min(i, m.params.length - 1)];
      if (m.varargs && i >= m.params.length - 1) pt = pt.elem;
      pt = this.subst(pt, map);
      const vars = m.typeParams || [];
      const imap = new Map(map); m.params.forEach((p, j) => { if (j !== i && argRs[j]) this.inferTypeVars(p, argRs[j].type, vars, imap); });
      pt = this.subst(pt, imap);
      return node.node === 'lambda' ? this.cxLambda(node, ctx, pt) : this.cxMethodRef(node, ctx, pt);
    });
  };

  P.functionalMethod = function (ifaceType) {
    if (!ifaceType || t.isUnknown(ifaceType)) return null;
    const cls = this.clsOf(ifaceType);
    if (!cls || !cls.isInterface) return null;
    const abstractMs = [];
    for (const h of this.hierarchy(cls)) for (const m of h.methods) if ((m.isAbstract || (cls.isLib && !m.isStatic && !m.isDefault && !['reversed', 'thenComparing'].includes(m.name))) && !['equals', 'hashCode', 'toString'].includes(m.name) && !abstractMs.some(x => this.sameSig(x, m))) abstractMs.push(m);
    if (abstractMs.length !== 1) return cls.isFunctional && abstractMs.length ? { m: abstractMs[0], cls } : null;
    return { m: abstractMs[0], cls };
  };

  P.cxLambda = function (e, ctx, expected) {
    const fm = this.functionalMethod(expected);
    const map = fm ? this.typeArgMap(expected, fm.cls) : new Map();
    const scope = new Scope(ctx.scope, 'lambda');
    // Thread-Modus: Lambda als Runnable (new Thread(() -> …)) wird ein Generator, damit sie warten/unterbrochen werden kann
    const genLambda = !!(this.threadMode && fm && fm.cls && fm.cls.name === 'Runnable');
    const lctx = this.childCtx(ctx, { scope, isGenerator: genLambda, isLambda: true, returnType: fm ? this.subst(fm.m.ret, map) : TY.UNKNOWN, labels: [] });
    const params = e.params.map((p, i) => {
      let ty = p.type ? this.resolveType(p.type, ctx) : (fm && fm.m.params[i] ? this.subst(fm.m.params[i], map) : TY.UNKNOWN);
      if (ty && ty.isTypeVar) ty = TY.UNKNOWN;
      if (ctx.scope.hasInMethod(p.name)) this.err(`Lambda-Parameter '${p.name}' ist bereits als Variable definiert`, e);
      const js = safeLocal(p.name);
      scope.declare(p.name, { type: ty, jsName: js });
      return js;
    });
    if (fm && fm.m.params.length !== e.params.length) this.err(`Lambda hat ${e.params.length} Parameter, das Interface ${fm.cls.name} erwartet aber ${fm.m.params.length}`, e);
    let body;
    if (e.body.node === 'block') {
      const lines = this.cxBlockBody(e.body, lctx);
      body = `{\n${lines}\n}`;
    } else {
      const r = this.cx(e.body, lctx);
      body = t.isVoid(lctx.returnType) ? `{ ${r.code}; }` : `(${r.code})`;
    }
    const retType = fm ? this.subst(fm.m.ret, map) : TY.UNKNOWN;
    if (genLambda) return { code: `(function* (${params.join(', ')}) ${body.startsWith('{') ? body : `{ return ${body}; }`}).bind(this)`, type: expected, lambdaRet: retType };
    return { code: `((${params.join(', ')}) => ${body})`, type: expected && fm ? expected : { name: '$lambda' }, lambdaRet: retType };
  };

  P.cxMethodRef = function (e, ctx, expected) {
    const name = e.name;
    if (e.type) { // X[]::new
      return { code: `((n) => rt.$newArray(${JSON.stringify(t.elemTypeName(this.resolveType(e.type, ctx)))}, [n]))`, type: expected || { name: '$lambda' } };
    }
    const tg = this.cx(e.target, ctx);
    if (tg.isType) {
      const cls = tg.cls;
      if (name === 'new') {
        if (cls.isLib) return { code: `((...a) => new ${cls.jsRef}(...a))`, type: expected || { name: '$lambda' } };
        return { code: `((...a) => rt.$newDyn(${cls.jsRef}, a))`, type: expected || { name: '$lambda' } };
      }
      const ms = this.allMethodsNamed(cls, name);
      if (!ms.length) this.methodNotFound(cls, name, [], e);
      const st = ms.find(m => m.isStatic);
      if (st && (ms.length === 1 || !this.functionalMethod(expected) || this.functionalMethod(expected).m.params.length === st.params.length)) {
        if (st.template) return { code: `((...a) => ${this.applyTemplate(st.template.replace(/\$(\d+)/g, (m0, n) => n === '0' ? '$0' : `a[${n - 1}]`), null, [])})`, type: expected || { name: '$lambda' } };
        return { code: `((...a) => ${this.classRef(this.findClass(st.owner))}.${st.jsName}(...a))`, type: expected || { name: '$lambda' } };
      }
      // unbound instance method: (o, ...a) => o.m(...a)
      return { code: `((o, ...a) => rt.$dyn(o, ${JSON.stringify(name)}, a))`, type: expected || { name: '$lambda' } };
    }
    if (tg.isSuper) return { code: `((...a) => super.${name}(...a))`, type: expected || { name: '$lambda' } };
    return { code: `((o) => (...a) => rt.$dyn(o, ${JSON.stringify(name)}, a))(${tg.code})`, type: expected || { name: '$lambda' } };
  };

  // ---------------- new ----------------
  P.cxNew = function (e, ctx) {
    const ty = this.resolveType(e.type, ctx);
    const cls = this.clsOf(ty);
    const argRs = this.cxArgs(e.args, ctx);
    const argTypes = argRs.map(r => r.type);
    if (e.body) return this.cxAnonymous(e, ctx, cls, ty, argRs);
    if (cls.isInterface) this.err(`'${cls.name}' ist ein Interface und kann nicht mit new erzeugt werden` + (cls.name === 'List' ? ' – new ArrayList<>() verwenden' : cls.name === 'Map' ? ' – new HashMap<>() verwenden' : ''), e);
    if (cls.isAbstract) this.err(`'${cls.name}' ist abstrakt und kann nicht mit new erzeugt werden – eine konkrete Unterklasse verwenden`, e);
    if (cls.isEnum) this.err(`Enum-Werte können nicht mit new erzeugt werden – ${cls.name}.KONSTANTE verwenden`, e);
    if (cls.isLib) {
      if (!cls.ctors.length) this.err(`Klasse '${cls.name}' kann nicht mit new erzeugt werden`, e);
      const c = this.pickOverload(cls.ctors.map(c => ({ ...c, name: cls.name })), argTypes, e.args, cls.name, e);
      if (!c) this.err(`Kein passender Konstruktor für new ${cls.name}(${argTypes.map(t.str).join(', ')}) – verfügbar: ${cls.ctors.map(c => cls.name + '(' + c.params.map(t.str).join(', ') + ')').join(', ')}`, e);
      // new Thread(() -> …): Lambda als Runnable übersetzen (im Thread-Modus als Generator)
      const argRsT = this.threadMode && cls.name === 'Thread' ? this.retypeLambdas(argRs, e.args, c, ctx, new Map()) : argRs;
      const codes = this.packArgs({ ...c, name: cls.name }, argRsT, e.args, ctx);
      if (['Integer', 'Boolean', 'Long', 'Short', 'Byte'].includes(cls.name)) return { code: codes[0] || '0', type: ty };
      if (['Double', 'Float', 'Character'].includes(cls.name)) return { code: `rt.$box(${codes[0] || '0'}, ${JSON.stringify(cls.name === 'Character' ? 'char' : 'double')})`, type: ty }; // Double/Character-Objekte tragen ihren Typ (Ausgabe 2.0 / 'S')
      const code = c.template ? this.applyTemplate(c.template, null, codes) : `new ${cls.jsRef}(${codes.join(', ')})`;
      return { code, type: ty.args && ty.args.length === 0 && cls.typeParams.length ? { name: ty.name, args: cls.typeParams.map(() => TY.UNKNOWN) } : ty };
    }
    if (cls.outer && !cls.isStaticNested && !e.outer) {
      // inner class: needs outer instance (current this chain)
      let c = ctx; while (c && c.cls.name !== cls.outer.name && !this.isSubclassOf(c.cls, cls.outer.name)) c = c.outer;
      if (!c || ctx.isStatic) this.err(`Die innere Klasse '${cls.simpleName}' benötigt ein Objekt der äußeren Klasse '${cls.outer.name}' (oder als 'static class' deklarieren)`, e);
      const chosen = this.pickCtor(cls, argTypes, e.args, e);
      const codes = this.packArgs({ ...chosen, name: cls.name }, argRs, e.args, ctx);
      return { code: `new ${cls.jsRef}(${chosen.index}, ${this.thisRef(ctx, c)}${codes.length ? ', ' + codes.join(', ') : ''})`, type: ty };
    }
    const chosen = this.pickCtor(cls, argTypes, e.args, e);
    if (chosen.access === 'private' && cls.name !== ctx.cls.name && !this.isOuterOf(ctx, cls.name)) this.err(`Der Konstruktor von '${cls.name}' ist private`, e);
    const codes = this.packArgs({ ...chosen, name: cls.name }, argRs, e.args, ctx);
    const outerArg = cls.outer && !cls.isStaticNested ? `, ${e.outer ? this.cx(e.outer, ctx).code : 'this'}` : '';
    return { code: `new ${cls.jsRef}(${chosen.index}${outerArg}${codes.length ? ', ' + codes.join(', ') : ''})`, type: ty.args && ty.args.length === 0 && cls.typeParams.length ? { name: ty.name, args: cls.typeParams.map(() => TY.UNKNOWN) } : ty };
  };
  P.pickCtor = function (cls, argTypes, argNodes, node) {
    const c = this.pickOverload(cls.ctors.map(c => ({ ...c, name: cls.simpleName || cls.name })), argTypes, argNodes, cls.name, node);
    if (!c) {
      const avail = cls.ctors.map(c => `${cls.simpleName || cls.name}(${c.params.map(t.str).join(', ')})`).join(', ');
      this.err(`Kein passender Konstruktor für new ${cls.simpleName || cls.name}(${argTypes.map(t.str).join(', ')}) – verfügbar: ${avail}`, node);
    }
    return c;
  };

  P.cxNewArray = function (e, ctx) {
    const et = this.resolveType(e.elemType, ctx);
    if (e.init) {
      let full = et; for (let i = 0; i < e.extraDims; i++) full = { name: 'Array', elem: full };
      return this.cxArrayInit(e.init, ctx, full);
    }
    const dims = e.dims.map(d => { const r = this.cx(d, ctx); if (!t.isUnknown(r.type) && !['int', 'short', 'byte', 'char'].includes(t.unbox(r.type).name)) this.err(`Array-Größe muss vom Typ int sein, nicht ${t.str(r.type)}`, d); return r.code; });
    let full = et; for (let i = 0; i < e.dims.length + e.extraDims; i++) full = { name: 'Array', elem: full };
    let leaf = et; for (let i = 0; i < e.extraDims; i++) leaf = { name: 'Array', elem: leaf };
    return { code: `rt.$newArray(${JSON.stringify(t.elemTypeName(leaf))}, [${dims.join(', ')}])`, type: full };
  };
  P.cxArrayInit = function (e, ctx, arrType) {
    const elemT = arrType.elem;
    const codes = e.elements.map(el => {
      if (el.node === 'arrayInit') { if (!t.isArray(elemT)) this.err('Zu viele geschweifte Klammern im Array-Initialisierer', el); return this.cxArrayInit(el, ctx, elemT).code; }
      const r = this.cx(el, ctx, elemT);
      return this.convertAssign(r, elemT, el, 'Array-Element');
    });
    return { code: `rt.$arr(${JSON.stringify(t.elemTypeName(elemT))}, [${codes.join(', ')}])`, type: arrType };
  };

  // ---------------- operators ----------------
  P.requireBoolean = function (r, node, what) {
    const u = t.unbox(r.type);
    if (!t.isUnknown(u) && u.name !== 'boolean') this.err(`${what || 'Bedingung'} muss vom Typ boolean sein, ist aber ${t.str(r.type)}` + (t.isNumeric(u) ? ' (in Java sind Zahlen keine Wahrheitswerte – Vergleich schreiben, z. B. x != 0)' : '') + (node && node.node === 'assign' && node.op === '=' ? " – '=' ist eine Zuweisung; für Vergleiche '==' verwenden" : ''), node);
  };
  P.cxUnary = function (e, ctx) {
    if (e.op === '++' || e.op === '--') return this.cxIncDec(e, ctx, false);
    const r = this.ub(this.cx(e.expr, ctx));
    const u = t.unbox(r.type);
    switch (e.op) {
      case '!': this.requireBoolean(r, e.expr, "Operand von '!'"); return { code: `(!${r.code})`, type: TY.BOOLEAN };
      case '-': {
        if (!t.isUnknown(u) && !t.isNumeric(u)) this.err(`Operator '-' kann nicht auf ${t.str(r.type)} angewendet werden`, e);
        const ty = t.isUnknown(u) ? TY.UNKNOWN : (NUMRANK(u) <= 3 ? TY.INT : u);
        return { code: ty.name === 'int' ? `((-${r.code})|0)` : `(-${r.code})`, type: ty };
      }
      case '+': { if (!t.isUnknown(u) && !t.isNumeric(u)) this.err(`Operator '+' kann nicht auf ${t.str(r.type)} angewendet werden`, e); return { code: r.code, type: t.isUnknown(u) ? TY.UNKNOWN : (NUMRANK(u) <= 3 ? TY.INT : u) }; }
      case '~': { if (!t.isUnknown(u) && !t.isIntegral(u)) this.err(`Operator '~' kann nicht auf ${t.str(r.type)} angewendet werden`, e); return { code: `(~${r.code})`, type: u.name === 'long' ? TY.LONG : TY.INT }; }
    }
  };
  function NUMRANK(u) { return { byte: 1, short: 2, char: 2, int: 3, long: 4, float: 5, double: 6 }[u.name] || 0; }

  P.cxIncDec = function (e, ctx, postfix) {
    const target = e.expr;
    const r = this.cxLValue(target, ctx);
    const u = t.unbox(r.type);
    if (!t.isUnknown(u) && !t.isNumeric(u)) this.err(`Operator '${e.op}' kann nicht auf ${t.str(r.type)} angewendet werden`, e);
    const delta = e.op === '++' ? 1 : -1;
    if (r.kind === 'index') return { code: `rt.$ainc(${r.arr}, ${r.idx}, ${delta}, ${postfix}, ${JSON.stringify(u.name)})`, type: r.type };
    if (u.name === 'char' || u.name === 'byte' || u.name === 'short') {
      const wrap = u.name === 'char' ? '& 0xFFFF' : u.name === 'byte' ? '<< 24 >> 24' : '<< 16 >> 16';
      return postfix ? `(${r.code} = ((${r.code} + ${delta}) ${wrap}), (${r.code} - ${delta}) ${wrap})` && { code: `((${r.code} = ((${r.code} + ${delta}) ${wrap})), ((${r.code} - ${delta}) ${wrap}))`, type: r.type } : { code: `(${r.code} = ((${r.code} + ${delta}) ${wrap}))`, type: r.type };
    }
    if (u.name === 'int') return { code: postfix ? `((${r.code} = (${r.code} + ${delta})|0), (${r.code} - ${delta})|0)` : `(${r.code} = (${r.code} + ${delta})|0)`, type: r.type };
    return { code: postfix ? `(${r.code}${e.op})` : `(${e.op}${r.code})`, type: r.type };
  };

  P.cxLValue = function (target, ctx) {
    if (target.node === 'name') {
      const r = this.cxName(target, ctx);
      if (r.isType) this.err(`'${target.name}' ist eine Klasse, keine Variable`, target);
      if (r.field && r.field.template) this.err(`'${target.name}' kann nicht verändert werden`, target);
      if (r.local && r.local.isFinal) this.err(`Die finale Variable '${target.name}' kann nicht erneut zugewiesen werden`, target);
      if (r.field && r.field.isFinal && !(ctx.inCtor || ctx.inInit) ) this.err(`Das finale Attribut '${target.name}' kann nur im Konstruktor oder bei der Deklaration zugewiesen werden`, target);
      if (r.field && r.field.isEnumConstant) this.err(`Enum-Konstante '${target.name}' kann nicht verändert werden`, target);
      return { kind: 'simple', code: r.code, type: r.type, local: r.local };
    }
    if (target.node === 'fieldAccess') {
      const r = this.cxFieldAccess(target, ctx);
      if (r.isType) this.err('Einer Klasse kann nichts zugewiesen werden', target);
      if (!r.isLValue && !t.isUnknown(r.type)) this.err(`'${target.name}' kann nicht zugewiesen werden` + (target.name === 'length' ? ' (die Länge eines Arrays ist fest)' : ''), target);
      if (r.field && r.field.isFinal && !(ctx.inCtor && target.target.node === 'this')) this.err(`Das finale Attribut '${target.name}' kann nicht zugewiesen werden`, target);
      if (t.isUnknown(r.type)) return { kind: 'simple', code: `${this.cx(target.target, ctx).code}.${target.name}`, type: TY.UNKNOWN };
      return { kind: 'simple', code: r.code, type: r.type };
    }
    if (target.node === 'index') {
      const a = this.cx(target.target, ctx); const i = this.cx(target.index, ctx);
      if (!t.isArray(a.type) && !t.isUnknown(a.type)) this.err(`Index-Zugriff [ ] ist nur auf Arrays möglich, nicht auf ${t.str(a.type)}` + (this.isTypeSubOf(a.type, 'List') ? ' – bei Listen .set(i, wert) verwenden' : ''), target);
      return { kind: 'index', arr: a.code, idx: i.code, type: t.isArray(a.type) ? a.type.elem : TY.UNKNOWN, code: `rt.$ai(${a.code}, ${i.code})` };
    }
    if (target.node === 'paren') return this.cxLValue(target.expr, ctx);
    this.err('Links von einer Zuweisung muss eine Variable stehen', target);
  };

  P.arith = function (op, lc, rc, lt, rtp, node) {
    // lt/rtp: unboxed types; returns {code,type}
    if (t.isUnknown(lt) || t.isUnknown(rtp)) {
      if (op === '+') return { code: `rt.$add(${lc}, ${rc})`, type: TY.UNKNOWN };
      if (op === '/') return { code: `rt.$div(${lc}, ${rc})`, type: TY.UNKNOWN };
      if (op === '%') return { code: `rt.$mod(${lc}, ${rc})`, type: TY.UNKNOWN };
      return { code: `(${lc} ${op} ${rc})`, type: TY.UNKNOWN };
    }
    if (!t.isNumeric(lt) || !t.isNumeric(rtp)) this.err(`Operator '${op}' kann nicht auf die Typen ${t.str(lt)} und ${t.str(rtp)} angewendet werden` + ((t.isBoolean(lt) || t.isBoolean(rtp)) && (op === '&' || op === '|') ? '' : ''), node);
    const p = t.promote(lt, rtp);
    switch (p.name) {
      case 'int':
        if (op === '/') return { code: `rt.$idiv(${lc}, ${rc})`, type: p };
        if (op === '%') return { code: `rt.$imod(${lc}, ${rc})`, type: p };
        return { code: `((${lc} ${op} ${rc})|0)`, type: p };
      case 'long':
        if (op === '/') return { code: `rt.$ldiv(${lc}, ${rc})`, type: p };
        if (op === '%') return { code: `rt.$imod(${lc}, ${rc})`, type: p };
        return { code: `(${lc} ${op} ${rc})`, type: p };
      default:
        return { code: `(${lc} ${op} ${rc})`, type: p };
    }
  };

  P.ub = function (r) { if (r && r.type && (r.type.name === 'Double' || r.type.name === 'Float' || r.type.name === 'Character')) return { ...r, code: `rt.$unbox(${r.code})` }; return r; };
  P.cxBinary = function (e, ctx) {
    const op = e.op;
    if (op === '&&' || op === '||') {
      const l = this.cx(e.left, ctx), r = this.cx(e.right, ctx);
      this.requireBoolean(l, e.left, `Linker Operand von '${op}'`); this.requireBoolean(r, e.right, `Rechter Operand von '${op}'`);
      return { code: `(${l.code} ${op} ${r.code})`, type: TY.BOOLEAN };
    }
    let l = this.cx(e.left, ctx), r = this.cx(e.right, ctx);
    if (l.isType || r.isType) this.err(`Ein Klassenname kann nicht als Operand von '${op}' verwendet werden`, e);
    const lt = t.unbox(l.type), rtp = t.unbox(r.type);
    if (!(op === '+' && (t.isString(l.type) || t.isString(r.type))) && !((op === '==' || op === '!=') && !t.isPrim(l.type) && !t.isPrim(r.type))) { l = this.ub(l); r = this.ub(r); }
    switch (op) {
      case '+':
        if (t.isString(l.type) || t.isString(r.type)) {
          if (t.isVoid(l.type) || t.isVoid(r.type)) this.err("Eine void-Methode liefert keinen Wert und kann nicht mit '+' verkettet werden", e);
          return { code: `(${this.strConv(l.code, l.type)} + ${this.strConv(r.code, r.type)})`, type: { name: 'String', args: [] } };
        }
        if ((t.isNull(l.type) || t.isNull(r.type))) this.err("Operator '+' mit null ist nur bei Strings erlaubt", e);
        if (!t.isUnknown(lt) && !t.isUnknown(rtp) && (!t.isNumeric(lt) || !t.isNumeric(rtp))) this.err(`Operator '+' kann nicht auf die Typen ${t.str(l.type)} und ${t.str(r.type)} angewendet werden`, e);
        return this.arith(op, l.code, r.code, lt, rtp, e);
      case '-': case '*': case '/': case '%':
        if (t.isString(l.type) || t.isString(r.type)) this.err(`Operator '${op}' kann nicht auf Strings angewendet werden` + (op === '-' ? '' : ''), e);
        return this.arith(op, l.code, r.code, lt, rtp, e);
      case '<': case '>': case '<=': case '>=':
        if (!t.isUnknown(lt) && !t.isUnknown(rtp) && (!t.isNumeric(lt) || !t.isNumeric(rtp))) this.err(`Operator '${op}' kann nicht auf die Typen ${t.str(l.type)} und ${t.str(r.type)} angewendet werden` + (t.isString(l.type) || t.isString(r.type) ? ' – Strings mit compareTo(...) vergleichen' : ''), e);
        return { code: `(${l.code} ${op} ${r.code})`, type: TY.BOOLEAN };
      case '==': case '!=': {
        if (!t.isUnknown(lt) && !t.isUnknown(rtp) && !t.isNull(lt) && !t.isNull(rtp)) {
          const lp = t.isPrim(lt), rp = t.isPrim(rtp);
          if (lp !== rp && !(t.isPrim(lt) && t.box(lt).name === r.type.name) && !(t.isPrim(rtp) && t.box(rtp).name === l.type.name) && !(t.isPrim(lt) && t.isPrim(t.unbox(r.type))) ) this.err(`Die Typen ${t.str(l.type)} und ${t.str(r.type)} können nicht mit '${op}' verglichen werden`, e);
          if (lp && rp && (t.isBoolean(lt) !== t.isBoolean(rtp))) this.err(`Die Typen ${t.str(l.type)} und ${t.str(r.type)} können nicht mit '${op}' verglichen werden`, e);
          if (!lp && !rp && !this.isAssignable(l.type, r.type) && !this.isAssignable(r.type, l.type)) this.err(`Die Typen ${t.str(l.type)} und ${t.str(r.type)} sind unvereinbar und können nicht mit '${op}' verglichen werden`, e);
        }
        if (t.isString(l.type) && t.isString(r.type) && (e.left.node === 'literal' || e.right.node === 'literal')) { /* lenient: JS compares values */ }
        const jsop = op === '==' ? '===' : '!==';
        if ((t.isNull(l.type) || t.isNull(r.type))) return { code: `(${l.code} ${op} ${r.code})`, type: TY.BOOLEAN }; // null == undefined safety
        // primitiv == Referenz unbekannten Typs (Typvariable, Object): Wert ggf. aus Box (Character/Double) auspacken
        const mayBox = ty => t.isUnknown(ty) || ty.isTypeVar || ['Object', 'Character', 'Double', 'Float', 'Number', 'Comparable'].includes(ty.name);
        if (t.isPrim(l.type) && !t.isPrim(r.type) && mayBox(r.type)) return { code: `(${l.code} ${jsop} rt.$ub(${r.code}))`, type: TY.BOOLEAN };
        if (t.isPrim(r.type) && !t.isPrim(l.type) && mayBox(l.type)) return { code: `(rt.$ub(${l.code}) ${jsop} ${r.code})`, type: TY.BOOLEAN };
        if (!t.isPrim(l.type) && !t.isPrim(r.type) && (mayBox(l.type) || mayBox(r.type))) return { code: `(${op === '==' ? '' : '!'}rt.$refEq(${l.code}, ${r.code}))`, type: TY.BOOLEAN };
        return { code: `(${l.code} ${jsop} ${r.code})`, type: TY.BOOLEAN };
      }
      case '&': case '|': case '^': {
        if (t.isBoolean(lt) && t.isBoolean(rtp)) return { code: `(!!(${l.code} ${op} ${r.code}))`, type: TY.BOOLEAN };
        if (!t.isUnknown(lt) && !t.isUnknown(rtp) && (!t.isIntegral(lt) || !t.isIntegral(rtp))) this.err(`Operator '${op}' kann nicht auf die Typen ${t.str(l.type)} und ${t.str(r.type)} angewendet werden` + (op === '&' || op === '|' ? ` – für logische Verknüpfungen '${op}${op}' verwenden` : ''), e);
        const p = t.promote(lt, rtp);
        return { code: `(${l.code} ${op} ${r.code})`, type: p.name === 'long' ? TY.LONG : TY.INT };
      }
      case '<<': case '>>': case '>>>': {
        if (!t.isUnknown(lt) && !t.isIntegral(lt)) this.err(`Schiebeoperator '${op}' kann nicht auf ${t.str(l.type)} angewendet werden`, e);
        if (lt.name === 'long') return { code: op === '<<' ? `(${l.code} * Math.pow(2, ${r.code}))` : `Math.floor(${l.code} / Math.pow(2, ${r.code}))`, type: TY.LONG };
        return { code: op === '>>>' ? `((${l.code} >>> ${r.code})|0)` : `(${l.code} ${op} ${r.code})`, type: TY.INT };
      }
    }
    this.err('Unbekannter Operator ' + op, e);
  };

  P.cxAssign = function (e, ctx) {
    const lv = this.cxLValue(e.target, ctx);
    const vr = this.cx(e.value, ctx, lv.type);
    if (vr.isType) this.err('Eine Klasse kann nicht zugewiesen werden', e.value);
    if (t.isVoid(vr.type)) this.err('Eine void-Methode liefert keinen Wert, der zugewiesen werden könnte', e.value);
    if (lv.local) lv.local.assigned = true;
    if (e.op === '=') {
      const code = this.convertAssign(vr, lv.type, e.value, 'Zuweisung');
      if (lv.kind === 'index') return { code: `rt.$as(${lv.arr}, ${lv.idx}, ${code})`, type: lv.type };
      return { code: `(${lv.code} = ${code})`, type: lv.type };
    }
    const bop = e.op.slice(0, -1);
    const lt = t.unbox(lv.type), rtp = t.unbox(vr.type);
    let newVal;
    if (bop === '+' && t.isString(lv.type)) newVal = `(${lv.code} + ${this.strConv(vr.code, vr.type)})`;
    else if (bop === '+' && t.isString(vr.type)) this.err(`'+=' mit String rechts ist nur erlaubt, wenn links ein String steht (hier ${t.str(lv.type)})`, e);
    else if (['&', '|', '^'].includes(bop) && t.isBoolean(lt)) newVal = `(!!(${lv.code} ${bop} ${vr.code}))`;
    else if (['<<', '>>', '>>>'].includes(bop)) newVal = this.cxBinaryCode(bop, lv.code, vr.code, lt, rtp, e);
    else {
      if (!t.isUnknown(lt) && !t.isNumeric(lt)) this.err(`Operator '${e.op}' kann nicht auf ${t.str(lv.type)} angewendet werden`, e);
      if (!t.isUnknown(rtp) && !t.isNumeric(rtp)) this.err(`Operator '${e.op}' kann nicht mit einem Wert vom Typ ${t.str(vr.type)} verwendet werden`, e);
      const ar = this.arith(bop, lv.code, vr.code, lt, rtp, e);
      newVal = ar.code;
      // implicit narrowing cast back to target type
      if (!t.isUnknown(lt) && !t.isUnknown(ar.type) && ar.type.name !== lt.name) {
        switch (lt.name) {
          case 'int': newVal = ar.type.name === 'long' ? `(${newVal}|0)` : `rt.$toInt(${newVal})`; break;
          case 'long': newVal = `rt.$toLong(${newVal})`; break;
          case 'char': newVal = `(rt.$toInt(${newVal}) & 0xFFFF)`; break;
          case 'short': newVal = `rt.$toShort(${newVal})`; break;
          case 'byte': newVal = `rt.$toByte(${newVal})`; break;
          case 'float': newVal = `Math.fround(${newVal})`; break;
        }
      }
    }
    if (lv.kind === 'index') return { code: `rt.$as(${lv.arr}, ${lv.idx}, ${newVal.replace(lv.code, `rt.$ai(${lv.arr}, ${lv.idx})`)})`, type: lv.type };
    return { code: `(${lv.code} = ${newVal})`, type: lv.type };
  };
  P.cxBinaryCode = function (op, lc, rc, lt, rtp, e) {
    if (lt.name === 'long') return op === '<<' ? `(${lc} * Math.pow(2, ${rc}))` : `Math.floor(${lc} / Math.pow(2, ${rc}))`;
    return op === '>>>' ? `((${lc} >>> ${rc})|0)` : `(${lc} ${op} ${rc})`;
  };

  P.cxCast = function (e, ctx) {
    const to = this.resolveType(e.type, ctx);
    let r = this.cx(e.expr, ctx, to);
    const from = r.type;
    if (r.isType) this.err('Eine Klasse kann nicht gecastet werden', e);
    if (!this.isCastable(from, to)) this.err(`${t.str(from)} kann nicht in ${t.str(to)} umgewandelt werden (unzulässiger Cast)`, e);
    if (t.isPrim(to)) {
      const f = t.unbox(from);
      if (!t.isPrim(from) && !t.isUnknown(from)) r = { ...r, code: `rt.$unbox(${r.code})` };
      if (t.isUnknown(f) || from.name === 'Object' || from.name === 'Number') {
        if (to.name === 'int' || to.name === 'long' || to.name === 'short' || to.name === 'byte' || to.name === 'char') return { code: `rt.$toInt(${r.code})`, type: to };
        return { code: `(+${r.code})`, type: to };
      }
      if (f.name === to.name) return { code: r.code, type: to };
      switch (to.name) {
        case 'int': return { code: ['double', 'float'].includes(f.name) ? `rt.$toInt(${r.code})` : f.name === 'long' ? `(${r.code}|0)` : r.code, type: to };
        case 'long': return { code: ['double', 'float'].includes(f.name) ? `rt.$toLong(${r.code})` : r.code, type: to };
        case 'char': return { code: ['double', 'float'].includes(f.name) ? `(rt.$toInt(${r.code}) & 0xFFFF)` : `(${r.code} & 0xFFFF)`, type: to };
        case 'short': return { code: `rt.$toShort(${['double', 'float'].includes(f.name) ? `rt.$toInt(${r.code})` : r.code})`, type: to };
        case 'byte': return { code: `rt.$toByte(${['double', 'float'].includes(f.name) ? `rt.$toInt(${r.code})` : r.code})`, type: to };
        case 'float': return { code: `Math.fround(${r.code})`, type: to };
        case 'double': return { code: r.code, type: to };
        case 'boolean': return { code: r.code, type: to };
      }
    }
    // reference cast
    if (t.isPrim(from)) return { code: r.code, type: to }; // boxing cast
    if (t.isUnknown(to) || to.name === 'Object' || this.isAssignable(from, to)) return { code: r.code, type: to };
    if (t.isArray(to)) return { code: r.code, type: to };
    const cls = this.clsOf(to);
    if (!cls) return { code: r.code, type: to };
    const ref = this.classLiteral(to);
    return { code: `rt.$cast(${r.code}, ${ref}, ${JSON.stringify(cls.name)})`, type: to };
  };

  P.cxInstanceof = function (e, ctx) {
    const r = this.cx(e.expr, ctx);
    const ty = this.resolveType(e.type, ctx);
    if (t.isPrim(r.type)) this.err(`instanceof kann nicht auf den primitiven Typ ${t.str(r.type)} angewendet werden`, e);
    if (!t.isUnknown(r.type) && !t.isNull(r.type) && !this.isCastable(r.type, ty)) this.err(`${t.str(r.type)} kann nie eine Instanz von ${t.str(ty)} sein (unvereinbare Typen)`, e);
    let test;
    if (t.isArray(ty)) test = `Array.isArray(${r.code})`;
    else { const cls = this.clsOf(ty); if (cls && cls.isInterface) test = `rt.$implements(${r.code}, ${JSON.stringify(cls.name)})`; else test = `rt.$isInstance(${this.classLiteral(ty)}, ${r.code})`; }
    if (e.binding) {
      if (ctx.scope.hasInMethod(e.binding)) this.err(`Variable '${e.binding}' ist bereits definiert`, e);
      const js = safeLocal(e.binding) + '$' + (this.uid = (this.uid || 0) + 1);
      ctx.scope.declare(e.binding, { type: ty, jsName: js });
      (ctx.pendingDecls = ctx.pendingDecls || []).push(js);
      return { code: `(${test} && ((${js} = ${r.code}), true))`, type: TY.BOOLEAN };
    }
    return { code: `(${test})`, type: TY.BOOLEAN };
  };

  P.cxSwitchExpr = function (e, ctx, expected) {
    // compile as IIFE; yields inside are not supported (rare)
    const sw = this.cxSwitchCore(e, ctx, true, expected);
    return { code: `(() => { ${sw.code} })()`, type: sw.type || TY.UNKNOWN };
  };
})();
