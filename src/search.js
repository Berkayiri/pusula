const { noteText } = require('./notes');

const normalize = (text, locale) => String(text ?? '').trim().normalize('NFC').toLocaleLowerCase(locale);
function search(data, dictionary, text, limit = 25) {
  const tr = normalize(text, 'tr-TR');
  if (!tr) return { tasks: [], todos: [], notes: [], goals: [], attendance: [], countdowns: [], routines: [], words: [] };
  const en = normalize(text, 'en-US');
  const contains = value => normalize(value, 'tr-TR').includes(tr);
  return {
    tasks: data.tasks.filter(task => [task.title, task.description].some(contains)).slice(0, limit)
      .map(({ id, title, date }) => ({ id, title, date })),
    todos: (data.todos || []).filter(todo => [todo.title, ...(todo.steps || []).map(step => step.title)].some(contains)).slice(0, limit)
      .map(({ id, title }) => ({ id, title })),
    goals: (data.goals || []).filter(goal => [goal.title, goal.detail, ...(goal.steps || []).map(step => step.title)].some(contains))
      .slice(0, limit).map(({ id, title }) => ({ id, title })),
    attendance: (data.attendance || []).filter(course => contains(course.title)).slice(0, limit).map(({ id, title }) => ({ id, title })),
    countdowns: (data.countdowns || []).filter(entry => contains(entry.title)).slice(0, limit).map(({ id, title }) => ({ id, title })),
    routines: (Array.isArray(data.routines) ? data.routines : []).filter(item => item && [item.title, item.note].some(contains)).slice(0, limit).map(({ id, title }) => ({ id, title })),
    notes: (data.notes || []).filter(note => [note.title, ...note.tags, noteText(note.body)].some(contains)).slice(0, limit)
      .map(({ id, title }) => ({ id, title })),
    words: [...dictionary.values()].filter(word => normalize(word.en, 'en-US').includes(en) ||
      normalize(word.example_en, 'en-US').includes(en) || contains(word.tr) || contains(word.example_tr)).slice(0, limit)
  };
}
module.exports = { search };
