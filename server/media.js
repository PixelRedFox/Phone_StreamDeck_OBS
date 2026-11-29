// Керування музикою на ПК (Spotify, YouTube Music, YouTube у браузері) через
// постійно запущений PowerShell-хелпер media.ps1 (Windows SMTC + медіаклавіші).
import { EventEmitter } from 'node:events';
import { spawn } from 'node:child_process';
import { createInterface } from 'node:readline';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const HELPER = path.join(path.dirname(fileURLToPath(import.meta.url)), 'media.ps1');
const POLL_MS = 1500;

export function appName(appId) {
  const s = appId.toLowerCase();
  if (s.includes('spotify')) return 'Spotify';
  if (s.includes('youtube-music') || s.includes('youtube music') || s.includes('youtubemusic') || s.includes('music.youtube')) return 'YouTube Music';
  if (s.includes('youtube.com')) return 'YouTube';
  if (s.includes('chrome')) return 'Chrome';
  if (s.includes('msedge')) return 'Edge';
  if (s.includes('firefox') || appId === '308046B0AF4A39CB') return 'Firefox';
  if (s.includes('opera')) return 'Opera';
  if (s.includes('brave')) return 'Brave';
  // Встановлені сайти й UWP: "site.com-HASH_xxx!App" / "Vendor.App_xxx!App" → назва пакета
  if (appId.includes('!')) return appId.split('!')[0].split('_')[0].replace(/-[0-9A-F]{8}$/i, '');
  return appId.replace(/\.exe$/i, '');
}

export class MediaController extends EventEmitter {
  constructor() {
    super();
    this.state = { available: false, error: null, sessions: [] };
    this.pending = new Map();
    this.nextId = 1;
    this.proc = null;
    this.lastJson = '';
  }

  start() {
    if (process.platform !== 'win32') {
      this.state.error = 'Керування музикою підтримується лише на Windows';
      return;
    }
    this.spawn();
    this.timer = setInterval(() => this.poll(), POLL_MS);
    this.poll();
  }

  spawn() {
    this.proc = spawn('powershell.exe',
      ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-File', HELPER],
      { windowsHide: true, stdio: ['pipe', 'pipe', 'pipe'] });
    createInterface({ input: this.proc.stdout }).on('line', (line) => this.onLine(line));
    this.proc.stderr.on('data', (d) => console.error('[media]', d.toString().trim()));
    this.proc.on('exit', () => {
      for (const { reject } of this.pending.values()) reject(new Error('Медіа-хелпер перезапускається'));
      this.pending.clear();
      this.proc = null;
      if (!this.stopped) setTimeout(() => this.spawn(), 2000);
    });
  }

  stop() {
    this.stopped = true;
    clearInterval(this.timer);
    this.proc?.kill();
  }

  onLine(line) {
    let msg;
    try { msg = JSON.parse(line.replace(/^﻿/, '')); } catch { return; }
    const p = this.pending.get(msg.id);
    if (!p) return;
    this.pending.delete(msg.id);
    clearTimeout(p.timeout);
    if (msg.error) p.reject(new Error(msg.error === 'not_found' ? 'Цей плеєр зараз нічого не відтворює' : msg.error));
    else p.resolve(msg);
  }

  request(payload) {
    return new Promise((resolve, reject) => {
      if (!this.proc) return reject(new Error('Медіа-хелпер не запущено'));
      const id = this.nextId++;
      const timeout = setTimeout(() => {
        this.pending.delete(id);
        reject(new Error('Медіа-хелпер не відповідає'));
      }, 8000);
      this.pending.set(id, { resolve, reject, timeout });
      this.proc.stdin.write(JSON.stringify({ id, ...payload }) + '\n');
    });
  }

  async poll() {
    if (this.polling) return;
    this.polling = true;
    try {
      const res = await this.request({ op: 'list' });
      const seen = {};
      const sessions = (res.sessions || []).map((s) => {
        const index = seen[s.app] = (seen[s.app] ?? -1) + 1;
        return { app: s.app, index, name: appName(s.app), title: s.title || '', artist: s.artist || '', status: s.status, current: !!s.current };
      });
      this.update({ available: !!res.available, error: res.smtcError || null, sessions });
    } catch (e) {
      this.update({ ...this.state, error: e.message });
    } finally {
      this.polling = false;
    }
  }

  update(state) {
    const json = JSON.stringify(state);
    if (json === this.lastJson) return;
    this.lastJson = json;
    this.state = state;
    this.emit('change');
  }

  // command: playpause | play | pause | next | prev | stop
  // app: підрядок appId ("spotify", "chrome") або повний appId; без app — поточна сесія Windows
  async control(command, app, index = 0) {
    await this.request({ op: 'control', command, app: app || '', index });
    // Одразу відмічаємо новий стан — інакше швидке повторне натискання групи побачить старий
    if (command === 'play' || command === 'pause') {
      const a = (app || '').toLowerCase();
      const hit = this.state.sessions.filter((s) => (a ? s.app.toLowerCase().includes(a) : s.current));
      if (hit.length) {
        for (const s of hit) s.status = command === 'play' ? 'Playing' : 'Paused';
        this.lastJson = '';
        this.emit('change');
      }
    }
    setTimeout(() => this.poll(), 300);
  }

  // Чи грає щось (app — підрядок appId, без нього — будь-який плеєр)
  isPlaying(app) {
    const a = (app || '').toLowerCase();
    return this.state.sessions.some((s) => s.status === 'Playing' && s.app.toLowerCase().includes(a));
  }

  // key: playpause | next | prev | stop | mute | voldown | volup
  async key(key) {
    await this.request({ op: 'key', key });
    setTimeout(() => this.poll(), 300);
  }
}
