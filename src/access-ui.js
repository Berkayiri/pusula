'use strict';

const access = $('#access');
const lockAlarm = createAlarmSound();
let accessRequest = 0;
let entered = false;
let pendingAlarm;

const accessError = error => String(error?.message || error).replace(/^Error invoking remote method '[^']+': Error: /, '');

function enterApp() {
  pendingAlarm = undefined;
  lockAlarm.stop();
  document.body.classList.remove('app-locked');
  access.hidden = true;
  access.replaceChildren();
  if (!entered) {
    entered = true;
    active = state.settings.startPage;
  }
  if (active === 'test') return openQuiz();
  render();
}
function alarmBanner() {
  const banner = el('div', 'access-alarm');
  banner.setAttribute('role', 'alert');
  const copy = el('div');
  copy.append(el('strong', '', pendingAlarm.late ? 'Alarmı kaçırdın!' : 'Alarm çalıyor'),
    el('span', '', 'Görevi görmek için PIN’ini gir.'));
  banner.append(copy);
  if (lockAlarm.ringing) banner.append(button('Sustur', () => { lockAlarm.stop(); drawAlarm(); }));
  return banner;
}
function drawAlarm() {
  access.querySelector('.access-alarm')?.remove();
  if (pendingAlarm) access.querySelector('.access-panel')?.prepend(alarmBanner());
}
function logoMark(className = 'access-logo') {
  const logo = el('img', className);
  logo.src = 'icon.png';
  logo.alt = '';
  return logo;
}
function showWelcome(request, fresh) {
  const draft = { first: '', last: '', photo: '', pin: '', confirmation: '' };
  const steps = fresh ? ['hello', 'you', 'pin'] : ['hello', 'you'];
  let step = 0;
  async function finish(feedback) {
    try {
      if (fresh) await api('appAuthUnlock', { pin: draft.pin, confirmation: draft.confirmation });
      await api('profileSave', { name: [draft.first, draft.last].join(' '), photo: draft.photo });
      await sync();
      if (request !== accessRequest) return;
      enterApp();
      notify('Hoş geldin, ' + draft.first.trim() + '.', 2600);
    } catch (error) { feedback.textContent = accessError(error); }
  }
  function draw() {
    const panel = card();
    panel.classList.add('access-panel', 'welcome-panel');
    const dots = el('div', 'welcome-dots');
    steps.forEach((_, index) => dots.append(el('span', index === step ? 'on' : index < step ? 'done' : '')));
    const form = el('form');
    const feedback = el('p', 'error access-feedback');
    feedback.setAttribute('role', 'status');
    const actions = el('div', 'row welcome-actions');
    const next = el('button', 'primary', step === 0 ? 'Başlayalım' : step === steps.length - 1 ? 'Pusula’yı aç' : 'Devam');
    next.type = 'submit';
    if (step) actions.append(button('Geri', () => { step--; draw(); }));
    actions.append(next);
    const kind = steps[step];
    if (kind === 'hello') {
      const title = el('h1', '', fresh ? 'Pusula’ya hoş geldin' : 'Pusula yenilendi');
      title.id = 'access-title';
      panel.append(logoMark('access-logo welcome-logo'), el('p', 'heading-kicker', 'Kişisel çalışma alanın'), title,
        el('p', 'muted welcome-lead', fresh
          ? 'Günün, hedeflerin, notların ve şifrelerin tek bir yerde. Tamamen çevrimdışı, tamamen senin.'
          : 'Görevlerin, notların ve şifrelerin olduğu gibi duruyor. Yeni görünüme geçmeden önce kendini tanıt.'));
      const features = el('ul', 'welcome-features');
      for (const [name, text] of [
        ['Planla', 'Görevler, takvim, alarmlar ve hedefler tek ekranda.'],
        ['Öğren ve yaz', 'İç içe not sayfaları, kelime kartları ve testler.'],
        ['Sadece senin', 'Veriler bu bilgisayarda kalır, şifrelerin PIN ile korunur.']
      ]) {
        const item = el('li');
        item.append(el('strong', '', name), el('span', 'muted', text));
        features.append(item);
      }
      panel.append(features);
    } else if (kind === 'you') {
      const title = el('h1', '', 'Seni tanıyalım');
      title.id = 'access-title';
      const photo = button('', async () => {
        const chosen = await pickPhoto();
        if (!chosen) return;
        draft.photo = chosen;
        draw();
      }, 'welcome-photo');
      photo.append(avatarNode({ name: [draft.first, draft.last].join(' '), photo: draft.photo }, 'avatar avatar-large'),
        el('span', '', draft.photo ? 'Fotoğrafı değiştir' : 'Fotoğraf ekle · isteğe bağlı'));
      const first = input('first', draft.first);
      first.required = true;
      first.maxLength = 30;
      first.placeholder = 'Adın';
      const last = input('last', draft.last);
      last.maxLength = 30;
      last.placeholder = 'Soyadın';
      first.addEventListener('input', () => { draft.first = first.value; });
      last.addEventListener('input', () => { draft.last = last.value; });
      const names = el('div', 'field-row');
      names.append(field('Ad', first), field('Soyad', last));
      panel.append(title, el('p', 'muted welcome-lead', 'Pusula seni adınla karşılar. Bu bilgiler yalnızca bu bilgisayarda kalır.'), photo);
      form.append(names);
      setTimeout(() => first.focus());
    } else {
      const title = el('h1', '', 'Bir PIN belirle');
      title.id = 'access-title';
      panel.append(title, el('p', 'muted welcome-lead',
        'Dört veya altı haneli bir PIN ya da en az sekiz karakterli bir parola seç. Hem Pusula’yı hem şifre kasasını açar. Unutursan kasadaki şifreler kurtarılamaz.'));
      form.append(pinField('pin', 'PIN veya parola', 'new'), pinField('confirmation', 'Tekrar gir', 'new'));
      setTimeout(() => form.querySelector('input').focus());
    }
    form.append(feedback, actions);
    formSubmit(form, async values => {
      if (kind === 'pin') Object.assign(draft, { pin: values.get('pin'), confirmation: values.get('confirmation') });
      if (step < steps.length - 1) { step++; return draw(); }
      await finish(feedback);
    });
    panel.append(form, dots);
    access.replaceChildren(panel);
    if (kind === 'hello') next.focus();
  }
  draw();
}
async function showAccess() {
  const request = ++accessRequest;
  document.body.classList.add('app-locked');
  access.hidden = false;
  if (modal.open) modal.close();
  modal.replaceChildren();
  content.replaceChildren();
  $('#toast').hidden = true;
  clearTimeout(toastTimer);
  state = undefined;
  const { created, lockedUntil, kind, theme, accent } = await api('appAuthStatus');
  if (request !== accessRequest) return;
  Object.assign(document.documentElement.dataset, { theme, accent });
  document.body.dataset.ready = 'true';
  if (!created) return showWelcome(request, true);
  const panel = card();
  panel.classList.add('access-panel');
  const title = el('h1', '', 'Pusula’nın kilidini aç');
  title.id = 'access-title';
  const form = el('form');
  form.append(pinField('pin', pinLabels[kind], kind));
  const submit = el('button', 'primary', 'Kilidi aç');
  submit.type = 'submit';
  const feedback = el('p', 'error access-feedback');
  feedback.setAttribute('role', 'status');
  form.append(submit, feedback);
  formSubmit(form, async values => {
    form.reset();
    feedback.textContent = '';
    try {
      await api('appAuthUnlock', Object.fromEntries(values));
      await sync();
      if (request !== accessRequest) return;
      if (state.profile) enterApp();
      else {
        lockAlarm.stop();
        showWelcome(request, false);
      }
    } catch (error) {
      if (request !== accessRequest) return;
      feedback.textContent = accessError(error);
      form.querySelector('input').focus();
    }
  });
  if (lockedUntil > Date.now()) feedback.textContent = 'Çok fazla yanlış deneme. Kilit süresinin dolmasını bekle.';
  panel.append(logoMark(), title, el('p', 'muted', 'Devam etmek için PIN’ini gir.'), form);
  access.replaceChildren(panel);
  drawAlarm();
  form.querySelector('input').focus();
}
window.pusula.onAlarm(alarm => {
  if (!document.body.classList.contains('app-locked')) return;
  pendingAlarm = alarm;
  lockAlarm.start(alarm.sound, alarm.volume);
  drawAlarm();
});
window.pusula.onAppLock(() => showAccess().catch(showError));
window.addEventListener('DOMContentLoaded', () => showAccess().catch(showError));
