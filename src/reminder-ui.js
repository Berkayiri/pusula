'use strict';
const api = window.pusula.invoke;
const root = document.querySelector('#reminder');
const sound = createAlarmSound();

function element(tag, value, className) {
  const node = document.createElement(tag);
  node.textContent = value;
  if (className) node.className = className;
  return node;
}
function errorMessage(error) {
  root.append(element('p', 'İşlem tamamlanamadı. ' + (error?.message || ''), 'error'));
}
async function render() {
  const state = await api('reminderState');
  const { tasks, missed, late } = state;
  Object.assign(document.documentElement.dataset, { theme: state.theme, accent: state.accent });
  if (state.alarm) sound.start(state.sound, state.volume);
  const hasAlarm = tasks.some(task => task.alarm);
  const title = late ? 'Alarmı kaçırdın!' : hasAlarm ? 'Alarm' : missed ? 'Kaçırılan hatırlatıcılar' : 'Görev hatırlatıcısı';
  document.body.classList.toggle('alarm-late', Boolean(late));
  document.body.classList.toggle('alarm-ringing', sound.ringing);
  const header = element('div', '', 'row spread');
  header.append(element('h2', title));
  if (sound.ringing) {
    const mute = element('button', 'Sustur');
    mute.onclick = () => { sound.stop(); document.body.classList.remove('alarm-ringing'); mute.remove(); };
    header.append(mute);
  }
  root.replaceChildren(header);
  if (late) root.append(element('p', 'Bu alarmın saati sen yokken geçti.', 'muted'));
  for (const task of tasks) {
    const card = element('section', '', 'card');
    const row = element('div', '', 'row');
    const due = new Date(task.snoozedUntil || new Date(task.date + 'T' + (task.time || state.fallback)));
    card.append(element('h3', task.title), element('p', due.toLocaleString('tr-TR', { dateStyle: 'long', timeStyle: 'short' }), 'muted'), row);
    for (const [action, label] of [
      ['complete', 'Tamamlandı'], ['ten', '10 dk ertele'], ['hour', '1 saat ertele'], ['tomorrow', 'Yarına ertele']
    ]) {
      const button = element('button', label, action === 'complete' ? 'primary' : '');
      button.onclick = async () => {
        sound.stop();
        for (const control of row.children) control.disabled = true;
        try {
          const remaining = await api('reminderAction', { id: task.id, action });
          if (remaining) await render();
          else await api('reminderClose');
        } catch (error) {
          for (const control of row.children) control.disabled = false;
          errorMessage(error);
        }
      };
      row.append(button);
    }
    root.append(card);
  }
}
window.pusula.onRefresh(() => render().catch(errorMessage));
document.addEventListener('keydown', event => {
  if (event.key === 'Escape') api('reminderClose').catch(errorMessage);
});
render().catch(errorMessage);
