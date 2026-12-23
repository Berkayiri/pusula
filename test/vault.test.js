const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { createVault, LOCK_MS, IDLE_MS } = require('../src/vault');

test('AES-GCM kasayı korur, yanlış PIN kilidi yeniden açılışta da sürer', () => {
  const parent = path.join(__dirname, '..', '.cache');
  fs.mkdirSync(parent, { recursive: true });
  const dir = fs.mkdtempSync(path.join(parent, 'vault-test-'));
  const file = path.join(dir, 'vault.json');
  let now = Date.now();
  const clock = () => now;
  try {
    const vault = createVault(file, () => {}, clock);
    assert.throws(() => vault.setup({ pin: '4578', confirmation: '4579' }), /aynı/);
    vault.setup({ pin: '4578', confirmation: '4578' });
    vault.upsert({ title: 'Örnek', username: 'kişi', password: 'örnek-gizli-şifre', group: 'Örnek özel grup' });
    const [entry] = vault.list();
    assert.equal(entry.password, undefined);
    assert.ok(!fs.readFileSync(file, 'utf8').includes('örnek-gizli-şifre'));
    assert.ok(!fs.readFileSync(file, 'utf8').includes('Örnek özel grup'));
    vault.lock();
    for (let index = 0; index < 4; index++) assert.throws(() => vault.unlock('4579'), /PIN yanlış/);
    assert.throws(() => vault.unlock('4579'), /60 saniye/);
    const restarted = createVault(file, () => {}, clock);
    assert.throws(() => restarted.unlock('4578'), /bekle/);
    now += LOCK_MS;
    restarted.unlock('4578');
    assert.equal(restarted.password(entry.id), 'örnek-gizli-şifre');
    assert.equal(restarted.list()[0].group, 'Örnek özel grup');
    now += IDLE_MS;
    assert.throws(() => restarted.password(entry.id), /kilitli/);
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});

test('PIN değişimi mevcut PIN’i ve ortak kilidi doğrular, kayıtları yeni PIN ile aynen açar', () => {
  const dir = fs.mkdtempSync(path.join(__dirname, '..', '.cache', 'vault-pin-test-'));
  const file = path.join(dir, 'vault.json');
  let now = Date.now();
  const vault = createVault(file, () => {}, () => now);
  const replacement = { currentPin: '0462', newPin: '1934', confirmation: '1934' };
  try {
    vault.setup({ pin: '0462', confirmation: '0462' });
    vault.upsert({ title: 'Örnek', username: 'kişi', password: 'eski kayıt parolası', note: 'Açıklama' });
    const entries = vault.list();
    const original = JSON.parse(fs.readFileSync(file, 'utf8'));
    assert.throws(() => vault.changePin({ ...replacement, confirmation: '1935' }), /aynı/);
    for (let index = 0; index < 3; index++) assert.throws(() => vault.unlock('1234'), /PIN yanlış/);
    assert.throws(() => vault.changePin({ ...replacement, currentPin: '1234' }), /PIN yanlış/);
    assert.throws(() => vault.changePin({ ...replacement, currentPin: '1234' }), /60 saniye/);
    assert.equal(vault.status().unlocked, false);
    assert.throws(() => vault.changePin(replacement), /bekle/);
    now += LOCK_MS;
    vault.changePin(replacement);
    assert.equal(vault.status().unlocked, false);
    const updated = JSON.parse(fs.readFileSync(file, 'utf8'));
    assert.notEqual(updated.salt, original.salt);
    assert.notEqual(updated.content, original.content);
    const reopened = createVault(file, () => {}, () => now);
    assert.throws(() => reopened.unlock('0462'), /PIN yanlış/);
    reopened.unlock('1934');
    assert.deepEqual(reopened.list(), entries);
    assert.equal(reopened.password(entries[0].id), 'eski kayıt parolası');
    reopened.lock();
  } finally { vault.lock(); fs.rmSync(dir, { recursive: true, force: true }); }
});

test('geçici kasa dosyası doğrulanamazsa özgün dosya ve PIN değişmez', t => {
  const dir = fs.mkdtempSync(path.join(__dirname, '..', '.cache', 'vault-pin-test-'));
  const file = path.join(dir, 'vault.json');
  const vault = createVault(file, () => {});
  try {
    vault.setup({ pin: '0462', confirmation: '0462' });
    const original = fs.readFileSync(file, 'utf8');
    const read = fs.readFileSync;
    const mock = t.mock.method(fs, 'readFileSync', (filename, ...args) => {
      if (String(filename).startsWith(file + '.') && String(filename).endsWith('.tmp')) return '{}';
      return read(filename, ...args);
    });
    try {
      assert.throws(() => vault.changePin({ currentPin: '0462', newPin: '1934', confirmation: '1934' }), /doğrulanamadı/);
    } finally { mock.mock.restore(); }
    assert.equal(fs.readFileSync(file, 'utf8'), original);
    assert.deepEqual(fs.readdirSync(dir), ['vault.json']);
    vault.lock();
    vault.unlock('0462');
    assert.equal(vault.status().unlocked, true);
  } finally { vault.lock(); fs.rmSync(dir, { recursive: true, force: true }); }
});
