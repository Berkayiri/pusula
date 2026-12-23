const { randomBytes, randomUUID, scryptSync, createCipheriv, createDecipheriv } = require('node:crypto');
const { isDeepStrictEqual } = require('node:util');
const { readJson, writeJson } = require('./store');
const { reorder } = require('./order');

const IDLE_MS = 300000;
const LOCK_MS = 60000;
// Kilit: dört veya altı haneli PIN ya da en az sekiz karakterli (rakam dışı karakter içeren) parola.
function secretKind(value) {
  if (typeof value !== 'string') return null;
  if (/^\d{4}$/.test(value)) return 'pin4';
  if (/^\d{6}$/.test(value)) return 'pin6';
  return value.length >= 8 && value.length <= 64 && /\D/.test(value) ? 'phrase' : null;
}
// Zayıf: 10 karakterden kısa ya da küçük harf, büyük harf, rakam ve işaret türlerinden en az üçünü içermiyor.
function weakPassword(value) {
  const kinds = [/[a-zçğıöşü]/, /[A-ZÇĞİÖŞÜ]/, /\d/, /[^\p{L}\d]/u].filter(pattern => pattern.test(value)).length;
  return value.length < 10 || kinds < 3 || /^(.)\1+$/.test(value);
}
const RULE = 'Dört veya altı haneli bir PIN ya da en az sekiz karakterli bir parola gir.';
const AAD = Buffer.from('Pusula kasa v1', 'utf8');

function deriveKey(pin, salt) {
  return scryptSync(pin, salt, 32, { N: 32768, r: 8, p: 1, maxmem: 64 * 1024 * 1024 });
}
function encrypt(records, key) {
  const iv = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm', key, iv);
  cipher.setAAD(AAD);
  const content = Buffer.concat([cipher.update(JSON.stringify(records), 'utf8'), cipher.final()]);
  return { iv: iv.toString('base64'), tag: cipher.getAuthTag().toString('base64'), content: content.toString('base64') };
}
function decrypt(envelope, key) {
  if (envelope.version !== 1) throw new Error('Kasa biçimi desteklenmiyor.');
  const decipher = createDecipheriv('aes-256-gcm', key, Buffer.from(envelope.iv, 'base64'));
  decipher.setAAD(AAD);
  decipher.setAuthTag(Buffer.from(envelope.tag, 'base64'));
  const decoded = Buffer.concat([decipher.update(Buffer.from(envelope.content, 'base64')), decipher.final()]);
  try { return JSON.parse(decoded.toString('utf8')); }
  finally { decoded.fill(0); }
}
function createVault(filename, onLock, now = Date.now, idle = () => IDLE_MS) {
  let key;
  let records;
  let timer;
  let idleUntil;
  const read = () => readJson(filename, null);
  function lock() {
    clearTimeout(timer);
    if (!key) return;
    key.fill(0);
    key = records = undefined;
    onLock();
  }
  function touch() {
    if (!key) return;
    const time = now();
    if (idleUntil <= time) { lock(); return; }
    idleUntil = time + idle();
    clearTimeout(timer);
    timer = setTimeout(lock, idle()).unref();
  }
  function begin(nextKey, nextRecords) {
    if (key) key.fill(0);
    key = nextKey;
    records = nextRecords;
    idleUntil = now() + idle();
    touch();
  }
  function requireUnlocked() {
    touch();
    if (!key) throw new Error('Kasa kilitli. PIN ile yeniden aç.');
  }
  function save(next) {
    const envelope = read();
    writeJson(filename, { ...envelope, ...encrypt(next, key) });
    records = next;
  }
  function authenticate(pin) {
    const envelope = read();
    if (!envelope) throw new Error('Önce bir PIN belirle.');
    if (envelope.lockedUntil > now()) throw new Error('Çok fazla yanlış deneme. Kilit süresinin dolmasını bekle.');
    if (typeof pin !== 'string' || !pin || pin.length > 64) throw new Error('PIN’ini gir.');
    const candidateKey = deriveKey(pin, Buffer.from(envelope.salt, 'base64'));
    try {
      return { envelope, candidateKey, decoded: decrypt(envelope, candidateKey) };
    } catch {
      candidateKey.fill(0);
      const failures = (envelope.failures || 0) + 1;
      const lockedUntil = failures >= 5 ? now() + LOCK_MS : 0;
      if (lockedUntil) lock();
      writeJson(filename, { ...envelope, failures: lockedUntil ? 0 : failures, lockedUntil });
      throw new Error(lockedUntil ? 'Beş yanlış deneme. Kasa 60 saniye kilitlendi.' : 'PIN yanlış.');
    }
  }
  return {
    lock, touch,
    status() {
      const envelope = read();
      if (key && idleUntil <= now()) lock();
      return { created: Boolean(envelope), unlocked: Boolean(key), lockedUntil: envelope?.lockedUntil || 0, kind: envelope?.kind || 'pin4' };
    },
    setup({ pin, confirmation }) {
      if (read()) throw new Error('Kasa zaten oluşturuldu.');
      if (!secretKind(pin)) throw new Error(RULE);
      if (pin !== confirmation) throw new Error('İki giriş birbiriyle aynı değil.');
      const salt = randomBytes(16);
      const nextKey = deriveKey(pin, salt);
      try {
        writeJson(filename, { version: 1, kind: secretKind(pin), salt: salt.toString('base64'), ...encrypt([], nextKey), failures: 0, lockedUntil: 0 });
      } catch (error) { nextKey.fill(0); throw error; }
      begin(nextKey, []);
    },
    unlock(pin) {
      const { envelope, candidateKey, decoded } = authenticate(pin);
      try { writeJson(filename, { ...envelope, failures: 0, lockedUntil: 0 }); }
      catch (error) { candidateKey.fill(0); throw error; }
      begin(candidateKey, decoded);
    },
    changePin({ currentPin, newPin, confirmation }) {
      const { candidateKey, decoded } = authenticate(currentPin);
      candidateKey.fill(0);
      if (!secretKind(newPin)) throw new Error(RULE);
      if (newPin !== confirmation) throw new Error('Yeni PIN’in iki girişi birbiriyle aynı değil.');
      if (newPin === currentPin) throw new Error('Mevcut PIN’den farklı bir PIN gir.');
      const salt = randomBytes(16);
      const nextKey = deriveKey(newPin, salt);
      try {
        const replacement = {
          version: 1, kind: secretKind(newPin), salt: salt.toString('base64'), ...encrypt(decoded, nextKey), failures: 0, lockedUntil: 0
        };
        writeJson(filename, replacement, staged => {
          if (!isDeepStrictEqual(staged, replacement) || !isDeepStrictEqual(decrypt(staged, nextKey), decoded)) {
            throw new Error('Yeni kasa doğrulanamadı. Mevcut kasa korundu.');
          }
        });
      } finally { nextKey.fill(0); }
      lock();
    },
    list() {
      requireUnlocked();
      const counts = new Map();
      for (const record of records) counts.set(record.password, (counts.get(record.password) || 0) + 1);
      return records.map(({ password, ...record }) => ({ ...record, weak: weakPassword(password), reused: counts.get(password) > 1 }));
    },
    password(id) {
      requireUnlocked();
      const record = records.find(item => item.id === id);
      if (!record) throw new Error('Kayıt bulunamadı.');
      return record.password;
    },
    upsert(input) {
      requireUnlocked();
      const existing = records.find(item => item.id === input.id);
      const title = String(input.title || '').trim().slice(0, 200);
      const password = String(input.password || '').slice(0, 4000) || existing?.password;
      if (!title || !password) throw new Error('Uygulama veya site adı ve şifre gerekli.');
      const record = { id: existing?.id || randomUUID(), title, password,
        group: String(input.group ?? existing?.group ?? '').trim().slice(0, 80),
        username: String(input.username || '').slice(0, 1000), note: String(input.note || '').slice(0, 10000),
        url: String(input.url ?? existing?.url ?? '').trim().slice(0, 500),
        updatedAt: !existing || password !== existing.password ? now() : existing.updatedAt };
      if (!record.updatedAt) delete record.updatedAt;
      save(existing ? records.map(item => item.id === record.id ? record : item) : [...records, record]);
    },
    move(input) {
      requireUnlocked();
      const next = [...records];
      if (reorder(next, input)) save(next);
    },
    delete(id) {
      requireUnlocked();
      save(records.filter(item => item.id !== id));
    }
  };
}
module.exports = { createVault, secretKind, weakPassword, deriveKey, encrypt, decrypt, IDLE_MS, LOCK_MS };
