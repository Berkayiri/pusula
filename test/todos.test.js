const test = require('node:test');
const assert = require('node:assert/strict');
const { migrateUndatedTasks, saveTodo, moveTodo, saveGroup, assignGroup, removeGroup } = require('../src/todos');
const { discard, restore } = require('../src/trash');

test('v1 aktarımı tarihli görevleri, diğer verileri ve tarihsiz kayıtların alanlarını korur', () => {
  const dated = { id: '1', title: 'Takvimde', date: '2026-11-07', time: '09:00', reminder: true };
  const undated = { id: '2', title: 'Listede', date: '', description: 'Eski açıklama' };
  const deleted = { type: 'task', item: { id: '3', title: 'Çöpte' }, deletedAt: 100 };
  const data = { tasks: [dated, undated], trash: [deleted], notes: [{ id: '4' }], settings: { theme: 'dark' } };
  assert.equal(migrateUndatedTasks(data), true);
  assert.equal(migrateUndatedTasks(data), false);
  assert.deepEqual(data.tasks, [dated]);
  assert.deepEqual(data.todos, [undated]);
  assert.deepEqual(data.trash, [{ ...deleted, type: 'todo', deletedAt: 100 }]);
  assert.deepEqual(data.notes, [{ id: '4' }]);
  assert.equal(data.settings.theme, 'dark');
  restore(data, 'todo', '3', 101);
  assert.equal(data.todos[1].title, 'Çöpte');
});

test('yapılacak ekleme, düzenleme, tamamlama ve geri alma aynı kaydı kullanır', () => {
  const data = { tasks: [] };
  assert.throws(() => saveTodo(data, { title: '  ' }), /yaz/);
  saveTodo(data, { title: '  İlk metin ' });
  const [{ id, title }] = data.todos;
  assert.equal(title, 'İlk metin');
  saveTodo(data, { id, title: 'Yeni metin' });
  discard(data, 'todo', id, 100);
  assert.deepEqual(data.todos, []);
  assert.equal(data.trash[0].item.title, 'Yeni metin');
  restore(data, 'todo', id, 101);
  assert.deepEqual(data.todos, [{ id, title: 'Yeni metin', groupId: '' }]);
});

test('grup kaldırılırken aktif ve çöpteki yapılacaklar korunur', () => {
  const data = {};
  const group = saveGroup(data, { title: 'Etsy' });
  saveTodo(data, { title: 'İlk', groupId: group.id });
  saveTodo(data, { title: 'İkinci' });
  assignGroup(data, { id: data.todos[1].id, groupId: group.id });
  discard(data, 'todo', data.todos[1].id, 100);
  removeGroup(data, group.id);
  assert.equal(data.todos[0].groupId, '');
  assert.equal(data.trash[0].item.groupId, '');
  assert.deepEqual(data.todoGroups, []);
});

test('yapılacak sıralama, kayıtları hedefin önüne veya arkasına taşır', () => {
  const data = { todos: ['a', 'b', 'c'].map(id => ({ id, title: id })) };
  moveTodo(data, { id: 'c', targetId: 'a' });
  assert.deepEqual(data.todos.map(item => item.id), ['c', 'a', 'b']);
  moveTodo(data, { id: 'c', targetId: 'b', after: true });
  moveTodo(data, { id: 'a', targetId: 'silinmiş' });
  assert.deepEqual(data.todos.map(item => item.id), ['a', 'b', 'c']);
});
