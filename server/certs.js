// Власний центр сертифікації (CA) для HTTPS у домашній мережі.
// CA створюється один раз і встановлюється на телефон; сертифікат сервера ним підписується
// і перевипускається сам, коли змінюється IP ПК або спливає термін.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import forge from 'node-forge';

const { pki } = forge;
const DAY = 24 * 60 * 60 * 1000;
// iOS не довіряє серверним сертифікатам довшим за 825 днів — беремо з запасом
const LEAF_DAYS = 397;
const RENEW_BEFORE_DAYS = 30;

function newKeys() {
  const { privateKey } = crypto.generateKeyPairSync('rsa', {
    modulusLength: 2048,
    privateKeyEncoding: { type: 'pkcs8', format: 'pem' },
    publicKeyEncoding: { type: 'spki', format: 'pem' },
  });
  const priv = pki.privateKeyFromPem(privateKey);
  return { privateKey: priv, publicKey: pki.setRsaPublicKey(priv.n, priv.e) };
}

function serial() {
  // додатній серійний номер (старший біт 0)
  return '0' + crypto.randomBytes(15).toString('hex');
}

function createCa() {
  const keys = newKeys();
  const cert = pki.createCertificate();
  cert.publicKey = keys.publicKey;
  cert.serialNumber = serial();
  cert.validity.notBefore = new Date(Date.now() - DAY);
  cert.validity.notAfter = new Date(Date.now() + 3650 * DAY);
  const attrs = [{ name: 'commonName', value: 'StreamDeck OBS Local CA' }, { name: 'organizationName', value: 'StreamDeck OBS' }];
  cert.setSubject(attrs);
  cert.setIssuer(attrs);
  cert.setExtensions([
    { name: 'basicConstraints', cA: true, critical: true },
    { name: 'keyUsage', keyCertSign: true, cRLSign: true, critical: true },
    { name: 'subjectKeyIdentifier' },
  ]);
  cert.sign(keys.privateKey, forge.md.sha256.create());
  return { cert, key: keys.privateKey };
}

function createLeaf(ca, ips) {
  const keys = newKeys();
  const cert = pki.createCertificate();
  cert.publicKey = keys.publicKey;
  cert.serialNumber = serial();
  cert.validity.notBefore = new Date(Date.now() - DAY);
  cert.validity.notAfter = new Date(Date.now() + LEAF_DAYS * DAY);
  cert.setSubject([{ name: 'commonName', value: ips[0] || 'localhost' }, { name: 'organizationName', value: 'StreamDeck OBS' }]);
  cert.setIssuer(ca.cert.subject.attributes);
  cert.setExtensions([
    { name: 'basicConstraints', cA: false },
    { name: 'keyUsage', digitalSignature: true, keyEncipherment: true, critical: true },
    { name: 'extKeyUsage', serverAuth: true },
    { name: 'subjectAltName', altNames: [
      { type: 2, value: 'localhost' },
      { type: 7, ip: '127.0.0.1' },
      ...ips.map((ip) => ({ type: 7, ip })),
    ] },
    { name: 'subjectKeyIdentifier' },
    { name: 'authorityKeyIdentifier', keyIdentifier: ca.cert.generateSubjectKeyIdentifier().getBytes() },
  ]);
  cert.sign(ca.key, forge.md.sha256.create());
  return { cert, key: keys.privateKey };
}

// Повертає { key, cert } для https-сервера і caDer — файл, який встановлюють на телефон
export function ensureCerts(dir, ips) {
  fs.mkdirSync(dir, { recursive: true });
  const file = (n) => path.join(dir, n);

  let ca;
  if (fs.existsSync(file('ca.crt')) && fs.existsSync(file('ca.key'))) {
    ca = { cert: pki.certificateFromPem(fs.readFileSync(file('ca.crt'), 'utf8')), key: pki.privateKeyFromPem(fs.readFileSync(file('ca.key'), 'utf8')) };
  } else {
    ca = createCa();
    fs.writeFileSync(file('ca.crt'), pki.certificateToPem(ca.cert));
    fs.writeFileSync(file('ca.key'), pki.privateKeyToPem(ca.key), { mode: 0o600 });
    console.log('Створено локальний центр сертифікації для HTTPS.');
  }

  const caId = crypto.createHash('sha256').update(fs.readFileSync(file('ca.crt'))).digest('hex').slice(0, 16);
  const wanted = [...new Set(ips)].sort();
  let meta = null;
  try { meta = JSON.parse(fs.readFileSync(file('server.json'), 'utf8')); } catch { /* ще немає */ }
  const fresh = meta
    && JSON.stringify(meta.ips) === JSON.stringify(wanted)
    && meta.ca === caId
    && meta.notAfter - Date.now() > RENEW_BEFORE_DAYS * DAY
    && fs.existsSync(file('server.crt')) && fs.existsSync(file('server.key'));

  if (!fresh) {
    const leaf = createLeaf(ca, wanted);
    fs.writeFileSync(file('server.crt'), pki.certificateToPem(leaf.cert));
    fs.writeFileSync(file('server.key'), pki.privateKeyToPem(leaf.key), { mode: 0o600 });
    fs.writeFileSync(file('server.json'), JSON.stringify({ ips: wanted, ca: caId, notAfter: leaf.cert.validity.notAfter.getTime() }));
    console.log(`HTTPS-сертифікат для ${wanted.join(', ') || 'localhost'} оновлено.`);
  }

  return {
    key: fs.readFileSync(file('server.key'), 'utf8'),
    // сертифікат сервера + CA, щоб клієнт отримав повний ланцюжок
    cert: fs.readFileSync(file('server.crt'), 'utf8') + fs.readFileSync(file('ca.crt'), 'utf8'),
    caDer: Buffer.from(forge.asn1.toDer(pki.certificateToAsn1(ca.cert)).getBytes(), 'binary'),
  };
}
