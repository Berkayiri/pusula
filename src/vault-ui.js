'use strict';
let vaultRender = 0;
let vaultActivityAt = 0;
let vaultGroupFilter = '*';
const vaultGroupKey = name => String(name || '').trim().normalize('NFC').toLocaleLowerCase('tr-TR');
const vaultGroupOption = name => name ? 'group:' + vaultGroupKey(name) : '';

const pinLabels = { pin4: 'Dört haneli PIN', pin6: 'Altı haneli PIN', phrase: 'Parola' };
// kind: 'pin4' | 'pin6' | 'phrase' (mevcut kilit) veya 'new' (yeni belirlenirken üçü de kabul edilir).
function pinField(name, title, kind = 'pin4') {
  const pin = input(name, '', 'password');
  if (kind === 'pin4' || kind === 'pin6') {
    pin.inputMode = 'numeric';
    pin.pattern = kind === 'pin4' ? '[0-9]{4}' : '[0-9]{6}';
    pin.maxLength = kind === 'pin4' ? 4 : 6;
  } else {
    pin.maxLength = 64;
    if (kind === 'new') {
      pin.pattern = '[0-9]{4}|[0-9]{6}|(?=.*[^0-9]).{8,64}';
      pin.title = 'Dört veya altı haneli PIN ya da en az sekiz karakterli parola';
    }
  }
  pin.required = true;
  pin.autocomplete = 'off';
  return field(title, pin);
}
function editSecret(record = {}, groups = []) {
  const body = openModal(record.id ? 'Kasa kaydını düzenle' : 'Yeni kasa kaydı');
  const form = el('form');
  const title = input('title', record.title);
  title.required = true;
  title.maxLength = 200;
  const username = input('username', record.username);
  const url = input('url', record.url);
  url.placeholder = 'Örnek: ornek.com';
  url.maxLength = 500;
  const group = input('group', record.group);
  group.placeholder = 'Örnek: İş, alışveriş';
  group.maxLength = 80;
  group.setAttribute('list', 'vault-group-suggestions');
  const suggestions = el('datalist');
  suggestions.id = 'vault-group-suggestions';
  for (const name of groups) {
    const option = el('option');
    option.value = name;
    suggestions.append(option);
  }
  const password = input('password', '', 'password');
  password.required = !record.id;
  password.autocomplete = 'off';
  const tools = el('div', 'row vault-generate');
  tools.append(button('Güçlü şifre üret', () => {
    const letters = 'abcdefghijkmnopqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789!@#$%&*-_+=?';
    const random = crypto.getRandomValues(new Uint32Array(20));
    password.value = [...random].map(number => letters[number % letters.length]).join('');
    password.type = 'text';
    password.select();
  }), button('Göster / gizle', () => { password.type = password.type === 'password' ? 'text' : 'password'; }));
  const note = el('textarea');
  note.name = 'note';
  note.value = record.note || '';
  note.rows = 3;
  form.append(field('Uygulama veya site', title), field('Adres (isteğe bağlı)', url), field('Kullanıcı adı', username),
    field(record.id ? 'Yeni şifre (aynı kalacaksa boş bırak)' : 'Şifre', password),
    tools, field('Grup (isteğe bağlı)', group), suggestions, field('Not', note));
  saveButtons(form);
  if (record.id) form.append(button('Kaydı sil', () => confirmAction('Kasa kaydını sil',
    'Bu kayıt kalıcı olarak silinsin mi?', () => change('vaultDelete', record.id)), 'danger'));
  formSubmit(form, async values => {
    await change('vaultSave', { ...Object.fromEntries(values), id: record.id });
    modal.close();
  });
  body.append(form);
  title.focus();
}
function secretRow(record, groups) {
  const box = el('article', 'vault-row');
  const identity = el('div', 'vault-identity');
  const title = el('strong', '', record.title);
  title.title = record.title;
  identity.append(title);
  const days = record.updatedAt ? Math.floor((Date.now() - record.updatedAt) / 86400000) : null;
  const details = [record.username, record.url, days === null ? '' : days === 0 ? 'Şifre bugün değişti' : 'Şifre ' + days + ' gün önce değişti'].filter(Boolean);
  if (details.length) {
    const line = el('small', 'muted', details.join(' · '));
    line.title = details.join(' · ');
    identity.append(line);
  }
  const row = el('div', 'row vault-actions');
  const password = el('code', 'secret-value', '••••••••');
  let showing = false;
  const reveal = button('Göster', async () => {
    reveal.disabled = true;
    try {
      const value = showing ? '••••••••' : await api('vaultReveal', record.id);
      if (!box.isConnected) return;
      showing = !showing;
      password.textContent = value;
      reveal.textContent = showing ? 'Gizle' : 'Göster';
    } finally { reveal.disabled = false; }
  });
  row.append(reveal, button('Kopyala', async () => { await api('vaultCopy', record.id); notify('Şifre kopyalandı. 30 saniye sonra panodan silinir.'); }),
    button('Düzenle', () => editSecret(record, groups)));
  const marks = el('span', 'vault-marks');
  marks.append(el('span', 'badge vault-group', record.group || 'Grupsuz'));
  if (record.weak) marks.append(el('span', 'badge urgent', 'Zayıf'));
  if (record.reused) marks.append(el('span', 'badge urgent', 'Tekrar kullanılmış'));
  box.append(identity, marks, password, row);
  box.title = 'Sıralamak için sürükle';
  sortable(box, record.id, 'vault', (id, targetId, after) => change('vaultMove', { id, targetId, after }));
  return box;
}
async function renderVault(container, request) {
  const status = await api('vaultStatus');
  if (request !== vaultRender || active !== 'vault' || !container.isConnected) return;
  if (status.unlocked) {
    const records = await api('vaultList');
    if (request !== vaultRender || active !== 'vault' || !container.isConnected) return;
    const groups = new Map();
    for (const record of records) if (record.group) groups.set(vaultGroupOption(record.group), record.group);
    const names = [...groups.values()].sort((a, b) => a.localeCompare(b, 'tr'));
    if (vaultGroupFilter !== '*' && vaultGroupFilter !== '' && !groups.has(vaultGroupFilter)) vaultGroupFilter = '*';
    const controls = el('div', 'row');
    controls.append(button('+ Yeni kayıt', () => editSecret({}, names), 'primary'), button('Kasayı kilitle', () => api('vaultLock')));
    container.append(controls);
    if (!records.length) {
      container.append(el('p', 'muted', 'Kasada kayıt yok.'));
      return;
    }
    const list = card();
    list.classList.add('vault-list');
    const filters = el('div', 'field-row vault-filters');
    const search = input('vaultSearch', '', 'search');
    search.placeholder = 'Site, kullanıcı adı veya grup';
    const filter = select('vaultGroup', vaultGroupFilter, [['*', 'Tüm gruplar'], ['', 'Grupsuz'],
      ...names.map(name => [vaultGroupOption(name), name])]);
    filters.append(field('Kasada ara', search), field('Grup', filter));
    const entries = el('div');
    function draw() {
      const query = vaultGroupKey(search.value);
      const filtered = records.filter(record => (vaultGroupFilter === '*' || vaultGroupOption(record.group) === vaultGroupFilter) &&
        [record.title, record.username, record.group, record.url].some(value => vaultGroupKey(value).includes(query)));
      entries.replaceChildren(...filtered.map(record => secretRow(record, names)));
      if (!filtered.length) entries.append(el('p', 'muted', 'Eşleşen kayıt bulunamadı.'));
    }
    search.addEventListener('input', draw);
    filter.addEventListener('change', () => { vaultGroupFilter = filter.value; draw(); });
    list.append(filters, entries);
    container.append(list);
    draw();
    search.focus();
    return;
  }
  const box = card(status.created ? 'Kasa kilitli' : 'PIN belirle');
  if (!status.created) box.append(el('p', 'error', 'PIN’ini unutursan kasadaki veriler kurtarılamaz.'));
  const form = el('form');
  form.append(status.created ? pinField('pin', pinLabels[status.kind], status.kind) : pinField('pin', 'PIN veya parola', 'new'));
  if (!status.created) form.append(pinField('confirmation', 'Tekrar gir', 'new'));
  const feedback = el('p', 'error');
  const submit = el('button', 'primary', status.created ? 'Kasayı aç' : 'PIN’i kaydet');
  submit.type = 'submit';
  form.append(submit, feedback);
  function showLockout(until) {
    const seconds = Math.ceil((until - Date.now()) / 1000);
    if (seconds <= 0 || !container.isConnected) return;
    submit.disabled = true;
    feedback.textContent = 'Yeniden denemek için ' + seconds + ' saniye bekle.';
    setTimeout(() => {
      if (!container.isConnected) return;
      if (Date.now() >= until) { submit.disabled = false; feedback.textContent = ''; }
      else showLockout(until);
    }, Math.min(1000, Math.max(1, until - Date.now())));
  }
  formSubmit(form, async values => {
    const pin = values.get('pin');
    const confirmation = values.get('confirmation');
    form.reset();
    try {
      if (status.created) await api('vaultUnlock', pin);
      else await api('vaultSetup', { pin, confirmation });
      if (active === 'vault') render();
      else await api('vaultLock');
    } catch (error) {
      feedback.textContent = String(error.message).replace(/^Error invoking remote method '[^']+': Error: /, '');
      const status = await api('vaultStatus');
      if (status.lockedUntil > Date.now()) setTimeout(() => showLockout(status.lockedUntil), 0);
    }
  });
  box.append(form);
  container.append(box);
  form.querySelector('input').focus();
  showLockout(status.lockedUntil);
}
views.set('vault', () => {
  content.append(heading('Şifreler', 'PIN ile korunan yerel şifre kasası.'));
  const container = el('div', 'stack');
  content.append(container);
  renderVault(container, ++vaultRender).catch(showError);
});
window.pusula.onVaultLock(() => {
  if (active !== 'vault') return;
  if (modal.open) { modal.close(); modal.replaceChildren(); }
  render();
});
// Şifreler açıkken hiçbir kutu seçili değilse yazılan ilk tuş doğrudan PIN veya arama kutusuna gider.
document.addEventListener('keydown', event => {
  if (active !== 'vault' || modal.open || event.ctrlKey || event.altKey || event.metaKey || event.key.length !== 1) return;
  if (document.body.classList.contains('app-locked')) return;
  if (document.activeElement?.matches('input, textarea, select, [contenteditable="true"]')) return;
  content.querySelector('input[type=password], input[type=search]')?.focus();
});
function noteVaultActivity(event) {
  if (!event.isTrusted || active !== 'vault' || Date.now() - vaultActivityAt < 750) return;
  vaultActivityAt = Date.now();
  api('vaultTouch').catch(showError);
}
for (const event of ['keydown', 'pointerdown', 'wheel']) document.addEventListener(event, noteVaultActivity);
