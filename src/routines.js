// Günlük rutinler: her gün (ya da seçilen günlerde) yapılan işler ve sayılan şeyler (su, uyku, kalori…).
// Hesaplar hem ana süreçte hem ekranda kullanılır; kayıt değiştiren işlevler yalnızca ana süreçte çalışır.
const routineLogic = (() => {
  const node = typeof module !== 'undefined' && typeof require === 'function';
  const { dateKey, addDays } = node ? require('./repeat') : repeatDates;
  const MAX_ROUTINES = 60;
  const KEEP_DAYS = 800;
  // check: yapıldı/yapılmadı · count: hedefe ulaşana kadar say · limit: sınırı aşmamaya çalış
  const KINDS = ['check', 'count', 'limit'];
  const PARTS = ['morning', 'noon', 'evening', 'any'];
  const COLORS = ['gold', 'mint', 'sky', 'violet', 'rose', 'amber'];
  const ALL_DAYS = [1, 2, 3, 4, 5, 6, 0];
  const round = value => Math.round(value * 100) / 100;
  const weekday = key => new Date(key + 'T12:00:00').getDay();
  const validKey = key => typeof key === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(key) && dateKey(new Date(key + 'T12:00:00')) === key;
  const logOf = routine => routine.log && typeof routine.log === 'object' ? routine.log : {};

  // Rutinin sayılmaya başladığı gün: oluşturulduğu gün ya da (geriye dönük işaretlendiyse) ilk kaydı.
  function startOf(routine) {
    let first = validKey(routine.createdAt) ? routine.createdAt : '9999-12-31';
    for (const key of Object.keys(logOf(routine))) if (key < first) first = key;
    return first;
  }
  const isDue = (routine, date) => date >= startOf(routine) && (routine.days || ALL_DAYS).includes(weekday(date));
  function valueOf(routine, date) {
    const value = logOf(routine)[date];
    return typeof value === 'number' && Number.isFinite(value) ? value : null;
  }
  function isDone(routine, date) {
    const value = valueOf(routine, date);
    if (value === null) return false;
    if (routine.kind === 'limit') return value <= routine.target;
    return value >= (routine.kind === 'count' ? routine.target : 1);
  }
  // Isı haritası için 0-1 arası doluluk. Sınır aşıldıysa gün "yazıldı ama tutmadı" olarak soluk görünür.
  function ratioOf(routine, date) {
    const value = valueOf(routine, date);
    if (value === null) return 0;
    if (routine.kind === 'limit') return value <= routine.target ? 1 : .3;
    if (routine.kind === 'count') return Math.min(1, routine.target ? value / routine.target : 1);
    return value >= 1 ? 1 : 0;
  }
  // Seri: art arda tutulan (rutinin geçerli olduğu) günler. Bugün henüz yapılmadıysa seri bozulmuş sayılmaz.
  function streakOf(routine, today) {
    const start = startOf(routine);
    let best = 0, run = 0, current = 0;
    if (start > today) return { current: 0, best: 0 };
    for (let date = start, guard = 0; date <= today && guard < 4000; date = addDays(date, 1), guard++) {
      if (!(routine.days || ALL_DAYS).includes(weekday(date))) continue;
      if (isDone(routine, date)) { run += 1; best = Math.max(best, run); current = run; }
      else if (date === today) current = run;
      else { run = 0; current = 0; }
    }
    return { current, best };
  }
  // [from, to] aralığında tutma oranı. Bugün henüz yapılmadıysa paydaya katılmaz.
  function rateOf(routine, from, to, today = to) {
    let due = 0, done = 0;
    const first = startOf(routine);
    for (let date = from < first ? first : from, guard = 0; date <= to && guard < 4000; date = addDays(date, 1), guard++) {
      if (!(routine.days || ALL_DAYS).includes(weekday(date))) continue;
      const ok = isDone(routine, date);
      if (!ok && date === today) continue;
      due += 1;
      if (ok) done += 1;
    }
    return { due, done, percent: due ? Math.round(done / due * 100) : null };
  }
  function totalsOf(routine) {
    let days = 0, sum = 0, logged = 0;
    for (const key of Object.keys(logOf(routine))) {
      const value = valueOf(routine, key);
      if (value === null) continue;
      logged += 1;
      sum += value;
      if (isDone(routine, key)) days += 1;
    }
    return { days, logged, sum: round(sum), average: logged ? round(sum / logged) : 0 };
  }
  // Bir günün toplamı: o gün geçerli kaç rutin var, kaçı tamam.
  function dayProgress(routines, date) {
    let due = 0, done = 0;
    for (const routine of routines) {
      if (!isDue(routine, date)) continue;
      due += 1;
      if (isDone(routine, date)) done += 1;
    }
    return { due, done, ratio: due ? done / due : 0 };
  }
  const list = data => (Array.isArray(data.routines) ? data.routines : []).filter(item => item && typeof item === 'object' && typeof item.id === 'string');

  // ---- Buradan sonrası yalnızca ana süreçte kullanılır.
  function clean(input, old, today) {
    const { randomUUID } = require('node:crypto');
    const { noteIcon } = require('./note-format');
    const title = String(input?.title ?? '').trim().replace(/\s+/g, ' ').slice(0, 60);
    if (!title) throw new Error('Rutine bir ad ver.');
    const kind = KINDS.includes(input.kind) ? input.kind : 'check';
    const number = value => Number(String(value ?? '').replace(',', '.'));
    let target = 1;
    if (kind !== 'check') {
      target = round(number(input.target));
      if (!Number.isFinite(target) || target < (kind === 'limit' ? 0 : 0.01) || target > 1e6) {
        throw new Error(kind === 'limit' ? 'Sınır sıfır ya da daha büyük bir sayı olmalı.' : 'Günlük hedef sıfırdan büyük bir sayı olmalı.');
      }
    }
    let step = round(number(input.step));
    if (kind === 'check' || !Number.isFinite(step) || step <= 0 || step > 1e6) step = 1;
    const days = [...new Set((Array.isArray(input.days) ? input.days : ALL_DAYS).map(Number).filter(day => Number.isInteger(day) && day >= 0 && day <= 6))];
    if (!days.length) throw new Error('En az bir gün seç.');
    return {
      id: old?.id || randomUUID(), title, icon: noteIcon(input.icon), kind, target, step,
      unit: kind === 'check' ? '' : String(input.unit ?? '').trim().slice(0, 12),
      days: ALL_DAYS.filter(day => days.includes(day)), part: PARTS.includes(input.part) ? input.part : 'any',
      color: COLORS.includes(input.color) ? input.color : 'gold', note: String(input.note ?? '').trim().slice(0, 200),
      createdAt: old?.createdAt || today, log: old ? logOf(old) : {}
    };
  }
  function saveRoutine(data, input, today = dateKey()) {
    const routines = data.routines = list(data);
    const old = input?.id ? routines.find(item => item.id === input.id) : undefined;
    if (input?.id && !old) throw new Error('Rutin artık bulunamıyor.');
    const routine = clean(input, old, today);
    if (old) {
      // Tür değişirse eski kayıtlar yeni türe göre anlamını yitirir; yalnızca tür aynı kaldığında korunur.
      if (old.kind !== routine.kind && (old.kind === 'check' || routine.kind === 'check')) routine.log = {};
      Object.assign(old, routine);
      return old;
    }
    if (routines.length >= MAX_ROUTINES) throw new Error('En fazla ' + MAX_ROUTINES + ' rutin tutabilirsin. Yenisi için birini sil.');
    routines.push(routine);
    return routine;
  }
  // Şablon paketleri: birkaç rutini tek seferde ekler. Aynı adda rutin varsa atlar.
  function saveRoutines(data, inputs, today = dateKey()) {
    const added = [];
    const taken = new Set(list(data).map(item => item.title.toLocaleLowerCase('tr-TR')));
    for (const input of (Array.isArray(inputs) ? inputs : []).slice(0, 20)) {
      const name = String(input?.title ?? '').trim().toLocaleLowerCase('tr-TR');
      if (!name || taken.has(name)) continue;
      added.push(saveRoutine(data, { ...input, id: undefined }, today));
      taken.add(name);
    }
    return added;
  }
  function find(data, id) {
    const routine = list(data).find(item => item.id === id);
    if (!routine) throw new Error('Rutin artık bulunamıyor.');
    return routine;
  }
  function removeRoutine(data, id) {
    data.routines = list(data).filter(item => item.id !== id);
  }
  // Bir günün kaydını yazar. value: kesin değer (null kaydı siler) · delta: ekle/çıkar · done: işaretle/kaldır.
  function logRoutine(data, input, today = dateKey()) {
    const routine = find(data, input?.id);
    const date = input.date === undefined ? today : input.date;
    if (!validKey(date)) throw new Error('Geçerli bir gün seç.');
    if (date > today) throw new Error('İleri bir güne kayıt yazılamaz.');
    if (date < addDays(today, -KEEP_DAYS)) throw new Error('Bu kadar eski bir güne kayıt yazılamaz.');
    const log = routine.log = logOf(routine);
    if (routine.kind === 'check') {
      const on = input.done !== undefined ? Boolean(input.done) : input.value !== undefined ? Number(input.value) >= 1 : !log[date];
      if (on) log[date] = 1;
      else delete log[date];
      return routine;
    }
    let next;
    if (input.value === null || input.value === '') next = null;
    else if (input.value !== undefined) next = round(Number(String(input.value).replace(',', '.')));
    else if (input.delta !== undefined) next = round((valueOf(routine, date) || 0) + Number(input.delta));
    else throw new Error('Bir değer gir.');
    if (next !== null && (!Number.isFinite(next) || next > 1e7)) throw new Error('Geçerli bir sayı gir.');
    if (next !== null) next = Math.max(0, next);
    // Sayaçta sıfır "hiç yazılmadı" demektir; sınırda sıfır anlamlı bir kayıttır (ör. bugün hiç içmedim).
    if (next === null || (next === 0 && routine.kind === 'count')) delete log[date];
    else log[date] = next;
    return routine;
  }
  // İstatistik için: haftanın tutma oranı.
  function weekRate(data, from, to, today) {
    let due = 0, done = 0;
    for (const routine of list(data)) {
      const rate = rateOf(routine, from, to, today);
      due += rate.due;
      done += rate.done;
    }
    return due ? Math.round(done / due * 100) : null;
  }
  return { MAX_ROUTINES, KINDS, PARTS, COLORS, ALL_DAYS, list, startOf, isDue, valueOf, isDone, ratioOf, streakOf, rateOf, totalsOf, dayProgress,
    saveRoutine, saveRoutines, removeRoutine, logRoutine, weekRate };
})();

if (typeof module !== 'undefined') module.exports = routineLogic;
