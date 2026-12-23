const test = require('node:test');
const assert = require('node:assert/strict');
const { cleanNodes, noteText, noteImages, saveNote, saveFolder, removeFolder, moveNote } = require('../src/notes');

test('not gövdesi biçimlendirmeyi ve geçerli görsel kimliğini korur', () => {
  const id = 'a8df3839-5c4b-4dc3-a77e-3048194ff325';
  const body = cleanNodes([{ tag: 'h2', children: ['Başlık'] }, { tag: 'img', id },
    { tag: 'img', id: '../dosya' }, { tag: 'script', children: ['istenmeyen'] }]);
  assert.equal(noteText(body).trim(), 'Başlık');
  assert.deepEqual(noteImages(body), [id]);
  assert.equal(body.length, 2);
});

test('tablo ve renkler güvenli biçimde saklanır, klasöre taşıma gövdeyi korur', () => {
  const data = { notes: [] };
  const folder = saveFolder(data, { title: 'Planlar' });
  const body = [{ tag: 'table', children: [{ tag: 'tbody', children: [{ tag: 'tr', children: [
    { tag: 'td', align: 'center', children: [{ tag: 'span', ink: 'violet', mark: 'amber', style: 'istenmeyen', children: ['Renkli'] }] },
    { tag: 'td', align: 'unsafe', children: [{ tag: 'u', children: ['Altı çizili'] }] }
  ] }] }] }];
  const page = saveNote(data, { title: 'Tablo', body }, '');
  assert.deepEqual(page.body[0].children[0].children[0].children[0].children[0],
    { tag: 'span', ink: 'violet', mark: 'amber', children: ['Renkli'] });
  assert.equal(page.body[0].children[0].children[0].children[1].align, undefined);
  const saved = structuredClone(page.body);
  moveNote(data, { id: page.id, folderId: folder.id });
  assert.equal(page.folderId, folder.id);
  assert.deepEqual(page.body, saved);
});

test('eski notlar klasörsüz kalır, yeni sayfa blokları saklanır ve klasör kaldırma notları silmez', () => {
  const legacy = { id: 'eski', title: 'Eski not', body: ['Korunan metin'], tags: [] };
  const data = { notes: [legacy] };
  const folder = saveFolder(data, { title: 'Etsy notları' });
  const body = [
    { tag: 'h2', children: ['Başlık'] }, { tag: 'check', checked: true, children: ['Örnek madde'] },
    { tag: 'blockquote', children: ['Alıntı'] }, { tag: 'hr' }, { tag: 'ol', children: [{ tag: 'li', children: ['Bir'] }] }
  ];
  const page = saveNote(data, { title: 'Yeni sayfa', folderId: folder.id, body }, '');
  assert.equal(data.notes.find(note => note.id === 'eski').folderId, undefined);
  assert.equal(page.folderId, folder.id);
  assert.equal(page.body[1].checked, true);
  assert.match(noteText(page.body), /Örnek madde/);
  assert.deepEqual(page.body[3], { tag: 'hr', children: [] });
  const trashed = { type: 'note', item: { ...page, id: 'çöp' }, deletedAt: 0 };
  data.trash = [trashed];
  removeFolder(data, folder.id);
  assert.deepEqual(data.noteFolders, []);
  assert.equal(data.notes.length, 2);
  assert.deepEqual(data.notes.find(note => note.id === 'eski'), legacy);
  assert.equal(page.folderId, '');
  assert.equal(trashed.item.folderId, '');
});

// --- v2.1: yeni blok türleri, sayfa simgesi, ağaçta taşıma
const os = require('node:os');
const path = require('node:path');
const { patchNote, arrangeNote, noteMarkdown, restoreVersion } = require('../src/notes');
const { noteIcon } = require('../src/note-format');
const scratch = path.join(os.tmpdir(), 'pusula-not-testi');

test('açılır blok ve küçük başlık saklanır, bozuk açılır blok onarılır', () => {
  const body = cleanNodes([
    { tag: 'h4', align: 'center', children: ['Küçük'] },
    { tag: 'toggle', open: false, children: [{ tag: 'summary', children: ['Başlık ', { tag: 'b', children: ['kalın'] }] }, { tag: 'p', children: ['İçerik'] }, { tag: 'script', children: ['x'] }] },
    { tag: 'toggle', children: [{ tag: 'p', children: ['Başlıksız içerik'] }] },
    { tag: 'summary', children: ['başıboş özet'] }
  ]);
  assert.deepEqual(body[0], { tag: 'h4', align: 'center', children: ['Küçük'] });
  assert.equal(body[1].open, false);
  assert.equal(body[1].children[0].tag, 'summary');
  assert.equal(body[1].children.length, 2);
  assert.equal(noteText(body[1].children).replace(/\s+/g, ' ').trim(), 'Başlık kalın İçerik');
  assert.equal(body[2].open, true);
  assert.deepEqual(body[2].children[0], { tag: 'summary', children: [] });
  assert.equal(body.length, 3);
});

test('Markdown dışa aktarma yeni blokları ve iç içe listeleri yazar', () => {
  const markdown = noteMarkdown({ title: 'Sayfa', tags: ['iş'], body: [
    { tag: 'h2', children: ['Bir'] }, { tag: 'h3', children: ['İki'] }, { tag: 'h4', children: ['Üç'] },
    { tag: 'ul', children: [{ tag: 'li', children: ['üst', { tag: 'ol', children: [{ tag: 'li', children: ['alt bir'] }, { tag: 'li', children: ['alt iki'] }] }] }, { tag: 'li', children: ['diğer'] }] },
    { tag: 'check', checked: true, children: ['bitti'] },
    { tag: 'toggle', open: true, children: [{ tag: 'summary', children: ['Ayrıntı'] }, { tag: 'p', children: ['gizli metin'] }] },
    { tag: 'p', children: ['satır ', { tag: 'code', children: ['kod'] }, { tag: 'br', children: [] }] }
  ] });
  assert.ok(markdown.startsWith('# Sayfa\n\n#iş\n\n## Bir\n\n### İki\n\n#### Üç\n\n'));
  assert.ok(markdown.includes('- üst\n  1. alt bir\n  2. alt iki\n- diğer'));
  assert.ok(markdown.includes('- [x] bitti'));
  assert.ok(markdown.includes('<details>\n\n<summary>Ayrıntı</summary>\n\ngizli metin\n\n</details>'));
  assert.ok(markdown.includes('satır `kod`'));
});

test('sayfa simgesi yalnızca tek emoji olabilir; içerik kaydı etiket, sabitleme ve simgeyi korur', () => {
  assert.equal(noteIcon('🧭'), '🧭');
  assert.equal(noteIcon('🗓️'), '🗓️');
  assert.equal(noteIcon('👨‍👩‍👧'), '👨‍👩‍👧');
  assert.equal(noteIcon('abc'), '');
  assert.equal(noteIcon('🧭 not'), '');
  assert.equal(noteIcon('<b>'), '');
  assert.equal(noteIcon(undefined), '');
  const data = { notes: [], noteFolders: [] };
  const note = saveNote(data, { title: 'Sayfa', tags: 'iş, fikir', pinned: true, icon: '🧭', body: [] }, scratch, 1000);
  assert.equal(data.notes[0].icon, '🧭');
  // Otomatik kayıt etiket, sabitleme, simge, klasör ve üst sayfa göndermez: hepsi yerinde kalmalı.
  saveNote(data, { id: note.id, title: 'Sayfa 2', body: [{ tag: 'p', children: ['yazı'] }] }, scratch, 2000);
  assert.deepEqual(data.notes[0].tags, ['iş', 'fikir']);
  assert.equal(data.notes[0].pinned, true);
  assert.equal(data.notes[0].icon, '🧭');
  assert.equal(data.notes[0].title, 'Sayfa 2');
  // Simge ve sabitleme içerikten ayrı değişir; düzenleme tarihi ve geçmiş etkilenmez.
  patchNote(data, { id: note.id, pinned: false });
  assert.equal(data.notes[0].pinned, false);
  assert.equal(data.notes[0].icon, '🧭');
  patchNote(data, { id: note.id, icon: '' });
  assert.equal('icon' in data.notes[0], false);
  patchNote(data, { id: note.id, icon: 'geçersiz' });
  assert.equal('icon' in data.notes[0], false);
  assert.equal(data.notes[0].updatedAt, 2000);
  assert.equal(data.notes[0].versions.length, 1);
  assert.throws(() => patchNote(data, { id: 'yok', pinned: true }), /bulunamıyor/);
  // Simgesi olan sayfa eski sürüme dönünce de simgesini korur.
  restoreVersion(data, { id: note.id, at: data.notes[0].versions[0].at }, 3000);
  assert.equal(data.notes[0].title, 'Sayfa');
});

test('ağaçta taşıma: önüne, arkasına, içine ve klasöre; sayfa kendi alt sayfasına giremez', () => {
  const data = { noteFolders: [{ id: 'k1', title: 'Klasör' }], notes: [
    { id: 'a', title: 'A', folderId: '', parentId: '', body: [], tags: [] },
    { id: 'a1', title: 'A1', folderId: '', parentId: 'a', body: [], tags: [] },
    { id: 'a2', title: 'A2', folderId: '', parentId: 'a1', body: [], tags: [] },
    { id: 'b', title: 'B', folderId: '', parentId: '', body: [], tags: [] },
    { id: 'c', title: 'C', folderId: 'k1', parentId: '', body: [], tags: [] }
  ] };
  const order = () => data.notes.map(note => note.id).join();
  const find = id => data.notes.find(note => note.id === id);
  arrangeNote(data, { id: 'b', targetId: 'a', position: 'before' });
  assert.equal(order(), 'b,a,a1,a2,c');
  arrangeNote(data, { id: 'b', targetId: 'a', position: 'after' });
  assert.equal(order(), 'a,b,a1,a2,c');
  assert.equal(find('b').parentId, '');
  // İçine bırakma: alt sayfa olur, hedefin klasörüne geçer.
  arrangeNote(data, { id: 'b', targetId: 'c', position: 'inside' });
  assert.equal(find('b').parentId, 'c');
  assert.equal(find('b').folderId, 'k1');
  // Üst sayfa klasöre taşınınca alt sayfaları da gider ve bağları korunur.
  arrangeNote(data, { id: 'a', folderId: 'k1' });
  assert.deepEqual(['a', 'a1', 'a2'].map(id => find(id).folderId), ['k1', 'k1', 'k1']);
  assert.equal(find('a1').parentId, 'a');
  assert.equal(find('a2').parentId, 'a1');
  // Alt sayfanın yanına bırakılan sayfa aynı üst sayfanın altına girer.
  arrangeNote(data, { id: 'b', targetId: 'a2', position: 'before' });
  assert.equal(find('b').parentId, 'a1');
  assert.ok(data.notes.indexOf(find('b')) < data.notes.indexOf(find('a2')));
  // Döngü engellenir.
  assert.throws(() => arrangeNote(data, { id: 'a', targetId: 'a2', position: 'inside' }), /alt sayfasının içine/);
  assert.throws(() => arrangeNote(data, { id: 'a', targetId: 'a', position: 'before' }), /alt sayfasının içine/);
  assert.throws(() => arrangeNote(data, { id: 'a', folderId: 'yok' }), /Klasör artık bulunamıyor/);
  assert.throws(() => arrangeNote(data, { id: 'yok', folderId: '' }), /Sayfa artık bulunamıyor/);
  assert.throws(() => arrangeNote(data, { id: 'a', targetId: 'yok', position: 'after' }), /Hedef sayfa/);
  // Klasörsüz köke çıkarma.
  arrangeNote(data, { id: 'a1', folderId: '' });
  assert.equal(find('a1').parentId, '');
  assert.deepEqual(['a1', 'a2', 'b'].map(id => find(id).folderId), ['', '', '']);
  assert.equal(data.notes.length, 5);
});
