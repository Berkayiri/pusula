const test = require('node:test');
const assert = require('node:assert/strict');
const { dueAt, dueTasks, missedTasks, snooze } = require('../src/reminder-logic');

test('açılıştan önce vadesi geçen etkin ve tamamlanmamış hatırlatıcılar kaçırılmış sayılır', () => {
  const task = { date: '2026-11-07', time: '10:00', reminder: true };
  const startup = new Date('2026-11-07T10:01').getTime();
  const future = { ...task, time: '12:00' };
  const exact = { ...task, time: '10:01' };
  const rows = [task, future, exact, { ...task, reminder: false }, { ...task, done: true }];
  assert.deepEqual(missedTasks(rows, startup), [task]);
  assert.deepEqual(dueTasks(rows, startup), [task, exact]);
});
test('erteleme yeniden başlatmada da geçerli olan yeni bir zaman belirler', () => {
  const task = { date: '2026-11-07', time: '08:00', reminder: true };
  const now = new Date('2026-11-07T10:00').getTime();
  snooze(task, 'ten', now);
  assert.equal(dueAt(task), now + 600000);
  assert.deepEqual(missedTasks([task], now + 1000), []);
  snooze(task, 'hour', now);
  assert.equal(dueAt(task), now + 3600000);
  snooze(task, 'tomorrow', now);
  assert.equal(dueAt(task), new Date('2026-11-08T08:00').getTime());
});
