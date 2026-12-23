'use strict';
// Not sayfalarının blok düzenleyicisi: "/" menüsü, Markdown kısayolları, blok tutamacı, biçim çubuğu, tablo araçları, geri alma.

const NOTE_BLOCK_TYPES = [
  ['p', 'Metin', 'Düz yazı', 'metin yazi paragraf duz text', 'Aa', ''],
  ['h2', 'Başlık 1', 'Büyük bölüm başlığı', 'baslik buyuk h1 heading', 'H1', '#'],
  ['h3', 'Başlık 2', 'Orta boy başlık', 'baslik orta alt h2 heading', 'H2', '##'],
  ['h4', 'Başlık 3', 'Küçük başlık', 'baslik kucuk h3 heading', 'H3', '###'],
  ['ul', 'Madde listesi', 'Noktalı sade liste', 'madde liste nokta bullet', '•', '-'],
  ['ol', 'Numaralı liste', 'Sırayla numaralanan liste', 'numara sirali liste number', '1.', '1.'],
  ['check', 'Yapılacak listesi', 'İşaretlenebilen maddeler', 'yapilacak kontrol todo check gorev kutu', '☑', '[]'],
  ['toggle', 'Açılır blok', 'İçeriği açılıp kapanan başlık', 'acilir kapanir toggle gizle detay', '▸', '>>'],
  ['blockquote', 'Alıntı', 'Öne çıkan alıntı', 'alinti soz quote', '”', '>'],
  ['aside', 'Bilgi kutusu', 'Dikkat çeken renkli kutu', 'bilgi kutu not uyari callout', '!', ''],
  ['pre', 'Kod', 'Eş aralıklı kod bloğu', 'kod code program', '{ }', '```'],
  ['table', 'Tablo', 'Satır ve sütunlar', 'tablo satir sutun table', '▦', ''],
  ['image', 'Görsel', 'Bilgisayarından resim ekle', 'gorsel resim foto image', '▣', ''],
  ['hr', 'Ayırıcı', 'Bölümleri ayıran çizgi', 'ayirici cizgi bolum divider', '—', '---']
];
const NOTE_TURN_TYPES = ['p', 'h2', 'h3', 'h4', 'ul', 'ol', 'check', 'toggle', 'blockquote', 'aside', 'pre'];
const NOTE_SHORTCUTS = { '#': 'h2', '##': 'h3', '###': 'h4', '-': 'ul', '*': 'ul', '+': 'ul', '1.': 'ol', '1)': 'ol',
  '[]': 'check', '[ ]': 'check', '[x]': 'checked', '>': 'blockquote', '"': 'blockquote', '>>': 'toggle' };
const NOTE_IMAGE_TYPES = ['image/png', 'image/jpeg', 'image/gif', 'image/webp'];
const plainSearch = text => String(text).toLocaleLowerCase('tr-TR').replace(/[ıİ]/g, 'i').replace(/ş/g, 's').replace(/ğ/g, 'g')
  .replace(/ü/g, 'u').replace(/ö/g, 'o').replace(/ç/g, 'c');
document.execCommand('defaultParagraphSeparator', false, 'p');

function createNoteEditor({ body, images, onChange, onLeaveUp }) {
  const root = el('div', 'note-doc');
  const editor = el('div', 'note-canvas');
  editor.contentEditable = 'true';
  editor.spellcheck = false;
  editor.setAttribute('role', 'textbox');
  editor.setAttribute('aria-label', 'Sayfa içeriği');
  editor.setAttribute('aria-multiline', 'true');
  const handle = el('div', 'note-handle');
  handle.hidden = true;
  const dropLine = el('div', 'note-drop-line');
  dropLine.hidden = true;
  const bubble = el('div', 'note-pop note-bubble');
  bubble.hidden = true;
  const tableBar = el('div', 'note-pop note-table-bar');
  tableBar.hidden = true;
  root.append(editor, handle, dropLine, bubble, tableBar);
  insertNoteNodes(editor, body, images);
  normalizeNoteBlocks(editor);

  // --- seçim ve blok yardımcıları
  const picked = () => window.getSelection();
  const isContainer = node => node === editor || (node?.nodeType === Node.ELEMENT_NODE && node.hasAttribute('data-toggle-body'));
  const isList = node => node?.nodeType === Node.ELEMENT_NODE && (node.tagName === 'UL' || node.tagName === 'OL');
  const elementOf = node => node?.nodeType === Node.ELEMENT_NODE ? node : node?.parentElement;
  function caret() {
    const selected = picked();
    if (!selected.rangeCount) return null;
    const range = selected.getRangeAt(0);
    return editor.contains(range.commonAncestorContainer) ? range : null;
  }
  function selectRange(range) {
    if (document.activeElement !== editor) editor.focus({ preventScroll: true });
    const selected = picked();
    selected.removeAllRanges();
    selected.addRange(range);
  }
  function setCaret(node, atEnd = false) {
    const range = document.createRange();
    range.selectNodeContents(node);
    if (atEnd && node.lastChild?.nodeName === 'BR') range.setEndBefore(node.lastChild);
    range.collapse(!atEnd);
    selectRange(range);
  }
  // Öğeler taşınırken imleç aynı metin düğümünde kalsın diye seçimi saklayıp geri kurar.
  function keepCaret(mutate, fallback) {
    const range = caret();
    const saved = range && [range.startContainer, range.startOffset, range.endContainer, range.endOffset];
    mutate();
    const size = node => node.nodeType === Node.TEXT_NODE ? node.length : node.childNodes.length;
    if (saved && editor.contains(saved[0]) && editor.contains(saved[2])) {
      const next = document.createRange();
      next.setStart(saved[0], Math.min(saved[1], size(saved[0])));
      next.setEnd(saved[2], Math.min(saved[3], size(saved[2])));
      selectRange(next);
    } else if (fallback?.isConnected) setCaret(fallback, true);
  }
  function blockOf(node) {
    let current = node;
    while (current && current !== editor && !isContainer(current.parentNode)) current = current.parentNode;
    return current && current !== editor ? current : null;
  }
  function currentBlock(range = caret()) {
    if (!range) return null;
    let node = range.startContainer;
    if (isContainer(node)) node = node.childNodes[Math.min(range.startOffset, node.childNodes.length - 1)];
    return node ? blockOf(node) : null;
  }
  // Tutamaçla taşınan en küçük birim: liste maddesi ya da blok.
  function unitOf(node) {
    let current = elementOf(node);
    while (current && current !== editor) {
      if (current.tagName === 'LI') return current;
      if (isContainer(current.parentNode)) return isList(current) ? current.querySelector('li') || current : current;
      current = current.parentNode;
    }
    return null;
  }
  function kindOf(block) {
    if (!block) return '';
    if (block.hasAttribute('data-note-check')) return 'check';
    if (block.hasAttribute('data-note-toggle')) return 'toggle';
    const tag = block.tagName.toLowerCase();
    return tag === 'div' ? 'p' : tag;
  }
  // İmlecin içinde yazdığı öğe ve türü.
  function hostOf(range = caret()) {
    const block = currentBlock(range);
    if (!block) return null;
    const node = elementOf(range.startContainer);
    const cell = node.closest('td, th');
    if (cell && block.contains(cell)) return { block, host: cell, kind: 'cell', unit: block };
    const item = node.closest('li');
    if (item && block.contains(item)) return { block, host: item, kind: 'li', unit: item };
    if (kindOf(block) === 'toggle') {
      const title = block.querySelector(':scope > [data-toggle-title]');
      return { block, host: title, kind: 'toggle', unit: block };
    }
    return { block, host: block, kind: kindOf(block), unit: block };
  }
  function sideOf(host, range, before) {
    const part = document.createRange();
    part.selectNodeContents(host);
    if (before) part.setEnd(range.startContainer, range.startOffset);
    else part.setStart(range.endContainer, range.endOffset);
    return part;
  }
  const textBefore = (host, range) => sideOf(host, range, true).toString();
  function atStart(host, range) {
    const part = sideOf(host, range, true);
    return range.collapsed && !part.toString() && !part.cloneContents().querySelector('img, br');
  }
  function atEnd(host, range) {
    const part = sideOf(host, range, false);
    return range.collapsed && !part.toString() && !part.cloneContents().querySelector('img, ul, ol');
  }
  const ownText = item => [...item.childNodes].filter(node => !isList(node)).map(node => node.textContent).join('');
  const isBlank = node => !(isList(node) ? '' : node.tagName === 'LI' ? ownText(node) : node.textContent).trim() && !node.querySelector('img, table, hr');
  function ensureBreak(node) {
    for (const child of [...node.childNodes]) if (child.nodeType === Node.TEXT_NODE && !child.length) child.remove();
    if (!node.firstChild || (isList(node.lastChild) && !ownText(node))) node.prepend(el('br'));
    return node;
  }

  // --- geri alma: düzenleyicinin anlık kopyaları tutulur
  const past = [];
  const future = [];
  let lastInput = 0;
  let lastType = '';
  function pathOf(node) {
    const path = [];
    for (let current = node; current && current !== editor; current = current.parentNode) path.unshift([...current.parentNode.childNodes].indexOf(current));
    return path;
  }
  function nodeAt(path) {
    let current = editor;
    for (const index of path) current = current?.childNodes[index];
    return current;
  }
  function snapshot() {
    const range = caret();
    return { dom: editor.cloneNode(true), at: range && [pathOf(range.startContainer), range.startOffset, pathOf(range.endContainer), range.endOffset] };
  }
  function restore(state) {
    editor.replaceChildren(...state.dom.cloneNode(true).childNodes);
    const [start, startOffset, end, endOffset] = state.at || [];
    const first = start && nodeAt(start);
    const last = end && nodeAt(end);
    if (first && last) {
      const range = document.createRange();
      try { range.setStart(first, startOffset); range.setEnd(last, endOffset); selectRange(range); }
      catch { setCaret(editor.lastChild, true); }
    }
    closeList();
    changed();
  }
  function checkpoint() {
    past.push(snapshot());
    if (past.length > 120) past.shift();
    future.length = 0;
    lastInput = Date.now();
    lastType = 'ozel';
  }
  function undo() {
    if (!past.length) return;
    future.push(snapshot());
    restore(past.pop());
  }
  function redo() {
    if (!future.length) return;
    past.push(snapshot());
    restore(future.pop());
  }

  // --- değişiklik bildirimi ve onarım
  function tidy() {
    for (const node of editor.querySelectorAll('[style]')) node.removeAttribute('style');
    const stray = editor.querySelectorAll('font, span:not([data-ink], [data-mark])');
    if (stray.length) keepCaret(() => { for (const node of stray) node.replaceWith(...node.childNodes); });
    for (const holder of editor.querySelectorAll('.note-image')) if (!holder.querySelector('img')) ensureBreak(holder).classList.remove('note-image');
    for (const toggle of editor.querySelectorAll('[data-note-toggle]')) {
      let title = toggle.querySelector(':scope > [data-toggle-title]');
      let content = toggle.querySelector(':scope > [data-toggle-body]');
      if (!title) { title = noteBreak(noteToggle(true).firstChild); toggle.prepend(title); }
      if (!content) { content = noteToggle(true).lastChild; toggle.append(content); }
      if (!content.firstChild) content.append(noteParagraph());
      for (const stray of [...toggle.childNodes]) if (stray !== title && stray !== content) stray.remove();
      if (!title.firstChild) noteBreak(title);
    }
    for (const container of [editor, ...editor.querySelectorAll('[data-toggle-body]')]) {
      if ([...container.childNodes].some(node => !isNoteBlock(node)) || !container.firstChild) keepCaret(() => normalizeNoteBlocks(container), container.lastChild);
    }
    for (const list of editor.querySelectorAll('ul, ol')) if (!list.querySelector('li')) list.remove();
    if (!editor.firstChild) editor.append(noteParagraph());
  }
  const isEmpty = () => editor.children.length === 1 && ['P', 'DIV'].includes(editor.firstChild.tagName) &&
    !editor.firstChild.hasAttribute('data-note-check') && !editor.firstChild.hasAttribute('data-note-toggle') && isBlank(editor.firstChild);
  function markCurrent() {
    const block = caret() ? hostOf()?.host : null;
    for (const node of editor.querySelectorAll('[data-current], [data-blank]')) if (node !== block) { node.removeAttribute('data-current'); node.removeAttribute('data-blank'); }
    if (block && document.activeElement === editor) {
      block.setAttribute('data-current', '');
      block.toggleAttribute('data-blank', isBlank(block) && !block.querySelector('br + br'));
    } else block?.removeAttribute('data-blank');
    editor.classList.toggle('is-empty', isEmpty());
  }
  function changed() {
    tidy();
    markCurrent();
    placeTableBar();
    onChange();
  }

  // --- blok dönüşümleri
  function mergeLists(node) {
    if (!isList(node)) return node;
    const previous = node.previousSibling;
    if (isList(previous) && previous.tagName === node.tagName) {
      previous.append(...node.childNodes);
      node.remove();
      node = previous;
    }
    const next = node.nextSibling;
    if (isList(next) && next.tagName === node.tagName) {
      node.append(...next.childNodes);
      next.remove();
    }
    return node;
  }
  function outdent(item) {
    const list = item.parentNode;
    const owner = list.parentNode;
    if (owner.tagName !== 'LI') return false;
    if (item.nextSibling) {
      const rest = el(list.tagName.toLowerCase());
      while (item.nextSibling) rest.append(item.nextSibling);
      item.append(rest);
    }
    owner.after(item);
    if (!list.firstChild) list.remove();
    ensureBreak(owner);
    return true;
  }
  function indent(item) {
    const previous = item.previousElementSibling;
    if (previous?.tagName !== 'LI') return false;
    let inner = previous.lastElementChild;
    if (!isList(inner)) {
      inner = el(item.parentNode.tagName.toLowerCase());
      previous.append(inner);
    }
    inner.append(item);
    return true;
  }
  // Liste maddesini en üst düzey listesine kadar çıkarır ve listeyi o noktadan ikiye böler; araya blok konabilir.
  function splitListAt(item, after) {
    let top = item;
    while (!isContainer(top.parentNode.parentNode)) top = top.parentNode.parentNode;
    const list = top.parentNode;
    const tail = el(list.tagName.toLowerCase());
    let from = after ? top.nextSibling : top;
    while (from) { const next = from.nextSibling; tail.append(from); from = next; }
    if (tail.firstChild) list.after(tail);
    return { list, tail: tail.firstChild ? tail : null };
  }
  function placeAfter(unit, block) {
    if (unit.tagName !== 'LI') { unit.after(block); return; }
    const { list } = splitListAt(unit, true);
    list.after(block);
  }
  function placeBefore(unit, block) {
    if (unit.tagName !== 'LI') { unit.before(block); return; }
    const { list, tail } = splitListAt(unit, false);
    (tail || list).before(block);
    if (tail && !list.firstChild) list.remove();
    else if (!tail) list.after(block);
  }
  function makeBlock(type) {
    if (type === 'check' || type === 'checked') { const block = noteCheck(type === 'checked'); return { block, target: block }; }
    if (type === 'toggle') {
      const block = noteToggle(true);
      block.lastChild.append(noteParagraph());
      return { block, target: block.firstChild };
    }
    if (type === 'ul' || type === 'ol') {
      const block = el(type);
      const target = el('li');
      block.append(target);
      return { block, target };
    }
    const block = el(type);
    return { block, target: block };
  }
  // Bir birimi (blok ya da liste maddesi) başka bir türe çevirir; metni ve satır içi biçimleri korur.
  function convert(unit, type) {
    const from = kindOf(unit);
    if (from === type && type !== 'p') return unit;
    if (unit.tagName === 'LI') {
      if ((type === 'ul' || type === 'ol') && unit.parentNode.tagName.toLowerCase() === type) return unit;
      while (outdent(unit));
    }
    const fragment = document.createDocumentFragment();
    const extra = [];
    if (from === 'toggle') {
      fragment.append(...unit.querySelector(':scope > [data-toggle-title]').childNodes);
      const content = unit.querySelector(':scope > [data-toggle-body]');
      extra.push(...[...content.childNodes].filter(node => !(content.childNodes.length === 1 && isBlank(node))));
    } else if (unit.tagName === 'LI') {
      for (const child of [...unit.childNodes]) {
        if (isList(child)) extra.push(child);
        else fragment.append(child);
      }
    } else if (from === 'pre') {
      unit.textContent.replace(/\n$/, '').split('\n').forEach((line, index) => {
        if (index) fragment.append(el('br'));
        if (line) fragment.append(document.createTextNode(line));
      });
    } else fragment.append(...unit.childNodes);
    const { block, target } = makeBlock(type);
    if (type === 'pre') {
      const holder = el('div');
      holder.append(fragment);
      for (const line of holder.querySelectorAll('br')) line.replaceWith('\n');
      target.textContent = holder.textContent.replace(/\n$/, '');
    } else target.append(fragment);
    ensureBreak(target);
    if (unit.dataset.align && NOTE_ALIGN_TAGS.has(block.tagName.toLowerCase()) && block === target && type !== 'check' && type !== 'checked') block.dataset.align = unit.dataset.align;
    if (unit.tagName === 'LI') {
      const list = unit.parentNode;
      const { tail } = splitListAt(unit, false);
      unit.remove();
      (tail || list).before(block);
      if (!tail) list.after(block);
      for (const part of [list, tail]) if (part && !part.firstChild) part.remove();
    } else unit.replaceWith(block);
    block.after(...extra);
    mergeLists(block);
    for (const part of extra) if (part.isConnected) mergeLists(part);
    return target;
  }
  function removeUnit(unit) {
    const list = unit.tagName === 'LI' ? unit.parentNode : null;
    const neighbor = neighborUnit(unit, -1) || neighborUnit(unit, 1);
    unit.remove();
    if (list && !list.firstChild) list.remove();
    return neighbor;
  }
  function unitsIn(container) {
    return [...container.children].flatMap(child => isList(child) ? [...child.children].filter(item => item.tagName === 'LI') : [child]);
  }
  function neighborUnit(unit, direction) {
    if (unit.tagName === 'LI') {
      const sibling = direction < 0 ? unit.previousElementSibling : unit.nextElementSibling;
      if (sibling) return sibling;
      if (!isContainer(unit.parentNode.parentNode)) return null;
      const outside = direction < 0 ? unit.parentNode.previousElementSibling : unit.parentNode.nextElementSibling;
      return outside ? (isList(outside) ? (direction < 0 ? outside.lastElementChild : outside.firstElementChild) : outside) : null;
    }
    const sibling = direction < 0 ? unit.previousElementSibling : unit.nextElementSibling;
    return sibling ? (isList(sibling) ? (direction < 0 ? sibling.lastElementChild : sibling.firstElementChild) : sibling) : null;
  }
  // Bir birimi hedef birimin önüne ya da arkasına taşır. Liste maddeleri listeler arasında, bloklar listelerin arasına girebilir.
  function moveUnit(unit, target, after) {
    if (unit === target || unit.contains(target)) return false;
    const oldList = unit.tagName === 'LI' ? unit.parentNode : null;
    if (unit.tagName === 'LI' && target.tagName === 'LI') {
      if (after) target.after(unit);
      else target.before(unit);
    } else if (target.tagName === 'LI') {
      if (after) placeAfter(target, unit);
      else placeBefore(target, unit);
    } else {
      let node = unit;
      if (unit.tagName === 'LI') {
        node = el(oldList.tagName.toLowerCase());
        node.append(unit);
      }
      if (after) target.after(node);
      else target.before(node);
      mergeLists(node);
    }
    if (oldList && !oldList.firstChild) oldList.remove();
    for (const list of editor.querySelectorAll('ul, ol')) if (!list.firstChild) list.remove();
    return true;
  }
  function focusUnit(unit, atEnd = true) {
    if (!unit?.isConnected) return;
    const kind = kindOf(unit);
    if (kind === 'hr') {
      const range = document.createRange();
      range.selectNode(unit);
      return selectRange(range);
    }
    if (kind === 'table') return setCaret(unit.querySelector('th, td'), atEnd);
    if (kind === 'toggle') return setCaret(unit.querySelector(':scope > [data-toggle-title]'), atEnd);
    if (isList(unit)) return setCaret(unit.querySelector('li'), atEnd);
    if (unit.tagName === 'LI' && isList(unit.lastChild)) {
      const range = document.createRange();
      range.selectNodeContents(unit);
      range.setEndBefore(unit.lastChild);
      if (atEnd && unit.lastChild.previousSibling?.nodeName === 'BR') range.setEndBefore(unit.lastChild.previousSibling);
      range.collapse(!atEnd);
      return selectRange(range);
    }
    setCaret(unit, atEnd);
  }
  // "/" menüsünden ya da tutamaçtan gelen komut. Boş blokta yerinde dönüştürür, dolu blokta altına yeni blok açar.
  function runCommand(type, unit, { inPlace = false } = {}) {
    if (!unit?.isConnected) unit = unitOf(editor.lastChild);
    const empty = isBlank(unit) && ['p', 'li'].includes(kindOf(unit) === 'li' ? 'li' : kindOf(unit)) && !isList(unit.lastChild);
    const put = block => {
      if (empty && unit.tagName !== 'LI') unit.replaceWith(block);
      else { placeAfter(unit, block); if (empty && unit.tagName === 'LI') removeUnit(unit); }
    };
    if (type === 'hr') {
      const line = el('hr');
      put(line);
      if (!line.nextSibling || !['P', 'DIV'].includes(line.nextSibling.tagName)) line.after(noteParagraph());
      setCaret(line.nextSibling);
      return changed();
    }
    if (type === 'table') {
      return tableDialog(table => {
        if (!editor.isConnected) return;
        checkpoint();
        if (!unit.isConnected) unit = unitOf(editor.lastChild);
        put(table);
        if (!table.nextSibling) table.after(noteParagraph());
        setCaret(table.rows[0].cells[0]);
        changed();
      });
    }
    if (type === 'image') {
      return chooseImage(file => {
        if (!unit.isConnected) unit = unitOf(editor.lastChild);
        return addImage(file, unit, empty);
      });
    }
    if (inPlace || empty) {
      focusUnit(unitOf(convert(unit, type)) || unitOf(editor.lastChild), true);
    } else {
      const { block, target } = makeBlock(type);
      ensureBreak(target);
      placeAfter(unit, block);
      mergeLists(block);
      setCaret(target);
    }
    changed();
  }

  // --- görseller
  function chooseImage(use) {
    const chooser = el('input');
    chooser.type = 'file';
    chooser.accept = NOTE_IMAGE_TYPES.join(',');
    chooser.addEventListener('change', () => { if (chooser.files[0]) Promise.resolve(use(chooser.files[0])).catch(showError); });
    chooser.click();
  }
  async function addImage(file, unit, replace) {
    if (!NOTE_IMAGE_TYPES.includes(file.type) || file.size > 12 * 1024 * 1024 - 100) {
      notify('PNG, JPEG, GIF veya WebP biçiminde en fazla 12 MB boyutunda bir görsel seç.');
      return;
    }
    const url = await readImageFile(file);
    if (!editor.isConnected) return;
    const id = crypto.randomUUID();
    images[id] = url;
    checkpoint();
    const holder = el('div', 'note-image');
    holder.append(noteImageNode(id, url));
    if (!unit?.isConnected) unit = unitOf(editor.lastChild);
    if (replace && unit.tagName !== 'LI') unit.replaceWith(holder);
    else placeAfter(unit, holder);
    if (!holder.nextSibling) holder.after(noteParagraph());
    focusUnit(unitOf(holder.nextSibling), false);
    changed();
  }

  // --- açılır liste: "/" menüsü ve blok menüsü
  let list;
  let slash;
  function closeList() {
    list?.node.remove();
    list = slash = undefined;
  }
  function placePop(node, rect, { above = false, alignEnd = false } = {}) {
    const base = root.getBoundingClientRect();
    const box = node.getBoundingClientRect();
    const left = (alignEnd ? rect.right - box.width : rect.left) - base.left;
    const ceiling = (root.closest('.note-scroll')?.getBoundingClientRect().top ?? 0) + 4;
    const fitsBelow = rect.bottom + 8 + box.height < innerHeight - 8;
    const fitsAbove = rect.top - 8 - box.height > ceiling;
    const top = (above ? fitsAbove || !fitsBelow : !fitsBelow && fitsAbove) ? rect.top - base.top - box.height - 8 : rect.bottom - base.top + 8;
    node.style.setProperty('left', Math.max(0, Math.min(left, base.width - box.width)) + 'px');
    node.style.setProperty('top', top + 'px');
  }
  function caretRect(range = caret()) {
    const rect = range.getClientRects()[0];
    if (rect && (rect.height || rect.top)) return rect;
    const node = elementOf(range.startContainer);
    const box = node.getBoundingClientRect();
    const style = getComputedStyle(node);
    const top = box.top + parseFloat(style.paddingTop);
    return { left: box.left + parseFloat(style.paddingLeft), right: box.left + parseFloat(style.paddingLeft), top, bottom: top + (parseFloat(style.lineHeight) || 24) };
  }
  function drawList() {
    const { node, shown } = list;
    node.replaceChildren();
    if (!shown.some(item => typeof item !== 'string')) node.append(el('p', 'note-menu-empty', 'Sonuç yok'));
    const rows = shown.filter(item => typeof item !== 'string');
    list.index = Math.max(0, Math.min(list.index, rows.length - 1));
    for (const item of shown) {
      if (typeof item === 'string') { node.append(el('p', 'float-caption', item)); continue; }
      const row = el('div', 'note-menu-item' + (item.danger ? ' danger' : ''));
      row.setAttribute('role', 'option');
      const active = rows.indexOf(item) === list.index;
      row.setAttribute('aria-selected', String(active));
      const copy = el('span', 'note-menu-copy');
      copy.append(el('strong', '', item.label));
      if (item.hint) copy.append(el('small', '', item.hint));
      row.append(el('span', 'note-menu-mark', item.mark || ''), copy);
      if (item.keys) row.append(el('kbd', '', item.keys));
      row.addEventListener('mousedown', event => event.preventDefault());
      row.addEventListener('mousemove', () => { if (list && rows.indexOf(item) !== list.index) { list.index = rows.indexOf(item); drawList(); } });
      row.addEventListener('click', () => pickList(item));
      node.append(row);
      // Yalnızca menünün kendi içi kayar; sayfa yerinden oynamaz.
      if (active && row.offsetTop < node.scrollTop) node.scrollTop = row.offsetTop - 6;
      else if (active && row.offsetTop + row.offsetHeight > node.scrollTop + node.clientHeight) node.scrollTop = row.offsetTop + row.offsetHeight - node.clientHeight + 6;
    }
  }
  function openList(items, rect, options = {}) {
    closeList();
    const node = el('div', 'note-pop note-menu');
    node.setAttribute('role', 'listbox');
    root.append(node);
    list = { node, all: items, shown: items, index: 0, rect, options };
    drawList();
    placePop(node, rect, options);
  }
  function pickList(item) {
    const done = slash;
    closeList();
    if (done) {
      const range = caret();
      if (!range || range.startContainer !== done.node) return;
      checkpoint();
      const cut = document.createRange();
      cut.setStart(done.node, done.offset);
      cut.setEnd(done.node, range.startOffset);
      cut.deleteContents();
      const unit = unitOf(done.node) || unitOf(range.startContainer);
      if (unit) ensureBreak(hostOf()?.host || unit);
      return item.run(unit);
    }
    item.run();
  }
  function listKey(event) {
    const rows = list.shown.filter(item => typeof item !== 'string');
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault();
      if (rows.length) list.index = (list.index + (event.key === 'ArrowDown' ? 1 : -1) + rows.length) % rows.length;
      drawList();
      return true;
    }
    if (event.key === 'Enter' || event.key === 'Tab') {
      event.preventDefault();
      if (rows[list.index]) pickList(rows[list.index]);
      else closeList();
      return true;
    }
    if (event.key === 'Escape') {
      event.preventDefault();
      event.stopPropagation();
      closeList();
      return true;
    }
    if (!slash && !['Shift', 'Control', 'Alt'].includes(event.key)) closeList();
    return false;
  }
  const commandItems = () => NOTE_BLOCK_TYPES.map(([type, label, hint, words, mark, keys]) => ({ label, hint, mark, keys, words: plainSearch(label + ' ' + words),
    run: unit => runCommand(type, unit || hostOf()?.unit) }));
  function openSlash(range) {
    slash = undefined;
    openList(commandItems(), caretRect(range));
    slash = { node: range.startContainer, offset: range.startOffset - 1 };
    list.options = {};
  }
  function updateSlash() {
    const range = caret();
    const text = slash.node.textContent;
    if (!range || !range.collapsed || range.startContainer !== slash.node || range.startOffset <= slash.offset || text[slash.offset] !== '/') return closeList();
    const query = plainSearch(text.slice(slash.offset + 1, range.startOffset));
    if (query.length > 24 || /\s\S*\s/.test(query)) return closeList();
    list.shown = list.all.filter(item => item.words.includes(query.trim()));
    if (!list.shown.length && / $/.test(query)) return closeList();
    list.index = 0;
    drawList();
    placePop(list.node, caretRect(range));
  }
  function blockMenu(unit) {
    const kind = unit.tagName === 'LI' ? 'li' : kindOf(unit);
    const act = (label, mark, run, extra = {}) => ({ label, mark, ...extra, run: () => { checkpoint(); run(); changed(); } });
    const items = [
      act('Sil', '✕', () => { const next = removeUnit(unit); tidy(); focusUnit(next?.isConnected ? next : unitOf(editor.firstChild)); }, { danger: true }),
      act('Çoğalt', '⧉', () => { const copy = unit.cloneNode(true); unit.after(copy); focusUnit(copy); }),
      act('Yukarı taşı', '↑', () => shiftUnit(unit, -1), { keys: 'Ctrl+Shift+↑' }),
      act('Aşağı taşı', '↓', () => shiftUnit(unit, 1), { keys: 'Ctrl+Shift+↓' })
    ];
    if (!['hr', 'table'].includes(kind) && !unit.classList.contains('note-image')) {
      const current = kind === 'li' ? unit.parentNode.tagName.toLowerCase() : kind;
      items.push('Şuna dönüştür');
      for (const [type, label, , , mark] of NOTE_BLOCK_TYPES.filter(([type]) => NOTE_TURN_TYPES.includes(type) && type !== current)) {
        items.push(act(label, mark, () => { const target = convert(unit, type); setCaret(target, true); }));
      }
    }
    if (NOTE_ALIGN_TAGS.has(unit.tagName.toLowerCase()) && !['check', 'toggle'].includes(kind) && !unit.hasAttribute('data-note-check')) {
      items.push('Hizala');
      for (const [value, label] of NOTE_ALIGNS) items.push(act(label, value === 'left' ? '⇤' : value === 'right' ? '⇥' : '↔', () => { unit.dataset.align = value; }));
    }
    return items;
  }
  function shiftUnit(unit, direction) {
    const target = neighborUnit(unit, direction);
    if (!target) return;
    keepCaret(() => moveUnit(unit, target, direction > 0), unit);
  }

  // --- blok tutamacı: "+" ile yeni blok, tutup sürükleyerek taşıma, tıklayınca blok menüsü
  let hovered;
  let dragged;
  const plus = button('+', () => {
    if (!hovered?.isConnected) return;
    checkpoint();
    const fresh = noteParagraph();
    placeAfter(hovered, fresh);
    setCaret(fresh);
    changed();
    // Yeni satıra "/" yazılır; böylece menü açılır ve yazarak süzülebilir.
    document.execCommand('insertText', false, '/');
  }, 'note-handle-plus');
  plus.title = 'Altına blok ekle';
  plus.setAttribute('aria-label', 'Altına blok ekle');
  const grip = button('', () => {
    if (!hovered?.isConnected) return;
    const unit = hovered;
    openList(blockMenu(unit), grip.getBoundingClientRect());
  }, 'note-handle-grip');
  grip.append(noteGlyph('grip'));
  grip.title = 'Taşımak için sürükle, seçenekler için tıkla';
  grip.setAttribute('aria-label', 'Bloğu taşı ya da seçenekleri aç');
  grip.draggable = true;
  for (const control of [plus, grip]) control.addEventListener('mousedown', event => { if (control === plus) event.preventDefault(); });
  handle.append(plus, grip);
  function showHandle(unit) {
    if (!unit || unit === hovered && !handle.hidden) return;
    hovered = unit;
    const base = root.getBoundingClientRect();
    const box = unit.getBoundingClientRect();
    let container = unit.parentNode;
    while (container && !isContainer(container)) container = container.parentNode;
    const style = getComputedStyle(unit);
    const line = Math.min(parseFloat(style.lineHeight) || 26, box.height);
    handle.style.setProperty('left', (container || editor).getBoundingClientRect().left - base.left - 50 + 'px');
    handle.style.setProperty('top', box.top - base.top + parseFloat(style.paddingTop) + Math.max(0, (line - 24) / 2) + 'px');
    handle.hidden = false;
  }
  function unitAtPoint(y) {
    const box = editor.getBoundingClientRect();
    if (y < box.top || y > box.bottom) return null;
    for (const x of [box.right - 24, box.left + box.width / 2, box.left + 30]) {
      const hit = document.elementFromPoint(x, y);
      const unit = hit && editor.contains(hit) && hit !== editor ? unitOf(hit) : null;
      if (unit) return unit;
    }
    return unitsIn(editor).find(unit => { const rect = unit.getBoundingClientRect(); return y >= rect.top - 4 && y <= rect.bottom + 4; }) || null;
  }
  root.addEventListener('mousemove', event => {
    if (dragged || list || handle.contains(event.target)) return;
    const unit = unitAtPoint(event.clientY);
    if (unit) showHandle(unit);
  });
  root.addEventListener('mouseleave', () => { if (!dragged && !list) handle.hidden = true; });
  grip.addEventListener('dragstart', event => {
    if (!hovered?.isConnected) return event.preventDefault();
    dragged = hovered;
    closeList();
    event.dataTransfer.setData('text/plain', '');
    event.dataTransfer.effectAllowed = 'move';
    try { event.dataTransfer.setDragImage(dragged, 12, 12); } catch { /* sürükleme görseli isteğe bağlı */ }
    dragged.classList.add('note-dragging');
  });
  grip.addEventListener('dragend', () => {
    dragged?.classList.remove('note-dragging');
    dragged = undefined;
    dropLine.hidden = true;
  });
  function dropTarget(event) {
    const unit = unitAtPoint(event.clientY);
    if (!unit || unit === dragged || dragged.contains(unit)) return null;
    const box = unit.getBoundingClientRect();
    return { unit, after: event.clientY > box.top + box.height / 2, box };
  }
  root.addEventListener('dragover', event => {
    if (!dragged) return;
    event.preventDefault();
    event.dataTransfer.dropEffect = 'move';
    const target = dropTarget(event);
    dropLine.hidden = !target;
    if (!target) return;
    const base = root.getBoundingClientRect();
    dropLine.style.setProperty('top', (target.after ? target.box.bottom : target.box.top) - base.top - 1 + 'px');
    dropLine.style.setProperty('left', target.box.left - base.left + 'px');
    dropLine.style.setProperty('width', target.box.width + 'px');
  });
  root.addEventListener('drop', event => {
    event.preventDefault();
    if (!dragged) return;
    const target = dropTarget(event);
    const unit = dragged;
    dropLine.hidden = true;
    unit.classList.remove('note-dragging');
    dragged = undefined;
    if (!target) return;
    checkpoint();
    if (moveUnit(unit, target.unit, target.after)) { focusUnit(unit); changed(); }
    handle.hidden = true;
  });

  // --- seçili metnin üzerinde beliren biçim çubuğu
  function toolButton(label, title, run, className = '') {
    const control = button(label, run, className);
    control.title = title;
    control.setAttribute('aria-label', title);
    control.addEventListener('mousedown', event => event.preventDefault());
    return control;
  }
  function wrapSelection(make, blocked) {
    const range = caret();
    if (!range || range.collapsed) return;
    const fragment = range.cloneContents();
    if (fragment.querySelector('div, p, h2, h3, h4, ul, ol, li, blockquote, pre, aside, table, tr, td, th, img')) {
      notify(blocked, 2200);
      return;
    }
    checkpoint();
    const wrapper = make(fragment);
    range.deleteContents();
    range.insertNode(wrapper);
    range.selectNodeContents(wrapper);
    selectRange(range);
    changed();
  }
  function applyColor(property, color) {
    wrapSelection(fragment => {
      for (const node of fragment.querySelectorAll('[data-' + property + ']')) delete node.dataset[property];
      const styled = el('span');
      styled.dataset[property] = color;
      styled.append(fragment);
      return styled;
    }, 'Rengi tek bir blok ya da tablo hücresi içinde uygula.');
  }
  function toggleCode() {
    const range = caret();
    const inside = range && elementOf(range.commonAncestorContainer).closest('code');
    if (inside && editor.contains(inside)) {
      checkpoint();
      keepCaret(() => inside.replaceWith(...inside.childNodes));
      return changed();
    }
    wrapSelection(fragment => {
      for (const node of fragment.querySelectorAll('code')) node.replaceWith(...node.childNodes);
      const code = el('code');
      code.append(fragment);
      return code;
    }, 'Satır içi kodu tek bir blok içinde uygula.');
  }
  function format(command) {
    checkpoint();
    document.execCommand(command, false);
    changed();
    drawBubble();
  }
  const formats = [['bold', 'K', 'Kalın · Ctrl+B'], ['italic', 'İ', 'İtalik · Ctrl+I'], ['underline', 'A', 'Altı çizili · Ctrl+U'], ['strikeThrough', 'Ü', 'Üstü çizili']];
  const bubbleMain = el('div', 'note-bubble-row');
  const bubbleColors = el('div', 'note-bubble-colors');
  bubbleColors.hidden = true;
  for (const [command, label, title] of formats) {
    const control = toolButton(label, title, () => format(command), 'note-format');
    control.dataset.format = command;
    bubbleMain.append(control);
  }
  const codeControl = toolButton('</>', 'Satır içi kod · Ctrl+E', toggleCode, 'note-format note-format-code');
  const colorControl = toolButton('A', 'Yazı rengi ve vurgu', () => { bubbleColors.hidden = !bubbleColors.hidden; placeBubble(); }, 'note-format note-format-color');
  const alignControl = toolButton('', 'Hizala: sola, ortala, sağa', () => {
    const range = caret();
    const info = range && hostOf(range);
    const target = info && (info.kind === 'cell' ? info.host : info.block);
    if (!target || !NOTE_ALIGN_TAGS.has(target.tagName.toLowerCase()) || target.hasAttribute('data-note-check') || target.hasAttribute('data-note-toggle')) {
      return notify('Bu blok hizalanamıyor.', 1800);
    }
    checkpoint();
    const order = ['left', 'center', 'right'];
    target.dataset.align = order[(order.indexOf(target.dataset.align || 'left') + 1) % 3];
    changed();
    placeBubble();
  }, 'note-format note-format-align');
  alignControl.append(navIcon('M4 6h16M7 12h10M4 18h16'));
  bubbleMain.append(el('span', 'note-bubble-gap'), codeControl, colorControl, alignControl);
  for (const [property, title] of [['ink', 'Yazı'], ['mark', 'Vurgu']]) {
    const row = el('div', 'note-swatches');
    row.append(el('span', 'float-caption', title));
    for (const [color, name] of NOTE_COLORS) {
      const swatch = toolButton(property === 'ink' ? 'A' : '', title + ' rengi: ' + name, () => applyColor(property, color), 'note-swatch');
      swatch.dataset[property] = color;
      row.append(swatch);
    }
    bubbleColors.append(row);
  }
  bubble.append(bubbleMain, bubbleColors);
  function placeBubble() {
    const range = caret();
    if (!range) return;
    const rect = range.getBoundingClientRect();
    placePop(bubble, rect, { above: true });
  }
  function drawBubble() {
    const range = caret();
    const info = range && !range.collapsed && range.toString().trim() ? hostOf(range) : null;
    const show = Boolean(info) && info.kind !== 'pre' && !list && document.activeElement === editor;
    if (!show) { bubble.hidden = true; bubbleColors.hidden = true; return; }
    for (const control of bubbleMain.querySelectorAll('[data-format]')) control.setAttribute('aria-pressed', String(document.queryCommandState(control.dataset.format)));
    codeControl.setAttribute('aria-pressed', String(Boolean(elementOf(range.commonAncestorContainer).closest('code'))));
    bubble.hidden = false;
    placeBubble();
  }

  // --- tablo araçları: imleç bir hücredeyken tablonun üstünde belirir
  let tableCell;
  for (const [label, title, action] of [['+ Satır', 'Altına satır ekle', 'row-add'], ['+ Sütun', 'Sağına sütun ekle', 'column-add'],
    ['− Satır', 'Bu satırı kaldır', 'row-remove'], ['− Sütun', 'Bu sütunu kaldır', 'column-remove']]) {
    tableBar.append(toolButton(label, title, () => {
      if (!tableCell?.isConnected) return;
      checkpoint();
      setCaret(changeNoteTable(tableCell, action), true);
      changed();
    }));
  }
  tableBar.append(toolButton('Tabloyu sil', 'Tabloyu tamamen kaldır', () => {
    if (!tableCell?.isConnected) return;
    checkpoint();
    const paragraph = noteParagraph();
    tableCell.closest('table').replaceWith(paragraph);
    setCaret(paragraph);
    changed();
  }, 'danger'));
  function placeTableBar() {
    const range = caret();
    const info = range && document.activeElement === editor ? hostOf(range) : null;
    tableCell = info?.kind === 'cell' ? info.host : undefined;
    tableBar.hidden = !tableCell;
    if (!tableCell) return;
    const base = root.getBoundingClientRect();
    const box = tableCell.closest('table').getBoundingClientRect();
    tableBar.style.setProperty('left', Math.max(box.left, box.right - tableBar.offsetWidth) - base.left + 'px');
    tableBar.style.setProperty('top', box.top - base.top - tableBar.offsetHeight - 6 + 'px');
  }

  // --- klavye
  function splitHost(host, make) {
    const range = caret();
    range.deleteContents();
    const tail = sideOf(host, range, false);
    const next = make();
    next.target.append(tail.extractContents());
    ensureBreak(host);
    ensureBreak(next.target);
    host.after(next.block);
    setCaret(next.target);
  }
  function leaveBlock(block) {
    const paragraph = noteParagraph();
    block.after(paragraph);
    setCaret(paragraph);
  }
  function onEnter(event, info, range) {
    const { kind, host, block } = info;
    if (kind === 'cell') {
      event.preventDefault();
      checkpoint();
      document.execCommand('insertLineBreak');
      return changed();
    }
    if (kind === 'pre') {
      event.preventDefault();
      checkpoint();
      const text = host.textContent;
      if (!event.shiftKey && (event.ctrlKey || (atEnd(host, range) && /\n\n$/.test(text)))) {
        if (!event.ctrlKey) host.textContent = text.replace(/\n+$/, '');
        ensureBreak(host);
        leaveBlock(block);
      } else document.execCommand('insertText', false, '\n');
      return changed();
    }
    if (event.shiftKey) return;
    if (kind === 'blockquote' || kind === 'aside') {
      event.preventDefault();
      checkpoint();
      const before = range.collapsed && range.startContainer.nodeType === Node.ELEMENT_NODE ? range.startContainer.childNodes[range.startOffset - 1] : null;
      if (atEnd(host, range) && (isBlank(host) || before?.nodeName === 'BR')) {
        if (isBlank(host)) { const target = convert(block, 'p'); setCaret(target); return changed(); }
        before.remove();
        ensureBreak(host);
        leaveBlock(block);
      } else document.execCommand('insertLineBreak');
      return changed();
    }
    if (kind === 'toggle') {
      event.preventDefault();
      checkpoint();
      const content = block.querySelector(':scope > [data-toggle-body]');
      block.dataset.open = 'true';
      if (!content.firstChild || !isBlank(content.firstChild) || !['P', 'DIV'].includes(content.firstChild.tagName)) content.prepend(noteParagraph());
      setCaret(content.firstChild);
      return changed();
    }
    if (kind === 'check') {
      event.preventDefault();
      checkpoint();
      if (isBlank(host)) setCaret(convert(block, 'p'));
      else if (atStart(host, range)) block.before(ensureBreak(noteCheck(false)));
      else splitHost(host, () => makeBlock('check'));
      return changed();
    }
    if (['h2', 'h3', 'h4'].includes(kind)) {
      event.preventDefault();
      checkpoint();
      if (atStart(host, range) && !isBlank(host)) block.before(noteParagraph());
      else splitHost(host, () => makeBlock('p'));
      return changed();
    }
    if (kind === 'li' && isBlank(host) && !isList(host.lastChild)) {
      event.preventDefault();
      checkpoint();
      if (!outdent(host)) setCaret(convert(host, 'p'));
      else focusUnit(host, false);
      return changed();
    }
  }
  function onBackspace(event, info, range) {
    const { kind, host, block } = info;
    if (!range.collapsed || !atStart(host, range)) return;
    if (['check', 'h2', 'h3', 'h4', 'blockquote', 'aside', 'pre', 'toggle'].includes(kind)) {
      event.preventDefault();
      checkpoint();
      setCaret(convert(block, 'p'));
      return changed();
    }
    if (kind === 'li') {
      event.preventDefault();
      checkpoint();
      if (outdent(host)) focusUnit(host, false);
      else setCaret(convert(host, 'p'));
      return changed();
    }
    if (kind !== 'p') return;
    const previous = block.previousElementSibling;
    if (!previous) {
      // Açılır bloğun içindeki ilk boş satırda geri tuşu başlığa döner.
      if (block.parentNode !== editor && isBlank(block)) {
        event.preventDefault();
        const toggle = block.parentNode.parentNode;
        if (block.parentNode.childNodes.length > 1) { checkpoint(); block.remove(); changed(); }
        setCaret(toggle.querySelector(':scope > [data-toggle-title]'), true);
      } else if (block.parentNode === editor && isBlank(block) && onLeaveUp) { event.preventDefault(); onLeaveUp(); }
      return;
    }
    const before = kindOf(previous);
    if (before === 'hr' || previous.classList.contains('note-image') || ['table', 'toggle'].includes(before)) {
      event.preventDefault();
      checkpoint();
      if (before === 'hr' || previous.classList.contains('note-image')) previous.remove();
      else {
        const target = before === 'table' ? [...previous.querySelectorAll('th, td')].at(-1)
          : previous.dataset.open === 'false' ? previous.querySelector(':scope > [data-toggle-title]') : previous.querySelector(':scope > [data-toggle-body]').lastElementChild;
        if (isBlank(block) && block.nextSibling) block.remove();
        if (target) focusUnit(target, true);
      }
      return changed();
    }
  }
  function onTab(event, info) {
    event.preventDefault();
    const { kind, host } = info;
    if (kind === 'cell') {
      const cells = [...host.closest('table').querySelectorAll('th, td')];
      const next = cells[cells.indexOf(host) + (event.shiftKey ? -1 : 1)];
      if (next) return setCaret(next, true);
      if (event.shiftKey) return;
      checkpoint();
      setCaret(changeNoteTable(host, 'row-add').parentElement.cells[0]);
      return changed();
    }
    if (kind === 'li') {
      checkpoint();
      keepCaret(() => (event.shiftKey ? outdent(host) : indent(host)), host);
      return changed();
    }
    if (kind === 'pre' && !event.shiftKey) {
      checkpoint();
      document.execCommand('insertText', false, '  ');
      changed();
    }
  }
  root.addEventListener('keydown', event => { if (list && !event.isComposing && listKey(event)) event.stopPropagation(); }, true);
  editor.addEventListener('keydown', event => {
    if (event.isComposing) return;
    const key = event.key;
    const control = event.ctrlKey || event.metaKey;
    if (control && !event.altKey && key.toLowerCase() === 'z') { event.preventDefault(); return event.shiftKey ? redo() : undo(); }
    if (control && !event.altKey && key.toLowerCase() === 'y') { event.preventDefault(); return redo(); }
    const range = caret();
    const info = range && hostOf(range);
    if (!info) return;
    if (control && !event.shiftKey && !event.altKey && key.toLowerCase() === 'e') { event.preventDefault(); return toggleCode(); }
    if (control && event.shiftKey && (key === 'ArrowUp' || key === 'ArrowDown')) {
      event.preventDefault();
      checkpoint();
      shiftUnit(info.unit, key === 'ArrowUp' ? -1 : 1);
      return changed();
    }
    if (key === 'Enter') return onEnter(event, info, range);
    if (key === 'Backspace') return onBackspace(event, info, range);
    if (key === 'Delete' && range.collapsed && atEnd(info.host, range) && kindOf(info.block.nextElementSibling) === 'hr') {
      event.preventDefault();
      checkpoint();
      info.block.nextElementSibling.remove();
      return changed();
    }
    if (key === 'Tab') return onTab(event, info);
    if (key === 'ArrowUp' && onLeaveUp && range.collapsed && info.block === editor.firstElementChild) {
      const first = editor.firstElementChild.getBoundingClientRect();
      if (caretRect(range).top - first.top < (parseFloat(getComputedStyle(editor.firstElementChild).lineHeight) || 26)) { event.preventDefault(); onLeaveUp(); }
    }
    if (key === 'ArrowDown' && range.collapsed) {
      // Sayfanın son bloğu içine yazılan bir kutuysa (kod, tablo, açılır blok…) aşağı ok altına boş satır açar.
      let top = info.block;
      while (top.parentNode !== editor) top = top.parentNode;
      if (top !== editor.lastElementChild || !['pre', 'table', 'toggle', 'aside', 'blockquote'].includes(kindOf(top))) return;
      const scope = kindOf(top) === 'toggle' && top.dataset.open === 'false' ? top.querySelector(':scope > [data-toggle-title]') : top;
      const rest = document.createRange();
      rest.selectNodeContents(scope);
      rest.setStart(range.endContainer, range.endOffset);
      if (rest.toString().trim() || rest.cloneContents().querySelector('img, td, th, li, [data-note-check]')) return;
      event.preventDefault();
      checkpoint();
      leaveBlock(top);
      changed();
    }
  });
  editor.addEventListener('beforeinput', event => {
    if (event.inputType === 'historyUndo') { event.preventDefault(); return undo(); }
    if (event.inputType === 'historyRedo') { event.preventDefault(); return redo(); }
    if (event.isComposing) return;
    const now = Date.now();
    const type = event.inputType.replace(/(Backward|Forward|ByCut|ByDrag|Text|CompositionText)$/, '');
    if (now - lastInput > 1200 || type !== lastType || !past.length) {
      past.push(snapshot());
      if (past.length > 120) past.shift();
      future.length = 0;
    }
    lastInput = now;
    lastType = type;
  });
  // Markdown kısayolları: satır başında "# ", "- ", "1. ", "[] ", "> " yazınca blok türü değişir.
  function markdown(event) {
    const range = caret();
    const info = range && range.collapsed && hostOf(range);
    if (!info || info.kind !== 'p' || info.block.classList.contains('note-image')) return false;
    const before = textBefore(info.host, range);
    let type;
    const prefix = before.slice(0, -1).replace(/\u00a0/g, ' ').toLocaleLowerCase('tr-TR');
    if (event.data === ' ') type = NOTE_SHORTCUTS[prefix] || (/^\d{1,3}[.)]$/.test(prefix) ? 'ol' : undefined);
    else if (before === '---' && info.host.textContent === '---') type = 'hr';
    else if (before === '```' && info.host.textContent === '```') type = 'pre';
    if (!type) return false;
    past.push(snapshot());
    future.length = 0;
    sideOf(info.host, range, true).deleteContents();
    ensureBreak(info.host);
    if (type === 'hr') {
      const line = el('hr');
      info.block.before(line);
      setCaret(info.block);
    } else setCaret(convert(info.block, type));
    lastType = 'ozel';
    return true;
  }
  editor.addEventListener('input', event => {
    if (event.isComposing) return;
    if (event.inputType === 'insertText' && event.data && !slash) {
      if (markdown(event)) return changed();
      const range = caret();
      if (event.data === '/' && range?.collapsed && range.startContainer.nodeType === Node.TEXT_NODE) {
        const info = hostOf(range);
        const before = range.startContainer.textContent[range.startOffset - 2];
        if (info && !['pre', 'cell'].includes(info.kind) && (!before || /\s/.test(before))) openSlash(range);
      }
    } else if (slash) updateSlash();
    changed();
  });
  editor.addEventListener('paste', async event => {
    event.preventDefault();
    const clipboard = event.clipboardData;
    const file = [...clipboard.files].find(item => item.type.startsWith('image/'));
    const range = caret();
    const info = range && hostOf(range);
    if (file) return addImage(file, info?.unit, Boolean(info) && info.kind === 'p' && isBlank(info.block)).catch(showError);
    const text = clipboard.getData('text/plain');
    const html = clipboard.getData('text/html');
    if (!html || !info || ['pre', 'cell'].includes(info.kind)) {
      checkpoint();
      document.execCommand('insertText', false, info?.kind === 'cell' ? text.replace(/\s*\n\s*/g, ' ') : text);
      return changed();
    }
    const known = id => Boolean(images[id]) || Boolean(editor.querySelector('img[data-image-id="' + CSS.escape(id) + '"]'));
    const pasted = htmlToNoteNodes(html, known);
    if (!pasted.nodes.length) {
      checkpoint();
      document.execCommand('insertText', false, text);
      return changed();
    }
    checkpoint();
    range.deleteContents();
    const fragment = document.createDocumentFragment();
    insertNoteNodes(fragment, pasted.nodes, images);
    if (pasted.inline) {
      const last = fragment.lastChild;
      range.insertNode(fragment);
      if (last) { range.setStartAfter(last); range.collapse(true); selectRange(range); }
    } else {
      const holder = el('div');
      holder.append(fragment);
      normalizeNoteBlocks(holder);
      const blocks = [...holder.childNodes];
      const unit = info.unit;
      const empty = info.kind === 'p' && isBlank(info.block);
      placeAfter(unit, blocks[0]);
      blocks[0].after(...blocks.slice(1));
      if (empty) unit.remove();
      for (const block of blocks) mergeLists(block);
      const lastBlock = blocks.at(-1).isConnected ? blocks.at(-1) : editor.lastChild;
      focusUnit(isList(lastBlock) ? lastBlock.lastElementChild : lastBlock, true);
    }
    changed();
  });
  editor.addEventListener('mousedown', event => {
    const target = event.target;
    if (!(target instanceof Element)) return;
    // Yapılacak kutusu ve açılır blok oku, satırın solundaki dar alana tıklanınca değişir.
    const check = target.closest('[data-note-check]');
    if (check && target === check && event.clientX - check.getBoundingClientRect().left < 26) {
      event.preventDefault();
      checkpoint();
      check.dataset.checked = String(check.dataset.checked !== 'true');
      return changed();
    }
    const toggle = target.closest('[data-note-toggle]');
    if (toggle && (target === toggle || target.hasAttribute('data-toggle-title')) && event.clientX - toggle.getBoundingClientRect().left < 24) {
      const title = toggle.querySelector(':scope > [data-toggle-title]').getBoundingClientRect();
      if (event.clientY <= title.bottom) {
        event.preventDefault();
        checkpoint();
        toggle.dataset.open = String(toggle.dataset.open === 'false');
        return changed();
      }
    }
    if (target.tagName === 'IMG') {
      event.preventDefault();
      const range = document.createRange();
      range.selectNode(target);
      selectRange(range);
    }
  });
  editor.addEventListener('drop', event => { if (!dragged) event.preventDefault(); });
  editor.addEventListener('dragstart', event => event.preventDefault());
  editor.addEventListener('focus', markCurrent);
  editor.addEventListener('blur', () => { markCurrent(); setTimeout(() => { if (document.activeElement !== editor) { bubble.hidden = true; placeTableBar(); } }, 120); });
  const onSelection = () => {
    if (!editor.isConnected) return;
    if (slash) updateSlash();
    markCurrent();
    drawBubble();
    placeTableBar();
  };
  document.addEventListener('selectionchange', onSelection);
  const onOutside = event => {
    if (!editor.isConnected) return;
    if (list && !list.node.contains(event.target) && !handle.contains(event.target)) closeList();
  };
  document.addEventListener('mousedown', onOutside, true);
  editor.addEventListener('keydown', () => { handle.hidden = true; }, true);
  markCurrent();

  return {
    root, editor, isEmpty,
    // Sayfa kapatılırken belge düzeyindeki dinleyiciler bırakılır.
    destroy() {
      closeList();
      document.removeEventListener('selectionchange', onSelection);
      document.removeEventListener('mousedown', onOutside, true);
    },
    nodes: () => editorNodes(editor),
    focus(atEnd = false) { focusUnit(unitOf(atEnd ? editor.lastChild : editor.firstChild), atEnd); },
    // Sayfanın altındaki boşluğa tıklanınca yazmaya hazır boş bir satır bırakır.
    focusBelow() {
      const last = editor.lastElementChild;
      if (!['P', 'DIV'].includes(last.tagName) || last.hasAttribute('data-note-check') || last.hasAttribute('data-note-toggle') || !isBlank(last)) {
        checkpoint();
        editor.append(noteParagraph());
        changed();
      }
      setCaret(editor.lastElementChild);
    },
    replace(nodes) {
      checkpoint();
      editor.replaceChildren();
      insertNoteNodes(editor, nodes, images);
      normalizeNoteBlocks(editor);
      changed();
    }
  };
}
