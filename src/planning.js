const { randomUUID } = require('node:crypto');
const { validDate } = require('./tasks');

function valuesFor(kind, input, old) {
  const date = input.date || '';
  if (kind === 'attendance') {
    const allowance = Number(input.allowance);
    if (input.allowance === '' || !Number.isSafeInteger(allowance) || allowance < 0 || allowance > 9999) {
      throw new Error('Devamsızlık hakkını 0 ile 9999 arasında bir tam sayı olarak gir.');
    }
    return { allowance, used: old?.used || 0 };
  }
  if (kind === 'countdowns') {
    const time = input.time || '00:00';
    if (!validDate(date) || !/^([01]\d|2[0-3]):[0-5]\d$/.test(time)) throw new Error('Geçerli bir tarih ve saat gir.');
    return { date, time };
  }
  if (kind === 'goals') {
    if (date && !validDate(date)) throw new Error('Geçerli bir hedef tarihi seç.');
    const target = input.target === '' || input.target == null ? 0 : Number(input.target);
    if (!Number.isFinite(target) || target < 0 || target > 1e12) throw new Error('Hedef sayısı sıfır veya daha büyük bir sayı olmalı.');
    const current = input.current === '' || input.current == null ? old?.current || 0 : Number(input.current);
    if (!Number.isFinite(current) || current < 0 || current > 1e12) throw new Error('Şu anki değer sıfır veya daha büyük bir sayı olmalı.');
    const previous = [...(old?.steps || [])];
    const steps = input.steps === undefined ? previous : String(input.steps).split('\n').map(line => line.trim().slice(0, 200))
      .filter(Boolean).slice(0, 50).map(title => {
        const index = previous.findIndex(step => step.title === title);
        const match = index < 0 ? undefined : previous.splice(index, 1)[0];
        return { id: match?.id || randomUUID(), title, done: match?.done || false };
      });
    return { date, detail: String(input.detail || '').trim().slice(0, 5000), done: old?.done || false,
      target, current, unit: String(input.unit ?? old?.unit ?? '').trim().slice(0, 30), steps };
  }
  throw new Error('Bölüm bulunamadı.');
}
function savePlan(data, kind, input) {
  const title = String(input.title ?? '').trim().slice(0, 180);
  if (!title) throw new Error('Bir başlık gir.');
  const list = data[kind] || [];
  const old = list.find(item => item.id === input.id);
  if (input.id && !old) throw new Error('Kayıt artık bulunamıyor.');
  const item = { id: old?.id || randomUUID(), title, ...valuesFor(kind, input, old) };
  if (old) Object.assign(old, item);
  else (data[kind] ||= []).push(item);
  return item;
}
function removePlan(data, kind, id) {
  data[kind] = (data[kind] || []).filter(item => item.id !== id);
}
function logAbsence(data, id, change) {
  const course = (data.attendance || []).find(item => item.id === id);
  if (course && [1, -1].includes(change)) course.used = Math.max(0, course.used + change);
}
function toggleGoal(data, id, now = Date.now()) {
  const goal = (data.goals || []).find(item => item.id === id);
  if (!goal) return;
  goal.done = !goal.done;
  if (goal.done) goal.completedAt = now;
  else delete goal.completedAt;
}
function goalProgress(data, { id, value }) {
  const goal = (data.goals || []).find(item => item.id === id);
  const number = Number(value);
  if (!goal || !Number.isFinite(number)) throw new Error('Geçerli bir sayı gir.');
  goal.current = Math.min(1e12, Math.max(0, Math.round(number * 100) / 100));
}
function goalStep(data, { id, stepId }) {
  const step = (data.goals || []).find(item => item.id === id)?.steps?.find(item => item.id === stepId);
  if (step) step.done = !step.done;
}
// Sayısal hedef varsa ona, yoksa alt adımlara göre 0-1 arası ilerleme. İkisi de yoksa null.
function goalRatio(goal) {
  if (goal.target > 0) return Math.min(1, (goal.current || 0) / goal.target);
  if (goal.steps?.length) return goal.steps.filter(step => step.done).length / goal.steps.length;
  return null;
}
module.exports = { savePlan, removePlan, logAbsence, toggleGoal, goalProgress, goalStep, goalRatio };
