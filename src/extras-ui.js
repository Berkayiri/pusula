'use strict';
// Pomodoro, hesap defteri (Finans'ın ilk sekmesi) ve istatistik sayfaları.

// --- Pomodoro. Sayfa değişse de çalışmaya devam eder; biten oturum kaydedilir.
const focusTimer = { work: 25, rest: 5, phase: 'work', running: false, endsAt: 0, left: 25 * 60000, label: '', pending: [], loaded: false };
const focusLimits = { work: [1, 600], rest: [1, 120] };
const focusSound = createAlarmSound();
const clockText = ms => {
  const seconds = Math.max(0, Math.ceil(ms / 1000));
  const minutes = Math.floor(seconds / 60);
  const pad = value => String(value).padStart(2, '0');
  return minutes >= 100 ? Math.floor(minutes / 60) + ':' + pad(minutes % 60) + ':' + pad(seconds % 60) : pad(minutes) + ':' + pad(seconds % 60);
};
const focusLeft = () => focusTimer.running ? focusTimer.endsAt - Date.now() : focusTimer.left;
function focusSet(phase) {
  Object.assign(focusTimer, { phase, running: false, left: (phase === 'work' ? focusTimer.work : focusTimer.rest) * 60000 });
}
function focusToggle() {
  if (focusTimer.running) Object.assign(focusTimer, { left: focusLeft(), running: false });
  else Object.assign(focusTimer, { endsAt: Date.now() + focusTimer.left, running: true });
  focusDraw();
}
// Son seçilen süreler ayarlarda saklanır ve bir sonraki açılışta geri gelir.
function focusDurations(work, rest) {
  const changed = { work: work !== focusTimer.work, rest: rest !== focusTimer.rest };
  Object.assign(focusTimer, { work, rest });
  if (changed[focusTimer.phase]) focusSet(focusTimer.phase);
  if (changed.work || changed.rest) api('settingsSave', { focusWork: work, focusRest: rest }).then(sync).catch(showError);
}
async function focusFlush() {
  while (focusTimer.pending.length) {
    await api('focusLog', focusTimer.pending[0]);
    focusTimer.pending.shift();
  }
  await sync();
  if (active === 'focus' || active === 'stats') render();
}
// Sayaç çalışırken kalan süre sol menüde, Pomodoro satırının yanında görünür.
function focusBadge(left = focusLeft()) {
  const link = $('.sidebar [data-page="focus"]');
  // Grubu kapalıysa satır menüde yoktur; sayaç başlayınca menü yeniden çizilir ve satır görünür.
  if (!link) return focusTimer.running && state ? drawNavigation() : undefined;
  let badge = link.querySelector('.nav-badge');
  if (!focusTimer.running) return badge?.remove();
  if (!badge) link.append(badge = el('span', 'nav-badge timer'));
  badge.textContent = clockText(left);
  badge.title = (focusTimer.phase === 'work' ? 'Pomodoro' : 'Mola') + ' sürüyor';
}
function focusDraw() {
  const left = focusLeft();
  focusBadge(left);
  const clock = $('.focus-clock');
  if (!clock) return;
  clock.textContent = clockText(left);
  clock.classList.toggle('long', left >= 6000000);
  const total = (focusTimer.phase === 'work' ? focusTimer.work : focusTimer.rest) * 60000;
  $('.focus-ring').style.setProperty('--progress', String(Math.min(1, Math.max(0, 1 - left / total))));
  $('.focus-toggle').textContent = focusTimer.running ? 'Duraklat' : left < total ? 'Devam et' : 'Başlat';
  $('.focus-phase').textContent = focusTimer.phase === 'work' ? 'Çalışma zamanı' : 'Mola';
}
setInterval(() => {
  if (focusTimer.running && focusLeft() <= 0) {
    const finished = focusTimer.phase;
    focusSound.start('soft', state?.settings.alarmVolume || 60, 2400);
    if (finished === 'work') {
      focusTimer.pending.push({ minutes: focusTimer.work, label: focusTimer.label });
      focusFlush().catch(() => {});
      notify('Pomodoro bitti. Şimdi mola zamanı.', 5000);
      focusSet('rest');
      focusToggle();
    } else {
      notify('Mola bitti. Hazır olduğunda yeni Pomodoro’yu başlat.', 5000);
      focusSet('work');
    }
  }
  focusDraw();
}, 500);
views.set('focus', () => {
  if (!focusTimer.loaded) {
    // İlk açılışta kayıtlı süreler yüklenir (sayaç çalışmıyorsa).
    focusTimer.loaded = true;
    if (!focusTimer.running && focusTimer.left === focusTimer.work * 60000) {
      Object.assign(focusTimer, { work: state.settings.focusWork, rest: state.settings.focusRest });
      focusSet('work');
    }
  }
  if (focusTimer.pending.length) focusFlush().catch(() => {});
  content.append(heading('Pomodoro', 'Tek bir işe odaklan. Süre dolunca oturum kaydedilir ve mola başlar. Süreleri dilediğin gibi ayarla.'));
  const layout = el('div', 'columns');
  const box = card();
  box.classList.add('focus-card');
  const ring = el('div', 'focus-ring');
  ring.append(el('span', 'focus-phase'), el('strong', 'focus-clock'));
  const label = input('focusLabel', focusTimer.label);
  label.placeholder = 'Ne üzerinde çalışıyorsun? (isteğe bağlı)';
  label.maxLength = 120;
  label.addEventListener('input', () => { focusTimer.label = label.value; });
  const presets = el('div', 'calendar-modes');
  for (const [work, rest] of [[15, 3], [25, 5], [50, 10], [90, 15]]) {
    const choice = button(work + ' dk', () => { focusDurations(work, rest); render(); });
    choice.setAttribute('aria-pressed', String(focusTimer.work === work && focusTimer.rest === rest));
    choice.title = work + ' dakika çalışma, ' + rest + ' dakika mola';
    presets.append(choice);
  }
  // Serbest süre: çalışma ve mola dakikası elle yazılabilir.
  const custom = el('div', 'focus-custom');
  const minuteField = (key, text) => {
    const [low, high] = focusLimits[key];
    const control = input(key === 'work' ? 'focusWork' : 'focusRest', focusTimer[key], 'number');
    Object.assign(control, { min: low, max: high, step: 1, title: low + ' ile ' + high + ' dakika arası' });
    control.setAttribute('inputmode', 'numeric');
    control.addEventListener('change', () => {
      const typed = Math.round(Number(control.value));
      if (!control.value.trim() || !Number.isFinite(typed)) { control.value = focusTimer[key]; return; }
      const minutes = Math.min(high, Math.max(low, typed));
      if (minutes !== typed) notify((key === 'work' ? 'Çalışma' : 'Mola') + ' süresi ' + low + ' ile ' + high + ' dakika arasında olabilir.', 2600);
      focusDurations(key === 'work' ? minutes : focusTimer.work, key === 'rest' ? minutes : focusTimer.rest);
      render();
    });
    const wrapper = field(text, control);
    wrapper.append(el('small', 'muted', 'dk'));
    return wrapper;
  };
  custom.append(minuteField('work', 'Çalışma'), minuteField('rest', 'Mola'));
  const controls = el('div', 'row focus-controls');
  controls.append(button('Başlat', focusToggle, 'primary focus-toggle'), button('Sıfırla', () => { focusSet(focusTimer.phase); focusDraw(); }),
    button(focusTimer.phase === 'work' ? 'Molaya geç' : 'Çalışmaya dön', () => { focusSet(focusTimer.phase === 'work' ? 'rest' : 'work'); render(); }));
  box.append(presets, custom, ring, label, controls);
  const log = card('Bugünkü oturumlar');
  const todayKey = today();
  const sessions = state.focus.filter(row => localDate(new Date(row.at)) === todayKey).reverse();
  const minutes = sessions.reduce((sum, row) => sum + row.minutes, 0);
  log.append(el('p', 'focus-total', minutes ? minutes + ' dakika · ' + sessions.length + ' oturum' : 'Bugün henüz oturum yok.'));
  for (const row of sessions) {
    const item = el('div', 'task spread');
    item.append(el('span', '', row.label || 'Pomodoro oturumu'), el('span', 'badge',
      new Date(row.at).toLocaleTimeString('tr-TR', { hour: '2-digit', minute: '2-digit' }) + ' · ' + row.minutes + ' dk'));
    log.append(item);
  }
  layout.append(box, log);
  content.append(layout);
  focusDraw();
});

// --- Gelir-gider ve birikim. Her cüzdanın kendi kayıtları, özeti ve birikim hedefleri vardır.
let moneyMonth = new Date();
let moneyWallet = '';
const MONEY_WALLETS = 5;
const lira = value => Number(value || 0).toLocaleString('tr-TR', { style: 'currency', currency: 'TRY', minimumFractionDigits: Number.isInteger(Number(value || 0)) ? 0 : 2, maximumFractionDigits: 2 });
const moneyCategories = {
  expense: ['Market', 'Kira', 'Fatura', 'Ulaşım', 'Yeme-içme', 'Sağlık', 'Eğitim', 'Eğlence', 'Giyim', 'Diğer'],
  income: ['Maaş', 'Serbest iş', 'Satış', 'Yatırım', 'Burs', 'Diğer']
};
const TRASH_ICON = 'M4 6h16M9 6V3h6v3M6 6l1 15h10l1-15m-8 4v7m4-7v7';
const currentWallet = () => state.money.wallets.find(wallet => wallet.id === moneyWallet) || state.money.wallets[0];
// Satırda doğrudan görünen küçük simge düğmesi (ör. sil).
function iconButton(outline, label, callback, className = '') {
  const control = button('', callback, ('icon-button ' + className).trim());
  control.append(navIcon(outline));
  control.title = label;
  control.setAttribute('aria-label', label);
  return control;
}
function editWallet(wallet) {
  const body = openModal(wallet ? 'Cüzdanı yeniden adlandır' : 'Yeni cüzdan');
  const form = el('form');
  const title = input('title', wallet?.title || '');
  title.required = true;
  title.maxLength = 40;
  title.placeholder = 'Örnek: Nakit, Banka, Ev bütçesi';
  if (!wallet) form.append(el('p', 'muted', 'Her cüzdanın kendi kayıtları, aylık özeti ve birikim hedefleri olur. En fazla ' + MONEY_WALLETS + ' cüzdan açabilirsin.'));
  form.append(field('Cüzdan adı', title));
  saveButtons(form, wallet ? 'Kaydet' : 'Cüzdanı aç');
  formSubmit(form, async () => {
    const saved = await api('walletSave', { id: wallet?.id, title: title.value });
    moneyWallet = saved.id;
    await sync();
    render();
    modal.close();
  });
  body.append(form);
  title.focus();
  title.select();
}
function removeWallet(wallet) {
  const parts = [wallet.entries.length + ' kayıt', wallet.savings.length + ' birikim hedefi'];
  confirmAction('Cüzdanı sil', '“' + wallet.title + '” cüzdanı, içindeki ' + parts.join(' ve ') + ' ile birlikte kalıcı olarak silinsin mi? Bu işlem geri alınamaz.', async () => {
    await api('walletRemove', wallet.id);
    moneyWallet = '';
    await sync();
    render();
    notify('“' + wallet.title + '” cüzdanı silindi.', 2200);
  });
}
function editMoney(entry = {}, type = entry.type || 'expense') {
  const wallet = currentWallet();
  const body = openModal(entry.id ? 'Kaydı düzenle' : type === 'income' ? 'Gelir ekle' : 'Gider ekle');
  const form = el('form');
  const kind = select('type', type, [['expense', 'Gider'], ['income', 'Gelir']]);
  const amount = input('amount', entry.amount || '', 'number');
  amount.min = 0.01;
  amount.step = 'any';
  amount.required = true;
  const category = input('category', entry.category || '');
  category.maxLength = 40;
  category.setAttribute('list', 'money-categories');
  const suggestions = el('datalist');
  suggestions.id = 'money-categories';
  function fill() {
    const used = state.money.wallets.flatMap(item => item.entries).filter(row => row.type === kind.value).map(row => row.category);
    const known = [...new Set([...moneyCategories[kind.value], ...used])];
    suggestions.replaceChildren(...known.map(name => { const option = el('option'); option.value = name; return option; }));
    category.placeholder = 'Örnek: ' + moneyCategories[kind.value][0];
  }
  kind.addEventListener('change', fill);
  fill();
  const date = input('date', entry.date || today(), 'date');
  date.required = true;
  const note = input('note', entry.note || '');
  note.maxLength = 200;
  const row = el('div', 'field-row');
  row.append(field('Tür', kind), field('Tutar (TL)', amount));
  const second = el('div', 'field-row');
  second.append(field('Kategori', category), field('Tarih', date));
  form.append(row, second, suggestions, field('Açıklama (isteğe bağlı)', note));
  if (state.money.wallets.length > 1) form.append(field('Cüzdan', select('walletId', wallet.id, state.money.wallets.map(item => [item.id, item.title]))));
  saveButtons(form);
  if (entry.id) form.append(button('Kaydı sil', () => removeMoney(entry), 'danger'));
  formSubmit(form, async values => {
    await change('moneySave', { walletId: wallet.id, ...Object.fromEntries(values), id: entry.id });
    modal.close();
  });
  body.append(form);
  amount.focus();
}
function removeMoney(entry) {
  const summary = [entry.category, (entry.type === 'income' ? '+' : '−') + lira(entry.amount), formatDate(entry.date, { day: 'numeric', month: 'long' })].join(' · ');
  confirmAction('Kaydı sil', '“' + summary + '” kaydı silinsin mi?', async () => {
    await change('moneyRemove', entry.id);
    notify('Kayıt silindi.', 1600);
  });
}
function editSaving(saving = {}) {
  const body = openModal(saving.id ? 'Birikim hedefini düzenle' : 'Yeni birikim hedefi');
  const form = el('form');
  const title = input('title', saving.title || '');
  title.required = true;
  title.maxLength = 120;
  const target = input('target', saving.target || '', 'number');
  target.min = 0.01;
  target.step = 'any';
  target.required = true;
  form.append(field('Ne için biriktiriyorsun?', title), field('Hedef tutar (TL)', target));
  // Hedef varsayılan olarak bu cüzdana özeldir; birden çok cüzdan varsa ortak da yapılabilir.
  const wallet = currentWallet();
  const wasShared = isSharedSaving(saving);
  let owner;
  if (state.money.wallets.length > 1 || wasShared) {
    owner = select('shared', wasShared ? 'shared' : 'own', [['own', 'Yalnızca bu cüzdanın: ' + wallet.title], ['shared', 'Ortak: bütün cüzdanlar para ekleyebilir']]);
    form.append(field('Bu hedef kimin?', owner), el('p', 'muted', 'Ortak hedefe her cüzdandan para eklenir; eklenen tutar o cüzdanın kalan parasından düşer.'));
  }
  saveButtons(form);
  if (saving.id) form.append(button('Hedefi sil', () => removeSavingGoal(saving), 'danger'));
  formSubmit(form, async () => {
    await change('savingSave', { walletId: wallet.id, title: title.value, target: target.value, id: saving.id, shared: owner ? owner.value === 'shared' : undefined });
    modal.close();
  });
  body.append(form);
  title.focus();
}
const isSharedSaving = saving => Boolean(saving?.id) && (state.money.shared || []).some(item => item.id === saving.id);
function removeSavingGoal(saving) {
  const back = !saving.saved ? '' : isSharedSaving(saving) ? ' Biriken ' + lira(saving.saved) + ', ekleyen cüzdanların kalan parasına geri döner.' : ' Biriken ' + lira(saving.saved) + ' kalan parana geri döner.';
  confirmAction('Birikim hedefini sil', '“' + saving.title + '” hedefi silinsin mi?' + back, async () => {
    await change('savingRemove', saving.id);
    notify('Birikim hedefi silindi.', 1600);
  });
}
function moveSaving(saving, sign) {
  const body = openModal(sign > 0 ? 'Birikime ekle' : 'Birikimden çek');
  const form = el('form');
  const amount = input('amount', '', 'number');
  amount.min = 0.01;
  amount.step = 'any';
  amount.required = true;
  form.append(el('p', 'muted', saving.title + ' · ' + lira(saving.saved) + ' / ' + lira(saving.target)), field('Tutar (TL)', amount),
    el('p', 'muted', (state.money.wallets.length > 1 ? '“' + currentWallet().title + '” cüzdanı: ' : '') + (sign > 0 ? 'eklediğin tutar bu ayın kalan parasından düşer.' : 'çektiğin tutar bu ayın kalan parasına geri eklenir.')));
  saveButtons(form, sign > 0 ? 'Ekle' : 'Çek');
  formSubmit(form, async () => {
    const before = saving.saved;
    const after = (await api('savingMove', { id: saving.id, amount: sign * Number(amount.value), walletId: currentWallet().id })).saved;
    modal.close();
    await sync();
    render();
    const moved = Math.round(Math.abs(after - before) * 100) / 100;
    notify(sign > 0 ? lira(moved) + ' birikime ayrıldı ve kalan parandan düştü.' : lira(moved) + ' birikimden çekildi ve kalan parana eklendi.', 2600);
  });
  body.append(form);
  amount.focus();
}
// Son hareketler satırı: ne oldu, nereden ya da nereye, hangi gün ve saatte, ne kadar.
function activityRow(item) {
  const row = el('div', 'activity-row');
  row.dataset.kind = item.kind;
  const entry = item.entry;
  const plain = name => name && name !== 'Diğer' ? name : '';
  const name = entry ? entry.note || plain(entry.category) || (item.kind === 'income' ? 'Gelir' : 'Gider') : item.saving.title;
  const action = { income: 'Gelir geldi', expense: 'Harcama yapıldı', saveIn: 'Birikime ayrıldı', saveOut: 'Birikimden çekildi' }[item.kind];
  const extra = entry ? (plain(entry.category) !== name ? plain(entry.category) : '') : item.shared ? 'Ortak hedef' : '';
  // Saat, kaydın girildiği andır; başka bir güne yazılmış kayıtta yanıltmasın diye gösterilmez.
  const clock = item.at && localDate(new Date(item.at)) === item.date ? new Date(item.at).toLocaleTimeString('tr-TR', { hour: '2-digit', minute: '2-digit' }) : '';
  const when = formatDate(item.date) + (clock ? ', ' + clock : '');
  const text = el('div', 'activity-text');
  const title = entry ? button(name, () => editMoney(entry), 'task-title') : el('strong', 'activity-name', name);
  if (entry) title.title = 'Düzenlemek için tıkla';
  text.append(title, el('small', '', [action, extra, when].filter(Boolean).join(' · ')));
  const plus = item.kind === 'income' || item.kind === 'saveOut';
  const tone = item.kind === 'income' ? 'plus' : item.kind === 'expense' ? 'minus' : 'saved';
  row.append(el('span', 'activity-mark', { income: '↓', expense: '↑', saveIn: '→', saveOut: '←' }[item.kind]), text,
    el('strong', 'money-amount ' + tone, (plus ? '+' : '−') + lira(item.amount)),
    entry ? iconButton(TRASH_ICON, 'Kaydı sil: ' + name, () => removeMoney(entry), 'row-delete') : el('span', 'activity-space'));
  return row;
}
function moneyLedgerTab() {
  const wallets = state.money.wallets;
  const wallet = currentWallet();
  moneyWallet = wallet.id;
  const year = moneyMonth.getFullYear();
  const month = moneyMonth.getMonth();
  const from = localDate(new Date(year, month, 1, 12));
  const to = localDate(new Date(year, month + 1, 0, 12));
  // Cüzdan sekmeleri: geçiş, yeniden adlandırma, silme ve köşede sade bir "yeni cüzdan" düğmesi.
  const bar = el('div', 'wallet-bar');
  const tabs = el('div', 'calendar-modes wallet-tabs');
  tabs.setAttribute('role', 'tablist');
  tabs.setAttribute('aria-label', 'Cüzdanlar');
  for (const item of wallets) {
    const tab = button(item.title, () => { moneyWallet = item.id; render(); });
    tab.setAttribute('role', 'tab');
    tab.setAttribute('aria-pressed', String(item.id === wallet.id));
    tab.setAttribute('aria-selected', String(item.id === wallet.id));
    tabs.append(tab);
  }
  const tools = el('div', 'row wallet-tools');
  tools.append(button('Yeniden adlandır', () => editWallet(wallet), 'wallet-tool'));
  if (wallets.length > 1) tools.append(button('Cüzdanı sil', () => removeWallet(wallet), 'wallet-tool danger'));
  const add = button('+ Yeni cüzdan', () => wallets.length >= MONEY_WALLETS
    ? notify('En fazla ' + MONEY_WALLETS + ' cüzdan açabilirsin. Yenisi için önce birini sil.', 3200) : editWallet(), 'wallet-tool wallet-add');
  add.title = wallets.length + ' / ' + MONEY_WALLETS + ' cüzdan';
  tools.append(add);
  bar.append(tabs, tools);
  content.append(bar);
  const entries = wallet.entries.filter(row => row.date >= from && row.date <= to)
    .sort((a, b) => b.date.localeCompare(a.date));
  const income = entries.filter(row => row.type === 'income').reduce((sum, row) => sum + row.amount, 0);
  const expense = entries.filter(row => row.type === 'expense').reduce((sum, row) => sum + row.amount, 0);
  const controls = el('div', 'row spread calendar-controls');
  const move = delta => { moneyMonth = new Date(year, month + delta, 1, 12); render(); };
  controls.append(button('‹ Önceki', () => move(-1)), el('h2', 'money-month', moneyMonth.toLocaleDateString('tr-TR', { month: 'long', year: 'numeric' })),
    button('Sonraki ›', () => move(1)), button('Bu ay', () => { moneyMonth = new Date(); render(); }));
  // Birikime ayrılan para harcanmış sayılmaz ama cüzdanda da durmaz: kalandan düşer, ayrı bir kutuda görünür.
  const shared = state.money.shared || [];
  const saved = moneyView.savedBetween(state.money, wallet.id, from, to);
  const left = Math.round((income - expense - saved) * 100) / 100;
  const summary = el('div', 'stat-grid');
  for (const [label, value, tone] of [['Gelir', income, 'plus'], ['Gider', expense, 'minus'], ...(wallet.savings.length || shared.length || saved ? [['Birikime ayrılan', saved, 'saved']] : []), ['Kalan', left, left < 0 ? 'minus' : 'plus']]) {
    const tile = el('div', 'stat-tile ' + tone);
    tile.append(el('span', '', label), el('strong', '', lira(value)));
    summary.append(tile);
  }
  const top = card();
  top.append(controls, summary);
  content.append(top);
  const layout = el('div', 'columns money-layout');
  // Son hareketler: banka dökümü gibi, her işlem ayrı satırda, tarihi ve saatiyle. Yalnızca son N işlem tutulur.
  const limit = state.settings.moneyHistory || 15;
  const past = to < today();
  const moves = moneyView.activity(state.money, wallet.id, past ? to : undefined);
  const list = card(wallets.length > 1 ? wallet.title + ' · son hareketler' : 'Son hareketler');
  list.classList.add('activity-card');
  const rule = el('div', 'activity-rule');
  const keep = select('moneyHistory', limit, [15, 30, 50, 100, 250].map(count => [count, 'Son ' + count + ' işlem']));
  keep.setAttribute('aria-label', 'Tutulacak işlem sayısı');
  keep.title = 'Listede kaç işlem tutulsun?';
  keep.addEventListener('change', () => change('settingsSave', { moneyHistory: Number(keep.value) }).catch(showError));
  rule.append(el('p', 'muted', 'Burada son ' + limit + ' işlem tutulur. Yenisi gelince en eskisi listeden düşer; aylık toplamların değişmez.'
    + (past ? ' ' + moneyMonth.toLocaleDateString('tr-TR', { month: 'long', year: 'numeric' }) + ' sonuna kadar olanlar gösteriliyor.' : '')), keep);
  list.append(rule);
  if (!moves.length) list.append(el('p', 'muted', 'Henüz işlem yok. Yukarıdan gelir veya gider ekle.'));
  for (const item of moves.slice(0, limit)) list.append(activityRow(item));
  if (moves.length > limit) list.append(el('p', 'muted activity-more', 'Daha eski ' + (moves.length - limit) + ' işlem listeden düştü. Sayıyı artırırsan yeniden görünür.'));
  const side = el('div', 'stack');
  const breakdown = card('Giderler nereye gitti');
  const groups = Object.entries(entries.filter(row => row.type === 'expense').reduce((all, row) => {
    all[row.category] = (all[row.category] || 0) + row.amount;
    return all;
  }, {})).sort((a, b) => b[1] - a[1]);
  if (!groups.length) breakdown.append(el('p', 'muted', 'Gider ekledikçe kategori dökümü burada görünür.'));
  for (const [name, total] of groups) {
    const row = el('div', 'money-bar');
    const meter = el('progress');
    meter.max = expense;
    meter.value = total;
    const line = el('div', 'row spread');
    line.append(el('span', '', name), el('span', 'muted', lira(total) + ' · %' + Math.round(total / expense * 100)));
    row.append(line, meter);
    breakdown.append(row);
  }
  const savings = card('Birikim hedefleri');
  const goals = [...wallet.savings, ...shared];
  if (!goals.length) savings.append(el('p', 'muted', 'Bir hedef belirle ve biriktirdikçe ekle. Eklediğin para kalan parandan düşer.'));
  for (const saving of goals) {
    const common = shared.includes(saving);
    const row = el('div', 'money-saving');
    const meter = el('progress');
    meter.max = saving.target;
    meter.value = Math.min(saving.saved, saving.target);
    const line = el('div', 'row spread');
    const name = button(saving.title, () => editSaving(saving), 'task-title');
    name.title = 'Düzenlemek için tıkla';
    const tags = el('span', 'row');
    if (common) tags.append(el('span', 'badge shared-goal', 'Ortak'));
    tags.append(el('span', 'badge', '%' + Math.min(100, Math.round(saving.saved / saving.target * 100))));
    line.append(name, tags);
    const savingTools = el('div', 'row');
    savingTools.append(el('span', 'muted', lira(saving.saved) + ' / ' + lira(saving.target)), button('Ekle', () => moveSaving(saving, 1)), button('Çek', () => moveSaving(saving, -1)),
      iconButton(TRASH_ICON, 'Hedefi sil: ' + saving.title, () => removeSavingGoal(saving), 'row-delete'));
    row.append(line, meter, savingTools);
    if (common && wallets.length > 1) {
      const own = Math.round((saving.moves || []).filter(move => move.walletId === wallet.id).reduce((sum, move) => sum + move.amount, 0) * 100) / 100;
      row.append(el('small', 'muted', 'Bu cüzdandan: ' + lira(own)));
    }
    savings.append(row);
  }
  savings.append(button('+ Birikim hedefi', () => editSaving()));
  side.append(breakdown, savings);
  layout.append(list, side);
  content.append(layout);
}

// --- İstatistik ve haftalık özet
let statsWeek = 'thisWeek';
function barChart(title, rows, unit) {
  const box = card(title);
  const chart = el('div', 'bar-chart');
  const peak = Math.max(1, ...rows.map(row => row.value));
  for (const row of rows) {
    const column = el('div', 'bar-column' + (row.date === today() ? ' current' : ''));
    const bar = el('div', 'bar');
    bar.style.height = Math.max(row.value ? 6 : 2, Math.round(row.value / peak * 100)) + '%';
    column.title = formatDate(row.date, { day: 'numeric', month: 'long' }) + ' · ' + row.value + ' ' + unit;
    const track = el('div', 'bar-track');
    track.append(bar);
    column.append(el('span', 'bar-value', row.value || ''), track, el('span', 'bar-label', new Date(row.date + 'T12:00:00').getDate()));
    chart.append(column);
  }
  box.append(chart);
  return box;
}
views.set('stats', () => {
  const { days, totals } = state.insights;
  const week = state.insights[statsWeek];
  const other = state.insights[statsWeek === 'thisWeek' ? 'lastWeek' : 'thisWeek'];
  content.append(heading('İstatistik', 'Haftanın özeti ve son iki haftada neler yaptığın.'));
  const summary = card();
  summary.classList.add('week-summary');
  const head = el('div', 'row spread');
  const picker = el('div', 'calendar-modes');
  for (const [key, label] of [['thisWeek', 'Bu hafta'], ['lastWeek', 'Geçen hafta']]) {
    const choice = button(label, () => { statsWeek = key; render(); });
    choice.setAttribute('aria-pressed', String(statsWeek === key));
    picker.append(choice);
  }
  head.append(el('h2', 'week-title', 'Haftalık özet · ' + formatDate(week.from, { day: 'numeric', month: 'long' }) + ' – ' + formatDate(week.to, { day: 'numeric', month: 'long' })), picker);
  const grid = el('div', 'stat-grid');
  const compare = statsWeek === 'thisWeek' ? 'geçen hafta ' : 'bu hafta ';
  for (const [label, key, format] of [['Tamamlanan iş', 'done'], ['Pomodoro süresi', 'focus', value => value + ' dk'], ['Kelime çalışılan gün', 'studyDays', value => value + ' / 7'],
    ['Çözülen test', 'tests'], ['Biten hedef', 'goals'], ['Düzenlenen not', 'notes'], ['Rutin tutma oranı', 'routine', value => value === null ? '—' : '%' + value],
    ['Gelir', 'income', lira], ['Gider', 'expense', lira]]) {
    const show = format || String;
    const tile = el('div', 'stat-tile');
    tile.append(el('span', '', label), el('strong', '', show(week[key])), el('small', 'muted', compare + show(other[key])));
    grid.append(tile);
  }
  const best = [...days].sort((a, b) => b.done - a.done)[0];
  const remark = week.done || week.focus ? 'Bu hafta ' + week.done + ' iş bitirdin ve ' + week.focus + ' dakika Pomodoro yaptın.' +
    (week.done > other.done && statsWeek === 'thisWeek' ? ' Geçen haftayı geçtin.' : '') : 'Bu hafta için henüz kayıt yok. Küçük bir işle başla.';
  summary.append(head, el('p', 'week-remark', statsWeek === 'thisWeek' ? remark : 'Geçen hafta ' + week.done + ' iş bitirdin ve ' + week.focus + ' dakika Pomodoro yaptın.'), grid);
  content.append(summary);
  const charts = el('div', 'settings-layout');
  charts.append(barChart('Tamamlanan işler · son 14 gün', days.map(day => ({ date: day.date, value: day.done })), 'iş'),
    barChart('Pomodoro dakikaları · son 14 gün', days.map(day => ({ date: day.date, value: day.focus })), 'dakika'));
  content.append(charts);
  const all = card('Genel durum');
  const overall = el('div', 'stat-grid');
  for (const [label, value] of [['Toplam tamamlanan', totals.done], ['Bekleyen iş', totals.waiting], ['Not sayfası', totals.notes],
    ['Biten hedef', totals.goalsDone + ' / ' + (totals.goalsDone + totals.goalsOpen)], ['Ezberlenen kelime', totals.memorized], ['Kalıcı kelime', totals.permanent],
    ['Kelime serisi', totals.streak + ' gün'], ['Test başarısı', totals.testRate === null ? '—' : '%' + totals.testRate],
    ['Toplam Pomodoro', Math.floor(totals.focusMinutes / 60) + ' sa ' + totals.focusMinutes % 60 + ' dk'], ['En verimli gün', best?.done ? formatDate(best.date, { day: 'numeric', month: 'short' }) + ' · ' + best.done : '—']]) {
    const tile = el('div', 'stat-tile');
    tile.append(el('span', '', label), el('strong', '', String(value)));
    overall.append(tile);
  }
  all.append(overall);
  content.append(all);
});

// --- Tanıtım turu: ilk açılışta bir kez gösterilir, Kısayollar sayfasından yeniden başlatılabilir.
const tourSteps = [
  ['Pusula’ya hoş geldin', 'Kısa bir tur: yedi adımda nerede ne var. İstediğin an kapatabilirsin.', 'today'],
  ['Bugün ve sol menü', 'Günün görevleri, rutinlerin, yaklaşanlar ve günün sözü burada. Soldaki menüde grup başlığına tıklayınca grup kapanır; en üstteki düğme menüyü simge şeridine küçültür.', 'today'],
  ['Yapılacaklar ve Takvim', 'Yapılacakları sürükleyip sıralayabilir, takvimde bir güne bırakıp göreve çevirebilirsin. Görevlere alarm ekleyebilirsin.', 'calendar'],
  ['Notlar', 'Solda sayfa ağacın, sağda yazı sayfan. Boş satıra / yazınca başlık, liste, tablo gibi bloklar gelir; yazdıkların kendiliğinden kaydedilir ve sayfa geçmişinden eski haline dönebilirsin.', 'notes'],
  ['Rutin', 'Her gün yapmak istediklerini ekle: işaretle, say (su, adım, sayfa) ya da sınırla (kalori, ekran süresi). Seri ve aylık ısı haritası kendiliğinden oluşur; hazır şablonlardan seçebilirsin.', 'routines'],
  ['Finans, Pomodoro, İstatistik', 'Finans’ta gelir ve giderini cüzdanlara yaz, abonelik ve faturalarını takip et, varlıklarını gör. Pomodoro sayacıyla çalış, haftalık özetinde ne kadar yol aldığını gör.', 'money'],
  ['Şifreler ve güvenlik', 'Şifre kasası PIN’inle şifrelenir. Pusula 15, kasa 5 dakika dokunulmayınca kilitlenir; süreleri Ayarlar’dan değiştirebilirsin.', 'settings'],
  ['Hazırsın', 'Ctrl+Alt+Boşluk her yerden hızlı ekleme açar. Tüm kısayollar ve bu tur “Kısayollar” sayfasında.', 'today']
];
// Kapanma olayı gecikmeli gelir; tur bir sonraki adımı açtıysa sınıf kalmalı.
modal.addEventListener('close', () => { if (!modal.open) modal.classList.remove('tour'); });
function showTour(step = 0) {
  const [title, text, view] = tourSteps[step];
  if (active !== view) go(view);
  const body = openModal(title);
  modal.classList.add('tour');
  const dots = el('div', 'welcome-dots');
  tourSteps.forEach((_, index) => dots.append(el('span', index === step ? 'on' : index < step ? 'done' : '')));
  const row = el('div', 'row spread');
  const last = step === tourSteps.length - 1;
  const moves = el('div', 'row');
  if (step) moves.append(button('Geri', () => showTour(step - 1)));
  const closeTour = () => { modal.classList.remove('tour'); modal.close(); };
  moves.append(button(last ? 'Bitir' : 'İleri', () => last ? closeTour() : showTour(step + 1), 'primary'));
  row.append(last ? el('span') : button('Turu atla', closeTour), moves);
  body.append(el('p', 'tour-text', text), dots, row);
  if (!state.settings.tourSeen) api('settingsSave', { tourSeen: true }).then(sync).catch(() => {});
}
let tourTimer;
new MutationObserver(() => {
  clearTimeout(tourTimer);
  tourTimer = setTimeout(() => { if (state && !state.settings.tourSeen && !modal.open && !document.body.classList.contains('app-locked')) showTour(); }, 900);
}).observe(document.body, { attributes: true, attributeFilter: ['class'] });

// --- Yapay zekâ bağlantısı (MCP) ayar kartı
function mcpCard() {
  const box = preferenceCard('Yapay zekâ bağlantısı (MCP)', 'Açarsan Claude, Codex veya Gemini bu bilgisayarda Pusula’daki görevlerini, yapılacaklarını, notlarını, hedeflerini, rutinlerini ve finans kayıtlarını okuyabilir ve yenisini ekleyebilir. Şifre kasasına hiçbir zaman erişemez, hiçbir şeyi silemez. Yalnızca Pusula açık ve kilidi açıkken çalışır.',
    preference('mcp', 'Bağlantıyı aç'));
  box.append(el('p', 'muted', 'Dikkat: bağlı yapay zekânın okuduğu notlar ve görevler o hizmetin sunucularına gider.'));
  const details = el('div', 'stack mcp-details');
  box.append(details);
  if (state.settings.mcp) api('mcpInfo').then(info => {
    if (info.error || !info.running) return details.append(el('p', 'error', info.error || 'Bağlantı başlatılamadı.'));
    const header = 'Authorization: Bearer ' + info.token;
    const recipes = [
      ['Claude Code', 'claude mcp add --transport http pusula ' + info.url + ' --header "' + header + '"'],
      ['Gemini CLI', 'gemini mcp add --transport http --header "' + header + '" pusula ' + info.url],
      ['Codex (config.toml dosyasına ekle)', '[mcp_servers.pusula]\nurl = "' + info.url + '"\nhttp_headers = { Authorization = "Bearer ' + info.token + '" }']
    ];
    details.append(el('p', 'badge mcp-status', 'Çalışıyor · ' + info.url));
    for (const [name, command] of recipes) {
      const row = el('div', 'mcp-recipe');
      const head = el('div', 'row spread');
      head.append(el('strong', '', name), button('Kopyala', async () => { await api('copyText', command); notify(name + ' komutu kopyalandı.', 1600); }));
      row.append(head, el('pre', '', command));
      details.append(row);
    }
    details.append(button('Anahtarı yenile', () => confirmAction('Anahtarı yenile', 'Eski anahtarla kurulmuş bağlantılar çalışmaz olur; komutu yeniden girmen gerekir.',
      async () => { await api('mcpNewToken'); render(); })));
  }).catch(showError);
  return box;
}
