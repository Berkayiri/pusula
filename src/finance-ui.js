'use strict';
// Finans sayfası: hesap defteri (cüzdanlar), düzenli ödemeler (abonelik ve faturalar) ve varlık defteri.
let moneyTab = 'ledger';
const RECURRING_KINDS = { subscription: ['Abonelik', '🔁'], bill: ['Fatura', '🧾'], income: ['Düzenli gelir', '💰'] };
const RECURRING_PERIODS = [['weekly', 'Haftalık'], ['monthly', 'Aylık'], ['quarterly', '3 ayda bir'], ['yearly', 'Yıllık']];
const RECURRING_IDEAS = [['Netflix', 'subscription'], ['Spotify', 'subscription'], ['YouTube Premium', 'subscription'], ['iCloud', 'subscription'], ['Spor salonu', 'subscription'],
  ['Elektrik', 'bill'], ['Su', 'bill'], ['Doğalgaz', 'bill'], ['İnternet', 'bill'], ['Telefon', 'bill'], ['Kira', 'bill'], ['Aidat', 'bill']];
const ASSET_LABELS = { cash: ['Nakit', '💵'], bank: ['Banka hesabı', '🏦'], gold: ['Altın', '🥇'], fx: ['Döviz', '💱'], stock: ['Hisse', '📈'], fund: ['Fon', '🧺'],
  crypto: ['Kripto', '🪙'], property: ['Ev, araç', '🏠'], other: ['Diğer', '📦'], debt: ['Borç', '📉'] };
const dayGap = date => Math.round((new Date(date + 'T12:00:00') - new Date(today() + 'T12:00:00')) / 86400000);
function dueText(date) {
  const gap = dayGap(date);
  if (gap < 0) return -gap + ' gün gecikti';
  if (gap === 0) return 'Bugün';
  if (gap === 1) return 'Yarın';
  if (gap <= 14) return gap + ' gün sonra';
  return formatDate(date, { day: 'numeric', month: 'short', year: date.slice(0, 4) === today().slice(0, 4) ? undefined : 'numeric' });
}
const dueTone = date => { const gap = dayGap(date); return gap < 0 ? 'late' : gap <= 3 ? 'soon' : ''; };
// Vadesi yaklaşan (üç gün içinde) ya da geçmiş ödemeler: Bugün ekranı ve menü rozeti için.
const duePayments = (within = 3) => state.money.recurring.filter(item => item.kind !== 'income' && dayGap(item.next) <= within)
  .sort((a, b) => a.next.localeCompare(b.next));

// --- Düzenli ödemeler
function editRecurring(item = {}) {
  const body = openModal(item.id ? 'Düzenli ödemeyi düzenle' : 'Yeni düzenli ödeme');
  const form = el('form');
  const kind = select('kind', item.kind || 'subscription', Object.entries(RECURRING_KINDS).map(([key, [name]]) => [key, name]));
  const title = input('title', item.title || '');
  Object.assign(title, { required: true, maxLength: 60, placeholder: 'Örnek: Netflix, Elektrik, Kira' });
  title.setAttribute('list', 'recurring-ideas');
  const ideas = el('datalist');
  ideas.id = 'recurring-ideas';
  ideas.append(...RECURRING_IDEAS.map(([name]) => { const option = el('option'); option.value = name; return option; }));
  const amount = input('amount', item.amount || '', 'number');
  Object.assign(amount, { min: 0.01, step: 'any', required: true });
  const amountLabel = field('Tutar (TL)', amount);
  const period = select('period', item.period || 'monthly', RECURRING_PERIODS);
  const next = input('next', item.next || today(), 'date');
  next.required = true;
  const category = input('category', item.category || '');
  Object.assign(category, { maxLength: 40, placeholder: 'Boş bırakırsan türüne göre yazılır' });
  const note = input('note', item.note || '');
  note.maxLength = 200;
  const hint = el('p', 'muted');
  function drawKind() {
    amountLabel.firstChild.textContent = kind.value === 'bill' ? 'Tahmini tutar (TL)' : 'Tutar (TL)';
    hint.textContent = kind.value === 'bill' ? 'Faturanın tutarı her ay değişebilir; öderken gerçek tutarı sorarım.'
      : kind.value === 'income' ? 'Maaş, burs, kira geliri gibi düzenli gelen para. “Geldi” deyince gelir olarak yazılır.'
        : 'Vadesi gelince “Ödendi” dediğinde seçtiğin cüzdana gider olarak yazılır.';
  }
  kind.addEventListener('change', drawKind);
  const first = el('div', 'field-row');
  first.append(field('Tür', kind), field('Ad', title));
  const second = el('div', 'field-row');
  second.append(amountLabel, field('Ne sıklıkla', period));
  const third = el('div', 'field-row');
  third.append(field('Sıradaki tarih', next), field('Kategori', category));
  form.append(first, second, third, ideas);
  if (state.money.wallets.length > 1) form.append(field('Hangi cüzdandan', select('walletId', item.walletId || state.money.wallets[0].id, state.money.wallets.map(wallet => [wallet.id, wallet.title]))));
  form.append(field('Not (isteğe bağlı)', note), hint);
  saveButtons(form);
  if (item.id) {
    const extra = el('div', 'row');
    extra.append(button('Bu dönemi atla', async () => { await change('recurringPay', { id: item.id, skip: true }); modal.close(); notify('Sıradaki tarihe geçildi; kayıt yazılmadı.', 2200); }),
      button('Sil', () => removeRecurring(item), 'danger'));
    form.append(extra);
  }
  formSubmit(form, async values => {
    await change('recurringSave', { ...Object.fromEntries(values), id: item.id });
    modal.close();
  });
  body.append(form);
  drawKind();
  if (!item.title) title.focus();
  else amount.focus();
}
function removeRecurring(item) {
  confirmAction('Düzenli ödemeyi sil', '“' + item.title + '” listeden silinsin mi? Daha önce cüzdana yazılmış kayıtlar durur.', async () => {
    await change('recurringRemove', item.id);
    notify('Silindi.', 1500);
  });
}
// Vadeyi kapatır. Faturada gerçek tutar sorulur; abonelikte tek tıkla yazılır.
function payRecurring(item) {
  const income = item.kind === 'income';
  const finish = async amount => {
    await change('recurringPay', { id: item.id, amount });
    notify('“' + item.title + '” ' + (income ? 'gelir' : 'gider') + ' olarak yazıldı.', 2200);
  };
  if (item.kind !== 'bill') return finish(undefined);
  const body = openModal(item.title + ' faturası');
  const form = el('form');
  const amount = input('amount', item.amount, 'number');
  Object.assign(amount, { min: 0.01, step: 'any', required: true });
  form.append(el('p', 'muted', 'Bu dönemin gerçek tutarını yaz. Gider olarak cüzdana eklenir ve sıradaki tarihe geçilir.'), field('Ödenen tutar (TL)', amount));
  saveButtons(form, 'Ödendi');
  formSubmit(form, async () => { await finish(amount.value); modal.close(); });
  body.append(form);
  amount.focus();
  amount.select();
}
function recurringRow(item) {
  const [kindName, icon] = RECURRING_KINDS[item.kind] || RECURRING_KINDS.subscription;
  const row = el('div', 'task spread money-row recurring-row');
  const text = el('div', 'task-body');
  const title = button(item.title, () => editRecurring(item), 'task-title');
  title.title = 'Düzenlemek için tıkla';
  const wallet = state.money.wallets.length > 1 ? (state.money.wallets.find(row => row.id === item.walletId) || state.money.wallets[0]).title : '';
  // Kategori türün adıyla aynıysa (varsayılan) ikinci kez yazılmaz.
  text.append(title, el('small', '', [kindName, RECURRING_PERIODS.find(([key]) => key === item.period)?.[1], item.category === kindName ? '' : item.category, wallet, item.note].filter(Boolean).join(' · ')));
  const due = el('span', 'badge due ' + dueTone(item.next), dueText(item.next));
  due.title = formatDate(item.next, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
  const lead = el('span', 'recurring-icon', icon);
  lead.setAttribute('aria-hidden', 'true');
  row.append(lead, text, due, el('strong', 'money-amount ' + (item.kind === 'income' ? 'plus' : 'minus'), (item.kind === 'bill' ? '≈ ' : '') + lira(item.amount)),
    button(item.kind === 'income' ? 'Geldi' : 'Ödendi', () => payRecurring(item), 'recurring-pay'));
  return row;
}
function moneyRecurringTab() {
  const items = [...state.money.recurring].sort((a, b) => a.next.localeCompare(b.next));
  const costs = items.filter(item => item.kind !== 'income');
  const monthly = costs.reduce((sum, item) => sum + item.monthly, 0);
  const monthEnd = localDate(new Date(new Date().getFullYear(), new Date().getMonth() + 1, 0, 12));
  const left = costs.filter(item => item.next <= monthEnd).reduce((sum, item) => sum + item.amount, 0);
  const income = items.filter(item => item.kind === 'income').reduce((sum, item) => sum + item.monthly, 0);
  const tiles = el('div', 'stat-grid');
  for (const [label, value, hint, tone] of [['Aylık sabit gider', lira(Math.round(monthly * 100) / 100), costs.length + ' ödeme', 'minus'],
    ['Yıllık karşılığı', lira(Math.round(monthly * 12 * 100) / 100), 'bir yılda toplam', ''], ['Bu ay kalan', lira(left), 'ay sonuna kadar ödenecek', ''],
    ['Düzenli gelir', lira(Math.round(income * 100) / 100), 'aylık', 'plus']]) {
    const tile = el('div', 'stat-tile ' + tone);
    tile.append(el('span', '', label), el('strong', '', value), el('small', 'muted', hint));
    tiles.append(tile);
  }
  content.append(tiles);
  if (!items.length) {
    const empty = card('Abonelik ve faturalarını ekle');
    empty.classList.add('recurring-empty');
    empty.append(el('p', 'muted', 'Her ay, her yıl ya da her hafta tekrar eden ödemelerini bir kez yaz. Pusula sıradaki tarihi takip eder, yaklaşınca Bugün ekranında hatırlatır; “Ödendi” dediğinde cüzdanına gider olarak yazar.'));
    const ideas = el('div', 'row recurring-ideas');
    for (const [name, kind] of RECURRING_IDEAS) ideas.append(button('+ ' + name, () => editRecurring({ title: name, kind }), 'chip-button'));
    empty.append(ideas);
    content.append(empty);
    return;
  }
  const groups = [['Geciken ve yaklaşan', items.filter(item => dayGap(item.next) <= 7)], ['Sonraki ödemeler', items.filter(item => dayGap(item.next) > 7)]];
  for (const [title, rows] of groups) {
    if (!rows.length) continue;
    const box = card(title);
    for (const item of rows) box.append(recurringRow(item));
    content.append(box);
  }
  const top = costs.length > 1 ? card('En çok tutanlar · aylık karşılık') : null;
  if (top) {
    for (const item of [...costs].sort((a, b) => b.monthly - a.monthly).slice(0, 6)) {
      const row = el('div', 'money-bar');
      const meter = el('progress');
      meter.max = monthly;
      meter.value = item.monthly;
      const line = el('div', 'row spread');
      line.append(el('span', '', item.title), el('span', 'muted', lira(item.monthly) + ' · %' + Math.round(item.monthly / monthly * 100)));
      row.append(line, meter);
      top.append(row);
    }
    content.append(top);
  }
}

// --- Varlık defteri
function editAsset(asset = {}) {
  const body = openModal(asset.id ? 'Varlığı güncelle' : 'Yeni varlık');
  const form = el('form');
  const type = select('type', asset.type || 'cash', Object.entries(ASSET_LABELS).map(([key, [name]]) => [key, name]));
  const title = input('title', asset.title || '');
  Object.assign(title, { required: true, maxLength: 60, placeholder: 'Örnek: Gram altın, Dolar, Vadesiz hesap' });
  const quantity = input('quantity', asset.quantity ?? 1, 'number');
  Object.assign(quantity, { min: 0.000001, step: 'any', required: true });
  const unit = input('unit', asset.unit || '');
  Object.assign(unit, { maxLength: 8, placeholder: 'gr, USD, adet' });
  const price = input('price', asset.price ?? '', 'number');
  Object.assign(price, { min: 0, step: 'any', required: true });
  const priceLabel = field('Birim değeri (TL)', price);
  const amounts = el('div', 'field-row');
  const quantityLabel = field('Miktar', quantity);
  const unitLabel = field('Birim', unit);
  amounts.append(quantityLabel, unitLabel, priceLabel);
  const total = el('p', 'asset-total');
  const note = input('note', asset.note || '');
  note.maxLength = 200;
  // Nakit, banka ve borçta miktar gerekmez; doğrudan toplam tutar yazılır.
  const plain = () => ['cash', 'bank', 'debt', 'property', 'other'].includes(type.value) && Number(quantity.value || 1) === 1;
  function draw() {
    const simple = ['cash', 'bank', 'debt'].includes(type.value);
    quantityLabel.hidden = unitLabel.hidden = simple;
    if (simple) { quantity.value = 1; unit.value = ''; }
    priceLabel.firstChild.textContent = simple || plain() ? (type.value === 'debt' ? 'Kalan borç (TL)' : 'Değeri (TL)') : 'Birim değeri (TL)';
    const value = (Number(quantity.value) || 0) * (Number(price.value) || 0);
    total.textContent = price.value ? 'Toplam: ' + lira(Math.round(value * 100) / 100) + (type.value === 'debt' ? ' · net varlığından düşülür' : '') : 'Değerleri elle girersin; Pusula internete bağlanmaz ve fiyat çekmez.';
  }
  for (const control of [type, quantity, price]) control.addEventListener('input', draw);
  const first = el('div', 'field-row');
  first.append(field('Tür', type), field('Ad', title));
  form.append(first, amounts, total, field('Not (isteğe bağlı)', note));
  saveButtons(form);
  if (asset.id) form.append(button('Varlığı sil', () => removeAsset(asset), 'danger'));
  formSubmit(form, async values => {
    await change('assetSave', { ...Object.fromEntries(values), id: asset.id });
    modal.close();
  });
  body.append(form);
  draw();
  if (asset.id) { price.focus(); price.select(); } else title.focus();
}
function removeAsset(asset) {
  confirmAction('Varlığı sil', '“' + asset.title + '” (' + lira(asset.value) + ') defterden silinsin mi?', async () => {
    await change('assetRemove', asset.id);
    notify('Silindi.', 1500);
  });
}
// Toplam değerin seyri: basit bir çizgi grafik.
function worthChart(points) {
  const box = card('Net varlığın seyri');
  if (points.length < 2) {
    box.append(el('p', 'muted', 'Değerleri güncelledikçe burada bir çizgi oluşur. Her güncelleme o günün değeri olarak saklanır.'));
    return box;
  }
  const ns = 'http://www.w3.org/2000/svg';
  const width = 600, height = 180, pad = 10;
  const values = points.map(point => point.value);
  const low = Math.min(...values), high = Math.max(...values);
  const span = high - low || 1;
  const x = index => pad + index * (width - pad * 2) / (points.length - 1);
  const y = value => height - pad - (value - low) / span * (height - pad * 2);
  const svg = document.createElementNS(ns, 'svg');
  svg.setAttribute('viewBox', '0 0 ' + width + ' ' + height);
  svg.setAttribute('class', 'worth-chart');
  svg.setAttribute('role', 'img');
  svg.setAttribute('aria-label', 'Net varlık: ' + lira(values[0]) + ' → ' + lira(values.at(-1)));
  const line = points.map((point, index) => x(index).toFixed(1) + ',' + y(point.value).toFixed(1)).join(' ');
  const area = document.createElementNS(ns, 'polygon');
  area.setAttribute('points', pad + ',' + (height - pad) + ' ' + line + ' ' + (width - pad) + ',' + (height - pad));
  area.setAttribute('class', 'worth-area');
  const path = document.createElementNS(ns, 'polyline');
  path.setAttribute('points', line);
  path.setAttribute('class', 'worth-line');
  svg.append(area, path);
  points.forEach((point, index) => {
    const dot = document.createElementNS(ns, 'circle');
    dot.setAttribute('cx', x(index).toFixed(1));
    dot.setAttribute('cy', y(point.value).toFixed(1));
    dot.setAttribute('r', index === points.length - 1 ? 4.5 : 3);
    dot.setAttribute('class', 'worth-dot');
    const tip = document.createElementNS(ns, 'title');
    tip.textContent = formatDate(point.date, { day: 'numeric', month: 'long', year: 'numeric' }) + ' · ' + lira(point.value);
    dot.append(tip);
    svg.append(dot);
  });
  const ends = el('div', 'row spread worth-ends');
  ends.append(el('span', 'muted', formatDate(points[0].date, { day: 'numeric', month: 'short', year: 'numeric' }) + ' · ' + lira(values[0])),
    el('span', 'muted', formatDate(points.at(-1).date, { day: 'numeric', month: 'short', year: 'numeric' }) + ' · ' + lira(values.at(-1))));
  box.append(svg, ends);
  return box;
}
function moneyAssetsTab() {
  const { assets, worth } = state.money;
  if (!assets.length) {
    const empty = card('Varlık defterini başlat');
    empty.classList.add('recurring-empty');
    empty.append(el('p', 'muted', 'Nakit, banka hesabı, altın, döviz, hisse ya da borç: neyin varsa bugünkü değeriyle yaz. Pusula hepsini toplar, net varlığını ve zaman içindeki seyrini gösterir. Değerleri sen girersin; Pusula internete bağlanmaz.'));
    const ideas = el('div', 'row recurring-ideas');
    for (const [key, [name, icon]] of Object.entries(ASSET_LABELS)) ideas.append(button(icon + ' ' + name, () => editAsset({ type: key }), 'chip-button'));
    empty.append(ideas);
    content.append(empty);
    return;
  }
  const previous = worth.history.at(-2);
  const delta = previous ? Math.round((worth.net - previous.value) * 100) / 100 : 0;
  const hero = el('section', 'card worth-hero');
  const main = el('div');
  main.append(el('span', 'heading-kicker', 'Net varlık'), el('strong', 'worth-net' + (worth.net < 0 ? ' minus' : ''), lira(worth.net)),
    el('p', 'muted', previous ? (delta >= 0 ? '▲ ' : '▼ ') + lira(Math.abs(delta)) + ' · ' + formatDate(previous.date, { day: 'numeric', month: 'long' }) + ' tarihinden beri' : 'Değerleri güncelledikçe değişimi burada görürsün.'));
  const parts = el('div', 'stat-grid');
  for (const [label, value, tone] of [['Varlıklar', worth.assets, 'plus'], ['Borçlar', worth.debts, worth.debts ? 'minus' : '']]) {
    const tile = el('div', 'stat-tile ' + tone);
    tile.append(el('span', '', label), el('strong', '', lira(value)));
    parts.append(tile);
  }
  hero.append(main, parts);
  content.append(hero);
  // Dağılım: türlere göre yatay şerit.
  const owned = assets.filter(asset => asset.type !== 'debt' && asset.value > 0);
  const byType = Object.entries(owned.reduce((all, asset) => { all[asset.type] = (all[asset.type] || 0) + asset.value; return all; }, {})).sort((a, b) => b[1] - a[1]);
  const layout = el('div', 'columns money-layout');
  const list = card('Varlıkların');
  for (const asset of [...assets].sort((a, b) => Number(a.type === 'debt') - Number(b.type === 'debt') || b.value - a.value)) {
    const [name, icon] = ASSET_LABELS[asset.type] || ASSET_LABELS.other;
    const row = el('div', 'task spread money-row');
    const text = el('div', 'task-body');
    const title = button(asset.title, () => editAsset(asset), 'task-title');
    title.title = 'Değeri güncellemek için tıkla';
    const amount = asset.quantity !== 1 ? routineNumber(asset.quantity) + (asset.unit ? ' ' + asset.unit : '') + ' × ' + lira(asset.price) : '';
    const updated = asset.history?.at(-1)?.date;
    text.append(title, el('small', '', [name, amount, updated ? 'güncelleme ' + formatDate(updated, { day: 'numeric', month: 'short' }) : '', asset.note].filter(Boolean).join(' · ')));
    const lead = el('span', 'recurring-icon', icon);
    lead.setAttribute('aria-hidden', 'true');
    row.append(lead, text, el('strong', 'money-amount ' + (asset.type === 'debt' ? 'minus' : ''), (asset.type === 'debt' ? '−' : '') + lira(asset.value)),
      iconButton(TRASH_ICON, 'Sil: ' + asset.title, () => removeAsset(asset), 'row-delete'));
    list.append(row);
  }
  list.append(button('+ Varlık ya da borç ekle', () => editAsset()));
  const side = el('div', 'stack');
  const spread = card('Dağılım');
  if (!byType.length) spread.append(el('p', 'muted', 'Değeri olan bir varlık eklediğinde dağılım burada görünür.'));
  else {
    const bar = el('div', 'worth-bar');
    const legend = el('div', 'worth-legend');
    byType.forEach(([key, value], index) => {
      const part = el('i');
      part.dataset.tone = index % 6;
      part.style.setProperty('--share', String(value / worth.assets));
      part.title = ASSET_LABELS[key][0] + ' · ' + lira(value);
      bar.append(part);
      const item = el('div', 'row spread');
      const name = el('span', 'worth-key', ASSET_LABELS[key][1] + ' ' + ASSET_LABELS[key][0]);
      name.dataset.tone = index % 6;
      item.append(name, el('span', 'muted', lira(value) + ' · %' + Math.round(value / worth.assets * 100)));
      legend.append(item);
    });
    spread.append(bar, legend);
  }
  side.append(spread, worthChart(worth.history));
  layout.append(list, side);
  content.append(layout);
}

views.set('money', () => {
  const actions = el('div', 'row');
  if (moneyTab === 'recurring') actions.append(button('+ Düzenli ödeme', () => editRecurring(), 'primary'));
  else if (moneyTab === 'assets') actions.append(button('+ Varlık', () => editAsset(), 'primary'));
  else actions.append(button('+ Gelir', () => editMoney({}, 'income')), button('+ Gider', () => editMoney({}, 'expense'), 'primary'));
  content.append(heading('Finans', 'Gelir ve giderin, abonelik ve faturaların, birikim ve varlıkların tek yerde.', actions));
  const due = duePayments(0).length;
  const tabs = el('div', 'calendar-modes finance-tabs');
  tabs.setAttribute('role', 'tablist');
  for (const [key, name] of [['ledger', 'Hesap defteri'], ['recurring', 'Abonelik ve faturalar'], ['assets', 'Varlıklar']]) {
    const tab = button(name, () => { moneyTab = key; render(); });
    tab.setAttribute('role', 'tab');
    tab.setAttribute('aria-pressed', String(moneyTab === key));
    tab.setAttribute('aria-selected', String(moneyTab === key));
    if (key === 'recurring' && due) tab.append(el('span', 'tab-count', String(due)));
    tabs.append(tab);
  }
  content.append(tabs);
  if (moneyTab === 'recurring') moneyRecurringTab();
  else if (moneyTab === 'assets') moneyAssetsTab();
  else moneyLedgerTab();
});

// Bugün ekranı için: yaklaşan ödemeleri tek satırda hatırlatır.
function paymentsNotice() {
  const due = duePayments();
  if (!due.length || !state.settings.showPayments) return null;
  const late = due.filter(item => dayGap(item.next) < 0).length;
  const box = el('div', 'today-notice' + (late ? ' late' : ''));
  const text = el('div');
  text.append(el('strong', '', late ? late + ' ödemenin vadesi geçti' : due.length === 1 ? 'Yaklaşan bir ödemen var' : due.length + ' ödeme yaklaşıyor'),
    el('span', 'muted', due.slice(0, 3).map(item => item.title + ' · ' + dueText(item.next).toLocaleLowerCase('tr-TR')).join('   ') + (due.length > 3 ? '   +' + (due.length - 3) : '')));
  const icon = el('span', 'today-notice-icon', '💳');
  icon.setAttribute('aria-hidden', 'true');
  box.append(icon, text, button('Finans’ı aç', () => { moneyTab = 'recurring'; go('money'); }));
  return box;
}
