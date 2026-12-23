'use strict';

function openSearch() {
  const body = openModal('Genel arama');
  const query = input('search', '', 'search');
  query.placeholder = 'Yapılacak, görev, not, rutin, hedef, ders, geri sayım veya kelime…';
  const results = el('div', 'stack search-results');
  results.setAttribute('aria-live', 'polite');
  results.append(el('p', 'muted', 'Aramak için yazmaya başla.'));
  let timer;
  let request = 0;
  async function draw() {
    const turn = ++request;
    const value = query.value;
    if (!value.trim()) {
      results.replaceChildren(el('p', 'muted', 'Aramak için yazmaya başla.'));
      return;
    }
    const found = await api('search', value);
    if (turn !== request || query.value !== value || !body.isConnected || !modal.open) return;
    results.replaceChildren();
    for (const [group, label] of [['todos', 'Yapılacaklar'], ['tasks', 'Takvim görevleri'], ['notes', 'Notlar'], ['goals', 'Hedefler'],
      ['routines', 'Rutinler'], ['attendance', 'Dersler'], ['countdowns', 'Geri sayımlar'], ['words', 'Kelimeler']]) {
      if (!found[group].length) continue;
      const list = el('section');
      list.append(el('h3', '', label));
      for (const item of found[group]) {
        const title = group === 'words' ? item.en + ' · ' + item.tr : item.title;
        list.append(button(title, async () => {
          modal.close();
          if (group === 'words') {
            await go(group);
            return showWord(item);
          }
          const record = state[group].find(row => row.id === item.id);
          if (!record) return notify('Öğe artık bulunamıyor.');
          if (group === 'tasks') return openCalendarTask(record);
          if (group === 'routines') {
            await go(group);
            return routineDetail(record);
          }
          if (['goals', 'attendance', 'countdowns'].includes(group)) {
            await go(group);
            return editPlan(group, record);
          }
          await go(group);
          if (group === 'todos') openTodoResult(record);
          else editNote(record);
        }, 'search-result'));
      }
      results.append(list);
    }
    if (!results.children.length) results.append(el('p', 'muted', 'Sonuç bulunamadı.'));
  }
  query.addEventListener('input', () => {
    clearTimeout(timer);
    timer = setTimeout(() => draw().catch(showError), 110);
  });
  body.append(field('Arama terimi', query), results);
  query.focus();
}
function showWord(word) {
  const body = openModal(word.en);
  body.append(el('p', 'word-meaning', word.tr));
  if (word.level) body.append(el('span', 'badge', word.level));
  if (word.example_en) body.append(el('p', 'example', word.example_en));
  if (word.example_tr) body.append(el('p', 'muted', word.example_tr));
  body.append(button('Kapat', () => modal.close()));
}
const searchButton = button('', openSearch, 'side-search');
searchButton.append(navIcon('M10.5 4a6.5 6.5 0 1 1 0 13 6.5 6.5 0 0 1 0-13Zm4.8 11.3L20 20'), el('span', 'search-label', 'Görev, not, kelime ara'), el('kbd', '', 'Ctrl F'));
searchButton.title = 'Genel arama';
searchButton.setAttribute('aria-label', 'Genel arama');
topActions.append(searchButton);

views.set('trash', () => {
  const rows = [...state.trash].sort((a, b) => b.deletedAt - a.deletedAt);
  const empty = button('Çöpü boşalt', () => confirmAction('Çöpü boşalt',
    'Çöp kutusundaki görevler ve notlar kalıcı olarak silinsin mi?', () => change('trashEmpty')), 'danger');
  empty.disabled = !rows.length;
  content.append(heading('Çöp Kutusu', 'Sildiğin yapılacakları, görevleri ve notları ' + state.settings.trashDays + ' gün içinde geri alabilirsin. Süreyi Ayarlar’dan değiştirebilirsin.', empty));
  const box = card();
  if (!rows.length) box.append(el('p', 'muted', 'Çöp kutusu boş.'));
  for (const row of rows) {
    const item = el('div', 'task spread');
    const text = el('div', 'task-body');
    const kind = { task: 'Görev', note: 'Not', todo: 'Yapılacak' };
    text.append(el('strong', '', row.item.title), el('small', '', kind[row.type] +
      ' · ' + new Date(row.expiresAt).toLocaleString('tr-TR', { dateStyle: 'short', timeStyle: 'short' }) + ' tarihinde silinecek'));
    item.append(text, button('Geri al', () => change('trashRestore', { type: row.type, id: row.item.id })));
    box.append(item);
  }
  content.append(box);
});
views.set('archive', () => {
  const rows = [...state.archive].sort((a, b) => b.completedAt - a.completedAt);
  const clear = button('Arşivi temizle', () => confirmAction('Arşivi temizle',
    'Tamamlanan ' + rows.length + ' kayıt kalıcı olarak silinsin mi? Bu işlem geri alınamaz.', () => change('archiveClear')), 'danger');
  clear.disabled = !rows.length;
  content.append(heading('Tamamlananlar', 'Bitirdiğin görevler ve yapılacaklar burada birikir. Sen temizleyene kadar silinmez.', clear));
  const box = card();
  if (!rows.length) box.append(el('p', 'muted', 'Henüz tamamlanan bir şey yok.'));
  let lastDay;
  for (const row of rows) {
    const day = localDate(new Date(row.completedAt));
    if (day !== lastDay) box.append(el('h3', 'archive-day', day === today() ? 'Bugün' : formatDate(day, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })));
    lastDay = day;
    const item = el('div', 'task spread');
    const text = el('div', 'task-body');
    text.append(el('strong', '', row.item.title), el('small', '', row.type === 'task'
      ? 'Görev · ' + formatDate(row.item.date, { day: 'numeric', month: 'short' }) : 'Yapılacak'));
    item.append(el('span', 'archive-mark', '✓'), text,
      button('Geri al', () => change('archiveRestore', { type: row.type, id: row.item.id })),
      button('Sil', () => change('archiveRemove', { type: row.type, id: row.item.id }), 'todo-group-control'));
    box.append(item);
  }
  content.append(box);
});
function todayOrderSettings() {
  const names = { routine: 'Rutin', word: 'Kelime kartı', upcoming: 'Önümüzdeki beş gün', countdown: 'Geri sayım' };
  const wrap = el('div', 'today-order');
  wrap.append(el('p', 'muted', 'Yan kartların sırası · sürükleyerek değiştir'));
  for (const key of state.settings.todayOrder) {
    const row = el('div', 'today-order-row');
    row.append(el('span', 'todo-handle', '⠿'), el('span', '', names[key]));
    sortable(row, key, 'todayOrder', (id, targetId, after) => {
      const order = state.settings.todayOrder.filter(item => item !== id);
      order.splice(order.indexOf(targetId) + (after ? 1 : 0), 0, id);
      return change('settingsSave', { todayOrder: order });
    });
    wrap.append(row);
  }
  return wrap;
}
function vaultPinSettings() {
  const box = card('PIN’i veya parolayı değiştir');
  box.classList.add('preference-card');
  const message = el('p', 'muted');
  box.append(message);
  api('vaultStatus').then(status => {
    if (!box.isConnected) return;
    if (!status.created) {
      message.textContent = 'PIN değiştirmek için önce Şifreler bölümünde kasayı oluştur.';
      box.append(button('Şifreler’e git', () => go('vault')));
      return;
    }
    message.textContent = 'Dört veya altı haneli bir PIN ya da en az sekiz karakterli bir parola seçebilirsin. Kasa yenisiyle yeniden şifrelenir ve kilitlenir.';
    const form = el('form');
    form.id = 'vault-pin-change';
    const feedback = el('p', 'error');
    feedback.hidden = true;
    feedback.setAttribute('role', 'alert');
    const submit = el('button', 'primary', 'PIN’i değiştir');
    submit.type = 'submit';
    form.append(pinField('currentPin', status.kind === 'phrase' ? 'Mevcut parola' : 'Mevcut PIN', status.kind), pinField('newPin', 'Yeni PIN veya parola', 'new'),
      pinField('confirmation', 'Yenisini tekrar gir', 'new'), submit, feedback);
    formSubmit(form, async values => {
      feedback.hidden = true;
      form.reset();
      try {
        await api('vaultChangePin', Object.fromEntries(values));
        notify('PIN değiştirildi. Kasayı yeni PIN ile açabilirsin.');
      } catch (error) {
        feedback.textContent = String(error.message).replace(/^Error invoking remote method '[^']+': Error: /, '');
        feedback.hidden = false;
      }
    });
    box.append(form);
  }).catch(showError);
  return box;
}
function profileSettings() {
  const box = card('Profil');
  box.classList.add('preference-card');
  const draft = { photo: undefined };
  const preview = el('div', 'profile-preview');
  const name = input('name', state.profile?.name || '');
  name.maxLength = 60;
  name.required = true;
  function drawPreview() {
    const photo = draft.photo === undefined ? state.profile?.photo : draft.photo;
    preview.replaceChildren(avatarNode({ name: name.value, photo }, 'avatar avatar-large'));
  }
  name.addEventListener('input', drawPreview);
  drawPreview();
  const form = el('form');
  const submit = el('button', 'primary', 'Profili kaydet');
  submit.type = 'submit';
  const row = el('div', 'row');
  row.append(submit, button('Fotoğraf seç', async () => {
    const chosen = await pickPhoto();
    if (chosen) { draft.photo = chosen; drawPreview(); }
  }), button('Fotoğrafı kaldır', () => { draft.photo = ''; drawPreview(); }));
  form.append(field('Ad soyad', name), row);
  formSubmit(form, async () => {
    await change('profileSave', { name: name.value, photo: draft.photo });
    notify('Profil kaydedildi.', 1300);
  });
  box.append(el('p', 'muted', 'Adın ve fotoğrafın yalnızca bu bilgisayarda saklanır.'), preview, form);
  return box;
}
function preference(key, label, options) {
  const control = options ? select(key, state.settings[key], options) : input(key, 'yes', 'checkbox');
  if (!options) control.checked = state.settings[key];
  const row = field(label, control);
  row.className = options ? 'preference-select' : 'check preference-toggle';
  control.addEventListener('change', () => {
    const value = options ? options.find(([key]) => String(key) === control.value)?.[0] : control.checked;
    change('settingsSave', { [key]: value }).catch(showError);
  });
  return row;
}
function preferenceCard(title, description, ...rows) {
  const box = card(title);
  box.classList.add('preference-card');
  const fields = el('div', 'fields');
  fields.append(...rows);
  box.append(el('p', 'muted', description), fields);
  return box;
}
views.set('settings', () => {
  content.append(heading('Ayarlar', 'Çalışma alanını, Bugün ekranını ve kelime kartlarını kişiselleştir.'));
  const layout = el('div', 'settings-layout');
  const appearance = preferenceCard('Görünüm', 'Renkleri, boşlukları ve geçişleri seç.',
    preference('theme', 'Tema', [['dark', 'Gece'], ['light', 'Gündüz']]),
    preference('accent', 'Vurgu rengi', [['gold', 'Altın'], ['emerald', 'Zümrüt'], ['ocean', 'Okyanus'], ['berry', 'Böğürtlen'], ['iris', 'İris']]),
    preference('density', 'Görünüm yoğunluğu', [['comfortable', 'Ferah'], ['compact', 'Kompakt']]),
    preference('fontSize', 'Yazı boyutu', [['normal', 'Normal'], ['large', 'Büyük']]),
    preference('reduceMotion', 'Animasyonları azalt'));
  const dashboard = preferenceCard('Bugün ekranı', 'Görmek istediğin kartları ve günlük cümleyi seç.',
    preference('showQuote', 'Günün cümlesi'), preference('showWord', 'Kelime kartı'),
    preference('showUpcoming', 'Önümüzdeki beş gün'), preference('showCountdown', 'Geri sayım'),
    preference('showDone', 'Tamamlanan görevleri göster'), preference('showRoutine', 'Rutin kartı'),
    preference('showPayments', 'Yaklaşan ödeme uyarısı'));
  dashboard.append(todayOrderSettings());
  const cleanup = preferenceCard('Çöp kutusu ve tamamlananlar', 'Sildiklerin çöp kutusunda bekler. Tamamladıkların ayrı bir arşivde, sen temizleyene kadar durur.',
    preference('trashDays', 'Çöp kutusunu boşaltma süresi', [[1, '1 gün sonra'], [7, '7 gün sonra'], [30, '30 gün sonra']]));
  cleanup.append(button('Tamamlananlar’ı aç', () => go('archive')));
  const finance = preferenceCard('Finans', 'Hesap defterindeki “Son hareketler” listesinde kaç işlem tutulacağını seç. Listeden düşen işlemler aylık toplamları değiştirmez.',
    preference('moneyHistory', 'Tutulacak son işlem sayısı', [[15, 'Son 15 işlem'], [30, 'Son 30 işlem'], [50, 'Son 50 işlem'], [100, 'Son 100 işlem'], [250, 'Son 250 işlem']]));
  const learning = preferenceCard('Kelime çalışması', 'Günde kaç kart çalışacağını seç. Ezberlediğin kelimeler aralıklarla yeniden sorulur.',
    preference('wordDailyGoal', 'Günlük kelime hedefi', [[5, '5 kart'], [10, '10 kart'], [15, '15 kart'], [20, '20 kart']]),
    preference('wordRecall', 'Önce hatırla · Türkçe anlamı gizle'));
  const startup = preferenceCard('Başlangıç ve pencere', 'Pusula’nın nasıl açılıp kapanacağını seç.',
    preference('launchAtLogin', 'Bilgisayar açılınca otomatik başlat'),
    preference('closeToTray', 'Pencere kapanınca tepside çalışmaya devam et'),
    preference('quickAdd', 'Hızlı ekleme kısayolu · Ctrl+Alt+Boşluk'),
    preference('startPage', 'Açılış sayfası', [['today', 'Bugün'], ['todos', 'Yapılacaklar'], ['calendar', 'Takvim'], ['routines', 'Rutin'], ['notes', 'Notlar'], ['goals', 'Hedefler'], ['money', 'Finans']]));
  const sound = createAlarmSound();
  const calendar = preferenceCard('Takvim ve alarm', 'Hatırlatma saatini ve alarm sesini ayarla. Alarm yalnızca Pusula açıkken veya tepsideyken çalar.',
    preference('weekStart', 'Haftanın ilk günü', [[1, 'Pazartesi'], [0, 'Pazar']]),
    preference('calendarView', 'Takvim görünümü', [['month', 'Ay'], ['week', 'Hafta'], ['day', 'Gün']]),
    preference('defaultReminderTime', 'Saatsiz görevin hatırlatma saati', [['07:00', '07.00'], ['08:00', '08.00'], ['09:00', '09.00'], ['10:00', '10.00'], ['12:00', '12.00']]),
    preference('alarmSound', 'Alarm sesi', [['chime', 'Çan'], ['soft', 'Yumuşak'], ['pulse', 'Keskin']]),
    preference('alarmVolume', 'Alarm ses düzeyi', [[30, 'Kısık'], [60, 'Orta'], [100, 'Yüksek']]));
  calendar.append(button('Alarm sesini dinle', () => sound.start(state.settings.alarmSound, state.settings.alarmVolume, 2600)));
  const security = preferenceCard('Güvenlik', 'Hiçbir şeye dokunmadığında Pusula’nın ve şifre kasasının ne zaman kilitleneceğini seç.',
    preference('appLockMinutes', 'Pusula’yı kilitle', [[5, '5 dakika sonra'], [15, '15 dakika sonra'], [30, '30 dakika sonra'], [60, '1 saat sonra'], [0, 'Süreyle kilitleme']]),
    preference('vaultLockMinutes', 'Şifre kasasını kilitle', [[1, '1 dakika sonra'], [2, '2 dakika sonra'], [5, '5 dakika sonra'], [10, '10 dakika sonra'], [15, '15 dakika sonra']]));
  const backup = card('Yedekler');
  backup.classList.add('preference-card');
  const status = el('p', 'muted', 'Henüz yedek alınmadı.');
  const folder = el('p', 'muted backup-folder');
  const resetFolder = button('Varsayılan klasöre dön', async () => { if (await api('backupFolder', true)) { notify('Yedekler yeniden Belgeler’deki klasöre alınacak.'); render(); } });
  resetFolder.hidden = true;
  backup.append(status, folder, el('p', 'muted', 'Pusula çalışırken günde bir yedek alır ve en yeni 14 yedeği saklar.'));
  api('backupStatus').then(info => {
    if (info.date) status.textContent = 'Son yedek · ' + formatDate(info.date);
    folder.textContent = 'Klasör · ' + info.folder;
    resetFolder.hidden = !info.custom;
  }).catch(showError);
  const row = el('div', 'row');
  row.append(button('Şimdi yedekle', async () => {
    const date = await api('backupNow');
    status.textContent = 'Son yedek · ' + formatDate(date);
    notify('Yedek oluşturuldu.');
  }, 'primary'), button('Yedekten geri yükle', () => confirmAction('Yedekten geri yükle',
    'Seçtiğin yedek, mevcut yapılacakların, görevlerin, notların, kelime ilerlemenin ve şifre kasanın yerine geçecek.', async () => {
      if (!await api('backupRestore')) return;
      resetNotesView();
      await sync();
      render();
      notify('Yedek geri yüklendi.');
    })));
  const more = el('div', 'row');
  more.append(button('Yedek klasörünü değiştir', async () => {
    if (await api('backupFolder')) { notify('Yedek klasörü değişti. Yeni yedekler oraya alınacak.'); render(); }
  }), resetFolder, button('Tek dosyaya aktar', async () => {
    if (await api('backupExport')) notify('Veriler tek dosyaya aktarıldı. Şifre kasası dosyada şifreli durur.');
  }), button('Dosyadan içe aktar', () => confirmAction('Dosyadan içe aktar',
    'Seçtiğin dosya, mevcut yapılacakların, görevlerin, notların, kelime ilerlemenin ve şifre kasanın yerine geçecek.', async () => {
      if (!await api('backupImport')) return;
      resetNotesView();
      await sync();
      render();
      notify('Dosyadaki veriler yüklendi.');
    })));
  backup.append(row, more);
  const left = el('div', 'stack');
  left.append(profileSettings(), appearance, learning, startup, security, vaultPinSettings());
  const right = el('div', 'stack');
  right.append(dashboard, calendar, finance, cleanup, backup);
  right.append(mcpCard());
  layout.append(left, right);
  content.append(layout);
});
views.set('shortcuts', () => {
  content.append(heading('Kısayollar', 'Pusula’da klavyeyle hızlıca işlem yap.'));
  const box = card();
  const custom = card('Değiştirebileceğin kısayollar');
  custom.append(el('p', 'muted', 'Bir kısayolu değiştirmek için “Değiştir”e bas, sonra yeni tuşlara bas.'));
  for (const [key, description] of shortcutActions) {
    const row = el('div', 'task spread');
    const tools = el('div', 'row');
    tools.append(button('Değiştir', () => captureShortcut(key, description)));
    if (state.settings.shortcuts[key] !== shortcutDefaults[key]) tools.append(button('Varsayılan', () => change('settingsSave', { shortcuts: { [key]: null } })));
    const text = el('div', 'row shortcut-row');
    text.append(el('kbd', 'badge', state.settings.shortcuts[key]), el('span', '', description));
    row.append(text, tools);
    custom.append(row);
  }
  content.append(custom);
  box.append(el('h2', '', 'Sabit kısayollar'));
  const definitions = [
    ['Ctrl+Alt+Boşluk', 'Hızlı ekleme penceresini aç (Pusula arkadayken de çalışır)'], ['Ctrl+S', 'Açık not sayfasını kaydet'],
    ...sections.slice(0, 9).map(([, label], index) => ['Ctrl+' + (index + 1), label + ' bölümüne git']),
    ['Esc', 'Açık iletişim kutusunu veya hatırlatma penceresini kapat.']
  ];
  for (const [shortcut, description] of definitions) {
    const row = el('div', 'task row shortcut-row');
    row.append(el('kbd', 'badge', shortcut), el('span', '', description));
    box.append(row);
  }
  content.append(box);
  const tour = card('Tanıtım turu');
  tour.append(el('p', 'muted', 'Pusula’nın bölümlerini kısaca yeniden gör.'), button('Turu başlat', () => showTour()));
  content.append(tour);
});
const shortcutDefaults = { newTodo: 'Ctrl+N', newNote: 'Ctrl+Shift+N', search: 'Ctrl+F', focus: 'Ctrl+Shift+O', money: 'Ctrl+Shift+G', stats: 'Ctrl+Shift+E', routines: 'Ctrl+Shift+U' };
const shortcutActions = [['newTodo', 'Yapılacaklar’a git ve yeni madde yaz'], ['newNote', 'Yeni not sayfası aç'], ['search', 'Genel aramayı aç'],
  ['focus', 'Pomodoro’yu aç'], ['money', 'Finans’ı aç'], ['stats', 'İstatistik’i aç'], ['routines', 'Rutin’i aç']];
const shortcutRun = { newTodo: () => focusNewTodo(), newNote: () => editNote(), search: () => openSearch(), focus: () => go('focus'), money: () => go('money'), stats: () => go('stats'), routines: () => go('routines') };
// Basılan tuşları "Ctrl+Shift+N" biçimine çevirir. Klavye düzeninden etkilenmemek için tuşun yerine bakılır.
function shortcutOf(event) {
  const match = /^(?:Key([A-Z])|Digit(\d)|(F\d{1,2}))$/.exec(event.code);
  if (!match || event.metaKey) return '';
  return (event.ctrlKey ? 'Ctrl+' : '') + (event.altKey ? 'Alt+' : '') + (event.shiftKey ? 'Shift+' : '') + (match[1] || match[2] || match[3]);
}
function captureShortcut(key, description) {
  const body = openModal('Kısayolu değiştir');
  const shown = el('p', 'shortcut-capture', 'Yeni tuşlara bas…');
  const feedback = el('p', 'error');
  body.append(el('p', 'muted', description), shown, feedback, button('Vazgeç', () => modal.close()));
  const listen = async event => {
    if (event.key === 'Escape') return;
    event.preventDefault();
    event.stopPropagation();
    const combo = shortcutOf(event);
    if (!combo) return;
    shown.textContent = combo;
    try {
      await api('settingsSave', { shortcuts: { [key]: combo } });
      modal.close();
      await sync();
      render();
      notify('Kısayol ' + combo + ' oldu.', 1800);
    } catch (error) {
      feedback.textContent = String(error.message).replace(/^Error invoking remote method '[^']+': Error: /, '');
    }
  };
  modal.addEventListener('keydown', listen, true);
  modal.addEventListener('close', () => modal.removeEventListener('keydown', listen, true), { once: true });
}
document.addEventListener('keydown', event => {
  if (event.isComposing || document.body.classList.contains('app-locked') || modal.open) return;
  let action;
  const combo = shortcutOf(event);
  const custom = combo && state && Object.keys(shortcutRun).find(key => state.settings.shortcuts[key] === combo);
  if (custom) action = shortcutRun[custom];
  else if (/^Ctrl\+[1-9]$/.test(combo)) action = () => go(sections[Number(combo.at(-1)) - 1][0]);
  if (!action) return;
  event.preventDefault();
  Promise.resolve().then(action).catch(showError);
});
