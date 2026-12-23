'use strict';
// Notlar bölümünün küçük açılır menüleri ve simge (emoji) seçici.

const NOTE_ICONS = {
  page: NOTE_PAGE_ICON, folder: 'M3 6h7l2 2h9v12H3z', plus: 'M12 5v14M5 12h14', dots: 'M5 12h.01M12 12h.01M19 12h.01',
  chevron: 'm9 6 6 6-6 6', search: 'M11 4a7 7 0 1 0 0 14 7 7 0 0 0 0-14Zm5 12 4 4', trash: 'M4 6h16M9 6V3h6v3M6 6l1 15h10l1-15m-8 4v7m4-7v7',
  pin: 'M9 4h6l-1 6 3 3H7l3-3-1-6Zm3 9v7', panel: 'M4 5h16v14H4zM9 5v14', grip: 'M9 6h.01M15 6h.01M9 12h.01M15 12h.01M9 18h.01M15 18h.01',
  history: 'M12 8v4l3 2M4 12a8 8 0 1 0 2.5-5.8M4 5v4h4', move: 'M4 7h6l2 2h8v10H4zM10 14h6m-2-2 2 2-2 2', smile: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18ZM9 10h.01M15 10h.01M8.5 14.5a4.5 4.5 0 0 0 7 0',
  tag: 'M4 4h7l9 9-7 7-9-9V4Zm4 4h.01', pdf: 'M6 3h9l4 4v14H6zM14 3v5h5M9 13h6m-6 4h6', template: 'M4 4h16v6H4zM4 14h7v6H4zM15 14h5v6h-5z',
  edit: 'm4 20 4-1 11-11-3-3L5 16l-1 4Zm10-13 3 3', close: 'M6 6l12 12M18 6 6 18'
};
function noteGlyph(name, className = '') {
  const icon = navIcon(NOTE_ICONS[name] || name);
  icon.classList.add('note-glyph');
  if (className) icon.classList.add(className);
  return icon;
}
function glyphButton(name, label, callback, className = '') {
  const control = button('', callback, ('glyph-button ' + className).trim());
  control.append(noteGlyph(name));
  control.title = label;
  control.setAttribute('aria-label', label);
  return control;
}
let floating;
function closeFloating() {
  if (!floating) return;
  const { node, cleanup } = floating;
  floating = undefined;
  node.remove();
  cleanup();
}
// Verilen noktaya ya da öğeye yaslanan, ekrandan taşmayan küçük panel. Dışarı tıklayınca ve Esc ile kapanır.
function openFloating(anchor, build, { align = 'start' } = {}) {
  closeFloating();
  const node = el('div', 'float-panel');
  node.setAttribute('role', 'menu');
  build(node);
  document.body.append(node);
  const rect = anchor instanceof Element ? anchor.getBoundingClientRect() : { left: anchor.x, right: anchor.x, top: anchor.y, bottom: anchor.y };
  const box = node.getBoundingClientRect();
  const left = align === 'end' ? rect.right - box.width : rect.left;
  const below = rect.bottom + 6;
  node.style.setProperty('left', Math.max(8, Math.min(left, innerWidth - box.width - 8)) + 'px');
  node.style.setProperty('top', Math.max(8, below + box.height > innerHeight - 8 ? Math.max(8, rect.top - box.height - 6) : below) + 'px');
  const outside = event => { if (!node.contains(event.target)) closeFloating(); };
  const keys = event => {
    if (event.key === 'Escape') { event.preventDefault(); event.stopPropagation(); closeFloating(); return; }
    if (!['ArrowDown', 'ArrowUp'].includes(event.key)) return;
    const items = [...node.querySelectorAll('button:not(:disabled)')];
    if (!items.length) return;
    event.preventDefault();
    const index = items.indexOf(document.activeElement);
    items[(index + (event.key === 'ArrowDown' ? 1 : -1) + items.length) % items.length].focus();
  };
  const timer = setTimeout(() => document.addEventListener('mousedown', outside, true));
  document.addEventListener('keydown', keys, true);
  window.addEventListener('resize', closeFloating);
  floating = { node, cleanup: () => {
    clearTimeout(timer);
    document.removeEventListener('mousedown', outside, true);
    document.removeEventListener('keydown', keys, true);
    window.removeEventListener('resize', closeFloating);
  } };
  return node;
}
// items: [etiket, simge, işlem, { danger, hint, disabled }] ya da ayraç için null, bölüm adı için dizgi.
function openMenu(anchor, items, options) {
  return openFloating(anchor, node => {
    node.classList.add('float-menu');
    for (const item of items) {
      if (item === null) { node.append(el('hr')); continue; }
      if (typeof item === 'string') { node.append(el('p', 'float-caption', item)); continue; }
      const [label, icon, run, extra = {}] = item;
      const row = button('', () => { closeFloating(); return run(); }, 'float-item' + (extra.danger ? ' danger' : ''));
      row.setAttribute('role', 'menuitem');
      row.disabled = Boolean(extra.disabled);
      row.append(icon ? noteGlyph(icon) : el('span', 'note-glyph'), el('span', 'float-label', label));
      if (extra.hint) row.append(el('span', 'float-hint', extra.hint));
      node.append(row);
    }
  }, options);
}
// Sayfa değişince ya da uygulama kilitlenince açık menü kapanır.
new MutationObserver(closeFloating).observe(content, { childList: true });

const NOTE_EMOJI = [
  ['Sık kullanılan', '📄 📝 📒 📓 📚 📌 ⭐ 💡 ✅ 🎯 🗂️ 🗓️ 🔖 🧠 💬 ❓'],
  ['İş ve okul', '💼 📊 📈 🧾 🖥️ ⌨️ 🛠️ 🔬 🎓 🏫 ✏️ 📐 🧮 📎 📮 🗃️'],
  ['Para ve ev', '💰 💳 🏦 🪙 🛒 🏠 🔑 🧹 🍳 🧺 🚗 ✈️ 🧳 🎁 📦 🧯'],
  ['Yaşam', '❤️ 🌱 ☕ 🍎 🏃 🧘 🎵 🎬 🎮 📷 🌍 🌙 ☀️ 🔥 🌊 🍀'],
  ['İşaretler', '🚀 ⚡ 🔒 ⚠️ ⛔ ♻️ 🔔 🏁 🧩 🧭 🪄 🎨 🏆 🥇 🎉 🤝']
];
function pickEmoji(anchor, current, choose) {
  openFloating(anchor, node => {
    node.classList.add('emoji-panel');
    for (const [title, set] of NOTE_EMOJI) {
      node.append(el('p', 'float-caption', title));
      const grid = el('div', 'emoji-grid');
      for (const emoji of set.split(' ')) {
        const option = button(emoji, () => { closeFloating(); return choose(emoji); }, 'emoji-option');
        if (emoji === current) option.setAttribute('aria-pressed', 'true');
        grid.append(option);
      }
      node.append(grid);
    }
    if (current) node.append(button('Simgeyi kaldır', () => { closeFloating(); return choose(''); }, 'float-item danger emoji-clear'));
  });
}
