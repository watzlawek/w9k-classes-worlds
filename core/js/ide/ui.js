/* W9K Worlds – UI-Hilfen: Kontextmenüs, Dialoge, DOM-Helfer */
(function () {
  'use strict';
  window.WG = window.WG || {};
  const ui = WG.ui = {};

  ui.h = function (tag, attrs, ...children) {
    const el = document.createElement(tag);
    if (attrs) for (const [k, v] of Object.entries(attrs)) {
      if (k === 'class') el.className = v;
      else if (k === 'style' && typeof v === 'object') Object.assign(el.style, v);
      else if (k.startsWith('on') && typeof v === 'function') el.addEventListener(k.slice(2).toLowerCase(), v);
      else if (k === 'html') el.innerHTML = v;
      else if (v !== null && v !== undefined && v !== false) el.setAttribute(k, v === true ? '' : v);
    }
    for (const c of children.flat()) { if (c === null || c === undefined || c === false) continue; el.appendChild(typeof c === 'string' || typeof c === 'number' ? document.createTextNode(String(c)) : c); }
    return el;
  };
  const h = ui.h;
  ui.$ = (sel, root) => (root || document).querySelector(sel);
  ui.esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

  // ---------- Darstellung: hell (Standard) / dunkel ----------
  ui.theme = {
    get() { return document.documentElement.classList.contains('dark') ? 'dark' : 'light'; },
    set(t) { const dark = t === 'dark'; document.documentElement.classList.toggle('dark', dark); try { localStorage.setItem('wg.theme', dark ? 'dark' : 'light'); } catch (e) { } document.dispatchEvent(new CustomEvent('wg-theme', { detail: dark ? 'dark' : 'light' })); },
    toggle() { this.set(this.get() === 'dark' ? 'light' : 'dark'); },
  };

  // ---------- context / dropdown menu ----------
  // Untermenüs sind eigene, fest positionierte Menüs direkt im <body> (nicht im Elternmenü verschachtelt): ein hohes,
  // scrollbares Hauptmenü (overflow: auto) würde ein darin liegendes Untermenü sonst abschneiden.
  let menus = []; // offene Menüs, [0] = Hauptmenü, danach Untermenü-Ebenen
  ui.closeMenu = function () { for (const m of menus) m.remove(); menus = []; };
  const closeFrom = level => { for (const m of menus.splice(level)) m.remove(); };
  // pointerdown statt mousedown: schließt auch bei Touch (iPad) zuverlässig, bevor synthetische Maus-Events kommen
  document.addEventListener(window.PointerEvent ? 'pointerdown' : 'mousedown', e => { if (menus.length && !menus.some(m => m.contains(e.target))) ui.closeMenu(); }, true);
  const noHover = window.matchMedia && window.matchMedia('(hover: none)').matches; // Touch-Gerät ohne Maus
  document.addEventListener('keydown', e => { if (e.key === 'Escape') { ui.closeMenu(); } });
  // Browser-Kontextmenü unterdrücken, wenn der Rechtsklick auf ein eigenes Menü trifft (das Menü wird schon bei pointerdown
  // geöffnet; ein hohes Menü wird nach oben verschoben und liegt dann unter dem Zeiger) sowie auf IDE-Flächen mit eigenen Menüs
  document.addEventListener('contextmenu', e => { if (e.target.closest && e.target.closest('.wg-menu, .wg-world, .wg-world-overlay, .wg-worldwrap, .bj-diagram-svg, .bj-obj, .bj-bench-strip, .wg-class, .awt-frame')) e.preventDefault(); });
  window.addEventListener('blur', ui.closeMenu);
  window.addEventListener('resize', ui.closeMenu);
  /** Menü im sichtbaren Bereich platzieren; (x, y) = gewünschte linke obere Ecke, altX = linke Kante, falls rechts kein Platz ist */
  const place = (menu, x, y, altX) => {
    const mr = menu.getBoundingClientRect(), W = window.innerWidth, H = window.innerHeight;
    if (x + mr.width > W - 4) x = altX !== undefined && altX - mr.width >= 4 ? altX - mr.width : Math.max(4, W - mr.width - 4);
    if (y + mr.height > H - 4) y = Math.max(4, H - mr.height - 4);
    menu.style.left = x + 'px'; menu.style.top = y + 'px';
  };
  /** items: [{label, action, disabled, icon, hint, sub:[...]}, '-' (separator), {header:'...'}] */
  ui.showMenu = function (items, x, y, anchorEl) {
    ui.closeMenu();
    const build = (list, level) => {
      const menu = h('div', { class: 'wg-menu' + (level ? ' wg-submenu' : ''), role: 'menu' });
      for (const it of list) {
        if (it === '-') { menu.appendChild(h('div', { class: 'wg-menu-sep' })); continue; }
        if (it.header) { menu.appendChild(h('div', { class: 'wg-menu-header' }, it.header)); continue; }
        const row = h('div', { class: 'wg-menu-item' + (it.disabled ? ' disabled' : '') + (it.sub ? ' has-sub' : ''), role: 'menuitem' },
          it.icon ? h('span', { class: 'wg-menu-icon' }, it.icon) : null,
          h('span', { class: 'wg-menu-label' }, it.label),
          it.hint ? h('span', { class: 'wg-menu-hint' }, it.hint) : null);
        if (it.sub) {
          const open = () => {
            if (row.classList.contains('open') && menus[level + 1]) return;
            closeFrom(level + 1);
            for (const r of menu.querySelectorAll('.wg-menu-item.open')) r.classList.remove('open');
            const sub = build(it.sub, level + 1);
            document.body.appendChild(sub); menus.push(sub); row.classList.add('open');
            const r = row.getBoundingClientRect();
            place(sub, r.right - 2, r.top - 5, r.left + 2);
          };
          const close = () => { closeFrom(level + 1); row.classList.remove('open'); };
          if (!noHover) row.addEventListener('mouseenter', open);
          // Touch: Untermenü per Tippen auf den Eintrag auf-/zuklappen (mit Maus öffnet ein Klick es ebenfalls)
          row.addEventListener('click', ev => { ev.stopPropagation(); if (noHover && row.classList.contains('open')) close(); else open(); });
        } else {
          // Maus über einem normalen Eintrag: Untermenüs tieferer Ebenen schließen
          if (!noHover) row.addEventListener('mouseenter', () => { if (menus.length > level + 1) { closeFrom(level + 1); for (const r of menu.querySelectorAll('.wg-menu-item.open')) r.classList.remove('open'); } });
          if (!it.disabled) row.addEventListener('click', ev => { ev.stopPropagation(); ui.closeMenu(); it.action && it.action(ev); });
        }
        menu.appendChild(row);
      }
      // Scrollt ein Menü, passt die Lage seines Untermenüs nicht mehr → schließen
      menu.addEventListener('scroll', () => { closeFrom(level + 1); for (const r of menu.querySelectorAll('.wg-menu-item.open')) r.classList.remove('open'); });
      return menu;
    };
    const menu = build(items, 0);
    document.body.appendChild(menu); menus = [menu];
    if (anchorEl) { const r = anchorEl.getBoundingClientRect(); x = r.left; y = r.bottom + 2; }
    place(menu, x, y);
    return menu;
  };

  // ---------- modal dialogs ----------
  ui.dialog = function (opts) {
    // opts: {title, body (el), buttons:[{label, primary, action(close), cancel}], width, onClose, ready(close, box)}
    return new Promise(resolve => {
      const overlay = h('div', { class: 'wg-overlay' });
      const close = (val) => { overlay.remove(); document.removeEventListener('keydown', onKey); opts.onClose && opts.onClose(val); resolve(val); };
      const box = h('div', { class: 'wg-dialog', style: opts.width ? { width: opts.width } : null, role: 'dialog', 'aria-modal': 'true' },
        h('div', { class: 'wg-dialog-title' }, opts.title || '', h('button', { class: 'wg-dialog-x', title: 'Schließen', onClick: () => close(null) }, '×')),
        h('div', { class: 'wg-dialog-body' }, opts.body),
        h('div', { class: 'wg-dialog-buttons' }, (opts.buttons || [{ label: 'OK', primary: true }]).map(b => h('button', { class: 'wg-btn' + (b.primary ? ' primary' : ''), onClick: async () => { if (b.action) { const r = await b.action(close); if (r === false) return; close(r === undefined ? b.label : r); } else close(b.cancel ? null : b.label); } }, b.label))));
      overlay.appendChild(box);
      const onKey = e => { if (e.key === 'Escape') { e.stopPropagation(); close(null); } else if (e.key === 'Enter' && !(e.target && (e.target.tagName === 'TEXTAREA' || e.target.classList.contains('CodeMirror-code') || e.target.closest('.CodeMirror')))) { const prim = (opts.buttons || []).find(b => b.primary); if (prim) { e.preventDefault(); box.querySelectorAll('.wg-dialog-buttons .primary')[0].click(); } } };
      document.addEventListener('keydown', onKey);
      document.body.appendChild(overlay);
      if (opts.ready) opts.ready(close, box); // Zugriff auf close() für Inhalte, die den Dialog selbst schließen
      const first = box.querySelector('input, select, textarea, button.primary');
      if (first) setTimeout(() => { first.focus(); if (first.select) first.select(); }, 0);
    });
  };
  ui.alert = (title, message) => ui.dialog({ title, body: h('div', { class: 'wg-msg' }, typeof message === 'string' ? message.split('\n').map(l => h('div', null, l)) : message), buttons: [{ label: 'OK', primary: true }] });
  ui.confirm = async (title, message, okLabel) => (await ui.dialog({ title, body: h('div', { class: 'wg-msg' }, message), buttons: [{ label: 'Abbrechen', cancel: true }, { label: okLabel || 'OK', primary: true }] })) !== null;
  ui.prompt = async (title, label, value, validate) => {
    const inp = h('input', { type: 'text', class: 'wg-input', value: value === undefined ? '' : value });
    const err = h('div', { class: 'wg-error-text' });
    const r = await ui.dialog({ title, body: h('div', null, h('label', { class: 'wg-label' }, label), inp, err), buttons: [{ label: 'Abbrechen', cancel: true }, { label: 'OK', primary: true, action: () => { if (validate) { const m = validate(inp.value); if (m) { err.textContent = m; return false; } } return inp.value; } }] });
    return r;
  };
  ui.download = function (blob, filename) { const a = h('a', { href: URL.createObjectURL(blob), download: filename }); document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000); };
  ui.pickFile = function (accept, multiple) {
    return new Promise(resolve => { const inp = h('input', { type: 'file', accept: accept || '', multiple: !!multiple, style: { display: 'none' } }); inp.addEventListener('change', () => { resolve(Array.from(inp.files)); inp.remove(); }); document.body.appendChild(inp); inp.click(); });
  };
  ui.readAsDataURL = f => new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(r.result); r.onerror = () => rej(r.error); r.readAsDataURL(f); });
  ui.readAsArrayBuffer = f => new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(r.result); r.onerror = () => rej(r.error); r.readAsArrayBuffer(f); });
  ui.toast = function (msg, kind) { const el = h('div', { class: 'wg-toast ' + (kind || '') }, msg); document.body.appendChild(el); setTimeout(() => el.classList.add('show'), 10); setTimeout(() => { el.classList.remove('show'); setTimeout(() => el.remove(), 300); }, 2600); };
})();
