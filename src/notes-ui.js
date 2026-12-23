'use strict';
// Notlar bölümü: solda sayfa ağacı (klasörler, iç içe sayfalar, arama), sağda sade ve geniş bir yazı sayfası.

let noteDraft;
let noteQuery = '';
let noteTag = '';
let noteTreeHidden = false;
let noteTreeBox;
let noteTreeScroll = 0;
let noteTreeDrag;
const collapsedNotes = new Set();
const collapsedFolders = new Set();
const UNTITLED = 'Başlıksız';

const noteById = id => state.notes.find(note => note.id === id);
const noteImageIds = nodes => (nodes || []).flatMap(node => node?.tag === 'img' ? [node.id] : node?.children ? noteImageIds(node.children) : []);
function noteFamily(id) {
  const found = new Set();
  let grew = true;
  while (grew) {
    grew = false;
    for (const note of state.notes) {
      if (note.parentId && !found.has(note.id) && (note.parentId === id || found.has(note.parentId))) {
        found.add(note.id);
        grew = true;
      }
    }
  }
  found.delete(id);
  return found;
}
// Sayfanın üst sayfaları, en üsttekinden başlayarak.
function noteAncestors(parentId) {
  const chain = [];
  const seen = new Set();
  for (let current = noteById(parentId); current && !seen.has(current.id); current = noteById(current.parentId)) {
    seen.add(current.id);
    chain.unshift(current);
  }
  return chain;
}
function noteStamp(time) {
  const date = new Date(time);
  const day = localDate(date);
  const clock = date.toLocaleTimeString('tr-TR', { hour: '2-digit', minute: '2-digit' });
  if (day === today()) return 'bugün ' + clock;
  if (day === daysAfter(today(), -1)) return 'dün ' + clock;
  return date.toLocaleDateString('tr-TR', { day: 'numeric', month: 'long', ...(date.getFullYear() === new Date().getFullYear() ? {} : { year: 'numeric' }) });
}
function noteIconNode(note, className) {
  const icon = el('span', className);
  if (note?.icon) icon.textContent = note.icon;
  else icon.append(noteGlyph('page'));
  return icon;
}
function closeDraft() {
  if (!noteDraft) return;
  clearTimeout(noteDraft.timer);
  noteDraft.editor?.destroy();
  noteDraft = undefined;
}
function resetNotesView() {
  closeDraft();
  noteQuery = '';
  noteTag = '';
}

// --- kaydetme: yazmayı bıraktıktan kısa süre sonra sayfa kendiliğinden kaydedilir; ekran yeniden çizilmez, imleç yerinde kalır.
function draftPayload(draft) {
  const stored = draft.id && noteById(draft.id);
  const payload = { id: draft.id, title: draft.title.trim() || UNTITLED, tags: draft.tags.join(', ') };
  if (!draft.id) Object.assign(payload, { folderId: draft.folderId, parentId: draft.parentId, pinned: draft.pinned, icon: draft.icon });
  // İçeriğe dokunulmadıysa kayıtlı gövde aynen geri gönderilir; böylece eski notlar yalnızca başlık değişti diye yeniden biçimlenmez.
  if (stored && !draft.bodyDirty) payload.body = stored.body;
  else {
    payload.body = draft.editor.nodes();
    payload.images = {};
    for (const image of draft.editor.editor.querySelectorAll('img[data-image-id]')) {
      const id = image.dataset.imageId;
      if (!draft.onDisk.has(id) && image.src.startsWith('data:')) payload.images[id] = image.src;
    }
  }
  return payload;
}
async function writeDraft(draft) {
  const revision = draft.revision;
  const payload = draftPayload(draft);
  const saved = await api('noteSave', payload);
  draft.created = !draft.id;
  Object.assign(draft, { id: saved.id, folderId: saved.folderId || '', parentId: saved.parentId || '' });
  if (payload.images) draft.onDisk = new Set(noteImageIds(saved.body));
  if (revision === draft.revision) draft.dirty = draft.bodyDirty = false;
  await sync();
}
function saveDraft(draft) {
  if (draft.saving) return draft.saving.catch(() => {}).then(() => saveDraft(draft));
  if (!draft.dirty) return Promise.resolve();
  clearTimeout(draft.timer);
  draft.failed = false;
  draft.saving = writeDraft(draft).catch(error => { draft.failed = true; throw error; }).finally(() => {
    draft.saving = undefined;
    if (noteDraft !== draft || !state) return;
    refreshPage(draft);
    const drawn = draft.title + '|' + draft.id;
    if (draft.drawn !== drawn || draft.created) drawTree();
    draft.drawn = drawn;
    draft.created = false;
    if (draft.dirty && !draft.failed) scheduleSave(draft);
  });
  showNoteStatus(draft);
  return draft.saving;
}
function scheduleSave(draft) {
  clearTimeout(draft.timer);
  // Kilitliyken (state yok) kayıt denenmez; kilit açılınca sayfa yeniden çizilirken sıraya girer.
  draft.timer = setTimeout(() => { if (state) saveDraft(draft).catch(() => {}); }, 1200);
}
function touchDraft(draft, body) {
  draft.dirty = true;
  if (body) draft.bodyDirty = true;
  draft.revision += 1;
  draft.failed = false;
  showNoteStatus(draft);
  scheduleSave(draft);
}
function showNoteStatus(draft) {
  const status = draft.view?.status;
  if (!status) return;
  const stored = draft.id && noteById(draft.id);
  status.classList.toggle('failed', Boolean(draft.failed));
  if (draft.failed) status.textContent = 'Kaydedilemedi · yazınca yeniden denenir';
  else if (draft.saving || draft.dirty) status.textContent = 'Kaydediliyor…';
  else if (!stored) status.textContent = 'Yeni sayfa';
  else status.textContent = 'Kaydedildi · son düzenleme ' + noteStamp(stored.updatedAt);
}
// Açık sayfadan ayrılmadan önce bekleyen değişiklikler kaydedilir.
async function leaveDraft(next) {
  const draft = noteDraft;
  if (draft) {
    try { await saveDraft(draft); }
    catch (error) {
      confirmAction('Sayfa kaydedilemedi', 'Son değişiklikler kaydedilemedi. Kaydedilmeden bırakılsın mı?', () => { closeDraft(); return next(); });
      return;
    }
    closeDraft();
  }
  return next();
}
function makeDraft(note, parent, folderId) {
  return {
    id: note?.id, title: note && note.title !== UNTITLED ? note.title : '', tags: [...(note?.tags || [])], pinned: Boolean(note?.pinned), icon: note?.icon || '',
    folderId: note ? note.folderId || '' : parent ? parent.folderId || '' : folderId || '', parentId: note ? note.parentId || '' : parent?.id || '',
    images: {}, onDisk: new Set(noteImageIds(note?.body)), dirty: false, bodyDirty: false, revision: 0, scroll: 0, drawn: note ? note.title + '|' + note.id : ''
  };
}
function openNote(note, parent, { folderId, template } = {}) {
  if (note?.id && noteDraft?.id === note.id) return;
  return leaveDraft(() => {
    noteDraft = makeDraft(note, parent, folderId);
    if (parent) collapsedNotes.delete(parent.id);
    if (!note && folderId) collapsedFolders.delete(folderId);
    render();
    if (template) applyTemplate(noteDraft, template);
    if (!note) noteDraft.view?.title.focus();
  });
}
async function editNote(note, parent) {
  await go('notes');
  return openNote(note, parent);
}
function showNotesHome() {
  return leaveDraft(() => render());
}
function applyTemplate(draft, [name, , blocks, icon]) {
  draft.editor.replace(structuredClone(blocks));
  if (!draft.title.trim()) {
    draft.title = name;
    draft.view.title.textContent = name;
  }
  if (!draft.icon && icon) setDraftIcon(draft, icon).catch(showError);
  touchDraft(draft, true);
  refreshPage(draft);
  drawTree();
}

// --- sayfa üzerindeki küçük işlemler (içeriğe dokunmaz)
async function patchNote(id, patch) {
  await api('notePatch', { id, ...patch });
  await sync();
  if (noteDraft?.id === id) {
    Object.assign(noteDraft, patch);
    refreshPage(noteDraft);
  }
  drawTree();
}
async function setDraftIcon(draft, icon) {
  if (draft.id) return patchNote(draft.id, { icon });
  draft.icon = icon;
  refreshPage(draft);
  drawTree();
}
async function setDraftPinned(draft, pinned) {
  if (draft.id) return patchNote(draft.id, { pinned });
  draft.pinned = pinned;
  refreshPage(draft);
}
async function arrangeNote(input) {
  await api('noteArrange', input);
  await sync();
  if (input.position === 'inside') collapsedNotes.delete(input.targetId);
  const open = noteDraft?.id && noteById(noteDraft.id);
  if (open) {
    Object.assign(noteDraft, { folderId: open.folderId || '', parentId: open.parentId || '' });
    refreshPage(noteDraft);
  }
  drawTree();
}
function removeNote(note) {
  const family = noteFamily(note.id);
  const message = family.size ? 'Bu sayfa ve içindeki ' + family.size + ' alt sayfa Çöp Kutusu’na taşınsın mı?' : 'Sayfa Çöp Kutusu’na taşınsın mı?';
  confirmAction('Sayfayı sil', message + ' Çöp Kutusu’ndan geri alabilirsin.', async () => {
    const open = noteDraft;
    const closing = open?.id && (open.id === note.id || family.has(open.id));
    if (closing) {
      clearTimeout(open.timer);
      await open.saving?.catch(() => {});
      closeDraft();
    }
    await api('noteDelete', note.id);
    await sync();
    render();
    notify('Sayfa Çöp Kutusu’na taşındı.', 1800);
  });
}
function moveDialog(note) {
  const body = openModal('Sayfayı taşı');
  const form = el('form');
  const family = noteFamily(note.id);
  const folderSelect = select('folderId', noteFolderOf(note)?.id || '', [['', 'Klasörsüz'], ...state.noteFolders.map(item => [item.id, item.title])]);
  const parentSelect = select('parentId', noteById(note.parentId)?.id || '', [['', 'Yok · en üst düzey'],
    ...state.notes.filter(item => item.id !== note.id && !family.has(item.id)).map(item => [item.id, [...noteAncestors(item.parentId), item].map(step => step.title).join(' / ')])]);
  function followParent() {
    const chosen = noteById(parentSelect.value);
    if (chosen) folderSelect.value = noteFolderOf(chosen)?.id || '';
    folderSelect.disabled = Boolean(chosen);
  }
  parentSelect.addEventListener('change', followParent);
  followParent();
  form.append(el('p', 'muted', 'Alt sayfalar bu sayfayla birlikte taşınır.'), field('Üst sayfa', parentSelect), field('Klasör', folderSelect));
  saveButtons(form, 'Taşı');
  formSubmit(form, async () => {
    const parentId = parentSelect.value;
    const folderId = folderSelect.value;
    if (parentId !== (noteById(note.parentId)?.id || '')) await arrangeNote(parentId ? { id: note.id, targetId: parentId, position: 'inside' } : { id: note.id, folderId });
    else if (!parentId && folderId !== (noteFolderOf(note)?.id || '')) await arrangeNote({ id: note.id, folderId });
    modal.close();
  });
  body.append(form);
}
const noteFolderOf = note => state.noteFolders.find(folder => folder.id === note?.folderId);
function editFolder(folder = {}) {
  const body = openModal(folder.id ? 'Klasörü yeniden adlandır' : 'Yeni klasör');
  const form = el('form');
  const title = input('title', folder.title);
  title.maxLength = 100;
  title.required = true;
  form.append(field('Klasör adı', title));
  saveButtons(form);
  formSubmit(form, async () => {
    const saved = await api('noteFolderSave', { id: folder.id, title: title.value });
    await sync();
    collapsedFolders.delete(saved.id);
    modal.close();
    if (noteDraft) refreshPage(noteDraft);
    drawTree();
  });
  body.append(form);
  title.focus();
}
function removeFolder(folder) {
  confirmAction('Klasörü kaldır', 'Klasör kaldırılır; içindeki sayfalar silinmez, “Sayfalar” bölümüne taşınır. Devam edilsin mi?', async () => {
    await api('noteFolderRemove', folder.id);
    await sync();
    if (noteDraft?.folderId === folder.id) noteDraft.folderId = '';
    if (noteDraft) refreshPage(noteDraft);
    drawTree();
  });
}
function historyDialog(draft) {
  const versions = noteById(draft.id)?.versions || [];
  const body = openModal('Sayfa geçmişi');
  body.append(el('p', 'muted', versions.length ? 'Sayfanın önceki halleri. Birine dönersen şimdiki hali de geçmişe eklenir.'
    : 'Henüz geçmiş yok. Sayfayı düzenledikçe önceki halleri burada birikir (en fazla on tane).'));
  const list = el('div', 'note-history');
  for (const version of versions) {
    const row = el('div', 'note-history-row');
    const text = el('div', 'note-history-copy');
    text.append(el('strong', '', new Date(version.at).toLocaleString('tr-TR', { dateStyle: 'long', timeStyle: 'short' })),
      el('small', 'muted', version.title + ' · ' + (noteExcerpt(version.body).slice(0, 140) || 'Boş sayfa')));
    row.append(text, button('Bu hale dön', async () => {
      await saveDraft(draft);
      const restored = await api('noteRestoreVersion', { id: draft.id, at: version.at });
      await sync();
      modal.close();
      closeDraft();
      await openNote(noteById(restored.id));
      notify('Sayfa önceki haline döndü.', 1800);
    }));
    list.append(row);
  }
  body.append(list, button('Kapat', () => modal.close()));
}
async function exportNote(draft, format) {
  if (!draft.id && !draft.dirty) return notify('Boş sayfa dışa aktarılamaz. Önce bir şeyler yaz.', 2400);
  await saveDraft(draft);
  closeFloating();
  draft.editor.editor.blur();
  window.getSelection().removeAllRanges();
  if (await api('noteExport', { id: draft.id, format })) notify('Sayfa dışa aktarıldı.');
}
function pageMenu(anchor, note, inPage) {
  const draft = inPage ? noteDraft : null;
  const pinned = draft ? draft.pinned : note.pinned;
  const items = [];
  if (!inPage) items.push(['Aç', 'page', () => openNote(note)]);
  if (note) items.push(['Alt sayfa ekle', 'plus', () => openNote(undefined, note)]);
  items.push([pinned ? 'Sabitlemeyi kaldır' : 'Sabitle', 'pin', () => draft ? setDraftPinned(draft, !pinned) : patchNote(note.id, { pinned: !pinned })],
    ['Simgeyi değiştir', 'smile', () => pickEmoji(anchor, draft ? draft.icon : note.icon, icon => draft ? setDraftIcon(draft, icon) : patchNote(note.id, { icon }))]);
  if (note) items.push(['Taşı…', 'move', () => moveDialog(note)]);
  if (draft) {
    items.push(['Şablon uygula', 'template', () => {
      if (!draft.editor.isEmpty()) return notify('Şablon yalnızca boş sayfaya uygulanır.', 2200);
      chooseNoteTemplate(template => { if (noteDraft === draft) applyTemplate(draft, template); });
    }]);
    if (note) items.push(['Sayfa geçmişi', 'history', () => historyDialog(draft), { hint: String(note.versions?.length || 0) }]);
    items.push(null, ['PDF olarak dışa aktar', 'pdf', () => exportNote(draft, 'pdf')], ['Markdown olarak dışa aktar', 'page', () => exportNote(draft, 'md')]);
  }
  items.push(null);
  if (note) items.push(['Sil', 'trash', () => removeNote(note), { danger: true }]);
  else items.push(['Vazgeç ve kapat', 'close', () => { closeDraft(); render(); }, { danger: true }]);
  openMenu(anchor, items, { align: 'end' });
}

// --- sol taraf: sayfa ağacı
function treeCaption(text, ...tools) {
  const row = el('div', 'tree-caption');
  row.append(el('span', '', text));
  if (tools.length) {
    const box = el('span', 'tree-tools');
    box.append(...tools);
    row.append(box);
  }
  return row;
}
// Sürüklenen sayfanın bırakılabileceği hedefler: bir sayfa (önüne, içine, arkasına), bir klasör ya da "Sayfalar" başlığı.
function clearTreeDrop() {
  for (const node of noteTreeBox?.querySelectorAll('[data-drop]') || []) delete node.dataset.drop;
}
function treeDropTarget(row, place, drop) {
  row.addEventListener('dragover', event => {
    const position = noteTreeDrag && place(event);
    if (!position) return;
    event.preventDefault();
    event.dataTransfer.dropEffect = 'move';
    if (row.dataset.drop !== position) { clearTreeDrop(); row.dataset.drop = position; }
  });
  row.addEventListener('dragleave', event => { if (!row.contains(event.relatedTarget) && noteTreeDrag) delete row.dataset.drop; });
  row.addEventListener('drop', event => {
    const position = noteTreeDrag && place(event);
    if (!position) return;
    event.preventDefault();
    const id = noteTreeDrag;
    noteTreeDrag = undefined;
    clearTreeDrop();
    Promise.resolve(drop(id, position)).catch(showError);
  });
}
function pageRow(note, depth, flat) {
  const row = el('div', 'tree-row');
  row.dataset.id = note.id;
  row.style.setProperty('--depth', depth);
  row.tabIndex = 0;
  row.setAttribute('role', 'treeitem');
  if (noteDraft?.id === note.id) row.setAttribute('aria-current', 'page');
  const kids = !flat && (state.notes.some(item => item.parentId === note.id) || (noteDraft && !noteDraft.id && noteDraft.parentId === note.id));
  const closed = collapsedNotes.has(note.id);
  const twist = glyphButton('chevron', closed ? 'Alt sayfaları göster' : 'Alt sayfaları gizle', () => {
    if (closed) collapsedNotes.delete(note.id);
    else collapsedNotes.add(note.id);
    drawTree();
  }, 'tree-twist');
  twist.setAttribute('aria-expanded', String(!closed));
  twist.tabIndex = -1;
  if (!kids) twist.classList.add('none');
  const more = glyphButton('dots', 'Sayfa seçenekleri', () => pageMenu(more, note));
  const add = glyphButton('plus', 'İçine alt sayfa ekle', () => openNote(undefined, note));
  const tools = el('span', 'tree-tools');
  for (const control of [add, more]) control.tabIndex = -1;
  tools.append(add, more);
  const title = el('span', 'tree-title', note.title);
  row.append(twist, noteIconNode(note, 'tree-icon'), title, tools);
  row.title = note.title;
  if (flat && noteQuery) {
    const place = [noteFolderOf(note)?.title, ...noteAncestors(note.parentId).map(item => item.title)].filter(Boolean).join(' / ');
    if (place) title.append(el('small', 'tree-place', place));
  }
  row.addEventListener('click', event => { if (!event.target.closest('button')) Promise.resolve(openNote(note)).catch(showError); });
  row.addEventListener('contextmenu', event => { event.preventDefault(); pageMenu({ x: event.clientX, y: event.clientY }, note); });
  row.addEventListener('keydown', event => {
    if (event.target !== row) return;
    if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); Promise.resolve(openNote(note)).catch(showError); }
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault();
      const rows = [...noteTreeBox.querySelectorAll('.tree-row[tabindex]')];
      rows[rows.indexOf(row) + (event.key === 'ArrowDown' ? 1 : -1)]?.focus();
    }
    if (event.key === 'ArrowRight' && kids && closed) { collapsedNotes.delete(note.id); drawTree(); noteTreeBox.querySelector('[data-id="' + note.id + '"]')?.focus(); }
    if (event.key === 'ArrowLeft' && kids && !closed) { collapsedNotes.add(note.id); drawTree(); noteTreeBox.querySelector('[data-id="' + note.id + '"]')?.focus(); }
  });
  if (flat) return row;
  row.draggable = true;
  row.addEventListener('dragstart', event => {
    noteTreeDrag = note.id;
    event.dataTransfer.setData('text/plain', note.title);
    event.dataTransfer.effectAllowed = 'move';
    row.classList.add('tree-dragging');
  });
  row.addEventListener('dragend', () => {
    noteTreeDrag = undefined;
    row.classList.remove('tree-dragging');
    clearTreeDrop();
  });
  treeDropTarget(row, event => {
    if (noteTreeDrag === note.id || noteFamily(noteTreeDrag).has(note.id)) return '';
    const box = row.getBoundingClientRect();
    const part = (event.clientY - box.top) / box.height;
    return part < 0.28 ? 'before' : part > 0.72 ? 'after' : 'inside';
  }, (id, position) => arrangeNote({ id, targetId: note.id, position }));
  return row;
}
function ghostRow(depth) {
  const row = el('div', 'tree-row tree-ghost');
  row.style.setProperty('--depth', depth);
  row.setAttribute('aria-current', 'page');
  const twist = el('span', 'tree-twist none');
  row.append(twist, noteIconNode(noteDraft, 'tree-icon'), el('span', 'tree-title', noteDraft.title.trim() || 'Yeni sayfa'));
  return row;
}
function folderRow(folder, count) {
  const row = el('div', 'tree-row tree-folder');
  row.dataset.folder = folder.id;
  row.style.setProperty('--depth', 0);
  row.tabIndex = 0;
  const closed = collapsedFolders.has(folder.id);
  const flip = () => {
    if (closed) collapsedFolders.delete(folder.id);
    else collapsedFolders.add(folder.id);
    drawTree();
  };
  const twist = glyphButton('chevron', closed ? 'Klasörü aç' : 'Klasörü kapat', flip, 'tree-twist');
  twist.setAttribute('aria-expanded', String(!closed));
  twist.tabIndex = -1;
  const menu = () => openMenu(more, [
    ['Bu klasöre yeni sayfa', 'plus', () => openNote(undefined, undefined, { folderId: folder.id })],
    ['Yeniden adlandır', 'edit', () => editFolder(folder)],
    null,
    ['Klasörü kaldır', 'trash', () => removeFolder(folder), { danger: true }]
  ], { align: 'end' });
  const more = glyphButton('dots', 'Klasör seçenekleri', menu);
  const add = glyphButton('plus', 'Bu klasöre yeni sayfa', () => openNote(undefined, undefined, { folderId: folder.id }));
  for (const control of [add, more]) control.tabIndex = -1;
  const tools = el('span', 'tree-tools');
  tools.append(add, more);
  const icon = el('span', 'tree-icon');
  icon.append(noteGlyph('folder'));
  row.append(twist, icon, el('span', 'tree-title', folder.title), el('span', 'tree-count', String(count)), tools);
  row.title = folder.title;
  row.addEventListener('click', event => { if (!event.target.closest('button')) flip(); });
  row.addEventListener('contextmenu', event => { event.preventDefault(); menu(); });
  row.addEventListener('keydown', event => { if (event.target === row && (event.key === 'Enter' || event.key === ' ')) { event.preventDefault(); flip(); } });
  sortable(row, folder.id, 'noteFolders', async (id, targetId, after) => {
    await api('reorder', { kind: 'noteFolders', id, targetId, after });
    await sync();
    drawTree();
  });
  treeDropTarget(row, () => 'inside', id => { collapsedFolders.delete(folder.id); return arrangeNote({ id, folderId: folder.id }); });
  return row;
}
function drawTree() {
  const box = noteTreeBox;
  if (!box?.isConnected || !state) return;
  const keep = box.scrollTop;
  box.replaceChildren();
  const notes = state.notes;
  const ids = new Set(notes.map(note => note.id));
  const folders = new Set(state.noteFolders.map(folder => folder.id));
  const folderOf = note => folders.has(note.folderId) ? note.folderId : '';
  const tagBar = noteTreeBox.parentNode.querySelector('.notes-tag-filter');
  const allTags = [...new Set(notes.flatMap(note => note.tags))];
  if (!allTags.includes(noteTag)) noteTag = '';
  tagBar.hidden = !noteTag;
  tagBar.replaceChildren();
  if (noteTag) tagBar.append(el('span', 'tag-chip', '#' + noteTag), button('Süzgeci kaldır', () => { noteTag = ''; drawTree(); }, 'tree-link'));
  noteTreeBox.parentNode.querySelector('.notes-tag-button').hidden = !allTags.length;
  const query = plainSearch(noteQuery.trim());
  if (query || noteTag) {
    const found = notes.filter(note => (!noteTag || note.tags.includes(noteTag)) &&
      (!query || plainSearch(note.title + ' ' + note.tags.join(' ') + ' ' + noteExcerpt(note.body)).includes(query)));
    box.append(treeCaption(found.length ? found.length + ' sonuç' : 'Sonuç yok'));
    for (const note of found) box.append(pageRow(note, 0, true));
    if (!found.length) box.append(el('p', 'tree-empty', 'Başka bir sözcük dene ya da aramayı temizle.'));
    return;
  }
  const ghost = noteDraft && !noteDraft.id ? noteDraft : null;
  const ghostParent = ghost && ids.has(ghost.parentId) ? ghost.parentId : '';
  const ghostFolder = ghost && !ghostParent ? (folders.has(ghost.folderId) ? ghost.folderId : '') : null;
  const branch = (note, depth, seen) => {
    box.append(pageRow(note, depth));
    if (collapsedNotes.has(note.id) || seen.has(note.id)) return;
    const next = new Set(seen).add(note.id);
    for (const child of notes.filter(item => item.parentId === note.id)) branch(child, depth + 1, next);
    if (ghostParent === note.id) box.append(ghostRow(depth + 1));
  };
  const pinned = notes.filter(note => note.pinned);
  if (pinned.length) {
    box.append(treeCaption('Sabitlenenler'));
    for (const note of pinned) box.append(pageRow(note, 0, true));
  }
  const roots = notes.filter(note => !note.parentId || !ids.has(note.parentId));
  const loose = treeCaption('Sayfalar', glyphButton('plus', 'Yeni sayfa', () => openNote()));
  treeDropTarget(loose, () => 'inside', id => arrangeNote({ id, folderId: '' }));
  box.append(loose);
  if (ghostFolder === '') box.append(ghostRow(0));
  const unfiled = roots.filter(note => !folderOf(note));
  for (const note of unfiled) branch(note, 0, new Set());
  if (!unfiled.length && ghostFolder !== '') box.append(el('p', 'tree-empty', notes.length ? 'Klasörsüz sayfa yok.' : 'Henüz sayfa yok. + ile ilk sayfanı aç.'));
  box.append(treeCaption('Klasörler', glyphButton('plus', 'Yeni klasör', () => editFolder())));
  if (!state.noteFolders.length) box.append(el('p', 'tree-empty', 'Sayfalarını konularına göre klasörlere ayırabilirsin.'));
  for (const folder of state.noteFolders) {
    const inside = roots.filter(note => folderOf(note) === folder.id);
    box.append(folderRow(folder, notes.filter(note => folderOf(note) === folder.id).length));
    if (collapsedFolders.has(folder.id)) continue;
    if (ghostFolder === folder.id) box.append(ghostRow(1));
    for (const note of inside) branch(note, 1, new Set());
    if (!inside.length && ghostFolder !== folder.id) {
      const empty = el('p', 'tree-empty', 'Boş klasör');
      empty.style.setProperty('--depth', 1);
      box.append(empty);
    }
  }
  box.scrollTop = keep;
}
function buildTree() {
  const pane = el('aside', 'notes-tree');
  pane.setAttribute('aria-label', 'Sayfa ağacı');
  const head = el('div', 'notes-tree-head');
  const search = el('label', 'notes-search');
  const field = input('noteSearch', noteQuery, 'search');
  field.placeholder = 'Sayfalarda ara';
  field.setAttribute('aria-label', 'Sayfalarda ara');
  field.addEventListener('input', () => { noteQuery = field.value; drawTree(); });
  field.addEventListener('keydown', event => {
    if (event.key === 'ArrowDown') { event.preventDefault(); noteTreeBox.querySelector('.tree-row[tabindex]')?.focus(); }
    if (event.key === 'Escape' && field.value) { event.stopPropagation(); field.value = noteQuery = ''; drawTree(); }
  });
  search.append(noteGlyph('search'), field);
  const tagButton = glyphButton('tag', 'Etikete göre süz', () => {
    const tags = [...new Set(state.notes.flatMap(note => note.tags))].sort((a, b) => a.localeCompare(b, 'tr'));
    openMenu(tagButton, ['Etikete göre süz', ...tags.map(tag => ['#' + tag, noteTag === tag ? 'pin' : '', () => { noteTag = noteTag === tag ? '' : tag; drawTree(); },
      { hint: String(state.notes.filter(note => note.tags.includes(tag)).length) }])], { align: 'end' });
  }, 'notes-tag-button');
  head.append(search, tagButton, glyphButton('edit', 'Yeni sayfa', () => openNote(), 'notes-new'));
  const tagBar = el('div', 'notes-tag-filter');
  tagBar.hidden = true;
  noteTreeBox = el('div', 'notes-tree-body');
  noteTreeBox.setAttribute('role', 'tree');
  noteTreeBox.addEventListener('scroll', () => { noteTreeScroll = noteTreeBox.scrollTop; });
  pane.append(head, tagBar, noteTreeBox);
  return pane;
}

// --- sağ taraf: sayfa
function toggleNoteTree() {
  noteTreeHidden = !noteTreeHidden;
  content.querySelector('.notes-shell')?.classList.toggle('tree-hidden', noteTreeHidden);
}
function noteTopBar() {
  const top = el('header', 'note-top');
  const crumbs = el('div', 'note-crumbs');
  crumbs.setAttribute('role', 'navigation');
  crumbs.setAttribute('aria-label', 'Sayfanın yeri');
  const left = el('div', 'note-top-side');
  left.append(glyphButton('panel', 'Sayfa ağacını gizle ya da göster', toggleNoteTree, 'note-top-button'), crumbs);
  const right = el('div', 'note-top-side note-top-tools');
  top.append(left, right);
  return { top, crumbs, right };
}
function buildPage(draft) {
  const stored = draft.id && noteById(draft.id);
  const { top, crumbs, right } = noteTopBar();
  const status = el('span', 'note-status');
  status.setAttribute('role', 'status');
  const pin = glyphButton('pin', 'Sabitle', () => setDraftPinned(draft, !draft.pinned), 'note-top-button note-pin');
  const more = glyphButton('dots', 'Sayfa seçenekleri', () => pageMenu(more, draft.id ? noteById(draft.id) : null, true), 'note-top-button');
  right.append(status, pin, more);

  const scroll = el('div', 'note-scroll');
  scroll.addEventListener('scroll', () => { draft.scroll = scroll.scrollTop; });
  const page = el('article', 'note-page');
  const head = el('div', 'note-page-head');
  const icon = button('', () => pickEmoji(icon, draft.icon, chosen => setDraftIcon(draft, chosen)), 'note-page-icon');
  const title = el('h1', 'note-page-title');
  title.id = 'note-page-title';
  title.contentEditable = 'plaintext-only';
  title.spellcheck = false;
  title.dataset.placeholder = UNTITLED;
  title.setAttribute('role', 'textbox');
  title.setAttribute('aria-label', 'Sayfa başlığı');
  title.textContent = draft.title;
  const editor = createNoteEditor({ body: stored?.body || [], images: draft.images, onChange: () => touchDraft(draft, true),
    onLeaveUp: () => {
      title.focus();
      const range = document.createRange();
      range.selectNodeContents(title);
      range.collapse(false);
      const selection = window.getSelection();
      selection.removeAllRanges();
      selection.addRange(range);
    } });
  draft.editor = editor;
  title.addEventListener('input', () => {
    let text = title.textContent.replace(/[\r\n]+/g, ' ');
    if (text.length > 200) text = text.slice(0, 200);
    if (text !== title.textContent || !text) title.textContent = text;
    draft.title = text;
    touchDraft(draft, false);
    for (const current of noteTreeBox?.querySelectorAll('.tree-row[aria-current="page"] .tree-title') || []) {
      if (!current.querySelector('small')) current.textContent = text.trim() || (draft.id ? UNTITLED : 'Yeni sayfa');
    }
    const last = crumbs.querySelector('.note-crumb-current');
    if (last) last.textContent = text.trim() || UNTITLED;
  });
  title.addEventListener('keydown', event => {
    if (event.key === 'Enter' || event.key === 'ArrowDown') {
      if (event.isComposing) return;
      event.preventDefault();
      editor.focus(false);
    }
  });
  const tags = el('div', 'note-tags');
  head.append(icon, title, tags);
  const tail = el('div', 'note-tail');
  tail.addEventListener('mousedown', event => { event.preventDefault(); editor.focusBelow(); });
  const subpages = el('section', 'note-subpages');
  page.append(head, editor.root, tail, subpages);
  scroll.append(page);
  page.addEventListener('keydown', event => {
    if ((event.ctrlKey || event.metaKey) && !event.shiftKey && !event.altKey && event.key.toLowerCase() === 's') {
      event.preventDefault();
      saveDraft(draft).then(() => notify('Sayfa kaydedildi.', 1300), showError);
    }
  });
  draft.view = { top, crumbs, status, pin, scroll, page, head, icon, title, tags, subpages };
}
function crumb(text, callback, current) {
  const node = callback ? button(text, callback, 'note-crumb') : el('span', 'note-crumb' + (current ? ' note-crumb-current' : ''), text);
  return node;
}
function drawTags(draft) {
  const box = draft.view.tags;
  box.replaceChildren();
  for (const tag of draft.tags) {
    const chip = el('span', 'tag-chip', '#' + tag);
    const remove = glyphButton('close', tag + ' etiketini kaldır', () => {
      draft.tags = draft.tags.filter(item => item !== tag);
      touchDraft(draft, false);
      drawTags(draft);
    }, 'tag-remove');
    chip.append(remove);
    box.append(chip);
  }
  const field = input('noteTagNew', '');
  field.className = 'tag-input';
  field.maxLength = 40;
  field.placeholder = draft.tags.length ? 'Etiket ekle' : '+ Etiket ekle';
  field.setAttribute('aria-label', 'Etiket ekle');
  const add = () => {
    const fresh = field.value.split(',').map(tag => tag.trim().replace(/^#+/, '').slice(0, 40)).filter(tag => tag && !draft.tags.includes(tag));
    field.value = '';
    if (!fresh.length) return false;
    if (draft.tags.length + fresh.length > 20) { notify('Bir sayfaya en fazla 20 etiket eklenebilir.', 2200); return false; }
    draft.tags.push(...fresh);
    touchDraft(draft, false);
    drawTags(draft);
    draft.view.tags.querySelector('.tag-input').focus();
    return true;
  };
  field.addEventListener('keydown', event => {
    if (event.key === 'Enter' || event.key === ',') { event.preventDefault(); add(); }
    else if (event.key === 'Backspace' && !field.value && draft.tags.length) {
      draft.tags.pop();
      touchDraft(draft, false);
      drawTags(draft);
      draft.view.tags.querySelector('.tag-input').focus();
    }
  });
  field.addEventListener('blur', () => { if (field.value.trim()) add(); });
  if (draft.tags.length < 20) box.append(field);
}
// Sayfanın çevresini (yol, durum, simge, etiketler, alt sayfalar) güncel duruma getirir; yazı alanına dokunmaz.
function refreshPage(draft) {
  const view = draft.view;
  if (!view) return;
  const { crumbs } = view;
  crumbs.replaceChildren(crumb('Notlar', showNotesHome));
  const folder = state.noteFolders.find(item => item.id === draft.folderId);
  const steps = [];
  if (folder) steps.push(crumb(folder.title));
  for (const parent of noteAncestors(draft.parentId)) steps.push(crumb((parent.icon ? parent.icon + ' ' : '') + parent.title, () => openNote(parent)));
  steps.push(crumb(draft.title.trim() || UNTITLED, null, true));
  for (const step of steps) crumbs.append(el('span', 'note-crumb-gap', '/'), step);
  view.pin.setAttribute('aria-pressed', String(draft.pinned));
  view.pin.title = draft.pinned ? 'Sabitlemeyi kaldır' : 'Sabitle';
  view.pin.setAttribute('aria-label', view.pin.title);
  view.icon.replaceChildren();
  view.icon.classList.toggle('empty', !draft.icon);
  if (draft.icon) view.icon.textContent = draft.icon;
  else view.icon.append(noteGlyph('smile'), document.createTextNode('Simge ekle'));
  view.icon.title = draft.icon ? 'Simgeyi değiştir' : 'Simge ekle';
  showNoteStatus(draft);
  if (!view.tags.contains(document.activeElement)) drawTags(draft);
  const box = view.subpages;
  box.replaceChildren();
  box.hidden = !draft.id;
  if (!draft.id) return;
  const kids = state.notes.filter(item => item.parentId === draft.id);
  if (kids.length) box.append(el('p', 'note-subpages-title', 'Alt sayfalar'));
  for (const kid of kids) {
    const row = button('', () => openNote(kid), 'note-subpage');
    row.append(noteIconNode(kid, 'tree-icon'), el('span', 'note-subpage-title', kid.title), el('span', 'note-subpage-date', noteStamp(kid.updatedAt)), noteGlyph('chevron'));
    box.append(row);
  }
  const add = button('', () => openNote(undefined, noteById(draft.id)), 'note-subpage note-subpage-add');
  add.append(noteGlyph('plus'), el('span', '', 'Alt sayfa ekle'));
  box.append(add);
}
function buildHome() {
  const { top, crumbs } = noteTopBar();
  crumbs.append(crumb('Notlar', null, true));
  const scroll = el('div', 'note-scroll');
  const home = el('div', 'notes-home');
  const intro = el('div', 'notes-home-intro');
  const actions = el('div', 'row');
  actions.append(button('Yeni sayfa', () => openNote(), 'primary'), button('Yeni klasör', () => editFolder()));
  intro.append(el('span', 'heading-kicker', 'Notlar'), el('h1', '', state.notes.length ? 'Kaldığın yerden devam et' : 'İlk sayfanı aç'),
    el('p', 'muted', state.notes.length ? 'Soldaki ağaçtan bir sayfa seç ya da yenisini başlat. Yazdıkların kendiliğinden kaydedilir.'
      : 'Fikirler, planlar, ders notları… Boş bir sayfayla ya da hazır bir şablonla başla. Yazdıkların kendiliğinden kaydedilir.'), actions);
  home.append(intro);
  const recent = [...state.notes].sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0)).slice(0, 6);
  if (recent.length) {
    const grid = el('div', 'notes-recent');
    for (const note of recent) {
      const tile = button('', () => openNote(note), 'notes-recent-card');
      const place = [noteFolderOf(note)?.title, ...noteAncestors(note.parentId).map(item => item.title)].filter(Boolean).join(' / ');
      tile.append(noteIconNode(note, 'notes-recent-icon'), el('strong', '', note.title), el('span', 'notes-recent-text', noteExcerpt(note.body).slice(0, 110) || 'Boş sayfa'),
        el('small', '', [noteStamp(note.updatedAt), place].filter(Boolean).join(' · ')));
      grid.append(tile);
    }
    home.append(el('h2', 'notes-home-title', 'Son düzenlenenler'), grid);
  }
  const templates = el('div', 'notes-templates');
  for (const template of noteTemplates) templates.append(templateCard(template, () => openNote(undefined, undefined, { template })));
  home.append(el('h2', 'notes-home-title', 'Şablonla başla'), templates,
    el('p', 'notes-tip', 'İpucu: sayfada boş satıra / yazınca blok menüsü açılır. # başlık, - liste, [] yapılacak, > alıntı kısayolları da çalışır.'));
  scroll.append(home);
  return [top, scroll];
}
views.set('notes', () => {
  if (noteDraft?.id && !noteById(noteDraft.id)) closeDraft();
  const shell = el('div', 'notes-shell');
  shell.classList.toggle('tree-hidden', noteTreeHidden);
  const main = el('section', 'notes-main');
  const draft = noteDraft;
  if (draft) {
    if (!draft.view) buildPage(draft);
    main.append(draft.view.top, draft.view.scroll);
  } else main.append(...buildHome());
  shell.append(buildTree(), main);
  content.append(shell);
  drawTree();
  noteTreeBox.scrollTop = noteTreeScroll;
  if (draft) {
    refreshPage(draft);
    draft.view.scroll.scrollTop = draft.scroll;
    if (draft.dirty && !draft.saving) scheduleSave(draft);
  }
});
// Pencere arka plana geçerken bekleyen değişiklikler hemen kaydedilir.
window.addEventListener('blur', () => { if (noteDraft?.dirty && state && !document.body.classList.contains('app-locked')) saveDraft(noteDraft).catch(() => {}); });
// Başka bir yerden (hızlı ekleme, MCP) not eklendiğinde ağaç güncellenir.
window.pusula.onRefresh(() => {
  if (active !== 'notes' || !state || document.body.classList.contains('app-locked')) return;
  sync().then(() => { drawTree(); if (noteDraft && !noteDraft.dirty) refreshPage(noteDraft); }).catch(() => {});
});
