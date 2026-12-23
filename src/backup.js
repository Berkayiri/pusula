const fs = require('node:fs');
const path = require('node:path');
const { randomUUID, createHash } = require('node:crypto');
const { dateKey, validDate } = require('./tasks');
const { readJson, writeJson, rename, listEntries } = require('./store');
const { referencedImages } = require('./trash');
const { imageId } = require('./notes');

const STATE = 'pusula.json';
const VAULT = 'vault.json';
const MANIFEST = 'pusula-yedek.json';
const PENDING = '.restore-pending';

function isSnapshot(directory) {
  try { return readJson(path.join(directory, MANIFEST), null)?.version === 1; }
  catch { return false; }
}
function names(root) {
  if (!fs.existsSync(root)) return [];
  return listEntries(root)
    .filter(entry => entry.isDirectory() && validDate(entry.name) && isSnapshot(path.join(root, entry.name)))
    .map(entry => entry.name).sort().reverse();
}
function recoverBackups(root) {
  if (!fs.existsSync(root)) return;
  for (const entry of listEntries(root)) {
    if (!entry.isDirectory() || !entry.name.startsWith('.onceki-') || !validDate(entry.name.slice(8))) continue;
    const previous = path.join(root, entry.name);
    if (!isSnapshot(previous)) continue;
    const current = path.join(root, entry.name.slice(8));
    if (!fs.existsSync(current)) rename(previous, current);
    else if (isSnapshot(current)) fs.rmSync(previous, { recursive: true, force: true });
  }
}
function fingerprint(filename) {
  if (!fs.lstatSync(filename).isFile()) throw new Error('Yedekte geçersiz bir dosya var.');
  return createHash('sha256').update(fs.readFileSync(filename)).digest('hex');
}
function fileList(data, hasVault) {
  const images = [...referencedImages(data)].sort().map(id => {
    if (!imageId.test(id)) throw new Error('Not görselinin kimliği geçersiz.');
    return 'images/' + id + '.json';
  });
  return [STATE, ...(hasVault ? [VAULT] : []), ...images];
}
function writeBackup(root, profile, data, now = new Date()) {
  fs.mkdirSync(root, { recursive: true });
  recoverBackups(root);
  const date = dateKey(now);
  const destination = path.join(root, date);
  const previous = path.join(root, '.onceki-' + date);
  const staged = path.join(root, '.hazir-' + randomUUID());
  if (fs.existsSync(destination) && !isSnapshot(destination)) throw new Error('Bugünün yedek klasöründe farklı dosyalar var.');
  fs.mkdirSync(path.join(staged, 'images'), { recursive: true });
  try {
    const files = fileList(data, fs.existsSync(path.join(profile, VAULT)));
    writeJson(path.join(staged, STATE), data);
    for (const file of files.slice(1)) fs.copyFileSync(path.join(profile, file), path.join(staged, file));
    const hashes = Object.fromEntries(files.map(file => [file, fingerprint(path.join(staged, file))]));
    writeJson(path.join(staged, MANIFEST), { version: 1, date, hashes });
    if (fs.existsSync(destination)) rename(destination, previous);
    try { rename(staged, destination); }
    catch (error) {
      if (fs.existsSync(previous)) rename(previous, destination);
      throw error;
    }
    if (fs.existsSync(previous)) fs.rmSync(previous, { recursive: true, force: true });
    for (const old of names(root).slice(14)) fs.rmSync(path.join(root, old), { recursive: true, force: true });
    return date;
  } finally { fs.rmSync(staged, { recursive: true, force: true }); }
}
function validate(directory) {
  const manifest = readJson(path.join(directory, MANIFEST), null);
  if (manifest?.version !== 1 || !manifest.hashes || !validDate(manifest.date)) throw new Error('Geçerli bir Pusula yedeği seç.');
  const data = readJson(path.join(directory, STATE), null);
  if (!Array.isArray(data?.tasks) || (data.notes && !Array.isArray(data.notes)) || (data.trash && !Array.isArray(data.trash)) ||
      (data.money != null && (typeof data.money !== 'object' || (data.money.wallets !== undefined && !Array.isArray(data.money.wallets))))) {
    throw new Error('Yedekteki uygulama verileri geçersiz.');
  }
  const files = fileList(data, Object.hasOwn(manifest.hashes, VAULT));
  for (const file of files) {
    if (fingerprint(path.join(directory, file)) !== manifest.hashes[file]) throw new Error('Yedekte eksik veya değiştirilmiş veri var.');
  }
  if (files.includes(VAULT)) {
    const vault = readJson(path.join(directory, VAULT), null);
    if (vault?.version !== 1 || !['salt', 'iv', 'tag', 'content'].every(key => typeof vault[key] === 'string') ||
        Object.keys(vault).some(key => !['version', 'kind', 'salt', 'iv', 'tag', 'content', 'failures', 'lockedUntil'].includes(key))) {
      throw new Error('Yedekteki şifre kasası geçersiz.');
    }
  }
  return { data, files, manifest };
}
function resumeRestore(profile) {
  const pending = path.join(profile, PENDING);
  if (!fs.existsSync(pending)) return false;
  const { data, files } = validate(pending);
  fs.mkdirSync(path.join(profile, 'images'), { recursive: true });
  for (const file of files.slice(1)) writeJson(path.join(profile, file), readJson(path.join(pending, file), null));
  if (!files.includes(VAULT)) fs.rmSync(path.join(profile, VAULT), { force: true });
  writeJson(path.join(profile, STATE), data);
  // Rename first so an interruption while removing the journal cannot leave a partial pending restore.
  const finished = path.join(profile, '.restore-done-' + randomUUID());
  rename(pending, finished);
  fs.rmSync(finished, { recursive: true, force: true });
  return true;
}
function restoreBackup(directory, profile) {
  const { files, manifest } = validate(directory);
  const staged = path.join(profile, '.restore-stage-' + randomUUID());
  fs.mkdirSync(path.join(staged, 'images'), { recursive: true });
  try {
    for (const file of files) fs.copyFileSync(path.join(directory, file), path.join(staged, file));
    writeJson(path.join(staged, MANIFEST), manifest);
    validate(staged);
    rename(staged, path.join(profile, PENDING));
    resumeRestore(profile);
  } finally { fs.rmSync(staged, { recursive: true, force: true }); }
}
// Tek dosyalık dışa aktarma: veriler, şifreli kasa ve not görselleri tek bir JSON dosyasında.
function exportFile(filename, profile, data, now = new Date()) {
  const vaultFile = path.join(profile, VAULT);
  const images = {};
  for (const id of [...referencedImages(data)].sort()) {
    if (!imageId.test(id)) throw new Error('Not görselinin kimliği geçersiz.');
    images[id] = readJson(path.join(profile, 'images', id + '.json'), null);
  }
  writeJson(filename, { format: 'pusula-disa-aktarim', version: 1, date: dateKey(now), data,
    vault: fs.existsSync(vaultFile) ? readJson(vaultFile, null) : null, images });
}
// Dışa aktarılan dosyayı geçici bir yedek klasörüne açar ve normal geri yükleme denetimlerinden geçirir.
function importFile(filename, profile) {
  let bundle;
  try { bundle = JSON.parse(fs.readFileSync(filename, 'utf8').replace(/^\uFEFF/, '')); }
  catch { throw new Error('Bu dosya okunamadı. Pusula’dan dışa aktarılmış bir dosya seç.'); }
  if (bundle?.format !== 'pusula-disa-aktarim' || bundle.version !== 1 || !validDate(bundle.date) ||
      typeof bundle.data !== 'object' || typeof bundle.images !== 'object' || !bundle.images) {
    throw new Error('Pusula’dan dışa aktarılmış bir dosya seç.');
  }
  const staged = path.join(profile, '.import-stage-' + randomUUID());
  fs.mkdirSync(path.join(staged, 'images'), { recursive: true });
  try {
    writeJson(path.join(staged, STATE), bundle.data);
    if (bundle.vault) writeJson(path.join(staged, VAULT), bundle.vault);
    const files = fileList(bundle.data, Boolean(bundle.vault));
    for (const file of files.filter(file => file.startsWith('images/'))) {
      const url = bundle.images[file.slice(7, -5)];
      if (typeof url !== 'string') throw new Error('Dosyada eksik not görseli var.');
      writeJson(path.join(staged, file), url);
    }
    const hashes = Object.fromEntries(files.map(file => [file, fingerprint(path.join(staged, file))]));
    writeJson(path.join(staged, MANIFEST), { version: 1, date: bundle.date, hashes });
    restoreBackup(staged, profile);
  } finally { fs.rmSync(staged, { recursive: true, force: true }); }
}
module.exports = { names, recoverBackups, writeBackup, restoreBackup, resumeRestore, exportFile, importFile };
