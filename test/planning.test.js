const test = require('node:test');
const assert = require('node:assert/strict');
const { savePlan, removePlan, logAbsence, toggleGoal } = require('../src/planning');

test('geri sayım tarihini doğrular ve boş saati yerel gece yarısı olarak saklar', () => {
  const data = {};
  assert.throws(() => savePlan(data, 'countdowns', { title: 'Sınav', date: '2026-02-30' }), /tarih/);
  const entry = savePlan(data, 'countdowns', { title: 'Sınav', date: '2026-12-15' });
  assert.equal(entry.time, '00:00');
  savePlan(data, 'countdowns', { ...entry, time: '13:45' });
  assert.equal(data.countdowns[0].time, '13:45');
});
test('ders hakkı düzenlenirken kayıtlı devamsızlık, hedef düzenlenirken durum korunur', () => {
  const data = {};
  const course = savePlan(data, 'attendance', { title: 'Matematik', allowance: '2' });
  logAbsence(data, course.id, -1);
  assert.equal(course.used, 0);
  logAbsence(data, course.id, 1);
  savePlan(data, 'attendance', { ...course, allowance: '3' });
  assert.equal(course.used, 1);
  assert.equal(course.allowance, 3);
  const goal = savePlan(data, 'goals', { title: 'Oku' });
  toggleGoal(data, goal.id);
  savePlan(data, 'goals', { ...goal, title: 'Bir kitap oku' });
  assert.equal(goal.done, true);
  removePlan(data, 'goals', goal.id);
  assert.deepEqual(data.goals, []);
});
