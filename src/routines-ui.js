'use strict';
// Rutin: her gün yapılanlar ve sayılanlar (su, uyku, kalori…). Bugün listesi, seriler, ısı haritaları ve şablon galerisi.
const R = routineLogic;
let routineTab = 'today';
let routineDay = '';
let routineMonth;
let routineQuery = '';
const ROUTINE_PARTS = [['morning', 'Sabah', '🌅'], ['noon', 'Gün içi', '☀️'], ['evening', 'Akşam', '🌙'], ['any', 'Gün boyu', '✨']];
const ROUTINE_KINDS = [['check', 'İşaretle', 'Yaptım ya da yapmadım'], ['count', 'Say', 'Hedefe ulaşana kadar say: su, adım, sayfa…'],
  ['limit', 'Sınırla', 'Bir sınırı aşmamaya çalış: kalori, ekran süresi…']];
const ROUTINE_DAYS = [[1, 'Pzt'], [2, 'Sal'], [3, 'Çar'], [4, 'Per'], [5, 'Cum'], [6, 'Cmt'], [0, 'Paz']];
const ROUTINE_COLORS = [['gold', 'Altın'], ['mint', 'Yeşil'], ['sky', 'Mavi'], ['violet', 'Mor'], ['rose', 'Gül'], ['amber', 'Turuncu']];
const ROUTINE_EMOJI = '✅ 💧 😴 🔥 👟 🏋️ 🏃 🧘 📚 🍎 💊 ☕ 🪥 🚭 📵 🙏 🎯 🍅 🧹 🛏️ 🧾 📞 ⏰ 🌙 🥗 🎧 💻 ✏️ 🎸 🪴 🐾 ❤️ 🧠 💪 🚴 🌳 📓 🗓️ 💸 📱';
const routineNumber = value => Number(value).toLocaleString('tr-TR', { maximumFractionDigits: 2 });
const activeRoutines = () => state.routines;
const routineDate = () => routineDay && routineDay <= today() ? routineDay : today();

function routineDaysText(routine) {
  const days = routine.days || R.ALL_DAYS;
  if (days.length === 7) return 'Her gün';
  if (days.length === 5 && [1, 2, 3, 4, 5].every(day => days.includes(day))) return 'Hafta içi';
  if (days.length === 2 && days.includes(6) && days.includes(0)) return 'Hafta sonu';
  return ROUTINE_DAYS.filter(([day]) => days.includes(day)).map(([, name]) => name).join(', ');
}
function routineTargetText(routine) {
  if (routine.kind === 'check') return '';
  const amount = routineNumber(routine.target) + (routine.unit ? ' ' + routine.unit : '');
  return routine.kind === 'limit' ? 'en fazla ' + amount : amount;
}
const routineMeta = routine => [routineDaysText(routine), routineTargetText(routine)].filter(Boolean).join(' · ');
function routineIcon(routine, className = 'routine-icon') {
  const node = el('span', className, routine.icon || '✅');
  node.dataset.color = routine.color || 'gold';
  node.setAttribute('aria-hidden', 'true');
  return node;
}
// Dolan halka: oran 0-1, ortasında kısa bir yazı.
function ringNode(ratio, label, className = '') {
  const ring = el('div', ('ring ' + className).trim());
  ring.style.setProperty('--progress', String(Math.min(1, Math.max(0, ratio))));
  ring.classList.toggle('full', ratio >= 1);
  ring.append(el('strong', '', label));
  return ring;
}
// Kayıt değişikliği: ekranı yeniler, açık ayrıntı penceresi varsa güncel haliyle yeniden açar.
async function routineAct(action, payload, reopen) {
  await api(action, payload);
  await sync();
  render();
  if (reopen) {
    const fresh = state.routines.find(item => item.id === reopen);
    if (fresh) routineDetail(fresh);
  }
}
// Sayaç ve sınır için kesin değer girme penceresi.
function routineValueDialog(routine, date, reopen) {
  const body = openModal(routine.title);
  const form = el('form');
  const current = R.valueOf(routine, date);
  const value = input('value', current ?? '', 'number');
  Object.assign(value, { min: 0, step: 'any' });
  value.placeholder = '0';
  form.append(el('p', 'muted', formatDate(date, { weekday: 'long', day: 'numeric', month: 'long' }) + ' · hedef ' + routineTargetText(routine)),
    field('Değer' + (routine.unit ? ' (' + routine.unit + ')' : ''), value));
  const quick = el('div', 'row routine-quick');
  for (const factor of [1, 2, 5]) {
    const amount = Math.round(routine.step * factor * 100) / 100;
    quick.append(button('+' + routineNumber(amount), () => { value.value = Math.round(((Number(value.value) || 0) + amount) * 100) / 100; value.focus(); }));
  }
  if (routine.kind === 'count') quick.append(button('Hedefi doldur', () => { value.value = routine.target; value.focus(); }));
  form.append(quick);
  saveButtons(form);
  if (current !== null) form.append(button('Bu günün kaydını sil', async () => { modal.close(); await routineAct('routineLog', { id: routine.id, date, value: null }, reopen); }, 'danger'));
  formSubmit(form, async () => {
    const typed = value.value.trim();
    modal.close();
    await routineAct('routineLog', { id: routine.id, date, value: typed === '' ? null : typed }, reopen);
  });
  body.append(form);
  value.focus();
  value.select();
}
// Satırın sağındaki denetim: işaret düğmesi ya da eksi / değer / artı.
function routineControl(routine, date, compact = false) {
  const done = R.isDone(routine, date);
  if (routine.kind === 'check') {
    const toggle = button('', () => routineAct('routineLog', { id: routine.id, date, done: !done }), 'routine-check');
    toggle.setAttribute('aria-pressed', String(done));
    toggle.setAttribute('aria-label', (done ? 'İşareti kaldır: ' : 'Yapıldı olarak işaretle: ') + routine.title);
    toggle.title = done ? 'Yapıldı · kaldırmak için tıkla' : 'Yapıldı olarak işaretle';
    toggle.append(navIcon('m5 12.5 4.5 4.5L19 7.5'));
    return toggle;
  }
  const value = R.valueOf(routine, date);
  const box = el('div', 'routine-counter');
  const minus = button('−', () => routineAct('routineLog', { id: routine.id, date, delta: -routine.step }), 'routine-step');
  minus.disabled = !value;
  minus.setAttribute('aria-label', routine.title + ': ' + routineNumber(routine.step) + ' azalt');
  const amount = button('', () => routineValueDialog(routine, date), 'routine-value');
  amount.append(el('strong', '', value === null ? '—' : routineNumber(value)), el('span', '', ' / ' + routineNumber(routine.target) + (routine.unit && !compact ? ' ' + routine.unit : '')));
  amount.title = 'Kesin değeri yazmak için tıkla';
  const plus = button('+' + (routine.step === 1 ? '' : routineNumber(routine.step)), () => routineAct('routineLog', { id: routine.id, date, delta: routine.step }), 'routine-step plus');
  plus.setAttribute('aria-label', routine.title + ': ' + routineNumber(routine.step) + ' ekle');
  // Dar kartta (Bugün ekranı) eksi düğmesi yer kaplamasın; azaltmak için değere tıklanır.
  if (compact) box.append(amount, plus);
  else box.append(minus, amount, plus);
  return box;
}
function routineRow(routine, date, compact = false) {
  const done = R.isDone(routine, date);
  const value = R.valueOf(routine, date);
  const over = routine.kind === 'limit' && value !== null && value > routine.target;
  const row = el('div', 'routine-row' + (done ? ' done' : '') + (over ? ' over' : ''));
  row.dataset.color = routine.color || 'gold';
  row.dataset.id = routine.id;
  const text = el('div', 'routine-text');
  const title = button(routine.title, () => routineDetail(routine), 'routine-title');
  title.title = 'Ayrıntılar ve ısı haritası';
  const streak = R.streakOf(routine, today()).current;
  const notes = [];
  if (streak > 1) notes.push('🔥 ' + streak + ' gün');
  if (!compact) {
    if (routine.kind === 'limit') notes.push(over ? 'sınır aşıldı' : value === null ? 'sınır ' + routineTargetText(routine).replace('en fazla ', '') : 'sınırın içinde');
    else if (routine.note) notes.push(routine.note);
    else if (routine.kind === 'count') notes.push('hedef ' + routineTargetText(routine));
  }
  text.append(title);
  if (notes.length) text.append(el('small', '', notes.join(' · ')));
  row.append(routineIcon(routine), text, routineControl(routine, date, compact));
  if (routine.kind !== 'check') {
    const meter = el('div', 'routine-meter');
    const fill = el('span');
    fill.style.setProperty('--fill', String(routine.kind === 'limit'
      ? Math.min(1, routine.target ? (value || 0) / routine.target : value ? 1 : 0) : R.ratioOf(routine, date)));
    meter.append(fill);
    row.append(meter);
  }
  return row;
}
// Ay ısı haritası. info(date) → { level: 0-4, title, text, onClick } döndürür.
function heatMonth(month, info, className = '') {
  const year = month.getFullYear();
  const index = month.getMonth();
  const first = state.settings.weekStart === 0 ? 0 : 1;
  const grid = el('div', ('heat-month ' + className).trim());
  for (const [day, name] of first === 1 ? ROUTINE_DAYS : [[0, 'Paz'], ...ROUTINE_DAYS.filter(([value]) => value !== 0)]) {
    const head = el('span', 'heat-head', name);
    head.dataset.day = day;
    grid.append(head);
  }
  const offset = (new Date(year, index, 1, 12).getDay() - first + 7) % 7;
  for (let blank = 0; blank < offset; blank++) grid.append(el('span', 'heat-blank'));
  const last = new Date(year, index + 1, 0).getDate();
  const now = today();
  for (let day = 1; day <= last; day++) {
    const date = localDate(new Date(year, index, day, 12));
    const data = info(date) || {};
    const cell = data.onClick && date <= now ? button(String(day), () => data.onClick(date), 'heat-cell') : el('span', 'heat-cell', String(day));
    cell.dataset.level = date > now ? 'future' : String(data.level || 0);
    if (data.off) cell.dataset.off = 'true';
    if (date === now) cell.dataset.today = 'true';
    if (data.selected) cell.dataset.selected = 'true';
    if (data.title) cell.title = data.title;
    grid.append(cell);
  }
  return grid;
}
const heatLevel = ratio => ratio <= 0 ? 0 : ratio < .34 ? 1 : ratio < .67 ? 2 : ratio < 1 ? 3 : 4;
function monthNav(month, onMove, limitFuture = true) {
  const row = el('div', 'row spread heat-nav');
  const now = new Date();
  const next = button('›', () => onMove(new Date(month.getFullYear(), month.getMonth() + 1, 1, 12)), 'heat-move');
  next.disabled = limitFuture && month.getFullYear() === now.getFullYear() && month.getMonth() === now.getMonth();
  next.setAttribute('aria-label', 'Sonraki ay');
  const previous = button('‹', () => onMove(new Date(month.getFullYear(), month.getMonth() - 1, 1, 12)), 'heat-move');
  previous.setAttribute('aria-label', 'Önceki ay');
  const moves = el('div', 'row');
  moves.append(previous, next);
  row.append(el('strong', 'heat-title', month.toLocaleDateString('tr-TR', { month: 'long', year: 'numeric' })), moves);
  return row;
}
function heatLegend(low = 'Az', high = 'Çok') {
  const legend = el('div', 'heat-legend');
  legend.append(el('span', '', low));
  for (let level = 0; level <= 4; level++) { const box = el('i'); box.dataset.level = level; legend.append(box); }
  legend.append(el('span', '', high));
  return legend;
}

// --- Rutin ekleme ve düzenleme
function editRoutine(routine = {}) {
  const body = openModal(routine.id ? 'Rutini düzenle' : 'Yeni rutin');
  modal.classList.add('wide');
  const form = el('form', 'routine-form');
  const title = input('title', routine.title || '');
  Object.assign(title, { required: true, maxLength: 60, placeholder: 'Örnek: Su iç, Kitap oku, Erken kalk' });
  let icon = routine.icon || '✅';
  let color = routine.color || 'gold';
  let kind = routine.kind || 'check';
  // Yeni rutinde hiçbir gün seçili gelmez; seçilen gün dolu ve işaretli görünür.
  const days = new Set(routine.days || []);
  // Simge
  const iconPick = button(icon, () => { emojiGrid.hidden = !emojiGrid.hidden; }, 'routine-icon-pick');
  iconPick.title = 'Simgeyi değiştir';
  iconPick.dataset.color = color;
  const emojiGrid = el('div', 'routine-emoji');
  emojiGrid.hidden = true;
  for (const [caption, set] of [['Rutinler', ROUTINE_EMOJI], ...NOTE_EMOJI]) {
    emojiGrid.append(el('p', 'float-caption', caption));
    const grid = el('div', 'emoji-grid');
    for (const emoji of set.split(' ')) grid.append(button(emoji, () => { icon = emoji; iconPick.textContent = emoji; emojiGrid.hidden = true; }, 'emoji-option'));
    emojiGrid.append(grid);
  }
  const head = el('div', 'routine-form-head');
  head.append(iconPick, field('Rutinin adı', title));
  // Tür
  const kinds = el('div', 'routine-kinds');
  kinds.setAttribute('role', 'radiogroup');
  kinds.setAttribute('aria-label', 'Rutinin türü');
  const numbers = el('div', 'field-row routine-numbers');
  const target = input('target', routine.kind && routine.kind !== 'check' ? routine.target : '', 'number');
  Object.assign(target, { min: 0, step: 'any' });
  const unit = input('unit', routine.unit || '');
  Object.assign(unit, { maxLength: 12, placeholder: 'bardak, dk, sayfa…' });
  const step = input('step', routine.kind && routine.kind !== 'check' ? routine.step : 1, 'number');
  Object.assign(step, { min: 0.01, step: 'any', title: 'Artı düğmesine her basışta eklenecek miktar' });
  const targetLabel = field('Günlük hedef', target);
  numbers.append(targetLabel, field('Birim', unit), field('Her basışta', step));
  function drawKind() {
    for (const option of kinds.children) option.setAttribute('aria-checked', String(option.dataset.kind === kind));
    numbers.hidden = kind === 'check';
    target.required = kind !== 'check';
    targetLabel.firstChild.textContent = kind === 'limit' ? 'Günlük sınır (en fazla)' : 'Günlük hedef';
  }
  for (const [key, name, hint] of ROUTINE_KINDS) {
    const option = button('', () => { kind = key; drawKind(); }, 'routine-kind');
    option.setAttribute('role', 'radio');
    option.dataset.kind = key;
    option.append(el('strong', '', name), el('small', '', hint));
    kinds.append(option);
  }
  // Günler
  const dayRow = el('div', 'routine-days');
  const dayNote = el('small', 'routine-day-note');
  function drawDays() {
    for (const chip of dayRow.querySelectorAll('[data-day]')) chip.setAttribute('aria-pressed', String(days.has(Number(chip.dataset.day))));
    dayNote.classList.remove('warn');
    dayNote.textContent = !days.size ? 'Henüz gün seçmedin. Rutini yapacağın günlere dokun.'
      : days.size === 7 ? 'Her gün yapılacak.' : 'Haftada ' + days.size + ' gün: ' + routineDaysText({ days: [...days] }) + '.';
  }
  for (const [day, name] of ROUTINE_DAYS) {
    const chip = button(name, () => { if (days.has(day)) days.delete(day); else days.add(day); drawDays(); }, 'routine-day');
    chip.dataset.day = day;
    dayRow.append(chip);
  }
  const presets = el('div', 'row routine-day-presets');
  for (const [name, set] of [['Her gün', R.ALL_DAYS], ['Hafta içi', [1, 2, 3, 4, 5]], ['Hafta sonu', [6, 0]]]) {
    presets.append(button(name, () => { days.clear(); for (const day of set) days.add(day); drawDays(); }, 'link-button'));
  }
  const dayField = el('div', 'routine-field');
  dayField.append(el('span', 'routine-label', 'Hangi günler'), dayRow, dayNote, presets);
  // Günün bölümü ve renk
  const part = select('part', routine.part || 'any', ROUTINE_PARTS.map(([key, name]) => [key, name]));
  const swatches = el('div', 'routine-swatches');
  swatches.setAttribute('role', 'radiogroup');
  swatches.setAttribute('aria-label', 'Renk');
  function drawColor() {
    for (const swatch of swatches.children) swatch.setAttribute('aria-checked', String(swatch.dataset.color === color));
    iconPick.dataset.color = color;
  }
  for (const [key, name] of ROUTINE_COLORS) {
    const swatch = button('', () => { color = key; drawColor(); }, 'routine-swatch');
    swatch.setAttribute('role', 'radio');
    swatch.dataset.color = key;
    swatch.title = name;
    swatch.setAttribute('aria-label', name);
    swatches.append(swatch);
  }
  const look = el('div', 'field-row');
  const colorField = el('div', 'routine-field');
  colorField.append(el('span', 'routine-label', 'Renk'), swatches);
  look.append(field('Günün hangi bölümü', part), colorField);
  const note = input('note', routine.note || '');
  Object.assign(note, { maxLength: 200, placeholder: 'İsteğe bağlı kısa not' });
  form.append(head, emojiGrid, kinds, numbers, dayField, look, field('Not', note));
  if (routine.id) form.append(button('Rutini sil', () => removeRoutine(routine), 'danger'));
  saveButtons(form, routine.id ? 'Kaydet' : 'Rutini ekle');
  formSubmit(form, async () => {
    if (!days.size) {
      dayNote.textContent = 'Önce en az bir gün seç.';
      dayNote.classList.add('warn');
      dayRow.scrollIntoView({ block: 'center' });
      dayRow.querySelector('button').focus();
      return;
    }
    const saved = await api('routineSave', { id: routine.id, title: title.value, icon, color, kind, target: target.value, unit: unit.value, step: step.value,
      days: [...days], part: part.value, note: note.value });
    modal.close();
    await sync();
    render();
    notify(routine.id ? 'Rutin güncellendi.' : '“' + saved.title + '” eklendi.', 1800);
  });
  body.append(form);
  drawKind();
  drawDays();
  drawColor();
  if (!routine.id && !routine.title) title.focus();
}
function removeRoutine(routine) {
  const days = Object.keys(routine.log || {}).length;
  confirmAction('Rutini sil', '“' + routine.title + '” rutini' + (days ? ' ve ' + days + ' günlük kaydı' : '') + ' kalıcı olarak silinsin mi?', async () => {
    await api('routineRemove', routine.id);
    await sync();
    render();
    notify('Rutin silindi.', 1600);
  });
}

// --- Rutin ayrıntısı: seri, oranlar, aylık ısı haritası ve son günlerin değerleri
let detailMonth;
function routineDetail(routine, month) {
  const shown = month || (detailMonth?.id === routine.id ? detailMonth.month : new Date());
  detailMonth = { id: routine.id, month: shown };
  const body = openModal('');
  modal.classList.add('wide');
  modal.querySelector('h2').remove();
  const now = today();
  const head = el('div', 'routine-detail-head');
  const names = el('div');
  names.append(el('h2', '', routine.title), el('p', 'muted', [routineMeta(routine), ROUTINE_PARTS.find(([key]) => key === routine.part)?.[1]].filter(Boolean).join(' · ')));
  head.append(routineIcon(routine, 'routine-icon large'), names);
  if (R.isDue(routine, now)) head.append(routineControl(routine, now));
  body.append(head);
  if (routine.note) body.append(el('p', 'routine-note', routine.note));
  const streak = R.streakOf(routine, now);
  const month30 = R.rateOf(routine, daysAfter(now, -29), now, now);
  const totals = R.totalsOf(routine);
  const tiles = el('div', 'stat-grid routine-stats');
  const stats = [['Seri', streak.current + ' gün'], ['En uzun seri', streak.best + ' gün'], ['Son 30 gün', month30.percent === null ? '—' : '%' + month30.percent],
    ['Tutulan gün', String(totals.days)]];
  if (routine.kind !== 'check') stats.push(['Günlük ortalama', routineNumber(totals.average) + (routine.unit ? ' ' + routine.unit : '')], ['Toplam', routineNumber(totals.sum) + (routine.unit ? ' ' + routine.unit : '')]);
  for (const [label, value] of stats) {
    const tile = el('div', 'stat-tile');
    tile.append(el('span', '', label), el('strong', '', value));
    tiles.append(tile);
  }
  body.append(tiles);
  const map = el('div', 'routine-detail-map');
  map.dataset.color = routine.color || 'gold';
  const start = R.startOf(routine);
  map.append(monthNav(shown, next => routineDetail(routine, next)), heatMonth(shown, date => {
    const value = R.valueOf(routine, date);
    const due = (routine.days || R.ALL_DAYS).includes(new Date(date + 'T12:00:00').getDay());
    const label = formatDate(date, { day: 'numeric', month: 'long' }) + ' · ' + (routine.kind === 'check' ? (value ? 'yapıldı' : due ? 'yapılmadı' : 'planlı değil')
      : value === null ? (due ? 'kayıt yok' : 'planlı değil') : routineNumber(value) + (routine.unit ? ' ' + routine.unit : ''));
    return { level: heatLevel(R.ratioOf(routine, date)), off: !due || date < start && value === null, title: label + ' · değiştirmek için tıkla',
      onClick: day => routine.kind === 'check' ? routineAct('routineLog', { id: routine.id, date: day, done: !R.isDone(routine, day) }, routine.id)
        : routineValueDialog(routine, day, routine.id) };
  }, 'large'), heatLegend(routine.kind === 'limit' ? 'Aşıldı' : 'Boş', routine.kind === 'limit' ? 'Tutuldu' : 'Tam'));
  body.append(map);
  if (routine.kind !== 'check') {
    const rows = [];
    for (let offset = 13; offset >= 0; offset--) { const date = daysAfter(now, -offset); rows.push({ date, value: R.valueOf(routine, date) || 0 }); }
    const chart = barChart('Son 14 gün' + (routine.unit ? ' · ' + routine.unit : ''), rows, routine.unit || '');
    chart.classList.add('routine-chart');
    body.append(chart);
  }
  const tools = el('div', 'row routine-detail-tools');
  tools.append(button('Düzenle', () => editRoutine(routine), 'primary'),
    button('Sil', () => removeRoutine(routine), 'danger'), button('Kapat', () => modal.close()));
  body.append(tools);
}

// --- Şablon galerisi
function routineGallery() {
  const body = openModal('Rutin şablonları');
  modal.classList.add('wide', 'gallery');
  const search = input('templateSearch', routineQuery, 'search');
  search.placeholder = 'Şablonlarda ara: su, uyku, kitap, spor…';
  search.setAttribute('aria-label', 'Şablonlarda ara');
  const list = el('div', 'routine-gallery');
  const has = title => state.routines.some(item => item.title.toLocaleLowerCase('tr-TR') === title.toLocaleLowerCase('tr-TR'));
  async function add(inputs, label) {
    const added = await api('routineSaveMany', inputs);
    await sync();
    render();
    draw();
    notify(added.length ? label + (added.length > 1 ? ' · ' + added.length + ' rutin eklendi.' : ' eklendi.') : 'Bu rutinler zaten listende.', 2200);
  }
  function draw() {
    const wanted = search.value.trim().toLocaleLowerCase('tr-TR');
    routineQuery = search.value;
    list.replaceChildren();
    if (!wanted) {
      list.append(el('h3', 'gallery-caption', 'Hazır paketler'));
      const bundles = el('div', 'routine-bundles');
      for (const [name, icon, titles] of ROUTINE_BUNDLES) {
        const missing = titles.filter(title => !has(title));
        const bundle = button('', () => add(missing.map(title => routineTemplateInput(routineTemplateByTitle(title))), name + ' paketi'), 'routine-bundle');
        bundle.disabled = !missing.length;
        bundle.append(el('span', 'bundle-icon', icon), el('strong', '', name), el('small', '', titles.join(' · ')),
          el('span', 'bundle-state', missing.length ? '+ ' + missing.length + ' rutin ekle' : 'Hepsi ekli ✓'));
        bundles.append(bundle);
      }
      list.append(bundles);
    }
    let shown = 0;
    for (const [category, tone, rows] of ROUTINE_TEMPLATES) {
      const matches = rows.filter(row => !wanted || [row[0], row[4], row[9], category].some(text => String(text || '').toLocaleLowerCase('tr-TR').includes(wanted)));
      if (!matches.length) continue;
      shown += matches.length;
      list.append(el('h3', 'gallery-caption', category));
      const grid = el('div', 'routine-templates');
      for (const row of matches) {
        const template = routineTemplateInput(row);
        const added = has(template.title);
        const item = el('div', 'routine-template' + (added ? ' added' : ''));
        const text = el('div', 'routine-text');
        text.append(el('strong', '', template.title), el('small', '', [template.kind === 'check' ? 'İşaretle' : routineTargetText(template), routineDaysText(template) === 'Her gün' ? '' : routineDaysText(template), template.note].filter(Boolean).join(' · ')));
        const tools = el('div', 'row');
        const custom = button('✎', () => editRoutine({ ...template, id: undefined }), 'routine-template-edit');
        custom.title = 'Değiştirerek ekle';
        custom.setAttribute('aria-label', template.title + ': değiştirerek ekle');
        const plus = button(added ? 'Ekli ✓' : 'Ekle', () => add([template], '“' + template.title + '”'), added ? 'routine-template-add' : 'routine-template-add primary');
        plus.disabled = added;
        tools.append(custom, plus);
        item.append(routineIcon({ icon: template.icon, color: template.color || tone }), text, tools);
        grid.append(item);
      }
      list.append(grid);
    }
    if (!shown) {
      const empty = el('div', 'routine-empty small');
      empty.append(el('p', 'muted', '“' + search.value.trim() + '” için hazır şablon yok. Kendi rutinini oluşturabilirsin.'),
        button('“' + search.value.trim().slice(0, 40) + '” adıyla oluştur', () => editRoutine({ title: search.value.trim().slice(0, 60) }), 'primary'));
      list.append(empty);
    }
  }
  search.addEventListener('input', draw);
  const foot = el('div', 'row spread routine-gallery-foot');
  foot.append(button('Kendi rutinini oluştur', () => editRoutine(), 'primary'), button('Kapat', () => modal.close()));
  body.append(search, list, foot);
  draw();
  search.focus();
}

// --- Sayfa: Bugün
function routineWeek(date) {
  const first = state.settings.weekStart === 0 ? 0 : 1;
  const start = daysAfter(date, -((new Date(date + 'T12:00:00').getDay() - first + 7) % 7));
  const now = today();
  const strip = el('div', 'routine-week');
  strip.setAttribute('aria-label', 'Hafta');
  const routines = activeRoutines();
  for (let offset = 0; offset < 7; offset++) {
    const day = daysAfter(start, offset);
    const progress = R.dayProgress(routines, day);
    const pill = button('', () => { routineDay = day; render(); }, 'routine-weekday');
    pill.disabled = day > now;
    pill.setAttribute('aria-pressed', String(day === date));
    if (day === now) pill.dataset.today = 'true';
    const bar = el('span', 'routine-weekbar');
    const fill = el('i');
    fill.style.setProperty('--fill', String(day > now ? 0 : progress.ratio));
    bar.append(fill);
    pill.append(el('small', '', formatDate(day, { weekday: 'short' })), el('strong', '', String(Number(day.slice(8)))), bar);
    pill.title = formatDate(day, { weekday: 'long', day: 'numeric', month: 'long' }) + (day > now ? '' : ' · ' + progress.done + ' / ' + progress.due);
    strip.append(pill);
  }
  return strip;
}
function routineRemark(progress, isToday) {
  if (!progress.due) return 'Bu gün için planlı rutin yok. Dinlenmek de plana dahil.';
  const left = progress.due - progress.done;
  if (!left) return isToday ? 'Bugünün hepsi tamam. Seri büyüyor.' : 'O gün hepsini tamamlamışsın.';
  if (!progress.done) return isToday ? 'Küçük bir adımla başla; ilkini işaretle.' : 'O gün hiçbiri işaretlenmemiş. İstersen şimdi tamamlayabilirsin.';
  return left === 1 ? 'Son bir rutin kaldı.' : progress.ratio >= .5 ? 'Yarıyı geçtin; ' + left + ' rutin kaldı.' : 'İyi başladın; ' + left + ' rutin daha var.';
}
function routineEmpty() {
  const box = el('section', 'card routine-empty');
  box.append(el('span', 'routine-empty-icon', '🌱'), el('h2', '', 'Günlük rutinini kur'),
    el('p', 'muted', 'Her gün yapmak istediklerini buraya ekle: su, uyku, spor, kitap… İşaretledikçe serin büyür, ay sonunda ısı haritanda neyi ne kadar tuttuğunu görürsün.'));
  const row = el('div', 'row');
  row.append(button('Şablonlardan seç', routineGallery, 'primary'), button('Kendi rutinini yaz', () => editRoutine()));
  const bundles = el('div', 'routine-bundles compact');
  for (const [name, icon, titles] of ROUTINE_BUNDLES.slice(0, 4)) {
    const bundle = button('', async () => {
      const added = await api('routineSaveMany', titles.map(title => routineTemplateInput(routineTemplateByTitle(title))));
      await sync();
      render();
      notify(name + ' paketi · ' + added.length + ' rutin eklendi.', 2200);
    }, 'routine-bundle');
    bundle.append(el('span', 'bundle-icon', icon), el('strong', '', name), el('small', '', titles.join(' · ')));
    bundles.append(bundle);
  }
  box.append(row, el('p', 'gallery-caption', 'Ya da tek tıkla bir paketle başla'), bundles);
  return box;
}
function routineTodayTab() {
  const date = routineDate();
  const now = today();
  const routines = activeRoutines();
  const progress = R.dayProgress(routines, date);
  const hero = el('section', 'card routine-hero');
  const text = el('div', 'routine-hero-text');
  const label = date === now ? 'Bugün' : date === daysAfter(now, -1) ? 'Dün' : formatDate(date, { weekday: 'long' });
  text.append(el('span', 'heading-kicker', label + ' · ' + formatDate(date, { day: 'numeric', month: 'long', weekday: date === now || date === daysAfter(now, -1) ? 'long' : undefined })),
    el('h2', '', progress.due ? progress.done + ' / ' + progress.due + ' rutin tamam' : 'Planlı rutin yok'),
    el('p', 'muted', routineRemark(progress, date === now)));
  const moves = el('div', 'row routine-moves');
  const back = button('‹', () => { routineDay = daysAfter(date, -1); render(); }, 'heat-move');
  back.setAttribute('aria-label', 'Önceki gün');
  const forward = button('›', () => { routineDay = daysAfter(date, 1); render(); }, 'heat-move');
  forward.setAttribute('aria-label', 'Sonraki gün');
  forward.disabled = date >= now;
  moves.append(back, forward);
  if (date !== now) moves.append(button('Bugüne dön', () => { routineDay = ''; render(); }));
  hero.append(ringNode(progress.ratio, progress.due ? '%' + Math.round(progress.ratio * 100) : '—', 'large'), text, moves);
  content.append(hero, routineWeek(date));
  const due = routines.filter(routine => R.isDue(routine, date) || R.valueOf(routine, date) !== null);
  if (!due.length) {
    const none = el('section', 'card routine-empty small');
    none.append(el('p', 'muted', 'Bu gün için planlı rutinin yok.'), button('Rutin ekle', routineGallery));
    content.append(none);
    return;
  }
  const columns = el('div', 'routine-columns');
  for (const [key, name, icon] of ROUTINE_PARTS) {
    const rows = due.filter(routine => (routine.part || 'any') === key);
    if (!rows.length) continue;
    const box = el('section', 'card routine-part');
    const done = rows.filter(routine => R.isDone(routine, date)).length;
    const caption = el('div', 'row spread routine-part-head');
    caption.append(el('h2', '', icon + '  ' + name), el('span', 'badge' + (done === rows.length ? ' today-finished' : ''), done + ' / ' + rows.length));
    box.append(caption);
    // Yapılmayanlar üstte, tamamlananlar altta durur.
    for (const routine of [...rows].sort((a, b) => Number(R.isDone(a, date)) - Number(R.isDone(b, date)))) box.append(routineRow(routine, date));
    columns.append(box);
  }
  content.append(columns);
}

// --- Sayfa: Genel bakış
function perfectStreak(routines, now) {
  let run = 0;
  for (let offset = 0; offset < 400; offset++) {
    const date = daysAfter(now, -offset);
    const progress = R.dayProgress(routines, date);
    if (!progress.due) continue;
    if (progress.done === progress.due) run += 1;
    else if (offset) break;
  }
  return run;
}
function routineOverviewTab() {
  const routines = activeRoutines();
  const now = today();
  routineMonth ||= new Date();
  const todayProgress = R.dayProgress(routines, now);
  const range = days => {
    let due = 0, done = 0;
    for (const routine of routines) { const rate = R.rateOf(routine, daysAfter(now, -(days - 1)), now, now); due += rate.due; done += rate.done; }
    return due ? '%' + Math.round(done / due * 100) : '—';
  };
  const streaks = routines.map(routine => ({ routine, ...R.streakOf(routine, now) }));
  const longest = [...streaks].sort((a, b) => b.current - a.current)[0];
  const tiles = el('div', 'stat-grid routine-stats');
  for (const [label, value, hint] of [['Bugün', todayProgress.done + ' / ' + todayProgress.due, 'tamamlanan rutin'], ['Son 7 gün', range(7), 'tutma oranı'], ['Son 30 gün', range(30), 'tutma oranı'],
    ['Kusursuz gün serisi', perfectStreak(routines, now) + ' gün', 'hepsi tamam günler'],
    ['En uzun süren seri', longest?.current ? longest.current + ' gün' : '—', longest?.current ? longest.routine.title : 'henüz yok'], ['Rutin sayısı', String(routines.length), 'etkin']]) {
    const tile = el('div', 'stat-tile');
    tile.append(el('span', '', label), el('strong', '', value), el('small', 'muted', hint));
    tiles.append(tile);
  }
  content.append(tiles);
  const layout = el('div', 'routine-overview');
  const mapCard = card('Aylık ısı haritası');
  mapCard.classList.add('routine-map-card');
  mapCard.append(el('p', 'muted', 'Her kutu bir gün. Renk koyulaştıkça o gün daha çok rutini tamamlamışsın. Bir güne tıklayınca o günü açarsın.'),
    monthNav(routineMonth, next => { routineMonth = next; render(); }),
    heatMonth(routineMonth, date => {
      const progress = R.dayProgress(routines, date);
      return { level: heatLevel(progress.ratio), off: !progress.due, title: formatDate(date, { day: 'numeric', month: 'long', weekday: 'long' }) + ' · ' + (progress.due ? progress.done + ' / ' + progress.due + ' rutin' : 'planlı rutin yok'),
        onClick: day => { routineDay = day; routineTab = 'today'; render(); } };
    }, 'large'), heatLegend());
  const rows = [];
  for (let offset = 13; offset >= 0; offset--) { const date = daysAfter(now, -offset); rows.push({ date, value: Math.round(R.dayProgress(routines, date).ratio * 100) }); }
  const chart = barChart('Günlük tamamlama · son 14 gün', rows, '%');
  const side = el('div', 'stack');
  side.append(mapCard, chart);
  const table = card('Rutinlerin durumu');
  table.classList.add('routine-table');
  table.append(el('p', 'muted', 'Son iki hafta, 30 günlük tutma oranı ve seri. Ayrıntı için rutine tıkla.'));
  for (const { routine, current } of [...streaks].sort((a, b) => b.current - a.current)) {
    const row = el('div', 'routine-line');
    row.dataset.color = routine.color || 'gold';
    const name = button('', () => routineDetail(routine), 'routine-line-name');
    name.append(routineIcon(routine, 'routine-icon small'), el('span', '', routine.title));
    const strip = el('div', 'heat-strip');
    for (let offset = 13; offset >= 0; offset--) {
      const date = daysAfter(now, -offset);
      const box = el('i');
      box.dataset.level = heatLevel(R.ratioOf(routine, date));
      if (!(routine.days || R.ALL_DAYS).includes(new Date(date + 'T12:00:00').getDay())) box.dataset.off = 'true';
      box.title = formatDate(date, { day: 'numeric', month: 'short' });
      strip.append(box);
    }
    const rate = R.rateOf(routine, daysAfter(now, -29), now, now).percent;
    row.append(name, strip, el('span', 'routine-line-rate', rate === null ? '—' : '%' + rate), el('span', 'routine-line-streak', current ? '🔥 ' + current : '·'));
    table.append(row);
  }
  layout.append(side, table);
  content.append(layout);
}

// --- Sayfa: Rutinlerim (düzenleme, sıralama, silme)
function routineManageTab() {
  const routines = activeRoutines();
  const box = card('Rutinlerim');
  box.classList.add('routine-manage');
  box.append(el('p', 'muted', 'Sırayı değiştirmek için tutamaçtan sürükle. Çöp kutusu rutini kayıtlarıyla birlikte siler.'));
  for (const routine of routines) {
    const row = el('div', 'routine-row manage');
    row.dataset.color = routine.color || 'gold';
    const handle = el('span', 'todo-handle', '⠿');
    handle.title = 'Sürükleyerek sırala';
    const text = el('div', 'routine-text');
    text.append(button(routine.title, () => routineDetail(routine), 'routine-title'),
      el('small', '', [routineMeta(routine), ROUTINE_PARTS.find(([key]) => key === routine.part)?.[1], ROUTINE_KINDS.find(([key]) => key === routine.kind)?.[1]].filter(Boolean).join(' · ')));
    const tools = el('div', 'row');
    tools.append(button('Düzenle', () => editRoutine(routine)), iconButton(TRASH_ICON, 'Rutini sil: ' + routine.title, () => removeRoutine(routine), 'row-delete'));
    row.append(handle, routineIcon(routine), text, tools);
    sortable(row, routine.id, 'routines', reorderList('routines'), { handle });
    box.append(row);
  }
  const add = el('div', 'row');
  add.append(button('+ Yeni rutin', () => editRoutine(), 'primary'), button('Şablonlar', routineGallery));
  box.append(add);
  content.append(box);
}
views.set('routines', () => {
  const actions = el('div', 'row');
  actions.append(button('Şablonlar', routineGallery), button('+ Yeni rutin', () => editRoutine(), 'primary'));
  content.append(heading('Rutin', 'Her gün yapmak istediklerin ve takip ettiklerin: işaretle, say, serini büyüt.', actions));
  if (!state.routines.length) return content.append(routineEmpty());
  const tabs = el('div', 'calendar-modes routine-tabs');
  tabs.setAttribute('role', 'tablist');
  for (const [key, name] of [['today', 'Bugün'], ['overview', 'Genel bakış'], ['manage', 'Rutinlerim']]) {
    const tab = button(name, () => { routineTab = key; render(); });
    tab.setAttribute('role', 'tab');
    tab.setAttribute('aria-pressed', String(routineTab === key));
    tab.setAttribute('aria-selected', String(routineTab === key));
    tabs.append(tab);
  }
  content.append(tabs);
  if (routineTab === 'overview') routineOverviewTab();
  else if (routineTab === 'manage') routineManageTab();
  else routineTodayTab();
});

// --- Bugün ekranındaki küçük Rutin kartı
function routineTodayCard() {
  const box = card('Rutin');
  box.classList.add('routine-card');
  const now = today();
  const routines = activeRoutines();
  if (!routines.length) {
    box.append(el('p', 'muted', 'Her gün yapmak istediklerini ekle; serini ve ısı haritanı burada gör.'), button('Rutinlerini kur', () => go('routines')));
    return box;
  }
  const progress = R.dayProgress(routines, now);
  const head = el('div', 'routine-card-head');
  const text = el('div');
  text.append(el('strong', '', progress.done + ' / ' + progress.due + ' tamam'), el('small', 'muted', routineRemark(progress, true)));
  head.append(ringNode(progress.ratio, progress.due ? '%' + Math.round(progress.ratio * 100) : '—', 'small'), text);
  box.append(head);
  const waiting = routines.filter(routine => R.isDue(routine, now) && !R.isDone(routine, now));
  for (const routine of waiting.slice(0, 5)) box.append(routineRow(routine, now, true));
  const more = waiting.length - 5;
  box.append(button(more > 0 ? more + ' rutin daha · tümünü aç' : 'Rutin sayfasını aç', () => { routineTab = 'today'; routineDay = ''; go('routines'); }, 'link-button'));
  return box;
}
