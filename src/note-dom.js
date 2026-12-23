'use strict';
// Not gövdesi (düğüm ağacı) ile düzenleyicideki sayfa öğeleri arasındaki çeviri ve blok yardımcıları.

const NOTE_BLOCK_NAMES = new Set(['DIV', 'P', 'H2', 'H3', 'H4', 'UL', 'OL', 'BLOCKQUOTE', 'HR', 'PRE', 'ASIDE', 'TABLE']);
const NOTE_PAGE_ICON = 'M5 3h10l4 4v14H5zM14 3v5h5M8 12h8m-8 4h6';
const isNoteBlock = node => node.nodeType === Node.ELEMENT_NODE && NOTE_BLOCK_NAMES.has(node.tagName);

function noteBreak(block) {
  block.append(el('br'));
  return block;
}
const noteParagraph = () => noteBreak(el('p'));
function noteCheck(checked) {
  const block = el('div', 'note-check');
  block.dataset.noteCheck = '';
  block.dataset.checked = String(Boolean(checked));
  return block;
}
function noteToggle(open) {
  const block = el('div', 'note-toggle');
  block.dataset.noteToggle = '';
  block.dataset.open = String(open !== false);
  const title = el('div', 'note-toggle-title');
  title.dataset.toggleTitle = '';
  const body = el('div', 'note-toggle-body');
  body.dataset.toggleBody = '';
  block.append(title, body);
  return block;
}
function noteImageNode(id, url, images) {
  const image = el('img');
  image.alt = 'Not görseli';
  image.dataset.imageId = id;
  image.draggable = false;
  if (url) image.src = url;
  else if (images?.[id]) image.src = images[id];
  else api('noteImage', id).then(found => { if (found) image.src = found; }).catch(showError);
  return image;
}
// Düzenleyicideki öğeleri kaydedilecek düğüm ağacına çevirir.
// Yan yana kalan metin parçaları tek parçaya birleşir; yoksa birleştirilen iki satırın sözcükleri aramada bulunmaz.
function joinNoteText(nodes) {
  const joined = [];
  for (const node of nodes) {
    if (typeof node === 'string' && typeof joined.at(-1) === 'string') joined[joined.length - 1] += node;
    else joined.push(node);
  }
  return joined;
}
function editorNodes(parent) {
  return joinNoteText(editorNodesRaw(parent));
}
function editorNodesRaw(parent) {
  return [...parent.childNodes].flatMap(node => {
    if (node.nodeType === Node.TEXT_NODE) return node.textContent ? [node.textContent] : [];
    if (node.nodeType !== Node.ELEMENT_NODE) return [];
    if (node.hasAttribute('data-note-check')) return [{ tag: 'check', checked: node.dataset.checked === 'true', children: editorNodes(node) }];
    if (node.hasAttribute('data-note-toggle')) {
      const title = node.querySelector(':scope > [data-toggle-title]');
      const body = node.querySelector(':scope > [data-toggle-body]');
      return [{ tag: 'toggle', open: node.dataset.open !== 'false', children: [
        { tag: 'summary', children: title ? editorNodes(title) : [] }, ...(body ? editorNodes(body) : [])] }];
    }
    const tag = node.tagName.toLowerCase();
    if (tag === 'img') return node.dataset.imageId ? [{ tag, id: node.dataset.imageId }] : [];
    const children = editorNodes(node);
    return NOTE_TAGS.has(tag) ? [{ tag, ...noteStyle(tag, node.dataset.ink, node.dataset.mark, node.dataset.align), children }] : children;
  });
}
// Düğüm ağacını sayfa öğelerine çevirir. Bilinmeyen düğümler atlanır.
function insertNoteNodes(parent, nodes, images) {
  for (const node of nodes || []) {
    if (typeof node === 'string') parent.append(document.createTextNode(node));
    else if (node?.tag === 'img') parent.append(noteImageNode(node.id, '', images));
    else if (node?.tag === 'check') {
      const child = noteCheck(node.checked);
      insertNoteNodes(child, node.children, images);
      parent.append(child);
    } else if (node?.tag === 'toggle') {
      const child = noteToggle(node.open);
      const children = node.children || [];
      const titled = children[0]?.tag === 'summary';
      insertNoteNodes(child.firstChild, titled ? children[0].children : [], images);
      insertNoteNodes(child.lastChild, titled ? children.slice(1) : children, images);
      parent.append(child);
    } else if (NOTE_TAGS.has(node?.tag)) {
      const child = el(node.tag);
      Object.assign(child.dataset, noteStyle(node.tag, node.ink, node.mark, node.align));
      if (node.tag === 'th') child.scope = 'col';
      insertNoteNodes(child, node.children, images);
      parent.append(child);
    }
  }
}
// Eski notlarda üst düzeyde başıboş duran metinleri birer paragraf bloğuna sarar; boş blokları yazılabilir kılar.
// Kayıtlı veri bu aşamada değişmez; yalnızca sayfa düzenlenip kaydedilirse yeni biçimle yazılır.
function normalizeNoteBlocks(container) {
  let run = [];
  const flush = () => {
    if (run.some(node => node.nodeType === Node.ELEMENT_NODE || node.textContent.trim())) {
      const block = el('div');
      run[0].before(block);
      block.append(...run);
    } else for (const node of run) node.remove();
    run = [];
  };
  for (const node of [...container.childNodes]) {
    if (isNoteBlock(node)) flush();
    else run.push(node);
  }
  flush();
  for (const toggle of container.querySelectorAll(':scope > [data-note-toggle]')) {
    const body = toggle.querySelector(':scope > [data-toggle-body]');
    normalizeNoteBlocks(body);
  }
  if (!container.firstChild) container.append(noteParagraph());
  // Yalnızca bir görsel taşıyan satır, görsel bloğu olarak işaretlenir (kayda yazılmaz).
  for (const block of container.children) {
    if (block.tagName === 'DIV' && block.childNodes.length === 1 && block.firstChild.nodeName === 'IMG') block.classList.add('note-image');
  }
  for (const block of container.querySelectorAll('p, div, h2, h3, h4, li, blockquote, aside, td, th, pre')) {
    if (!block.firstChild && !block.hasAttribute('data-toggle-body')) noteBreak(block);
  }
}
function noteExcerpt(nodes) {
  return (nodes || []).map(node => typeof node === 'string' ? node : noteExcerpt(node.children || [])).join(' ').replace(/\s+/g, ' ').trim();
}
function readImageFile(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = () => reject(new Error('Görsel okunamadı.'));
    reader.readAsDataURL(file);
  });
}
// Başka bir yerden kopyalanan biçimli metni, izinli düğümlere indirger. Stil, bağlantı ve betikler atılır.
const NOTE_PASTE_MAP = { h1: 'h2', h2: 'h3', h3: 'h4', h4: 'h4', h5: 'h4', h6: 'h4', strong: 'b', em: 'i', strike: 's', del: 's',
  section: 'div', article: 'div', header: 'div', footer: 'div', main: 'div', figure: 'div', figcaption: 'div', dd: 'div', dt: 'div', tfoot: 'tbody' };
const NOTE_PASTE_SKIP = new Set(['script', 'style', 'head', 'title', 'meta', 'link', 'noscript', 'template', 'svg', 'iframe', 'object', 'button', 'select', 'input', 'textarea']);
function pastedNodes(parent, knownImage) {
  return [...parent.childNodes].flatMap(node => {
    if (node.nodeType === Node.TEXT_NODE) {
      const text = node.textContent.replace(/[\t\r\n ]+/g, ' ');
      return text.trim() || (text && node.previousSibling && node.nextSibling && !isPastedBlock(node.previousSibling) && !isPastedBlock(node.nextSibling)) ? [text] : [];
    }
    if (node.nodeType !== Node.ELEMENT_NODE) return [];
    const name = node.tagName.toLowerCase();
    if (NOTE_PASTE_SKIP.has(name)) return [];
    if (node.hasAttribute('data-note-check')) return [{ tag: 'check', checked: node.dataset.checked === 'true', children: pastedNodes(node, knownImage) }];
    if (node.hasAttribute('data-note-toggle')) {
      const title = node.querySelector(':scope > [data-toggle-title]');
      const body = node.querySelector(':scope > [data-toggle-body]');
      return [{ tag: 'toggle', open: true, children: [{ tag: 'summary', children: title ? pastedNodes(title, knownImage) : [] }, ...(body ? pastedNodes(body, knownImage) : [])] }];
    }
    if (name === 'img') return node.dataset.imageId && knownImage(node.dataset.imageId) ? [{ tag: 'img', id: node.dataset.imageId }] : [];
    if (name === 'pre') return [{ tag: 'pre', children: [node.textContent] }];
    const tag = NOTE_PASTE_MAP[name] || name;
    const children = pastedNodes(node, knownImage);
    if (!NOTE_TAGS.has(tag)) return children;
    if (tag === 'br' || tag === 'hr') return [{ tag, children: [] }];
    return [{ tag, ...noteStyle(tag, node.dataset.ink, node.dataset.mark, node.dataset.align), children }];
  });
}
const isPastedBlock = node => node.nodeType === Node.ELEMENT_NODE && /^(DIV|P|H[1-6]|UL|OL|LI|BLOCKQUOTE|HR|PRE|ASIDE|TABLE|SECTION|ARTICLE)$/.test(node.tagName);
const isBlockEntry = node => typeof node !== 'string' && ['div', 'p', 'h2', 'h3', 'h4', 'ul', 'ol', 'blockquote', 'hr', 'pre', 'aside', 'table', 'check', 'toggle'].includes(node.tag);
function htmlToNoteNodes(html, knownImage) {
  const parsed = new DOMParser().parseFromString(html, 'text/html');
  const nodes = pastedNodes(parsed.body, knownImage);
  if (!nodes.some(isBlockEntry)) return { inline: true, nodes };
  // Bloklar arasında kalan başıboş metinler paragrafa sarılır; tablo dışındaki tablo parçaları atılır.
  const blocks = [];
  let run = [];
  const flush = () => { if (run.some(node => typeof node !== 'string' || node.trim())) blocks.push({ tag: 'p', children: run }); run = []; };
  for (const node of nodes) {
    if (isBlockEntry(node)) { flush(); blocks.push(node); }
    else if (typeof node === 'string' || !['li', 'tr', 'td', 'th', 'thead', 'tbody'].includes(node.tag)) run.push(node);
  }
  flush();
  return { inline: false, nodes: blocks };
}
