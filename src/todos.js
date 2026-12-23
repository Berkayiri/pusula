const { randomUUID } = require('node:crypto');
const { validDate, saveTask } = require('./tasks');

function undated(task) {
  return task.date == null || (typeof task.date === 'string' && !task.date.trim());
}
function migrateUndatedTasks(data) {
  const tasks = data.tasks.filter(undated);
  const trashed = (data.trash || []).filter(row => row.type === 'task' && undated(row.item));
  if (!tasks.length && !trashed.length) return false;
  if (tasks.length) {
    (data.todos ||= []).push(...tasks);
    data.tasks = data.tasks.filter(task => !undated(task));
  }
  for (const row of trashed) row.type = 'todo';
  return true;
}
function validGroup(data, groupId) {
  if (!groupId) return '';
  if (!(data.todoGroups || []).some(group => group.id === groupId)) throw new Error('Yapılacak grubu artık bulunamıyor.');
  return groupId;
}
function cleanSteps(steps, previous = []) {
  return steps.slice(0, 50).map(step => {
    const title = String(step?.title ?? '').trim().slice(0, 200);
    const old = previous.find(item => item.id === step.id);
    return title && { id: old?.id || randomUUID(), title, done: Boolean(step.done ?? old?.done) };
  }).filter(Boolean);
}
// Yalnızca gönderilen alanlar değişir; başlık her zaman gerekir.
function saveTodo(data, { id, title, groupId, priority, due, steps }) {
  title = String(title ?? '').trim().slice(0, 200);
  if (!title) throw new Error('Bir yapılacak yaz.');
  if (due && !validDate(due)) throw new Error('Geçerli bir son tarih seç.');
  const list = data.todos ||= [];
  let item = list.find(todo => todo.id === id);
  if (id && !item) throw new Error('Yapılacak artık listede yok.');
  if (!item) list.push(item = { id: randomUUID(), title, groupId: validGroup(data, groupId) });
  item.title = title;
  if (priority !== undefined) item.priority = ['urgent', 'normal', 'low'].includes(priority) ? priority : 'normal';
  if (due !== undefined) item.due = due || '';
  if (Array.isArray(steps)) item.steps = cleanSteps(steps, item.steps);
  return item;
}
function toggleStep(data, { id, stepId }) {
  const step = (data.todos || []).find(todo => todo.id === id)?.steps?.find(item => item.id === stepId);
  if (step) step.done = !step.done;
}
// Yapılacağı takvimde bir güne bırakınca o günün görevine dönüşür.
function scheduleTodo(data, { id, date }) {
  const list = data.todos || [];
  const index = list.findIndex(todo => todo.id === id);
  if (index < 0) throw new Error('Yapılacak artık listede yok.');
  const todo = list[index];
  const description = (todo.steps || []).map(step => (step.done ? '✓ ' : '• ') + step.title).join('\n');
  const task = saveTask(data, { title: todo.title, date, priority: todo.priority, description });
  list.splice(index, 1);
  return task;
}
function moveTodo(data, { id, targetId, after }) {
  const list = data.todos || [];
  const source = list.findIndex(todo => todo.id === id);
  const destination = list.find(todo => todo.id === targetId);
  if (source < 0 || id === targetId || !destination || (destination.groupId || '') !== (list[source].groupId || '')) return;
  const [item] = list.splice(source, 1);
  const target = list.findIndex(todo => todo.id === targetId);
  list.splice(target + (after ? 1 : 0), 0, item);
}
function saveGroup(data, { id, title }) {
  title = String(title ?? '').trim().slice(0, 80);
  if (!title) throw new Error('Grup adı gerekli.');
  const groups = data.todoGroups ||= [];
  const group = groups.find(item => item.id === id);
  if (id && !group) throw new Error('Grup artık bulunamıyor.');
  if (group) { group.title = title; return group; }
  const next = { id: randomUUID(), title };
  groups.push(next);
  return next;
}
function removeGroup(data, id) {
  data.todoGroups = (data.todoGroups || []).filter(group => group.id !== id);
  const todos = [...(data.todos || []), ...(data.trash || []).filter(row => row.type === 'todo').map(row => row.item)];
  for (const todo of todos) if (todo.groupId === id) todo.groupId = '';
}
function assignGroup(data, { id, groupId }) {
  const todo = (data.todos || []).find(item => item.id === id);
  if (todo) todo.groupId = validGroup(data, groupId);
}
module.exports = { migrateUndatedTasks, saveTodo, toggleStep, scheduleTodo, moveTodo, saveGroup, removeGroup, assignGroup };
