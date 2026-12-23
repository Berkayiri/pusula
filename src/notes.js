const fs = require('node:fs');
const path = require('node:path');
const { randomUUID } = require('node:crypto');
const { NOTE_TAGS, noteStyle, noteIcon } = require('./note-format');

const imageId = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
const imageData = /^data:image\/(?:png|jpeg|gif|webp);base64,[A-Za-z0-9+/]+={0,2}$/;

function cleanNodes(nodes, depth = 0) {
  if (!Array.isArray(nodes) || depth > 35) return [];
  return nodes.slice(0, 5000).flatMap(node => {
    if (typeof node === 'string') return [node.slice(0, 150000)];
    if (node?.tag === 'img' && imageId.test(node.id)) return [{ tag: 'img', id: node.id }];
    if (node?.tag === 'check') return { tag: 'check', checked: node.checked === true, children: cleanNodes(node.children, depth + 1) };
    if (node?.tag === 'toggle') {
      // Açılır blok: ilk çocuk başlıktır (summary), kalanı açılınca görünen içeriktir.
      const children = Array.isArray(node.children) ? node.children : [];
      const titled = children[0]?.tag === 'summary';
      return { tag: 'toggle', open: node.open !== false, children: [
        { tag: 'summary', children: cleanNodes(titled ? children[0].children : [], depth + 1) }, ...cleanNodes(titled ? children.slice(1) : children, depth + 1)] };
    }
    if (!NOTE_TAGS.has(node?.tag)) return [];
    return [{ tag: node.tag, ...noteStyle(node.tag, node.ink, node.mark, node.align),
      children: cleanNodes(node.children, depth + 1) }];
  });
}
function noteText(nodes) {
  return nodes.map(node => typeof node === 'string' ? node : noteText(node.children || [])).join(' ');
}
function noteImages(nodes) {
  return nodes.flatMap(node => node?.tag === 'img' ? [node.id] : node?.children ? noteImages(node.children) : []);
}
function descendants(notes, id) {
  const found = new Set();
  let grew = true;
  while (grew) {
    grew = false;
    for (const note of notes) {
      if (note.parentId && !found.has(note.id) && (note.parentId === id || found.has(note.parentId))) {
        found.add(note.id);
        grew = true;
      }
    }
  }
  found.delete(id);
  return found;
}
function orderNotes(data) {
  if (data.notesOrdered) return false;
  // Sayfalar artık elle sıralanıyor. İlk geçişte eski görünüm (en son düzenlenen üstte) korunur.
  (data.notes ||= []).sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0));
  data.notesOrdered = true;
  return true;
}
// Notu Markdown metnine çevirir (dışa aktarma için).
function inlineMarkdown(nodes) {
  return (nodes || []).map(node => {
    if (typeof node === 'string') return node;
    const inner = inlineMarkdown(node.children);
    if (node.tag === 'br') return '\n';
    if (node.tag === 'img') return '[görsel]';
    if (!inner.trim()) return inner;
    if (['b', 'strong'].includes(node.tag)) return '**' + inner + '**';
    if (['i', 'em'].includes(node.tag)) return '*' + inner + '*';
    if (['s', 'strike', 'del'].includes(node.tag)) return '~~' + inner + '~~';
    if (node.tag === 'code') return '`' + inner + '`';
    if (node.tag === 'ul' || node.tag === 'ol') return '';
    return inner;
  }).join('');
}
const BLOCKS = new Set(['div', 'p', 'h2', 'h3', 'h4', 'ul', 'ol', 'blockquote', 'hr', 'pre', 'aside', 'table', 'check', 'toggle']);
// İç içe listeler girintiyle yazılır.
function listMarkdown(list, indent = '') {
  return (list.children || []).filter(item => item.tag === 'li').map((item, index) => {
    const mark = list.tag === 'ol' ? index + 1 + '. ' : '- ';
    const nested = (item.children || []).filter(child => child?.tag === 'ul' || child?.tag === 'ol');
    return [indent + mark + inlineMarkdown(item.children).trim(), ...nested.map(child => listMarkdown(child, indent + ' '.repeat(mark.length)))].join('\n');
  }).join('\n');
}
function blockMarkdown(nodes) {
  const out = [];
  let loose = [];
  const flush = () => { if (inlineMarkdown(loose).trim()) out.push(inlineMarkdown(loose).trim()); loose = []; };
  for (const node of nodes || []) {
    if (typeof node === 'string' || !BLOCKS.has(node.tag)) { loose.push(node); continue; }
    flush();
    const children = node.children || [];
    const text = inlineMarkdown(children).trim();
    if (node.tag === 'h2') out.push('## ' + text);
    else if (node.tag === 'h3') out.push('### ' + text);
    else if (node.tag === 'h4') out.push('#### ' + text);
    else if (node.tag === 'hr') out.push('---');
    else if (node.tag === 'check') out.push('- [' + (node.checked ? 'x' : ' ') + '] ' + text);
    else if (node.tag === 'toggle') {
      const titled = children[0]?.tag === 'summary';
      out.push(['<details>', '<summary>' + (titled ? inlineMarkdown(children[0].children).trim() : '') + '</summary>', blockMarkdown(titled ? children.slice(1) : children), '</details>'].filter(Boolean).join('\n\n'));
    }
    else if (node.tag === 'pre') out.push('```\n' + noteText(children) + '\n```');
    else if (node.tag === 'blockquote' || node.tag === 'aside') out.push(blockMarkdown(children).split('\n').map(line => '> ' + line).join('\n'));
    else if (node.tag === 'ul' || node.tag === 'ol') {
      out.push(listMarkdown(node));
    } else if (node.tag === 'table') {
      const rows = [];
      const walk = list => { for (const item of list || []) { if (item.tag === 'tr') rows.push(item); else if (item.children) walk(item.children); } };
      walk(children);
      const cells = row => '| ' + (row.children || []).filter(cell => ['td', 'th'].includes(cell.tag))
        .map(cell => inlineMarkdown(cell.children).replace(/\n/g, ' ').replace(/\|/g, '\\|').trim()).join(' | ') + ' |';
      if (rows.length) out.push([cells(rows[0]), '|' + ' --- |'.repeat((rows[0].children || []).length), ...rows.slice(1).map(cells)].join('\n'));
    } else if (children.some(child => typeof child !== 'string' && BLOCKS.has(child.tag))) out.push(blockMarkdown(children));
    else if (text) out.push(text);
  }
  flush();
  return out.filter(Boolean).join('\n\n');
}
function noteMarkdown(note) {
  const tags = note.tags?.length ? '\n\n' + note.tags.map(tag => '#' + tag.replace(/\s+/g, '-')).join(' ') : '';
  return '# ' + note.title + tags + '\n\n' + blockMarkdown(note.body) + '\n';
}
const VERSION_GAP = 10 * 60000;
function restoreVersion(data, { id, at }, now = Date.now()) {
  const note = (data.notes || []).find(item => item.id === id);
  const version = note?.versions?.find(item => item.at === at);
  if (!version) throw new Error('Bu sürüm artık bulunamıyor.');
  const current = { at: note.updatedAt || now, title: note.title, body: note.body };
  note.versions = [current, ...note.versions.filter(item => item !== version)].slice(0, 10);
  Object.assign(note, { title: version.title, body: version.body, updatedAt: now });
  return note;
}
function saveNote(data, input, directory, now = Date.now()) {
  const title = String(input.title || '').trim().slice(0, 200);
  if (!title) throw new Error('Not başlığı gerekli.');
  const body = cleanNodes(input.body);
  const old = (data.notes ||= []).find(note => note.id === input.id);
  if (input.id && !old) throw new Error('Bu sayfa artık bulunamıyor.');
  const staged = [];
  for (const id of new Set(noteImages(body))) {
    const filename = path.join(directory, id + '.json');
    if (fs.existsSync(filename)) continue;
    const url = input.images?.[id];
    if (typeof url !== 'string' || url.length > 16 * 1024 * 1024 || !imageData.test(url)) {
      throw new Error('Görsel biçimi desteklenmiyor veya dosya çok büyük.');
    }
    staged.push([filename, url]);
  }
  if (staged.length) fs.mkdirSync(directory, { recursive: true });
  const { writeJson } = require('./store');
  for (const [filename, url] of staged) writeJson(filename, url);
  // Etiket, sabitleme ve simge gönderilmezse sayfanın mevcut değerleri korunur.
  const tags = input.tags === undefined && old ? old.tags || []
    : [...new Set(String(input.tags || '').split(',').map(tag => tag.trim().slice(0, 40)).filter(Boolean))].slice(0, 20);
  const icon = noteIcon(input.icon === undefined ? old?.icon : input.icon);
  const family = old ? descendants(data.notes, old.id) : new Set();
  const requestedParent = input.parentId ?? old?.parentId ?? '';
  const parent = data.notes.find(item => item.id === requestedParent && item.id !== old?.id && !family.has(item.id));
  const requestedFolder = parent ? parent.folderId : input.folderId ?? old?.folderId;
  const folderId = (data.noteFolders || []).some(folder => folder.id === requestedFolder) ? requestedFolder : '';
  const note = { id: old?.id || randomUUID(), title, body, tags, pinned: input.pinned === undefined && old ? Boolean(old.pinned) : Boolean(input.pinned),
    updatedAt: now, folderId, parentId: parent?.id || '' };
  if (icon) note.icon = icon;
  else if (old) delete old.icon;
  // Geçmiş: içerik değiştiyse önceki hali saklanır. Sürümler arasında en az on dakika olur, en fazla on sürüm tutulur.
  if (old && JSON.stringify(old.body) !== JSON.stringify(body)) {
    const versions = old.versions || [];
    if (!versions.length || now - versions[0].at >= VERSION_GAP) {
      versions.unshift({ at: old.updatedAt || now, title: old.title, body: old.body });
    }
    note.versions = versions.slice(0, 10);
  }
  if (old) Object.assign(old, note);
  else if (parent) data.notes.push(note);
  else data.notes.unshift(note);
  for (const child of data.notes) if (family.has(child.id)) child.folderId = folderId;
  return note;
}
function saveFolder(data, input) {
  const title = String(input.title ?? '').trim().slice(0, 100);
  if (!title) throw new Error('Klasör adı gerekli.');
  const folders = data.noteFolders ||= [];
  const existing = folders.find(folder => folder.id === input.id);
  if (input.id && !existing) throw new Error('Klasör artık bulunamıyor.');
  if (existing) existing.title = title;
  else folders.push({ id: randomUUID(), title });
  return existing || folders.at(-1);
}
function removeFolder(data, id) {
  data.noteFolders = (data.noteFolders || []).filter(folder => folder.id !== id);
  const notes = [...(data.notes || []), ...(data.trash || []).filter(row => row.type === 'note').map(row => row.item)];
  for (const note of notes) if (note.folderId === id) note.folderId = '';
}
function moveNote(data, { id, folderId }) {
  const note = (data.notes || []).find(item => item.id === id);
  if (!note) throw new Error('Sayfa artık bulunamıyor.');
  if (folderId && !(data.noteFolders || []).some(folder => folder.id === folderId)) throw new Error('Klasör artık bulunamıyor.');
  if ((note.folderId || '') === (folderId || '')) return;
  const family = descendants(data.notes, id);
  note.parentId = '';
  for (const item of data.notes) if (item === note || family.has(item.id)) item.folderId = folderId || '';
}
// Sayfanın içeriğine dokunmadan sabitleme ya da simgesini değiştirir (düzenleme tarihi ve geçmiş etkilenmez).
function patchNote(data, input) {
  const note = (data.notes || []).find(item => item.id === input?.id);
  if (!note) throw new Error('Sayfa artık bulunamıyor.');
  if (typeof input.pinned === 'boolean') note.pinned = input.pinned;
  if (input.icon !== undefined) {
    const icon = noteIcon(input.icon);
    if (icon) note.icon = icon;
    else delete note.icon;
  }
  return note;
}
// Ağaçta sürükleyip bırakma: sayfayı başka bir sayfanın önüne ya da arkasına (kardeşi olarak), içine (alt sayfası olarak)
// veya bir klasörün köküne taşır. Alt sayfalar üst sayfayla birlikte gider; sayfa kendi alt sayfasının içine giremez.
function arrangeNote(data, { id, targetId, position, folderId }) {
  const notes = data.notes || [];
  const note = notes.find(item => item.id === id);
  if (!note) throw new Error('Sayfa artık bulunamıyor.');
  const family = descendants(notes, id);
  let parentId = '';
  let folder = '';
  if (targetId) {
    const target = notes.find(item => item.id === targetId);
    if (!target) throw new Error('Hedef sayfa artık bulunamıyor.');
    if (target === note || family.has(target.id)) throw new Error('Bir sayfa kendisinin ya da alt sayfasının içine taşınamaz.');
    folder = target.folderId || '';
    notes.splice(notes.indexOf(note), 1);
    if (position === 'inside') {
      parentId = target.id;
      notes.push(note);
    } else {
      parentId = notes.some(item => item.id === target.parentId) ? target.parentId : '';
      notes.splice(notes.indexOf(target) + (position === 'after' ? 1 : 0), 0, note);
    }
  } else {
    if (folderId && !(data.noteFolders || []).some(item => item.id === folderId)) throw new Error('Klasör artık bulunamıyor.');
    folder = folderId || '';
    notes.splice(notes.indexOf(note), 1);
    notes.push(note);
  }
  note.parentId = parentId;
  for (const item of notes) if (item === note || family.has(item.id)) item.folderId = folder;
  return note;
}
function readImage(directory, id) {
  if (!imageId.test(id)) return null;
  return require('./store').readJson(path.join(directory, id + '.json'), null);
}
module.exports = { descendants, orderNotes, cleanNodes, noteText, noteImages, saveNote, patchNote, arrangeNote, readImage, imageId, saveFolder, removeFolder, moveNote, restoreVersion, noteMarkdown };
