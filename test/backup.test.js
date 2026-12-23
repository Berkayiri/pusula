const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { createVault } = require('../src/vault');
const { writeJson } = require('../src/store');
const { names, writeBackup, restoreBackup } = require('../src/backup');
const { loginOptions } = require('../src/settings');

test('yedek 14 günü tutar, kasa şifreli kalır ve not görselleri geri döner', () => {
  const parent = path.join(__dirname, '..', '.cache');
  fs.mkdirSync(parent, { recursive: true });
  const dir = fs.mkdtempSync(path.join(parent, 'backup-test-'));
  const profile = path.join(dir, 'profil');
  const root = path.join(dir, 'yedekler');
  const image = 'a8df3839-5c4b-4dc3-a77e-3048194ff325';
  const images = path.join(profile, 'images');
  const vaultFile = path.join(profile, 'vault.json');
  const data = {
    tasks: [{ id: '1' }],
    noteFolders: [{ id: 'f', title: 'Etsy notları' }],
    notes: [{ folderId: 'f', body: [{ tag: 'img', id: image }] }]
  };
  try {
    fs.mkdirSync(images, { recursive: true });
    const imageFile = path.join(images, image + '.json');
    writeJson(imageFile, 'data:image/png;base64,AAAA');
    const vault = createVault(vaultFile, () => {});
    vault.setup({ pin: '0081', confirmation: '0081' });
    vault.upsert({ title: 'Test', password: 'saklı-kasa-verisi' });
    vault.lock();
    for (let day = 1; day <= 16; day++) writeBackup(root, profile, data, new Date(2026, 10, day));
    writeBackup(root, profile, data, new Date(2026, 10, 16));
    assert.equal(names(root).length, 14);
    const snapshot = path.join(root, '2026-11-16');
    const text = fs.readFileSync(path.join(snapshot, 'vault.json'), 'utf8');
    assert.ok(!text.includes('saklı-kasa-verisi'));
    fs.rmSync(vaultFile);
    fs.rmSync(imageFile);
    restoreBackup(snapshot, profile);
    assert.equal(fs.readFileSync(vaultFile, 'utf8'), text);
    assert.ok(fs.existsSync(imageFile));
    assert.deepEqual(JSON.parse(fs.readFileSync(path.join(profile, 'pusula.json'), 'utf8')), data);
    writeJson(path.join(snapshot, 'pusula.json'), { tasks: [] });
    assert.throws(() => restoreBackup(snapshot, profile), /değiştirilmiş/);
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});
test('kurulu sürüm başlangıçta Pusula.exe yolunu geliştirme argümanı olmadan kullanır', () => {
  const executable = 'C:/Uygulamalar/Pusula/Pusula.exe';
  assert.deepEqual(loginOptions({ packaged: true, executable, project: 'C:/kaynak', enabled: true }),
    { openAtLogin: true, name: 'local.pusula.app', path: executable, args: [] });
});
