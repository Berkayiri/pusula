const { addDays, dateKey } = require('./tasks');

const LATE_MS = 5 * 60000;
function dueAt(task, fallback = '09:00') {
  if (!task.reminder || task.done) return Infinity;
  return task.snoozedUntil || new Date(task.date + 'T' + (task.time || fallback)).getTime();
}
function dueTasks(tasks, now, fallback) {
  return tasks.filter(task => dueAt(task, fallback) <= now).sort((a, b) => dueAt(a, fallback) - dueAt(b, fallback));
}
function missedTasks(tasks, startup, fallback) {
  return dueTasks(tasks, startup - 1, fallback);
}
// Alarmı saatinden en az beş dakika sonra fark edilen görev "kaçırılmış" sayılır.
function missedAlarm(task, now, fallback) {
  return Boolean(task.alarm) && now - dueAt(task, fallback) >= LATE_MS;
}
function snooze(task, action, now, fallback = '09:00') {
  if (action === 'ten') task.snoozedUntil = now + 600000;
  else if (action === 'hour') task.snoozedUntil = now + 3600000;
  else if (action === 'tomorrow') task.snoozedUntil = new Date(addDays(dateKey(new Date(now)), 1) + 'T' + (task.time || fallback)).getTime();
  else throw new Error('Geçersiz erteleme süresi.');
}
module.exports = { dueAt, dueTasks, missedTasks, missedAlarm, snooze, LATE_MS };
