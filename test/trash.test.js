const test = require('node:test');
const assert = require('node:assert/strict');
const { KEEP_MS, migrateRetention, expiresAt, discard, restore, purge, expired } = require('../src/trash');

test('çöp kutusu her kayıt türünü 24 saat tutar, süre dolunca temizler', () => {
  const task = { id: 't', title: 'Görev' };
  const note = { id: 'n', title: 'Not' };
  const todo = { id: 'y', title: 'Yapılacak' };
  const data = { tasks: [task], notes: [note], todos: [todo], settings: { trashDays: 1 } };
  discard(data, 'task', 't', 100);
  discard(data, 'note', 'n', 100);
  discard(data, 'todo', 'y', 100);
  assert.deepEqual(data.tasks, []);
  assert.deepEqual(data.notes, []);
  assert.deepEqual(data.todos, []);
  assert.equal(KEEP_MS, 86400000);
  const boundary = 100 + KEEP_MS;
  assert.equal(expired(data, boundary - 1), false);
  restore(data, 'note', 'n', boundary - 1);
  assert.deepEqual(data.notes, [note]);
  assert.equal(expired(data, boundary), true);
  purge(data, boundary);
  restore(data, 'task', 't', boundary);
  assert.deepEqual(data.tasks, []);
  assert.deepEqual(data.todos, []);
  assert.deepEqual(data.trash, []);
});

test('eski çöp kayıtları yükseltmede silinmez ve bir kez 24 saatlik geri alma süresi kazanır', () => {
  const upgradedAt = 3 * KEEP_MS;
  const original = { type: 'note', item: { id: 'n', title: 'Eski not' }, deletedAt: 100 };
  const data = { tasks: [], trash: [original], settings: { trashDays: 1 } };
  assert.equal(migrateRetention(data, upgradedAt), true);
  assert.equal(migrateRetention(data, upgradedAt + 500), false);
  assert.equal(expiresAt(data, original), upgradedAt + KEEP_MS);
  purge(data, upgradedAt + KEEP_MS - 1);
  assert.deepEqual(data.trash, [original]);
  purge(data, upgradedAt + KEEP_MS);
  assert.deepEqual(data.trash, []);
});
