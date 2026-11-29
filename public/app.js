'use strict';

// ---------- утиліти ----------

const $ = (sel) => document.querySelector(sel);

function h(tag, props, ...kids) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(props || {})) {
    if (v == null || v === false) continue;
    if (k === 'class') el.className = v;
    else if (k === 'style') el.style.cssText = v;
    else if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else el.setAttribute(k, v === true ? '' : v);
  }
  for (const kid of kids.flat()) {
    if (kid != null && kid !== false) el.append(kid.nodeType ? kid : String(kid));
  }
  return el;
}

function store(key, value) {
  try {
    if (value === undefined) return localStorage.getItem(key);
    localStorage.setItem(key, value);
  } catch { /* приватний режим */ }
  return null;
}

const buzz = () => navigator.vibrate?.(12);

let toastTimer;
function toast(text, ok) {
  const el = $('#toast');
  el.textContent = text;
  el.className = 'toast' + (ok ? ' ok' : '');
  el.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { el.hidden = true; }, ok ? 1600 : 3500);
}

// ---------- іконки (24×24, stroke) ----------

const ICONS = {
  grid: '<rect x="3" y="3" width="7" height="7" rx="2"/><rect x="14" y="3" width="7" height="7" rx="2"/><rect x="3" y="14" width="7" height="7" rx="2"/><rect x="14" y="14" width="7" height="7" rx="2"/>',
  scene: '<path d="M4 11h16v8a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1z"/><path d="m4 11-.6-3.2a1 1 0 0 1 .8-1.2l13.7-2.5a1 1 0 0 1 1.2.8L19.6 8"/><path d="m8.5 5.7 2.2 3.6M13.5 4.8l2.2 3.6"/>',
  layers: '<path d="M12 3 2 8l10 5 10-5z"/><path d="m2 13 10 5 10-5"/>',
  sliders: '<path d="M4 21v-7M4 10V3M12 21v-9M12 8V3M20 21v-5M20 12V3M1 14h6M9 8h6M17 16h6"/>',
  music: '<path d="M9 18V5l12-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="18" cy="16" r="3"/>',
  volume: '<path d="M11 5 6 9H2v6h4l5 4z"/><path d="M15.5 8.5a5 5 0 0 1 0 7M19 5a10 10 0 0 1 0 14"/>',
  volumeDown: '<path d="M11 5 6 9H2v6h4l5 4z"/><path d="M15.5 8.5a5 5 0 0 1 0 7"/>',
  volumeX: '<path d="M11 5 6 9H2v6h4l5 4z"/><path d="m22 9-6 6M16 9l6 6"/>',
  film: '<rect x="2" y="4" width="20" height="16" rx="2"/><path d="M7 4v16M17 4v16M2 9h5M2 15h5M17 9h5M17 15h5"/>',
  star: '<path d="m12 2.5 2.9 6 6.6.9-4.8 4.6 1.2 6.5L12 17.4l-5.9 3.1 1.2-6.5-4.8-4.6 6.6-.9z"/>',
  play: '<path d="M7 4.5v15l12.5-7.5z" fill="currentColor"/>',
  pause: '<rect x="6" y="4.5" width="4" height="15" rx="1" fill="currentColor"/><rect x="14" y="4.5" width="4" height="15" rx="1" fill="currentColor"/>',
  playPause: '<path d="M3 5v14l9-7z" fill="currentColor"/><path d="M16 5v14M21 5v14"/>',
  prev: '<path d="M19 20 9 12l10-8z" fill="currentColor"/><path d="M5 19V5"/>',
  next: '<path d="m5 4 10 8-10 8z" fill="currentColor"/><path d="M19 5v14"/>',
  stop: '<rect x="5.5" y="5.5" width="13" height="13" rx="2.5" fill="currentColor"/>',
  mic: '<rect x="9" y="2" width="6" height="12" rx="3"/><path d="M5 10v1a7 7 0 0 0 14 0v-1M12 18v4"/>',
  micOff: '<path d="M2 2l20 20M9 9v2a3 3 0 0 0 5.1 2.1M15 9.3V5a3 3 0 0 0-5.9-.7"/><path d="M19 10v1a7 7 0 0 1-.8 3.2M5 10v1a7 7 0 0 0 11.2 5.6M12 18v4"/>',
  live: '<circle cx="12" cy="12" r="2" fill="currentColor"/><path d="M16.2 7.8a6 6 0 0 1 0 8.4M7.8 16.2a6 6 0 0 1 0-8.4M19.1 4.9a10 10 0 0 1 0 14.2M4.9 19.1a10 10 0 0 1 0-14.2"/>',
  record: '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="4.5" fill="currentColor"/>',
  maximize: '<path d="M8 3H5a2 2 0 0 0-2 2v3M21 8V5a2 2 0 0 0-2-2h-3M3 16v3a2 2 0 0 0 2 2h3M16 21h3a2 2 0 0 0 2-2v-3"/>',
  pencil: '<path d="M17 3a2.8 2.8 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5z"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  x: '<path d="M18 6 6 18M6 6l12 12"/>',
  check: '<path d="M20 6 9 17l-5-5"/>',
  trash: '<path d="M3 6h18M8 6V4h8v2M19 6l-1 14H6L5 6"/>',
  eye: '<path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>',
  eyeOff: '<path d="M9.9 4.2A10 10 0 0 1 12 4c6.5 0 10 8 10 8a17 17 0 0 1-2.2 3.2M6.6 6.6A17 17 0 0 0 2 12s3.5 8 10 8a9.7 9.7 0 0 0 5.4-1.6"/><path d="m2 2 20 20"/>',
  keyboard: '<rect x="2" y="6" width="20" height="12" rx="2"/><path d="M6 10h.01M10 10h.01M14 10h.01M18 10h.01M7 14h10"/>',
  monitor: '<rect x="2" y="3" width="20" height="14" rx="2"/><path d="M8 21h8M12 17v4"/>',
  globe: '<circle cx="12" cy="12" r="10"/><path d="M2 12h20M12 2a15 15 0 0 1 0 20M12 2a15 15 0 0 0 0 20"/>',
  camera: '<path d="m22 8-6 4 6 4z"/><rect x="2" y="6" width="14" height="12" rx="2"/>',
  image: '<rect x="3" y="3" width="18" height="18" rx="2"/><circle cx="9" cy="9" r="2"/><path d="m21 15-5-5L5 21"/>',
  text: '<path d="M4 7V4h16v3M9 20h6M12 4v16"/>',
  gamepad: '<path d="M6 12h4M8 10v4M15 13h.01M18 11h.01"/><rect x="2" y="6" width="20" height="12" rx="6"/>',
  folder: '<path d="M3 6a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/>',
  window: '<rect x="2" y="4" width="20" height="16" rx="2"/><path d="M2 9h20M6 6.5h.01M9 6.5h.01"/>',
  palette: '<circle cx="13.5" cy="6.5" r="1"/><circle cx="17.5" cy="10.5" r="1"/><circle cx="8.5" cy="7.5" r="1"/><circle cx="6.5" cy="12.5" r="1"/><path d="M12 2a10 10 0 0 0 0 20c1 0 1.7-.8 1.7-1.7 0-.4-.2-.8-.4-1.1-.3-.3-.4-.7-.4-1.1 0-.9.8-1.7 1.7-1.7H16a6 6 0 0 0 6-6C22 6 17.5 2 12 2z"/>',
  link: '<path d="M10 13a5 5 0 0 0 7.5.5l3-3a5 5 0 0 0-7-7l-1.7 1.7"/><path d="M14 11a5 5 0 0 0-7.5-.5l-3 3a5 5 0 0 0 7 7l1.7-1.7"/>',
  invert: '<path d="M17 3l4 4-4 4"/><path d="M3 11V9a2 2 0 0 1 2-2h16M7 21l-4-4 4-4"/><path d="M21 13v2a2 2 0 0 1-2 2H3"/>',
  up: '<path d="m18 15-6-6-6 6"/>',
  lock: '<rect x="4" y="11" width="16" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/>',
  share: '<path d="M4 12v7a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-7"/><path d="m16 6-4-4-4 4M12 2v13"/>',
  plusSquare: '<rect x="3" y="3" width="18" height="18" rx="4"/><path d="M12 8v8M8 12h8"/>',
  sparkles: '<path d="m12 3 1.9 5.1L19 10l-5.1 1.9L12 17l-1.9-5.1L5 10l5.1-1.9z"/><path d="M19 15v4M17 17h4M5 3v3M3.5 4.5h3"/>',
};

function icon(name) {
  const s = document.createElement('span');
  s.className = 'ico';
  s.innerHTML = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${ICONS[name] || ICONS.grid}</svg>`;
  return s;
}

const SOURCE_ICONS = {
  ffmpeg_source: 'film', vlc_source: 'film', image_source: 'image', slideshow: 'image',
  browser_source: 'globe', text_gdiplus: 'text', text_ft2_source: 'text',
  dshow_input: 'camera', av_capture_input: 'camera', v4l2_input: 'camera',
  monitor_capture: 'monitor', window_capture: 'window', game_capture: 'gamepad',
  wasapi_input_capture: 'mic', wasapi_output_capture: 'volume', wasapi_process_output_capture: 'volume',
  color_source: 'palette', scene: 'scene', group: 'folder',
};
const sourceIcon = (kind) => SOURCE_ICONS[kind?.replace(/_v\d+$/, '')] || 'layers';
const isMic = (name) => /mic|мікро|aux/i.test(name || '');

const TYPE_COLORS = {
  scene: '#8b5cf6', source: '#06b6d4', mute: '#f43f5e', volume: '#f43f5e',
  stream: '#ef4444', record: '#ef4444', music: '#22c55e', key: '#22c55e',
  sound: '#f59e0b', video: '#ec4899', media: '#ec4899', stopMedia: '#94a3b8', hotkey: '#64748b', multi: '#6366f1',
};
const SWATCHES = ['#8b5cf6', '#6366f1', '#06b6d4', '#22c55e', '#84cc16', '#f59e0b', '#f97316', '#ef4444', '#ec4899', '#94a3b8'];
const EMOJIS = ['🎬', '🎮', '☕', '💬', '🎙️', '🎧', '🔥', '⭐', '💤', '👋', '🎉', '💀', '😂', '❤️', '🚀', '📢'];

// ---------- з'єднання з ПК ----------

let ws;
let state = null;
let reqSeq = 1;
const pending = new Map();
let connected = false;

let lastMessageAt = 0;
let retryTimer = null;
let retryDelay = 300;

function connect() {
  clearTimeout(retryTimer);
  const proto = location.protocol === 'https:' ? 'wss' : 'ws';
  const sock = new WebSocket(`${proto}://${location.host}/ws`);
  ws = sock;
  sock.onopen = () => { if (sock !== ws) return; connected = true; retryDelay = 300; lastMessageAt = Date.now(); renderTop(); };
  sock.onclose = () => {
    if (sock !== ws) return; // старе з'єднання, яке ми вже замінили
    connected = false;
    for (const p of pending.values()) p.reject(new Error('З\'єднання втрачено'));
    pending.clear();
    renderTop();
    retryTimer = setTimeout(connect, retryDelay);
    retryDelay = Math.min(retryDelay * 2, 3000);
  };
  sock.onmessage = (ev) => {
    if (sock !== ws) return;
    lastMessageAt = Date.now();
    const msg = JSON.parse(ev.data);
    if (msg.type === 'pong') return;
    if (msg.type === 'hello' && msg.authRequired) {
      const saved = store('pin');
      if (saved) ws.send(JSON.stringify({ type: 'auth', pin: saved }));
      else showPin();
    } else if (msg.type === 'auth') {
      if (msg.ok) $('#pinDialog').hidden = true;
      else { store('pin', ''); showPin('Невірний PIN'); }
    } else if (msg.type === 'state') {
      state = msg;
      render();
    } else if (msg.type === 'result') {
      const p = pending.get(msg.reqId);
      pending.delete(msg.reqId);
      if (!p) return;
      if (msg.ok) p.resolve(msg.data);
      else p.reject(new Error(msg.error));
    }
  };
}

// Після блокування телефон «заморожує» з'єднання: воно виглядає відкритим, але мертве.
// Повернувшись на екран, перевіряємо його пінгом і за потреби одразу перепідключаємось.
function revive() {
  if (document.visibilityState !== 'visible') return;
  if (!ws || ws.readyState === WebSocket.CLOSED || ws.readyState === WebSocket.CLOSING) {
    connected = false;
    renderTop();
    connect();
    return;
  }
  if (ws.readyState !== WebSocket.OPEN) return;
  const sentAt = Date.now();
  try { ws.send(JSON.stringify({ type: 'ping' })); } catch { /* перевірка нижче */ }
  setTimeout(() => {
    if (lastMessageAt >= sentAt) return; // відповів — живе
    const dead = ws;
    connected = false;
    renderTop();
    connect(); // нове з'єднання; старе закриваємо без затримки
    try { dead.close(); } catch { /* вже закрите */ }
  }, 1500);
}

document.addEventListener('visibilitychange', revive);
window.addEventListener('pageshow', revive);
window.addEventListener('online', revive);
window.addEventListener('focus', revive);

function request(action) {
  return new Promise((resolve, reject) => {
    if (!ws || ws.readyState !== WebSocket.OPEN) return reject(new Error('Немає з\'єднання з ПК'));
    const reqId = reqSeq++;
    pending.set(reqId, { resolve, reject });
    ws.send(JSON.stringify({ type: 'action', reqId, action }));
  });
}

function send(action) {
  buzz();
  return request(action).catch((e) => { toast(e.message); });
}

function showPin(error) {
  $('#pinDialog').hidden = false;
  const input = $('#pinInput');
  input.value = '';
  input.placeholder = error || '';
  input.focus();
}

$('#pinForm').addEventListener('submit', (e) => {
  e.preventDefault();
  const pin = $('#pinInput').value.trim();
  store('pin', pin);
  ws?.send(JSON.stringify({ type: 'auth', pin }));
});

// ---------- компоненти ----------

// glyph: назва SVG-іконки або emoji
function glyph(g) {
  return ICONS[g] ? icon(g) : document.createTextNode(g || '');
}

function tile({ glyph: g, label, sub, active, off, danger, color, onPress, cls }) {
  const classes = ['tile', active && 'active', off && 'off', danger && 'danger', cls].filter(Boolean).join(' ');
  return h('button', { class: classes, type: 'button', style: color ? `--c:${color}` : null, onclick: onPress },
    h('span', { class: 'chip' }, glyph(g)),
    h('span', { class: 'tile-label' }, label),
    sub ? h('span', { class: 'tile-sub' }, sub) : null);
}

function empty(text, code, g = 'sparkles') {
  return h('div', { class: 'empty' }, h('span', { class: 'chip' }, icon(g)), h('div', null, text), code ? h('code', null, code) : null);
}

function obsRequired() {
  if (state?.obs.connected) return null;
  return empty('Немає підключення до OBS. Запусти OBS і ввімкни WebSocket-сервер — пульт підключиться сам.', null, 'scene');
}

function pageHead(title, hint, ...right) {
  return h('div', { class: 'page-head' },
    h('div', null, h('h1', null, title), hint ? h('div', { class: 'hint' }, hint) : null),
    ...right);
}

// Подвійне натискання для небезпечних дій (ефір/запис)
const confirmState = {};
function confirmTap(key, el, action) {
  if (confirmState[key]) {
    clearTimeout(confirmState[key]);
    delete confirmState[key];
    send(action);
    return;
  }
  buzz();
  el.className = 'pill confirm';
  el.replaceChildren('Ще раз!');
  confirmState[key] = setTimeout(() => { delete confirmState[key]; renderTop(); }, 2000);
}

// ---------- опис кнопок «Мої» ----------

const isPlaying = (app) => (state?.media.sessions || []).some((s) => s.status === 'Playing'
  && (!app || s.app.toLowerCase().includes(app.toLowerCase())));

// Джерело в поточній сцені або всередині групи OBS цієї сцени (null — стан невідомий)
function findSource(a) {
  const o = state?.obs || {};
  if (!a.scene || a.scene === o.currentScene) return o.sources?.find((s) => s.name === a.source) || null;
  return o.groupItems?.find((g) => g.group === a.scene && g.name === a.source) || null;
}

// Стан дії для груп-перемикачів: true / false, null — невідомо (як і на сервері)
function itemOn(a) {
  const o = state?.obs || {};
  switch (a.type) {
    case 'source': { const s = findSource(a); return s ? s.enabled : null; }
    case 'mute': { const x = o.audio?.find((i) => i.name === a.input); return x ? !x.muted : null; }
    case 'music': return isPlaying(a.app);
    case 'stream': return !!o.streaming;
    case 'record': return !!o.recording;
    case 'scene': return o.currentScene === a.scene;
    case 'sound': return !!o.playing?.sound;
    case 'video': return !!o.playing?.video;
    default: return null;
  }
}

function groupOn(a) {
  const lead = a.items?.[0];
  if (!lead) return false;
  const on = itemOn(lead.action);
  return on == null ? false : (lead.invert ? !on : on);
}

function shortName(a) {
  switch (a.type) {
    case 'scene': return a.scene;
    case 'source': return a.source;
    case 'mute': return a.input;
    case 'music': return a.app ? `музика ${a.app}` : 'музика';
    case 'stream': return 'ефір';
    case 'record': return 'запис';
    case 'sound': case 'video': return a.file.replace(/\.[^.]+$/, '');
    default: return describe(a).text;
  }
}

// Автоматична іконка, стан і опис для кнопки за типом дії
function describe(a) {
  const o = state?.obs || {};
  switch (a.type) {
    case 'scene': return { glyph: 'scene', active: a.scene === o.currentScene, text: `Сцена «${a.scene}»` };
    case 'source': {
      const src = findSource(a);
      return { glyph: src && !src.enabled ? 'eyeOff' : 'eye', active: !!src?.enabled, off: src && !src.enabled,
        text: `Показати/сховати «${a.source}»${a.scene ? ` у «${a.scene}»` : ''}` };
    }
    case 'multi': {
      const on = groupOn(a);
      const names = a.items.map((it) => (it.invert ? '↺ ' : '') + shortName(it.action)).join(' + ');
      return { glyph: 'link', active: on, sub: on ? 'увімкнено' : null, text: `Група: ${names}` };
    }
    case 'mute': {
      const muted = !!o.audio?.find((x) => x.name === a.input)?.muted;
      const mic = isMic(a.input);
      return { glyph: muted ? (mic ? 'micOff' : 'volumeX') : (mic ? 'mic' : 'volume'), danger: muted, sub: muted ? 'вимкнено' : null,
        text: `Вимкнути/увімкнути звук «${a.input}»` };
    }
    case 'volume': return { glyph: 'sliders', text: `Гучність «${a.input}» → ${a.db} dB` };
    case 'stream': return { glyph: 'live', active: o.streaming, sub: o.streaming ? 'в ефірі' : null, text: 'Старт/стоп ефіру' };
    case 'record': return { glyph: 'record', active: o.recording, sub: o.recording ? 'запис' : null, text: 'Старт/стоп запису' };
    case 'music': {
      const app = a.app ? ` (${a.app})` : '';
      if (a.command === 'next') return { glyph: 'next', text: `Наступний трек${app}` };
      if (a.command === 'prev') return { glyph: 'prev', text: `Попередній трек${app}` };
      if (a.command === 'stop') return { glyph: 'stop', text: `Стоп музики${app}` };
      const playing = isPlaying(a.app);
      return { glyph: playing ? 'pause' : 'play', active: playing, sub: playing ? 'грає' : null, text: `Пауза / грати${app}` };
    }
    case 'key': {
      const k = { volup: ['volume', 'Гучність Windows +'], voldown: ['volumeDown', 'Гучність Windows −'], mute: ['volumeX', 'Без звуку Windows'],
        playpause: ['playPause', 'Медіаклавіша Play/Pause'], next: ['next', 'Медіаклавіша Next'], prev: ['prev', 'Медіаклавіша Prev'] }[a.key] || ['keyboard', a.key];
      return { glyph: k[0], text: k[1] };
    }
    case 'sound': return { glyph: 'volume', active: o.playing?.sound && a.file?.startsWith(o.playing.sound), text: `Звук «${a.file}»` };
    case 'video': return { glyph: 'film', active: o.playing?.video && a.file?.startsWith(o.playing.video), text: `Відео «${a.file}»` };
    case 'stopMedia': return { glyph: 'stop', text: a.kind === 'sound' ? 'Зупинити звук' : a.kind === 'video' ? 'Зупинити відео' : 'Зупинити звук і відео' };
    case 'hotkey': return { glyph: 'keyboard', text: `Гаряча клавіша OBS: ${a.name}` };
    case 'media': return { glyph: 'film', text: `Медіа «${a.input}»: ${a.action}` };
    default: return { glyph: 'grid', text: a.type };
  }
}

function customTile(b, onPress, extra = {}) {
  const d = describe(b.action || {});
  return tile({
    glyph: b.icon || d.glyph,
    label: b.label,
    sub: d.sub,
    active: d.active,
    off: d.off,
    danger: d.danger,
    color: b.color || TYPE_COLORS[b.action?.type],
    onPress,
    ...extra,
  });
}

// ---------- сторінки ----------

let editing = false;
let interacting = false; // тягнемо повзунок або кнопку — не перемальовуємо

async function saveCustom(list, okText) {
  const prev = state.custom;
  state.custom = list;
  renderPage();
  try {
    await request({ type: 'saveCustom', custom: list });
    if (okText) toast(okText, true);
  } catch (e) {
    state.custom = prev;
    renderPage();
    toast(e.message);
  }
}

function pageCustom() {
  const list = state.custom || [];
  const editBtn = h('button', { class: 'pill' + (editing ? ' accent' : ''), type: 'button',
    onclick: () => { editing = !editing; buzz(); renderPage(true); } },
  icon(editing ? 'check' : 'pencil'), editing ? 'Готово' : 'Змінити');
  const head = pageHead('Мої кнопки',
    editing ? 'Тягни, щоб переставити · торкнись, щоб змінити' : (list.length ? null : 'Додай те, чим користуєшся найчастіше'),
    editBtn);

  if (!list.length && !editing) {
    return h('div', null, head, h('div', { class: 'grid' },
      tile({ glyph: 'plus', label: 'Додати кнопку', cls: 'add', onPress: () => { editing = true; openAddSheet(); } })));
  }

  const grid = h('div', { class: 'grid' + (editing ? ' editing' : '') }, list.map((b, i) => {
    if (!editing) return customTile(b, () => send(b.action));
    const t = customTile(b, null);
    t.dataset.idx = i;
    t.prepend(h('span', { class: 'del', role: 'button', 'aria-label': 'Видалити' }, icon('x')));
    return t;
  }));
  if (editing) {
    grid.append(tile({ glyph: 'plus', label: 'Додати', cls: 'add', onPress: () => openAddSheet() }));
    enableDrag(grid, {
      onTap: (i, target) => {
        if (target.closest('.del')) {
          buzz();
          const next = list.filter((_, j) => j !== i);
          saveCustom(next);
        } else {
          openEditSheet(i);
        }
      },
      onDrop: (order) => saveCustom(order.map((i) => list[i])),
    });
  }
  return h('div', null, head, grid);
}

// Перетягування плиток пальцем: сама плитка лишається «дірою», за пальцем їде копія
function enableDrag(grid, { onTap, onDrop }) {
  grid.addEventListener('pointerdown', (e) => {
    const t = e.target.closest('.tile[data-idx]');
    if (!t || e.button > 0) return;
    const sx = e.clientX, sy = e.clientY;
    const rect = t.getBoundingClientRect();
    const page = $('#page');
    let ghost = null;
    try { t.setPointerCapture(e.pointerId); } catch { /* синтетичні події */ }
    interacting = true;

    const move = (ev) => {
      if (!ghost) {
        if (Math.hypot(ev.clientX - sx, ev.clientY - sy) < 8) return;
        buzz();
        ghost = t.cloneNode(true);
        ghost.classList.add('drag-ghost');
        Object.assign(ghost.style, { left: `${rect.left}px`, top: `${rect.top}px`, width: `${rect.width}px`, height: `${rect.height}px` });
        document.body.append(ghost);
        t.classList.add('placeholder');
      }
      ghost.style.transform = `translate(${ev.clientX - sx}px, ${ev.clientY - sy}px) scale(1.06)`;
      const over = document.elementFromPoint(ev.clientX, ev.clientY)?.closest('.tile[data-idx]');
      if (over && over !== t && over.parentNode === grid) {
        const kids = [...grid.children];
        grid.insertBefore(t, kids.indexOf(over) > kids.indexOf(t) ? over.nextSibling : over);
      }
      const pr = page.getBoundingClientRect();
      if (ev.clientY < pr.top + 60) page.scrollBy(0, -14);
      else if (ev.clientY > pr.bottom - 140) page.scrollBy(0, 14);
    };
    const up = (ev) => {
      t.removeEventListener('pointermove', move);
      t.removeEventListener('pointerup', up);
      t.removeEventListener('pointercancel', up);
      interacting = false;
      if (!ghost) {
        if (ev.type === 'pointerup') onTap(+t.dataset.idx, e.target);
        return;
      }
      ghost.remove();
      t.classList.remove('placeholder');
      const order = [...grid.querySelectorAll('.tile[data-idx]')].map((x) => +x.dataset.idx);
      if (order.some((v, i) => v !== i)) onDrop(order);
      else renderPage();
    };
    t.addEventListener('pointermove', move);
    t.addEventListener('pointerup', up);
    t.addEventListener('pointercancel', up);
  });
}

function pageScenes() {
  const need = obsRequired();
  if (need) return need;
  return h('div', null,
    pageHead('Сцени', `${state.obs.scenes.length} сцен`),
    h('div', { class: 'grid' }, state.obs.scenes.map((scene) => tile({
      glyph: 'scene',
      label: scene,
      color: TYPE_COLORS.scene,
      active: scene === state.obs.currentScene,
      sub: scene === state.obs.currentScene ? 'в ефірі' : null,
      onPress: () => send({ type: 'scene', scene }),
    }))));
}

function pageSources() {
  const need = obsRequired();
  if (need) return need;
  const { sources, currentScene } = state.obs;
  if (!sources.length) return empty(`У сцені «${currentScene}» немає джерел.`, null, 'layers');
  return h('div', null,
    pageHead('Джерела', `Сцена «${currentScene}»`),
    h('div', { class: 'grid' }, sources.map((s) => tile({
      glyph: sourceIcon(s.kind),
      label: s.name,
      color: TYPE_COLORS.source,
      sub: s.enabled ? 'видно' : 'приховано',
      active: s.enabled,
      off: !s.enabled,
      onPress: () => send({ type: 'source', scene: currentScene, id: s.id, enabled: !s.enabled }),
    }))));
}

// Фейдер у dB: позиція 0..100 ↔ -60..0 dB (як у мікшері OBS), 0 = -∞
const posToDb = (p) => (p <= 0 ? -100 : (p / 100) * 60 - 60);
const dbToPos = (db) => Math.max(0, Math.min(100, ((db + 60) / 60) * 100));
let mixerShowAll = false;

function fmtDb(db) {
  return db <= -99 ? '-∞ dB' : `${db.toFixed(1)} dB`;
}

function pageMixer() {
  const need = obsRequired();
  if (need) return need;
  if (!state.obs.audio.length) return empty('В OBS немає аудіоджерел.', null, 'sliders');
  // Як у мікшері OBS: глобальне аудіо + джерела поточної сцени
  const inScene = new Set(state.obs.sceneInputs || []);
  const relevant = state.obs.audio.filter((a) => a.global || inScene.has(a.name));
  const showAll = mixerShowAll || !relevant.length;
  const list = showAll ? state.obs.audio : relevant;
  const hiddenCount = state.obs.audio.length - relevant.length;
  const toggle = hiddenCount > 0 && relevant.length
    ? h('div', { class: 'center-row' }, h('button', { class: 'pill', type: 'button', onclick: () => { mixerShowAll = !mixerShowAll; buzz(); renderPage(true); } },
      showAll ? 'Лише поточна сцена' : `Показати всі (+${hiddenCount})`))
    : null;
  return h('div', null,
    pageHead('Мікшер', showAll ? 'Усі аудіоджерела' : `Сцена «${state.obs.currentScene}»`),
    h('div', { class: 'mixer' }, list.map((a) => {
      const dbLabel = h('span', { class: 'db' }, fmtDb(a.db));
      let last = 0;
      const pos = dbToPos(a.db);
      const slider = h('input', {
        class: 'range', type: 'range', min: 0, max: 100, step: 1, value: pos, style: `--p:${pos}%`,
        onpointerdown: () => { interacting = true; },
        oninput: (e) => {
          const db = posToDb(+e.target.value);
          e.target.style.setProperty('--p', `${e.target.value}%`);
          dbLabel.textContent = fmtDb(db);
          const now = Date.now();
          if (now - last > 60) { last = now; request({ type: 'volume', input: a.name, db }).catch(() => {}); }
        },
        onchange: (e) => {
          interacting = false;
          send({ type: 'volume', input: a.name, db: posToDb(+e.target.value) });
        },
      });
      const mic = isMic(a.name);
      return h('div', { class: 'channel' + (a.muted ? ' muted' : '') },
        h('button', { class: 'mute', type: 'button', onclick: () => send({ type: 'mute', input: a.name }) },
          icon(a.muted ? (mic ? 'micOff' : 'volumeX') : (mic ? 'mic' : 'volume'))),
        h('span', { class: 'name' }, a.name),
        dbLabel,
        slider);
    })),
    toggle);
}

const STATUS_UA = { Playing: 'грає', Paused: 'пауза', Stopped: 'стоп', Changing: '…', Opened: 'відкрито', Closed: 'закрито' };
const APP_COLORS = { Spotify: '#1db954', 'YouTube Music': '#ff0033', YouTube: '#ff0033', Chrome: '#4285f4', Edge: '#0ea5e9', Firefox: '#ff7139' };

function pageMusic() {
  const m = state.media;
  const players = m.sessions.length
    ? h('div', { class: 'players' }, m.sessions.map((s) => {
      const ctl = (command) => () => send({ type: 'music', app: s.app, index: s.index, command });
      const playing = s.status === 'Playing';
      return h('div', { class: 'player', style: `--c:${APP_COLORS[s.name] || '#7c5cff'}` },
        h('div', { class: 'player-head' },
          h('span', { class: 'app-badge' }, icon('music'), s.name),
          h('span', { class: 'player-state' },
            playing ? h('span', { class: 'eq' }, h('i'), h('i'), h('i')) : null,
            STATUS_UA[s.status] || s.status)),
        h('div', { class: 'player-title' }, s.title || 'Без назви'),
        s.artist ? h('div', { class: 'player-artist' }, s.artist) : null,
        h('div', { class: 'player-controls' },
          h('button', { class: 'round', type: 'button', onclick: ctl('prev') }, icon('prev')),
          h('button', { class: 'round main', type: 'button', onclick: ctl('playpause') }, icon(playing ? 'pause' : 'play')),
          h('button', { class: 'round', type: 'button', onclick: ctl('next') }, icon('next'))));
    }))
    : empty(m.error || 'Зараз нічого не грає. Запусти Spotify, YouTube Music або YouTube у браузері — плеєр з’явиться тут.', null, 'music');

  const c = TYPE_COLORS.music;
  return h('div', null,
    pageHead('Музика', 'Плеєри на ПК'),
    players,
    h('div', { class: 'section-title' }, 'Швидкі кнопки'),
    h('div', { class: 'grid' },
      tile({ glyph: isPlaying() ? 'pause' : 'play', label: 'Пауза / грати', color: c, active: isPlaying(), onPress: () => send({ type: 'music', command: 'playpause' }) }),
      tile({ glyph: 'prev', label: 'Попередній', color: c, onPress: () => send({ type: 'music', command: 'prev' }) }),
      tile({ glyph: 'next', label: 'Наступний', color: c, onPress: () => send({ type: 'music', command: 'next' }) }),
      tile({ glyph: 'volumeDown', label: 'Гучність −', sub: 'Windows', color: '#64748b', onPress: () => send({ type: 'key', key: 'voldown' }) }),
      tile({ glyph: 'volume', label: 'Гучність +', sub: 'Windows', color: '#64748b', onPress: () => send({ type: 'key', key: 'volup' }) }),
      tile({ glyph: 'volumeX', label: 'Без звуку', sub: 'Windows', color: '#64748b', onPress: () => send({ type: 'key', key: 'mute' }) })));
}

function pageFiles(kind) {
  const isSound = kind === 'sound';
  const list = isSound ? state.files.sounds : state.files.videos;
  const dir = isSound ? state.files.soundsDir : state.files.videosDir;
  const playing = state.obs.playing?.[kind];
  const title = isSound ? 'Звуки' : 'Відео';
  if (!list.length) {
    return h('div', null, pageHead(title),
      empty(isSound
        ? 'Поклади звуки (mp3, wav, ogg…) у теку на ПК — кнопки з’являться автоматично:'
        : 'Поклади відео (mp4, webm, mkv…) у теку на ПК — кнопки з’являться автоматично:', dir, isSound ? 'volume' : 'film'));
  }
  const color = TYPE_COLORS[kind];
  return h('div', null,
    pageHead(title, playing ? `Грає: ${playing}` : `${list.length} файлів`),
    h('div', { class: 'grid' },
      tile({ glyph: 'stop', label: 'Стоп', color: TYPE_COLORS.stopMedia, danger: !!playing, onPress: () => send({ type: 'stopMedia', kind }) }),
      list.map((f) => tile({
        glyph: isSound ? 'volume' : 'film',
        label: f.name,
        color,
        active: playing === f.name,
        sub: playing === f.name ? 'грає' : null,
        onPress: () => send({ type: kind, file: f.file }),
      }))));
}

// ---------- нижній лист: додати кнопку ----------

let sheetOnClose = null;
function openSheet(title, body, onClose) {
  const el = $('#sheet');
  sheetOnClose = onClose || null;
  el.replaceChildren(h('div', { class: 'sheet', onclick: (e) => e.stopPropagation() },
    h('div', { class: 'grabber' }),
    h('div', { class: 'sheet-head' }, h('h2', null, title),
      h('button', { class: 'pill icon-only', type: 'button', 'aria-label': 'Закрити', onclick: closeSheet }, icon('x'))),
    h('div', { class: 'sheet-body' }, body)));
  el.hidden = false;
  el.onclick = closeSheet;
}

function closeSheet() {
  $('#sheet').hidden = true;
  $('#sheet').replaceChildren();
  const cb = sheetOnClose;
  sheetOnClose = null;
  cb?.();
  renderPage();
}

const sameAction = (a, b) => JSON.stringify(a) === JSON.stringify(b);

const ADD_CATS = [
  { id: 'scenes', glyph: 'scene', label: 'Сцени' },
  { id: 'sources', glyph: 'layers', label: 'Джерела' },
  { id: 'audio', glyph: 'mic', label: 'Звук OBS' },
  { id: 'music', glyph: 'music', label: 'Музика' },
  { id: 'sounds', glyph: 'volume', label: 'Звуки' },
  { id: 'videos', glyph: 'film', label: 'Відео' },
  { id: 'obs', glyph: 'live', label: 'Ефір' },
];
let addCat = 'scenes';
let addSourceScene = null;
let sourceCache = {};

// Варіанти кнопок для категорії: [{ label, sub, glyph, action }]
async function addOptions(cat) {
  const o = state.obs;
  switch (cat) {
    case 'scenes':
      return o.scenes.map((s) => ({ label: s, glyph: 'scene', action: { type: 'scene', scene: s } }));
    case 'sources': {
      const scene = addSourceScene || o.currentScene;
      if (!scene) return [];
      if (!sourceCache[scene]) sourceCache[scene] = await request({ type: 'listSources', scene });
      return sourceCache[scene].map((s) => ({
        label: s.name, sub: s.group ? `у групі «${s.group}»` : null, glyph: sourceIcon(s.kind),
        action: { type: 'source', scene: s.scene, source: s.name },
      }));
    }
    case 'audio': {
      const inScene = new Set(o.sceneInputs || []);
      const list = [...o.audio].sort((a, b) => (b.global || inScene.has(b.name)) - (a.global || inScene.has(a.name)));
      return list.map((a) => ({ label: a.name, sub: 'Вимкнути / увімкнути звук', glyph: isMic(a.name) ? 'mic' : 'volume', action: { type: 'mute', input: a.name } }));
    }
    case 'music': {
      const base = [
        { label: 'Пауза / грати', sub: 'Поточний плеєр', glyph: 'playPause', action: { type: 'music', command: 'playpause' } },
        { label: 'Наступний трек', glyph: 'next', action: { type: 'music', command: 'next' } },
        { label: 'Попередній трек', glyph: 'prev', action: { type: 'music', command: 'prev' } },
      ];
      const apps = new Map([['spotify', 'Spotify']]);
      for (const s of state.media.sessions) apps.set(s.app, s.name);
      for (const [app, name] of apps) {
        base.push({ label: `${name} ⏯`, sub: `Пауза / грати лише ${name}`, glyph: 'playPause', action: { type: 'music', app, command: 'playpause' } });
        base.push({ label: `${name} ⏭`, sub: `Наступний трек у ${name}`, glyph: 'next', action: { type: 'music', app, command: 'next' } });
      }
      base.push(
        { label: 'Гучність +', sub: 'Windows', glyph: 'volume', action: { type: 'key', key: 'volup' } },
        { label: 'Гучність −', sub: 'Windows', glyph: 'volumeDown', action: { type: 'key', key: 'voldown' } },
        { label: 'Без звуку', sub: 'Windows', glyph: 'volumeX', action: { type: 'key', key: 'mute' } },
      );
      return base;
    }
    case 'sounds':
      return state.files.sounds.map((f) => ({ label: f.name, glyph: 'volume', action: { type: 'sound', file: f.file } }))
        .concat([{ label: 'Стоп звук', glyph: 'stop', action: { type: 'stopMedia', kind: 'sound' } }]);
    case 'videos':
      return state.files.videos.map((f) => ({ label: f.name, glyph: 'film', action: { type: 'video', file: f.file } }))
        .concat([{ label: 'Стоп відео', glyph: 'stop', action: { type: 'stopMedia', kind: 'video' } }]);
    case 'obs':
      return [
        { label: 'Ефір', sub: 'Старт / стоп трансляції', glyph: 'live', action: { type: 'stream' } },
        { label: 'Запис', sub: 'Старт / стоп запису', glyph: 'record', action: { type: 'record' } },
        { label: 'Стоп медіа', sub: 'Зупинити звук і відео пульта', glyph: 'stop', action: { type: 'stopMedia' } },
      ];
    default: return [];
  }
}

// У групі мають сенс лише дії зі станом «увімкнено / вимкнено»
const GROUPABLE = (a) => !['key', 'stopMedia', 'hotkey', 'volume', 'media', 'multi'].includes(a.type)
  && !(a.type === 'music' && ['next', 'prev', 'stop'].includes(a.command));

// Вибір дії за категоріями. pick(opt) — що робити з вибраним; count(action) — скільки вже додано
function makePicker({ pick, count, filter = () => true }) {
  sourceCache = {};
  addSourceScene = null;
  const segs = h('div', { class: 'segmented' });
  const sub = h('div');
  const list = h('div', { class: 'list' });

  const draw = async () => {
    segs.replaceChildren(...ADD_CATS.map((c) => h('button', {
      class: 'seg' + (c.id === addCat ? ' active' : ''), type: 'button',
      onclick: () => { addCat = c.id; buzz(); draw(); },
    }, icon(c.glyph), c.label)));

    sub.replaceChildren();
    if (addCat === 'sources' && state.obs.connected) {
      const cur = addSourceScene || state.obs.currentScene;
      sub.append(h('div', { class: 'segmented' }, state.obs.scenes.map((s) => h('button', {
        class: 'seg small' + (s === cur ? ' active' : ''), type: 'button',
        onclick: () => { addSourceScene = s; draw(); },
      }, s))));
    }

    const needsObs = ['scenes', 'sources', 'audio', 'obs'].includes(addCat);
    if (needsObs && !state.obs.connected) {
      list.replaceChildren(h('div', { class: 'list-empty' }, 'OBS не підключено — ці кнопки можна додати, коли OBS працює.'));
      return;
    }
    let opts;
    try { opts = (await addOptions(addCat)).filter((o) => filter(o.action)); } catch (e) { list.replaceChildren(h('div', { class: 'list-empty' }, e.message)); return; }
    if (!opts.length) {
      list.replaceChildren(h('div', { class: 'list-empty' }, addCat === 'sounds' || addCat === 'videos'
        ? 'Тека порожня — поклади файли на ПК.' : 'Нічого немає.'));
      return;
    }
    list.replaceChildren(...opts.map((opt) => {
      const n = count(opt.action);
      return h('button', { class: 'row' + (n ? ' added' : ''), type: 'button', style: `--c:${TYPE_COLORS[opt.action.type]}`,
        onclick: () => { buzz(); pick(opt); draw(); } },
      h('span', { class: 'chip' }, icon(opt.glyph)),
      h('span', { class: 'row-text' }, h('b', null, opt.label), opt.sub ? h('small', null, opt.sub) : null),
      h('span', { class: 'add-btn' }, icon(n ? 'check' : 'plus')));
    }));
  };

  draw();
  return h('div', null, segs, sub, list);
}

function openAddSheet() {
  const groupRow = h('button', { class: 'row group-row', type: 'button', style: `--c:${TYPE_COLORS.multi}`,
    onclick: () => { buzz(); closeSheet(); openGroupSheet(null); } },
  h('span', { class: 'chip' }, icon('link')),
  h('span', { class: 'row-text' }, h('b', null, 'Нова група'), h('small', null, 'Кілька дій однією кнопкою, як перемикач')),
  h('span', { class: 'add-btn' }, icon('plus')));

  const picker = makePicker({
    count: (action) => (state.custom || []).filter((b) => sameAction(b.action, action)).length,
    pick: (opt) => saveCustom([...(state.custom || []), { label: opt.label, action: opt.action }], `Додано: ${opt.label}`),
  });
  openSheet('Додати кнопку', h('div', null, h('div', { class: 'list' }, groupRow), picker));
}

// ---------- нижній лист: група ----------

const OPT_GLYPH = { scene: 'scene', source: 'eye', mute: 'mic', music: 'playPause', stream: 'live', record: 'record', sound: 'volume', video: 'film' };

// Зберігає зміни з листа одразу (з невеликою затримкою) і ще раз при закритті —
// щоб нічого не губилось, навіть якщо телефон заблокувався з відкритим листом
function autosaver(commit) {
  let t = null;
  const run = () => { clearTimeout(t); t = null; commit(); };
  return { soon: () => { clearTimeout(t); t = setTimeout(run, 500); }, now: run };
}

// i — індекс кнопки-групи в «Мої» або null для нової
function openGroupSheet(i) {
  let idx = i;
  const orig = i == null ? null : state.custom[i];
  const g = orig ? JSON.parse(JSON.stringify(orig)) : { label: '', action: { type: 'multi', items: [] } };
  const items = g.action.items;
  let lastJson = JSON.stringify(g);

  const nameInput = h('input', { class: 'text-input', value: g.label, maxlength: 40, placeholder: 'Назва групи (необовʼязково)',
    oninput: (e) => { g.label = e.target.value; save.soon(); } });

  const list = h('div', { class: 'list' });
  const drawItems = (changed = true) => {
    if (changed) save.soon();
    if (!items.length) {
      list.replaceChildren(h('div', { class: 'list-empty' }, 'Додай дії нижче — наприклад два джерела або джерело й музику.'));
      return;
    }
    list.replaceChildren(...items.map((it, k) => {
      const a = it.action;
      const sub = k === 0 ? 'головна — її стан вирішує, вмикати чи вимикати' : it.invert ? 'навпаки: вимикається, коли група вмикається' : 'разом із головною';
      return h('div', { class: 'row group-item' + (it.invert ? ' inverted' : ''), style: `--c:${TYPE_COLORS[a.type]}` },
        h('span', { class: 'chip' }, icon(OPT_GLYPH[a.type] || 'grid')),
        h('span', { class: 'row-text' }, h('b', null, shortName(a)), h('small', null, sub)),
        k > 0 ? h('button', { class: 'mini' + (it.invert ? ' on' : ''), type: 'button', title: 'Навпаки',
          onclick: () => { buzz(); it.invert = !it.invert; if (!it.invert) delete it.invert; drawItems(); } }, icon('invert')) : null,
        k > 0 ? h('button', { class: 'mini', type: 'button', title: 'Зробити головною',
          onclick: () => { buzz(); items.unshift(...items.splice(k, 1)); delete items[0].invert; drawItems(); } }, icon('up')) : null,
        h('button', { class: 'mini', type: 'button', title: 'Прибрати',
          onclick: () => { buzz(); items.splice(k, 1); if (items[0]) delete items[0].invert; drawItems(); } }, icon('x')));
    }));
  };

  const picker = makePicker({
    filter: GROUPABLE,
    count: (action) => items.filter((it) => sameAction(it.action, action)).length,
    pick: (opt) => {
      if (items.some((it) => sameAction(it.action, opt.action))) return;
      if (items.length >= 12) { toast('У групі до 12 дій'); return; }
      items.push({ action: opt.action });
      drawItems();
    },
  });

  const save = autosaver(() => {
    if (!items.length) return;
    const btn = { ...g, label: g.label.trim() || items.map((it) => shortName(it.action)).join(' + ').slice(0, 40) };
    const json = JSON.stringify(btn);
    if (json === lastJson) return;
    lastJson = json;
    const next = [...state.custom];
    const created = idx == null;
    if (created) { next.push(btn); idx = next.length - 1; } else next[idx] = btn;
    saveCustom(next, created ? `Групу додано: ${btn.label}` : null);
  });
  drawItems(false);

  openSheet(i == null ? 'Нова група' : 'Група', h('div', null,
    h('div', { class: 'field' }, h('label', null, 'Назва'), nameInput),
    h('div', { class: 'field' }, h('label', null, 'Дії в групі'), list,
      h('div', { class: 'hint-box' }, 'Натискання вмикає все, повторне — вимикає. ', icon('invert'),
        ' «Навпаки» — дія працює протилежно: наприклад, показати BRB і поставити музику на паузу.')),
    h('div', { class: 'field' }, h('label', null, 'Додати в групу'), picker),
    h('div', { class: 'sheet-actions' },
      h('button', { class: 'btn primary', type: 'button', onclick: closeSheet }, icon('check'), 'Готово'))), save.now);
}

// ---------- нижній лист: змінити кнопку ----------

function openEditSheet(i) {
  const b = JSON.parse(JSON.stringify(state.custom[i]));
  const d = describe(b.action);
  const preview = h('div', { class: 'edit-preview' });
  let save = null; // кожна зміна перемальовує прев'ю — тоді ж і зберігаємо
  const drawPreview = () => { preview.replaceChildren(customTile(b, null)); save?.soon(); };

  const nameInput = h('input', { class: 'text-input', value: b.label, maxlength: 40, placeholder: 'Назва',
    oninput: (e) => { b.label = e.target.value; drawPreview(); } });

  const emojis = h('div', { class: 'emojis' });
  const drawEmojis = () => {
    const custom = h('input', { class: 'text-input emoji-input', placeholder: '✏️', maxlength: 8,
      value: b.icon && !EMOJIS.includes(b.icon) ? b.icon : '',
      oninput: (e) => { b.icon = e.target.value.trim() || undefined; drawPreview(); } });
    emojis.replaceChildren(
      h('button', { class: 'emoji' + (!b.icon ? ' sel' : ''), type: 'button', onclick: () => { b.icon = undefined; drawEmojis(); drawPreview(); } }, icon(d.glyph)),
      ...EMOJIS.map((em) => h('button', { class: 'emoji' + (b.icon === em ? ' sel' : ''), type: 'button',
        onclick: () => { b.icon = em; drawEmojis(); drawPreview(); } }, em)),
      custom);
  };

  const swatches = h('div', { class: 'swatches' });
  const drawSwatches = () => swatches.replaceChildren(
    h('button', { class: 'swatch auto' + (!b.color ? ' sel' : ''), type: 'button', 'aria-label': 'Авто',
      onclick: () => { b.color = undefined; drawSwatches(); drawPreview(); } }, !b.color ? icon('check') : null),
    ...SWATCHES.map((c) => h('button', { class: 'swatch' + (b.color === c ? ' sel' : ''), type: 'button', style: `--sw:${c}`,
      onclick: () => { b.color = c; drawSwatches(); drawPreview(); } }, b.color === c ? icon('check') : null)));

  drawPreview(); drawEmojis(); drawSwatches();

  // Зберігаємо одразу після змін і ще раз при закритті: «Готово», ✕ чи тап поза листом
  let lastJson = JSON.stringify(state.custom[i]);
  let deleted = false;
  save = autosaver(() => {
    if (deleted) return;
    const btn = { ...b, label: b.label.trim() || describe(b.action).text };
    const json = JSON.stringify(btn);
    if (json === lastJson) return;
    lastJson = json;
    const next = [...state.custom];
    next[i] = btn;
    saveCustom(next);
  });

  const isGroup = b.action.type === 'multi';
  openSheet(isGroup ? 'Кнопка-група' : 'Кнопка', h('div', null,
    preview,
    h('div', { class: 'field' }, h('label', null, 'Назва'), nameInput),
    h('div', { class: 'field' }, h('label', null, 'Іконка'), emojis),
    h('div', { class: 'field' }, h('label', null, 'Колір'), swatches),
    h('div', { class: 'field' }, h('label', null, 'Що робить'), h('div', { class: 'action-desc' }, d.text),
      isGroup ? h('button', { class: 'pill', type: 'button', style: 'align-self:flex-start',
        onclick: () => { closeSheet(); openGroupSheet(i); } }, icon('pencil'), 'Змінити дії групи') : null),
    h('div', { class: 'sheet-actions' },
      h('button', { class: 'btn danger', type: 'button', onclick: () => {
        buzz();
        deleted = true;
        saveCustom(state.custom.filter((_, j) => j !== i));
        closeSheet();
      } }, icon('trash'), 'Видалити'),
      h('button', { class: 'btn primary', type: 'button', onclick: closeSheet }, icon('check'), 'Готово'))), save.now);
}

// ---------- вкладки й рендер ----------

const TABS = [
  { id: 'custom', glyph: 'star', label: 'Мої', render: pageCustom },
  { id: 'scenes', glyph: 'scene', label: 'Сцени', render: pageScenes },
  { id: 'sources', glyph: 'layers', label: 'Джерела', render: pageSources },
  { id: 'mixer', glyph: 'sliders', label: 'Мікшер', render: pageMixer },
  { id: 'music', glyph: 'music', label: 'Музика', render: pageMusic },
  { id: 'sounds', glyph: 'volume', label: 'Звуки', render: () => pageFiles('sound') },
  { id: 'videos', glyph: 'film', label: 'Відео', render: () => pageFiles('video') },
];
let currentTab = TABS.some((t) => t.id === store('tab')) ? store('tab') : 'custom';

function renderTabs() {
  $('#tabs').replaceChildren(...TABS.map((t) => h('button', {
    class: 'tab' + (t.id === currentTab ? ' active' : ''),
    type: 'button',
    onclick: () => {
      if (t.id !== 'custom') editing = false;
      currentTab = t.id; store('tab', t.id); buzz(); renderTabs(); renderPage(true);
    },
  }, icon(t.glyph), h('span', null, t.label))));
}

let renderQueued = false;
function renderPage(force) {
  if (!state) return;
  if (interacting && !force) { renderQueued = true; return; }
  const page = $('#page');
  const scroll = page.scrollTop;
  page.replaceChildren(TABS.find((t) => t.id === currentTab).render());
  if (!force) page.scrollTop = scroll;
}

function renderTop() {
  const o = state?.obs;
  const dot = $('#dot');
  const line = $('#statusLine');
  if (!connected) {
    dot.className = 'dot bad';
    line.textContent = 'Немає з\'єднання з ПК…';
  } else if (!o?.connected) {
    dot.className = 'dot warn';
    line.textContent = 'ПК ✓ · OBS не підключено';
  } else {
    dot.className = 'dot ok';
    line.textContent = o.streaming ? 'В ЕФІРІ' : o.recording ? 'Йде запис' : 'OBS підключено';
  }
  $('#sceneName').textContent = o?.currentScene || 'StreamDeck';

  const banner = $('#banner');
  banner.hidden = !(connected && o && !o.connected && o.error);
  banner.textContent = o?.error || '';

  for (const [id, key, on, label, g] of [['#btnStream', 'stream', o?.streaming, 'Ефір', 'live'], ['#btnRecord', 'record', o?.recording, 'Запис', 'record']]) {
    if (confirmState[key]) continue;
    const el = $(id);
    el.className = 'pill' + (on ? ' on' : '');
    el.replaceChildren(icon(g), h('span', { class: 'pill-label' }, label));
  }
}

function render() {
  renderTop();
  renderPage();
}

document.addEventListener('pointerup', () => {
  if (interacting && !document.querySelector('.drag-ghost')) interacting = false;
  if (!interacting && renderQueued) { renderQueued = false; renderPage(); }
});

$('#btnStream').addEventListener('click', (e) => confirmTap('stream', e.currentTarget, { type: 'stream' }));
$('#btnRecord').addEventListener('click', (e) => confirmTap('record', e.currentTarget, { type: 'record' }));
for (const el of document.querySelectorAll('[data-icon]')) el.append(icon(el.dataset.icon));

// ---------- повноекранний режим і заборона сну екрана ----------

const isIOS = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
const isInstalled = () => navigator.standalone === true
  || matchMedia('(display-mode: standalone)').matches || matchMedia('(display-mode: fullscreen)').matches;
const canFullscreen = () => document.fullscreenEnabled && !!document.documentElement.requestFullscreen;

// Запущено з початкового екрана — і так на весь екран, кнопка не потрібна
if (isInstalled()) $('#btnFull').hidden = true;

$('#btnFull').addEventListener('click', async () => {
  buzz();
  keepAwake();
  if (!canFullscreen()) { openInstallSheet(); return; }
  try {
    if (document.fullscreenElement) await document.exitFullscreen();
    else await document.documentElement.requestFullscreen({ navigationUI: 'hide' });
  } catch { openInstallSheet(); }
});

// iPhone не дає сторінкам повноекранний режим — лише встановлення на початковий екран
function openInstallSheet(ios = isIOS) {
  const step = (n, text, g) => h('div', { class: 'row install-step' },
    h('span', { class: 'chip' }, g ? icon(g) : String(n)),
    h('span', { class: 'row-text' }, h('b', null, `${n}. ${text[0]}`), text[1] ? h('small', null, text[1]) : null));
  const steps = ios
    ? [
      step(1, ['Натисни «Поділитися»', 'Квадрат зі стрілкою внизу Safari (або ⋯ в адресному рядку)'], 'share'),
      step(2, ['«На початковий екран»', 'Прокрути список дій трохи нижче'], 'plusSquare'),
      step(3, ['«Додати»', 'Зʼявиться іконка StreamDeck'], 'check'),
      step(4, ['Відкривай пульт з іконки', 'Без панелей Safari, на весь екран'], 'grid'),
    ]
    : [
      step(1, ['Меню ⋮ у браузері'], 'grid'),
      step(2, ['«Додати на головний екран» або «Встановити»'], 'plusSquare'),
      step(3, ['Відкривай пульт з іконки'], 'check'),
    ];
  openSheet('На весь екран', h('div', null,
    h('p', { class: 'sheet-note' }, ios
      ? 'На iPhone сторінки не можуть розгорнутись на весь екран — але пульт можна встановити як застосунок:'
      : 'Цей браузер не дозволяє повноекранний режим. Встанови пульт як застосунок:'),
    h('div', { class: 'list' }, steps),
    location.protocol === 'http:' && !isLocalHost
      ? h('a', { class: 'btn primary secure-link', href: 'setup.html' }, icon('lock'), 'Спершу — захищене підключення')
      : null,
    h('p', { class: 'sheet-note' }, location.protocol === 'https:'
      ? 'Поки пульт відкритий, екран не гасне.'
      : 'Щоб екран не гас і пульт не відключався, увімкни захищене підключення (HTTPS) — це один раз.')));
}

// Відкрито з телефона за http — підказуємо перейти на HTTPS (там працює «не гасити екран»)
const isLocalHost = /^(localhost|127\.0\.0\.1|\[::1\])$/.test(location.hostname);
async function secureHint() {
  if (location.protocol !== 'http:' || isLocalHost || store('hideSecureHint') === '1') return;
  try {
    const info = await (await fetch('info', { cache: 'no-store' })).json();
    if (!info.https) return;
  } catch { return; }
  const bar = h('div', { class: 'secure-hint' },
    icon('lock'),
    h('a', { href: 'setup.html' }, h('b', null, 'Екран гасне і пульт відключається?'), h('span', null, 'Увімкни захищене підключення — 1 хвилина')),
    h('button', { type: 'button', 'aria-label': 'Сховати', onclick: () => { store('hideSecureHint', '1'); bar.remove(); } }, icon('x')));
  document.querySelector('.topbar').after(bar);
}
secureHint();

// Екран не гасне, поки пульт відкритий. Wake Lock працює лише через HTTPS,
// тому запасний варіант — крихітне беззвучне відео по колу (iPhone і http)
let wakeLock = null;
let wakeVideo = null;
async function keepAwake() {
  if (document.visibilityState !== 'visible') return;
  if ('wakeLock' in navigator && window.isSecureContext) {
    if (wakeLock) return;
    try {
      wakeLock = await navigator.wakeLock.request('screen');
      wakeLock.addEventListener('release', () => { wakeLock = null; });
      return;
    } catch { /* немає дозволу — пробуємо відео */ }
  }
  if (!wakeVideo) {
    wakeVideo = h('video', { src: 'nosleep.mp4', muted: true, playsinline: true, 'webkit-playsinline': true, loop: true,
      'aria-hidden': 'true', class: 'nosleep' });
    wakeVideo.muted = true;
    document.body.append(wakeVideo);
  }
  if (wakeVideo.paused) wakeVideo.play().catch(() => { /* потрібне натискання — спробуємо при наступному */ });
}
// Відео можна запустити лише після дотику — тому пробуємо при кожному, поки не вийде
document.addEventListener('pointerdown', keepAwake, { passive: true });
document.addEventListener('visibilitychange', keepAwake);

if ('serviceWorker' in navigator && window.isSecureContext) {
  navigator.serviceWorker.register('sw.js').catch(() => {});
}

renderTabs();
renderTop();
connect();
