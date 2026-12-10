// Genera las imágenes optimizadas (WebP, sin metadatos) para el sitio.
// Logos: se leen de source/logos/.
// Carrusel: node scripts/optimize-images.mjs "<carpeta ImagenesWeb con las fotografías (JPG) y los gráficos (PNG)>"
import sharp from 'sharp';
import fs from 'node:fs';
import path from 'node:path';

const out = 'public/img';
fs.mkdirSync(`${out}/carrusel`, { recursive: true });
fs.mkdirSync(`${out}/logos`, { recursive: true });

const fotos = process.argv[2];

// 1) Carrusel: fotografías (.jpg) y gráficos (.png), varios anchos.
// Se descartan las fotografías que se retiraron del carrusel (poco representativas o de baja calidad)
// y el gráfico 07 (no se incluye por indicación de la organización).
const FOTOS_EXCLUIDAS = new Set([
  '20260826_145709_GR_Argualas.jpg',
  'IMG-20260826-WA0013.jpg',
  'IMG-20260826-WA0037.jpg',
  'IMG-20260827-WA0051.jpg',
  'IMG-20260829-WA0032.jpg', // panorámica de baja resolución: se ve borrosa al ampliarla
]);
const GRAFICOS = ['01.png', '02.png', '03.png', '04.png', '05.png', '06.png'];

if (fotos) {
  const widths = [480, 800, 1200, 1800];
  const jpgs = fs.readdirSync(fotos).filter((f) => /\.jpe?g$/i.test(f) && !FOTOS_EXCLUIDAS.has(f)).sort();
  const manifest = [];
  for (const [i, f] of jpgs.entries()) {
    const id = String(i + 1).padStart(2, '0');
    const input = sharp(path.join(fotos, f), { failOn: 'none' }).rotate();
    const meta = await input.metadata();
    const w0 = meta.autoOrient?.width ?? meta.width;
    const h0 = meta.autoOrient?.height ?? meta.height;
    const files = [];
    for (const w of widths) {
      if (w > w0 && files.length) break;
      const width = Math.min(w, w0);
      const file = `${id}-${width}.webp`;
      await sharp(path.join(fotos, f), { failOn: 'none' })
        .rotate()
        .resize({ width })
        .webp({ quality: 72, effort: 5 })
        .toFile(`${out}/carrusel/${file}`);
      files.push({ width, file });
    }
    manifest.push({ id, original: f, tipo: 'foto', width: w0, height: h0, files });
    console.log(f, '->', files.map((x) => x.width).join('/'));
  }
  // Gráficos científicos (PNG con transparencia): fondo blanco, calidad alta para que el texto siga legible.
  for (const f of GRAFICOS) {
    const id = `g${f.replace(/\.png$/i, '')}`;
    const src = path.join(fotos, f);
    const meta = await sharp(src).metadata();
    const w0 = meta.width, h0 = meta.height;
    const files = [];
    for (const w of [480, 800, 1200, 1800]) {
      const width = Math.min(w, w0);
      if (files.some((x) => x.width === width)) break;
      const file = `${id}-${width}.webp`;
      await sharp(src).flatten({ background: '#ffffff' }).resize({ width }).webp({ quality: 82, effort: 6 }).toFile(`${out}/carrusel/${file}`);
      files.push({ width, file });
    }
    manifest.push({ id, original: f, tipo: 'grafico', width: w0, height: h0, files });
    console.log(f, '->', files.map((x) => x.width).join('/'));
  }
  fs.mkdirSync('src/data', { recursive: true });
  fs.writeFileSync('src/data/carrusel-manifest.json', JSON.stringify(manifest, null, 2) + '\n');
} else {
  console.log('Sin carpeta de fotografías: se actualizan solo los logotipos y las fotografías de source/carrusel/. Para el resto del carrusel, pase la ruta a la carpeta de JPG.');
}

// 1b) Fotografías añadidas después (source/carrusel/): se procesan siempre y se añaden al manifiesto
// con identificadores x01, x02… Su orden y texto alternativo están en src/data/carrusel.ts.
{
  const dir = 'source/carrusel';
  const manifestPath = 'src/data/carrusel-manifest.json';
  const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8')).filter((m) => !/^x\d/.test(m.id));
  const jpgs = fs.existsSync(dir) ? fs.readdirSync(dir).filter((f) => /\.jpe?g$/i.test(f)).sort() : [];
  for (const [i, f] of jpgs.entries()) {
    const id = `x${String(i + 1).padStart(2, '0')}`;
    const src = path.join(dir, f);
    const meta = await sharp(src, { failOn: 'none' }).rotate().metadata();
    const w0 = meta.autoOrient?.width ?? meta.width;
    const h0 = meta.autoOrient?.height ?? meta.height;
    const files = [];
    for (const w of [480, 800, 1200, 1800]) {
      const width = Math.min(w, w0); // si la foto es pequeña, el último tamaño es el original
      if (files.some((x) => x.width === width)) break;
      const file = `${id}-${width}.webp`;
      await sharp(src, { failOn: 'none' }).rotate().resize({ width }).webp({ quality: 74, effort: 5 }).toFile(`${out}/carrusel/${file}`);
      files.push({ width, file });
    }
    manifest.push({ id, original: f, tipo: 'foto', width: w0, height: h0, files });
    console.log(f, '->', files.map((x) => x.width).join('/'));
  }
  fs.writeFileSync(manifestPath, JSON.stringify(manifest, null, 2) + '\n');
}

// 2) Logos del pie (recorte de márgenes; el del congreso se normaliza a blanco puro).
// "h" es la altura en píxeles de la imagen generada (el doble de la altura mostrada, para pantallas de alta densidad).
const logos = {
  congreso: { file: 'logo-congreso.png', h: 360 },
  'estudios-lebaniegos': { file: 'logo-estudios-lebaniegos.png', h: 240 },
  'universidad-cantabria': { file: 'logo-universidad-cantabria.png', h: 208 },
  'departamento-geografia-uc': { file: 'logo-departamento-geografia-uc.png', h: 224 },
  'fundacion-torres-quevedo': { file: 'logo-fundacion-torres-quevedo.jpg', h: 192 },
};
const logoDir = 'source/logos';
for (const [name, { file, h }] of Object.entries(logos)) {
  const input = path.join(logoDir, file);
  let pipeline = sharp(input).trim({ threshold: name === 'congreso' ? 14 : 8 });
  if (name === 'congreso') pipeline = pipeline.linear(255 / 250, 0);
  const trimmed = await pipeline.toBuffer();
  const m = await sharp(trimmed).metadata();
  await sharp(trimmed).resize({ height: h, withoutEnlargement: true }).webp({ quality: 90, alphaQuality: 95, effort: 6 }).toFile(`${out}/logos/${name}.webp`);
  const info = await sharp(`${out}/logos/${name}.webp`).metadata();
  console.log(name, m.width + 'x' + m.height, '->', info.width + 'x' + info.height);
}

// Logotipos de colaboradores (página Colaboradores y patrocinadores). "h" es el doble de la altura mostrada.
const colaboradores = {
  'departamento-geografia-geo': { file: 'colaborador-departamento-geografia-geo.png', h: 320 },
  gimena: { file: 'colaborador-gimena.jpg', h: 320 },
  // Enviado a 182 × 61 px: se conserva su tamaño (no se amplía).
  'ministerio-ciencia': { file: 'colaborador-ministerio-ciencia.png', h: 320 },
};
fs.mkdirSync(`${out}/colaboradores`, { recursive: true });
for (const [name, { file, h }] of Object.entries(colaboradores)) {
  const trimmed = await sharp(path.join(logoDir, file)).trim({ threshold: 8 }).toBuffer();
  await sharp(trimmed).resize({ height: h, withoutEnlargement: true }).webp({ quality: 86, alphaQuality: 95, effort: 6 }).toFile(`${out}/colaboradores/${name}.webp`);
  const info = await sharp(`${out}/colaboradores/${name}.webp`).metadata();
  console.log(name, '->', info.width + 'x' + info.height);
}

// Logotipo para descargar (presentaciones y pósteres): PNG sin metadatos
fs.mkdirSync('public/descargas', { recursive: true });
await sharp(path.join(logoDir, logos.congreso.file))
  .resize({ width: 1000 })
  .png({ compressionLevel: 9, palette: false })
  .toFile('public/descargas/logo-ix-ipa-iberico.png');

// 3) Favicon e icono táctil a partir del logotipo
{
  const input = path.join(logoDir, logos.congreso.file);
  const trimmed = await sharp(input).trim({ threshold: 14 }).linear(255 / 250, 0).toBuffer();
  const make = async (size, file) => {
    const inner = Math.round(size * 0.92);
    const img = await sharp(trimmed).resize({ width: inner, height: inner, fit: 'contain', background: '#ffffff' }).toBuffer();
    await sharp({ create: { width: size, height: size, channels: 3, background: '#ffffff' } })
      .composite([{ input: img, gravity: 'centre' }])
      .png()
      .toFile(`public/${file}`);
  };
  await make(64, 'favicon.png');
  await make(180, 'apple-touch-icon.png');
}
