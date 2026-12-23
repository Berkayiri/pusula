'use strict';

const planLabels = {
  countdowns: ['Geri sayım', 'Geri sayımı sil'],
  attendance: ['Ders', 'Dersi sil'],
  goals: ['Hedef', 'Hedefi sil']
};

function editPlan(kind, record = {}) {
  const [name, removeLabel] = planLabels[kind];
  const body = openModal(record.id ? name + ' düzenle' : 'Yeni ' + name.toLocaleLowerCase('tr-TR'));
  const form = el('form');
  const title = input('title', record.title);
  title.required = true;
  title.maxLength = 180;
  form.append(field(kind === 'attendance' ? 'Ders adı' : 'Başlık', title));
  if (kind === 'attendance') {
    const limit = input('allowance', record.allowance, 'number');
    limit.min = 0;
    limit.max = 9999;
    limit.step = 1;
    limit.required = true;
    form.append(field('Toplam devamsızlık hakkı', limit));
  } else {
    const date = input('date', record.date || (kind === 'countdowns' ? today() : ''), 'date');
    date.required = kind === 'countdowns';
    form.append(field(kind === 'goals' ? 'Hedef tarihi (isteğe bağlı)' : 'Hedef tarih', date));
    if (kind === 'countdowns') form.append(field('Saat (boşsa 00.00)', input('time', record.time, 'time')));
    else {
      const detail = el('textarea');
      detail.name = 'detail';
      detail.rows = 4;
      detail.maxLength = 5000;
      detail.value = record.detail || '';
      const target = input('target', record.target || '', 'number');
      target.min = 0;
      target.step = 'any';
      target.placeholder = 'Örnek: 12';
      const current = input('current', record.current || '', 'number');
      current.min = 0;
      current.step = 'any';
      const unit = input('unit', record.unit);
      unit.maxLength = 30;
      unit.placeholder = 'Örnek: kitap, TL, km';
      const numbers = el('div', 'field-row');
      numbers.append(field('Sayısal hedef (isteğe bağlı)', target), field('Şu anki değer', current), field('Birim', unit));
      const steps = el('textarea');
      steps.name = 'steps';
      steps.rows = 4;
      steps.placeholder = 'Her satıra bir adım yaz';
      steps.value = (record.steps || []).map(step => step.title).join('\n');
      form.append(field('Açıklama (isteğe bağlı)', detail), numbers, field('Alt adımlar (isteğe bağlı)', steps));
    }
  }
  saveButtons(form);
  if (record.id) form.append(button(removeLabel, () => confirmAction(removeLabel, 'Bu kayıt kaldırılsın mı?',
    () => change(kind + 'Remove', record.id)), 'danger'));
  formSubmit(form, async values => {
    await change(kind + 'Save', { id: record.id, ...Object.fromEntries(values) });
    modal.close();
  });
  body.append(form);
  title.focus();
}
function countdownTime(record) {
  return new Date(record.date + 'T' + record.time).getTime();
}
function remainingText(deadline, now = Date.now()) {
  if (deadline <= now) return 'Süre doldu';
  const minutes = Math.ceil((deadline - now) / 60000);
  return Math.floor(minutes / 1440) + ' gün · ' + Math.floor(minutes / 60) % 24 + ' saat · ' + minutes % 60 + ' dk';
}
function countdownDays(deadline, now = Date.now()) {
  return String(Math.max(0, Math.floor((deadline - now) / 86400000)));
}
function drawCountdowns() {
  const box = card('Geri sayım');
  box.classList.add('countdown-card');
  if (!state.countdowns.length) {
    box.append(el('p', 'muted', 'Sınav, teslim veya özel bir gün ekle.'), button('Geri sayım ekle', () => go('countdowns')));
    return box;
  }
  const sorted = [...state.countdowns].sort((a, b) => countdownTime(a) - countdownTime(b));
  const next = sorted.find(entry => countdownTime(entry) > Date.now()) || sorted.at(-1);
  const hero = el('button', 'countdown-hero');
  hero.type = 'button';
  hero.addEventListener('click', () => go('countdowns'));
  const big = el('strong', 'countdown-days', countdownDays(countdownTime(next)));
  big.dataset.deadline = countdownTime(next);
  const heroValue = el('small', 'countdown-value', remainingText(countdownTime(next)));
  heroValue.dataset.deadline = countdownTime(next);
  hero.append(big, el('span', 'countdown-unit', 'gün kaldı'), el('span', 'countdown-title', next.title), heroValue);
  box.append(hero);
  for (const entry of sorted.filter(entry => entry !== next)) {
    const row = el('div', 'countdown-row');
    const deadline = countdownTime(entry);
    const value = el('strong', 'countdown-value', remainingText(deadline));
    value.dataset.deadline = deadline;
    row.append(el('span', '', entry.title), value);
    box.append(row);
  }
  return box;
}
views.set('countdowns', () => {
  content.append(heading('Geri sayım', 'Önemli tarihlerine kalan süreyi takip et. En yakın olan Bugün ekranında büyük görünür.',
    button('+ Geri sayım ekle', () => editPlan('countdowns'), 'primary')));
  if (!state.countdowns.length) {
    const empty = card('Henüz geri sayım yok');
    empty.append(el('p', 'muted', 'Sınav, teslim tarihi, tatil veya doğum günü gibi bir tarih ekle.'));
    content.append(empty);
    return;
  }
  const grid = el('div', 'tracker-grid countdown-grid');
  for (const entry of state.countdowns) {
    const deadline = countdownTime(entry);
    const box = card(entry.title);
    box.classList.add('tracker-card', 'countdown-tile');
    if (deadline <= Date.now()) box.classList.add('countdown-over');
    const stat = el('div', 'tracker-stat');
    const days = el('strong', 'countdown-days', countdownDays(deadline));
    days.dataset.deadline = deadline;
    stat.append(days, el('span', '', deadline <= Date.now() ? 'süre doldu' : 'gün kaldı'));
    const value = el('p', 'countdown-value', remainingText(deadline));
    value.dataset.deadline = deadline;
    box.append(stat, value, el('p', 'muted', formatDate(entry.date, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }) +
      (entry.time !== '00:00' ? ' · ' + entry.time : '')));
    const row = el('div', 'row');
    row.append(button('Düzenle', () => editPlan('countdowns', entry)));
    box.append(row);
    sortable(box, entry.id, 'countdowns', reorderList('countdowns'), { axis: 'x' });
    grid.append(box);
  }
  content.append(grid);
});
setInterval(() => {
  if (!['today', 'countdowns'].includes(active)) return;
  for (const value of content.querySelectorAll('.countdown-value')) value.textContent = remainingText(Number(value.dataset.deadline));
  for (const value of content.querySelectorAll('.countdown-days')) value.textContent = countdownDays(Number(value.dataset.deadline));
}, 5000);

views.set('attendance', () => {
  content.append(heading('Ders devamsızlığı', 'Her ders için kullandığın ve kalan devamsızlık hakkını takip et.',
    button('+ Ders ekle', () => editPlan('attendance'), 'primary')));
  if (!state.attendance.length) {
    const empty = card('Henüz ders yok');
    empty.append(el('p', 'muted', 'Ders eklerken toplam devamsızlık hakkını gir.'));
    content.append(empty);
    return;
  }
  const grid = el('div', 'tracker-grid');
  for (const course of state.attendance) {
    const remaining = Math.max(0, course.allowance - course.used);
    const box = card(course.title);
    box.classList.add('tracker-card', remaining === 0 ? 'tracker-warning' : 'tracker-attendance');
    const stat = el('div', 'tracker-stat');
    stat.append(el('strong', '', remaining), el('span', '', 'kalan hak'));
    const bar = el('progress');
    bar.max = Math.max(1, course.allowance);
    bar.value = Math.min(course.used, bar.max);
    bar.setAttribute('aria-label', 'Kullanılan devamsızlık');
    box.append(stat, bar, el('p', 'muted', course.used + ' kullanıldı · ' + course.allowance + ' toplam hak'));
    if (course.used > course.allowance) box.append(el('p', 'error', (course.used - course.allowance) + ' hak aşıldı'));
    const row = el('div', 'row');
    const subtract = button('−1', () => change('attendanceLog', { id: course.id, change: -1 }));
    subtract.disabled = !course.used;
    subtract.setAttribute('aria-label', 'Bir devamsızlığı geri al');
    row.append(button('+1 devamsızlık', () => change('attendanceLog', { id: course.id, change: 1 }), 'primary'),
      subtract, button('Düzenle', () => editPlan('attendance', course)));
    box.append(row);
    sortable(box, course.id, 'attendance', reorderList('attendance'), { axis: 'x' });
    grid.append(box);
  }
  content.append(grid);
});
views.set('goals', () => {
  const done = state.goals.filter(goal => goal.done).length;
  content.append(heading('Hedefler', state.goals.length ? done + ' / ' + state.goals.length + ' hedef tamamlandı.' :
    'Kendine bir hedef belirle ve ilerlemeni kaydet.', button('+ Hedef ekle', () => editPlan('goals'), 'primary')));
  const layout = el('div', 'goals-layout');
  const grid = el('div', 'stack');
  const achieved = card('Başardıkların');
  achieved.classList.add('goal-achieved');
  const completed = state.goals.filter(goal => goal.done).sort((a, b) => (b.completedAt || 0) - (a.completedAt || 0));
  if (!completed.length) achieved.append(el('p', 'muted', 'Tamamladığın hedefler burada birikecek.'));
  if (state.goals.length === done) grid.append(card('Devam eden hedef yok'));
  for (const goal of state.goals.filter(goal => !goal.done)) {
    const box = card(goal.title);
    box.classList.add('tracker-card', 'tracker-goal');
    const steps = goal.steps || [];
    const ratio = goal.target > 0 ? Math.min(1, (goal.current || 0) / goal.target)
      : steps.length ? steps.filter(step => step.done).length / steps.length : null;
    box.append(el('span', 'badge', ratio === null ? 'Devam ediyor' : '%' + Math.round(ratio * 100)));
    if (goal.detail) box.append(el('p', 'goal-detail', goal.detail));
    if (ratio !== null) {
      const bar = el('progress');
      bar.max = 1;
      bar.value = ratio;
      bar.setAttribute('aria-label', 'İlerleme');
      box.append(bar);
    }
    const format = number => Number(number || 0).toLocaleString('tr-TR', { maximumFractionDigits: 2 });
    if (goal.target > 0) {
      const line = el('div', 'row goal-number');
      line.append(el('strong', '', format(goal.current) + ' / ' + format(goal.target) + (goal.unit ? ' ' + goal.unit : '')),
        button('+1', () => change('goalProgress', { id: goal.id, value: (goal.current || 0) + 1 })),
        button('Değer gir', () => {
          const body = openModal('İlerlemeyi güncelle');
          const form = el('form');
          const value = input('value', goal.current || 0, 'number');
          value.min = 0;
          value.step = 'any';
          value.required = true;
          form.append(el('p', 'muted', goal.title), field('Şu anki değer' + (goal.unit ? ' (' + goal.unit + ')' : ''), value));
          saveButtons(form);
          formSubmit(form, async () => {
            await change('goalProgress', { id: goal.id, value: value.value });
            modal.close();
          });
          body.append(form);
          value.focus();
          value.select();
        }));
      box.append(line);
    }
    if (steps.length) {
      const list = el('ul', 'todo-steps goal-steps');
      for (const step of steps) {
        const check = input('step', 'yes', 'checkbox');
        check.checked = step.done;
        check.addEventListener('change', () => change('goalStep', { id: goal.id, stepId: step.id }).catch(showError));
        const line = field(step.title, check);
        line.className = 'check' + (step.done ? ' step-done' : '');
        const item = el('li');
        item.append(line);
        list.append(item);
      }
      box.append(list);
    }
    if (goal.date) box.append(el('p', 'muted', 'Hedef tarih · ' + formatDate(goal.date)));
    const row = el('div', 'row');
    row.append(button('Tamamla', () => change('goalToggle', goal.id), 'primary'),
      button('Düzenle', () => editPlan('goals', goal)));
    box.append(row);
    sortable(box, goal.id, 'goals', reorderList('goals'));
    grid.append(box);
  }
  for (const goal of completed) {
    const item = el('article', 'goal-milestone');
    const title = button(goal.title, () => editPlan('goals', goal));
    item.append(title);
    if (goal.completedAt) item.append(el('small', 'muted', new Date(goal.completedAt).toLocaleDateString('tr-TR')));
    item.append(button('Yeniden aç', () => change('goalToggle', goal.id)));
    achieved.append(item);
  }
  layout.append(grid, achieved);
  content.append(layout);
});
