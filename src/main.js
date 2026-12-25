const { app, BrowserWindow, ipcMain, session, clipboard, dialog, powerMonitor, globalShortcut, screen } = require('electron');
const fs = require('node:fs');
const path = require('node:path');
const { openStore } = require('./store');
const tasks = require('./tasks');
const todos = require('./todos');
const planning = require('./planning');
const notes = require('./notes');
const words = require('./words');
const trash = require('./trash');
const archive = require('./archive');
const money = require('./money');
const routines = require('./routines');
const mcp = require('./mcp');
const { randomBytes } = require('node:crypto');
const { logFocus, insights } = require('./insights');
const backup = require('./backup');
const { search } = require('./search');
const { reorderKind } = require('./order');
const { settings, editSettings, adoptDesign, saveProfile, loginOptions } = require('./settings');
const { createVault } = require('./vault');
const { createReminders } = require('./reminders');

const smoke = process.argv.includes('--smoke-test');
// PUSULA_PROFILE_DIR, geliştirme sırasında gerçek kullanıcı verisine dokunmadan ayrı bir profille çalışmayı sağlar.
const isolated = smoke || Boolean(process.env.PUSULA_PROFILE_DIR);
if (isolated) {
  const root = app.isPackaged ? path.dirname(process.execPath) : app.getAppPath();
  const dir = path.resolve(process.env.PUSULA_PROFILE_DIR || process.env.PUSULA_TEST_DIR || path.join(root, '.cache', 'smoke'));
  fs.mkdirSync(dir, { recursive: true });
  app.setPath('userData', dir);
}
app.commandLine.appendSwitch('lang', 'tr');
app.commandLine.appendSwitch('disable-background-networking');
app.commandLine.appendSwitch('disable-component-update');

let mainWindow;
let store;
let reminders;
let dictionary;
let baseDictionary;
let wordErrors;
let quiz;
let vault;
let appUnlocked = false;
let lastBackup = '';
let lastDay;
let restartRequired = false;
let quitting = false;
let idleTimer;
let clipboardTimer;
let quickWindow;
// Hızlı ekleme: her yerden Ctrl+Alt+Boşluk ile küçük bir pencere açar. Kilitliyken de yalnızca ekleme yapar.
function openQuick() {
  if (quickWindow && !quickWindow.isDestroyed()) { quickWindow.focus(); return; }
  quickWindow = safeWindow({ width: 560, height: 150, frame: false, resizable: false, alwaysOnTop: true, skipTaskbar: true, show: false, center: true });
  quickWindow.once('ready-to-show', () => { quickWindow.show(); quickWindow.focus(); });
  quickWindow.on('blur', () => { if (!quickWindow.isDestroyed()) quickWindow.close(); });
  quickWindow.loadFile(path.join(__dirname, 'quick.html')).catch(console.error);
}
function quickAction(action, input) {
  if (action === 'quickInfo') { const { theme, accent } = settings(store.read()); return { theme, accent }; }
  if (action === 'quickClose') { if (!quickWindow.isDestroyed()) quickWindow.close(); return; }
  if (action !== 'quickAdd') throw new Error('Bu işlem kullanılamıyor.');
  if (input?.kind === 'task') taskSave({ title: input.text, date: tasks.dateKey() });
  else store.change(data => { todos.saveTodo(data, { title: input?.text }); });
  refresh();
}
// Yapay zekâ bağlantısı (MCP): Ayarlar'dan açılır, varsayılan olarak kapalıdır. Test profilinde farklı bir kapı kullanılır.
let mcpServer, mcpError = '';
const mcpPort = () => isolated ? 47601 : 47600;
async function applyMcp() {
  if (mcpServer) { mcpServer.closeAllConnections?.(); await new Promise(done => mcpServer.close(done)); mcpServer = undefined; }
  mcpError = '';
  if (smoke || !settings(store.read()).mcp) return;
  if (!store.read().mcpToken) store.change(data => { data.mcpToken = randomBytes(24).toString('base64url'); });
  try {
    mcpServer = await mcp.createServer({ port: mcpPort(), token: store.read().mcpToken, host: {
      read: () => store.read(), run: (action, input) => actions.get(action)(input), unlocked: () => appUnlocked && !restartRequired,
      changed: refresh, version: app.getVersion() } });
  } catch (error) {
    mcpError = error.code === 'EADDRINUSE' ? 'Bağlantı kapısı başka bir program tarafından kullanılıyor.' : String(error.message);
  }
}
function applyQuickShortcut() {
  globalShortcut.unregister('Control+Alt+Space');
  if (!smoke && settings(store.read()).quickAdd) globalShortcut.register('Control+Alt+Space', openQuick);
}
function touchApplication() {
  clearTimeout(idleTimer);
  const minutes = settings(store.read()).appLockMinutes;
  if (appUnlocked && minutes) idleTimer = setTimeout(lockApplication, minutes * 60000).unref();
}
function showMain() {
  if (!mainWindow || mainWindow.isDestroyed()) return;
  if (mainWindow.isMinimized()) mainWindow.restore();
  mainWindow.show();
  mainWindow.focus();
}
const windowButtons = theme => ({ color: '#00000000', symbolColor: theme === 'light' ? '#3c3e4a' : '#c4c6d0', height: 40 });
function safeWindow(options) {
  const window = new BrowserWindow({
    icon: path.join(__dirname, 'icon.png'),
    ...options,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'), contextIsolation: true,
      nodeIntegration: false, sandbox: true, spellcheck: false
    }
  });
  window.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  window.webContents.on('will-navigate', event => event.preventDefault());
  return window;
}

function refresh() {
  if (appUnlocked && mainWindow && !mainWindow.isDestroyed()) mainWindow.webContents.send('pusula:refresh');
}
function lockApplication() {
  if (!appUnlocked) return;
  appUnlocked = false;
  clearTimeout(idleTimer);
  quiz = undefined;
  vault.lock();
  reminders?.invalidate();
  if (!mainWindow.isDestroyed()) mainWindow.webContents.send('pusula:app-locked');
}
function unlockApplication(credential) {
  if (appUnlocked) return;
  if (vault.status().created) vault.unlock(credential.pin);
  else vault.setup(credential);
  vault.lock();
  appUnlocked = true;
  touchApplication();
  reminders?.resume();
}
function taskSave(input) {
  const before = store.read().tasks.find(task => task.id === input.id);
  const task = store.change(data => tasks.saveTask(data, input));
  if (before && (before.date !== task.date || before.time !== task.time || before.reminder !== task.reminder)) {
    reminders?.reset(task.id);
  }
}
const imagesDirectory = () => path.join(app.getPath('userData'), 'images');
function updateWordCard() {
  const now = Date.now();
  if (!words.dueForRotation(store.read(), dictionary, now)) return false;
  store.change(data => words.rotate(data, dictionary, now));
  return true;
}
function reloadDictionary() {
  const imported = words.mergeWords([store.read().importedWords || []]);
  dictionary = new Map(baseDictionary);
  for (const [key, word] of imported) dictionary.set(key, word);
}
async function importWordFiles() {
  const choice = await dialog.showOpenDialog(mainWindow, {
    title: 'Kelime dosyalarını seç', properties: ['openFile', 'multiSelections'],
    filters: [{ name: 'JSON kelime dosyaları', extensions: ['json'] }]
  });
  if (choice.canceled || !appUnlocked) return null;
  const files = choice.filePaths.map(filename => {
    try {
      if (fs.statSync(filename).size <= 20 * 1024 * 1024) return fs.readFileSync(filename);
    } catch (error) { console.error(error); }
    return undefined;
  });
  const report = store.change(data => words.importWords(data, dictionary, files));
  reloadDictionary();
  return report;
}
const profile = () => app.getPath('userData');
const defaultBackupRoot = () => isolated ? path.join(profile(), 'yedekler') : path.join(app.getPath('documents'), 'Pusula Yedekler');
// Kullanıcı Ayarlar'dan başka bir yedek klasörü seçebilir. Ayrı test profilinde her zaman profilin içi kullanılır.
const backupRoot = () => (!isolated && store.read().backupDir) || defaultBackupRoot();
function cleanImages() {
  try { trash.cleanImages(store.read(), imagesDirectory()); }
  catch (error) { console.error(error); }
}
function cleanTrash() {
  if (!trash.expired(store.read())) return false;
  store.change(data => trash.purge(data));
  cleanImages();
  return true;
}
function migrateProfile() {
  store.migrate(data => {
    const movedTasks = todos.migrateUndatedTasks(data);
    const updatedTrash = trash.migrateRetention(data);
    const archivedDone = archive.migrateArchive(data);
    const archivedTasks = tasks.archiveCompletedTasks(data);
    const orderedNotes = notes.orderNotes(data);
    const reviews = words.scheduleReviews(data);
    const redesigned = adoptDesign(data);
    const wallets = money.migrateWallets(data);
    const savingMoves = money.migrateSavingMoves(data, tasks.dateKey());
    return savingMoves || movedTasks || updatedTrash || archivedDone || archivedTasks || orderedNotes || reviews || redesigned || wallets;
  });
}
function applyLogin(enabled) {
  if (isolated || process.platform !== 'win32') return;
  app.setLoginItemSettings(loginOptions({
    packaged: app.isPackaged, executable: process.execPath, project: app.getAppPath(), enabled
  }));
}
function backupNow() {
  cleanTrash();
  lastBackup = backup.writeBackup(backupRoot(), profile(), store.read());
  return lastBackup;
}
function dailyBackup() {
  if (restartRequired) return;
  const day = tasks.dateKey();
  if (lastBackup === day) return;
  try {
    backup.recoverBackups(backupRoot());
    if (backup.names(backupRoot()).includes(day)) lastBackup = day;
    else backupNow();
  } catch (error) { console.error(error); }
}
async function restoreBackup(single) {
  const choice = await dialog.showOpenDialog(mainWindow, single
    ? { title: 'Dışa aktarılmış Pusula dosyasını seç', properties: ['openFile'], filters: [{ name: 'Pusula dışa aktarım dosyası', extensions: ['json'] }] }
    : { title: 'Pusula yedek klasörünü seç', defaultPath: backupRoot(), properties: ['openDirectory'] });
  if (choice.canceled || !appUnlocked) return false;
  vault.lock();
  try {
    if (single) backup.importFile(choice.filePaths[0], profile());
    else backup.restoreBackup(choice.filePaths[0], profile());
  } catch (error) {
    if (!fs.existsSync(path.join(profile(), '.restore-pending'))) throw error;
    try { backup.resumeRestore(profile()); }
    catch (resumeError) {
      restartRequired = true;
      console.error(resumeError);
      throw new Error('Geri yükleme yarıda kaldı. Devam etmek için Pusula’yı yeniden başlat.');
    }
  }
  store.reload();
  reloadDictionary();
  migrateProfile();
  quiz = undefined;
  cleanTrash();
  cleanImages();
  reminders?.invalidate();
  applyLogin(settings(store.read()).launchAtLogin);
  return true;
}
const actions = new Map([
  ['state', () => {
    updateWordCard();
    const data = store.read();
    const wordSummary = words.summary(data, dictionary, Date.now());
    return {
      tasks: data.tasks, todos: data.todos || [], notes: data.notes || [], settings: settings(data),
      profile: data.profile || null,
      noteFolders: data.noteFolders || [],
      todoGroups: data.todoGroups || [],
      countdowns: data.countdowns || [], attendance: data.attendance || [], goals: data.goals || [],
      trash: (data.trash || []).map(row => ({ ...row, expiresAt: trash.expiresAt(data, row) })),
      archive: data.archive || [],
      money: (() => {
        const assets = money.assetList(data);
        const value = list => Math.round(list.reduce((sum, asset) => sum + money.assetValue(asset), 0) * 100) / 100;
        return { wallets: money.walletList(data), shared: money.sharedList(data),
          recurring: money.recurringList(data).map(item => ({ ...item, monthly: money.monthlyAmount(item) })),
          assets: assets.map(asset => ({ ...asset, value: money.assetValue(asset) })),
          worth: { net: money.netWorth(assets), assets: value(assets.filter(asset => asset.type !== 'debt')), debts: value(assets.filter(asset => asset.type === 'debt')),
            history: money.worthHistory(assets) } };
      })(),
      routines: routines.list(data),
      focus: (data.focus || []).slice(-60),
      insights: insights(data, wordSummary),
      words: wordSummary, wordErrors
    };
  }],
  ['appAuthStatus', () => {
    const { created, lockedUntil, kind } = vault.status();
    const { theme, accent } = settings(store.read());
    return { created, lockedUntil, kind, theme, accent };
  }],
  ['appAuthUnlock', unlockApplication],
  ['activity', touchApplication],
  ['profileSave', input => store.change(data => saveProfile(data, input))],
  ['reorder', input => store.change(data => reorderKind(data, input))],
  ['vaultMove', input => vault.move(input)],
  ['search', query => search(store.read(), dictionary, String(query ?? '').slice(0, 300))],
  ['settingsSave', patch => {
    store.change(data => editSettings(data, patch));
    if (patch.trashDays) cleanTrash();
    if (patch.theme && mainWindow && !mainWindow.isDestroyed()) mainWindow.setTitleBarOverlay(windowButtons(settings(store.read()).theme));
    if (typeof patch.launchAtLogin === 'boolean') applyLogin(settings(store.read()).launchAtLogin);
    if (typeof patch.quickAdd === 'boolean') applyQuickShortcut();
    if (typeof patch.mcp === 'boolean') return applyMcp();
    touchApplication();
  }],
  ...['countdowns', 'attendance', 'goals'].flatMap(kind => [
    [kind + 'Save', input => store.change(data => planning.savePlan(data, kind, input))],
    [kind + 'Remove', id => store.change(data => planning.removePlan(data, kind, id))]
  ]),
  ['attendanceLog', ({ id, change }) => store.change(data => planning.logAbsence(data, id, change))],
  ['walletSave', input => store.change(data => money.saveWallet(data, input))],
  ['walletRemove', id => store.change(data => money.removeWallet(data, id))],
  ['moneySave', input => store.change(data => money.saveEntry(data, input))],
  ['moneyRemove', id => store.change(data => money.removeEntry(data, id))],
  ['savingSave', input => store.change(data => money.saveSaving(data, input))],
  ['savingMove', input => store.change(data => money.moveSaving(data, input, tasks.dateKey()))],
  ['savingRemove', id => store.change(data => money.removeSaving(data, id))],
  ['recurringSave', input => store.change(data => money.saveRecurring(data, input))],
  ['recurringRemove', id => store.change(data => money.removeRecurring(data, id))],
  ['recurringPay', input => store.change(data => money.payRecurring(data, input, tasks.dateKey()))],
  ['assetSave', input => store.change(data => money.saveAsset(data, input, tasks.dateKey()))],
  ['assetRemove', id => store.change(data => money.removeAsset(data, id))],
  ['routineSave', input => store.change(data => routines.saveRoutine(data, input, tasks.dateKey()))],
  ['routineSaveMany', inputs => store.change(data => routines.saveRoutines(data, inputs, tasks.dateKey()))],
  ['routineRemove', id => store.change(data => routines.removeRoutine(data, id))],
  ['routineLog', input => store.change(data => routines.logRoutine(data, input, tasks.dateKey()))],
  ['focusLog', input => store.change(data => logFocus(data, input))],
  ['goalToggle', id => store.change(data => planning.toggleGoal(data, id))],
  ['goalProgress', input => store.change(data => planning.goalProgress(data, input))],
  ['goalStep', input => store.change(data => planning.goalStep(data, input))],
  ['backupStatus', () => ({ date: backup.names(backupRoot())[0] || null, folder: backupRoot(), custom: backupRoot() !== defaultBackupRoot() })],
  ['backupNow', backupNow],
  ['backupRestore', () => restoreBackup(false)],
  ['backupImport', () => restoreBackup(true)],
  ['backupFolder', async reset => {
    if (isolated) throw new Error('Test profilinde yedek klasörü değiştirilemez.');
    if (reset) { store.change(data => { delete data.backupDir; }); return true; }
    const choice = await dialog.showOpenDialog(mainWindow, { title: 'Yedeklerin tutulacağı klasörü seç', properties: ['openDirectory', 'createDirectory'] });
    if (choice.canceled || !appUnlocked) return false;
    store.change(data => { data.backupDir = choice.filePaths[0]; });
    lastBackup = '';
    return true;
  }],
  ['backupExport', async () => {
    const choice = await dialog.showSaveDialog(mainWindow, { title: 'Pusula verilerini tek dosyaya aktar',
      defaultPath: path.join(app.getPath('documents'), 'pusula-' + tasks.dateKey() + '.json'), filters: [{ name: 'Pusula dışa aktarım dosyası', extensions: ['json'] }] });
    if (choice.canceled || !appUnlocked) return false;
    cleanTrash();
    backup.exportFile(choice.filePath, profile(), store.read());
    return true;
  }],
  ['quickOpen', openQuick],
  ['mcpInfo', () => ({ enabled: settings(store.read()).mcp, running: Boolean(mcpServer), error: mcpError,
    url: 'http://127.0.0.1:' + mcpPort() + '/mcp', token: store.read().mcpToken || '' })],
  ['mcpNewToken', async () => { store.change(data => { data.mcpToken = randomBytes(24).toString('base64url'); }); await applyMcp(); }],
  ['copyText', value => { clipboard.writeText(String(value ?? '').slice(0, 2000)); }],
  ['noteExport', async ({ id, format }) => {
    const note = (store.read().notes || []).find(item => item.id === id);
    if (!note) throw new Error('Önce sayfayı kaydet.');
    const pdf = format === 'pdf';
    const name = note.title.replace(/[\\/:*?"<>|]/g, ' ').trim().slice(0, 80) || 'not';
    const choice = await dialog.showSaveDialog(mainWindow, { title: 'Sayfayı dışa aktar',
      defaultPath: path.join(app.getPath('documents'), name + (pdf ? '.pdf' : '.md')),
      filters: [pdf ? { name: 'PDF', extensions: ['pdf'] } : { name: 'Markdown', extensions: ['md'] }] });
    if (choice.canceled || !appUnlocked) return false;
    fs.writeFileSync(choice.filePath, pdf ? await mainWindow.webContents.printToPDF({ printBackground: false, pageSize: 'A4' })
      : notes.noteMarkdown(note));
    return true;
  }],
  ['noteRestoreVersion', input => store.change(data => notes.restoreVersion(data, input))],
  ['trashRestore', ({ type, id }) => {
    store.change(data => trash.restore(data, type, id));
    cleanImages();
    if (type === 'task') reminders?.reset(id);
  }],
  ['trashEmpty', () => {
    store.change(data => { data.trash = []; });
    cleanImages();
  }],
  ['vaultStatus', () => vault.status()],
  ['vaultSetup', input => vault.setup(input)],
  ['vaultUnlock', pin => vault.unlock(pin)],
  ['vaultChangePin', input => vault.changePin(input)],
  ['vaultLock', () => vault.lock()],
  ['vaultTouch', () => vault.touch()],
  ['vaultList', () => vault.list()],
  ['vaultReveal', id => vault.password(id)],
  ['vaultCopy', id => {
    const secret = vault.password(id);
    clipboard.writeText(secret);
    clearTimeout(clipboardTimer);
    // Kopyalanan şifre 30 saniye sonra panodan silinir (pano hâlâ o şifreyi tutuyorsa).
    clipboardTimer = setTimeout(() => { if (clipboard.readText() === secret) clipboard.clear(); }, 30000);
  }],
  ['vaultSave', input => vault.upsert(input)],
  ['vaultDelete', id => vault.delete(id)],
  ['wordAnswer', input => store.change(data => words.answerCard(data, dictionary, input, Date.now()))],
  ['wordImport', importWordFiles],
  ['wordForget', key => store.change(data => words.forget(data, dictionary, key, Date.now()))],
  ['wordMore', () => store.change(data => words.studyMore(data, dictionary, Date.now()))],
  ['testStart', options => {
    quiz = words.newTest(store.read(), dictionary, options);
    return { id: quiz.id, insufficient: quiz.insufficient, mistakes: quiz.mistakes,
      words: quiz.words.map(word => ({ prompt: word.prompt, options: word.options })) };
  }],
  ['testFinish', ({ id, answers }) => {
    if (!quiz || id !== quiz.id) throw new Error('Bu testin oturumu sona erdi.');
    const result = store.change(data => words.finishTest(data, dictionary, quiz, answers, Date.now()));
    quiz = undefined;
    return result;
  }],
  ['noteSave', input => {
    const note = store.change(data => notes.saveNote(data, input, imagesDirectory()));
    cleanImages();
    return note;
  }],
  ['noteFolderSave', input => store.change(data => notes.saveFolder(data, input))],
  ['noteFolderRemove', id => store.change(data => notes.removeFolder(data, id))],
  ['noteMove', input => store.change(data => notes.moveNote(data, input))],
  ['noteArrange', input => store.change(data => notes.arrangeNote(data, input))],
  ['notePatch', input => store.change(data => notes.patchNote(data, input))],
  ['noteImage', id => notes.readImage(imagesDirectory(), id)],
  ['noteDelete', id => store.change(data => trash.discardNote(data, id))],
  ['todoSave', input => store.change(data => todos.saveTodo(data, input))],
  ['todoComplete', id => store.change(data => archive.archive(data, 'todo', id))],
  ['todoDelete', id => store.change(data => trash.discard(data, 'todo', id))],
  ['todoStep', input => store.change(data => todos.toggleStep(data, input))],
  ['todoSchedule', input => store.change(data => todos.scheduleTodo(data, input))],
  ['archiveRestore', ({ type, id }) => {
    store.change(data => archive.unarchive(data, type, id));
    if (type === 'task') reminders?.reset(id);
  }],
  ['archiveRemove', ({ type, id }) => store.change(data => archive.removeArchived(data, type, id))],
  ['archiveClear', () => store.change(data => { data.archive = []; })],
  ['todoMove', input => store.change(data => todos.moveTodo(data, input))],
  ['todoGroupSave', input => store.change(data => todos.saveGroup(data, input))],
  ['todoGroupRemove', id => store.change(data => todos.removeGroup(data, id))],
  ['todoGroupAssign', input => store.change(data => todos.assignGroup(data, input))],
  ['taskSave', taskSave],
  ['taskMove', ({ id, date }) => {
    const task = store.read().tasks.find(item => item.id === id);
    if (task && date !== task.date) taskSave({ ...task, date });
  }],
  ['taskComplete', id => {
    store.change(data => tasks.completeTask(data, id));
    reminders?.reset(id);
  }],
  ['taskDelete', id => {
    store.change(data => trash.discard(data, 'task', id));
    reminders?.reset(id);
  }]
]);

async function start() {
  // Kaynaktan çalışan sürüm ayrı kimlik kullanır; yoksa Windows, kurulu Pusula'yı görev çubuğunda Electron adı ve simgesiyle gösterir.
  app.setAppUserModelId(app.isPackaged ? 'local.pusula.app' : 'local.pusula.app.dev');
  session.defaultSession.webRequest.onBeforeRequest(
    { urls: ['http://*/*', 'https://*/*', 'ws://*/*', 'wss://*/*', 'ftp://*/*'] },
    (_details, callback) => callback({ cancel: true })
  );
  session.defaultSession.setPermissionRequestHandler((_contents, _permission, callback) => callback(false));
  backup.resumeRestore(profile());
  store = openStore(profile());
  migrateProfile();
  cleanTrash();
  cleanImages();
  lastDay = tasks.dateKey();
  const directories = app.isPackaged
    ? [path.join(process.resourcesPath, 'data'), path.join(path.dirname(process.execPath), 'data')]
    : [path.join(app.getAppPath(), 'data')];
  ({ dictionary: baseDictionary, errors: wordErrors } = words.loadWords(directories));
  reloadDictionary();
  // Kenar çubuğundaki bütün bölümler görünsün diye pencere, ekran elverdiğince yüksek açılır.
  const area = screen.getPrimaryDisplay().workAreaSize;
  // Windows çerçevesi yok: küçült, büyüt ve kapat düğmeleri uygulamanın üst şeridine gömülür, renkleri temaya uyar.
  const theme = settings(store.read()).theme;
  mainWindow = safeWindow({ width: Math.min(1320, area.width), height: Math.min(950, area.height), minWidth: 720, minHeight: 510, show: false, autoHideMenuBar: true,
    titleBarStyle: 'hidden', titleBarOverlay: windowButtons(theme), backgroundColor: theme === 'light' ? '#ededf1' : '#08090b' });
  vault = createVault(path.join(app.getPath('userData'), 'vault.json'), () => {
    if (!mainWindow.isDestroyed()) mainWindow.webContents.send('pusula:vault-lock');
  }, Date.now, () => settings(store.read()).vaultLockMinutes * 60000);
  mainWindow.on('hide', lockApplication);
  mainWindow.removeMenu();
  mainWindow.on('close', event => {
    if (smoke || quitting || !settings(store.read()).closeToTray) return;
    event.preventDefault();
    mainWindow.hide();
  });
  ipcMain.handle('pusula:action', (event, action, input) => {
    if (restartRequired) throw new Error('Geri yüklemeyi tamamlamak için Pusula’yı yeniden başlat.');
    if (!event.senderFrame || event.senderFrame !== event.sender.mainFrame) throw new Error('Bu işlem kullanılamıyor.');
    if (appUnlocked && reminders?.has(event.sender)) return reminders.handle(event.sender, action, input);
    if (quickWindow && !quickWindow.isDestroyed() && event.sender === quickWindow.webContents) return quickAction(action, input);
    if (event.sender !== mainWindow.webContents || !actions.has(action)) {
      throw new Error('Bu işlem kullanılamıyor.');
    }
    if (!appUnlocked && !['appAuthStatus', 'appAuthUnlock'].includes(action)) throw new Error('Önce Pusula’nın kilidini aç.');
    return actions.get(action)(input);
  });
  if (smoke) {
    setTimeout(() => app.exit(1), 20000).unref();
    mainWindow.webContents.on('render-process-gone', (_event, info) => {
      if (info.reason !== 'clean-exit') app.exit(1);
    });
  }
  await mainWindow.loadFile(path.join(__dirname, 'index.html'));
  if (!smoke) {
    reminders = createReminders({ store, safeWindow, showMain, refresh, isLocked: () => !appUnlocked,
      ring: alarm => { if (!mainWindow.isDestroyed()) mainWindow.webContents.send('pusula:alarm', alarm); } });
    powerMonitor.on('lock-screen', lockApplication);
    applyQuickShortcut();
    applyMcp().catch(console.error);
    applyLogin(settings(store.read()).launchAtLogin);
    showMain();
    reminders.start();
    dailyBackup();
    setInterval(dailyBackup, 60000).unref();
    setInterval(() => {
      if (restartRequired) return;
      try {
        const rotated = updateWordCard();
        const purged = cleanTrash();
        const date = tasks.dateKey();
        if (rotated || purged || date !== lastDay) refresh();
        lastDay = date;
      }
      catch (error) { console.error(error); }
    }, 5000).unref();
    return;
  }
  const ready = await mainWindow.webContents.executeJavaScript(`
    new Promise(resolve => {
      const deadline = Date.now() + 5000;
      const timer = setInterval(() => {
        const ready = document.body.dataset.ready === 'true' && Boolean(document.querySelector('h1'));
        if (ready || Date.now() >= deadline) { clearInterval(timer); resolve(ready); }
      }, 50);
    })
  `);
  app.exit(ready ? 0 : 1);
}
if (!app.requestSingleInstanceLock()) app.exit(smoke ? 1 : 0);
else {
  app.on('second-instance', showMain);
  app.on('before-quit', () => { quitting = true; vault?.lock(); });
  app.on('will-quit', () => globalShortcut.unregisterAll());
  app.on('window-all-closed', () => app.quit());
  app.whenReady().then(start).catch(error => {
    console.error(error);
    app.exit(1);
  });
}
