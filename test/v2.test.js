const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { reorder, reorderKind } = require('../src/order');
const { saveNote, saveFolder, moveNote, orderNotes, descendants } = require('../src/notes');
const { discardNote, restore } = require('../src/trash');
const { settings, editSettings } = require('../src/settings');
const { createVault } = require('../src/vault');

test('listeler hedefin önüne veya arkasına taşınarak sıralanır', () => {
  const list = [{ id: 'a' }, { id: 'b' }, { id: 'c' }];
  assert.equal(reorder(list, { id: 'c', targetId: 'a', after: false }), true);
  assert.deepEqual(list.map(item => item.id), ['c', 'a', 'b']);
  reorder(list, { id: 'c', targetId: 'b', after: true });
  assert.deepEqual(list.map(item => item.id), ['a', 'b', 'c']);
  assert.equal(reorder(list, { id: 'a', targetId: 'yok' }), false);
  const data = { goals: [{ id: '1' }, { id: '2' }] };
  reorderKind(data, { kind: 'goals', id: '2', targetId: '1' });
  assert.deepEqual(data.goals.map(goal => goal.id), ['2', '1']);
  assert.throws(() => reorderKind(data, { kind: 'trash', id: '1', targetId: '2' }));
});

test('eski notlar ilk geçişte son düzenlenene göre dizilir ve hiçbiri kaybolmaz', () => {
  const data = { notes: [{ id: 'eski', updatedAt: 1 }, { id: 'yeni', updatedAt: 9 }, { id: 'tarihsiz' }] };
  assert.equal(orderNotes(data), true);
  assert.deepEqual(data.notes.map(note => note.id), ['yeni', 'eski', 'tarihsiz']);
  assert.equal(orderNotes(data), false);
});

test('alt sayfalar üst sayfanın klasörünü izler, döngü kurulamaz, birlikte çöpe gidip geri gelir', () => {
  const data = { notes: [] };
  const folder = saveFolder(data, { title: 'Dersler' });
  const parent = saveNote(data, { title: 'Üst' }, '');
  const child = saveNote(data, { title: 'Alt', parentId: parent.id, folderId: folder.id }, '');
  const grandchild = saveNote(data, { title: 'Torun', parentId: child.id }, '');
  assert.equal(child.parentId, parent.id);
  assert.equal(child.folderId, '');
  assert.deepEqual([...descendants(data.notes, parent.id)].sort(), [child.id, grandchild.id].sort());
  // Bir sayfa kendi alt sayfasının altına taşınamaz.
  assert.equal(saveNote(data, { id: parent.id, title: 'Üst', parentId: grandchild.id }, '').parentId, '');
  moveNote(data, { id: parent.id, folderId: folder.id });
  assert.ok(data.notes.every(note => note.folderId === folder.id));
  moveNote(data, { id: child.id, folderId: '' });
  assert.equal(data.notes.find(note => note.id === child.id).parentId, '');
  assert.equal(data.notes.find(note => note.id === grandchild.id).folderId, '');
  discardNote(data, child.id);
  assert.deepEqual(data.notes.map(note => note.id), [parent.id]);
  assert.equal(data.trash.length, 2);
  restore(data, 'note', child.id);
  assert.equal(data.notes.length, 3);
  assert.equal(data.trash.length, 0);
  assert.equal(data.notes.find(note => note.id === grandchild.id).parentId, child.id);
  // Üst sayfası çöpte kalan alt sayfa tek başına geri alınırsa en üste çıkar.
  discardNote(data, child.id);
  restore(data, 'note', grandchild.id);
  assert.equal(data.notes.find(note => note.id === grandchild.id).parentId, '');
});

test('kilit süreleri yalnızca izinli değerleri kabul eder', () => {
  const data = {};
  assert.equal(settings(data).appLockMinutes, 15);
  assert.equal(settings(data).vaultLockMinutes, 5);
  editSettings(data, { appLockMinutes: 30, vaultLockMinutes: 99 });
  assert.equal(data.settings.appLockMinutes, 30);
  assert.equal(data.settings.vaultLockMinutes, 5);
});

test('kasa kayıtları sıralanır ve sıra şifreli dosyada korunur', () => {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'pusula-kasa-'));
  try {
    const filename = path.join(directory, 'vault.json');
    const vault = createVault(filename, () => {});
    vault.setup({ pin: '1234', confirmation: '1234' });
    vault.upsert({ title: 'Bir', password: 'a' });
    vault.upsert({ title: 'İki', password: 'b' });
    const [first, second] = vault.list();
    vault.move({ id: second.id, targetId: first.id, after: false });
    vault.lock();
    vault.unlock('1234');
    assert.deepEqual(vault.list().map(record => record.title), ['İki', 'Bir']);
    vault.lock();
  } finally { fs.rmSync(directory, { recursive: true, force: true }); }
});

const { adoptDesign, saveProfile } = require('../src/settings');
const { saveTask } = require('../src/tasks');
const { dueAt, missedAlarm } = require('../src/reminder-logic');

test('v2 tasarımına bir kez geçilir, sonraki tema seçimi korunur', () => {
  const data = { settings: { theme: 'light', accent: 'iris', wordDailyGoal: 20 } };
  assert.equal(adoptDesign(data), true);
  assert.deepEqual([data.settings.theme, data.settings.accent, data.settings.wordDailyGoal], ['dark', 'gold', 20]);
  editSettings(data, { theme: 'light' });
  assert.equal(adoptDesign(data), false);
  assert.equal(data.settings.theme, 'light');
});

test('profil adı zorunludur, fotoğraf yalnızca küçük bir görsel olabilir', () => {
  const data = {};
  assert.throws(() => saveProfile(data, { name: '  ' }));
  const photo = 'data:image/jpeg;base64,AAAA';
  assert.deepEqual(saveProfile(data, { name: ' Ada   Lovelace ', photo }), { name: 'Ada Lovelace', photo });
  assert.equal(saveProfile(data, { name: 'Ada' }).photo, photo);
  assert.throws(() => saveProfile(data, { name: 'Ada', photo: 'https://ornek.test/a.png' }));
  assert.equal(saveProfile(data, { name: 'Ada', photo: '' }).photo, '');
});

test('alarm hatırlatıcıyı da açar, saat boşsa varsayılan saat kullanılır ve geç fark edilen alarm kaçırılmış sayılır', () => {
  const data = { tasks: [] };
  const task = saveTask(data, { title: 'Toplantı', date: '2026-11-07', alarm: true });
  assert.equal(task.reminder, true);
  assert.equal(task.alarm, true);
  assert.equal(dueAt(task, '08:00'), new Date('2026-11-07T08:00').getTime());
  const due = dueAt(task);
  assert.equal(missedAlarm(task, due + 60000), false);
  assert.equal(missedAlarm(task, due + 6 * 60000), true);
  assert.equal(missedAlarm({ ...task, alarm: false }, due + 6 * 60000), false);
});

test('tamamlananlar arşive gider, çöpteki eski tamamlananlar bir kez arşive alınır', () => {
  const { migrateArchive, archive, unarchive } = require('../src/archive');
  const data = { tasks: [], todos: [{ id: 'y', title: 'Yap' }], trash: [
    { type: 'task', item: { id: 'a', done: true }, deletedAt: 5 }, { type: 'task', item: { id: 'b' }, deletedAt: 6 },
    { type: 'note', item: { id: 'n' }, deletedAt: 7 }] };
  assert.equal(migrateArchive(data), true);
  assert.equal(migrateArchive(data), false);
  assert.deepEqual(data.trash.map(row => row.item.id), ['b', 'n']);
  assert.deepEqual(data.archive, [{ type: 'task', item: { id: 'a', done: true }, completedAt: 5 }]);
  archive(data, 'todo', 'y', 9);
  assert.equal(data.todos.length, 0);
  unarchive(data, 'task', 'a');
  assert.equal(data.tasks[0].done, false);
  unarchive(data, 'todo', 'y');
  assert.equal(data.todos[0].title, 'Yap');
});
test('yapılacak: öncelik, son tarih, alt maddeler ve takvime taşıma', () => {
  const { saveTodo, toggleStep, scheduleTodo } = require('../src/todos');
  const data = { tasks: [], todos: [] };
  const todo = saveTodo(data, { title: 'Vergi', priority: 'urgent', due: '2027-01-05', steps: [{ title: 'Belgeleri topla' }, { title: ' ' }, { title: 'Gönder' }] });
  assert.equal(todo.steps.length, 2);
  assert.throws(() => saveTodo(data, { id: todo.id, title: 'Vergi', due: '2027-02-31' }), /tarih/);
  toggleStep(data, { id: todo.id, stepId: todo.steps[0].id });
  saveTodo(data, { id: todo.id, title: 'Vergi beyanı' });
  assert.deepEqual([todo.priority, todo.due, todo.steps[0].done], ['urgent', '2027-01-05', true]);
  saveTodo(data, { id: todo.id, title: 'Vergi beyanı', steps: [{ id: todo.steps[0].id, title: 'Belgeler' }] });
  assert.deepEqual(todo.steps.map(step => [step.title, step.done]), [['Belgeler', true]]);
  const task = scheduleTodo(data, { id: todo.id, date: '2027-01-04' });
  assert.deepEqual([data.todos.length, task.date, task.priority, task.description], [0, '2027-01-04', 'urgent', '✓ Belgeler']);
});
test('tekrarlayan görevin gelecek günleri hesaplanır', () => {
  const { upcoming } = require('../src/repeat');
  const weekly = { date: '2026-12-21', repeat: { type: 'weekly', days: [1, 4] } };
  assert.deepEqual(upcoming(weekly, '2027-01-01', '2027-01-10'), ['2027-01-04', '2027-01-07']);
  assert.equal(upcoming({ date: '2020-01-01', repeat: { type: 'daily' } }, '2027-03-01', '2027-03-31').length, 31);
  assert.deepEqual(upcoming({ date: '2026-01-31', repeat: { type: 'monthly', day: 31 } }, '2026-02-01', '2026-03-31'), ['2026-02-28', '2026-03-31']);
  assert.deepEqual(upcoming({ date: '2026-12-21', repeat: { type: 'none' } }, '2026-12-01', '2027-12-31'), []);
  assert.deepEqual(upcoming({ date: '2026-12-21', done: true, repeat: { type: 'daily' } }, '2026-12-01', '2026-12-31'), []);
});
test('çöp süresi ve Bugün kart sırası ayarlanır', () => {
  const { keepDays } = require('../src/trash');
  const data = {};
  assert.equal(keepDays(data), 7);
  editSettings(data, { trashDays: 30, todayOrder: ['countdown', 'word', 'upcoming'] });
  assert.equal(keepDays(data), 30);
  editSettings(data, { trashDays: 3, todayOrder: ['word', 'word', 'upcoming'] });
  assert.deepEqual([settings(data).trashDays, settings(data).todayOrder], [30, ['routine', 'countdown', 'word', 'upcoming']]);
  // Eski sürümden kalan üç kartlık sıra korunur, yeni Rutin kartı başa eklenir.
  editSettings(data, { todayOrder: ['upcoming', 'routine', 'countdown', 'word'] });
  assert.deepEqual(settings(data).todayOrder, ['upcoming', 'routine', 'countdown', 'word']);
});

test('hedef: sayısal ilerleme, alt adımlar ve oran', () => {
  const { savePlan, goalProgress, goalStep, goalRatio } = require('../src/planning');
  const data = {};
  const goal = savePlan(data, 'goals', { title: 'Kitap oku', target: '12', unit: 'kitap', steps: 'Liste yap\n\nİlk kitabı al' });
  assert.deepEqual([goal.target, goal.current, goal.unit, goal.steps.length], [12, 0, 'kitap', 2]);
  goalProgress(data, { id: goal.id, value: 3 });
  assert.equal(goalRatio(goal), .25);
  goalStep(data, { id: goal.id, stepId: goal.steps[0].id });
  savePlan(data, 'goals', { id: goal.id, title: 'Kitap oku', target: '', steps: 'Liste yap' });
  assert.deepEqual([goal.current, goal.target, goal.steps.map(step => step.done), goalRatio(goal)], [3, 0, [true], 1]);
  assert.equal(goalRatio(savePlan(data, 'goals', { title: 'Sade hedef' })), null);
  assert.throws(() => savePlan(data, 'goals', { title: 'x', target: '-1' }), /sayı/);
});
test('arama hedef, ders ve geri sayımları da bulur', () => {
  const { search } = require('../src/search');
  const data = { tasks: [], goals: [{ id: 'g', title: 'Birikim', steps: [{ title: 'Altın al' }] }],
    attendance: [{ id: 'd', title: 'Altın Oran Dersi' }], countdowns: [{ id: 'c', title: 'Final' }] };
  const found = search(data, new Map(), 'altın');
  assert.deepEqual([found.goals.length, found.attendance.length, found.countdowns.length], [1, 1, 0]);
});

test('kilit: dört veya altı haneli PIN ya da parola; tür kasa dosyasında tutulur', () => {
  const fs = require('node:fs'), os = require('node:os'), path = require('node:path');
  const { secretKind } = require('../src/vault');
  assert.deepEqual(['1234', '123456', 'gizli söz 1', '12345', '12345678', 'kısa'].map(secretKind), ['pin4', 'pin6', 'phrase', null, null, null]);
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pusula-kilit-'));
  try {
    const vault = createVault(path.join(dir, 'vault.json'), () => {});
    assert.throws(() => vault.setup({ pin: '12345', confirmation: '12345' }), /PIN ya da/);
    vault.setup({ pin: '246810', confirmation: '246810' });
    assert.equal(vault.status().kind, 'pin6');
    vault.upsert({ title: 'Örnek', password: 'deneme' });
    vault.changePin({ currentPin: '246810', newPin: 'uzun bir parola', confirmation: 'uzun bir parola' });
    assert.equal(vault.status().kind, 'phrase');
    assert.throws(() => vault.unlock('246810'), /yanlış/);
    vault.unlock('uzun bir parola');
    assert.equal(vault.list()[0].title, 'Örnek');
    vault.lock();
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});

test('not geçmişi: içerik değişince önceki hali saklanır ve geri dönülebilir', () => {
  const fs = require('node:fs'), os = require('node:os'), path = require('node:path');
  const { saveNote, restoreVersion } = require('../src/notes');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pusula-not-'));
  try {
    const data = { notes: [] };
    const text = value => [value];
    const note = saveNote(data, { title: 'Plan', body: text('bir') }, dir, 1000);
    const first = JSON.stringify(data.notes[0].body);
    saveNote(data, { id: note.id, title: 'Plan', body: text('iki') }, dir, 2000);
    saveNote(data, { id: note.id, title: 'Plan', body: text('üç') }, dir, 3000);
    assert.equal(data.notes[0].versions.length, 1);
    saveNote(data, { id: note.id, title: 'Plan', body: text('dört') }, dir, 1000 + 11 * 60000);
    assert.equal(data.notes[0].versions.length, 2);
    restoreVersion(data, { id: note.id, at: 1000 }, 9e6);
    assert.equal(JSON.stringify(data.notes[0].body), first);
    assert.equal(data.notes[0].versions.length, 2);
    assert.throws(() => restoreVersion(data, { id: note.id, at: 5 }), /sürüm/);
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});
test('tek dosyaya aktarılan veriler başka bir profile aynen yüklenir', () => {
  const fs = require('node:fs'), os = require('node:os'), path = require('node:path');
  const backup = require('../src/backup');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pusula-aktar-'));
  try {
    const a = path.join(dir, 'a'), b = path.join(dir, 'b');
    fs.mkdirSync(a); fs.mkdirSync(b);
    const vault = createVault(path.join(a, 'vault.json'), () => {});
    vault.setup({ pin: '1234', confirmation: '1234' });
    vault.upsert({ title: 'Örnek', password: 'deneme' });
    vault.lock();
    const data = { tasks: [{ id: 't', title: 'Görev', date: '2027-01-01' }], notes: [], goals: [{ id: 'g', title: 'Hedef' }] };
    fs.writeFileSync(path.join(b, 'pusula.json'), JSON.stringify({ tasks: [] }));
    const file = path.join(dir, 'pusula.json');
    backup.exportFile(file, a, data, new Date(2027, 0, 2));
    backup.importFile(file, b);
    assert.deepEqual(JSON.parse(fs.readFileSync(path.join(b, 'pusula.json'), 'utf8')), data);
    const restored = createVault(path.join(b, 'vault.json'), () => {});
    restored.unlock('1234');
    assert.equal(restored.list()[0].title, 'Örnek');
    restored.lock();
    fs.writeFileSync(file, '{"format":"başka"}');
    assert.throws(() => backup.importFile(file, b), /dışa aktarılmış/);
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});

test('gelir-gider: tutar doğrulanır, aylık toplam ve kategori dökümü çıkar, birikim eksiye düşmez', () => {
  const money = require('../src/money');
  const data = {};
  assert.throws(() => money.saveEntry(data, { amount: '0', date: '2027-01-05' }), /tutar/);
  money.saveEntry(data, { type: 'income', amount: '12500,50', category: 'Maaş', date: '2027-01-01' });
  money.saveEntry(data, { amount: 300, category: 'Market', date: '2027-01-03' });
  const rent = money.saveEntry(data, { amount: 4000, category: 'Kira', date: '2027-01-05' });
  money.saveEntry(data, { amount: 99, date: '2027-02-01' });
  assert.deepEqual(money.totals(data.money.wallets[0].entries, '2027-01-01', '2027-01-31'), { income: 12500.5, expense: 4300, categories: { Market: 300, Kira: 4000 }, net: 8200.5 });
  money.removeEntry(data, rent.id);
  assert.equal(data.money.wallets[0].entries.length, 3);
  const saving = money.saveSaving(data, { title: 'Acil durum', target: '50000' });
  // Birikime eklenen para o ayın kalanından düşer: her hareket günü, saati ve cüzdanıyla ayrı ayrı yazılır.
  const wallet = data.money.wallets[0];
  money.moveSaving(data, { id: saving.id, amount: 1500 }, '2027-01-10', 1000);
  money.moveSaving(data, { id: saving.id, amount: '250,5' }, '2027-01-10', 2000);
  money.moveSaving(data, { id: saving.id, amount: 400 }, '2027-02-03', 3000);
  assert.deepEqual([saving.saved, saving.moves], [2150.5, [{ date: '2027-01-10', at: 1000, amount: 1500, walletId: wallet.id },
    { date: '2027-01-10', at: 2000, amount: 250.5, walletId: wallet.id }, { date: '2027-02-03', at: 3000, amount: 400, walletId: wallet.id }]]);
  const savedIn = (from, to) => money.savedBetween(data, wallet.id, from, to);
  assert.deepEqual([savedIn('2027-01-01', '2027-01-31'), savedIn('2027-02-01', '2027-02-28'), savedIn('2027-03-01', '2027-03-31')], [1750.5, 400, 0]);
  // Çekilen para kalana geri döner; birikimde olandan fazlası çekilemez, yalnızca gerçekten çekilen tutar yazılır.
  money.moveSaving(data, { id: saving.id, amount: -150.5 }, '2027-02-20', 4000);
  assert.equal(savedIn('2027-02-01', '2027-02-28'), 249.5);
  money.moveSaving(data, { id: saving.id, amount: -9999 }, '2027-03-01', 5000);
  assert.deepEqual([saving.saved, savedIn('2027-03-01', '2027-03-31'), savedIn('2027-01-01', '2027-12-31')], [0, -2000, 0]);
  // Boş birikimden çekilemez; tarihsiz ya da tutarsız çağrı reddedilir.
  assert.throws(() => money.moveSaving(data, { id: saving.id, amount: -5 }, '2027-03-05'), /çekilecek para yok/);
  assert.throws(() => money.moveSaving(data, { id: saving.id, amount: 10 }), /tarih/);
  assert.throws(() => money.moveSaving(data, { id: saving.id, amount: 0 }, '2027-03-05'), /tutar/);
  // Hedefi düzenlemek hareketleri korur.
  const kept = saving.moves.length;
  assert.equal(money.saveSaving(data, { id: saving.id, title: 'Acil durum fonu', target: 60000 }).target, 60000);
  assert.equal(saving.moves.length, kept);
  // Eski birikimler (hareket kaydı olmayanlar) bir kez, birikmiş tutarlarıyla geçiş gününe yazılır.
  const old = { money: { wallets: [{ id: 'w', title: 'Ana cüzdan', entries: [], savings: [{ id: 'a', title: 'Tatil', target: 900, saved: 300 }, { id: 'b', title: 'Boş', target: 50, saved: 0 }] }] } };
  assert.equal(money.migrateSavingMoves(old, '2027-04-02'), true);
  assert.deepEqual(old.money.wallets[0].savings.map(item => [item.saved, item.moves]), [[300, [{ date: '2027-04-02', amount: 300 }]], [0, []]]);
  assert.equal(money.migrateSavingMoves(old, '2027-05-09'), false);
  assert.equal(money.savedBetween(old, 'w', '2027-04-01', '2027-04-30'), 300);
  assert.equal(money.migrateSavingMoves({}, '2027-05-09'), false);
});
test('finans: son hareketler saatle sıralanır, ortak birikim hedefi parayı ekleyen cüzdandan düşer', () => {
  const money = require('../src/money');
  const view = require('../src/money-view');
  const { settings, editSettings } = require('../src/settings');
  const data = { tasks: [] };
  const cash = money.saveWallet(data, { title: 'Nakit' });
  const main = data.money.wallets[0];
  const at = (day, hour) => new Date(2027, 0, day, hour, 30).getTime();
  // Kayıt girildiği anı taşır; düzenleme bu anı değiştirmez. Eski kayıtlarda saat yoktur.
  const salary = money.saveEntry(data, { type: 'income', amount: 30000, category: 'Maaş', date: '2027-01-05' }, at(5, 9));
  const market = money.saveEntry(data, { amount: 450, category: 'Market', date: '2027-01-05', note: 'Haftalık' }, at(5, 18));
  main.entries.push({ id: 'old', type: 'expense', amount: 60, category: 'Diğer', date: '2027-01-03', note: '' });
  assert.equal(money.saveEntry(data, { id: market.id, amount: 475, category: 'Market', date: '2027-01-05', note: 'Haftalık' }, at(9, 9)).at, at(5, 18));
  money.saveEntry(data, { walletId: cash.id, amount: 20, category: 'Simit', date: '2027-01-06' }, at(6, 8));
  // Hedefler varsayılan olarak cüzdana özeldir; ortak hedef ayrıca açılır ve her cüzdandan para alır.
  const own = money.saveSaving(data, { title: 'Kulaklık', target: 900 });
  const trip = money.saveSaving(data, { title: 'Tatil', target: 20000, shared: true });
  assert.deepEqual([main.savings.map(item => item.title), money.sharedList(data).map(item => item.title), cash.savings.length], [['Kulaklık'], ['Tatil'], 0]);
  money.moveSaving(data, { id: own.id, amount: 200, walletId: cash.id }, '2027-01-06', at(6, 10));
  money.moveSaving(data, { id: trip.id, amount: 1000, walletId: main.id }, '2027-01-07', at(7, 12));
  money.moveSaving(data, { id: trip.id, amount: 300, walletId: cash.id }, '2027-01-07', at(7, 13));
  money.moveSaving(data, { id: trip.id, amount: -100, walletId: cash.id }, '2027-01-08', at(8, 20));
  assert.throws(() => money.moveSaving(data, { id: trip.id, amount: 10, walletId: 'yok' }, '2027-01-08'), /Cüzdan artık bulunamıyor/);
  // Cüzdana özel hedefe eklenen para, hangi cüzdan seçili olursa olsun hedefin cüzdanından düşer.
  assert.deepEqual([trip.saved, own.moves[0].walletId], [1200, main.id]);
  assert.deepEqual([money.savedBetween(data, main.id, '2027-01-01', '2027-01-31'), money.savedBetween(data, cash.id, '2027-01-01', '2027-01-31')], [1200, 200]);
  // Son hareketler: en yeni başta; aynı günde saate göre; her işlem ayrı satır.
  const state = { wallets: data.money.wallets, shared: money.sharedList(data) };
  const lines = list => list.map(item => [item.kind, item.date, item.amount, item.entry?.category || item.saving.title, item.shared || false]);
  assert.deepEqual(lines(view.activity(state, main.id)), [['saveIn', '2027-01-07', 1000, 'Tatil', true], ['saveIn', '2027-01-06', 200, 'Kulaklık', false],
    ['expense', '2027-01-05', 475, 'Market', false], ['income', '2027-01-05', 30000, 'Maaş', false], ['expense', '2027-01-03', 60, 'Diğer', false]]);
  assert.deepEqual(lines(view.activity(state, cash.id)), [['saveOut', '2027-01-08', 100, 'Tatil', true], ['saveIn', '2027-01-07', 300, 'Tatil', true], ['expense', '2027-01-06', 20, 'Simit', false]]);
  assert.deepEqual(view.activity(state, main.id).map(item => item.at), [at(7, 12), at(6, 10), at(5, 18), at(5, 9), 0]);
  // Geçmiş bir aya bakılırken o günden sonraki hareketler alınmaz; bilinmeyen cüzdan boş döner.
  assert.deepEqual(lines(view.activity(state, main.id, '2027-01-05')).map(line => line[3]), ['Market', 'Maaş', 'Diğer']);
  assert.deepEqual(view.activity(state, 'yok'), []);
  // Hedef türü sonradan değişir: ortak olurken eski hareketler parayı veren cüzdanın adına yazılır; geri dönünce kimden düştüğü değişmez.
  money.saveSaving(data, { id: own.id, title: 'Kulaklık', target: 900, shared: true });
  assert.deepEqual([main.savings.length, money.sharedList(data).length, money.savedBetween(data, main.id, '2027-01-01', '2027-01-31')], [0, 2, 1200]);
  money.saveSaving(data, { id: trip.id, title: 'Tatil', target: 20000, shared: false, walletId: cash.id });
  assert.deepEqual([cash.savings.map(item => item.title), money.sharedList(data).map(item => item.title)], [['Tatil'], ['Kulaklık']]);
  assert.deepEqual([money.savedBetween(data, main.id, '2027-01-01', '2027-01-31'), money.savedBetween(data, cash.id, '2027-01-01', '2027-01-31')], [1200, 200]);
  // Tür belirtilmeden düzenleme hedefi yerinde bırakır.
  money.saveSaving(data, { id: own.id, title: 'Kulaklık Pro', target: 1200 });
  assert.deepEqual(money.sharedList(data).map(item => [item.title, item.target, item.saved]), [['Kulaklık Pro', 1200, 200]]);
  // Ortak hedef silinince parası ekleyen cüzdana döner; cüzdan silinince ortak hedef durur.
  money.removeSaving(data, own.id);
  assert.deepEqual([money.sharedList(data).length, money.savedBetween(data, main.id, '2027-01-01', '2027-01-31')], [0, 1000]);
  const kept = money.saveSaving(data, { title: 'Araba', target: 5000, shared: true });
  money.moveSaving(data, { id: kept.id, amount: 50, walletId: cash.id }, '2027-01-09', at(9, 9));
  money.removeWallet(data, cash.id);
  assert.deepEqual(money.sharedList(data).map(item => [item.title, item.saved]), [['Araba', 50]]);
  // Tutulacak işlem sayısı ayarı: varsayılan 15, yalnızca izinli değerler.
  assert.equal(settings({}).moneyHistory, 15);
  editSettings(data, { moneyHistory: 50 });
  assert.equal(settings(data).moneyHistory, 50);
  editSettings(data, { moneyHistory: 7 });
  assert.equal(settings(data).moneyHistory, 50);
});
test('cüzdanlar: eski defter kayıpsız taşınır, en fazla beş cüzdan olur, son cüzdan silinemez', () => {
  const money = require('../src/money');
  const entry = { id: 'e1', type: 'expense', amount: 120, category: 'Market', date: '2027-01-04', note: 'eski' };
  const saving = { id: 's1', title: 'Tatil', target: 9000, saved: 1500 };
  const data = { tasks: [], money: { entries: [entry], savings: [saving] } };
  assert.equal(money.migrateWallets(data), true);
  assert.deepEqual(Object.keys(data.money), ['wallets']);
  assert.deepEqual([data.money.wallets.length, data.money.wallets[0].title], [1, 'Ana cüzdan']);
  assert.deepEqual([data.money.wallets[0].entries, data.money.wallets[0].savings], [[entry], [saving]]);
  const first = data.money.wallets[0].id;
  // Geçiş bir kez çalışır; ikinci kez hiçbir şeyi değiştirmez.
  assert.equal(money.migrateWallets(data), false);
  assert.equal(data.money.wallets[0].id, first);
  // Hiç gelir-gider kaydı olmayan profil boş bir cüzdanla başlar.
  const empty = { tasks: [] };
  money.migrateWallets(empty);
  assert.deepEqual([empty.money.wallets.length, empty.money.wallets[0].entries.length], [1, 0]);
  assert.throws(() => money.removeWallet(data, first), /Son cüzdan/);
  assert.throws(() => money.saveWallet(data, { title: '  ' }), /ad ver/);
  assert.throws(() => money.saveWallet(data, { title: 'ana CÜZDAN' }), /zaten var/);
  const cash = money.saveWallet(data, { title: ' Nakit ' });
  assert.equal(cash.title, 'Nakit');
  for (const title of ['Banka', 'Ev', 'Tatil']) money.saveWallet(data, { title });
  assert.throws(() => money.saveWallet(data, { title: 'Altıncı' }), /En fazla 5/);
  assert.equal(data.money.wallets.length, 5);
  assert.equal(money.saveWallet(data, { id: cash.id, title: 'Cep' }).title, 'Cep');
  // Her cüzdanın kendi kayıtları ve birikim hedefleri olur.
  const coffee = money.saveEntry(data, { walletId: cash.id, amount: 80, category: 'Kahve', date: '2027-01-05' });
  money.saveEntry(data, { walletId: cash.id, type: 'income', amount: 500, category: 'Harçlık', date: '2027-01-06' });
  assert.throws(() => money.saveEntry(data, { walletId: 'yok', amount: 5, date: '2027-01-05' }), /Cüzdan artık bulunamıyor/);
  const goal = money.saveSaving(data, { walletId: cash.id, title: 'Kulaklık', target: 3000 });
  assert.deepEqual([data.money.wallets[0].entries.length, data.money.wallets[1].entries.length, data.money.wallets[1].savings.length], [1, 2, 1]);
  assert.deepEqual(money.totals(data.money.wallets[1].entries, '2027-01-01', '2027-01-31'), { income: 500, expense: 80, categories: { Kahve: 80 }, net: 420 });
  assert.equal(money.allEntries(data).length, 3);
  // Düzenleme kaydı bulunduğu cüzdanda tutar; başka cüzdan seçilirse oraya taşır.
  money.saveEntry(data, { id: coffee.id, amount: 90, category: 'Kahve', date: '2027-01-05' });
  assert.equal(data.money.wallets[1].entries.find(item => item.id === coffee.id).amount, 90);
  money.saveEntry(data, { id: coffee.id, walletId: first, amount: 90, category: 'Kahve', date: '2027-01-05' });
  assert.deepEqual([data.money.wallets[0].entries.length, data.money.wallets[1].entries.length], [2, 1]);
  money.moveSaving(data, { id: goal.id, amount: 250 }, '2027-01-06', 1);
  assert.equal(data.money.wallets[1].savings[0].saved, 250);
  money.removeEntry(data, coffee.id);
  money.removeSaving(data, 's1');
  assert.deepEqual([data.money.wallets[0].entries.length, data.money.wallets[0].savings.length], [1, 0]);
  // Cüzdan, içindeki kayıtlarla birlikte silinir; diğerleri etkilenmez.
  money.removeWallet(data, cash.id);
  assert.deepEqual([data.money.wallets.length, money.allEntries(data).length, data.money.wallets[0].entries[0]], [4, 1, entry]);
});

test('Pomodoro süreleri: tam sayı ve aralık içinde olan kaydedilir, diğerleri reddedilir', () => {
  const { settings, editSettings } = require('../src/settings');
  const data = {};
  assert.deepEqual([settings(data).focusWork, settings(data).focusRest], [25, 5]);
  editSettings(data, { focusWork: 37, focusRest: 8 });
  assert.deepEqual([data.settings.focusWork, data.settings.focusRest], [37, 8]);
  editSettings(data, { focusWork: 600, focusRest: 120 });
  for (const patch of [{ focusWork: 0 }, { focusWork: 601 }, { focusRest: 121 }, { focusWork: 12.5 }, { focusRest: '10' }]) {
    assert.throws(() => editSettings(data, patch), /dakika arasında/);
  }
  assert.deepEqual([data.settings.focusWork, data.settings.focusRest], [600, 120]);
});

test('istatistik: son 14 gün, bu hafta ve geçen hafta sayıları', () => {
  const { logFocus, insights } = require('../src/insights');
  const now = new Date(2027, 0, 6, 12).getTime();
  const day = 86400000;
  const data = { tasks: [{ id: 't' }], todos: [], settings: { weekStart: 1 },
    archive: [{ type: 'task', item: {}, completedAt: now }, { type: 'todo', item: {}, completedAt: now - 2 * day }, { type: 'todo', item: {}, completedAt: now - 6 * day }],
    goals: [{ done: true, completedAt: now - day }, { done: false }], wordProgress: { studied: ['2027-01-05'], history: [{ at: now, score: 3, total: 4 }] },
    money: { wallets: [
      { id: 'w1', title: 'Nakit', savings: [], entries: [{ type: 'income', amount: 1000, category: 'Maaş', date: '2027-01-05' }, { type: 'expense', amount: 40, category: 'Kahve', date: '2027-01-06' }] },
      { id: 'w2', title: 'Banka', savings: [], entries: [{ type: 'expense', amount: 260, category: 'Fatura', date: '2027-01-04' }, { type: 'income', amount: 75, category: 'Satış', date: '2026-12-30' }] }] } };
  logFocus(data, { minutes: 25, label: 'Rapor' }, now);
  logFocus(data, { minutes: 50 }, now - 7 * day);
  assert.throws(() => logFocus(data, { minutes: 0 }), /geçersiz/);
  const result = insights(data, { memorized: [1, 2], permanent: 1, streak: 4 }, now);
  assert.equal(result.days.length, 14);
  assert.deepEqual([result.days.at(-1).done, result.days.at(-1).focus], [1, 25]);
  assert.deepEqual([result.thisWeek.from, result.thisWeek.done, result.thisWeek.focus, result.thisWeek.goals, result.thisWeek.studyDays], ['2027-01-04', 2, 25, 1, 1]);
  assert.deepEqual([result.lastWeek.done, result.lastWeek.focus], [1, 50]);
  // Haftalık gelir ve gider bütün cüzdanların toplamıdır.
  assert.deepEqual([result.thisWeek.income, result.thisWeek.expense, result.lastWeek.income, result.lastWeek.expense], [1000, 300, 75, 0]);
  assert.deepEqual([result.totals.testRate, result.totals.focusMinutes, result.totals.waiting], [75, 75, 1]);
});

test('zayıf şifre ölçütü ve not Markdown çıktısı', () => {
  const { weakPassword } = require('../src/vault');
  assert.deepEqual(['kısa1A!', 'sadecekucukharfler', 'Guclu-Sifre-2027', 'aaaaaaaaaaaa'].map(weakPassword), [true, true, false, true]);
  const { noteMarkdown } = require('../src/notes');
  const markdown = noteMarkdown({ title: 'Plan', tags: ['iş planı'], body: [
    { tag: 'h2', children: ['Başlık'] }, { tag: 'div', children: ['Düz ', { tag: 'b', children: ['kalın'] }, ' metin'] },
    { tag: 'ul', children: [{ tag: 'li', children: ['bir'] }, { tag: 'li', children: ['iki'] }] },
    { tag: 'check', checked: true, children: ['bitti'] }, { tag: 'blockquote', children: ['söz'] },
    { tag: 'table', children: [{ tag: 'tbody', children: [{ tag: 'tr', children: [{ tag: 'th', children: ['A'] }, { tag: 'th', children: ['B'] }] },
      { tag: 'tr', children: [{ tag: 'td', children: ['1'] }, { tag: 'td', children: ['2'] }] }] }] }] });
  assert.equal(markdown, '# Plan\n\n#iş-planı\n\n## Başlık\n\nDüz **kalın** metin\n\n- bir\n- iki\n\n- [x] bitti\n\n> söz\n\n| A | B |\n| --- | --- |\n| 1 | 2 |\n');
});

test('kısayollar: geçerli olan kaydedilir, ayrılmış ve çakışan reddedilir, null varsayılana döndürür', () => {
  const { settings, editSettings } = require('../src/settings');
  const data = {};
  editSettings(data, { shortcuts: { search: 'Ctrl+K' } });
  assert.equal(settings(data).shortcuts.search, 'Ctrl+K');
  assert.equal(settings(data).shortcuts.newTodo, 'Ctrl+N');
  assert.throws(() => editSettings(data, { shortcuts: { search: 'Ctrl+C' } }), /ayrılmış/);
  assert.throws(() => editSettings(data, { shortcuts: { search: 'Ctrl+N' } }), /başka bir işlemde/);
  assert.throws(() => editSettings(data, { shortcuts: { search: 'K' } }), /Ctrl veya Alt/);
  editSettings(data, { shortcuts: { search: null } });
  assert.equal(settings(data).shortcuts.search, 'Ctrl+F');
});

test('MCP: araç listesi kasayı içermez, kilitliyken veri vermez, açıkken okur ve ekler', () => {
  const { createTools, respond } = require('../src/mcp');
  const data = { tasks: [{ id: 't1', title: 'Toplantı', date: '2020-01-01', time: '' }], todos: [], notes: [{ id: 'n1', title: 'Fikirler', tags: [], body: [{ tag: 'div', children: ['kahve dükkânı'] }], updatedAt: 5 }], goals: [] };
  let unlocked = false;
  const calls = [];
  const host = { read: () => data, unlocked: () => unlocked, changed: () => {}, version: '2.0.0',
    run: (action, input) => { calls.push([action, input]); return { id: 'yeni', title: input.title }; } };
  const tools = createTools(host);
  const call = (name, args) => respond({ jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name, arguments: args } }, tools, host).result;
  const names = respond({ jsonrpc: '2.0', id: 1, method: 'tools/list' }, tools, host).result.tools.map(tool => tool.name);
  assert.ok(names.includes('add_task') && !names.some(name => /vault|kasa|password|sifre|delete/i.test(name)));
  assert.equal(respond({ jsonrpc: '2.0', id: 1, method: 'initialize', params: { protocolVersion: '2025-03-26' } }, tools, host).result.protocolVersion, '2025-03-26');
  assert.equal(respond({ jsonrpc: '2.0', method: 'notifications/initialized' }, tools, host), undefined);
  assert.equal(call('get_today', {}).isError, true);
  unlocked = true;
  assert.equal(JSON.parse(call('get_today', {}).content[0].text).tasks[0].title, 'Toplantı');
  assert.match(call('search_notes', { query: 'KAHVE' }).content[0].text, /Fikirler/);
  assert.match(call('read_note', { id: 'n1' }).content[0].text, /^# Fikirler/);
  assert.equal(call('add_task', { title: 'Yeni' }).isError, true);
  call('add_task', { title: 'Yeni', date: '2027-01-02' });
  assert.deepEqual(calls.at(-1), ['taskSave', { title: 'Yeni', date: '2027-01-02' }]);
  // Gelir-gider: cüzdan adı verilmezse ilk cüzdan, verilirse o cüzdan; özet cüzdan cüzdan ve toplam gelir.
  data.money = { wallets: [
    { id: 'w1', title: 'Nakit', savings: [{ id: 's', title: 'Tatil', target: 900, saved: 100 }], entries: [{ type: 'expense', amount: 40, category: 'Kahve', date: '2027-01-06' }] },
    { id: 'w2', title: 'Banka', savings: [], entries: [{ type: 'income', amount: 1000, category: 'Maaş', date: '2027-01-05' }, { type: 'expense', amount: 10, category: 'Kahve', date: '2027-02-01' }] }] };
  call('add_money_entry', { type: 'expense', amount: 12, category: 'Simit', date: '2027-01-07' });
  assert.deepEqual(calls.at(-1), ['moneySave', { type: 'expense', amount: 12, category: 'Simit', date: '2027-01-07', walletId: 'w1' }]);
  call('add_money_entry', { type: 'income', amount: 5, category: 'Faiz', date: '2027-01-07', wallet: 'banka' });
  assert.equal(calls.at(-1)[1].walletId, 'w2');
  const missing = call('add_money_entry', { type: 'income', amount: 5, category: 'Faiz', wallet: 'Yok' });
  assert.ok(missing.isError && /Nakit, Banka/.test(missing.content[0].text));
  const summary = JSON.parse(call('get_money_summary', { month: '2027-01' }).content[0].text);
  assert.deepEqual(summary.total, { income: 1000, expense: 40, categories: { Kahve: 40 }, net: 960 });
  assert.deepEqual(summary.wallets.map(wallet => [wallet.name, wallet.income, wallet.expense, wallet.net, wallet.savings.length]), [['Nakit', 0, 40, -40, 1], ['Banka', 1000, 0, 1000, 0]]);
  // Finans özeti düzenli ödemeleri ve net varlığı da verir.
  data.money.recurring = [{ id: 'r1', title: 'Film', kind: 'subscription', amount: 230, period: 'monthly', next: '2027-02-01' }];
  data.money.assets = [{ id: 'a1', title: 'Altın', type: 'gold', quantity: 2, price: 3000 }, { id: 'a2', title: 'Kredi', type: 'debt', quantity: 1, price: 1000 }];
  const finance = JSON.parse(call('get_money_summary', { month: '2027-01' }).content[0].text);
  assert.deepEqual([finance.recurring, finance.netWorth], [[{ title: 'Film', kind: 'subscription', amount: 230, period: 'monthly', next: '2027-02-01' }], 5000]);
  // Rutinler: işaretleme done ile, sayı value ile yazılır. Eski sürümden kalan "arşivli" işareti yok sayılır, rutin görünür.
  data.routines = [{ id: 'ru1', title: 'Su', kind: 'count', target: 8, unit: 'bardak', days: [0, 1, 2, 3, 4, 5, 6], createdAt: '2027-01-01', log: { '2027-01-02': 8, '2027-01-03': 3 } },
    { id: 'ru2', title: 'Eski', kind: 'check', target: 1, archived: true, days: [0, 1, 2, 3, 4, 5, 6], createdAt: '2027-01-01', log: {} }];
  const listed = JSON.parse(call('get_routines', { date: '2027-01-02' }).content[0].text);
  assert.deepEqual(listed.map(item => [item.id, item.due, item.value, item.done, item.target]), [['ru1', true, 8, true, 8], ['ru2', true, null, false, null]]);
  assert.equal(call('log_routine', { id: 'ru1' }).isError, true);
  call('log_routine', { id: 'ru1', date: '2027-01-03', value: 6 });
  assert.deepEqual(calls.at(-1), ['routineLog', { id: 'ru1', date: '2027-01-03', value: 6 }]);
  call('log_routine', { id: 'ru2', date: '2027-01-03', done: true });
  assert.deepEqual(calls.at(-1), ['routineLog', { id: 'ru2', date: '2027-01-03', done: true }]);
  assert.equal(names.length, 15);
  assert.equal(respond({ jsonrpc: '2.0', id: 2, method: 'olmayan' }, tools, host).error.code, -32601);
});
test('MCP sunucusu: anahtarsız, yanlış anahtarlı ve tarayıcıdan gelen istekleri reddeder', async () => {
  const { createServer } = require('../src/mcp');
  const host = { read: () => ({ tasks: [] }), unlocked: () => true, changed: () => {}, version: '2.0.0', run: () => ({}) };
  const server = await createServer({ port: 47655, token: 'dogru-anahtar', host });
  try {
    const post = (headers, body = { jsonrpc: '2.0', id: 1, method: 'ping' }) => fetch('http://127.0.0.1:47655/mcp', { method: 'POST', headers, body: JSON.stringify(body) });
    assert.equal((await post({})).status, 401);
    assert.equal((await post({ Authorization: 'Bearer yanlis' })).status, 401);
    assert.equal((await post({ Authorization: 'Bearer dogru-anahtar', Origin: 'https://ornek.com' })).status, 403);
    const fine = await post({ Authorization: 'Bearer dogru-anahtar' });
    assert.deepEqual([fine.status, (await fine.json()).result], [200, {}]);
    assert.equal((await post({ Authorization: 'Bearer dogru-anahtar' }, { jsonrpc: '2.0', method: 'notifications/initialized' })).status, 202);
  } finally { server.closeAllConnections(); await new Promise(done => server.close(done)); }
});

test('rutin: işaretleme, sayaç, sınır, seri ve oran', () => {
  const R = require('../src/routines');
  const data = {};
  const check = R.saveRoutine(data, { title: '  Kitap   oku ', icon: '📚', days: [1, 2, 3, 4, 5] }, '2027-01-04');
  assert.deepEqual([check.title, check.kind, check.target, check.days, check.createdAt], ['Kitap oku', 'check', 1, [1, 2, 3, 4, 5], '2027-01-04']);
  // 4 Ocak 2027 pazartesi. Hafta içi rutini cumartesi ve pazar sayılmaz; hafta sonu seriyi bozmaz.
  for (const date of ['2027-01-04', '2027-01-05', '2027-01-06', '2027-01-07', '2027-01-08', '2027-01-11']) R.logRoutine(data, { id: check.id, date, done: true }, '2027-01-12');
  assert.deepEqual(R.streakOf(check, '2027-01-12'), { current: 6, best: 6 });
  assert.equal(R.isDue(check, '2027-01-09'), false);
  // Bugün henüz yapılmadıysa seri bozulmaz ve oran paydasına girmez; dün atlandıysa bozulur.
  assert.deepEqual(R.rateOf(check, '2027-01-04', '2027-01-12', '2027-01-12'), { due: 6, done: 6, percent: 100 });
  assert.deepEqual(R.streakOf(check, '2027-01-13'), { current: 0, best: 6 });
  R.logRoutine(data, { id: check.id, date: '2027-01-11' }, '2027-01-12');
  assert.equal(R.valueOf(check, '2027-01-11'), null);
  assert.throws(() => R.logRoutine(data, { id: check.id, date: '2027-02-01', done: true }, '2027-01-12'), /İleri/);
  assert.throws(() => R.logRoutine(data, { id: check.id, date: '2020-01-01', done: true }, '2027-01-12'), /eski/);
  assert.throws(() => R.saveRoutine(data, { title: 'Günsüz', days: [] }), /En az bir gün/);
  // Sayaç: adım adım artar, sıfıra inince kayıt silinir, hedefe ulaşınca tamam sayılır.
  const water = R.saveRoutine(data, { title: 'Su', kind: 'count', target: '8', unit: 'bardak', step: 1 }, '2027-01-04');
  R.logRoutine(data, { id: water.id, date: '2027-01-04', delta: 1 }, '2027-01-04');
  R.logRoutine(data, { id: water.id, date: '2027-01-04', delta: 3 }, '2027-01-04');
  assert.deepEqual([R.valueOf(water, '2027-01-04'), R.isDone(water, '2027-01-04'), R.ratioOf(water, '2027-01-04')], [4, false, .5]);
  R.logRoutine(data, { id: water.id, date: '2027-01-04', value: '8,5' }, '2027-01-04');
  assert.deepEqual([R.valueOf(water, '2027-01-04'), R.isDone(water, '2027-01-04'), R.ratioOf(water, '2027-01-04')], [8.5, true, 1]);
  R.logRoutine(data, { id: water.id, date: '2027-01-04', delta: -20 }, '2027-01-04');
  assert.equal(R.valueOf(water, '2027-01-04'), null);
  assert.throws(() => R.saveRoutine(data, { title: 'Hedefsiz', kind: 'count', target: '' }), /hedef/);
  // Sınır: sıfır gerçek bir kayıttır; sınırın altı tamam, üstü tutmadı.
  const coffee = R.saveRoutine(data, { title: 'Kahve', kind: 'limit', target: 2, unit: 'fincan' }, '2027-01-04');
  R.logRoutine(data, { id: coffee.id, date: '2027-01-04', value: 0 }, '2027-01-05');
  R.logRoutine(data, { id: coffee.id, date: '2027-01-05', value: 3 }, '2027-01-05');
  assert.deepEqual([R.isDone(coffee, '2027-01-04'), R.isDone(coffee, '2027-01-05'), R.ratioOf(coffee, '2027-01-05')], [true, false, .3]);
  R.logRoutine(data, { id: coffee.id, date: '2027-01-05', value: null }, '2027-01-05');
  assert.equal(R.valueOf(coffee, '2027-01-05'), null);
  assert.deepEqual(R.totalsOf(coffee), { days: 1, logged: 1, sum: 0, average: 0 });
  // Günün özeti: pazartesi üç rutin geçerli. Arşiv kaldırıldı; eski veride kalan işaret yok sayılır.
  R.logRoutine(data, { id: water.id, date: '2027-01-04', value: 8 }, '2027-01-04');
  assert.deepEqual(R.dayProgress(R.list(data), '2027-01-04'), { due: 3, done: 3, ratio: 1 });
  assert.equal(R.archiveRoutine, undefined);
  coffee.archived = true;
  assert.equal(R.dayProgress(R.list(data), '2027-01-04').due, 3);
  delete coffee.archived;
  // Hafta: kitap 5/5, su 1/6, kahve 1/6 (bugün henüz yapılmadığı için paydada yok; sınırlı rutinde kayıt girilmeyen gün tutulmuş sayılmaz) → 7/17.
  assert.equal(R.weekRate(data, '2027-01-04', '2027-01-10', '2027-01-10'), 41);
  assert.equal(R.weekRate({}, '2027-01-04', '2027-01-10', '2027-01-10'), null);
  // Düzenleme kayıtları korur; işaretleme ile sayı arasında tür değişirse kayıtlar sıfırlanır.
  R.saveRoutine(data, { id: water.id, title: 'Su iç', kind: 'count', target: 10, unit: 'bardak' });
  assert.deepEqual([water.title, water.target, water.log['2027-01-04'], water.createdAt], ['Su iç', 10, 8, '2027-01-04']);
  R.saveRoutine(data, { id: water.id, title: 'Su iç', kind: 'check' });
  assert.deepEqual(water.log, {});
  // Paket: aynı adlı rutin yeniden eklenmez. Sıralama ve silme.
  const added = R.saveRoutines(data, [{ title: 'su iç' }, { title: 'Yürüyüş', kind: 'count', target: 30, unit: 'dk', step: 10 }, { title: '' }], '2027-01-12');
  assert.deepEqual(added.map(item => item.title), ['Yürüyüş']);
  reorderKind(data, { kind: 'routines', id: added[0].id, targetId: check.id });
  assert.equal(data.routines[0].title, 'Yürüyüş');
  R.removeRoutine(data, check.id);
  assert.deepEqual(data.routines.map(item => item.title), ['Yürüyüş', 'Su iç', 'Kahve']);
  assert.throws(() => R.logRoutine(data, { id: check.id, done: true }), /bulunamıyor/);
});

test('rutin şablonları: adlar benzersiz, değerler geçerli, paketler var olan şablonları gösterir', () => {
  const R = require('../src/routines');
  const source = fs.readFileSync(path.join(__dirname, '..', 'src', 'routine-templates.js'), 'utf8');
  const { ROUTINE_TEMPLATES, ROUTINE_BUNDLES, routineTemplateInput } = new Function(source + '\nreturn { ROUTINE_TEMPLATES, ROUTINE_BUNDLES, routineTemplateInput };')();
  const rows = ROUTINE_TEMPLATES.flatMap(([, , list]) => list);
  assert.ok(rows.length >= 60);
  assert.equal(new Set(rows.map(row => row[0].toLocaleLowerCase('tr-TR'))).size, rows.length);
  const data = {};
  for (const row of rows.slice(0, R.MAX_ROUTINES)) {
    const saved = R.saveRoutine(data, routineTemplateInput(row), '2027-01-04');
    assert.deepEqual([saved.title, saved.kind, saved.icon, saved.color, saved.part], [row[0], row[2], row[1], row[7], row[6]]);
  }
  for (const [, , titles] of ROUTINE_BUNDLES) for (const title of titles) assert.ok(rows.some(row => row[0] === title), title);
});

test('finans: düzenli ödeme vadesi, ödeme kaydı ve aylık karşılık', () => {
  const money = require('../src/money');
  const data = {};
  money.migrateWallets(data);
  const second = money.saveWallet(data, { title: 'Banka' });
  assert.equal(money.nextDue('2027-01-31', 'monthly', 31), '2027-02-28');
  assert.equal(money.nextDue('2027-02-28', 'monthly', 31), '2027-03-31');
  assert.equal(money.nextDue('2027-11-15', 'quarterly', 15), '2028-02-15');
  assert.equal(money.nextDue('2028-02-29', 'yearly', 29), '2029-02-28');
  assert.equal(money.nextDue('2027-01-28', 'weekly', 28), '2027-02-04');
  const film = money.saveRecurring(data, { title: 'Film', kind: 'subscription', amount: '229,99', period: 'monthly', next: '2027-01-31', walletId: second.id });
  assert.deepEqual([film.amount, film.day, film.category, film.walletId], [229.99, 31, 'Abonelik', second.id]);
  assert.throws(() => money.saveRecurring(data, { title: 'Hatalı', amount: 0, period: 'monthly', next: '2027-01-01' }));
  assert.throws(() => money.saveRecurring(data, { title: 'Hatalı', amount: 5, period: 'bazen', next: '2027-01-01' }), /sıklıkla/);
  // Ödendi: seçilen cüzdana gider yazılır, vade ay sonuna çekilir ve sonraki ay yeniden 31'e döner.
  let paid = money.payRecurring(data, { id: film.id }, '2027-01-30');
  assert.deepEqual([paid.entry.type, paid.entry.amount, paid.entry.category, paid.entry.note, paid.entry.date, film.next, film.lastPaid],
    ['expense', 229.99, 'Abonelik', 'Film', '2027-01-30', '2027-02-28', '2027-01-30']);
  assert.equal(data.money.wallets.find(wallet => wallet.id === second.id).entries.length, 1);
  paid = money.payRecurring(data, { id: film.id, skip: true }, '2027-02-28');
  assert.deepEqual([paid.entry, film.next, film.lastPaid], [null, '2027-03-31', '2027-01-30']);
  // Fatura gerçek tutarla ödenir; düzenli gelir gelir olarak yazılır.
  const power = money.saveRecurring(data, { title: 'Elektrik', kind: 'bill', amount: 400, period: 'monthly', next: '2027-02-10' });
  assert.equal(money.payRecurring(data, { id: power.id, amount: 512.4 }, '2027-02-09').entry.amount, 512.4);
  const pay = money.saveRecurring(data, { title: 'Burs', kind: 'income', amount: 3000, period: 'monthly', next: '2027-02-15' });
  assert.equal(money.payRecurring(data, { id: pay.id }, '2027-02-15').entry.type, 'income');
  assert.deepEqual([money.monthlyAmount({ amount: 1200, period: 'yearly' }), money.monthlyAmount({ amount: 300, period: 'quarterly' }), money.monthlyAmount({ amount: 30, period: 'weekly' })], [100, 100, 130]);
  // Tarih elle değişmezse vade günü korunur; cüzdan silinince ödeme ilk cüzdana döner; geçiş düzenli ödemeleri silmez.
  money.saveRecurring(data, { id: film.id, title: 'Film+', kind: 'subscription', amount: 250, period: 'monthly', next: film.next, walletId: second.id });
  assert.deepEqual([film.title, film.day, film.lastPaid], ['Film+', 31, '2027-01-30']);
  money.removeWallet(data, second.id);
  assert.equal(film.walletId, '');
  money.migrateWallets(data);
  assert.equal(money.recurringList(data).length, 3);
  money.removeRecurring(data, power.id);
  assert.deepEqual(money.recurringList(data).map(item => item.title), ['Film+', 'Burs']);
});

test('finans: varlık defteri, net değer ve seyir', () => {
  const money = require('../src/money');
  const data = {};
  const gold = money.saveAsset(data, { title: 'Gram altın', type: 'gold', quantity: '10', price: '3000', unit: 'gr' }, '2027-01-01');
  const debt = money.saveAsset(data, { title: 'Kredi', type: 'debt', price: 5000 }, '2027-01-01');
  assert.deepEqual([money.assetValue(gold), debt.quantity, money.netWorth(money.assetList(data))], [30000, 1, 25000]);
  // Aynı gün güncelleme o günün izini değiştirir; başka gün yeni iz ekler; değer değişmezse iz eklenmez.
  money.saveAsset(data, { id: gold.id, title: 'Gram altın', type: 'gold', quantity: 10, price: 3100, unit: 'gr' }, '2027-01-01');
  money.saveAsset(data, { id: gold.id, title: 'Gram altın', type: 'gold', quantity: 12, price: 3200, unit: 'gr' }, '2027-01-10');
  money.saveAsset(data, { id: gold.id, title: 'Gram altın', type: 'gold', quantity: 12, price: 3200, unit: 'gr', note: 'kasa' }, '2027-01-12');
  assert.deepEqual(gold.history, [{ date: '2027-01-01', value: 31000 }, { date: '2027-01-10', value: 38400 }]);
  assert.deepEqual(money.worthHistory(money.assetList(data)), [{ date: '2027-01-01', value: 26000 }, { date: '2027-01-10', value: 33400 }]);
  assert.throws(() => money.saveAsset(data, { title: 'Hatalı', quantity: 0, price: 5 }), /Miktar/);
  assert.throws(() => money.saveAsset(data, { title: '', price: 5 }), /ad/);
  money.removeAsset(data, debt.id);
  assert.equal(money.netWorth(money.assetList(data)), 38400);
  assert.ok(Array.isArray(data.money.wallets) && data.money.wallets.length === 1);
});

test('ayarlar: yeni kartlar, menü grupları ve Rutin başlangıç sayfası', () => {
  const data = { settings: { todayOrder: ['countdown', 'word', 'upcoming'] } };
  assert.deepEqual(settings(data).todayOrder, ['routine', 'countdown', 'word', 'upcoming']);
  editSettings(data, { startPage: 'routines', showRoutine: false, navCollapsed: true, navClosed: ['know', 'olmayan', 'know'] });
  const saved = settings(data);
  assert.deepEqual([saved.startPage, saved.showRoutine, saved.navCollapsed, saved.navClosed, saved.shortcuts.routines], ['routines', false, true, ['know'], 'Ctrl+Shift+U']);
});

test('arama rutinleri de bulur, haftalık özet rutin oranını verir', () => {
  const { search } = require('../src/search');
  const { insights } = require('../src/insights');
  const R = require('../src/routines');
  const data = { tasks: [], notes: [] };
  const walk = R.saveRoutine(data, { title: 'Sabah yürüyüşü', note: 'parkta' }, '2027-01-04');
  assert.deepEqual(search(data, new Map(), 'PARK').routines, [{ id: walk.id, title: 'Sabah yürüyüşü' }]);
  assert.deepEqual(search(data, new Map(), '').routines, []);
  for (const date of ['2027-01-04', '2027-01-05', '2027-01-06']) R.logRoutine(data, { id: walk.id, date, done: true }, '2027-01-07');
  const result = insights(data, { memorized: [], permanent: 0, streak: 0 }, new Date('2027-01-07T12:00:00').getTime());
  assert.equal(result.thisWeek.routine, 100);
  assert.equal(result.lastWeek.routine, null);
});
