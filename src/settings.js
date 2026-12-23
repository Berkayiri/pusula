const defaults = {
  theme: 'dark', accent: 'gold', density: 'comfortable', fontSize: 'normal', reduceMotion: false,
  wordDailyGoal: 10, wordRecall: true, launchAtLogin: true, closeToTray: true, quickAdd: true, startPage: 'today',
  appLockMinutes: 15, vaultLockMinutes: 5, weekStart: 1,
  defaultReminderTime: '09:00', alarmSound: 'chime', alarmVolume: 60,
  showQuote: true, showWord: true, showUpcoming: true, showCountdown: true, showDone: true, showRoutine: true, showPayments: true,
  navCollapsed: false, navClosed: [],
  trashDays: 7, moneyHistory: 15, calendarView: 'month', focusWork: 25, focusRest: 5, todayOrder: ['routine', 'word', 'upcoming', 'countdown'], tourSeen: false, mcp: false,
  shortcuts: { newTodo: 'Ctrl+N', newNote: 'Ctrl+Shift+N', search: 'Ctrl+F', focus: 'Ctrl+Shift+O', money: 'Ctrl+Shift+G', stats: 'Ctrl+Shift+E', routines: 'Ctrl+Shift+U' }
};
// Kısayol: Ctrl veya Alt ile bir harf, rakam ya da F tuşu. Yazı yazarken kullanılan birleşimler ayrılmıştır.
const SHORTCUT = /^(?:Ctrl\+)?(?:Alt\+)?(?:Shift\+)?(?:[A-Z0-9]|F(?:[1-9]|1[0-2]))$/;
const RESERVED = new Set(['Ctrl+A', 'Ctrl+B', 'Ctrl+C', 'Ctrl+I', 'Ctrl+P', 'Ctrl+R', 'Ctrl+S', 'Ctrl+U', 'Ctrl+V', 'Ctrl+W', 'Ctrl+X', 'Ctrl+Y', 'Ctrl+Z',
  'Ctrl+Shift+Z', 'Ctrl+Shift+I', 'Ctrl+Shift+R', 'Alt+F4', ...'123456789'.split('').map(digit => 'Ctrl+' + digit)]);
function editShortcuts(current, patch) {
  const next = { ...current };
  for (const key of Object.keys(defaults.shortcuts)) {
    if (patch[key] === undefined) continue;
    const combo = patch[key] === null ? defaults.shortcuts[key] : String(patch[key]);
    if (!SHORTCUT.test(combo) || !/^(Ctrl|Alt)\+|^F\d/.test(combo)) throw new Error('Kısayol Ctrl veya Alt ile bir harf, rakam ya da F tuşundan oluşmalı.');
    if (RESERVED.has(combo)) throw new Error(combo + ' başka bir iş için ayrılmış. Farklı bir kısayol seç.');
    next[key] = combo;
  }
  if (new Set(Object.values(next)).size !== Object.keys(next).length) throw new Error('Bu kısayol başka bir işlemde kullanılıyor.');
  return next;
}
const choices = {
  theme: ['dark', 'light'], accent: ['gold', 'emerald', 'ocean', 'berry', 'iris'],
  density: ['comfortable', 'compact'], fontSize: ['normal', 'large'], wordDailyGoal: [5, 10, 15, 20],
  startPage: ['today', 'todos', 'calendar', 'routines', 'notes', 'goals', 'money'],
  appLockMinutes: [0, 5, 15, 30, 60], vaultLockMinutes: [1, 2, 5, 10, 15], weekStart: [1, 0],
  defaultReminderTime: ['07:00', '08:00', '09:00', '10:00', '12:00'],
  alarmSound: ['chime', 'pulse', 'soft'], alarmVolume: [30, 60, 100],
  trashDays: [1, 7, 30], calendarView: ['month', 'week', 'day'], moneyHistory: [15, 30, 50, 100, 250]
};
// Pomodoro süreleri dakika olarak serbestçe yazılır; yalnızca tam sayı ve bu aralıklar kabul edilir.
const ranges = { focusWork: [1, 600], focusRest: [1, 120] };
const toggles = ['tourSeen', 'mcp', 'wordRecall', 'launchAtLogin', 'closeToTray', 'quickAdd', 'reduceMotion', 'showQuote', 'showWord', 'showUpcoming', 'showCountdown', 'showDone', 'showRoutine', 'showPayments', 'navCollapsed'];
// Sol menüde kapatılabilen gruplar.
const NAV_GROUPS = ['day', 'focus', 'know', 'track'];
const PHOTO = /^data:image\/(?:png|jpeg|webp);base64,[A-Za-z0-9+/]+={0,2}$/;

function settings(data) {
  const saved = data.settings || {};
  // Sonradan eklenen Bugün kartları, eski kayıtlı sıranın başına eklenir.
  const kept = (Array.isArray(saved.todayOrder) ? saved.todayOrder : []).filter(key => defaults.todayOrder.includes(key));
  const todayOrder = [...defaults.todayOrder.filter(key => !kept.includes(key)), ...kept];
  return { ...defaults, ...saved, todayOrder, navClosed: (Array.isArray(saved.navClosed) ? saved.navClosed : []).filter(key => NAV_GROUPS.includes(key)),
    shortcuts: { ...defaults.shortcuts, ...saved.shortcuts } };
}
function editSettings(data, patch) {
  const current = settings(data);
  for (const [key, allowed] of Object.entries(choices)) if (allowed.includes(patch[key])) current[key] = patch[key];
  for (const key of toggles) if (typeof patch[key] === 'boolean') current[key] = patch[key];
  for (const [key, [low, high]] of Object.entries(ranges)) {
    if (patch[key] === undefined) continue;
    if (!Number.isInteger(patch[key]) || patch[key] < low || patch[key] > high) throw new Error('Süre ' + low + ' ile ' + high + ' dakika arasında olmalı.');
    current[key] = patch[key];
  }
  const order = patch.todayOrder;
  // Sıra, bilinen kartların tekrarsız bir dizilişi olmalı; listede olmayan kartlar başa eklenir.
  if (Array.isArray(order) && order.length && new Set(order).size === order.length &&
    order.every(key => defaults.todayOrder.includes(key))) current.todayOrder = [...order];
  if (Array.isArray(patch.navClosed)) current.navClosed = NAV_GROUPS.filter(key => patch.navClosed.includes(key));
  if (patch.shortcuts && typeof patch.shortcuts === 'object') current.shortcuts = editShortcuts(current.shortcuts, patch.shortcuts);
  data.settings = current;
}
// v2 tasarımına bir kez geçirir. Sonrasında kullanıcının seçtiği tema ve renk korunur.
function adoptDesign(data) {
  if (data.designVersion >= 2) return false;
  if (data.settings) Object.assign(data.settings, { theme: 'dark', accent: 'gold' });
  data.designVersion = 2;
  return true;
}
function saveProfile(data, input) {
  const name = String(input?.name ?? '').trim().replace(/\s+/g, ' ').slice(0, 60);
  if (!name) throw new Error('Adını yaz.');
  let photo = data.profile?.photo || '';
  if (input.photo === '') photo = '';
  else if (input.photo !== undefined) {
    if (typeof input.photo !== 'string' || input.photo.length > 400000 || !PHOTO.test(input.photo)) {
      throw new Error('Fotoğraf biçimi desteklenmiyor veya dosya çok büyük.');
    }
    photo = input.photo;
  }
  data.profile = { name, photo };
  return data.profile;
}
function loginOptions({ packaged, executable, project, enabled }) {
  return {
    openAtLogin: enabled, name: 'local.pusula.app', path: executable,
    args: packaged ? [] : [project]
  };
}
module.exports = { settings, editSettings, adoptDesign, saveProfile, loginOptions };
