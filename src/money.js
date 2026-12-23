const { randomUUID } = require('node:crypto');
const { validDate } = require('./tasks');
const { addDays } = require('./repeat');
const view = require('./money-view');

// Finans: gelir-gider kayıtları ve birikim hedefleri (en fazla beş cüzdanda), düzenli ödemeler ve varlık defteri.
// Tutarlar kuruş hatası olmasın diye iki ondalığa yuvarlanır.
const MAX_WALLETS = 5;
const DEFAULT_WALLET = 'Ana cüzdan';
const rows = value => Array.isArray(value) ? value.filter(item => item && typeof item === 'object') : [];
// Eski tek defterli veriyi (money.entries, money.savings) kayıpsız biçimde ilk cüzdana taşır. Bir kez çalışır.
function migrateWallets(data) {
  const money = data.money && typeof data.money === 'object' ? data.money : {};
  const sound = wallet => typeof wallet.id === 'string' && wallet.id && typeof wallet.title === 'string' && wallet.title &&
    Array.isArray(wallet.entries) && Array.isArray(wallet.savings);
  if (data.money === money && Array.isArray(money.wallets) && money.wallets.length && !('entries' in money) && !('savings' in money) &&
    money.wallets.every(wallet => wallet && typeof wallet === 'object' && sound(wallet))) return false;
  const wallets = rows(money.wallets);
  for (const wallet of wallets) {
    Object.assign(wallet, { id: typeof wallet.id === 'string' && wallet.id ? wallet.id : randomUUID(),
      title: String(wallet.title || '').trim().slice(0, 40) || 'Cüzdan', entries: rows(wallet.entries), savings: rows(wallet.savings) });
  }
  if (!wallets.length) wallets.push({ id: randomUUID(), title: DEFAULT_WALLET, entries: [], savings: [] });
  // Eski defterden kalan kayıtların hepsi ilk cüzdana eklenir; hiçbiri atılmaz.
  wallets[0].entries.push(...rows(money.entries));
  wallets[0].savings.push(...rows(money.savings));
  // Cüzdan dışındaki finans kayıtları (düzenli ödemeler, varlıklar) olduğu gibi kalır.
  const { entries, savings, ...rest } = money;
  data.money = { ...rest, wallets };
  return true;
}
function book(data) {
  migrateWallets(data);
  return data.money.wallets;
}
// Seçilen cüzdan; kimlik verilmezse ilk cüzdan.
function walletOf(data, id) {
  const wallets = book(data);
  if (id === undefined || id === null || id === '') return wallets[0];
  const wallet = wallets.find(item => item.id === id);
  if (!wallet) throw new Error('Cüzdan artık bulunamıyor.');
  return wallet;
}
const sameName = (a, b) => a.toLocaleLowerCase('tr-TR') === b.toLocaleLowerCase('tr-TR');
function saveWallet(data, input) {
  const wallets = book(data);
  const old = wallets.find(item => item.id === input?.id);
  if (input?.id && !old) throw new Error('Cüzdan artık bulunamıyor.');
  const title = String(input?.title ?? '').trim().replace(/\s+/g, ' ').slice(0, 40);
  if (!title) throw new Error('Cüzdana bir ad ver.');
  if (wallets.some(item => item !== old && sameName(item.title, title))) throw new Error('Bu adla bir cüzdan zaten var.');
  if (old) { old.title = title; return old; }
  if (wallets.length >= MAX_WALLETS) throw new Error('En fazla ' + MAX_WALLETS + ' cüzdan açabilirsin.');
  wallets.push({ id: randomUUID(), title, entries: [], savings: [] });
  return wallets.at(-1);
}
// Cüzdanı içindeki kayıtlar ve birikim hedefleriyle birlikte siler. Son cüzdan silinemez.
function removeWallet(data, id) {
  const wallets = book(data);
  const index = wallets.findIndex(item => item.id === id);
  if (index < 0) throw new Error('Cüzdan artık bulunamıyor.');
  if (wallets.length === 1) throw new Error('Son cüzdan silinemez.');
  wallets.splice(index, 1);
  // Silinen cüzdana bağlı düzenli ödemeler ilk cüzdana döner.
  for (const item of rows(data.money.recurring)) if (item.walletId === id) item.walletId = '';
}
function amountOf(value) {
  const number = Math.round(Number(String(value ?? '').replace(',', '.')) * 100) / 100;
  if (!Number.isFinite(number) || number <= 0 || number > 1e12) throw new Error('Sıfırdan büyük bir tutar gir.');
  return number;
}
// Yeni kayıt, girildiği anı (at) da taşır; "son hareketler" listesinde saat bundan yazılır. Düzenleme bu anı değiştirmez.
function saveEntry(data, input, now = Date.now()) {
  const wallets = book(data);
  const home = input.id ? wallets.find(wallet => wallet.entries.some(item => item.id === input.id)) : undefined;
  if (input.id && !home) throw new Error('Kayıt artık bulunamıyor.');
  const old = home?.entries.find(item => item.id === input.id);
  // Düzenlenen kayıt, başka bir cüzdan seçilmediyse bulunduğu cüzdanda kalır.
  const wallet = input.walletId || !home ? walletOf(data, input.walletId) : home;
  if (!validDate(input.date)) throw new Error('Geçerli bir tarih seç.');
  const entry = {
    id: old?.id || randomUUID(), type: input.type === 'income' ? 'income' : 'expense', amount: amountOf(input.amount),
    category: String(input.category ?? '').trim().slice(0, 40) || 'Diğer', date: input.date,
    note: String(input.note ?? '').trim().slice(0, 200)
  };
  const at = old ? old.at : now;
  if (Number.isFinite(at)) entry.at = at;
  if (old && wallet === home) Object.assign(old, entry);
  else {
    if (old) home.entries.splice(home.entries.indexOf(old), 1);
    wallet.entries.push(entry);
  }
  return entry;
}
function removeEntry(data, id) {
  for (const wallet of book(data)) wallet.entries = wallet.entries.filter(item => item.id !== id);
}
// Birikim hedefleri iki türdür: cüzdana özel (wallet.savings, varsayılan) ve ortak (money.shared; her cüzdan para ekleyebilir).
const sharedList = data => rows(data.money?.shared);
function saveSaving(data, input) {
  const wallets = book(data);
  const home = input.id ? wallets.find(wallet => wallet.savings.some(item => item.id === input.id)) : undefined;
  const old = input.id ? (home ? home.savings : sharedList(data)).find(item => item.id === input.id) : undefined;
  if (input.id && !old) throw new Error('Birikim hedefi artık bulunamıyor.');
  const title = String(input.title ?? '').trim().slice(0, 120);
  if (!title) throw new Error('Bir başlık gir.');
  const target = amountOf(input.target);
  // Tür belirtilmezse düzenlenen hedef olduğu gibi kalır; yeni hedef cüzdana özel açılır.
  const wasShared = Boolean(old) && !home;
  const toShared = input.shared === undefined || input.shared === null ? wasShared : input.shared === true || input.shared === 'shared';
  const saving = old || { id: randomUUID() };
  Object.assign(saving, { title, target, saved: saving.saved || 0, moves: rows(saving.moves) });
  if (old && wasShared === toShared) return saving;
  if (toShared) {
    // Cüzdana özel hedef ortak olurken eski hareketler, parayı veren cüzdanın adına yazılır.
    if (home) {
      for (const move of saving.moves) move.walletId ??= home.id;
      home.savings.splice(home.savings.indexOf(saving), 1);
    }
    data.money.shared = [...sharedList(data), saving];
  } else {
    const wallet = walletOf(data, input.walletId);
    if (old) data.money.shared = sharedList(data).filter(item => item !== saving);
    wallet.savings.push(saving);
  }
  return saving;
}
const cents = value => Math.round(value * 100) / 100;
// Birikime para ekler (artı) veya çeker (eksi). Her hareket gününe ve saatine yazılır (saving.moves):
// eklenen para, çıktığı cüzdanın o ayki kalanından düşer; çekilen para o cüzdanın kalanına geri döner.
// Cüzdana özel hedefte para hedefin cüzdanından, ortak hedefte seçilen cüzdandan (walletId) çıkar.
function moveSaving(data, { id, amount, walletId }, today, now = Date.now()) {
  const wallets = book(data);
  const home = wallets.find(wallet => wallet.savings.some(item => item.id === id));
  const saving = (home ? home.savings : sharedList(data)).find(item => item.id === id);
  const change = cents(Number(String(amount ?? '').replace(',', '.')));
  if (!saving || !Number.isFinite(change) || !change) throw new Error('Geçerli bir tutar gir.');
  if (!validDate(today)) throw new Error('Geçerli bir tarih gerekli.');
  const wallet = home || walletOf(data, walletId);
  const before = saving.saved || 0;
  saving.saved = Math.max(0, cents(before + change));
  const moved = cents(saving.saved - before);
  if (!moved) throw new Error('Birikimde çekilecek para yok.');
  saving.moves = [...rows(saving.moves), { date: today, at: now, amount: moved, walletId: wallet.id }];
  return saving;
}
// Bir tarih aralığında cüzdandan birikime ayrılan net tutar (eklenen eksi çekilen).
const savedBetween = (data, walletId, from, to) => view.savedBetween({ wallets: walletList(data), shared: sharedList(data) }, walletId, from, to);
// Hareket kaydı olmayan eski birikimler, birikmiş tutarlarıyla geçiş gününe yazılır; böylece onlar da kalandan düşer. Bir kez çalışır.
function migrateSavingMoves(data, today) {
  let changed = false;
  for (const wallet of rows(data.money?.wallets)) {
    for (const saving of rows(wallet.savings)) {
      if (Array.isArray(saving.moves)) continue;
      saving.moves = saving.saved > 0 ? [{ date: today, amount: cents(saving.saved) }] : [];
      changed = true;
    }
  }
  return changed;
}
function removeSaving(data, id) {
  for (const wallet of book(data)) wallet.savings = wallet.savings.filter(item => item.id !== id);
  if (data.money.shared) data.money.shared = sharedList(data).filter(item => item.id !== id);
}
function totals(entries, from, to) {
  const result = { income: 0, expense: 0, categories: {} };
  for (const entry of entries) {
    if (entry.date < from || entry.date > to) continue;
    result[entry.type] += entry.amount;
    if (entry.type === 'expense') result.categories[entry.category] = (result.categories[entry.category] || 0) + entry.amount;
  }
  for (const key of ['income', 'expense']) result[key] = Math.round(result[key] * 100) / 100;
  for (const key of Object.keys(result.categories)) result.categories[key] = Math.round(result.categories[key] * 100) / 100;
  result.net = Math.round((result.income - result.expense) * 100) / 100;
  return result;
}
// Okuma için: veriyi değiştirmeden cüzdan listesini verir (eski biçimli veri tek cüzdan gibi görünür).
function walletList(data) {
  const wallets = rows(data.money?.wallets);
  if (wallets.length) return wallets;
  return [{ id: '', title: DEFAULT_WALLET, entries: rows(data.money?.entries), savings: rows(data.money?.savings) }];
}
const allEntries = data => walletList(data).flatMap(wallet => wallet.entries || []);

// --- Düzenli ödemeler: abonelikler, faturalar ve düzenli gelirler. Vadesi gelen "Ödendi" denince cüzdana kayıt olarak yazılır.
const MAX_RECURRING = 100;
const PERIODS = { weekly: 7, monthly: 1, quarterly: 3, yearly: 12 };
const RECURRING_KINDS = ['subscription', 'bill', 'income'];
const pad = number => String(number).padStart(2, '0');
// Bir sonraki vade. Ayın 31'i gibi günler kısa aylarda ayın son gününe çekilir, sonraki ayda yine 31'e döner.
function nextDue(date, period, anchor) {
  if (period === 'weekly') return addDays(date, 7);
  const [year, month] = date.split('-').map(Number);
  const target = new Date(year, month - 1 + PERIODS[period], 1, 12);
  const last = new Date(target.getFullYear(), target.getMonth() + 1, 0).getDate();
  return target.getFullYear() + '-' + pad(target.getMonth() + 1) + '-' + pad(Math.min(anchor, last));
}
const recurringList = data => rows(data.money?.recurring);
function saveRecurring(data, input) {
  book(data);
  const list = data.money.recurring = recurringList(data);
  const old = input?.id ? list.find(item => item.id === input.id) : undefined;
  if (input?.id && !old) throw new Error('Kayıt artık bulunamıyor.');
  const title = String(input?.title ?? '').trim().replace(/\s+/g, ' ').slice(0, 60);
  if (!title) throw new Error('Bir ad yaz.');
  if (!Object.hasOwn(PERIODS, input.period)) throw new Error('Ne sıklıkla ödendiğini seç.');
  if (!validDate(input.next)) throw new Error('Bir sonraki ödeme tarihini seç.');
  const kind = RECURRING_KINDS.includes(input.kind) ? input.kind : 'subscription';
  const walletId = input.walletId && data.money.wallets.some(wallet => wallet.id === input.walletId) ? input.walletId : '';
  const item = {
    id: old?.id || randomUUID(), title, kind, amount: amountOf(input.amount), period: input.period, next: input.next,
    // Vade günü: tarih elle değiştirilirse yeni güne göre, değişmezse eski düzenine göre sürer.
    day: old && old.next === input.next && Number.isInteger(old.day) ? old.day : Number(input.next.slice(8)),
    category: String(input.category ?? '').trim().slice(0, 40) || (kind === 'bill' ? 'Fatura' : kind === 'income' ? 'Diğer' : 'Abonelik'),
    walletId, note: String(input.note ?? '').trim().slice(0, 200), lastPaid: old?.lastPaid || ''
  };
  if (old) return Object.assign(old, item);
  if (list.length >= MAX_RECURRING) throw new Error('En fazla ' + MAX_RECURRING + ' düzenli ödeme tutabilirsin.');
  list.push(item);
  return item;
}
function removeRecurring(data, id) {
  book(data);
  data.money.recurring = recurringList(data).filter(item => item.id !== id);
}
// Vadeyi kapatır: "skip" değilse cüzdana gelir/gider kaydı yazar, sonra bir sonraki vadeye geçer.
function payRecurring(data, input, today) {
  book(data);
  const item = recurringList(data).find(row => row.id === input?.id);
  if (!item) throw new Error('Kayıt artık bulunamıyor.');
  let entry = null;
  if (!input.skip) {
    const wallet = data.money.wallets.find(row => row.id === item.walletId) || data.money.wallets[0];
    entry = saveEntry(data, { walletId: wallet.id, type: item.kind === 'income' ? 'income' : 'expense', amount: input.amount ?? item.amount,
      category: item.category, date: input.date || today, note: item.title });
    item.lastPaid = entry.date;
  }
  item.next = nextDue(item.next, item.period, Number.isInteger(item.day) ? item.day : Number(item.next.slice(8)));
  return { item, entry };
}
// Karşılaştırma için aylık karşılık: yıllık ödeme 12'ye bölünür, haftalık 52/12 ile çarpılır.
function monthlyAmount(item) {
  const factor = item.period === 'weekly' ? 52 / 12 : 1 / PERIODS[item.period];
  return Math.round(item.amount * factor * 100) / 100;
}

// --- Varlık defteri: nakit, altın, döviz, hisse gibi birikimlerin elle girilen değeri. Borçlar eksi sayılır.
const MAX_ASSETS = 100;
const ASSET_TYPES = ['cash', 'bank', 'gold', 'fx', 'stock', 'fund', 'crypto', 'property', 'other', 'debt'];
const assetList = data => rows(data.money?.assets);
const assetValue = asset => Math.round((Number(asset.quantity) || 0) * (Number(asset.price) || 0) * 100) / 100;
function saveAsset(data, input, today) {
  book(data);
  const list = data.money.assets = assetList(data);
  const old = input?.id ? list.find(item => item.id === input.id) : undefined;
  if (input?.id && !old) throw new Error('Varlık artık bulunamıyor.');
  const title = String(input?.title ?? '').trim().replace(/\s+/g, ' ').slice(0, 60);
  if (!title) throw new Error('Varlığa bir ad ver.');
  const number = value => Number(String(value ?? '').replace(',', '.'));
  const quantity = input.quantity === undefined || input.quantity === '' ? 1 : Math.round(number(input.quantity) * 1e6) / 1e6;
  if (!Number.isFinite(quantity) || quantity <= 0 || quantity > 1e12) throw new Error('Miktar sıfırdan büyük bir sayı olmalı.');
  const price = Math.round(number(input.price) * 10000) / 10000;
  if (!Number.isFinite(price) || price < 0 || price > 1e12) throw new Error('Geçerli bir değer gir.');
  const asset = { id: old?.id || randomUUID(), title, type: ASSET_TYPES.includes(input.type) ? input.type : 'other', quantity, price,
    unit: String(input.unit ?? '').trim().slice(0, 8), note: String(input.note ?? '').trim().slice(0, 200), history: rows(old?.history) };
  // Değerin günlük izi: aynı gün yeniden güncellenirse o günün kaydı değişir.
  const value = assetValue(asset);
  const last = asset.history.at(-1);
  if (last?.date === today) last.value = value;
  else if (!last || last.value !== value) asset.history.push({ date: today, value });
  if (asset.history.length > 400) asset.history.splice(0, asset.history.length - 400);
  if (old) return Object.assign(old, asset);
  if (list.length >= MAX_ASSETS) throw new Error('En fazla ' + MAX_ASSETS + ' varlık tutabilirsin.');
  list.push(asset);
  return asset;
}
function removeAsset(data, id) {
  book(data);
  data.money.assets = assetList(data).filter(item => item.id !== id);
}
const signed = asset => (asset.type === 'debt' ? -1 : 1) * assetValue(asset);
const netWorth = assets => Math.round(assets.reduce((sum, asset) => sum + signed(asset), 0) * 100) / 100;
// Toplam değerin zaman içindeki seyri: her tarihte, her varlığın o güne kadarki son bilinen değeri toplanır.
function worthHistory(assets, limit = 30) {
  const dates = [...new Set(assets.flatMap(asset => rows(asset.history).map(point => point.date)))].sort().slice(-limit);
  return dates.map(date => ({ date, value: Math.round(assets.reduce((sum, asset) => {
    const known = rows(asset.history).filter(point => point.date <= date).at(-1);
    return sum + (known ? (asset.type === 'debt' ? -1 : 1) * known.value : 0);
  }, 0) * 100) / 100 }));
}
module.exports = { MAX_WALLETS, migrateWallets, walletList, allEntries, saveWallet, removeWallet, saveEntry, removeEntry, saveSaving, moveSaving, savedBetween, sharedList, migrateSavingMoves, removeSaving, totals,
  PERIODS, recurringList, saveRecurring, removeRecurring, payRecurring, monthlyAmount, nextDue,
  ASSET_TYPES, assetList, assetValue, saveAsset, removeAsset, netWorth, worthHistory };
