const path = require('node:path');
const { Notification, nativeImage, Tray, Menu, app } = require('electron');
const { dueTasks, missedTasks, missedAlarm, snooze } = require('./reminder-logic');
const { settings } = require('./settings');
const { completeTask } = require('./tasks');

function createReminders({ store, safeWindow, showMain, refresh, isLocked, ring }) {
  const windows = new Map();
  const shown = new Set();
  const rang = new Set();
  const fallback = () => settings(store.read()).defaultReminderTime;
  const notifications = new Set();
  const lockedAlerts = new Set();
  const tray = new Tray(nativeImage.createFromPath(path.join(__dirname, 'icon.png')));
  tray.setToolTip('Pusula');
  tray.setContextMenu(Menu.buildFromTemplate([
    { label: 'Aç', click: showMain },
    { label: 'Çıkış', click: () => app.quit() }
  ]));
  tray.on('double-click', showMain);

  function rows(contents) {
    const entry = windows.get(contents.id);
    if (!entry) return [];
    return entry.ids.map(id => store.read().tasks.find(task => task.id === id))
      .filter(task => task && !task.done && task.reminder);
  }
  function notify(task, window) {
    if (!Notification.isSupported()) return;
    const notification = new Notification({ title: 'Pusula · Görev hatırlatıcısı', body: task.title,
      icon: path.join(__dirname, 'icon.png') });
    notifications.add(notification);
    notification.on('close', () => notifications.delete(notification));
    notification.on('failed', () => notifications.delete(notification));
    notification.on('click', () => { if (!window.isDestroyed()) window.show(); });
    notification.show();
  }
  function show(tasks, missed) {
    if (!tasks.length) return;
    const window = safeWindow({
      title: missed ? 'Kaçırılan hatırlatıcılar' : 'Görev hatırlatıcısı',
      width: 490, height: missed ? 460 : 300, minWidth: 390, minHeight: 240,
      alwaysOnTop: true, show: false, autoHideMenuBar: true
    });
    window.removeMenu();
    const key = window.webContents.id;
    const now = Date.now();
    // Kilitliyken çalmış alarm, kilit açılınca ikinci kez çalmaz.
    const alarm = tasks.some(task => task.alarm && !rang.has(task.id));
    const late = tasks.some(task => missedAlarm(task, now, fallback()));
    for (const task of tasks) if (task.alarm) rang.add(task.id);
    windows.set(key, { window, ids: tasks.map(task => task.id), missed, alarm, late });
    window.on('closed', () => windows.delete(key));
    window.once('ready-to-show', () => {
      if (isLocked()) return;
      window.show();
      if (alarm) window.focus();
    });
    window.loadFile(path.join(__dirname, 'reminder.html')).catch(error => {
      if (!window.isDestroyed()) {
        console.error(error);
        window.close();
      }
    });
    for (const task of tasks) {
      shown.add(task.id);
      if (!missed) notify(task, window);
    }
  }
  function tick() {
    const due = dueTasks(store.read().tasks, Date.now(), fallback());
    if (isLocked()) {
      const alarms = due.filter(task => task.alarm && !rang.has(task.id));
      if (alarms.length) {
        // Kilitliyken görev başlığı gösterilmez: Pusula öne gelir, alarm çalar ve PIN ister.
        for (const task of alarms) rang.add(task.id);
        const { alarmSound, alarmVolume } = settings(store.read());
        showMain();
        ring({ sound: alarmSound, volume: alarmVolume, late: alarms.some(task => missedAlarm(task, Date.now(), fallback())) });
      }
      const unannounced = due.filter(task => !lockedAlerts.has(task.id));
      if (unannounced.length && Notification.isSupported()) {
        const notification = new Notification({ title: 'Pusula · Hatırlatıcı', body: 'Hatırlatıcıları görmek için Pusula’nın kilidini aç.' });
        notification.on('click', showMain);
        notifications.add(notification);
        notification.on('close', () => notifications.delete(notification));
        notification.on('failed', () => notifications.delete(notification));
        notification.show();
        for (const task of unannounced) lockedAlerts.add(task.id);
      }
      return;
    }
    for (const task of due) {
      if (!shown.has(task.id)) show([task], false);
    }
  }
  function invalidate() {
    shown.clear();
    for (const { window } of windows.values()) window.close();
    for (const notification of notifications) notification.close();
    notifications.clear();
  }
  return {
    start() {
      tick();
      setInterval(tick, 10000).unref();
    },
    resume() {
      invalidate();
      lockedAlerts.clear();
      show(missedTasks(store.read().tasks, Date.now(), fallback()), true);
      tick();
    },
    reset(id) {
      shown.delete(id);
      rang.delete(id);
      lockedAlerts.delete(id);
      for (const { window, ids } of windows.values()) {
        if (!ids.includes(id)) continue;
        ids.splice(ids.indexOf(id), 1);
        if (!ids.length) window.close();
        else window.webContents.send('pusula:refresh');
      }
    },
    invalidate,
    has: contents => windows.has(contents.id),
    handle(contents, action, input) {
      const entry = windows.get(contents.id);
      if (action === 'reminderState') {
        const { theme, accent, alarmSound, alarmVolume } = settings(store.read());
        const state = { missed: entry.missed, late: entry.late, alarm: entry.alarm, tasks: rows(contents), theme, accent,
          sound: alarmSound, volume: alarmVolume, fallback: fallback() };
        entry.alarm = false;
        return state;
      }
      if (action === 'reminderClose') { entry.window.close(); return; }
      if (action !== 'reminderAction' || !entry.ids.includes(input?.id)) throw new Error('Bu işlem kullanılamıyor.');
      store.change(data => {
        const task = data.tasks.find(item => item.id === input.id && item.reminder && !item.done);
        if (!task) return;
        if (input.action === 'complete') completeTask(data, task.id);
        else snooze(task, input.action, Date.now(), fallback());
      });
      shown.delete(input.id);
      rang.delete(input.id);
      entry.ids.splice(entry.ids.indexOf(input.id), 1);
      refresh();
      return rows(contents).length;
    }
  };
}
module.exports = { createReminders };
