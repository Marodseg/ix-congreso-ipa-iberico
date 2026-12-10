// Genera public/img/compartir.jpg (1200 × 630), la imagen que muestran WhatsApp, LinkedIn, X, Telegram, etc.
// al compartir un enlace de la web. El diseño está en source/compartir/compartir.html.
// Necesita un Chrome o Chromium instalado; su ruta se puede indicar con la variable CHROME.
// Uso: pnpm share-image
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import sharp from 'sharp';

const candidatos = [
  process.env.CHROME,
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  '/Applications/Chromium.app/Contents/MacOS/Chromium',
  ...(() => {
    const dir = path.join(os.homedir(), 'Library/Caches/ms-playwright');
    if (!fs.existsSync(dir)) return [];
    return fs.readdirSync(dir).filter((d) => d.startsWith('chromium')).flatMap((d) => [
      path.join(dir, d, 'chrome-headless-shell-mac-arm64/chrome-headless-shell'),
      path.join(dir, d, 'chrome-mac/Chromium.app/Contents/MacOS/Chromium'),
    ]);
  })(),
  '/usr/bin/chromium', '/usr/bin/google-chrome',
].filter(Boolean);
const chrome = candidatos.find((c) => fs.existsSync(c));
if (!chrome) throw new Error('No se encuentra Chrome. Indique su ruta en la variable CHROME.');

const tmp = path.join(os.tmpdir(), 'compartir.png');
execFileSync(chrome, ['--headless', '--hide-scrollbars', '--force-device-scale-factor=1', '--window-size=1200,630',
  '--virtual-time-budget=3000', `--screenshot=${tmp}`, pathToFileURL(path.resolve('source/compartir/compartir.html')).href], { stdio: 'ignore' });
await sharp(tmp).resize(1200, 630).jpeg({ quality: 86, mozjpeg: true }).toFile('public/img/compartir.jpg');
const { size } = fs.statSync('public/img/compartir.jpg');
console.log('public/img/compartir.jpg', Math.round(size / 1024), 'KB');
