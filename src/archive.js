// Tamamlanan görev ve yapılacaklar çöpe değil arşive gider. Arşiv, kullanıcı temizleyene kadar durur.
const collections = { task: 'tasks', todo: 'todos' };

function archive(data, type, id, now = Date.now()) {
  const list = data[collections[type]] || [];
  const index = list.findIndex(item => item.id === id);
  if (index < 0) return;
  const [item] = list.splice(index, 1);
  (data.archive ||= []).push({ type, item, completedAt: now });
}
function unarchive(data, type, id) {
  const rows = data.archive || [];
  const index = rows.findIndex(row => row.type === type && row.item.id === id);
  if (index < 0 || !Object.hasOwn(collections, type)) return;
  const [row] = rows.splice(index, 1);
  const target = data[collections[type]] ||= [];
  if (type === 'task') row.item.done = false;
  if (!target.some(item => item.id === id)) target.push(row.item);
}
function removeArchived(data, type, id) {
  data.archive = (data.archive || []).filter(row => !(row.type === type && row.item.id === id));
}
// v1'de tamamlananlar çöpe gidiyordu. Çöpte bekleyenleri bir kez arşive alır, böylece süreyle silinmezler.
function migrateArchive(data) {
  if (data.archiveVersion >= 1) return false;
  data.archiveVersion = 1;
  const done = (data.trash || []).filter(row => row.type === 'todo' || (row.type === 'task' && row.item.done));
  if (done.length) {
    data.trash = data.trash.filter(row => !done.includes(row));
    (data.archive ||= []).push(...done.map(row => ({ type: row.type, item: row.item, completedAt: row.deletedAt })));
  }
  return true;
}
module.exports = { archive, unarchive, removeArchived, migrateArchive };
