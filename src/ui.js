'use strict';

const views = new Map();
const sections = [
  ['today', 'Bugün', 'M12 3v2m0 14v2M3 12h2m14 0h2M5.6 5.6 7 7m10 10 1.4 1.4m0-12.8L17 7M7 17l-1.4 1.4 M16 12a4 4 0 1 1-8 0 4 4 0 0 1 8 0Z'],
  ['todos', 'Yapılacaklar', 'm3 6 2 2 3-4m3 3h10M3 13l2 2 3-4m3 3h10m-18 6h18'],
  ['calendar', 'Takvim', 'M4 6h16v14H4zM4 10h16M8 3v5m8-5v5M8 14h2m4 0h2m-8 3h2'],
  ['notes', 'Notlar', 'M5 3h10l4 4v14H5zM14 3v5h5M8 12h8m-8 4h6'],
  ['words', 'Kelimeler', 'M12 6C9 4 6 4 3 5v14c3-1 6-1 9 1 3-2 6-2 9-1V5c-3-1-6-1-9 1Zm0 0v14'],
  ['test', 'Test', 'M8 5H5v16h14V5h-3M9 3h6v4H9zM8 12h8m-8 4h6'],
  ['vault', 'Şifreler', 'M5 10h14v11H5zM8 10V7a4 4 0 0 1 8 0v3m-4 4v3'],
  ['trash', 'Çöp Kutusu', 'M4 6h16M9 6V3h6v3M6 6l1 15h10l1-15m-8 4v7m4-7v7'],
  ['settings', 'Ayarlar', 'M4 6h16M4 12h16M4 18h16M8 3v6m8 0v6m-6 0v6'],
  ['attendance', 'Ders Devamsızlığı', 'm3 9 9-5 9 5-9 5-9-5Zm4 3v5c2 3 8 3 10 0v-5m4-3v8'],
  ['goals', 'Hedefler', 'M21 12a9 9 0 1 1-9-9m5 9a5 5 0 1 1-5-5m0 5 8-8m-1-1v3h3'],
  ['shortcuts', 'Kısayollar', 'M3 6h18v12H3zM7 10h1m3 0h1m3 0h1m-9 4h1m3 0h6'],
  ['countdowns', 'Geri Sayım', 'M12 7v5l3 2m6-2a9 9 0 1 1-18 0 9 9 0 0 1 18 0Z'],
  ['focus', 'Pomodoro', 'M12 9v4l3 2M9 2h6M12 5a8 8 0 1 0 0 16 8 8 0 0 0 0-16Z'],
  ['money', 'Finans', 'M3 7h18v12H3zM3 11h18M7 15h3m7-10V3H5v2'],
  ['stats', 'İstatistik', 'M4 20V10m6 10V4m6 16v-7m4 7H2'],
  ['archive', 'Tamamlananlar', 'M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0Zm-13 0 3 3 5-6'],
  ['routines', 'Rutin', 'M20 12a8 8 0 1 1-2.4-5.7M20 4v4h-4M8.5 12.5l2.5 2.5 4.5-5']
];
// Sol menü: dört grup (başlığına tıklanınca kapanır) ve altta simge olarak duran yardımcı sayfalar.
const navigationGroups = [
  ['day', 'Gün', ['today', 'todos', 'calendar', 'routines']],
  ['focus', 'İlerleme', ['goals', 'focus', 'countdowns', 'stats']],
  ['know', 'Bilgi', ['notes', 'words', 'test', 'attendance']],
  ['track', 'Kasa', ['money', 'vault']]
];
const utilityPages = ['archive', 'trash', 'shortcuts', 'settings'];
const content = document.querySelector('#content');
const modal = document.querySelector('#modal');
modal.addEventListener('close', () => { if (!modal.open) modal.replaceChildren(); });
const navigation = document.querySelector('#navigation');
const topActions = document.querySelector('#top-actions');
const priorityNames = { urgent: 'Acil', normal: 'Normal', low: 'Düşük' };
let active = 'today';
let state;
let toastTimer;
let quoteShift = 0;
let shown;
function greetingTitle(greeting) {
  const first = state?.profile?.name.split(' ')[0];
  return first ? greeting.title + ', ' + first : greeting.title;
}
const api = (action, input) => window.pusula.invoke(action, input);
const $ = (selector, root = document) => root.querySelector(selector);
const today = () => localDate(new Date());

function localDate(date) {
  const pad = number => String(number).padStart(2, '0');
  return [date.getFullYear(), pad(date.getMonth() + 1), pad(date.getDate())].join('-');
}
function daysAfter(key, days) {
  const date = new Date(key + 'T12:00:00');
  date.setDate(date.getDate() + days);
  return localDate(date);
}
function formatDate(key, options = { day: 'numeric', month: 'long', year: 'numeric' }) {
  return new Date(key + 'T12:00:00').toLocaleDateString('tr-TR', options);
}
function el(tag, className, value) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (value !== undefined) node.textContent = value;
  return node;
}
function button(label, callback, className = '') {
  const node = el('button', className, label);
  node.type = 'button';
  node.addEventListener('click', () => Promise.resolve().then(callback).catch(showError));
  return node;
}
function showError(error) {
  notify(String(error?.message || error).replace(/^Error invoking remote method '[^']+': Error: /, ''));
}
function notify(message, duration = 3800) {
  const toast = $('#toast');
  toast.textContent = message;
  toast.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { toast.hidden = true; }, duration);
}
function heading(title, subtitle, action) {
  const row = el('div', 'heading');
  const body = el('div');
  const group = navigationGroups.find(([, , keys]) => keys.includes(active));
  if (group) body.append(el('span', 'heading-kicker', group[1]));
  body.append(el('h1', '', title), el('p', 'muted', subtitle));
  row.append(body);
  if (action) row.append(action);
  return row;
}
function card(title) {
  const box = el('section', 'card');
  if (title) box.append(el('h2', '', title));
  return box;
}
function openModal(title) {
  if (modal.open) modal.close();
  modal.classList.remove('wide', 'gallery');
  const body = el('div');
  modal.replaceChildren(el('h2', '', title), body);
  modal.showModal();
  return body;
}
function formSubmit(form, callback) {
  form.addEventListener('submit', async event => {
    event.preventDefault();
    const submit = form.querySelector('[type=submit]');
    if (submit.disabled) return;
    submit.disabled = true;
    try { await callback(new FormData(form)); }
    catch (error) { showError(error); }
    finally { submit.disabled = false; }
  });
}
function saveButtons(form, label = 'Kaydet') {
  const row = el('div', 'row');
  const submit = el('button', 'primary', label);
  submit.type = 'submit';
  row.append(submit, button('Vazgeç', () => modal.close()));
  form.append(row);
}
function field(label, control) {
  const wrapper = el('label');
  wrapper.append(el('span', '', label), control);
  return wrapper;
}
function input(name, value = '', type = 'text') {
  const node = el('input');
  node.name = name;
  node.type = type;
  node.value = value;
  return node;
}
function select(name, value, options) {
  const node = el('select');
  node.name = name;
  for (const [key, title] of options) {
    const option = el('option', '', title);
    option.value = key;
    node.append(option);
  }
  node.value = value;
  return node;
}
function confirmAction(title, message, callback) {
  const body = openModal(title);
  body.append(el('p', 'muted', message), button('Onayla', async () => {
    await callback();
    modal.close();
  }, 'danger'), button('Vazgeç', () => modal.close()));
}
let sortDrag;
// Bir satırı, aynı kapsamdaki (scope) diğer satırların önüne veya arkasına sürüklenebilir yapar.
function sortable(row, id, scope, onMove, { handle = row, axis = 'y' } = {}) {
  handle.draggable = true;
  row.dataset.sortAxis = axis;
  const isAfter = event => {
    const bounds = row.getBoundingClientRect();
    return axis === 'x' ? event.clientX > bounds.left + bounds.width / 2 : event.clientY > bounds.top + bounds.height / 2;
  };
  handle.addEventListener('dragstart', event => {
    event.stopPropagation();
    sortDrag = { id, scope };
    event.dataTransfer.setData('text/plain', id);
    event.dataTransfer.effectAllowed = 'move';
    row.classList.add('sort-dragging');
  });
  handle.addEventListener('dragend', () => {
    sortDrag = undefined;
    row.classList.remove('sort-dragging');
    for (const target of document.querySelectorAll('[data-drop]')) delete target.dataset.drop;
  });
  row.addEventListener('dragover', event => {
    if (!sortDrag || sortDrag.scope !== scope || sortDrag.id === id) return;
    event.preventDefault();
    event.dataTransfer.dropEffect = 'move';
    row.dataset.drop = isAfter(event) ? 'after' : 'before';
  });
  row.addEventListener('dragleave', event => {
    if (!row.contains(event.relatedTarget)) delete row.dataset.drop;
  });
  row.addEventListener('drop', event => {
    delete row.dataset.drop;
    if (!sortDrag || sortDrag.scope !== scope || sortDrag.id === id) return;
    event.preventDefault();
    const moved = sortDrag.id;
    sortDrag = undefined;
    Promise.resolve(onMove(moved, id, isAfter(event))).catch(showError);
  });
}
const reorderList = kind => (id, targetId, after) => change('reorder', { kind, id, targetId, after });
let activityAt = 0;
function reportActivity(event) {
  if (!event.isTrusted || document.body.classList.contains('app-locked') || Date.now() - activityAt < 5000) return;
  activityAt = Date.now();
  api('activity').catch(() => {});
}
for (const name of ['keydown', 'pointerdown', 'pointermove', 'wheel']) document.addEventListener(name, reportActivity, { passive: true });
function initials(name) {
  return String(name || '').trim().split(/\s+/).slice(0, 2).map(part => part[0]?.toLocaleUpperCase('tr-TR') || '').join('') || 'P';
}
function avatarNode(profile, className = 'avatar') {
  if (profile?.photo) {
    const image = el('img', className);
    image.src = profile.photo;
    image.alt = '';
    return image;
  }
  return el('span', className + ' avatar-initials', initials(profile?.name));
}
// Seçilen görseli kare kırpıp küçültür. Fotoğraf yalnızca kullanıcı verisinde saklanır.
function pickPhoto() {
  return new Promise((resolve, reject) => {
    const chooser = el('input');
    chooser.type = 'file';
    chooser.accept = 'image/png,image/jpeg,image/webp';
    chooser.addEventListener('cancel', () => resolve(null));
    chooser.addEventListener('change', async () => {
      const file = chooser.files[0];
      if (!file) return resolve(null);
      try {
        const bitmap = await createImageBitmap(file);
        const canvas = el('canvas');
        canvas.width = canvas.height = 256;
        const side = Math.min(bitmap.width, bitmap.height);
        canvas.getContext('2d').drawImage(bitmap, (bitmap.width - side) / 2, (bitmap.height - side) / 2, side, side, 0, 0, 256, 256);
        resolve(canvas.toDataURL('image/jpeg', .86));
      } catch { reject(new Error('Bu görsel okunamadı. PNG, JPEG veya WebP seç.')); }
    });
    chooser.click();
  });
}
async function sync() {
  state = await api('state');
  const { theme, accent, density, reduceMotion, fontSize } = state.settings;
  Object.assign(document.documentElement.dataset, { theme, accent, density, font: fontSize, motion: reduceMotion ? 'reduced' : 'normal' });
  $('#profile-name').textContent = state.profile?.name || 'Pusula';
  $('#profile-button').onclick = () => go('settings');
  $('#profile-avatar').replaceChildren(avatarNode(state.profile));
  drawNavigation();
}
function render() {
  if (!state || document.body.classList.contains('app-locked')) return;
  const current = sections.find(([key]) => key === active);
  document.body.dataset.view = active;
  drawNavigation();
  content.replaceChildren();
  // Yalnızca sayfa değişince içerik yumuşakça belirir; aynı sayfadaki her güncellemede yeniden oynamaz.
  if (shown !== active) {
    shown = active;
    content.classList.remove('entering');
    void content.offsetWidth;
    content.classList.add('entering');
    clearTimeout(render.entering);
    render.entering = setTimeout(() => content.classList.remove('entering'), 700);
  }
  (views.get(active) || (() => content.append(heading(current[1], 'Bu bölüm hazırlanıyor.'))))();
}
async function go(key) {
  if (key === active) return;
  if (modal.open) modal.close();
  const leavingVault = active === 'vault';
  active = key;
  if (leavingVault) {
    modal.replaceChildren();
    content.replaceChildren();
    api('vaultLock').catch(showError);
  }
  if (key === 'test') return openQuiz();
  $('#workspace').scrollTop = 0;
  render();
}
async function change(action, payload) {
  await api(action, payload);
  await sync();
  render();
}
function editTask(task = {}, defaultDate = today()) {
  if (active !== 'calendar') return;
  const body = openModal(task.id ? 'Görevi düzenle' : 'Yeni görev');
  const form = el('form');
  const title = input('title', task.title);
  title.maxLength = 200;
  title.required = true;
  const description = el('textarea');
  description.name = 'description';
  description.rows = 3;
  description.value = task.description || '';
  const date = input('date', task.date || defaultDate, 'date');
  date.required = true;
  const time = input('time', task.time, 'time');
  const schedule = el('div', 'field-row');
  schedule.append(field('Tarih', date), field('Saat (isteğe bağlı)', time));
  const priority = select('priority', task.priority || 'normal', Object.entries(priorityNames));
  const repeat = select('repeat', task.repeat?.type || 'none', [
    ['none', 'Tekrarlanmaz'], ['daily', 'Her gün'], ['weekly', 'Seçilen hafta günleri'],
    ['monthly', 'Her ay'], ['yearly', 'Her yıl']
  ]);
  const weekly = el('div', 'row');
  for (const [day, label] of [[1, 'Pzt'], [2, 'Sal'], [3, 'Çar'], [4, 'Per'], [5, 'Cum'], [6, 'Cmt'], [0, 'Paz']]) {
    const check = input('days', day, 'checkbox');
    check.checked = task.repeat?.days?.includes(day) || false;
    const wrapper = field(label, check);
    wrapper.className = 'check';
    weekly.append(wrapper);
  }
  const monthDay = input('monthDay', task.repeat?.day || Number(date.value.slice(-2)), 'number');
  monthDay.min = 1;
  monthDay.max = 31;
  const monthly = field('Ayın günü', monthDay);
  const reminder = input('reminder', 'yes', 'checkbox');
  reminder.checked = task.reminder || false;
  const reminderLabel = field('Hatırlatıcı · saat boşsa ' + state.settings.defaultReminderTime.replace(':', '.'), reminder);
  reminderLabel.className = 'check';
  const alarm = input('alarm', 'yes', 'checkbox');
  alarm.checked = task.alarm || false;
  const alarmLabel = field('Alarm çal · saatinde sesli uyarı ver', alarm);
  alarmLabel.className = 'check';
  alarm.addEventListener('change', () => { if (alarm.checked) reminder.checked = true; });
  reminder.addEventListener('change', () => { if (!reminder.checked) alarm.checked = false; });
  function updateRepeat() {
    weekly.hidden = repeat.value !== 'weekly';
    monthly.hidden = repeat.value !== 'monthly';
    monthDay.required = !monthly.hidden;
  }
  repeat.addEventListener('change', updateRepeat);
  updateRepeat();
  form.append(field('Başlık', title), field('Açıklama', description), schedule,
    field('Öncelik', priority), field('Tekrar', repeat), weekly, monthly, reminderLabel, alarmLabel);
  saveButtons(form);
  if (task.id && !task.done) form.append(button('Tamamlandı olarak işaretle', async () => {
    await change('taskComplete', task.id);
    modal.close();
  }));
  if (task.id) form.append(button('Görevi sil', () => confirmAction('Görevi sil', 'Görev silinsin mi?', () => change('taskDelete', task.id)), 'danger'));
  formSubmit(form, async values => {
    await change('taskSave', {
      ...Object.fromEntries(values), id: task.id, reminder: reminder.checked, alarm: alarm.checked,
      repeat: { type: repeat.value, days: values.getAll('days').map(Number), day: monthDay.value }
    });
    modal.close();
  });
  body.append(form);
  title.focus();
}
function taskList(box, tasks, empty = 'Görev yok.') {
  if (!tasks.length) box.append(el('p', 'muted', empty));
  for (const task of [...tasks].sort((a, b) => Number(a.done) - Number(b.done) || (a.time || '').localeCompare(b.time || ''))) {
    const row = el('div', task.done ? 'task done' : 'task');
    const complete = button(task.done ? '✓' : '○', () => change('taskComplete', task.id));
    complete.disabled = task.done;
    complete.setAttribute('aria-label', task.done ? 'Tamamlandı' : 'Görevi tamamla');
    const body = el('div', 'task-body');
    body.append(button(task.title, () => openCalendarTask(task), 'task-title'));
    body.append(el('small', '', [formatDate(task.date, { day: 'numeric', month: 'short' }), task.time,
      task.alarm ? 'Alarm' : task.reminder ? 'Hatırlatıcı' : '', task.description].filter(Boolean).join(' · ')));
    row.append(complete, body, el('span', 'badge ' + task.priority, priorityNames[task.priority]));
    box.append(row);
  }
}
// Bugün başlığının yanındaki üç küçük özet: bekleyen yapılacaklar, bugünün görevleri ve rutinler. Tıklanınca o sayfa açılır.
function todayGlance(key) {
  const progress = routineLogic.dayProgress(state.routines, key);
  const tasks = state.tasks.filter(task => task.date === key && !task.done).length;
  const glance = el('div', 'today-glance');
  for (const [page, value, label] of [
    ['todos', String(state.todos.length), 'Yapılacak'], ['calendar', String(tasks), 'Bugünkü görev'],
    ['routines', progress.due ? progress.done + '/' + progress.due : '0', 'Rutin']
  ]) {
    const tile = button('', () => go(page), 'glance-tile');
    tile.append(el('strong', '', value), el('span', '', label));
    glance.append(tile);
  }
  return glance;
}
views.set('today', () => {
  const key = today();
  const hero = el('header', 'today-hero');
  const greeting = dailyGreeting(new Date(), quoteShift);
  const lead = el('div', 'today-lead');
  lead.append(el('p', 'today-date', formatDate(key, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })),
    el('h1', 'today-greeting', greetingTitle(greeting)));
  hero.append(lead, todayGlance(key));
  if (state.settings.showQuote) {
    const quote = el('figure', 'today-quote');
    const meta = el('figcaption', 'row');
    meta.append(el('span', 'today-quote-count', 'Günün cümlesi · ' + greeting.number + ' / ' + greeting.total),
      button('Başka bir cümle', () => { quoteShift++; render(); }, 'today-quote-next'));
    quote.append(el('blockquote', 'today-phrase', greeting.phrase), meta);
    hero.append(quote);
  }
  content.append(hero);
  const payments = paymentsNotice();
  if (payments) content.append(payments);
  const columns = el('div', 'today-layout');
  const todayTasks = state.tasks.filter(task => task.date === key);
  const current = card('Bugünün görevleri');
  current.classList.add('today-tasks');
  const doneToday = state.archive.filter(row => row.type === 'task' && row.item.date === key).map(row => row.item);
  const showDone = state.settings.showDone && doneToday.length > 0;
  const finished = doneToday.length;
  if (todayTasks.length || finished) {
    const summary = el('div', 'row today-progress');
    summary.append(el('span', 'badge', todayTasks.length + ' bekliyor'),
      el('span', 'badge today-finished', finished + ' tamamlandı'));
    current.append(summary);
  }
  if (todayTasks.length) taskList(current, todayTasks);
  else if (!showDone) {
    const empty = el('div', 'today-empty');
    empty.append(navIcon(sections.find(([key]) => key === 'calendar')[2]), el('h3', '', 'Bugün için görev yok'),
      el('p', 'muted', 'Takvimden gününe yeni bir görev ekleyebilirsin.'), button('Takvimi aç', () => go('calendar')));
    current.append(empty);
  }
  if (showDone) {
    for (const task of doneToday) {
      const row = el('div', 'task done');
      const undo = button('✓', () => restoreDone(task));
      undo.setAttribute('aria-label', 'Geri al: ' + task.title);
      const body = el('div', 'task-body');
      body.append(el('span', 'task-title', task.title), el('small', '', [task.time, 'Tamamlandı'].filter(Boolean).join(' · ')));
      row.append(undo, body, button('Geri al', () => change('archiveRestore', { type: 'task', id: task.id }), 'todo-group-control'));
      current.append(row);
    }
  }
  const upcoming = card('Önümüzdeki 5 gün');
  const upcomingItems = calendarItems(daysAfter(key, 1), daysAfter(key, 5));
  upcoming.classList.add('upcoming-card');
  for (let index = 1; index <= 5; index++) {
    const day = daysAfter(key, index);
    const group = el('div', 'upcoming-day');
    group.append(el('h3', '', formatDate(day, { weekday: 'short', day: 'numeric', month: 'short' })));
    const tasks = (upcomingItems.get(day) || []).filter(entry => !entry.done);
    if (!tasks.length) group.append(el('span', 'muted', 'Görev yok'));
    else {
      const list = el('ul', 'upcoming-list');
      for (const { task, ghost } of tasks) {
        const item = el('li', ghost ? 'ghost' : '');
        const label = [task.time, task.title, ghost ? '↻' : ''].filter(Boolean).join(' · ');
        const link = button(label, () => openCalendarTask(task), 'upcoming-task');
        link.title = label;
        item.append(link);
        list.append(item);
      }
      group.append(list);
    }
    upcoming.append(group);
  }
  const side = el('aside', 'stack today-side');
  side.setAttribute('aria-label', 'Rutin, kelime kartı ve yaklaşan görevler');
  const word = card('Kelime kartı');
  word.classList.add('compact-word');
  renderWordCard(word);
  const sideCards = {
    routine: state.settings.showRoutine && routineTodayCard(),
    word: state.settings.showWord && word, upcoming: state.settings.showUpcoming && upcoming,
    countdown: state.settings.showCountdown && drawCountdowns()
  };
  for (const name of state.settings.todayOrder) if (sideCards[name]) side.append(sideCards[name]);
  columns.append(current);
  if (side.children.length) columns.append(side);
  else columns.classList.add('today-wide');
  content.append(columns);
});
setInterval(() => {
  if (active !== 'today' || !state) return;
  const heading = $('.today-greeting');
  if (heading) heading.textContent = greetingTitle(dailyGreeting(new Date(), quoteShift));
}, 30000);
function navIcon(outline) {
  const ns = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(ns, 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('aria-hidden', 'true');
  const path = document.createElementNS(ns, 'path');
  path.setAttribute('d', outline);
  svg.append(path);
  return svg;
}
// --- Sol menü. Her veri değişiminde yeniden çizilir; rozetler güncel sayıları gösterir.
const narrowWindow = matchMedia('(max-width: 900px)');
// Menü rozetleri: bekleyen yapılacaklar, bugünün görevleri, bugünkü rutinler ve yaklaşan ödemeler.
function navBadges() {
  const now = today();
  const progress = routineLogic.dayProgress(state.routines.filter(routine => !routine.archived), now);
  const tasks = state.tasks.filter(task => task.date === now && !task.done).length;
  const payments = state.money.recurring.filter(item => item.kind !== 'income' && item.next <= daysAfter(now, 3)).length;
  return {
    todos: state.todos.length ? [String(state.todos.length), '', state.todos.length + ' yapılacak bekliyor'] : null,
    calendar: tasks ? [String(tasks), '', 'Bugün ' + tasks + ' görev'] : null,
    routines: progress.due ? [progress.done + '/' + progress.due, progress.done === progress.due ? 'done' : '', 'Bugün ' + progress.due + ' rutinden ' + progress.done + ' tamam'] : null,
    money: payments ? [String(payments), 'warn', payments + ' ödeme yaklaşıyor ya da gecikti'] : null
  };
}
function navLink(key, rail, badge) {
  const [, label, icon] = sections.find(([page]) => page === key);
  const link = button('', () => go(key), 'nav-link');
  link.append(navIcon(icon), el('span', 'nav-label', label));
  link.dataset.page = key;
  if (key === active) link.setAttribute('aria-current', 'page');
  if (badge) {
    const count = el('span', 'nav-badge ' + badge[1], badge[0]);
    count.title = badge[2];
    link.append(count);
  }
  if (rail || utilityPages.includes(key)) link.title = label + (badge ? ' · ' + badge[2] : '');
  if (rail || utilityPages.includes(key)) link.setAttribute('aria-label', label);
  return link;
}
// Menü ayarı ekranı yeniden çizmeden kaydedilir; açık sayfadaki yazı ve kaydırma yerinde kalır.
const saveNavigation = patch => api('settingsSave', patch).then(sync).catch(showError);
function drawNavigation() {
  if (!state) return;
  const { navCollapsed, navClosed } = state.settings;
  const rail = navCollapsed || narrowWindow.matches;
  document.body.classList.toggle('nav-rail', rail);
  const focused = document.activeElement?.closest?.('.sidebar') ? document.activeElement.dataset.page : '';
  const scroll = navigation.scrollTop;
  const badges = navBadges();
  const timing = typeof focusTimer !== 'undefined' && focusTimer.running;
  navigation.replaceChildren();
  for (const [id, title, keys] of navigationGroups) {
    const closed = !rail && navClosed.includes(id);
    const group = el('div', 'nav-group' + (closed ? ' closed' : ''));
    const caption = button('', () => saveNavigation({ navClosed: closed ? navClosed.filter(key => key !== id) : [...navClosed, id] }), 'nav-caption');
    caption.append(el('span', '', title), navIcon('m9 6 6 6-6 6'));
    caption.setAttribute('aria-expanded', String(!closed));
    caption.title = closed ? title + ' grubunu aç' : title + ' grubunu kapat';
    group.append(caption);
    // Kapalı grupta yalnızca açık olan sayfa görünür; nerede olduğun kaybolmaz.
    for (const key of keys) if (!closed || key === active || (key === 'focus' && timing)) group.append(navLink(key, rail, badges[key]));
    navigation.append(group);
  }
  navigation.scrollTop = scroll;
  $('#side-utils').replaceChildren(...utilityPages.map(key => navLink(key, true)));
  const toggle = $('#nav-toggle');
  toggle.hidden = narrowWindow.matches;
  toggle.replaceChildren(navIcon('M4 5h16v14H4zM9.5 5v14' + (navCollapsed ? 'M13.5 10l2 2-2 2' : 'M16 10l-2 2 2 2')));
  toggle.title = navCollapsed ? 'Menüyü genişlet' : 'Menüyü daralt (yalnızca simgeler)';
  toggle.setAttribute('aria-label', toggle.title);
  toggle.setAttribute('aria-pressed', String(navCollapsed));
  toggle.onclick = () => saveNavigation({ navCollapsed: !navCollapsed });
  $('#profile-button').title = (state.profile?.name ? state.profile.name + ' · ' : '') + 'Ayarlar’ı aç';
  const keys = $('.side-search kbd');
  if (keys) keys.textContent = state.settings.shortcuts.search.replace(/\+/g, ' ');
  if (focused) $('.sidebar [data-page="' + focused + '"]')?.focus();
  if (timing) focusBadge();
}
narrowWindow.addEventListener('change', drawNavigation);
window.pusula.onRefresh(() => sync().then(() => {
  if (['today', 'calendar', 'trash', 'archive'].includes(active)) render();
}).catch(showError));
