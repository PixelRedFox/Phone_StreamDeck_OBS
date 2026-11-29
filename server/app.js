// StreamDeck сервер: віддає PWA для телефона і виконує команди (OBS, музика, звуки, відео).
// Запускається з консолі (server/index.js) або всередині десктоп-програми (desktop/main.js).
import http from 'node:http';
import https from 'node:https';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { EventEmitter } from 'node:events';
import { fileURLToPath } from 'node:url';
import { WebSocketServer } from 'ws';
import { ObsController } from './obs.js';
import { MediaController } from './media.js';
import { ensureCerts } from './certs.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const PUBLIC = path.join(ROOT, 'public');

const SOUND_EXT = new Set(['.mp3', '.wav', '.ogg', '.m4a', '.flac', '.aac', '.opus']);
const VIDEO_EXT = new Set(['.mp4', '.webm', '.mkv', '.mov', '.avi', '.gif']);
const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.webmanifest': 'application/manifest+json; charset=utf-8',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
  '.mp4': 'video/mp4',
};
const BUTTON_TYPES = new Set(['scene', 'source', 'mute', 'volume', 'stream', 'record', 'hotkey', 'media', 'sound', 'video', 'stopMedia', 'music', 'key', 'multi']);
const MAX_GROUP = 12;

function cleanAction(a) {
  if (!a || typeof a !== 'object' || !BUTTON_TYPES.has(a.type)) throw new Error('Невірна кнопка');
  if (a.type !== 'multi') return JSON.parse(JSON.stringify(a));
  if (!Array.isArray(a.items) || !a.items.length || a.items.length > MAX_GROUP) throw new Error('Група має містити від 1 до 12 дій');
  return {
    type: 'multi',
    items: a.items.map((it) => {
      if (it?.action?.type === 'multi') throw new Error('Група не може містити іншу групу');
      return { action: cleanAction(it?.action), ...(it.invert ? { invert: true } : {}) };
    }),
  };
}

// Якщо пароль не задано, а OBS на цьому ж ПК — беремо пароль з налаштувань obs-websocket.
function withLocalObsPassword(obsCfg) {
  if (obsCfg.password || !/^wss?:\/\/(127\.0\.0\.1|localhost)[:/]/.test(obsCfg.url)) return obsCfg;
  const base = process.env.APPDATA || path.join(os.homedir(), '.config');
  const file = path.join(base, 'obs-studio', 'plugin_config', 'obs-websocket', 'config.json');
  try {
    const ws = JSON.parse(fs.readFileSync(file, 'utf8'));
    if (ws.auth_required && ws.server_password) {
      console.log('Пароль OBS WebSocket взято з налаштувань OBS на цьому ПК.');
      return { ...obsCfg, password: ws.server_password };
    }
  } catch { /* OBS не встановлено або інша версія */ }
  return obsCfg;
}

// Домашня мережа першою, щоб QR-код не вказував на віртуальні адаптери (Hyper-V, VPN тощо)
export function lanAddresses() {
  const out = [];
  for (const [name, list] of Object.entries(os.networkInterfaces())) {
    for (const a of list || []) {
      if (a.family !== 'IPv4' || a.internal || a.address.startsWith('169.254.')) continue;
      let score = a.address.startsWith('192.168.') ? 0 : a.address.startsWith('10.') ? 1 : 2;
      if (/vethernet|virtual|vmware|vbox|hyper-v|wsl|docker|loopback|tailscale|zerotier|radmin|hamachi/i.test(name)) score += 10;
      out.push({ address: a.address, name, score });
    }
  }
  return out.sort((a, b) => a.score - b.score).map(({ address, name }) => ({ address, name }));
}

// dataDir — тека з config.json і media/ (для консолі це корінь проєкту)
export function startServer({ dataDir = ROOT } = {}) {
  const events = new EventEmitter();
  const configPath = path.join(dataDir, 'config.json');

  // ---------- конфіг ----------

  let rawConfig = {}; // config.json як є — його і перезаписуємо при збереженні кнопок

  function loadConfig() {
    fs.mkdirSync(dataDir, { recursive: true });
    if (!fs.existsSync(configPath)) {
      fs.copyFileSync(path.join(ROOT, 'config.example.json'), configPath);
      console.log(`Створено ${configPath}`);
    }
    const cfg = JSON.parse(fs.readFileSync(configPath, 'utf8').replace(/^﻿/, ''));
    rawConfig = cfg;
    return {
      port: 8420,
      pin: '',
      custom: [],
      ...cfg,
      obs: withLocalObsPassword({ url: 'ws://127.0.0.1:4455', password: '', ...cfg.obs }),
      soundsDir: path.resolve(dataDir, cfg.soundsDir || 'media/sounds'),
      videosDir: path.resolve(dataDir, cfg.videosDir || 'media/videos'),
    };
  }

  const config = loadConfig();

  // Зберігає кнопки вкладки «Мої», відредаговані з телефона
  function saveCustom(list) {
    if (!Array.isArray(list) || list.length > 200) throw new Error('Невірний список кнопок');
    const clean = list.map((b) => {
      if (!b || typeof b !== 'object') throw new Error('Невірна кнопка');
      const out = { label: String(b.label ?? '').slice(0, 40) };
      if (b.icon) out.icon = String(b.icon).slice(0, 16);
      if (typeof b.color === 'string' && /^#[0-9a-f]{6}$/i.test(b.color)) out.color = b.color;
      out.action = cleanAction(b.action);
      return out;
    });
    config.custom = clean;
    rawConfig.custom = clean;
    fs.writeFileSync(configPath, JSON.stringify(rawConfig, null, 2) + '\n');
    broadcastState();
  }

  // ---------- медіафайли ----------

  const files = { sounds: [], videos: [] };
  const watchers = [];

  function scanDir(dir, exts) {
    fs.mkdirSync(dir, { recursive: true });
    return fs.readdirSync(dir, { withFileTypes: true })
      .filter((d) => d.isFile() && exts.has(path.extname(d.name).toLowerCase()))
      .map((d) => ({ file: d.name, name: path.parse(d.name).name }))
      .sort((a, b) => a.name.localeCompare(b.name, 'uk', { numeric: true }));
  }

  function watchDir(key, dir, exts) {
    const rescan = () => {
      files[key] = scanDir(dir, exts);
      broadcastState();
    };
    files[key] = scanDir(dir, exts);
    let t;
    try {
      watchers.push(fs.watch(dir, () => { clearTimeout(t); t = setTimeout(rescan, 300); }));
    } catch (e) {
      console.warn(`Не вдалося стежити за ${dir}: ${e.message}`);
    }
  }

  // Шлях лише всередині дозволеної теки
  function resolveMedia(dir, file) {
    const full = path.resolve(dir, String(file || ''));
    if (path.dirname(full) !== dir || !fs.existsSync(full)) throw new Error(`Файл не знайдено: ${file}`);
    return full;
  }

  watchDir('sounds', config.soundsDir, SOUND_EXT);
  watchDir('videos', config.videosDir, VIDEO_EXT);

  // ---------- контролери ----------

  const obs = new ObsController(config.obs);
  const media = new MediaController();
  obs.on('change', () => broadcastState());
  media.on('change', () => broadcastState());

  // ---------- групи-перемикачі ----------
  // Перша дія групи — «головна»: її поточний стан визначає, чи група зараз увімкнена.
  // Натискання переводить усі дії в протилежний стан; дія з invert — навпаки.

  const groupMemory = new Map(); // для дій без читаного стану (звуки, відео)

  // true / false — увімкнено / вимкнено; null — стан не прочитати
  async function isOn(a) {
    switch (a.type) {
      case 'source': return obs.isSourceEnabled(a);
      case 'mute': return !(await obs.isMuted(a.input));
      case 'music': return media.isPlaying(a.app);
      case 'stream': return obs.state.streaming;
      case 'record': return obs.state.recording;
      case 'scene': return obs.state.currentScene === a.scene;
      case 'sound': return !!obs.state.playing.sound;
      case 'video': return !!obs.state.playing.video;
      default: return null;
    }
  }

  async function setOn(a, on) {
    switch (a.type) {
      case 'source': return obs.toggleSource({ ...a, enabled: on });
      case 'mute': return obs.setMute(a.input, !on);
      case 'music': return media.control(on ? 'play' : 'pause', a.app, a.index || 0);
      case 'stream': return obs.setStream(on);
      case 'record': return obs.setRecord(on);
      case 'scene': return on ? obs.setScene(a.scene) : null; // «вимкнути» сцену нема як
      case 'sound':
      case 'video': return on ? runAction(a) : obs.stopPlayback(a.type);
      default: return on ? runAction(a) : null; // разові дії — лише при вмиканні
    }
  }

  async function runGroup(group) {
    const [lead, ...rest] = group.items;
    const key = JSON.stringify(group.items);
    let leadOn = await isOn(lead.action).catch(() => null);
    if (leadOn == null) leadOn = groupMemory.get(key) ?? false;
    if (lead.invert) leadOn = !leadOn;
    const target = !leadOn;
    groupMemory.set(key, target);

    const errors = [];
    for (const it of [lead, ...rest]) {
      try {
        await setOn(it.action, it.invert ? !target : target);
      } catch (e) {
        const a = it.action;
        errors.push(`«${a.source || a.input || a.scene || a.file || a.app || a.type}»: ${e.message}`);
      }
    }
    if (errors.length) throw new Error(errors.join('; '));
    return { on: target };
  }

  async function runAction(a) {
    switch (a?.type) {
      case 'multi': return runGroup(a);
      case 'scene': return obs.setScene(a.scene);
      case 'source': return obs.toggleSource(a);
      case 'mute': return obs.toggleMute(a.input);
      case 'volume': return obs.setVolume(a.input, a.db);
      case 'stream': return obs.toggleStream();
      case 'record': return obs.toggleRecord();
      case 'hotkey': return obs.hotkey(a.name);
      case 'media': return obs.mediaAction(a.input, a.action || 'restart');
      case 'sound': {
        const full = resolveMedia(config.soundsDir, a.file);
        return obs.playFile('sound', full, path.parse(full).name);
      }
      case 'video': {
        const full = resolveMedia(config.videosDir, a.file);
        return obs.playFile('video', full, path.parse(full).name);
      }
      case 'stopMedia': return obs.stopPlayback(a.kind);
      case 'music': return media.control(a.command || 'playpause', a.app, a.index || 0);
      case 'key': return media.key(a.key);
      case 'saveCustom': return saveCustom(a.custom);
      case 'listSources': return obs.listSources(a.scene);
      default: throw new Error(`Невідома дія: ${a?.type}`);
    }
  }

  // ---------- HTTP + WebSocket ----------

  function serveStatic(req, res) {
    const urlPath = decodeURIComponent(new URL(req.url, 'http://x').pathname);
    const rel = urlPath === '/' ? 'index.html' : urlPath.slice(1);
    const full = path.resolve(PUBLIC, rel);
    if (!full.startsWith(PUBLIC + path.sep) || !fs.existsSync(full) || !fs.statSync(full).isFile()) {
      res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
      return res.end('Не знайдено');
    }
    const headers = {
      'Content-Type': MIME[path.extname(full)] || 'application/octet-stream',
      'Cache-Control': 'no-cache',
      'Accept-Ranges': 'bytes',
    };
    // Safari на iPhone грає відео лише з підтримкою Range-запитів
    const size = fs.statSync(full).size;
    const range = /^bytes=(\d*)-(\d*)$/.exec(req.headers.range || '');
    if (range && (range[1] || range[2])) {
      let start = range[1] ? +range[1] : Math.max(0, size - +range[2]);
      let end = range[1] && range[2] ? Math.min(+range[2], size - 1) : size - 1;
      if (start > end || start >= size) {
        res.writeHead(416, { 'Content-Range': `bytes */${size}` });
        return res.end();
      }
      res.writeHead(206, { ...headers, 'Content-Range': `bytes ${start}-${end}/${size}`, 'Content-Length': end - start + 1 });
      return fs.createReadStream(full, { start, end }).pipe(res);
    }
    res.writeHead(200, { ...headers, 'Content-Length': size });
    fs.createReadStream(full).pipe(res);
  }

  // Один WebSocket-сервер на обидва порти: http (8420) і https (8421)
  const wss = new WebSocketServer({ noServer: true });
  function attachWs(srv) {
    srv.on('upgrade', (req, socket, head) => {
      if (new URL(req.url, 'http://x').pathname !== '/ws') return socket.destroy();
      wss.handleUpgrade(req, socket, head, (ws) => wss.emit('connection', ws, req));
    });
  }

  const server = http.createServer(handle);
  attachWs(server);

  // Сертифікат для HTTPS — щоб на телефоні працювали «не гасити екран» і повноцінний застосунок
  let tls = null;
  try {
    tls = ensureCerts(path.join(dataDir, 'certs'), lanAddresses().map((a) => a.address));
  } catch (e) {
    console.warn(`HTTPS вимкнено: ${e.message}`);
  }
  const httpsPort = config.httpsPort || config.port + 1;
  const secureServer = tls ? https.createServer({ key: tls.key, cert: tls.cert }, handle) : null;
  if (secureServer) attachWs(secureServer);

  function handle(req, res) {
    const p = new URL(req.url, 'http://x').pathname;
    if (p === '/ca.crt' || p === '/StreamDeck-OBS.crt') {
      // Без Content-Disposition: так Safari на iPhone сам пропонує встановити профіль
      res.writeHead(200, { 'Content-Type': 'application/x-x509-ca-cert', 'Cache-Control': 'no-store' });
      return res.end(tls?.caDer || '');
    }
    if (p === '/info') {
      // сторінка налаштування (http) перевіряє https-адресу — дозволяємо цей запит
      res.writeHead(200, {
        'Content-Type': 'application/json; charset=utf-8',
        'Cache-Control': 'no-store',
        'Access-Control-Allow-Origin': '*',
      });
      return res.end(JSON.stringify({ https: !!tls, httpsPort }));
    }
    return serveStatic(req, res);
  }

  // Мертві з'єднання (телефон заблокувався / пішов з Wi-Fi) прибираємо за ~30 с
  const heartbeat = setInterval(() => {
    for (const c of wss.clients) {
      if (c.isAlive === false) { c.terminate(); continue; }
      c.isAlive = false;
      c.ping();
    }
  }, 15000);

  function buildState() {
    return JSON.stringify({
      type: 'state',
      obs: obs.state,
      media: media.state,
      files: {
        sounds: files.sounds,
        videos: files.videos,
        soundsDir: config.soundsDir,
        videosDir: config.videosDir,
      },
      custom: config.custom,
    });
  }

  let broadcastTimer = null;
  function broadcastState() {
    if (broadcastTimer) return;
    broadcastTimer = setTimeout(() => {
      broadcastTimer = null;
      const msg = buildState();
      for (const ws of wss.clients) if (ws.authed && ws.readyState === ws.OPEN) ws.send(msg);
      events.emit('status');
    }, 40);
  }

  wss.on('connection', (ws, req) => {
    ws.authed = !config.pin;
    console.log(`[ws] телефон підключився: ${req.socket.remoteAddress}`);
    ws.send(JSON.stringify({ type: 'hello', authRequired: !ws.authed }));
    if (ws.authed) ws.send(buildState());
    events.emit('status');
    ws.isAlive = true;
    ws.on('pong', () => { ws.isAlive = true; });
    ws.on('close', () => events.emit('status'));

    ws.on('message', async (raw) => {
      let msg;
      try { msg = JSON.parse(raw); } catch { return; }
      ws.isAlive = true;

      if (msg.type === 'ping') {
        ws.send(JSON.stringify({ type: 'pong' }));
        return;
      }

      if (msg.type === 'auth') {
        ws.authed = String(msg.pin) === String(config.pin);
        ws.send(JSON.stringify({ type: 'auth', ok: ws.authed }));
        if (ws.authed) ws.send(buildState());
        return;
      }
      if (!ws.authed) return;

      if (msg.type === 'action') {
        try {
          const data = await runAction(msg.action);
          ws.send(JSON.stringify({ type: 'result', reqId: msg.reqId, ok: true, data }));
        } catch (e) {
          ws.send(JSON.stringify({ type: 'result', reqId: msg.reqId, ok: false, error: e.message }));
        }
      }
    });
  });

  // Короткий стан для вікна програми
  function status() {
    // localhost — це браузер на самому ПК, не телефон
    const phones = [...wss.clients].filter((c) => c.readyState === c.OPEN && !/127\.0\.0\.1|::1$/.test(c._socket?.remoteAddress || '')).length;
    const lan = lanAddresses();
    return {
      port: config.port,
      urls: lan.map((a) => ({ url: `http://${a.address}:${config.port}`, name: a.name })),
      // https — основна адреса для телефона; setup — одноразове встановлення сертифіката
      secureUrls: httpsReady ? lan.map((a) => ({ url: `https://${a.address}:${httpsPort}`, name: a.name })) : [],
      setupUrls: httpsReady ? lan.map((a) => ({ url: `http://${a.address}:${config.port}/setup.html`, name: a.name })) : [],
      phones,
      obs: {
        connected: obs.state.connected,
        error: obs.state.error,
        scene: obs.state.currentScene,
        streaming: obs.state.streaming,
        recording: obs.state.recording,
      },
      music: { available: media.state.available, players: media.state.sessions.length },
      soundsDir: config.soundsDir,
      videosDir: config.videosDir,
      configPath,
      pin: !!config.pin,
    };
  }

  function stop() {
    clearInterval(heartbeat);
    for (const w of watchers) w.close();
    for (const c of wss.clients) c.terminate();
    server.close();
    secureServer?.close();
    obs.stop();
    media.stop();
  }

  let httpsReady = false;
  const ready = new Promise((resolve, reject) => {
    server.once('error', (e) => {
      reject(new Error(e.code === 'EADDRINUSE'
        ? `Порт ${config.port} уже зайнятий — можливо, пульт уже запущено. Інакше зміни "port" у ${configPath}`
        : e.message));
    });
    server.listen(config.port, '0.0.0.0', () => {
      obs.start();
      media.start();
      if (!secureServer) return resolve();
      // HTTPS не обов'язковий: якщо порт зайнятий — пульт працює далі через http
      secureServer.once('error', (e) => {
        console.warn(`HTTPS-порт ${httpsPort} недоступний: ${e.message}`);
        resolve();
      });
      secureServer.listen(httpsPort, '0.0.0.0', () => { httpsReady = true; resolve(); });
    });
  });

  return Object.assign(events, { ready, status, stop, config });
}
