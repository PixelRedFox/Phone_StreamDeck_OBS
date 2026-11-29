// Десктоп-програма: запускає сервер пульта, показує QR-код і живе в треї.
import { app, BrowserWindow, Tray, Menu, nativeImage, ipcMain, shell, clipboard, dialog, Notification } from 'electron';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import QRCode from 'qrcode';
import { startServer } from '../server/app.js';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ICON = path.join(HERE, 'icon.ico');

app.setName('StreamDeck OBS');
app.setAppUserModelId('com.streamdeck.obs');

if (!app.requestSingleInstanceLock()) {
  app.quit();
} else {
  app.on('second-instance', () => showWindow());
  app.whenReady().then(boot);
}

let win = null;
let tray = null;
let deck = null;
let quitting = false;
const qrCache = new Map();

async function qr(url) {
  if (!qrCache.has(url)) {
    qrCache.set(url, await QRCode.toDataURL(url, { margin: 1, width: 480, color: { dark: '#0a0b10', light: '#ffffff' } }));
  }
  return qrCache.get(url);
}

async function fullStatus() {
  const s = deck.status();
  const withQr = (list) => Promise.all(list.map(async (u) => ({ ...u, qr: await qr(u.url) })));
  return {
    ...s,
    urls: await withQr(s.urls),
    secureUrls: await withQr(s.secureUrls),
    setupUrls: await withQr(s.setupUrls),
    autostart: app.getLoginItemSettings().openAtLogin,
    version: app.getVersion(),
  };
}

async function boot() {
  Menu.setApplicationMenu(null);
  deck = startServer({ dataDir: app.getPath('userData') });
  try {
    await deck.ready;
  } catch (e) {
    dialog.showErrorBox('StreamDeck OBS', e.message);
    app.exit(1);
    return;
  }

  createTray();
  if (!process.argv.includes('--hidden')) showWindow();

  let t;
  deck.on('status', () => {
    clearTimeout(t);
    t = setTimeout(pushStatus, 150);
  });
  pushStatus();
}

async function pushStatus() {
  const s = await fullStatus();
  win?.webContents.send('status', s);
  if (tray) {
    const obs = s.obs.connected ? `OBS: ${s.obs.scene || 'підключено'}` : 'OBS не підключено';
    tray.setToolTip(`StreamDeck OBS\n${obs}\nТелефонів: ${s.phones}`);
  }
}

function createWindow() {
  win = new BrowserWindow({
    width: 480,
    height: 760,
    minWidth: 400,
    minHeight: 560,
    show: false,
    title: 'StreamDeck OBS',
    icon: ICON,
    backgroundColor: '#0a0b10',
    autoHideMenuBar: true,
    webPreferences: {
      preload: path.join(HERE, 'preload.cjs'),
      contextIsolation: true,
      sandbox: true,
    },
  });
  win.loadFile(path.join(HERE, 'window.html'));
  win.once('ready-to-show', () => win.show());
  win.webContents.setWindowOpenHandler(({ url }) => {
    shell.openExternal(url);
    return { action: 'deny' };
  });
  // Закриття вікна лише ховає його — пульт працює далі
  win.on('close', (e) => {
    if (quitting) return;
    e.preventDefault();
    win.hide();
    if (!app.hintShown && Notification.isSupported()) {
      app.hintShown = true;
      new Notification({ title: 'StreamDeck OBS працює', body: 'Пульт залишився в треї біля годинника. Вийти — правий клік на іконці.', icon: ICON }).show();
    }
  });
}

function showWindow() {
  if (!win) createWindow();
  else {
    if (win.isMinimized()) win.restore();
    win.show();
    win.focus();
  }
}

function createTray() {
  tray = new Tray(nativeImage.createFromPath(ICON).resize({ width: 16, height: 16 }));
  tray.setToolTip('StreamDeck OBS');
  tray.on('click', showWindow);
  tray.on('double-click', showWindow);
  const menu = () => Menu.buildFromTemplate([
    { label: 'Відкрити StreamDeck', click: showWindow },
    { label: 'Відкрити пульт у браузері', click: () => openDeck() },
    { type: 'separator' },
    { label: 'Тека звуків', click: () => shell.openPath(deck.status().soundsDir) },
    { label: 'Тека відео', click: () => shell.openPath(deck.status().videosDir) },
    { type: 'separator' },
    { label: 'Запускати разом з Windows', type: 'checkbox', checked: app.getLoginItemSettings().openAtLogin, click: (i) => setAutostart(i.checked) },
    { type: 'separator' },
    { label: 'Вийти', click: quit },
  ]);
  tray.setContextMenu(menu());
  tray.on('right-click', () => tray.setContextMenu(menu()));
}

function openDeck() {
  shell.openExternal(`http://localhost:${deck.status().port}`);
}

function setAutostart(on) {
  app.setLoginItemSettings({ openAtLogin: on, args: ['--hidden'] });
  pushStatus();
}

function quit() {
  quitting = true;
  deck?.stop();
  app.quit();
}

app.on('before-quit', () => { quitting = true; });
app.on('window-all-closed', () => { /* лишаємося в треї */ });

ipcMain.handle('status', () => fullStatus());
ipcMain.handle('cmd', (_e, cmd, arg) => {
  const s = deck.status();
  switch (cmd) {
    case 'openDeck': return openDeck();
    case 'openSounds': return shell.openPath(s.soundsDir);
    case 'openVideos': return shell.openPath(s.videosDir);
    case 'openConfig': return shell.showItemInFolder(s.configPath);
    case 'copy': return clipboard.writeText(String(arg));
    case 'autostart': return setAutostart(!!arg);
    case 'quit': return quit();
    default: return null;
  }
});
