const { dateKey, addDays } = require('./repeat');
const { totals, allEntries } = require('./money');
const routines = require('./routines');

// Tamamlanan Pomodoro oturumu kaydı.
function logFocus(data, { minutes, label }, now = Date.now()) {
  const length = Math.round(Number(minutes));
  if (!Number.isFinite(length) || length < 1 || length > 600) throw new Error('Pomodoro süresi geçersiz.');
  const sessions = data.focus ||= [];
  sessions.push({ at: now, minutes: length, label: String(label ?? '').trim().slice(0, 120) });
  if (sessions.length > 5000) sessions.splice(0, sessions.length - 5000);
}
function weekStartKey(now, weekStart) {
  const date = new Date(now);
  return addDays(dateKey(date), -((date.getDay() - weekStart + 7) % 7));
}
// İstatistik sayfası ve haftalık özet için sayılar. Hepsi mevcut veriden hesaplanır, ayrıca bir şey saklanmaz.
function insights(data, words, now = Date.now()) {
  const today = dateKey(new Date(now));
  const dayOf = time => dateKey(new Date(time));
  const archive = data.archive || [];
  const focus = data.focus || [];
  const days = [];
  for (let offset = 13; offset >= 0; offset--) {
    const date = addDays(today, -offset);
    days.push({ date, done: archive.filter(row => dayOf(row.completedAt) === date).length,
      focus: focus.filter(row => dayOf(row.at) === date).reduce((sum, row) => sum + row.minutes, 0) });
  }
  const start = weekStartKey(now, data.settings?.weekStart === 0 ? 0 : 1);
  // Haftalık gelir ve gider, bütün cüzdanların toplamıdır.
  const entries = allEntries(data);
  const week = from => {
    const to = addDays(from, 6);
    const inside = time => dayOf(time) >= from && dayOf(time) <= to;
    const money = totals(entries, from, to);
    return {
      from, to, done: archive.filter(row => inside(row.completedAt)).length,
      focus: focus.filter(row => inside(row.at)).reduce((sum, row) => sum + row.minutes, 0),
      studyDays: (data.wordProgress?.studied || []).filter(day => day >= from && day <= to).length,
      tests: (data.wordProgress?.history || []).filter(row => inside(row.at)).length,
      goals: (data.goals || []).filter(goal => goal.done && goal.completedAt && inside(goal.completedAt)).length,
      notes: (data.notes || []).filter(note => note.updatedAt && inside(note.updatedAt)).length,
      income: money.income, expense: money.expense,
      // Rutinlerin haftalık tutma oranı (yüzde); hiç rutin yoksa null.
      routine: routines.weekRate(data, from, to < today ? to : today, today)
    };
  };
  const history = data.wordProgress?.history || [];
  const answered = history.reduce((sum, row) => sum + row.total, 0);
  return {
    days, thisWeek: week(start), lastWeek: week(addDays(start, -7)),
    totals: {
      done: archive.length, waiting: data.tasks.length + (data.todos || []).length, notes: (data.notes || []).length,
      goalsDone: (data.goals || []).filter(goal => goal.done).length, goalsOpen: (data.goals || []).filter(goal => !goal.done).length,
      memorized: words.memorized.length, permanent: words.permanent, streak: words.streak,
      focusMinutes: focus.reduce((sum, row) => sum + row.minutes, 0), focusToday: days.at(-1).focus,
      tests: history.length, testRate: answered ? Math.round(history.reduce((sum, row) => sum + row.score, 0) / answered * 100) : null
    }
  };
}
module.exports = { logFocus, insights, weekStartKey };
