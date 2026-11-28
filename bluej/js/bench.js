/* W9K Classes – Objektleiste (Object Bench) */
(function () {
  'use strict';
  const { h } = WG.ui;
  const ui = WG.ui, rt = WG.rt;

  class ObjectBench {
    constructor(container, app) {
      this.app = app; this.container = container;
      this.objects = []; // {name, obj, meta, el}
      this.el = h('div', { class: 'bj-bench' },
        h('div', { class: 'bj-bench-head' }, 'Objektleiste', h('span', { class: 'wg-spacer' }), this.hint = h('span', { class: 'bj-bench-hint' }, 'Rechtsklick auf eine Klasse → new … legt Objekte hier ab'), h('button', { class: 'wg-btn small', title: 'Alle Objekte entfernen', onClick: () => this.clear() }, 'Leeren')),
        this.strip = h('div', { class: 'bj-bench-strip' }));
      container.appendChild(this.el);
      this.strip.addEventListener('contextmenu', e => { if (e.target === this.strip) { e.preventDefault(); ui.showMenu([{ header: 'Objektleiste' }, { label: 'Alle Objekte entfernen', action: () => this.clear(), disabled: !this.objects.length }], e.clientX, e.clientY); } });
    }
    uniqueName(base) {
      base = base.charAt(0).toLowerCase() + base.slice(1);
      if (WG.JAVA_KEYWORDS.has(base)) base += 'Obj';
      let i = 1, name = base + i;
      while (this.objects.some(o => o.name === name)) name = base + (++i);
      return name;
    }
    validName(n, existing) {
      if (!/^[a-zA-Z_$][\w$]*$/.test(n)) return 'Ungültiger Name (Bezeichner wie in Java)';
      if (WG.JAVA_KEYWORDS.has(n)) return 'Das ist ein Java-Schlüsselwort';
      if (this.objects.some(o => o.name === n && o !== existing)) return 'Es gibt bereits ein Objekt mit diesem Namen';
      return null;
    }
    add(name, obj, meta) {
      const entry = { name, obj, meta };
      entry.el = this.renderObj(entry);
      this.objects.push(entry); this.strip.appendChild(entry.el);
      this.hint.style.display = 'none';
      entry.el.scrollIntoView({ inline: 'end', block: 'nearest' });
      this.flash(entry.el);
      return entry;
    }
    renderObj(entry) {
      const cls = rt.$className(entry.obj.constructor);
      const el = h('div', { class: 'bj-obj', 'data-name': entry.name, title: `${entry.name} : ${cls} – Klick/Rechtsklick: Methoden, Doppelklick: Inspizieren` },
        h('div', { class: 'bj-obj-name' }, entry.name), h('div', { class: 'bj-obj-cls' }, ': ' + cls));
      let clickTimer = null;
      el.addEventListener('click', e => { e.stopPropagation(); const x = e.clientX, y = e.clientY; clearTimeout(clickTimer); clickTimer = setTimeout(() => this.menu(entry, x, y), 230); });
      el.addEventListener('dblclick', e => { e.stopPropagation(); clearTimeout(clickTimer); ui.closeMenu(); this.app.inspect(entry.obj, entry.meta, `${entry.name} : ${cls}`); });
      el.addEventListener('contextmenu', e => { e.preventDefault(); e.stopPropagation(); clearTimeout(clickTimer); this.menu(entry, e.clientX, e.clientY); });
      return el;
    }
    flash(el) { el.classList.add('new'); setTimeout(() => el.classList.remove('new'), 900); }
    menu(entry, x, y) {
      const cls = rt.$className(entry.obj.constructor);
      const items = [{ header: `${entry.name} : ${cls}` }, ...this.app.methodMenuItems(entry.obj, entry.meta), '-',
        { label: 'Inspizieren', action: () => this.app.inspect(entry.obj, entry.meta, `${entry.name} : ${cls}`) },
        { label: 'Umbenennen…', action: async () => { const n = await ui.prompt('Objekt umbenennen', 'Name', entry.name, v => this.validName(v.trim(), entry)); if (n) { entry.name = n.trim(); entry.el.querySelector('.bj-obj-name').textContent = entry.name; entry.el.dataset.name = entry.name; } } },
        { label: 'Entfernen', action: () => this.remove(entry) }];
      ui.showMenu(items, x, y);
    }
    remove(entry) { const i = this.objects.indexOf(entry); if (i >= 0) this.objects.splice(i, 1); entry.el.remove(); if (!this.objects.length) this.hint.style.display = ''; }
    clear() { this.objects = []; this.strip.innerHTML = ''; this.hint.style.display = ''; }
    find(name) { return this.objects.find(o => o.name === name) || null; }
    nameOf(obj) { const e = this.objects.find(o => o.obj === obj); return e ? e.name : null; }
    highlight(obj) { for (const o of this.objects) o.el.classList.toggle('sel', o.obj === obj); }
  }
  WG.ObjectBench = ObjectBench;
})();
