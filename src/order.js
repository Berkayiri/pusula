const KINDS = ['notes', 'noteFolders', 'goals', 'attendance', 'countdowns', 'todoGroups', 'routines'];

function reorder(list, { id, targetId, after }) {
  const source = list.findIndex(item => item.id === id);
  if (source < 0 || id === targetId || !list.some(item => item.id === targetId)) return false;
  const [item] = list.splice(source, 1);
  const target = list.findIndex(entry => entry.id === targetId);
  list.splice(target + (after ? 1 : 0), 0, item);
  return true;
}
function reorderKind(data, input) {
  if (!KINDS.includes(input?.kind)) throw new Error('Bu liste sıralanamıyor.');
  return reorder(data[input.kind] || [], input);
}
module.exports = { reorder, reorderKind };
