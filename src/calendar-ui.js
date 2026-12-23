'use strict';
let displayedMonth = new Date();
let calendarDrag;

async function openCalendarTask(task) {
  displayedMonth = new Date(task.date + 'T12:00:00');
  if (active === 'calendar') render();
  else await go('calendar');
  editTask(task);
}
// Bir tarih aralığındaki her şeyi gün gün toplar: görevler, tekrarların gelecek günleri ve tamamlananlar.
function calendarItems(from, to) {
  const days = new Map();
  const add = (date, entry) => {
    if (date < from || date > to) return;
    if (!days.has(date)) days.set(date, []);
    days.get(date).push(entry);
  };
  for (const task of state.tasks) {
    add(task.date, { task });
    for (const date of repeatDates.upcoming(task, from, to)) add(date, { task, ghost: true });
  }
  if (state.settings.showDone) {
    for (const row of state.archive) if (row.type === 'task') add(row.item.date, { task: row.item, done: true });
  }
  for (const list of days.values()) {
    list.sort((a, b) => Number(Boolean(a.done)) - Number(Boolean(b.done)) || (a.task.time || '').localeCompare(b.task.time || ''));
  }
  return days;
}
function restoreDone(task) {
  confirmAction('Görevi geri al', '“' + task.title + '” tamamlandı olarak işaretli. Yeniden bekleyen görevlere alınsın mı?',
    () => change('archiveRestore', { type: 'task', id: task.id }));
}
function calendarPill({ task, ghost, done }) {
  const label = [task.time, task.title].filter(Boolean).join(' ');
  const pill = button(label, () => done ? restoreDone(task) : editTask(task),
    'calendar-task ' + task.priority + (done ? ' done' : '') + (ghost ? ' ghost' : ''));
  pill.title = ghost ? task.title + ' · tekrar' : task.title;
  if (!ghost && !done) {
    pill.draggable = true;
    pill.addEventListener('dragstart', event => {
      calendarDrag = { action: 'taskMove', id: task.id };
      event.dataTransfer.setData('text/plain', task.id);
      event.dataTransfer.effectAllowed = 'move';
    });
    pill.addEventListener('dragend', () => { calendarDrag = undefined; });
  }
  return pill;
}
function calendarDrop(cell, key) {
  cell.addEventListener('dragover', event => {
    if (!calendarDrag) return;
    event.preventDefault();
    event.dataTransfer.dropEffect = 'move';
    cell.classList.add('drop-target');
  });
  cell.addEventListener('dragleave', event => {
    if (!cell.contains(event.relatedTarget)) cell.classList.remove('drop-target');
  });
  cell.addEventListener('drop', event => {
    event.preventDefault();
    cell.classList.remove('drop-target');
    const drag = calendarDrag;
    calendarDrag = undefined;
    if (!drag) return;
    change(drag.action, { id: drag.id, date: key }).then(() => {
      if (drag.action === 'todoSchedule') notify('Yapılacak ' + formatDate(key, { day: 'numeric', month: 'long' }) + ' gününe eklendi.', 1600);
    }).catch(showError);
  });
}
function calendarCell(date, items, month) {
  const key = localDate(date);
  const cell = el('div', 'calendar-day' + (month !== undefined && date.getMonth() !== month ? ' other-month' : '') + (key === today() ? ' current-day' : ''));
  const add = button(date.getDate(), () => editTask({}, key), 'calendar-date');
  add.setAttribute('aria-label', formatDate(key) + ' için yeni görev');
  cell.append(add);
  for (const entry of items.get(key) || []) cell.append(calendarPill(entry));
  calendarDrop(cell, key);
  return cell;
}
function calendarTodoTray() {
  const tray = el('div', 'calendar-todos');
  tray.append(el('span', 'calendar-todos-label', 'Yapılacaklar · güne sürükle'));
  for (const todo of state.todos) {
    const chip = el('span', 'calendar-todo ' + (todo.priority || 'normal'), todo.title);
    chip.draggable = true;
    chip.title = todo.title;
    chip.addEventListener('dragstart', event => {
      calendarDrag = { action: 'todoSchedule', id: todo.id };
      event.dataTransfer.setData('text/plain', todo.id);
      event.dataTransfer.effectAllowed = 'move';
    });
    chip.addEventListener('dragend', () => { calendarDrag = undefined; });
    tray.append(chip);
  }
  return tray;
}
views.set('calendar', () => {
  const mode = state.settings.calendarView;
  const weekStart = state.settings.weekStart;
  const cursor = new Date(displayedMonth.getFullYear(), displayedMonth.getMonth(), displayedMonth.getDate(), 12);
  const year = cursor.getFullYear();
  const month = cursor.getMonth();
  const weekFirst = new Date(year, month, cursor.getDate() - (cursor.getDay() - weekStart + 7) % 7, 12);
  const weekLast = new Date(weekFirst.getFullYear(), weekFirst.getMonth(), weekFirst.getDate() + 6, 12);
  const cursorKey = localDate(cursor);
  const sameMonth = weekFirst.getMonth() === weekLast.getMonth();
  const title = mode === 'day' ? formatDate(cursorKey, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })
    : mode === 'week' ? weekFirst.toLocaleDateString('tr-TR', sameMonth ? { day: 'numeric' } : { day: 'numeric', month: 'long' }) + ' – ' +
      weekLast.toLocaleDateString('tr-TR', { day: 'numeric', month: 'long', year: 'numeric' })
    : cursor.toLocaleDateString('tr-TR', { month: 'long', year: 'numeric' });
  const here = mode === 'month' ? month === new Date().getMonth() && year === new Date().getFullYear() : true;
  content.append(heading('Takvim', 'Görevleri ve yapılacakları bir güne sürükleyerek taşıyabilirsin.',
    button('+ Yeni görev', () => editTask({}, mode === 'month' ? localDate(here ? new Date() : new Date(year, month, 1, 12)) : mode === 'day' ? cursorKey : today()), 'primary')));
  const box = card();
  const controls = el('div', 'row spread calendar-controls');
  const move = delta => {
    displayedMonth = mode === 'month' ? new Date(year, month + delta, 1, 12)
      : new Date(year, month, cursor.getDate() + delta * (mode === 'week' ? 7 : 1), 12);
    render();
  };
  const modes = el('div', 'calendar-modes');
  for (const [key, label] of [['month', 'Ay'], ['week', 'Hafta'], ['day', 'Gün']]) {
    const choice = button(label, () => change('settingsSave', { calendarView: key }).catch(showError));
    choice.setAttribute('aria-pressed', String(key === mode));
    modes.append(choice);
  }
  controls.append(button('‹ Önceki', () => move(-1)), el('h2', '', title), modes,
    button('Sonraki ›', () => move(1)), button('Bugün', () => { displayedMonth = new Date(); render(); }));
  box.append(controls);
  if (state.todos.length) box.append(calendarTodoTray());
  if (mode === 'day') {
    const items = calendarItems(cursorKey, cursorKey).get(cursorKey) || [];
    const day = el('div', 'calendar-single' + (cursorKey === today() ? ' current-day' : ''));
    if (!items.length) day.append(el('p', 'muted', 'Bu gün için görev yok. Bir yapılacağı buraya sürükleyebilirsin.'));
    for (const entry of items) {
      const row = el('div', 'task' + (entry.done ? ' done' : ''));
      const { task } = entry;
      const mark = entry.ghost ? el('span', 'calendar-repeat-mark', '↻')
        : button(entry.done ? '✓' : '○', () => entry.done ? restoreDone(task) : change('taskComplete', task.id));
      if (!entry.ghost) mark.setAttribute('aria-label', entry.done ? 'Geri al' : 'Görevi tamamla');
      const body = el('div', 'task-body');
      body.append(button(task.title, () => entry.done ? restoreDone(task) : editTask(task), 'task-title'),
        el('small', '', [task.time || 'Gün boyu', entry.ghost ? 'Tekrarlayan görev' : '', task.alarm ? 'Alarm' : task.reminder ? 'Hatırlatıcı' : '',
          task.description].filter(Boolean).join(' · ')));
      row.append(mark, body, el('span', 'badge ' + task.priority, priorityNames[task.priority]));
      day.append(row);
    }
    day.append(button('+ Bu güne görev ekle', () => editTask({}, cursorKey)));
    calendarDrop(day, cursorKey);
    box.append(day);
    content.append(box);
    return;
  }
  const grid = el('div', 'calendar-grid' + (mode === 'week' ? ' calendar-week' : ''));
  const dayLabels = ['Paz', 'Pzt', 'Sal', 'Çar', 'Per', 'Cum', 'Cmt'];
  for (let index = 0; index < 7; index++) grid.append(el('div', 'calendar-weekday', dayLabels[(index + weekStart) % 7]));
  if (mode === 'week') {
    const items = calendarItems(localDate(weekFirst), localDate(weekLast));
    for (let offset = 0; offset < 7; offset++) {
      grid.append(calendarCell(new Date(weekFirst.getFullYear(), weekFirst.getMonth(), weekFirst.getDate() + offset, 12), items));
    }
  } else {
    const first = new Date(year, month, 1, 12);
    const firstCell = 1 - (first.getDay() - weekStart + 7) % 7;
    const last = new Date(year, month + 1, 0).getDate();
    const cells = Math.ceil((last + 1 - firstCell) / 7) * 7;
    const items = calendarItems(localDate(new Date(year, month, firstCell, 12)), localDate(new Date(year, month, firstCell + cells - 1, 12)));
    for (let offset = 0; offset < cells; offset++) grid.append(calendarCell(new Date(year, month, firstCell + offset, 12), items, month));
  }
  box.append(grid);
  content.append(box);
});
