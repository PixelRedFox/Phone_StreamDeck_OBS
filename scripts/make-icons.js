// Генерує PNG-іконки PWA без зовнішніх залежностей: темний фон і сітка кольорових кнопок.
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';

const OUT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', 'public', 'icons');
const BG = [15, 17, 23];
const COLORS = [[99, 102, 241], [239, 68, 68], [34, 197, 94], [245, 158, 11], [236, 72, 153], [14, 165, 233]];

// Покриття пікселя заокругленим прямокутником (з простим згладжуванням)
function roundRect(x, y, rx, ry, w, h, r) {
  const cx = Math.max(rx + r, Math.min(x, rx + w - r));
  const cy = Math.max(ry + r, Math.min(y, ry + h - r));
  const d = Math.hypot(x - cx, y - cy) - r;
  return Math.max(0, Math.min(1, 0.5 - d));
}

function render(size) {
  const px = Buffer.alloc(size * size * 4);
  const pad = size * 0.2; // безпечна зона для maskable
  const gap = size * 0.05;
  const cell = (size - pad * 2 - gap * 2) / 3;
  const rows = 2;
  const top = (size - (cell * rows + gap)) / 2;
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      let c = BG;
      for (let i = 0; i < 6; i++) {
        const col = i % 3, row = Math.floor(i / 3);
        const a = roundRect(x + 0.5, y + 0.5, pad + col * (cell + gap), top + row * (cell + gap), cell, cell, cell * 0.22);
        if (a > 0) c = c.map((v, k) => v * (1 - a) + COLORS[i][k] * a);
      }
      const o = (y * size + x) * 4;
      px[o] = c[0]; px[o + 1] = c[1]; px[o + 2] = c[2]; px[o + 3] = 255;
    }
  }
  return png(size, size, px);
}

// Іконка програми Windows — як логотип у вікні: градієнтний квадрат з білою сіткою 2×2,
// прозорі кути. Проста форма, щоб читалась і в треї на 16 px.
function renderApp(size, { bleed = false } = {}) {
  const px = Buffer.alloc(size * size * 4);
  const from = [124, 92, 255], to = [6, 182, 212];
  const inset = !bleed && size >= 48 ? size * 0.04 : 0;
  const box = size - inset * 2;
  const pad = box * 0.24, gap = box * 0.1;
  const cell = (box - pad * 2 - gap) / 2;
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const bgA = bleed ? 1 : roundRect(x + 0.5, y + 0.5, inset, inset, box, box, box * 0.28);
      const t = (x + y) / (2 * size);
      let c = from.map((v, k) => v + (to[k] - v) * t);
      for (let i = 0; i < 4; i++) {
        const a = roundRect(x + 0.5, y + 0.5, inset + pad + (i % 2) * (cell + gap), inset + pad + Math.floor(i / 2) * (cell + gap), cell, cell, cell * 0.3);
        if (a > 0) c = c.map((v) => v * (1 - a) + 255 * a);
      }
      const o = (y * size + x) * 4;
      px[o] = c[0]; px[o + 1] = c[1]; px[o + 2] = c[2]; px[o + 3] = Math.round(bgA * 255);
    }
  }
  return png(size, size, px);
}

// ICO з PNG-кадрами (підтримується з Windows Vista)
function ico(images) {
  const header = Buffer.alloc(6 + images.length * 16);
  header.writeUInt16LE(1, 2);
  header.writeUInt16LE(images.length, 4);
  let offset = header.length;
  images.forEach(({ size, data }, i) => {
    const e = 6 + i * 16;
    header[e] = size >= 256 ? 0 : size;
    header[e + 1] = size >= 256 ? 0 : size;
    header.writeUInt16LE(1, e + 4);
    header.writeUInt16LE(32, e + 6);
    header.writeUInt32LE(data.length, e + 8);
    header.writeUInt32LE(offset, e + 12);
    offset += data.length;
  });
  return Buffer.concat([header, ...images.map((i) => i.data)]);
}

function crc32(buf) {
  let c = ~0;
  for (const b of buf) {
    c ^= b;
    for (let k = 0; k < 8; k++) c = (c >>> 1) ^ (0xedb88320 & -(c & 1));
  }
  return ~c >>> 0;
}

function chunk(type, data) {
  const len = Buffer.alloc(4); len.writeUInt32BE(data.length);
  const td = Buffer.concat([Buffer.from(type), data]);
  const crc = Buffer.alloc(4); crc.writeUInt32BE(crc32(td));
  return Buffer.concat([len, td, crc]);
}

function png(w, h, rgba) {
  const raw = Buffer.alloc((w * 4 + 1) * h);
  for (let y = 0; y < h; y++) rgba.copy(raw, y * (w * 4 + 1) + 1, y * w * 4, (y + 1) * w * 4);
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(w, 0); ihdr.writeUInt32BE(h, 4);
  ihdr[8] = 8; ihdr[9] = 6; // 8 біт, RGBA
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', ihdr),
    chunk('IDAT', zlib.deflateSync(raw)),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

fs.mkdirSync(OUT, { recursive: true });
for (const size of [192, 512]) {
  fs.writeFileSync(path.join(OUT, `icon-${size}.png`), render(size));
  console.log(`icon-${size}.png`);
}

const DESKTOP = path.resolve(OUT, '..', '..', 'desktop');
const frames = [16, 20, 24, 32, 40, 48, 64, 128, 256].map((size) => ({ size, data: renderApp(size) }));
fs.writeFileSync(path.join(DESKTOP, 'icon.ico'), ico(frames));
fs.writeFileSync(path.join(DESKTOP, 'icon.png'), renderApp(256));
console.log('desktop/icon.ico, desktop/icon.png');

// iPhone сам заокруглює кути — тому квадрат без прозорих кутів
fs.writeFileSync(path.join(OUT, 'apple-touch-icon.png'), renderApp(180, { bleed: true }));
console.log('apple-touch-icon.png');
