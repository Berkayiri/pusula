'use strict';

const completingTodos = new Map();
const TODO_FEEDBACK_MS = 700;
let selectedTodoGroup = '';

function switchTodoGroup(id) {
  selectedTodoGroup = id;
  render();
}
function openTodoResult(todo) {
  switchTodoGroup(todo.groupId || '');
  editTodo(todo.id);
}
function editTodoGroup(group = {}) {
  const body = openModal(group.id ? 'Grubu düzenle' : 'Yeni yapılacak grubu');
  const form = el('form');
  const title = input('title', group.title);
  title.required = true;
  title.maxLength = 80;
  form.append(field('Grup adı', title));
  saveButtons(form);
  if (group.id) form.append(button('Grubu kaldır', () => confirmAction('Grubu kaldır',
    'Bu grubun maddeleri Genel grubuna taşınsın mı?', async () => {
      await api('todoGroupRemove', group.id);
      await sync();
      switchTodoGroup('');
    }), 'danger'));
  formSubmit(form, async () => {
    const saved = await api('todoGroupSave', { id: group.id, title: title.value });
    await sync();
    if (active === 'todos') switchTodoGroup(saved.id);
    modal.close();
  });
  body.append(form);
  title.focus();
}
function chooseTodoGroup(todo) {
  const body = openModal('Yapılacağı gruba taşı');
  const form = el('form');
  const groups = [['', 'Genel'], ...state.todoGroups.map(group => [group.id, group.title])];
  const target = select('groupId', todo.groupId || '', groups);
  form.append(el('p', 'muted', todo.title), field('Hedef grup', target));
  saveButtons(form, 'Taşı');
  formSubmit(form, async () => {
    await change('todoGroupAssign', { id: todo.id, groupId: target.value });
    modal.close();
  });
  body.append(form);
  target.focus();
}

async function completeTodo(todo, index, row) {
  if (completingTodos.has(todo.id)) return;
  completingTodos.set(todo.id, { todo, index });
  row.classList.add('todo-finishing');
  for (const control of row.querySelectorAll('button, input')) control.disabled = true;
  row.querySelector('.todo-handle').draggable = false;
  try {
    await api('todoComplete', todo.id);
    await new Promise(resolve => setTimeout(resolve, TODO_FEEDBACK_MS));
  } finally {
    completingTodos.delete(todo.id);
    await sync();
    if (active === 'todos' || active === 'trash') render();
  }
}
async function reorderTodo(id, targetId, after) {
  await change('todoMove', { id, targetId, after });
  if (active === 'todos') {
    [...content.querySelectorAll('[data-todo-id]')].find(row => row.dataset.todoId === id)
      ?.querySelector('.todo-handle').focus();
  }
}
function todoForm(value, label, save) {
  const form = el('form');
  const text = input('todoTitle', value);
  text.required = true;
  text.placeholder = label;
  text.setAttribute('aria-label', label);
  const submit = el('button', '', 'Kaydet');
  submit.type = 'submit';
  submit.hidden = true;
  form.append(text, submit);
  formSubmit(form, () => save(text.value));
  return form;
}
async function focusNewTodo() {
  if (modal.open) modal.close();
  await go('todos');
  $('#todo-new input')?.focus();
}
function editTodo(id) {
  const row = [...content.querySelectorAll('[data-todo-id]')].find(item => item.dataset.todoId === id);
  const todo = state.todos.find(item => item.id === id);
  const label = row?.querySelector('.todo-title');
  if (!todo || !label) return;
  const form = todoForm(todo.title, 'Yapılacağı düzenle', title => change('todoSave', { id, title }));
  label.replaceWith(form);
  const text = form.querySelector('input');
  text.addEventListener('keydown', event => {
    if (event.key !== 'Escape') return;
    event.stopPropagation();
    form.replaceWith(label);
    label.focus();
  });
  text.focus();
  text.select();
}
function editTodoDetails(todo) {
  const body = openModal('Yapılacağı düzenle');
  const form = el('form');
  const title = input('title', todo.title);
  title.required = true;
  title.maxLength = 200;
  const priority = select('priority', todo.priority || 'normal', Object.entries(priorityNames));
  const due = input('due', todo.due || '', 'date');
  const row = el('div', 'field-row');
  row.append(field('Öncelik', priority), field('Son tarih (isteğe bağlı)', due));
  const steps = el('textarea');
  steps.name = 'steps';
  steps.rows = 5;
  steps.placeholder = 'Her satıra bir alt madde yaz';
  steps.value = (todo.steps || []).map(step => step.title).join('\n');
  form.append(field('Başlık', title), row, field('Alt maddeler', steps));
  saveButtons(form);
  form.append(button('Yapılacağı sil', () => confirmAction('Yapılacağı sil', 'Yapılacak çöp kutusuna taşınsın mı?',
    () => change('todoDelete', todo.id)), 'danger'));
  formSubmit(form, async () => {
    const old = [...(todo.steps || [])];
    const list = steps.value.split('\n').map(line => line.trim()).filter(Boolean).map(line => {
      const index = old.findIndex(step => step.title === line);
      const match = index < 0 ? undefined : old.splice(index, 1)[0];
      return { id: match?.id, title: line, done: match?.done || false };
    });
    await change('todoSave', { id: todo.id, title: title.value, priority: priority.value, due: due.value, steps: list });
    modal.close();
  });
  body.append(form);
  title.focus();
}
views.set('todos', () => {
  const current = state.todoGroups.find(group => group.id === selectedTodoGroup);
  if (!current) selectedTodoGroup = '';
  content.append(heading('Yapılacaklar', 'Maddelerine öncelik, son tarih ve alt maddeler ekle; önemli olanları üste taşı.',
    button('+ Grup oluştur', () => editTodoGroup(), 'primary')));
  const groups = el('div', 'row todo-groups');
  for (const group of [{ id: '', title: 'Genel' }, ...state.todoGroups]) {
    const count = state.todos.filter(todo => (todo.groupId || '') === group.id).length;
    const control = button(group.title + ' · ' + count, () => switchTodoGroup(group.id));
    control.setAttribute('aria-pressed', String(group.id === selectedTodoGroup));
    if (group.id) sortable(control, group.id, 'todoGroups', reorderList('todoGroups'), { axis: 'x' });
    groups.append(control);
  }
  if (current) groups.append(button('Grubu düzenle', () => editTodoGroup(current)));
  content.append(groups);
  const box = card();
  const add = todoForm('', 'Yeni yapılacak', async title => {
    await change('todoSave', { title, groupId: selectedTodoGroup });
    if (active === 'todos') $('#todo-new input')?.focus();
  });
  add.id = 'todo-new';
  box.append(add);
  const list = el('ul', 'todo-list');
  const visible = state.todos.filter(todo => (todo.groupId || '') === selectedTodoGroup);
  for (const { todo, index } of completingTodos.values()) {
    if ((todo.groupId || '') === selectedTodoGroup && !visible.some(item => item.id === todo.id)) visible.splice(index, 0, todo);
  }
  if (!visible.length) box.append(el('p', 'muted todo-empty', 'Henüz yapılacak yok.'));
  let dragging;
  for (const [index, todo] of visible.entries()) {
    const finishing = completingTodos.has(todo.id);
    const row = el('li', finishing ? 'todo-row todo-finishing' : 'todo-row');
    row.dataset.todoId = todo.id;
    const complete = button('✓', () => completeTodo(todo, index, row), 'todo-check');
    complete.disabled = finishing;
    complete.setAttribute('aria-label', 'Tamamla: ' + todo.title);
    const label = button(todo.title, () => {}, 'todo-title');
    label.disabled = finishing;
    label.title = 'Düzenlemek için çift tıkla';
    label.addEventListener('dblclick', () => editTodo(todo.id));
    label.addEventListener('keydown', event => {
      if (!['Enter', 'F2'].includes(event.key)) return;
      event.preventDefault();
      editTodo(todo.id);
    });
    const handle = button('⠿', () => {}, 'todo-handle');
    handle.disabled = finishing;
    handle.draggable = !finishing;
    handle.title = 'Sürükle veya Alt + yukarı/aşağı ok tuşlarını kullan';
    handle.setAttribute('aria-label', 'Sırala: ' + todo.title);
    handle.addEventListener('dragstart', event => {
      dragging = todo.id;
      event.dataTransfer.setData('text/plain', todo.id);
      event.dataTransfer.effectAllowed = 'move';
      row.classList.add('todo-dragging');
    });
    handle.addEventListener('dragend', () => {
      dragging = undefined;
      row.classList.remove('todo-dragging');
    });
    handle.addEventListener('keydown', event => {
      if (!event.altKey || !['ArrowUp', 'ArrowDown'].includes(event.key)) return;
      event.preventDefault();
      const after = event.key === 'ArrowDown';
      const neighbor = visible[index + (after ? 1 : -1)];
      if (neighbor && !completingTodos.has(neighbor.id)) reorderTodo(todo.id, neighbor.id, after).catch(showError);
    });
    const afterCenter = event => {
      const bounds = row.getBoundingClientRect();
      return event.clientY > bounds.top + bounds.height / 2;
    };
    row.addEventListener('dragover', event => {
      if (!dragging || dragging === todo.id || completingTodos.has(todo.id)) return;
      event.preventDefault();
      event.dataTransfer.dropEffect = 'move';
      row.dataset.drop = afterCenter(event) ? 'after' : 'before';
    });
    row.addEventListener('dragleave', event => {
      if (!row.contains(event.relatedTarget)) delete row.dataset.drop;
    });
    row.addEventListener('drop', event => {
      event.preventDefault();
      delete row.dataset.drop;
      if (dragging && dragging !== todo.id && !completingTodos.has(todo.id)) {
        reorderTodo(dragging, todo.id, afterCenter(event)).catch(showError);
      }
    });
    const edit = button('Düzenle', () => editTodoDetails(todo), 'todo-group-control');
    edit.disabled = finishing;
    edit.setAttribute('aria-label', 'Düzenle: ' + todo.title);
    const meta = el('span', 'todo-meta');
    const steps = todo.steps || [];
    if (todo.priority && todo.priority !== 'normal') meta.append(el('span', 'badge ' + todo.priority, priorityNames[todo.priority]));
    if (todo.due) {
      const late = todo.due < today();
      meta.append(el('span', 'badge todo-due' + (late ? ' late' : ''), (late ? 'Gecikti · ' : '') + formatDate(todo.due, { day: 'numeric', month: 'short' })));
    }
    if (steps.length) meta.append(el('span', 'badge', steps.filter(step => step.done).length + ' / ' + steps.length));
    row.append(complete, label, meta, edit);
    if (state.todoGroups.length) {
      const group = button('Grup', () => chooseTodoGroup(todo), 'todo-group-control');
      group.disabled = finishing;
      group.setAttribute('aria-label', 'Gruba taşı: ' + todo.title);
      row.append(group);
    }
    row.append(handle);
    if (steps.length) {
      const sub = el('ul', 'todo-steps');
      for (const step of steps) {
        const check = input('step', 'yes', 'checkbox');
        check.checked = step.done;
        check.disabled = finishing;
        check.addEventListener('change', () => change('todoStep', { id: todo.id, stepId: step.id }).catch(showError));
        const line = field(step.title, check);
        line.className = 'check' + (step.done ? ' step-done' : '');
        const item = el('li');
        item.append(line);
        sub.append(item);
      }
      row.append(sub);
    }
    list.append(row);
  }
  box.append(list);
  content.append(box);
});
