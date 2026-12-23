const { randomUUID } = require('node:crypto');
const { archive } = require('./archive');
const { dateKey, addDays, nextDate } = require('./repeat');

function validDate(key) {
  return typeof key === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(key) &&
    dateKey(new Date(key + 'T12:00:00')) === key;
}
function saveTask(data, input) {
  const existing = data.tasks.find(task => task.id === input.id);
  const title = String(input.title ?? '').trim().slice(0, 200);
  if (!title || !validDate(input.date)) throw new Error('Görev başlığı ve geçerli bir tarih gerekli.');
  const time = input.time || '';
  if (time && !/^([01]\d|2[0-3]):[0-5]\d$/.test(time)) throw new Error('Geçerli bir saat seçin.');
  const repeat = { type: input.repeat?.type || 'none' };
  if (repeat.type === 'weekly') {
    repeat.days = [...new Set((input.repeat.days || []).filter(day => Number.isInteger(day) && day >= 0 && day <= 6))];
    if (!repeat.days.length) throw new Error('Tekrar için en az bir gün seçin.');
  } else if (repeat.type === 'monthly') {
    repeat.day = Number(input.repeat.day);
    if (!Number.isInteger(repeat.day) || repeat.day < 1 || repeat.day > 31) throw new Error('Ayın günü 1 ile 31 arasında olmalı.');
  } else if (repeat.type === 'yearly') {
    const [, month, day] = input.date.split('-').map(Number);
    const keepAnchor = existing?.date === input.date && existing.repeat?.type === 'yearly';
    Object.assign(repeat, keepAnchor ? existing.repeat : { month, day });
  } else if (!['none', 'daily'].includes(repeat.type)) {
    throw new Error('Geçerli bir tekrar türü seçin.');
  }
  const alarm = Boolean(input.alarm);
  const reminder = Boolean(input.reminder) || alarm;
  const scheduleChanged = !existing || existing.date !== input.date || existing.time !== time ||
    existing.reminder !== reminder || Boolean(existing.alarm) !== alarm;
  const task = {
    ...existing, id: existing?.id || randomUUID(), title, description: String(input.description ?? '').slice(0, 10000),
    date: input.date, time, priority: ['urgent', 'normal', 'low'].includes(input.priority) ? input.priority : 'normal',
    reminder, alarm, repeat, done: existing?.done || false
  };
  if (scheduleChanged) {
    delete task.snoozedUntil;
    delete task.remindedAt;
  }
  if (existing) Object.assign(existing, task);
  else data.tasks.push(task);
  if (existing && scheduleChanged) {
    delete existing.snoozedUntil;
    delete existing.remindedAt;
  }
  return task;
}
function completeTask(data, id) {
  const task = data.tasks.find(item => item.id === id);
  if (!task || task.done) return;
  task.done = true;
  const date = !task.repeatSpawned && nextDate(task.date, task.repeat || { type: 'none' });
  if (date) {
    const next = { ...task, id: randomUUID(), date, done: false };
    delete next.repeatSpawned;
    delete next.snoozedUntil;
    delete next.remindedAt;
    data.tasks.push(next);
    task.repeatSpawned = true;
  }
  archive(data, 'task', id);
}
function archiveCompletedTasks(data) {
  const completed = data.tasks.filter(task => task.done);
  for (const task of completed) {
    if (task.repeat?.type && task.repeat.type !== 'none') task.repeatSpawned = true;
    archive(data, 'task', task.id);
  }
  return Boolean(completed.length);
}
module.exports = { dateKey, addDays, validDate, nextDate, saveTask, completeTask, archiveCompletedTasks };
