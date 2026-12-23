const fs = require('node:fs');
const path = require('node:path');
const { randomUUID } = require('node:crypto');

const pause = new Int32Array(new SharedArrayBuffer(4));
function rename(source, destination) {
  for (let attempt = 0; ; attempt++) {
    try { return fs.renameSync(source, destination); }
    catch (error) {
      if (attempt === 6 || !['EPERM', 'EBUSY', 'EACCES'].includes(error.code)) throw error;
      Atomics.wait(pause, 0, 0, 10 * 2 ** attempt);
    }
  }
}
function writeJson(filename, data, verify) {
  const temporary = filename + '.' + randomUUID() + '.tmp';
  try {
    fs.writeFileSync(temporary, JSON.stringify(data, null, 2), { flag: 'wx', flush: true });
    if (verify) verify(readJson(temporary));
    rename(temporary, filename);
  } finally {
    fs.rmSync(temporary, { force: true });
  }
}
function readJson(filename, fallback) {
  try {
    return JSON.parse(fs.readFileSync(filename, 'utf8'));
  } catch (error) {
    if (error.code !== 'ENOENT') throw error;
    return fallback;
  }
}
// Bazı klasörlerde (ör. bulutla eşitlenenler) Windows dosya türünü bildirmez ve Dirent.isFile() yanlış döner.
// Bu yüzden tür her zaman dosyanın kendisine sorulur.
function listEntries(directory) {
  return fs.readdirSync(directory).map(name => {
    try {
      const stats = fs.statSync(path.join(directory, name));
      return { name, isFile: () => stats.isFile(), isDirectory: () => stats.isDirectory() };
    } catch { return { name, isFile: () => false, isDirectory: () => false }; }
  });
}
function openStore(directory) {
  fs.mkdirSync(directory, { recursive: true });
  const filename = path.join(directory, 'pusula.json');
  let data = readJson(filename, { tasks: [] });
  function change(update) {
    const next = structuredClone(data);
    const result = update(next);
    writeJson(filename, next);
    data = next;
    return result;
  }
  return {
    read: () => data,
    change,
    migrate(update) {
      const next = structuredClone(data);
      if (!update(next)) return;
      writeJson(filename, next);
      data = next;
    },
    reload() { data = readJson(filename, { tasks: [] }); }
  };
}
module.exports = { readJson, writeJson, rename, listEntries, openStore };
