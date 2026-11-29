// Збирає десктоп-програму: dist/StreamDeck OBS-win32-x64/StreamDeck OBS.exe
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { packager } from '@electron/packager';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

// Не пакуємо особисті дані та службові файли — налаштування програма тримає в %APPDATA%
const IGNORE = [
  /^\/dist($|\/)/, /^\/media($|\/)/, /^\/scripts($|\/)/, /^\/\.claude($|\/)/,
  /^\/config\.json$/, /^\/start\.bat$/, /^\/README\.md$/, /^\/\.gitignore$/,
];

const [appPath] = await packager({
  dir: ROOT,
  out: path.join(ROOT, 'dist'),
  overwrite: true,
  platform: 'win32',
  arch: 'x64',
  name: 'StreamDeck OBS',
  executableName: 'StreamDeck OBS',
  icon: path.join(ROOT, 'desktop', 'icon.ico'),
  asar: false, // PowerShell-хелпер має лежати звичайним файлом
  prune: true,
  ignore: IGNORE,
  appCopyright: 'StreamDeck OBS',
  win32metadata: {
    CompanyName: 'StreamDeck OBS',
    FileDescription: 'StreamDeck для OBS',
    ProductName: 'StreamDeck OBS',
    InternalName: 'StreamDeck OBS',
  },
});

// Chromium везе ~50 МБ перекладів власних меню — лишаємо українську й англійську
const locales = path.join(appPath, 'locales');
for (const f of fs.readdirSync(locales)) {
  if (!['uk.pak', 'en-US.pak'].includes(f)) fs.rmSync(path.join(locales, f));
}

console.log(`Готово: ${path.join(appPath, 'StreamDeck OBS.exe')}`);
