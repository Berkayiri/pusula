const test = require('node:test');
const assert = require('node:assert/strict');
const { nextDate, saveTask, completeTask, archiveCompletedTasks } = require('../src/tasks');
const { unarchive } = require('../src/archive');

test('aylık tekrar 31 niyetini şubat, artık yıl ve martta korur', () => {
  const repeat = { type: 'monthly', day: 31 };
  assert.equal(nextDate('2024-01-31', repeat), '2024-02-29');
  assert.equal(nextDate('2025-01-31', repeat), '2025-02-28');
  assert.equal(nextDate('2024-02-29', repeat), '2024-03-31');
});
test('yıllık 29 Şubat tekrarı bir sonraki artık yılda geri gelir', () => {
  const repeat = { type: 'yearly', month: 2, day: 29 };
  assert.equal(nextDate('2024-02-29', repeat), '2025-02-28');
  assert.equal(nextDate('2027-02-28', repeat), '2028-02-29');
});
test('haftalık tekrar ve yinelenen tamamlama işlemi', () => {
  const data = { tasks: [] };
  const task = saveTask(data, { title: 'Yürüyüş', date: '2026-11-07', repeat: { type: 'weekly', days: [1, 3] } });
  completeTask(data, task.id);
  completeTask(data, task.id);
  assert.equal(data.tasks.length, 1);
  assert.equal(data.tasks[0].date, '2026-11-09');
  assert.equal(data.tasks[0].done, false);
  assert.equal(data.archive[0].item.id, task.id);
  unarchive(data, 'task', task.id);
  assert.equal(data.tasks.find(item => item.id === task.id).done, false);
  completeTask(data, task.id);
  assert.equal(data.tasks.length, 1);
  assert.equal(data.archive.length, 1);
});

test('eski tamamlanan görevler arşive taşınır ve tekrarları çoğalmaz', () => {
  const data = { tasks: [{ id: 'eski', date: '2026-11-07', done: true, repeat: { type: 'daily' } }] };
  assert.equal(archiveCompletedTasks(data), true);
  assert.equal(archiveCompletedTasks(data), false);
  unarchive(data, 'task', 'eski');
  completeTask(data, 'eski');
  assert.deepEqual(data.tasks, []);
});
