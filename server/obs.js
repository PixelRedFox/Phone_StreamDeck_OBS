// Підключення до OBS через вбудований obs-websocket v5 (OBS 28+).
import { EventEmitter } from 'node:events';
import OBSWebSocket from 'obs-websocket-js';

export const SFX_INPUT = 'StreamDeck SFX';
export const VIDEO_INPUT = 'StreamDeck Video';

const MEDIA_ACTIONS = {
  play: 'OBS_WEBSOCKET_MEDIA_INPUT_ACTION_PLAY',
  pause: 'OBS_WEBSOCKET_MEDIA_INPUT_ACTION_PAUSE',
  stop: 'OBS_WEBSOCKET_MEDIA_INPUT_ACTION_STOP',
  restart: 'OBS_WEBSOCKET_MEDIA_INPUT_ACTION_RESTART',
  next: 'OBS_WEBSOCKET_MEDIA_INPUT_ACTION_NEXT',
  prev: 'OBS_WEBSOCKET_MEDIA_INPUT_ACTION_PREVIOUS',
};

function emptyState() {
  return {
    connected: false,
    error: null,
    scenes: [],
    currentScene: null,
    sources: [],
    sceneInputs: [],
    groupItems: [],
    audio: [],
    streaming: false,
    recording: false,
    playing: { sound: null, video: null },
  };
}

export class ObsController extends EventEmitter {
  constructor({ url, password }) {
    super();
    this.url = url;
    this.password = password || undefined;
    this.obs = new OBSWebSocket();
    this.state = emptyState();
    this.lastFile = {};
    this.inputNames = { sound: SFX_INPUT, video: VIDEO_INPUT };
    this.reconnectTimer = null;
    this.bindEvents();
  }

  changed() { this.emit('change'); }
  call(...args) {
    return this.obs.call(...args).catch((e) => { throw new Error(translateObsError(e.message)); });
  }

  start() { this.connect(); }

  async connect() {
    this.reconnectTimer = null;
    try {
      await this.obs.connect(this.url, this.password);
      this.state.connected = true;
      this.state.error = null;
      console.log(`[obs] підключено до ${this.url}`);
      await this.refreshAll();
    } catch (e) {
      this.state = { ...emptyState(), error: describeError(e) };
      this.changed();
      this.scheduleReconnect();
    }
  }

  stop() {
    this.stopped = true;
    clearTimeout(this.reconnectTimer);
    this.obs.disconnect().catch(() => {});
  }

  scheduleReconnect() {
    if (this.reconnectTimer || this.stopped) return;
    this.reconnectTimer = setTimeout(() => this.connect(), 3000);
  }

  bindEvents() {
    const o = this.obs;
    o.on('ConnectionClosed', (e) => {
      if (this.state.connected) console.log('[obs] з\'єднання закрито');
      this.state = { ...emptyState(), error: describeError(e) };
      this.changed();
      this.scheduleReconnect();
    });
    o.on('CurrentProgramSceneChanged', async ({ sceneName }) => {
      this.state.currentScene = sceneName;
      await this.safe(() => this.refreshSources());
    });
    o.on('SceneListChanged', () => this.safe(() => this.refreshScenes()));
    o.on('SceneNameChanged', () => this.safe(() => this.refreshScenes()));
    for (const ev of ['SceneItemCreated', 'SceneItemRemoved', 'SceneItemListReindexed']) {
      o.on(ev, ({ sceneName }) => {
        if (sceneName === this.state.currentScene) this.safe(() => this.refreshSources());
      });
    }
    o.on('SceneItemEnableStateChanged', ({ sceneName, sceneItemId, sceneItemEnabled }) => {
      const item = sceneName === this.state.currentScene
        ? this.state.sources.find((s) => s.id === sceneItemId)
        : this.state.groupItems.find((g) => g.group === sceneName && g.id === sceneItemId);
      if (item) { item.enabled = sceneItemEnabled; this.changed(); }
    });
    o.on('InputMuteStateChanged', ({ inputName, inputMuted }) => {
      const a = this.state.audio.find((x) => x.name === inputName);
      if (a) { a.muted = inputMuted; this.changed(); }
    });
    o.on('InputVolumeChanged', ({ inputName, inputVolumeDb }) => {
      const a = this.state.audio.find((x) => x.name === inputName);
      if (a) { a.db = inputVolumeDb; this.changed(); }
    });
    for (const ev of ['InputCreated', 'InputRemoved', 'InputNameChanged']) {
      o.on(ev, () => this.safe(async () => { await this.refreshAudio(); await this.refreshSources(); }));
    }
    o.on('StreamStateChanged', ({ outputActive }) => { this.state.streaming = outputActive; this.changed(); });
    o.on('RecordStateChanged', ({ outputActive }) => { this.state.recording = outputActive; this.changed(); });
    o.on('MediaInputPlaybackEnded', ({ inputName }) => this.safe(() => this.onMediaEnded(inputName)));
  }

  async safe(fn) {
    try { await fn(); } catch (e) { console.error('[obs]', e.message); }
  }

  async refreshAll() {
    await this.refreshScenes();
    await this.refreshAudio();
    const [stream, record] = await Promise.all([this.call('GetStreamStatus'), this.call('GetRecordStatus')]);
    this.state.streaming = stream.outputActive;
    this.state.recording = record.outputActive;
    this.changed();
  }

  async refreshScenes() {
    const { scenes, currentProgramSceneName } = await this.call('GetSceneList');
    // OBS повертає сцени знизу вгору — розвертаємо, щоб порядок був як в інтерфейсі OBS
    this.state.scenes = scenes.map((s) => s.sceneName).reverse();
    this.state.currentScene = currentProgramSceneName;
    await this.refreshSources();
  }

  async refreshSources() {
    const scene = this.state.currentScene;
    if (!scene) { this.state.sources = []; this.changed(); return; }
    const { sceneItems } = await this.call('GetSceneItemList', { sceneName: scene });
    this.state.sources = sceneItems
      .map((i) => ({ id: i.sceneItemId, name: i.sourceName, enabled: i.sceneItemEnabled, kind: i.inputKind || (i.isGroup ? 'group' : 'scene') }))
      .reverse();
    // Назви всіх джерел сцени разом із вмістом груп — мікшер показує лише їх
    const names = sceneItems.map((i) => i.sourceName);
    const groupItems = []; // вміст груп OBS — щоб підсвічувати кнопки джерел усередині груп
    for (const g of sceneItems.filter((i) => i.isGroup)) {
      try {
        const { sceneItems: kids } = await this.call('GetGroupSceneItemList', { sceneName: g.sourceName });
        names.push(...kids.map((k) => k.sourceName));
        groupItems.push(...kids.map((k) => ({ group: g.sourceName, id: k.sceneItemId, name: k.sourceName, enabled: k.sceneItemEnabled })));
      } catch { /* група зникла */ }
    }
    this.state.sceneInputs = names;
    this.state.groupItems = groupItems;
    this.changed();
  }

  async refreshAudio() {
    const { inputs } = await this.call('GetInputList');
    const special = new Set(Object.values(await this.call('GetSpecialInputs')).filter(Boolean));
    const audio = [];
    for (const input of inputs) {
      try {
        const { inputMuted } = await this.call('GetInputMute', { inputName: input.inputName });
        const { inputVolumeDb } = await this.call('GetInputVolume', { inputName: input.inputName });
        audio.push({ name: input.inputName, muted: inputMuted, db: inputVolumeDb, global: special.has(input.inputName) });
      } catch {
        // джерело без аудіо
      }
    }
    this.state.audio = audio;
    this.changed();
  }

  requireConnected() {
    if (!this.state.connected) throw new Error('OBS не підключено');
  }

  // ---------- дії ----------

  async setScene(sceneName) {
    this.requireConnected();
    await this.call('SetCurrentProgramScene', { sceneName });
    // OBS шле подію лише після завершення переходу — підсвічуємо сцену одразу
    if (this.state.currentScene !== sceneName) {
      this.state.currentScene = sceneName;
      await this.refreshSources();
    }
  }

  // Перемикає видимість джерела. Можна передати id елемента сцени або назву джерела.
  async toggleSource({ scene, id, source, enabled }) {
    this.requireConnected();
    const sceneName = scene || this.state.currentScene;
    let sceneItemId = id;
    if (sceneItemId == null) {
      ({ sceneItemId } = await this.call('GetSceneItemId', { sceneName, sourceName: source }));
    }
    if (enabled == null) {
      const cur = await this.call('GetSceneItemEnabled', { sceneName, sceneItemId });
      enabled = !cur.sceneItemEnabled;
    }
    await this.call('SetSceneItemEnabled', { sceneName, sceneItemId, sceneItemEnabled: enabled });
  }

  // Джерела будь-якої сцени (з вмістом груп) — для редактора кнопок
  async listSources(sceneName) {
    this.requireConnected();
    const { sceneItems } = await this.call('GetSceneItemList', { sceneName });
    const out = [];
    for (const i of [...sceneItems].reverse()) {
      out.push({ name: i.sourceName, kind: i.inputKind || (i.isGroup ? 'group' : 'scene'), scene: sceneName });
      if (!i.isGroup) continue;
      try {
        const { sceneItems: kids } = await this.call('GetGroupSceneItemList', { sceneName: i.sourceName });
        for (const k of [...kids].reverse()) out.push({ name: k.sourceName, kind: k.inputKind, scene: i.sourceName, group: i.sourceName });
      } catch { /* група зникла */ }
    }
    return out;
  }

  async toggleMute(inputName) {
    this.requireConnected();
    await this.call('ToggleInputMute', { inputName });
  }

  async setVolume(inputName, db) {
    this.requireConnected();
    await this.call('SetInputVolume', { inputName, inputVolumeDb: Math.max(-100, Math.min(26, Number(db))) });
  }

  async toggleStream() { this.requireConnected(); await this.call('ToggleStream'); }
  async toggleRecord() { this.requireConnected(); await this.call('ToggleRecord'); }

  // ---------- явні стани (для груп-перемикачів) ----------

  async isSourceEnabled({ scene, id, source }) {
    this.requireConnected();
    const sceneName = scene || this.state.currentScene;
    const sceneItemId = id ?? (await this.call('GetSceneItemId', { sceneName, sourceName: source })).sceneItemId;
    return (await this.call('GetSceneItemEnabled', { sceneName, sceneItemId })).sceneItemEnabled;
  }

  async isMuted(inputName) {
    this.requireConnected();
    return (await this.call('GetInputMute', { inputName })).inputMuted;
  }

  async setMute(inputName, inputMuted) {
    this.requireConnected();
    await this.call('SetInputMute', { inputName, inputMuted });
  }

  async setStream(on) {
    this.requireConnected();
    if (this.state.streaming !== on) await this.call(on ? 'StartStream' : 'StopStream');
  }

  async setRecord(on) {
    this.requireConnected();
    if (this.state.recording !== on) await this.call(on ? 'StartRecord' : 'StopRecord');
  }

  async hotkey(hotkeyName) {
    this.requireConnected();
    await this.call('TriggerHotkeyByName', { hotkeyName });
  }

  // Керування існуючим медіа-джерелом OBS (play/pause/stop/restart/next/prev)
  async mediaAction(inputName, action) {
    this.requireConnected();
    const mediaAction = MEDIA_ACTIONS[action];
    if (!mediaAction) throw new Error(`Невідома медіа-дія: ${action}`);
    await this.call('TriggerMediaInputAction', { inputName, mediaAction });
  }

  async inputExists(inputName) {
    const { inputs } = await this.call('GetInputList');
    return inputs.some((i) => i.inputName === inputName);
  }

  async fitToCanvas(sceneName, sceneItemId) {
    const { baseWidth, baseHeight } = await this.call('GetVideoSettings');
    await this.call('SetSceneItemTransform', {
      sceneName,
      sceneItemId,
      sceneItemTransform: {
        positionX: 0, positionY: 0, alignment: 5,
        boundsType: 'OBS_BOUNDS_SCALE_INNER', boundsAlignment: 0,
        boundsWidth: baseWidth, boundsHeight: baseHeight,
      },
    });
  }

  // Гарантує, що наше службове джерело є в поточній сцені (щоб звук/відео йшли в ефір).
  async ensureInScene(sceneName, inputName, isVideo) {
    try {
      const { sceneItemId } = await this.call('GetSceneItemId', { sceneName, sourceName: inputName });
      const { sceneItemEnabled } = await this.call('GetSceneItemEnabled', { sceneName, sceneItemId });
      return { sceneItemId, enabled: sceneItemEnabled };
    } catch {
      // додаємо прихованим, інакше restart_on_activate запустить попередній файл
      const { sceneItemId } = await this.call('CreateSceneItem', { sceneName, sourceName: inputName, sceneItemEnabled: false });
      if (isVideo) await this.fitToCanvas(sceneName, sceneItemId);
      return { sceneItemId, enabled: false };
    }
  }

  // Знаходить робоче службове джерело або створює нове. Видалене в OBS джерело іноді
  // «зависає»: воно є у списку, але в сцену його не додати — тоді беремо назву "… 2" тощо.
  async placeInput(kind, sceneName, inputSettings) {
    const base = kind === 'video' ? VIDEO_INPUT : SFX_INPUT;
    const { inputs } = await this.call('GetInputList');
    const names = new Set(inputs.map((i) => i.inputName));
    const candidates = [...new Set([this.inputNames[kind], base, ...[2, 3, 4, 5, 6, 7, 8, 9].map((n) => `${base} ${n}`)])];
    for (const inputName of candidates) {
      if (!names.has(inputName)) {
        const { sceneItemId } = await this.call('CreateInput', {
          sceneName, inputName, inputKind: 'ffmpeg_source', inputSettings, sceneItemEnabled: true,
        });
        await this.call('SetInputAudioMonitorType', { inputName, monitorType: 'OBS_MONITORING_TYPE_MONITOR_AND_OUTPUT' });
        if (kind === 'video') await this.fitToCanvas(sceneName, sceneItemId);
        return { inputName, created: true };
      }
      try {
        return { inputName, ...(await this.ensureInScene(sceneName, inputName, kind === 'video')) };
      } catch { /* завислий вхід — пробуємо наступну назву */ }
    }
    throw new Error('Не вдалося додати медіа-джерело в сцену OBS');
  }

  // Відтворює файл через службове медіа-джерело OBS: чути і в ефірі, і в навушниках.
  async playFile(kind, file, label) {
    this.requireConnected();
    const sceneName = this.state.currentScene;
    const inputSettings = {
      local_file: file,
      is_local_file: true,
      looping: false,
      restart_on_activate: true,
      close_when_inactive: true,
      clear_on_media_end: true,
    };

    const { inputName, created, sceneItemId, enabled } = await this.placeInput(kind, sceneName, inputSettings);
    if (this.inputNames[kind] !== inputName) delete this.lastFile[kind];
    this.inputNames[kind] = inputName;
    if (!created) {
      if (this.lastFile[kind] !== file) await this.call('SetInputSettings', { inputName, inputSettings, overlay: true });
      if (!enabled) await this.call('SetSceneItemEnabled', { sceneName, sceneItemId, sceneItemEnabled: true });
      // Явний рестарт: restart_on_activate спрацьовує не завжди (напр. після зміни сцени)
      await this.call('TriggerMediaInputAction', { inputName, mediaAction: MEDIA_ACTIONS.restart });
    }
    this.lastFile[kind] = file;
    this.state.playing[kind] = label;
    this.changed();
  }

  async stopPlayback(kind) {
    this.requireConnected();
    const kinds = kind ? [kind] : ['sound', 'video'];
    for (const k of kinds) {
      const inputName = this.inputNames[k];
      if (!(await this.inputExists(inputName))) continue;
      await this.call('TriggerMediaInputAction', { inputName, mediaAction: MEDIA_ACTIONS.stop });
      await this.onMediaEnded(inputName);
    }
  }

  async onMediaEnded(inputName) {
    if (inputName === this.inputNames.video) {
      this.state.playing.video = null;
      // ховаємо відео після завершення, щоб не лишався чорний кадр
      const sceneName = this.state.currentScene;
      try {
        const { sceneItemId } = await this.call('GetSceneItemId', { sceneName, sourceName: inputName });
        await this.call('SetSceneItemEnabled', { sceneName, sceneItemId, sceneItemEnabled: false });
      } catch { /* відео немає в цій сцені */ }
    } else if (inputName === this.inputNames.sound) {
      this.state.playing.sound = null;
    } else {
      return;
    }
    this.changed();
  }
}

// Найчастіші відповіді obs-websocket — зрозумілою мовою для телефона
function translateObsError(msg = '') {
  if (/No scene items were found/i.test(msg)) return 'джерела немає в цій сцені';
  if (/No source was found|No input was found|No scene was found/i.test(msg)) return 'не знайдено в OBS (перейменовано або видалено?)';
  if (/output is (not )?active|Output already/i.test(msg)) return 'ефір/запис уже в цьому стані';
  return msg;
}

function describeError(e) {
  if (!e) return null;
  const msg = e.message || String(e);
  if (/authentication/i.test(msg) || e.code === 4009) return 'Невірний пароль OBS WebSocket';
  if (/ECONNREFUSED|connect/i.test(msg) || e.code === 1006) return 'OBS не запущено або WebSocket-сервер вимкнено (Інструменти → Налаштування WebSocket-сервера)';
  return msg;
}
