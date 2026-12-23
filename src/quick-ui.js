'use strict';
// Hızlı ekleme penceresi: Pusula kilitliyken de yalnızca ekleme yapabilir, hiçbir veriyi okuyamaz.
const quickForm = document.querySelector('#quick');
const quickHint = document.querySelector('.quick-hint');
window.pusula.invoke('quickInfo').then(({ theme, accent }) => Object.assign(document.documentElement.dataset, { theme, accent })).catch(() => {});
quickForm.addEventListener('submit', async event => {
  event.preventDefault();
  const values = new FormData(quickForm);
  try {
    await window.pusula.invoke('quickAdd', { text: values.get('text'), kind: values.get('kind') });
    window.pusula.invoke('quickClose');
  } catch (error) {
    quickHint.textContent = String(error.message).replace(/^Error invoking remote method '[^']+': Error: /, '');
  }
});
document.addEventListener('keydown', event => { if (event.key === 'Escape') window.pusula.invoke('quickClose'); });
quickForm.elements.text.focus();
