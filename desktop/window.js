'use strict';

const $ = (sel) => document.querySelector(sel);
let status = null;
let selected = 0; // яка з IP-адрес показана в QR
let setupMode = false;

let toastTimer;
function toast(text) {
  const el = $('#toast');
  el.textContent = text;
  el.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { el.hidden = true; }, 1500);
}

function setRow(dotId, textId, level, text) {
  $(dotId).className = `dot ${level}`;
  $(textId).textContent = text;
}

function render() {
  const s = status;
  $('#version').textContent = `v${s.version}`;

  // Основний QR — захищений пульт (https); «Перше підключення» — сторінка встановлення сертифіката
  const hasSecure = s.secureUrls.length > 0;
  if (!hasSecure) setupMode = false;
  const urls = setupMode ? s.setupUrls : hasSecure ? s.secureUrls : s.urls;
  $('#mode').hidden = !hasSecure;
  $('#mode').textContent = setupMode ? '← Назад до пульта' : 'Перше підключення телефона';
  $('#qrHint').innerHTML = setupMode
    ? 'Відскануй — відкриється інструкція:<br>встановити сертифікат (один раз)'
    : hasSecure
      ? 'Відскануй камерою телефона<br>(той самий Wi-Fi)'
      : 'Відскануй камерою телефона<br>(той самий Wi-Fi)';
  $('.qr-card').classList.toggle('setup', setupMode);
  if (selected >= urls.length) selected = 0;
  const u = urls[selected];
  $('#qr').src = u ? u.qr : '';
  $('#url').textContent = u ? u.url : 'Немає мережі';
  $('#urls').replaceChildren(...(urls.length > 1 ? urls.map((x, i) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'chip' + (i === selected ? ' active' : '');
    b.textContent = x.name;
    b.title = x.url;
    b.onclick = () => { selected = i; render(); };
    return b;
  }) : []));

  const o = s.obs;
  if (o.connected) setRow('#obsDot', '#obsText', 'ok', `Підключено · ${o.scene || ''}`);
  else setRow('#obsDot', '#obsText', 'warn', o.error || 'Підключення…');
  $('#live').hidden = !o.streaming;
  $('#rec').hidden = !o.recording;

  setRow('#phoneDot', '#phoneText', s.phones ? 'ok' : '',
    s.phones ? `${s.phones} підключено` : 'Ще не підключено');

  if (!s.music.available) setRow('#musicDot', '#musicText', '', 'Недоступно');
  else setRow('#musicDot', '#musicText', s.music.players ? 'ok' : '',
    s.music.players ? `Плеєрів: ${s.music.players}` : 'Нічого не грає');

  $('#autostart').checked = s.autostart;
}

$('#mode').addEventListener('click', () => { setupMode = !setupMode; render(); });

$('#url').addEventListener('click', () => {
  const list = !status ? [] : setupMode ? status.setupUrls : status.secureUrls.length ? status.secureUrls : status.urls;
  const u = list[selected];
  if (!u) return;
  window.deck.run('copy', u.url);
  toast('Адресу скопійовано');
});

for (const b of document.querySelectorAll('[data-cmd]')) {
  b.addEventListener('click', () => window.deck.run(b.dataset.cmd));
}

$('#autostart').addEventListener('change', (e) => window.deck.run('autostart', e.target.checked));

window.deck.onStatus((s) => { status = s; render(); });
window.deck.getStatus().then((s) => { status = s; render(); });
