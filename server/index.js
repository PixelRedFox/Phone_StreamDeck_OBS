// Запуск сервера з консолі: `npm start` або start.bat.
// Дані ті самі, що й у програми StreamDeck OBS.exe, — щоб кнопки не «губились» між режимами.
import os from 'node:os';
import path from 'node:path';
import qrcode from 'qrcode-terminal';
import { startServer } from './app.js';

const dataDir = process.env.STREAMDECK_DATA
  || path.join(process.env.APPDATA || path.join(os.homedir(), '.config'), 'StreamDeck OBS');
const deck = startServer({ dataDir });

try {
  await deck.ready;
} catch (e) {
  console.error(e.message);
  process.exit(1);
}

const s = deck.status();
console.log('\n=== StreamDeck для OBS запущено ===');
console.log(`Локально:  http://localhost:${s.port}`);
for (const u of s.urls) console.log(`Телефон:   ${u.url}  (${u.name})`);
if (s.urls[0]) {
  console.log('\nВідскануй QR-код телефоном (той самий Wi-Fi):');
  qrcode.generate(s.urls[0].url, { small: true });
}
console.log(`Звуки: ${s.soundsDir}`);
console.log(`Відео: ${s.videosDir}\n`);
