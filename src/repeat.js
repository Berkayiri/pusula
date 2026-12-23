// Tekrarlayan görevlerin tarih hesabı. Hem ana süreçte hem ekranda kullanılır.
const repeatDates = (() => {
  const pad = number => String(number).padStart(2, '0');
  const dateKey = (date = new Date()) => [date.getFullYear(), pad(date.getMonth() + 1), pad(date.getDate())].join('-');
  function addDays(key, days) {
    const date = new Date(key + 'T12:00:00');
    date.setDate(date.getDate() + days);
    return dateKey(date);
  }
  function nextDate(key, repeat) {
    if (repeat.type === 'daily') return addDays(key, 1);
    if (repeat.type === 'weekly' && repeat.days.length) {
      for (let offset = 1; offset <= 7; offset++) {
        const candidate = addDays(key, offset);
        if (repeat.days.includes(new Date(candidate + 'T12:00:00').getDay())) return candidate;
      }
    }
    const [year, month] = key.split('-').map(Number);
    if (repeat.type === 'monthly') {
      return dateKey(new Date(year, month, Math.min(repeat.day, new Date(year, month + 1, 0).getDate())));
    }
    if (repeat.type === 'yearly') {
      return dateKey(new Date(year + 1, repeat.month - 1,
        Math.min(repeat.day, new Date(year + 1, repeat.month, 0).getDate())));
    }
    return null;
  }
  // Görevin kendi tarihinden sonraki, [from, to] aralığına düşen tekrar günleri.
  function upcoming(task, from, to) {
    const repeat = task.repeat;
    if (!repeat || !repeat.type || repeat.type === 'none' || task.done || task.repeatSpawned) return [];
    const dates = [];
    let current = task.date;
    if (repeat.type === 'daily' && current < addDays(from, -1)) current = addDays(from, -1);
    for (let guard = 0; guard < 4000; guard++) {
      current = nextDate(current, repeat);
      if (!current || current > to) break;
      if (current >= from) dates.push(current);
    }
    return dates;
  }
  return { dateKey, addDays, nextDate, upcoming };
})();

if (typeof module !== 'undefined') module.exports = repeatDates;
