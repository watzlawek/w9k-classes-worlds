/* W9K Worlds – Compiler Teil 3: Anweisungen, Klassen-Codegenerierung, Treiber */
(function () {
  'use strict';
  const { CompilerCore, t, safeLocal, Scope } = WG.compilerCore;
  const TY = WG.types;
  const P = CompilerCore.prototype;

  // ---------- output buffer ----------
  P.emit = function (text, node) {
    const buf = this.outStack[this.outStack.length - 1];
    const line = node ? node.line : 0;
    for (const l of String(text).split('\n')) buf.push({ text: l, line, file: this.curFile });
  };
  P.pushBuf = function () { this.outStack.push([]); };
  P.popBuf = function () { return this.outStack.pop(); };
  P.bufToString = function (buf) { return buf.map(e => e.text).join('\n'); };

  P.thisRef = function (ctx, targetCtx) {
    if (ctx === targetCtx || !targetCtx) return 'this';
    let c = ctx, path = 'this';
    while (c && c !== targetCtx) {
      if (!c.outer) break;
      path = c.outerVarKind === 'field' ? path + '.$outer' : c.outerVar;
      c = c.outer;
    }
    return path;
  };

  // ---------- can complete normally (for missing return detection) ----------
  P.ccn = function (s) {
    if (!s) return true;
    switch (s.node) {
      case 'return': case 'throw': return false;
      case 'block': { for (const st of s.stmts) if (!this.ccn(st)) return false; return true; }
      case 'if': return !s.else || this.ccn(s.then) || this.ccn(s.else);
      case 'while': if (s.cond.node === 'literal' && s.cond.value === true) return this.hasBreak(s.body, 0); return true;
      case 'doWhile': if (s.cond.node === 'literal' && s.cond.value === true) return this.hasBreak(s.body, 0); return this.ccn(s.body) || this.hasBreak(s.body, 0) ? true : true;
      case 'for': if (!s.cond || (s.cond.node === 'literal' && s.cond.value === true)) return this.hasBreak(s.body, 0); return true;
      case 'labeled': return this.ccn(s.stmt) || this.hasBreak(s.stmt, 0, s.label);
      case 'switch': {
        const hasDefault = s.cases.some(c => c.labels === null);
        if (!hasDefault) return true;
        if (s.arrow) return s.cases.some(c => c.body.every(b => this.ccn(b)));
        const last = s.cases[s.cases.length - 1];
        if (last.body.length === 0 || this.ccn(last.body[last.body.length - 1])) return true;
        return s.cases.some(c => this.hasBreak({ node: 'block', stmts: c.body }, 0));
      }
      case 'try': { if (s.finally && !this.ccn(s.finally)) return false; return this.ccn(s.block) || s.catches.some(c => this.ccn(c.body)); }
      case 'sync': return this.ccn(s.block);
      default: return true;
    }
  };
  P.hasBreak = function (s, depth, label) {
    if (!s || typeof s !== 'object') return false;
    if (Array.isArray(s)) return s.some(x => this.hasBreak(x, depth, label));
    switch (s.node) {
      case 'break': return label ? s.label === label : (!s.label && depth === 0);
      case 'while': case 'doWhile': case 'for': case 'forEach': return this.hasBreak(s.body, depth + 1, label);
      case 'switch': return s.cases.some(c => this.hasBreak(c.body, depth + 1, label));
      case 'block': return this.hasBreak(s.stmts, depth, label);
      case 'if': return this.hasBreak(s.then, depth, label) || this.hasBreak(s.else, depth, label);
      case 'labeled': return this.hasBreak(s.stmt, depth, label);
      case 'try': return this.hasBreak(s.block, depth, label) || s.catches.some(c => this.hasBreak(c.body, depth, label)) || this.hasBreak(s.finally, depth, label);
      case 'lambda': case 'localClass': case 'class': return false;
      default: return false;
    }
  };

  // ---------- statements ----------
  P.cxBlockBody = function (block, ctx) {
    this.pushBuf();
    const scope = new Scope(ctx.scope, 'block');
    const bctx = this.childCtx(ctx, { scope });
    for (const s of block.stmts) this.cs(s, bctx);
    return this.bufToString(this.popBuf());
  };

  P.csBlock = function (block, ctx, extraScope) {
    const scope = new Scope(ctx.scope, 'block');
    const bctx = this.childCtx(ctx, { scope });
    for (const s of block.stmts) this.cs(s, bctx);
  };
  P.csBody = function (stmt, ctx) { // body of if/loops: always braces
    this.emit('{', stmt);
    if (stmt.node === 'block') this.csBlock(stmt, ctx); else { const scope = new Scope(ctx.scope, 'block'); this.cs(stmt, this.childCtx(ctx, { scope })); }
    this.emit('}', stmt);
  };
  const TICK = 'if (!(++$T.n & 0xFFFFF)) $T.check();';
  /** Schleifenkopf: Endlosschleifen-Wächter; im Thread-Modus in Generatoren zusätzlich Unterbrechungspunkt */
  P.tick = function (ctx) { return this.threadMode && ctx.isGenerator ? TICK + ' if (!($T.n & 0x3FF) && rt.$slice()) yield rt.$PREEMPT;' : TICK; }; // Uhr nur alle 1024 Durchläufe lesen
  /** Methode einer anonymen/lokalen Klasse im Thread-Modus: Schleife oder wartender Aufruf → Generator */
  P.threadBodyAsync = function (m) {
    if (!this.threadLoopAsync(m)) return false;
    const txt = JSON.stringify(m.decl.body);
    if (/"node":"(while|doWhile|for|forEach)"/.test(txt)) return true;
    const B = WG.types.BLOCKING_NAMES; if (B) for (const n of B) if (txt.includes('"name":"' + n + '"')) return true;
    return /"name":"sleep"/.test(txt);
  };

  P.declareLocal = function (name, type, ctx, node, isFinal) {
    if (ctx.scope.hasInMethod(name)) this.err(`Variable '${name}' ist in dieser Methode bereits definiert`, node);
    if (WG.JAVA_KEYWORDS.has(name)) this.err(`'${name}' ist ein Schlüsselwort und kein gültiger Variablenname`, node);
    const js = safeLocal(name);
    const info = { type, jsName: js, isFinal: !!isFinal, name };
    ctx.scope.declare(name, info);
    return info;
  };

  P.withPending = function (ctx, fn) {
    // run fn, then prepend declarations for instanceof pattern bindings
    const prev = ctx.pendingDecls; ctx.pendingDecls = [];
    this.pushBuf();
    fn();
    const buf = this.popBuf();
    const decls = ctx.pendingDecls; ctx.pendingDecls = prev;
    const top = this.outStack[this.outStack.length - 1];
    if (decls.length) top.push({ text: `let ${decls.join(', ')};`, line: buf.length ? buf[0].line : 0, file: this.curFile });
    for (const e of buf) top.push(e);
  };

  P.cs = function (s, ctx) {
    this.withPending(ctx, () => this.cs0(s, ctx));
  };

  P.cs0 = function (s, ctx) {
    switch (s.node) {
      case 'block':
        if (s.sync && this.threadMode) { // synchronized (lock) { … }: Monitor betreten/verlassen
          const lk = this.cx(s.sync, ctx); const v = '$mon' + (this.monId = (this.monId || 0) + 1);
          this.emit(`{ const ${v} = ${lk.code};`, s);
          this.emit(ctx.isGenerator ? `while (!rt.$monEnter(${v})) yield rt.$monBlock(${v});` : `rt.$monForce(${v});`, s);
          this.emit('try {', s); this.csBlock(s, ctx); this.emit(`} finally { rt.$monExit(${v}); } }`, s);
          return;
        }
        this.emit('{', s); this.csBlock(s, ctx); this.emit('}', s); return;
      case 'empty': return;
      case 'localVar': {
        const baseType = this.resolveType(s.type, ctx);
        const parts = [];
        for (const d of s.declarators) {
          let ty = baseType; for (let i = 0; i < d.dims; i++) ty = { name: 'Array', elem: ty };
          let init = null;
          if (d.init) {
            if (baseType.name === 'var') { const r = this.cx(d.init, ctx); if (t.isNull(r.type)) this.err("'var' braucht einen Initialwert, aus dem der Typ ablesbar ist (nicht null)", d); ty = r.type; init = r.code; }
            else { const r = this.cx(d.init, ctx, ty); if (r.isType) this.err(`'${d.init.name}' ist eine Klasse, kein Wert`, d.init); if (t.isVoid(r.type)) this.err(`Die Methode liefert void (keinen Wert) und kann nicht an '${d.name}' zugewiesen werden`, d.init); init = this.convertAssign(r, ty, d.init, `Initialisierung von '${d.name}'`); }
          } else if (baseType.name === 'var') this.err("'var' ohne Initialwert ist nicht erlaubt", d);
          const info = this.declareLocal(d.name, ty, ctx, d, s.modifiers && s.modifiers.has('final'));
          info.assigned = !!init;
          parts.push(`${info.jsName} = ${init !== null ? init : t.defaultValue(ty)}`);
        }
        this.emit(`let ${parts.join(', ')};`, s);
        return;
      }
      case 'exprStmt': {
        const e = s.expr;
        if (e.node === 'ctorCall') this.err(`'${e.kind}(...)' muss die erste Anweisung im Konstruktor sein`, e);
        const r = this.cx(e, ctx);
        if (r.isType) this.err('Dies ist keine Anweisung', e);
        this.emit(r.code + ';', s);
        return;
      }
      case 'if': {
        const c = this.cx(s.cond, ctx); this.requireBoolean(c, s.cond, 'Bedingung der if-Anweisung');
        this.emit(`if (${c.code})`, s);
        this.csBody(s.then, ctx);
        if (s.else) { this.emit('else', s.else); if (s.else.node === 'if') this.cs(s.else, ctx); else this.csBody(s.else, ctx); }
        return;
      }
      case 'while': {
        const c = this.cx(s.cond, ctx); this.requireBoolean(c, s.cond, 'Bedingung der while-Schleife');
        this.emit(`while (${c.code}) { ${this.tick(ctx)}`, s);
        this.csBody(s.body, this.childCtx(ctx, { loopDepth: (ctx.loopDepth || 0) + 1 }));
        this.emit('}', s);
        return;
      }
      case 'doWhile': {
        this.emit(`do { ${this.tick(ctx)}`, s);
        this.csBody(s.body, this.childCtx(ctx, { loopDepth: (ctx.loopDepth || 0) + 1 }));
        const c = this.cx(s.cond, ctx); this.requireBoolean(c, s.cond, 'Bedingung der do-while-Schleife');
        this.emit(`} while (${c.code});`, s);
        return;
      }
      case 'for': {
        const scope = new Scope(ctx.scope, 'block');
        const fctx = this.childCtx(ctx, { scope, loopDepth: (ctx.loopDepth || 0) + 1 });
        let initCode = '';
        if (s.init.length === 1 && s.init[0].node === 'localVar') {
          this.pushBuf(); this.cs(s.init[0], fctx); const b = this.popBuf(); initCode = this.bufToString(b).replace(/;\s*$/, '');
          if (initCode.includes('\n')) { this.emit(initCode.split('\n').slice(0, -1).join('\n'), s); initCode = initCode.split('\n').pop(); }
        } else initCode = s.init.map(st => this.cx(st.expr, fctx).code).join(', ');
        let condCode = '';
        if (s.cond) { const c = this.cx(s.cond, fctx); this.requireBoolean(c, s.cond, 'Bedingung der for-Schleife'); condCode = c.code; }
        const upd = s.update.map(st => this.cx(st.expr, fctx).code).join(', ');
        this.emit(`for (${initCode}; ${condCode}; ${upd}) { ${this.tick(ctx)}`, s);
        this.csBody(s.body, fctx);
        this.emit('}', s);
        return;
      }
      case 'forEach': {
        const it = this.cx(s.iterable, ctx);
        let elemType;
        if (t.isArray(it.type)) elemType = it.type.elem;
        else if (t.isUnknown(it.type)) elemType = TY.UNKNOWN;
        else {
          const cls = this.clsOf(it.type);
          if (!cls || !this.isSubclassOf(cls, 'Iterable')) {
            if (t.isString(it.type)) this.err('Über einen String kann nicht direkt iteriert werden – s.toCharArray() oder eine Zählschleife mit charAt(i) verwenden', s.iterable);
            if (this.isTypeSubOf(it.type, 'Map')) this.err('Über eine Map kann nicht direkt iteriert werden – keySet(), values() oder entrySet() verwenden', s.iterable);
            this.err(`for-each benötigt ein Array oder eine Collection, nicht ${t.str(it.type)}`, s.iterable);
          }
          // element type from Iterable<T>/Collection<E>
          elemType = TY.UNKNOWN;
          const map = this.typeArgMap(it.type, cls);
          if (cls.typeParams.length === 1) elemType = map.get(cls.typeParams[0]) || TY.UNKNOWN;
          else if (this.isSubclassOf(cls, 'Map')) elemType = TY.UNKNOWN;
          if (elemType && elemType.isTypeVar) elemType = TY.UNKNOWN;
        }
        const scope = new Scope(ctx.scope, 'block');
        const fctx = this.childCtx(ctx, { scope, loopDepth: (ctx.loopDepth || 0) + 1 });
        let vt = this.resolveType(s.varType, ctx);
        if (vt.name === 'var') vt = elemType;
        else if (!this.isAssignable(elemType, vt)) this.err(`Inkompatible Typen in for-each: Elemente sind vom Typ ${t.str(elemType)}, die Variable '${s.name}' aber ${t.str(vt)}` + (t.isUnknown(elemType) ? '' : ''), s);
        const info = this.declareLocal(s.name, vt, fctx, { line: s.varLine, col: s.varCol });
        this.emit(`for (let ${info.jsName} of rt.$iter(${it.code})) { ${this.tick(ctx)}`, s);
        this.csBody(s.body, fctx);
        this.emit('}', s);
        return;
      }
      case 'return': {
        if (ctx.inCtor && s.expr) this.err('Ein Konstruktor kann keinen Wert zurückgeben', s);
        const rtType = ctx.returnType;
        if (!s.expr) {
          if (rtType && !t.isVoid(rtType) && !t.isUnknown(rtType) && !ctx.isLambda) this.err(`Die Methode muss einen Wert vom Typ ${t.str(rtType)} zurückgeben ('return' ohne Wert ist hier nicht erlaubt)`, s);
          this.emit('return;', s); return;
        }
        if (rtType && t.isVoid(rtType)) this.err(`Die Methode ist als void deklariert und darf keinen Wert zurückgeben` + (ctx.method ? ` (ggf. den Rückgabetyp von '${ctx.method.name}' anpassen)` : ''), s);
        const r = this.cx(s.expr, ctx, rtType);
        if (r.isType) this.err('Eine Klasse kann nicht zurückgegeben werden', s.expr);
        if (t.isVoid(r.type)) this.err('Die aufgerufene Methode liefert void – es gibt keinen Wert zum Zurückgeben', s.expr);
        const code = rtType && !t.isUnknown(rtType) ? this.convertAssign(r, rtType, s.expr, 'Rückgabewert') : r.code;
        this.emit(`return ${code};`, s); return;
      }
      case 'break': {
        if (!s.label && !(ctx.loopDepth > 0) && !ctx.inSwitch) this.err("'break' ist nur in Schleifen oder switch erlaubt", s);
        if (s.label && !(ctx.labels || []).includes(s.label)) this.err(`Unbekannte Sprungmarke '${s.label}'`, s);
        this.emit(s.label ? `break ${s.label};` : 'break;', s); return;
      }
      case 'continue': {
        if (!(ctx.loopDepth > 0)) this.err("'continue' ist nur in Schleifen erlaubt", s);
        if (s.label && !(ctx.labels || []).includes(s.label)) this.err(`Unbekannte Sprungmarke '${s.label}'`, s);
        this.emit(s.label ? `continue ${s.label};` : 'continue;', s); return;
      }
      case 'throw': {
        const r = this.cx(s.expr, ctx);
        if (!t.isUnknown(r.type) && !t.isNull(r.type) && !this.isTypeSubOf(r.type, 'Throwable')) this.err(`Nur Exceptions (Unterklassen von Throwable) können geworfen werden, nicht ${t.str(r.type)}`, s.expr);
        this.emit(`throw ${r.code};`, s); return;
      }
      case 'try': {
        if (s.resources && s.resources.length) {
          this.emit('{', s);
          for (const r of s.resources) { if (r.node === 'localVar') this.cs(r, ctx); else this.emit(this.cx(r.expr, ctx).code + ';', s); }
        }
        this.emit('try', s);
        this.emit('{', s.block); this.csBlock(s.block, ctx); this.emit('}', s.block);
        if (s.catches.length) {
          const ev = '$e' + (this.uid = (this.uid || 0) + 1);
          this.emit(`catch (${ev}$) { const ${ev} = rt.$wrap(${ev}$);`, s);
          let first = true;
          for (const c of s.catches) {
            const types = c.types.map(ty => this.resolveType(ty, ctx));
            for (const ty of types) if (!this.isTypeSubOf(ty, 'Throwable')) this.err(`'${t.str(ty)}' ist keine Exception-Klasse`, c);
            const tests = types.map(ty => ty.name === 'Throwable' ? 'true' : ty.name === 'Exception' ? `!(${ev} instanceof rt.Error)` : `rt.$isInstance(${this.classLiteral(ty)}, ${ev})`);
            this.emit(`${first ? 'if' : 'else if'} (${tests.join(' || ')}) {`, c);
            const scope = new Scope(ctx.scope, 'block');
            const cctx = this.childCtx(ctx, { scope });
            const info = this.declareLocal(c.name, types.length === 1 ? types[0] : { name: 'Throwable', args: [] }, cctx, c);
            this.emit(`let ${info.jsName} = ${ev};`, c);
            this.csBlock(c.body, cctx);
            this.emit('}', c);
            first = false;
          }
          this.emit(`else throw ${ev};`, s);
          this.emit('}', s);
        }
        if (s.finally) { this.emit('finally', s.finally); this.emit('{', s.finally); this.csBlock(s.finally, ctx); this.emit('}', s.finally); }
        if (s.resources && s.resources.length) this.emit('}', s);
        return;
      }
      case 'switch': { const r = this.cxSwitchCore(s, ctx, false); this.emit(r.code, s); return; }
      case 'labeled': {
        const lctx = this.childCtx(ctx, { labels: [...(ctx.labels || []), s.label] });
        this.emit(`${s.label}:`, s);
        if (['while', 'doWhile', 'for', 'forEach', 'block', 'switch', 'if'].includes(s.stmt.node)) this.cs(s.stmt, lctx); else { this.emit('{', s); this.cs(s.stmt, lctx); this.emit('}', s); }
        return;
      }
      case 'assert': {
        const c = this.cx(s.cond, ctx); this.requireBoolean(c, s.cond, 'assert-Bedingung');
        const m = s.msg ? this.strConv(this.cx(s.msg, ctx).code, this.cx(s.msg, ctx).type) : 'null';
        this.emit(`if (!(${c.code})) throw new rt.AssertionError(${m});`, s); return;
      }
      case 'localClass': { this.emitLocalClass(s.decl, ctx); return; }
      case 'yield': this.err("'yield' ist nur in switch-Ausdrücken erlaubt", s);
      case 'sync': this.emit('{', s); this.csBlock(s.block, ctx); this.emit('}', s); return;
    }
    this.err('Nicht unterstützte Anweisung: ' + s.node, s);
  };

  P.cxSwitchCore = function (s, ctx, isExpr, expected) {
    const sel = this.cx(s.expr, ctx);
    const st = t.unbox(sel.type);
    let enumCls = null;
    if (!t.isUnknown(st)) {
      const cls = this.clsOf(st);
      if (cls && cls.isEnum) enumCls = cls;
      else if (!['int', 'char', 'short', 'byte', 'String'].includes(st.name)) this.err(`switch ist nicht möglich für den Typ ${t.str(sel.type)} (erlaubt: int, char, String, Enum)` + (st.name === 'boolean' ? ' – if/else verwenden' : st.name === 'double' ? ' – if/else mit Vergleichen verwenden' : ''), s.expr);
    }
    this.pushBuf();
    this.emit(`switch (${sel.code}) {`, s);
    const seen = new Set();
    let resultType = null;
    const sctx = this.childCtx(ctx, { inSwitch: true, scope: new Scope(ctx.scope, 'block') });
    for (const c of s.cases) {
      if (c.labels === null) { if (seen.has('default')) this.err("Mehrere 'default'-Zweige im switch", c); seen.add('default'); this.emit('default:', c); }
      else for (const l of c.labels) {
        let code;
        if (enumCls && l.node === 'name') {
          const f = enumCls.fields[l.name];
          if (!f || !f.isEnumConstant) this.err(`'${l.name}' ist keine Konstante des Enums ${enumCls.name}`, l);
          code = `${enumCls.jsRef}.${f.jsName}`;
        } else {
          const r = this.cx(l, sctx);
          if (!t.isUnknown(st) && !this.isAssignable(r.type, st, l) && !(t.isString(st) && t.isString(r.type))) this.err(`case-Wert vom Typ ${t.str(r.type)} passt nicht zum switch-Typ ${t.str(sel.type)}`, l);
          code = r.code;
        }
        if (seen.has(code)) this.err(`Doppelter case-Wert: ${l.node === 'literal' ? JSON.stringify(l.value) : code}`, l);
        seen.add(code);
        this.emit(`case ${code}:`, c);
      }
      this.emit('{', c);
      const cctx = this.childCtx(sctx, { scope: c.arrow ? new Scope(sctx.scope, 'block') : sctx.scope });
      for (const b of c.body) {
        if (b.node === 'yield') { const r = this.cx(b.expr, cctx, expected); resultType = resultType || r.type; this.emit(`return ${r.code};`, b); }
        else if (isExpr && c.arrow && b.node === 'exprStmt') { const r = this.cx(b.expr, cctx, expected); resultType = resultType || r.type; this.emit(`return ${r.code};`, b); }
        else this.cs(b, cctx);
      }
      if (c.arrow) this.emit('break;', c);
      this.emit('}', c);
    }
    if (isExpr && !seen.has('default') && !enumCls) this.err('Ein switch-Ausdruck braucht einen default-Zweig', s);
    this.emit('}', s);
    if (isExpr) this.emit('throw new rt.InternalError("switch ohne passenden Zweig");', s);
    const buf = this.popBuf();
    return { code: this.bufToString(buf), type: resultType };
  };

  // ---------- class code generation ----------
  P.superRef = function (cls) {
    const sc = this.superOf(cls);
    if (!sc || sc.name === 'Object') return 'rt.JObject';
    return sc.isLib ? sc.jsRef : sc.jsRef;
  };
  P.allInterfaceNames = function (cls) {
    const res = new Set();
    for (const h of this.hierarchy(cls)) if (h.isInterface) res.add(h.name);
    return [...res];
  };

  P.emitClass = function (cls, ctxOuter, opts) {
    opts = opts || {};
    const d = cls.decl;
    this.curFile = cls.file;
    const classCtx = {
      cls, isStatic: false, scope: new Scope(ctxOuter ? ctxOuter.scope : null, 'class'), file: cls.file, typeVars: new Set(cls.typeParams), isGenerator: false,
      outer: ctxOuter || null, outerVar: opts.outerVar || null, outerVarKind: opts.outerVarKind || null, labels: [], loopDepth: 0,
    };
    if (ctxOuter) { let o = ctxOuter; while (o) { (o.typeVars || new Set()).forEach(v => classCtx.typeVars.add(v)); o = o.outer; } }
    if (cls.outer && !cls.isStaticNested) { let o = cls.outer; while (o) { (o.typeParams || []).forEach(v => classCtx.typeVars.add(v)); o = o.outer; } } // Typparameter der äußeren Klasse (innere Klassen)
    if (cls.isInterface) return this.emitInterface(cls, classCtx);
    const isInner = !!cls.outer && !cls.isStaticNested && !opts.isAnonymous && !opts.isLocal;
    if (isInner) { classCtx.outerVar = 'this.$outer'; classCtx.outerVarKind = 'field'; classCtx.outer = opts.outerCtx || { cls: cls.outer, isStatic: false, scope: new Scope(null, 'class'), outer: null, file: cls.file, typeVars: new Set(cls.outer.typeParams) }; }
    const name = opts.jsName || cls.jsRef;
    this.emit(`class ${name} extends ${this.superRef(cls)} {`, d);
    this.emit(`static $javaName = ${JSON.stringify(cls.simpleName || cls.name)}; static $interfaces = ${JSON.stringify(this.allInterfaceNames(cls))}; static $abstract = ${cls.isAbstract};`, d);
    // static fields declared (initialised later)
    const staticFields = Object.values(cls.fields).filter(f => f.isStatic && !f.isEnumConstant);
    if (staticFields.length) this.emit(`static ${staticFields.map(f => f.jsName).join('; static ')};`, d);
    if (cls.isEnum) this.emit(`static ${d.enumConstants.map(ec => cls.fields[ec.name].jsName).join('; static ')}; static $values = [];`, d);
    // instance fields + instance initialisers in textual order
    const fieldCtx = this.childCtx(classCtx, { scope: new Scope(classCtx.scope, 'method'), isGenerator: false, inInit: true, returnType: TY.VOID });
    for (const m of d.members) {
      if (m.node === 'field' && !m.modifiers.has('static')) {
        for (const dec of m.declarators) {
          const f = cls.fields[dec.name];
          let init = t.defaultValue(f.type);
          if (dec.init) { try { const r = this.cx(dec.init, fieldCtx, f.type); init = this.convertAssign(r, f.type, dec.init, `Initialisierung von '${dec.name}'`); } catch (e) { this.pushError(e); } }
          this.emit(`${f.jsName} = ${init};`, dec);
        }
      } else if (m.node === 'init' && !m.isStatic) {
        try { const body = this.cxBlockBody(m.body, this.childCtx(fieldCtx, { scope: new Scope(fieldCtx.scope, 'method') })); this.emit(`$init${m.line} = (() => {\n${body}\n})();`, m); } catch (e) { this.pushError(e); }
      }
    }
    if (cls.isRecord) for (const rc of d.recordComponents) this.emit(`${cls.fields[rc.name].jsName} = ${t.defaultValue(cls.fields[rc.name].type)};`, d);
    if (isInner) this.emit('$outer = null;', d);
    // constructor
    try { this.emitConstructor(cls, classCtx, isInner, opts); } catch (e) { this.pushError(e); }
    // methods
    for (const m of cls.methods) {
      if (!m.decl || !m.decl.body) {
        if (m.synthetic === 'accessor') this.emit(`${m.jsName}() { return this.${cls.fields[m.name].jsName}; }`, d);
        continue;
      }
      try { this.emitMethod(cls, m, classCtx); } catch (e) { this.pushError(e); }
    }
    if (cls.isEnum) {
      this.emit(`static values() { return rt.$arr(${JSON.stringify(cls.name)}, ${name}.$values.slice()); }`, d);
      this.emit(`static valueOf(s) { return rt.Enum.$valueOf(${name}, s); }`, d);
    }
    if (cls.isRecord) {
      const comps = d.recordComponents.map(rc => cls.fields[rc.name]);
      if (!cls.methods.some(m => m.name === 'toString' && m.decl)) this.emit(`toString() { return ${JSON.stringify(cls.simpleName)} + "[" + ${comps.map(f => `${JSON.stringify(f.name + '=')} + rt.$str(this.${f.jsName})`).join(' + ", " + ') || '""'} + "]"; }`, d);
      if (!cls.methods.some(m => m.name === 'equals' && m.decl)) this.emit(`equals(o) { return o instanceof ${name} && ${comps.map(f => `rt.$objEq(this.${f.jsName}, o.${f.jsName})`).join(' && ') || 'true'}; }`, d);
      if (!cls.methods.some(m => m.name === 'hashCode' && m.decl)) this.emit(`hashCode() { let h = 1; ${comps.map(f => `h = (31 * h + rt.$hashCode(this.${f.jsName})) | 0;`).join(' ')} return h; }`, d);
    }
    this.emit('}', d);
    // static initialisation (deferred)
    const sctx = this.childCtx(classCtx, { isStatic: true, scope: new Scope(classCtx.scope, 'method'), isGenerator: false, inInit: true, returnType: TY.VOID });
    const statics = [];
    this.pushBuf();
    if (cls.isEnum) {
      d.enumConstants.forEach((ec, i) => {
        if (ec.body) this.err('Enum-Konstanten mit eigenem Rumpf { } werden nicht unterstützt', ec);
        const argRs = ec.args.map(a => this.cx(a, sctx));
        const c = this.pickCtor(cls, argRs.map(r => r.type), ec.args, ec);
        const codes = this.packArgs({ ...c, name: cls.name }, argRs, ec.args, sctx);
        this.emit(`${name}.${cls.fields[ec.name].jsName} = new ${name}(${c.index}, ${JSON.stringify(ec.name)}, ${i}${codes.length ? ', ' + codes.join(', ') : ''}); ${name}.$values.push(${name}.${cls.fields[ec.name].jsName});`, ec);
      });
    }
    for (const m of d.members) {
      if (m.node === 'field' && m.modifiers.has('static')) {
        for (const dec of m.declarators) {
          const f = cls.fields[dec.name];
          let init = t.defaultValue(f.type);
          if (dec.init) { try { const r = this.cx(dec.init, sctx, f.type); init = this.convertAssign(r, f.type, dec.init, `Initialisierung von '${dec.name}'`); } catch (e) { this.pushError(e); } }
          this.emit(`${name}.${f.jsName} = ${init};`, dec);
        }
      } else if (m.node === 'init' && m.isStatic) {
        try { this.emit('{', m); this.csBlock(m.body, this.childCtx(sctx, { scope: new Scope(sctx.scope, 'method') })); this.emit('}', m); } catch (e) { this.pushError(e); }
      }
    }
    // interface default methods mixin
    for (const iname of this.allInterfaceNames(cls)) { const ic = this.findClass(iname); if (ic && !ic.isLib && ic.methods.some(m => m.isDefault)) this.emit(`rt.$mixin(${name}, ${ic.jsRef}.$defaults);`, d); }
    const sbuf = this.popBuf();
    if (opts.inlineStatics) { for (const e of sbuf) this.outStack[this.outStack.length - 1].push(e); }
    else this.staticInits.push(...sbuf);
  };

  P.emitInterface = function (cls, classCtx) {
    const d = cls.decl;
    const name = cls.jsRef;
    this.emit(`const ${name} = rt.$iface(${JSON.stringify(cls.name)}); ${name}.$defaults = {};`, d);
    for (const m of cls.methods) {
      if (!m.decl || !m.decl.body) continue;
      this.pushBuf();
      this.emitMethod(cls, m, classCtx, true);
      const code = this.bufToString(this.popBuf());
      if (m.isStatic) this.emit(`${name}.${m.jsName} = function ${code.replace(/^static\s+/, '')};`, m.decl);
      else this.emit(`${name}.$defaults.${m.jsName} = function ${code};`, m.decl);
    }
    const sctx = this.childCtx(classCtx, { isStatic: true, scope: new Scope(classCtx.scope, 'method'), isGenerator: false, inInit: true });
    this.pushBuf();
    for (const m of d.members) if (m.node === 'field') for (const dec of m.declarators) {
      const f = cls.fields[dec.name];
      let init = t.defaultValue(f.type);
      if (dec.init) { try { const r = this.cx(dec.init, sctx, f.type); init = this.convertAssign(r, f.type, dec.init); } catch (e) { this.pushError(e); } }
      this.emit(`${name}.${f.jsName} = ${init};`, dec);
    }
    this.staticInits.push(...this.popBuf());
  };

  P.emitMethod = function (cls, m, classCtx, asFunction) {
    const d = m.decl;
    const scope = new Scope(classCtx.scope, 'method');
    const ctx = this.childCtx(classCtx, { scope, isStatic: m.isStatic, method: m, isGenerator: !!m.async, returnType: m.ret, typeVars: new Set([...classCtx.typeVars, ...(m.typeParams || [])]), labels: [], loopDepth: 0, inCtor: false, inInit: false });
    const params = d.params.map((p, i) => { const info = this.declareLocal(p.name, m.params[i], ctx, p, false); info.assigned = true; info.isParam = true; return info.jsName; });
    const head = `${m.isStatic ? 'static ' : ''}${m.async ? '*' : ''}${asFunction ? '' : m.jsName}(${params.join(', ')}) {`;
    this.emit(asFunction ? head.replace(/^static /, '') : head, d);
    if (this.threadMode && d.modifiers && d.modifiers.has && d.modifiers.has('synchronized')) { // synchronized-Methode: Monitor ist this bzw. die Klasse
      const v = m.isStatic ? cls.jsRef : 'this';
      this.emit(m.async ? `while (!rt.$monEnter(${v})) yield rt.$monBlock(${v});` : `rt.$monForce(${v});`, d);
      this.emit('try {', d); this.csBlock(d.body, ctx); this.emit(`} finally { rt.$monExit(${v}); }`, d);
    } else this.csBlock(d.body, ctx);
    if (!t.isVoid(m.ret) && this.ccn(d.body)) this.err(`Fehlende return-Anweisung: Die Methode '${m.name}' muss in jedem Fall einen Wert vom Typ ${t.str(m.ret)} zurückgeben`, { line: d.endLine || d.line, col: 1 });
    this.emit('}', { line: d.endLine || d.line });
  };

  P.emitConstructor = function (cls, classCtx, isInner, opts) {
    const d = cls.decl;
    const sc = this.superOf(cls);
    const superIsUser = sc && !sc.isLib;
    const name = opts.jsName || cls.jsRef;
    const extra = isInner ? '$o, ' : '';
    const enumExtra = cls.isEnum ? '$n, $ord, ' : '';
    this.emit(`constructor($k, ${extra}${enumExtra}...$a) {`, d);
    const superDefault = () => {
      if (cls.isEnum) return 'super($n, $ord);';
      if (!superIsUser) return 'super();';
      const c = sc.ctors.find(c => c.params.length === 0 || (c.varargs && c.params.length === 1));
      if (!c) this.err(`Die Oberklasse '${sc.simpleName || sc.name}' hat keinen parameterlosen Konstruktor – im Konstruktor von '${cls.simpleName}' muss super(...) mit passenden Argumenten aufgerufen werden (verfügbar: ${sc.ctors.map(c => (sc.simpleName || sc.name) + '(' + c.params.map(t.str).join(', ') + ')').join(', ')})`, d);
      return `super(${c.index}${sc.outer && !sc.isStaticNested ? ', ' + (isInner ? '$o' : 'this.$outer') : ''}${c.varargs ? ', rt.$arr("Object", [])' : ''});`;
    };
    const explicitCtors = cls.ctors.filter(c => c.decl);
    if (!explicitCtors.length) {
      if (cls.isRecord) {
        const c = cls.ctors[0];
        this.emit(`super(); ${isInner ? 'this.$outer = $o;' : ''} ${d.recordComponents.map((rc, i) => `this.${cls.fields[rc.name].jsName} = $a[${i}];`).join(' ')}`, d);
      } else if (opts.isAnonymous) {
        // anonymous class: forward args to superclass ctor chosen at compile time
        this.emit(`super(${opts.superArgs});`, d);
      } else {
        this.emit(superDefault(), d);
        if (isInner) this.emit('this.$outer = $o;', d);
      }
      this.emit('}', d);
      return;
    }
    this.emit('switch ($k) {', d);
    for (const c of explicitCtors) {
      const cd = c.decl;
      this.emit(`case ${c.index}: {`, cd);
      // resolve delegation chain
      const chain = []; // list of ctor infos from this one to terminal
      let cur = c; const visited = new Set();
      while (cur) {
        if (visited.has(cur.index)) this.err('Rekursiver Konstruktoraufruf über this(...)', cur.decl);
        visited.add(cur.index); chain.push(cur);
        const first = cur.decl.body.stmts[0];
        if (first && first.node === 'exprStmt' && first.expr.node === 'ctorCall' && first.expr.kind === 'this') {
          // evaluate args in a scope with cur's params
          const scope = new Scope(classCtx.scope, 'method');
          const ectx = this.childCtx(classCtx, { scope, isStatic: false, isGenerator: false, inCtor: true, noThis: true, returnType: TY.VOID });
          const arr = chain.length === 1 ? '$a' : `$d${chain.length - 1}`;
          const names = cur.decl.params.map((p, i) => { const info = this.declareLocal(p.name, cur.params[i], ectx, p); return info.jsName; });
          const argRs = first.expr.args.map(a => this.cx(a, ectx));
          const target = this.pickCtor(cls, argRs.map(r => r.type), first.expr.args, first.expr);
          const codes = this.packArgs({ ...target, name: cls.name }, argRs, first.expr.args, ectx);
          this.emit(`let $d${chain.length};`, first);
          this.emit(`{ const [${names.join(', ')}] = ${arr}; $d${chain.length} = [${codes.join(', ')}]; }`, first);
          cur = target;
        } else break;
      }
      const terminal = chain[chain.length - 1];
      const tfirst = terminal.decl.body.stmts[0];
      const termArr = chain.length === 1 ? '$a' : `$d${chain.length - 1}`;
      if (tfirst && tfirst.node === 'exprStmt' && tfirst.expr.node === 'ctorCall' && tfirst.expr.kind === 'super') {
        if (cls.isEnum) this.err('Enum-Konstruktoren dürfen super(...) nicht aufrufen', tfirst);
        const scope = new Scope(classCtx.scope, 'method');
        const ectx = this.childCtx(classCtx, { scope, isStatic: false, isGenerator: false, inCtor: true, noThis: true, returnType: TY.VOID });
        const names = terminal.decl.params.map((p, i) => { const info = this.declareLocal(p.name, terminal.params[i], ectx, p); return info.jsName; });
        const argRs = tfirst.expr.args.map(a => this.cx(a, ectx));
        let superCall;
        if (!sc || sc.name === 'Object') { if (argRs.length) this.err('Object hat keinen Konstruktor mit Argumenten', tfirst); superCall = 'super();'; }
        else if (superIsUser) {
          const target = this.pickCtor(sc, argRs.map(r => r.type), tfirst.expr.args, tfirst.expr);
          const codes = this.packArgs({ ...target, name: sc.name }, argRs, tfirst.expr.args, ectx);
          superCall = `super(${target.index}${sc.outer && !sc.isStaticNested ? ', ' + (isInner ? '$o' : 'this.$outer') : ''}${codes.length ? ', ' + codes.join(', ') : ''});`;
        } else {
          const target = this.pickOverload(sc.ctors.map(x => ({ ...x, name: sc.name })), argRs.map(r => r.type), tfirst.expr.args, sc.name, tfirst.expr);
          if (!target) this.err(`Kein passender Konstruktor der Oberklasse für super(${argRs.map(r => t.str(r.type)).join(', ')}) – verfügbar: ${sc.ctors.map(x => sc.name + '(' + x.params.map(t.str).join(', ') + ')').join(', ')}`, tfirst.expr);
          const codes = this.packArgs({ ...target, name: sc.name }, argRs, tfirst.expr.args, ectx);
          superCall = `super(${codes.join(', ')});`;
        }
        this.emit(`{ const [${names.join(', ')}] = ${termArr}; ${superCall} }`, tfirst);
      } else {
        this.emit(superDefault(), cd);
      }
      if (isInner) this.emit('this.$outer = $o;', cd);
      // run bodies from terminal to this ctor
      for (let i = chain.length - 1; i >= 0; i--) { const arr = i === 0 ? '$a' : `$d${i}`; const call = `this.$c_${name}_${chain[i].index}(...${arr})`; this.emit(chain[i].async ? `rt.$runSync(${call});` : `${call};`, chain[i].decl); }
      this.emit('break; }', cd);
    }
    this.emit(`default: throw new rt.InternalError("Unbekannter Konstruktor-Index " + $k);`, d);
    this.emit('}', d);
    this.emit('}', d);
    // ctor bodies as methods
    for (const c of explicitCtors) {
      const cd = c.decl;
      const scope = new Scope(classCtx.scope, 'method');
      const ctx = this.childCtx(classCtx, { scope, isStatic: false, isGenerator: false, inCtor: true, returnType: TY.VOID, labels: [], loopDepth: 0 });
      const params = cd.params.map((p, i) => { const info = this.declareLocal(p.name, c.params[i], ctx, p); info.assigned = true; info.isParam = true; return info.jsName; });
      this.emit(`$c_${name}_${c.index}(${params.join(', ')}) {`, cd);
      const stmts = cd.body.stmts.slice();
      if (stmts.length && stmts[0].node === 'exprStmt' && stmts[0].expr.node === 'ctorCall') stmts.shift();
      for (const s of stmts) { if (s.node === 'exprStmt' && s.expr.node === 'ctorCall') this.err(`'${s.expr.kind}(...)' muss die erste Anweisung im Konstruktor sein`, s); }
      this.csBlock({ node: 'block', stmts, line: cd.line }, ctx);
      this.emit('}', { line: cd.endLine || cd.line });
    }
  };

  // ---------- anonymous & local classes ----------
  P.cxAnonymous = function (e, ctx, baseCls, baseType, argRs) {
    const id = (this.uid = (this.uid || 0) + 1);
    const anonName = (ctx.cls.simpleName || ctx.cls.name) + '$' + id;
    const d = e.body;
    d.name = anonName;
    const cls = {
      name: anonName, simpleName: anonName, decl: d, file: ctx.file || this.curFile, outer: ctx.cls, superName: baseCls.isInterface ? 'Object' : baseCls.name, interfaces: baseCls.isInterface ? [baseCls.name] : [], isInterface: false, isAbstract: false, isEnum: false,
      typeParams: [], fields: {}, methods: [], ctors: [], isLib: false, jsRef: anonName, isStaticNested: true, superTypeArgs: baseType.args, isAnonymous: true,
    };
    d.$file = cls.file;
    this.classes[anonName] = cls;
    this.declareMembers(cls);
    // async analysis for methods of this anon class
    for (const m of cls.methods) if (m.decl && m.decl.body) { const txt = JSON.stringify(m.decl.body); m.async = /"name":"(delay|ask)"/.test(txt) && /"name":"Greenfoot"/.test(txt) || (this.asyncByNameArity && [...this.asyncByNameArity].some(k => txt.includes('"name":"' + k.split('/')[0] + '"'))); const inh = m.overrides; if (inh && inh.async) m.async = true; }
    for (const m of cls.methods) if (m.decl && m.decl.body && !m.async && this.asyncByNameArity && this.asyncByNameArity.has(m.name + '/' + m.params.length)) m.async = true;
    if (this.threadMode) for (const m of cls.methods) if (m.decl && m.decl.body && !m.async && this.threadBodyAsync(m)) m.async = true;
    let superArgs;
    if (baseCls.isInterface) { if (argRs.length) this.err('Beim Implementieren eines Interfaces dürfen keine Konstruktor-Argumente angegeben werden', e); superArgs = ''; }
    else if (baseCls.isLib) { superArgs = '...$a'; const c = this.pickOverload(baseCls.ctors.map(x => ({ ...x, name: baseCls.name })), argRs.map(r => r.type), e.args, baseCls.name, e); if (!c && baseCls.ctors.length) this.err(`Kein passender Konstruktor für ${baseCls.name}(${argRs.map(r => t.str(r.type)).join(', ')})`, e); }
    else { const c = this.pickCtor(baseCls, argRs.map(r => r.type), e.args, e); superArgs = `${c.index}${baseCls.outer && !baseCls.isStaticNested ? ', $outer' + id : ''}, ...$a`; }
    const outerVar = '$outer' + id;
    this.pushBuf();
    this.emitClass(cls, ctx, { isAnonymous: true, outerVar, outerVarKind: 'var', superArgs, inlineStatics: true });
    const code = this.bufToString(this.popBuf());
    const thisArg = ctx.isStatic ? 'undefined' : 'this';
    return { code: `((${outerVar}) => {\n${code}\nreturn new ${anonName}(0, ${argRs.map(r => r.code).join(', ')});\n})(${thisArg})`, type: baseType.name === 'Object' ? { name: anonName, args: [] } : baseType };
  };

  P.emitLocalClass = function (d, ctx) {
    const id = (this.uid = (this.uid || 0) + 1);
    const jsName = d.name + '$L' + id;
    const cls = {
      name: d.name, simpleName: d.name, decl: d, file: ctx.file || this.curFile, outer: ctx.cls, superName: null, interfaces: [], isInterface: d.kind === 'interface', isAbstract: d.modifiers.has('abstract'), isEnum: d.kind === 'enum',
      typeParams: (d.typeParams || []).map(p => p.name), fields: {}, methods: [], ctors: [], isLib: false, jsRef: jsName, isStaticNested: true, isLocal: true,
    };
    d.$file = cls.file;
    ctx.localClasses = ctx.localClasses || {};
    ctx.localClasses[d.name] = cls;
    // resolve supertypes (reuse declareAll logic subset)
    if (d.superclass) { const st = this.resolveType(d.superclass, ctx); cls.superName = st.name; cls.superTypeArgs = st.args; } else cls.superName = cls.isEnum ? 'Enum' : 'Object';
    for (const it of d.interfaces) cls.interfaces.push(this.resolveType(it, ctx).name);
    const key = '$local$' + id; this.classes[key] = cls;
    this.declareMembers(cls);
    for (const m of cls.methods) if (m.decl && m.decl.body) { const txt = JSON.stringify(m.decl.body); m.async = /"name":"(delay|ask)"/.test(txt) && /"name":"Greenfoot"/.test(txt); }
    if (this.threadMode) for (const m of cls.methods) if (m.decl && m.decl.body && !m.async && this.threadBodyAsync(m)) m.async = true;
    const outerVar = '$outer' + id;
    this.pushBuf();
    this.emitClass(cls, ctx, { isLocal: true, outerVar, outerVarKind: 'var', inlineStatics: true, jsName });
    const code = this.bufToString(this.popBuf());
    this.emit(`const ${jsName} = ((${outerVar}) => {\n${code}\nreturn ${jsName};\n})(${ctx.isStatic ? 'undefined' : 'this'});`, d);
  };

  // ---------- driver ----------
  P.compile = function () {
    this.outStack = [[]];
    this.staticInits = [];
    const result = { ok: false, errors: this.errors, js: '', lineMap: [], classes: {} };
    if (!this.declareAll()) return result;
    this.analyzeAsync();
    for (const cls of this.order) {
      if (cls.isAnonymous || cls.isLocal) continue;
      try { this.emitClass(cls); } catch (e) { this.pushError(e); }
    }
    if (this.errors.length) return result;
    const main = this.outStack[0];
    const lines = [];
    const lineMap = [];
    const push = (text, file, line) => { lines.push(text); lineMap.push(file ? { file, line } : null); };
    push('"use strict"; const $T = rt.$T;', null, 0);
    for (const e of main) push(e.text, e.file, e.line);
    push('// --- static initialisation ---', null, 0);
    for (const e of this.staticInits) push(e.text, e.file, e.line);
    const exported = this.order.filter(c => !c.isAnonymous && !c.isLocal);
    push(`return { ${exported.map(c => `${JSON.stringify(c.name)}: ${c.jsRef}`).join(', ')} };`, null, 0);
    result.js = lines.join('\n');
    result.lineMap = lineMap;
    for (const c of exported) result.classes[c.name] = this.metaOf(c);
    result.threadMode = !!this.threadMode;
    result.ok = true;
    return result;
  };

  P.metaOf = function (c) {
    let kind = 'other';
    if (c.isInterface) kind = 'interface';
    else if (this.isSubclassOf(c, 'World')) kind = 'world';
    else if (this.isSubclassOf(c, 'Actor')) kind = 'actor';
    const pub = m => ({ name: m.name, jsName: m.jsName, params: m.params.map(t.str), paramNames: m.paramNames || [], ret: t.str(m.ret), isStatic: !!m.isStatic, async: !!m.async, owner: m.owner, access: m.access || 'public', isAbstract: !!m.isAbstract });
    const inherited = [];
    for (const h of this.hierarchy(c)) { if (h === c || h.isInterface) continue; for (const m of h.methods) if (!m.isStatic && !m.isAbstract && (m.access === 'public' || m.access === undefined) && !inherited.some(x => this.sameSig(x, m)) && !c.methods.some(x => this.sameSig(x, m))) inherited.push(pub(m)); }
    // "uses"-Abhängigkeiten: andere Projektklassen, die im Rumpf referenziert werden (für das Klassendiagramm)
    const uses = new Set();
    const userNames = new Set(Object.keys(this.classes).filter(n => !n.startsWith('$local$')));
    const walk = node => {
      if (!node || typeof node !== 'object') return;
      if (Array.isArray(node)) { node.forEach(walk); return; }
      if ((node.node === 'name' || node.kind === 'type') && typeof node.name === 'string' && userNames.has(node.name) && node.name !== c.name) uses.add(node.name);
      if (node.node === 'methodCall' && node.target && node.target.node === 'name' && userNames.has(node.target.name)) uses.add(node.target.name);
      for (const k of Object.keys(node)) { if (k === 'line' || k === 'col' || k === '$file' || k === 'modifiers') continue; const v = node[k]; if (v && typeof v === 'object') walk(v); }
    };
    const walkMembers = decl => { for (const m of decl.members || []) { if (m.node === 'class') { walk(m.typeParams); walk(m.superclass); walk(m.interfaces); walkMembers(m); } else walk(m); } }; // auch innere Klassen (wie BlueJ)
    walk(c.decl.typeParams); // Typparameter-Schranken: class BinarySearchTree<CT extends ComparableContent<CT>>
    if (c.decl.superclass) walk(c.decl.superclass.args); for (const i of c.decl.interfaces || []) walk(i.args); // Typargumente von extends/implements
    walkMembers(c.decl);
    for (const h of this.hierarchy(c)) { if (h !== c) uses.delete(h.name); }
    for (const n of userNames) if (n.startsWith(c.name + '.')) uses.delete(n); uses.delete(c.name);
    const isTest = c.decl.members.some(m => m.node === 'method' && (m.annotations || []).some(a => /^(Test|org\.junit\..*Test)$/.test(a))) || /@Test\b/.test(this.files[c.file] || '');
    return {
      name: c.name, simpleName: c.simpleName || c.name, kind, isAbstract: !!c.isAbstract, isEnum: !!c.isEnum, isInterface: !!c.isInterface, isRecord: !!c.isRecord, isTest, uses: [...uses].sort(), superName: c.superName, interfaces: c.interfaces, file: c.file, line: c.decl.line, nameLine: c.decl.nameLine, jsRef: c.jsRef,
      enumConstants: c.isEnum ? c.decl.enumConstants.map(e => e.name) : [],
      ctors: c.ctors.map(k => ({ index: k.index, params: k.params.map(t.str), paramNames: k.paramNames || [], access: k.access || 'public' })),
      methods: c.methods.filter(m => m.decl || m.synthetic).map(pub),
      inheritedMethods: inherited,
      fields: Object.values(c.fields).map(f => ({ name: f.name, type: t.str(f.type), typeName: f.type.name, jsName: f.jsName, isStatic: !!f.isStatic, isFinal: !!f.isFinal, access: f.access || 'public' })),
      inheritedFields: (() => { const res = []; for (const h of this.hierarchy(c)) { if (h === c || h.isLib) continue; for (const f of Object.values(h.fields)) if (!res.some(x => x.name === f.name)) res.push({ name: f.name, type: t.str(f.type), typeName: f.type.name, jsName: f.jsName, isStatic: !!f.isStatic, owner: h.name }); } return res; })(),
    };
  };

  WG.compileJava = function (files, options) {
    const c = new CompilerCore(files, options);
    return c.compile();
  };
})();
