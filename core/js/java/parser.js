/* W9K Worlds – Java parser (rekursiver Abstieg für eine schulrelevante Java-Teilmenge) */
(function () {
  'use strict';
  window.WG = window.WG || {};
  const JavaSyntaxError = WG.JavaSyntaxError;

  const PRIMITIVES = new Set(['boolean', 'byte', 'short', 'char', 'int', 'long', 'float', 'double', 'void']);
  const MODIFIERS = new Set(['public', 'private', 'protected', 'static', 'final', 'abstract', 'native', 'synchronized', 'transient', 'volatile', 'strictfp', 'default']);
  const ASSIGN_OPS = new Set(['=', '+=', '-=', '*=', '/=', '%=', '&=', '|=', '^=', '<<=', '>>=', '>>>=']);

  class Parser {
    constructor(tokens, file) {
      this.toks = tokens; this.p = 0; this.file = file;
    }
    get t() { return this.toks[this.p]; }
    peek(k = 1) { return this.toks[Math.min(this.p + k, this.toks.length - 1)]; }
    err(msg, tok) {
      tok = tok || this.t;
      throw new JavaSyntaxError(msg, tok.line, tok.col, this.file);
    }
    is(type, value) { const t = this.t; return t.type === type && (value === undefined || t.value === value); }
    isOp(v) { return this.t.type === 'op' && this.t.value === v; }
    isKw(v) { return this.t.type === 'keyword' && this.t.value === v; }
    next() { return this.toks[this.p++]; }
    accept(type, value) { if (this.is(type, value)) return this.next(); return null; }
    acceptOp(v) { return this.accept('op', v); }
    acceptKw(v) { return this.accept('keyword', v); }
    expectOp(v, what) {
      if (this.isOp(v)) return this.next();
      this.err((what || `'${v}'`) + ' erwartet, aber ' + this.describe() + ' gefunden');
    }
    expectKw(v) { if (this.isKw(v)) return this.next(); this.err(`'${v}' erwartet, aber ${this.describe()} gefunden`); }
    expectIdent(what) {
      if (this.t.type === 'ident') return this.next().value;
      if (this.t.type === 'keyword') this.err(`${what || 'Bezeichner'} erwartet, aber Schlüsselwort '${this.t.value}' gefunden`);
      this.err(`${what || 'Bezeichner'} erwartet, aber ${this.describe()} gefunden`);
    }
    describe(tok) {
      tok = tok || this.t;
      if (tok.type === 'eof') return 'das Dateiende';
      if (tok.type === 'string') return 'die Zeichenkette "' + tok.value + '"';
      if (tok.type === 'number') return 'die Zahl ' + (tok.text || tok.value);
      return `'${tok.value}'`;
    }

    // ---------- compilation unit ----------
    parseCompilationUnit() {
      const cu = { node: 'unit', imports: [], types: [], pkg: null };
      if (this.isKw('package')) { this.next(); cu.pkg = this.parseQualifiedName(); this.expectOp(';'); }
      while (this.isKw('import')) {
        this.next();
        const isStatic = !!this.acceptKw('static');
        let name = this.expectIdent();
        let star = false;
        while (this.acceptOp('.')) { if (this.acceptOp('*')) { star = true; break; } name += '.' + this.expectIdent(); }
        this.expectOp(';');
        cu.imports.push({ name, star, isStatic });
      }
      while (!this.is('eof')) {
        if (this.acceptOp(';')) continue;
        cu.types.push(this.parseTypeDecl());
      }
      return cu;
    }

    parseModifiers() {
      const mods = new Set();
      for (;;) {
        if (this.isOp('@') && !(this.peek().type === 'keyword' && this.peek().value === 'interface')) { // annotation
          this.next(); this.parseQualifiedName();
          if (this.isOp('(')) this.skipParens();
          continue;
        }
        if (this.t.type === 'keyword' && MODIFIERS.has(this.t.value)) {
          // 'default' as modifier only inside interfaces (not followed by ':' or '->')
          if (this.t.value === 'default' && (this.peek().value === ':' || this.peek().value === '->')) break;
          mods.add(this.next().value); continue;
        }
        if (this.t.type === 'ident' && (this.t.value === 'sealed' || this.t.value === 'non') ) { /* rare */ }
        break;
      }
      return mods;
    }
    skipParens() {
      let depth = 0;
      do { if (this.isOp('(')) depth++; else if (this.isOp(')')) depth--; this.next(); } while (depth > 0 && !this.is('eof'));
    }

    parseTypeDecl(modsIn) {
      const start = this.t;
      const mods = modsIn || this.parseModifiers();
      let kind;
      if (this.acceptKw('class')) kind = 'class';
      else if (this.acceptKw('interface')) kind = 'interface';
      else if (this.acceptKw('enum')) kind = 'enum';
      else if (this.isOp('@') && this.peek().value === 'interface') { this.next(); this.next(); kind = 'annotation'; }
      else if (this.t.type === 'ident' && this.t.value === 'record') { this.next(); kind = 'record'; }
      else this.err("'class' erwartet, aber " + this.describe() + ' gefunden');
      const nameTok = this.t;
      const name = this.expectIdent('Klassenname');
      const decl = { node: 'class', kind, name, modifiers: mods, typeParams: [], superclass: null, interfaces: [], members: [], enumConstants: [], line: start.line, col: start.col, nameLine: nameTok.line, nameCol: nameTok.col };
      if (this.isOp('<')) decl.typeParams = this.parseTypeParams();
      if (kind === 'record') { decl.recordComponents = this.parseParams(); }
      if (this.acceptKw('extends')) {
        if (kind === 'interface') { do { decl.interfaces.push(this.parseType()); } while (this.acceptOp(',')); }
        else decl.superclass = this.parseType();
      }
      if (this.acceptKw('implements')) { do { decl.interfaces.push(this.parseType()); } while (this.acceptOp(',')); }
      if (this.t.type === 'ident' && this.t.value === 'permits') { this.next(); do { this.parseType(); } while (this.acceptOp(',')); }
      this.parseClassBody(decl);
      decl.endLine = this.toks[this.p - 1].line;
      return decl;
    }

    parseTypeParams() {
      const params = [];
      this.expectOp('<');
      do {
        const name = this.expectIdent('Typparameter');
        const bounds = [];
        if (this.acceptKw('extends')) { do { bounds.push(this.parseType()); } while (this.acceptOp('&')); }
        params.push({ name, bounds });
      } while (this.acceptOp(','));
      this.expectOp('>');
      return params;
    }

    parseClassBody(decl) {
      this.expectOp('{', "'{' (Beginn des Klassenrumpfs)");
      if (decl.kind === 'enum') {
        while (!this.isOp(';') && !this.isOp('}')) {
          this.parseModifiers(); // annotations
          const ct = this.t;
          const cname = this.expectIdent('Enum-Konstante');
          let args = [];
          if (this.isOp('(')) args = this.parseArgs();
          let body = null;
          if (this.isOp('{')) { const anon = { node: 'class', kind: 'class', name: decl.name + '$' + cname, modifiers: new Set(), members: [], enumConstants: [], interfaces: [], superclass: null, line: ct.line, col: ct.col }; this.parseClassBody(anon); body = anon; }
          decl.enumConstants.push({ name: cname, args, body, line: ct.line, col: ct.col });
          if (!this.acceptOp(',')) break;
        }
        this.acceptOp(';');
      }
      while (!this.isOp('}')) {
        if (this.is('eof')) this.err("'}' erwartet (Klassenrumpf von '" + decl.name + "' nicht geschlossen)");
        if (this.acceptOp(';')) continue;
        decl.members.push(this.parseMember(decl));
      }
      this.expectOp('}');
    }

    parseMember(decl) {
      const start = this.t;
      // initializer blocks
      if (this.isOp('{')) return { node: 'init', isStatic: false, body: this.parseBlock(), line: start.line };
      if (this.isKw('static') && this.peek().value === '{') { this.next(); return { node: 'init', isStatic: true, body: this.parseBlock(), line: start.line }; }
      const mods = this.parseModifiers();
      if (decl.kind === 'interface') { mods.add('public'); }
      if (this.isKw('class') || this.isKw('interface') || this.isKw('enum') || (this.t.type === 'ident' && this.t.value === 'record' && this.peek().type === 'ident') || (this.isOp('@') && this.peek().value === 'interface')) {
        const inner = this.parseTypeDecl(mods); inner.node = 'class'; inner.isNested = true; return inner;
      }
      let typeParams = null;
      if (this.isOp('<')) typeParams = this.parseTypeParams();
      // constructor?
      if (this.t.type === 'ident' && this.t.value === decl.name && this.peek().value === '(') {
        this.next();
        const params = this.parseParams();
        this.skipThrows();
        const body = this.parseBlock();
        return { node: 'ctor', modifiers: mods, name: decl.name, params, body, line: start.line, col: start.col, endLine: this.toks[this.p - 1].line };
      }
      if (this.t.type === 'ident' && this.peek().value === '(' ) {
        // method without return type -> common beginner error (or misspelled constructor)
        this.err(`Rückgabetyp fehlt bei '${this.t.value}' (oder der Konstruktorname stimmt nicht mit dem Klassennamen '${decl.name}' überein)`);
      }
      const type = this.parseType();
      const nameTok = this.t;
      const name = this.expectIdent('Name von Methode oder Attribut');
      if (this.isOp('(')) {
        const params = this.parseParams();
        let dims = 0; while (this.isOp('[') && this.peek().value === ']') { this.next(); this.next(); dims++; }
        if (dims) type.dims += dims;
        this.skipThrows();
        let body = null;
        if (this.isOp('{')) body = this.parseBlock();
        else if (this.acceptKw('default')) { this.parseExpression(); this.expectOp(';'); }
        else this.expectOp(';', "'{' (Methodenrumpf) oder ';'");
        if (decl.kind === 'interface' && !body && !mods.has('static')) mods.add('abstract');
        return { node: 'method', modifiers: mods, typeParams, returnType: type, name, params, body, line: start.line, col: start.col, nameLine: nameTok.line, nameCol: nameTok.col, endLine: this.toks[this.p - 1].line };
      }
      // field(s)
      if (decl.kind === 'interface') { mods.add('static'); mods.add('final'); }
      const declarators = [];
      let curName = name, curTok = nameTok;
      for (;;) {
        let dims = 0; while (this.isOp('[')) { this.next(); this.expectOp(']'); dims++; }
        let init = null;
        if (this.acceptOp('=')) init = this.isOp('{') ? this.parseArrayInit() : this.parseExpression();
        declarators.push({ name: curName, dims, init, line: curTok.line, col: curTok.col });
        if (this.acceptOp(',')) { curTok = this.t; curName = this.expectIdent(); continue; }
        break;
      }
      this.expectOp(';', "';' nach der Attributdeklaration");
      return { node: 'field', modifiers: mods, type, declarators, line: start.line, col: start.col };
    }

    skipThrows() { if (this.acceptKw('throws')) { do { this.parseType(); } while (this.acceptOp(',')); } }

    parseParams() {
      this.expectOp('(');
      const params = [];
      if (!this.isOp(')')) {
        do {
          this.parseModifiers();
          const type = this.parseType();
          let varargs = false;
          if (this.acceptOp('...')) { varargs = true; type.dims++; }
          const tok = this.t;
          const name = this.expectIdent('Parametername');
          while (this.isOp('[')) { this.next(); this.expectOp(']'); type.dims++; }
          params.push({ type, name, varargs, line: tok.line, col: tok.col });
        } while (this.acceptOp(','));
      }
      this.expectOp(')', "')' nach der Parameterliste");
      return params;
    }

    // ---------- types ----------
    parseQualifiedName() {
      let name = this.expectIdent();
      while (this.isOp('.') && this.peek().type === 'ident') { this.next(); name += '.' + this.next().value; }
      return name;
    }
    parseType() {
      const tok = this.t;
      let name, args = [];
      if (this.t.type === 'keyword' && PRIMITIVES.has(this.t.value)) name = this.next().value;
      else if (this.t.type === 'ident' && this.t.value === 'var' && this.peek().type === 'ident') { this.next(); return { kind: 'type', name: 'var', args: [], dims: 0, line: tok.line, col: tok.col }; }
      else if (this.t.type === 'ident') {
        name = this.next().value;
        if (this.isOp('<')) args = this.parseTypeArgs();
        while (this.isOp('.') && this.peek().type === 'ident') { this.next(); name += '.' + this.next().value; if (this.isOp('<')) args = this.parseTypeArgs(); }
      } else if (this.isOp('?')) { this.next(); if (this.acceptKw('extends') || this.acceptKw('super')) return this.parseType(); return { kind: 'type', name: 'Object', args: [], dims: 0, line: tok.line, col: tok.col }; }
      else this.err('Typ erwartet, aber ' + this.describe() + ' gefunden');
      let dims = 0;
      while (this.isOp('[') && this.peek().value === ']') { this.next(); this.next(); dims++; }
      // strip common package prefixes
      const full = name; name = name.replace(WG.PKG_PREFIX_RE, '');
      return { kind: 'type', name, args, dims, line: tok.line, col: tok.col, qualified: full !== name || undefined };
    }
    parseTypeArgs() {
      this.expectOp('<');
      const args = [];
      if (this.isOp('>')) { this.next(); return args; } // diamond
      do { args.push(this.parseType()); } while (this.acceptOp(','));
      this.closeAngle();
      return args;
    }
    closeAngle() {
      // handle >> and >>> tokens closing nested generics
      const t = this.t;
      if (t.type === 'op' && t.value === '>') { this.next(); return; }
      if (t.type === 'op' && (t.value === '>>' || t.value === '>>>' || t.value === '>=' || t.value === '>>=')) {
        t.value = t.value.slice(1); t.col++; return;
      }
      this.err("'>' erwartet, aber " + this.describe() + ' gefunden');
    }

    // Try to parse a type without consuming on failure (for cast / local var decl disambiguation)
    tryParseType() {
      const save = this.p;
      const saved = this.toks.slice(save, save + 64).map(t => t.value); // for closeAngle mutation restore
      try { const ty = this.parseType(); return ty; }
      catch (e) { if (!(e instanceof JavaSyntaxError)) throw e; this.p = save; for (let i = 0; i < saved.length; i++) this.toks[save + i].value = saved[i]; return null; }
    }

    // ---------- statements ----------
    parseBlock() {
      const start = this.expectOp('{', "'{'");
      const stmts = [];
      while (!this.isOp('}')) {
        if (this.is('eof')) this.err("'}' erwartet, aber das Dateiende erreicht (Block ab Zeile " + start.line + ' nicht geschlossen)');
        stmts.push(this.parseBlockStatement());
      }
      const end = this.next();
      return { node: 'block', stmts, line: start.line, col: start.col, endLine: end.line };
    }

    isLocalVarDeclStart() {
      // modifiers/annotations
      if (this.isKw('final') || this.isOp('@')) return true;
      const t = this.t;
      if (t.type === 'keyword' && PRIMITIVES.has(t.value) && t.value !== 'void') return true;
      if (t.type !== 'ident') return false;
      if (t.value === 'var' && this.peek().type === 'ident') return true;
      // Type Name  |  Type<...> Name  |  Type[] Name | a.b.C Name
      const save = this.p;
      const saved = this.toks.slice(save, save + 64).map(x => x.value);
      let ok = false;
      try {
        this.parseType();
        ok = this.t.type === 'ident' && (this.peek().value === '=' || this.peek().value === ';' || this.peek().value === ',' || this.peek().value === '[' || this.peek().value === ':');
      } catch (e) { if (!(e instanceof JavaSyntaxError)) throw e; ok = false; }
      this.p = save; for (let i = 0; i < saved.length; i++) this.toks[save + i].value = saved[i];
      return ok;
    }

    parseBlockStatement() {
      if (this.isKw('class') || this.isKw('interface') || this.isKw('enum') || ((this.isKw('abstract') || this.isKw('final') || this.isKw('static')) && (this.peek().value === 'class'))) {
        const d = this.parseTypeDecl(); d.isLocal = true; return { node: 'localClass', decl: d, line: d.line };
      }
      if (this.isLocalVarDeclStart()) {
        const s = this.parseLocalVarDecl();
        this.expectOp(';', "';' nach der Variablendeklaration");
        return s;
      }
      return this.parseStatement();
    }

    parseLocalVarDecl(noInit) {
      const start = this.t;
      const mods = this.parseModifiers();
      const type = this.parseType();
      const declarators = [];
      for (;;) {
        const tok = this.t;
        const name = this.expectIdent('Variablenname');
        let dims = 0; while (this.isOp('[')) { this.next(); this.expectOp(']'); dims++; }
        let init = null;
        if (this.acceptOp('=')) init = this.isOp('{') ? this.parseArrayInit() : this.parseExpression();
        declarators.push({ name, dims, init, line: tok.line, col: tok.col });
        if (!noInit && this.acceptOp(',')) continue;
        break;
      }
      return { node: 'localVar', modifiers: mods, type, declarators, line: start.line, col: start.col };
    }

    parseStatement() {
      const t = this.t;
      if (t.type === 'op') {
        if (t.value === '{') return this.parseBlock();
        if (t.value === ';') { this.next(); return { node: 'empty', line: t.line }; }
      }
      if (t.type === 'keyword') {
        switch (t.value) {
          case 'if': {
            this.next(); this.expectOp('(', "'(' nach 'if'");
            const cond = this.parseExpression(); this.expectOp(')', "')' nach der Bedingung");
            const then = this.parseStatement();
            let els = null; if (this.acceptKw('else')) els = this.parseStatement();
            return { node: 'if', cond, then, else: els, line: t.line, col: t.col };
          }
          case 'while': {
            this.next(); this.expectOp('(', "'(' nach 'while'");
            const cond = this.parseExpression(); this.expectOp(')', "')' nach der Bedingung");
            const body = this.parseStatement();
            return { node: 'while', cond, body, line: t.line, col: t.col };
          }
          case 'do': {
            this.next(); const body = this.parseStatement(); this.expectKw('while'); this.expectOp('(');
            const cond = this.parseExpression(); this.expectOp(')'); this.expectOp(';');
            return { node: 'doWhile', cond, body, line: t.line, col: t.col };
          }
          case 'for': {
            this.next(); this.expectOp('(', "'(' nach 'for'");
            // for-each?
            if (this.isLocalVarDeclStart()) {
              const save = this.p;
              const mods = this.parseModifiers(); const type = this.parseType(); const nameTok = this.t; const name = this.expectIdent('Variablenname');
              if (this.acceptOp(':')) {
                const iter = this.parseExpression(); this.expectOp(')');
                const body = this.parseStatement();
                return { node: 'forEach', varType: type, name, iterable: iter, body, line: t.line, col: t.col, varLine: nameTok.line, varCol: nameTok.col };
              }
              this.p = save;
            }
            const init = [];
            if (!this.isOp(';')) {
              if (this.isLocalVarDeclStart()) init.push(this.parseLocalVarDecl());
              else { do { init.push({ node: 'exprStmt', expr: this.parseExpression(), line: this.t.line }); } while (this.acceptOp(',')); }
            }
            this.expectOp(';', "';' in der for-Schleife");
            const cond = this.isOp(';') ? null : this.parseExpression();
            this.expectOp(';', "';' in der for-Schleife");
            const update = [];
            if (!this.isOp(')')) { do { const e = this.parseExpression(); update.push({ node: 'exprStmt', expr: e, line: e.line }); } while (this.acceptOp(',')); }
            this.expectOp(')', "')' nach dem for-Kopf");
            const body = this.parseStatement();
            return { node: 'for', init, cond, update, body, line: t.line, col: t.col };
          }
          case 'return': {
            this.next(); let expr = null;
            if (!this.isOp(';')) expr = this.parseExpression();
            this.expectOp(';', "';' nach 'return'");
            return { node: 'return', expr, line: t.line, col: t.col };
          }
          case 'break': { this.next(); let label = null; if (this.t.type === 'ident') label = this.next().value; this.expectOp(';'); return { node: 'break', label, line: t.line, col: t.col }; }
          case 'continue': { this.next(); let label = null; if (this.t.type === 'ident') label = this.next().value; this.expectOp(';'); return { node: 'continue', label, line: t.line, col: t.col }; }
          case 'throw': { this.next(); const expr = this.parseExpression(); this.expectOp(';'); return { node: 'throw', expr, line: t.line, col: t.col }; }
          case 'try': return this.parseTry();
          case 'switch': return this.parseSwitch(false);
          case 'synchronized': { this.next(); this.expectOp('('); const lock = this.parseExpression(); this.expectOp(')'); const blk = this.parseBlock(); blk.sync = lock; return blk; } // Block mit Monitor (nur im Thread-Modus wirksam)
          case 'assert': { this.next(); const cond = this.parseExpression(); let msg = null; if (this.acceptOp(':')) msg = this.parseExpression(); this.expectOp(';'); return { node: 'assert', cond, msg, line: t.line }; }
          case 'else': this.err("'else' ohne zugehöriges 'if'");
          case 'case': case 'default': this.err(`'${t.value}' außerhalb eines switch-Blocks`);
          case 'catch': this.err("'catch' ohne zugehöriges 'try'");
          case 'finally': this.err("'finally' ohne zugehöriges 'try'");
          case 'int': case 'double': case 'boolean': case 'char': case 'long': case 'float': case 'short': case 'byte': {
            // declaration where a statement is expected, e.g. missing name
            const s = this.parseLocalVarDecl(); this.expectOp(';'); return s;
          }
        }
      }
      // labeled statement
      if (t.type === 'ident' && this.peek().value === ':' ) {
        this.next(); this.next(); const stmt = this.parseStatement(); return { node: 'labeled', label: t.value, stmt, line: t.line };
      }
      const expr = this.parseExpression();
      if (!this.isOp(';')) {
        if (this.t.type === 'ident' && expr.node === 'name') this.err(`Unbekannter Typ oder Tippfehler: '${expr.name}' – oder fehlt ein ';' am Ende der vorherigen Anweisung?`);
        this.err("';' erwartet, aber " + this.describe() + ' gefunden');
      }
      this.next();
      if (!['assign', 'methodCall', 'new', 'unary', 'postfix', 'lambda', 'ctorCall', 'switchExpr'].includes(expr.node) || (expr.node === 'unary' && !['++', '--'].includes(expr.op))) {
        throw new JavaSyntaxError('Dies ist keine Anweisung (ein Ausdruck ohne Wirkung)', expr.line, expr.col, this.file);
      }
      return { node: 'exprStmt', expr, line: t.line, col: t.col };
    }

    parseTry() {
      const t = this.next();
      let resources = [];
      if (this.acceptOp('(')) {
        do { if (this.isOp(')')) break; resources.push(this.isLocalVarDeclStart() ? this.parseLocalVarDecl(true) : { node: 'exprStmt', expr: this.parseExpression() }); } while (this.acceptOp(';'));
        this.expectOp(')');
      }
      const block = this.parseBlock();
      const catches = [];
      while (this.isKw('catch')) {
        const ct = this.next(); this.expectOp('(');
        this.parseModifiers();
        const types = [this.parseType()];
        while (this.acceptOp('|')) types.push(this.parseType());
        const name = this.expectIdent('Name der Ausnahmevariable');
        this.expectOp(')');
        const body = this.parseBlock();
        catches.push({ types, name, body, line: ct.line, col: ct.col });
      }
      let fin = null;
      if (this.acceptKw('finally')) fin = this.parseBlock();
      if (!catches.length && !fin && !resources.length) this.err("'catch' oder 'finally' erwartet nach dem try-Block");
      return { node: 'try', resources, block, catches, finally: fin, line: t.line, col: t.col };
    }

    parseSwitch(isExpr) {
      const t = this.next(); this.expectOp('(', "'(' nach 'switch'");
      const expr = this.parseExpression(); this.expectOp(')');
      this.expectOp('{', "'{' nach switch(...)");
      const cases = [];
      let arrow = null;
      while (!this.isOp('}')) {
        if (this.is('eof')) this.err("'}' erwartet (switch nicht geschlossen)");
        const ct = this.t;
        let labels = null;
        if (this.acceptKw('default')) { labels = null; }
        else if (this.acceptKw('case')) {
          labels = [];
          do {
            if (this.isKw('default')) { this.next(); labels = null; break; }
            labels.push(this.parseTernary());
          } while (this.acceptOp(','));
        } else this.err("'case' oder 'default' erwartet, aber " + this.describe() + ' gefunden');
        let isArrow;
        if (this.acceptOp('->')) isArrow = true; else { this.expectOp(':', "':' nach 'case ...'"); isArrow = false; }
        if (arrow === null) arrow = isArrow; else if (arrow !== isArrow) this.err("Im switch dürfen ':' und '->' nicht gemischt werden");
        const body = [];
        if (isArrow) {
          if (this.isOp('{')) body.push(this.parseBlock());
          else if (this.isKw('throw')) body.push(this.parseStatement());
          else { const e = this.parseExpression(); this.expectOp(';'); body.push(isExpr ? { node: 'yield', expr: e, line: e.line } : { node: 'exprStmt', expr: e, line: e.line }); }
        } else {
          while (!this.isKw('case') && !this.isKw('default') && !this.isOp('}')) {
            if (this.t.type === 'ident' && this.t.value === 'yield' && isExpr) { this.next(); const e = this.parseExpression(); this.expectOp(';'); body.push({ node: 'yield', expr: e, line: e.line }); continue; }
            body.push(this.parseBlockStatement());
          }
        }
        cases.push({ labels, body, arrow: isArrow, line: ct.line, col: ct.col });
      }
      this.next();
      return { node: isExpr ? 'switchExpr' : 'switch', expr, cases, arrow: !!arrow, line: t.line, col: t.col };
    }

    parseArrayInit() {
      const t = this.expectOp('{');
      const elements = [];
      while (!this.isOp('}')) {
        elements.push(this.isOp('{') ? this.parseArrayInit() : this.parseExpression());
        if (!this.acceptOp(',')) break;
      }
      this.expectOp('}', "'}' am Ende des Array-Initialisierers");
      return { node: 'arrayInit', elements, line: t.line, col: t.col };
    }

    // ---------- expressions ----------
    parseExpression() {
      const t = this.t;
      // lambda: ident -> | (params) ->
      if (t.type === 'ident' && this.peek().value === '->') { this.next(); this.next(); return this.finishLambda([{ name: t.value, type: null }], t); }
      if (this.isOp('(') && this.looksLikeLambda()) {
        this.next();
        const params = [];
        if (!this.isOp(')')) {
          do {
            this.parseModifiers();
            if (this.t.type === 'ident' && (this.peek().value === ',' || this.peek().value === ')')) params.push({ name: this.next().value, type: null });
            else { const type = this.parseType(); params.push({ type, name: this.expectIdent() }); }
          } while (this.acceptOp(','));
        }
        this.expectOp(')'); this.expectOp('->');
        return this.finishLambda(params, t);
      }
      const left = this.parseTernary();
      if (this.t.type === 'op' && ASSIGN_OPS.has(this.t.value)) {
        const opTok = this.next();
        if (!['name', 'fieldAccess', 'index'].includes(left.node)) throw new JavaSyntaxError('Links von \'' + opTok.value + '\' muss eine Variable stehen', left.line, left.col, this.file);
        const value = this.isOp('{') && opTok.value === '=' ? this.parseArrayInit() : this.parseExpression();
        return { node: 'assign', op: opTok.value, target: left, value, line: left.line, col: left.col };
      }
      return left;
    }
    looksLikeLambda() {
      // scan to matching ')' and check for '->'
      let depth = 0, i = this.p;
      for (; i < this.toks.length; i++) {
        const v = this.toks[i];
        if (v.type === 'op' && v.value === '(') depth++;
        else if (v.type === 'op' && v.value === ')') { depth--; if (depth === 0) break; }
        else if (v.type === 'eof') return false;
      }
      const after = this.toks[i + 1];
      return after && after.type === 'op' && after.value === '->';
    }
    finishLambda(params, t) {
      let body;
      if (this.isOp('{')) body = this.parseBlock(); else body = this.parseExpression();
      return { node: 'lambda', params, body, line: t.line, col: t.col };
    }

    parseTernary() {
      const cond = this.parseBinary(0);
      if (this.acceptOp('?')) {
        const then = this.isOp('(') && this.looksLikeLambda() ? this.parseExpression() : this.parseTernary();
        this.expectOp(':', "':' im Bedingungsoperator ?:");
        const els = this.parseTernaryOrLambda();
        return { node: 'cond', cond, then, else: els, line: cond.line, col: cond.col };
      }
      return cond;
    }
    parseTernaryOrLambda() {
      if ((this.t.type === 'ident' && this.peek().value === '->') || (this.isOp('(') && this.looksLikeLambda())) return this.parseExpression();
      return this.parseTernary();
    }

    static get BIN_PREC() {
      return {
        '||': 1, '&&': 2, '|': 3, '^': 4, '&': 5, '==': 6, '!=': 6,
        '<': 7, '>': 7, '<=': 7, '>=': 7, 'instanceof': 7,
        '<<': 8, '>>': 8, '>>>': 8, '+': 9, '-': 9, '*': 10, '/': 10, '%': 10
      };
    }
    parseBinary(minPrec) {
      let left = this.parseUnary();
      for (;;) {
        const t = this.t;
        let op = null;
        if (t.type === 'op' && Parser.BIN_PREC[t.value] !== undefined) op = t.value;
        else if (t.type === 'keyword' && t.value === 'instanceof') op = 'instanceof';
        if (!op) break;
        const prec = Parser.BIN_PREC[op];
        if (prec < minPrec) break;
        this.next();
        if (op === 'instanceof') {
          const isFinal = !!this.acceptKw('final');
          const type = this.parseType();
          let binding = null;
          if (this.t.type === 'ident') binding = this.next().value;
          left = { node: 'instanceof', expr: left, type, binding, line: left.line, col: left.col };
          continue;
        }
        const right = this.parseBinary(prec + 1);
        left = { node: 'binary', op, left, right, line: left.line, col: left.col, opLine: t.line, opCol: t.col };
      }
      return left;
    }

    parseUnary() {
      const t = this.t;
      if (t.type === 'op') {
        if (t.value === '+' || t.value === '-' || t.value === '!' || t.value === '~') {
          this.next(); const expr = this.parseUnary();
          if (t.value === '-' && expr.node === 'literal' && (expr.litType === 'int' || expr.litType === 'long' || expr.litType === 'double' || expr.litType === 'float') && !expr.negated) {
            return { ...expr, value: expr.litType === 'int' ? ((-expr.value) | 0) : -expr.value, negated: true, line: t.line, col: t.col };
          }
          return { node: 'unary', op: t.value, expr, line: t.line, col: t.col };
        }
        if (t.value === '++' || t.value === '--') { this.next(); const expr = this.parseUnary(); return { node: 'unary', op: t.value, expr, line: t.line, col: t.col }; }
        if (t.value === '(') {
          // cast?
          const cast = this.tryParseCast();
          if (cast) return cast;
        }
      }
      return this.parsePostfix(this.parsePrimary());
    }

    tryParseCast() {
      const save = this.p;
      const open = this.next(); // (
      const t = this.t;
      let isCast = false;
      if (t.type === 'keyword' && PRIMITIVES.has(t.value)) {
        const type = this.parseType();
        if (this.isOp(')')) { this.next(); const expr = this.parseUnary(); return { node: 'cast', type, expr, line: open.line, col: open.col }; }
        this.p = save; return null;
      }
      if (t.type === 'ident') {
        const saved = this.toks.slice(this.p, this.p + 64).map(x => x.value);
        let type = null;
        try { type = this.parseType(); } catch (e) { if (!(e instanceof JavaSyntaxError)) throw e; }
        if (type && this.isOp(')')) {
          const after = this.peek();
          // what may follow a cast: an operand start
          if (after.type === 'ident' || after.type === 'string' || after.type === 'number' || after.type === 'char' ||
              (after.type === 'keyword' && ['this', 'super', 'new', 'true', 'false', 'null'].includes(after.value)) ||
              (after.type === 'op' && (after.value === '(' || after.value === '!' || after.value === '~'))) {
            isCast = true;
          }
          if (isCast) { this.next(); const expr = this.parseUnary(); return { node: 'cast', type, expr, line: open.line, col: open.col }; }
        }
        this.p = save; for (let i = 0; i < saved.length; i++) this.toks[save + 1 + i].value = saved[i];
        return null;
      }
      this.p = save; return null;
    }

    parseArgs() {
      this.expectOp('(');
      const args = [];
      if (!this.isOp(')')) { do { args.push(this.parseExpression()); } while (this.acceptOp(',')); }
      this.expectOp(')', "')' am Ende der Argumentliste");
      return args;
    }

    parsePrimary() {
      const t = this.t;
      switch (t.type) {
        case 'number': this.next(); return { node: 'literal', litType: t.kind, value: t.value, line: t.line, col: t.col };
        case 'string': this.next(); return { node: 'literal', litType: 'String', value: t.value, line: t.line, col: t.col };
        case 'char': this.next(); return { node: 'literal', litType: 'char', value: t.value, line: t.line, col: t.col };
        case 'ident': {
          this.next();
          if (this.isOp('(')) { const args = this.parseArgs(); return { node: 'methodCall', target: null, name: t.value, args, line: t.line, col: t.col }; }
          return { node: 'name', name: t.value, line: t.line, col: t.col };
        }
        case 'keyword':
          switch (t.value) {
            case 'true': case 'false': this.next(); return { node: 'literal', litType: 'boolean', value: t.value === 'true', line: t.line, col: t.col };
            case 'null': this.next(); return { node: 'literal', litType: 'null', value: null, line: t.line, col: t.col };
            case 'this':
              this.next();
              if (this.isOp('(')) { const args = this.parseArgs(); return { node: 'ctorCall', kind: 'this', args, line: t.line, col: t.col }; }
              return { node: 'this', line: t.line, col: t.col };
            case 'super': {
              this.next();
              if (this.isOp('(')) { const args = this.parseArgs(); return { node: 'ctorCall', kind: 'super', args, line: t.line, col: t.col }; }
              if (this.acceptOp('::')) { const name = this.expectIdent(); return { node: 'methodRef', target: { node: 'super', line: t.line, col: t.col }, name, line: t.line, col: t.col }; }
              this.expectOp('.', "'.' nach 'super'");
              const nameTok = this.t; const name = this.expectIdent();
              if (this.isOp('(')) { const args = this.parseArgs(); return { node: 'methodCall', target: { node: 'super', line: t.line, col: t.col }, name, args, line: t.line, col: t.col }; }
              return { node: 'fieldAccess', target: { node: 'super', line: t.line, col: t.col }, name, line: nameTok.line, col: nameTok.col };
            }
            case 'new': return this.parseNew();
            case 'switch': return this.parseSwitch(true);
            case 'int': case 'double': case 'boolean': case 'char': case 'long': case 'float': case 'short': case 'byte': case 'void': {
              // int.class or int[]::new
              const type = this.parseType();
              if (this.acceptOp('.')) { this.expectKw('class'); return { node: 'classLit', type, line: t.line, col: t.col }; }
              this.err('Unerwarteter Typ an dieser Stelle');
            }
          }
          break;
        case 'op':
          if (t.value === '(') {
            this.next(); const expr = this.parseExpression(); this.expectOp(')', "')' erwartet");
            return { node: 'paren', expr, line: t.line, col: t.col };
          }
          break;
      }
      if (t.type === 'eof') this.err('Ausdruck erwartet, aber das Dateiende erreicht');
      if (t.type === 'keyword') this.err(`Ausdruck erwartet, aber Schlüsselwort '${t.value}' gefunden`);
      this.err('Ausdruck erwartet, aber ' + this.describe() + ' gefunden');
    }

    parseNew() {
      const t = this.next(); // new
      const typeTok = this.t;
      let name;
      if (typeTok.type === 'keyword' && PRIMITIVES.has(typeTok.value)) name = this.next().value;
      else { name = this.expectIdent('Klassenname nach \'new\''); while (this.isOp('.') && this.peek().type === 'ident') { this.next(); name += '.' + this.next().value; } }
      const full = name; name = name.replace(WG.PKG_PREFIX_RE, '');
      let args = [];
      if (this.isOp('<')) args = this.parseTypeArgs();
      const type = { kind: 'type', name, args, dims: 0, line: typeTok.line, col: typeTok.col, qualified: full !== name || undefined };
      if (this.isOp('[')) {
        const dims = [];
        let extra = 0;
        while (this.isOp('[')) {
          this.next();
          if (this.isOp(']')) { this.next(); extra++; continue; }
          if (extra) this.err('Nach [] darf keine Dimension mit Größe mehr folgen');
          dims.push(this.parseExpression()); this.expectOp(']');
        }
        let init = null;
        if (this.isOp('{')) { if (dims.length) this.err('Array-Initialisierer darf nicht mit Größenangabe kombiniert werden'); init = this.parseArrayInit(); }
        else if (!dims.length) this.err('Array-Größe fehlt, z. B. new int[10]');
        return { node: 'newArray', elemType: type, dims, extraDims: extra, init, line: t.line, col: t.col };
      }
      if (!this.isOp('(')) this.err("'(' nach 'new " + name + "' erwartet (Argumente des Konstruktors)");
      const cargs = this.parseArgs();
      let body = null;
      if (this.isOp('{')) {
        const anon = { node: 'class', kind: 'class', name: '', modifiers: new Set(), members: [], enumConstants: [], interfaces: [], superclass: type, line: t.line, col: t.col, isAnonymous: true };
        this.parseClassBody(anon); body = anon;
      }
      return { node: 'new', type, args: cargs, body, line: t.line, col: t.col };
    }

    parsePostfix(expr) {
      for (;;) {
        const t = this.t;
        if (t.type !== 'op') break;
        if (t.value === '.') {
          this.next();
          if (this.acceptKw('class')) { expr = { node: 'classLit', type: this.nameToType(expr), line: expr.line, col: expr.col }; continue; }
          if (this.acceptKw('this')) { expr = { node: 'this', qualifier: expr, line: expr.line, col: expr.col }; continue; }
          if (this.isKw('new')) { const n = this.parseNew(); n.outer = expr; expr = n; continue; }
          if (this.isOp('<')) { this.parseTypeArgs(); }
          const nameTok = this.t;
          const name = this.expectIdent('Name nach \'.\'');
          if (this.isOp('(')) { const args = this.parseArgs(); expr = { node: 'methodCall', target: expr, name, args, line: nameTok.line, col: nameTok.col }; }
          else expr = { node: 'fieldAccess', target: expr, name, line: nameTok.line, col: nameTok.col };
          continue;
        }
        if (t.value === '[') {
          // array type for class literal / method ref: Foo[].class
          if (this.peek().value === ']') {
            const type = this.nameToType(expr);
            while (this.isOp('[') && this.peek().value === ']') { this.next(); this.next(); type.dims++; }
            if (this.acceptOp('.')) { this.expectKw('class'); expr = { node: 'classLit', type, line: expr.line, col: expr.col }; continue; }
            if (this.acceptOp('::')) { this.expectKw('new'); expr = { node: 'methodRef', type, name: 'new', line: expr.line, col: expr.col }; continue; }
            this.err("Unerwartetes '[]'");
          }
          this.next(); const index = this.parseExpression(); this.expectOp(']', "']' erwartet");
          expr = { node: 'index', target: expr, index, line: expr.line, col: expr.col };
          continue;
        }
        if (t.value === '++' || t.value === '--') { this.next(); expr = { node: 'postfix', op: t.value, expr, line: expr.line, col: expr.col }; continue; }
        if (t.value === '::') {
          this.next();
          const name = this.isKw('new') ? (this.next(), 'new') : this.expectIdent();
          expr = { node: 'methodRef', target: expr, name, line: expr.line, col: expr.col };
          continue;
        }
        if (t.value === '<' && expr.node === 'name' && /^[A-Z]/.test(expr.name)) {
          // possible generic type in expression context: Foo<Bar>.class or method ref; try
          const save = this.p; const saved = this.toks.slice(save, save + 64).map(x => x.value);
          try { const args = this.parseTypeArgs(); if (this.isOp('::') || (this.isOp('.') && this.peek().value === 'class')) { expr = { node: 'name', name: expr.name, typeArgs: args, line: expr.line, col: expr.col }; continue; } } catch (e) { if (!(e instanceof JavaSyntaxError)) throw e; }
          this.p = save; for (let i = 0; i < saved.length; i++) this.toks[save + i].value = saved[i];
        }
        break;
      }
      return expr;
    }

    nameToType(expr) {
      let name = '';
      let e = expr;
      const parts = [];
      while (e) {
        if (e.node === 'name') { parts.unshift(e.name); break; }
        if (e.node === 'fieldAccess') { parts.unshift(e.name); e = e.target; continue; }
        this.err('Typname erwartet');
      }
      name = parts.join('.').replace(/^(java\.lang\.|java\.util\.|greenfoot\.)/, '');
      return { kind: 'type', name, args: expr.typeArgs || [], dims: 0, line: expr.line, col: expr.col };
    }
  }

  // bekannte Paketpräfixe werden entfernt (W9K Worlds kennt keine Pakete)
  WG.PKG_PREFIX_RE = /^(java\.lang\.|java\.util\.|java\.util\.function\.|java\.util\.stream\.|greenfoot\.|java\.awt\.event\.|java\.awt\.geom\.|java\.awt\.image\.|java\.awt\.|javax\.swing\.event\.|javax\.swing\.border\.|javax\.swing\.text\.|javax\.swing\.|java\.io\.)/;
  WG.parseJava = function (src, file) {
    const toks = WG.lex(src, file);
    const p = new Parser(toks, file);
    return p.parseCompilationUnit();
  };
  WG.PRIMITIVE_TYPES = PRIMITIVES;
})();
