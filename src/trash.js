const fs = require('node:fs');
const path = require('node:path');
const { noteImages, imageId, descendants } = require('./notes');

const KEEP_MS = 24 * 60 * 60 * 1000;
const collections = { task: 'tasks', note: 'notes', todo: 'todos' };

function migrateRetention(data, now = Date.now()) {
  if (data.trashRetentionAt != null || !data.trash?.length) return false;
  // Give entries already in the bin one full recovery window after upgrade.
  data.trashRetentionAt = now;
  return true;
}
const keepDays = data => [1, 7, 30].includes(data.settings?.trashDays) ? data.settings.trashDays : 7;
function expiresAt(data, row) {
  return Math.max(row.deletedAt, data.trashRetentionAt ?? 0) + keepDays(data) * KEEP_MS;
}
function discard(data, type, id, now = Date.now()) {
  const list = data[collections[type]] || [];
  const index = list.findIndex(item => item.id === id);
  if (index < 0) return;
  data.trashRetentionAt ??= 0;
  const [item] = list.splice(index, 1);
  (data.trash ||= []).push({ type, item, deletedAt: now });
}
function discardNote(data, id, now = Date.now()) {
  // Alt sayfalar üst sayfayla birlikte çöpe gider ve birlikte geri gelir.
  for (const child of descendants(data.notes || [], id)) {
    discard(data, 'note', child, now);
    data.trash.at(-1).withId = id;
  }
  discard(data, 'note', id, now);
}
function restore(data, type, id, now = Date.now()) {
  purge(data, now);
  const index = data.trash.findIndex(row => row.type === type && row.item.id === id);
  if (index < 0 || !Object.hasOwn(collections, type)) return;
  const [row] = data.trash.splice(index, 1);
  const target = data[collections[type]] ||= [];
  if (type === 'task' && row.item.done) row.item.done = false;
  if (!target.some(item => item.id === id)) target.push(row.item);
  if (type !== 'note') return;
  const family = data.trash.filter(entry => entry.type === 'note' && entry.withId === id);
  data.trash = data.trash.filter(entry => !family.includes(entry));
  for (const entry of family) if (!target.some(item => item.id === entry.item.id)) target.push(entry.item);
  for (const note of [row.item, ...family.map(entry => entry.item)]) {
    if (note.parentId && !target.some(item => item.id === note.parentId)) note.parentId = '';
  }
}
function purge(data, now = Date.now()) {
  data.trash = (data.trash || []).filter(row => expiresAt(data, row) > now);
}
function expired(data, now = Date.now()) {
  return (data.trash || []).some(row => expiresAt(data, row) <= now);
}
function referencedImages(data) {
  const notes = [...(data.notes || []), ...(data.trash || []).filter(row => row.type === 'note').map(row => row.item)];
  return new Set(notes.flatMap(note => [note.body, ...(note.versions || []).map(version => version.body)].flatMap(body => noteImages(body || []))));
}
function cleanImages(data, directory) {
  if (!fs.existsSync(directory)) return;
  const keep = referencedImages(data);
  for (const entry of require('./store').listEntries(directory)) {
    if (!entry.isFile() || !entry.name.endsWith('.json')) continue;
    const id = entry.name.slice(0, -5);
    if (imageId.test(id) && !keep.has(id)) fs.rmSync(path.join(directory, entry.name), { force: true });
  }
}
module.exports = { KEEP_MS, keepDays, migrateRetention, expiresAt, discard, discardNote, restore, purge, expired, referencedImages, cleanImages };
