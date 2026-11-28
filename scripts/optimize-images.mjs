// Genera las imágenes optimizadas (WebP, sin metadatos) para el sitio.
// Logos: se leen de source/logos/.
// Carrusel: node scripts/optimize-images.mjs "<carpeta con las fotografías en JPG>"
import sharp from 'sharp';
import fs from 'node:fs';
import path from 'node:path';

const out = 'public/img';
fs.mkdirSync(`${out}/carrusel`, { recursive: true });
fs.mkdirSync(`${out}/logos`, { recursive: true });

const fotos = process.argv[2];

// 1) Carrusel: solo .jpg, varios anchos
if (fotos) {
  const widths = [480, 800, 1200, 1800];
  const jpgs = fs.readdirSync(fotos).filter((f) => /\.jpe?g$/i.test(f)).sort();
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
    manifest.push({ id, original: f, width: w0, height: h0, files });
    console.log(f, '->', files.map((x) => x.width).join('/'));
  }
  fs.mkdirSync('src/data', { recursive: true });
  fs.writeFileSync('src/data/carrusel-manifest.json', JSON.stringify(manifest, null, 2));
} else {
  console.log('Sin carpeta de fotografías: se actualizan solo los logotipos. Para el carrusel, pase la ruta a la carpeta de JPG.');
}

// 2) Logos (recorte de márgenes; el del congreso se normaliza a blanco puro)
const logos = {
  congreso: 'logo-congreso.png',
  'estudios-lebaniegos': 'logo-estudios-lebaniegos.png',
  'gobierno-cantabria': 'logo-gobierno-cantabria.png',
};
const logoDir = 'source/logos';
for (const [name, file] of Object.entries(logos)) {
  const input = path.join(logoDir, file);
  let pipeline = sharp(input).trim({ threshold: name === 'congreso' ? 14 : 8 });
  if (name === 'congreso') pipeline = pipeline.linear(255 / 250, 0);
  const trimmed = await pipeline.toBuffer();
  const m = await sharp(trimmed).metadata();
  const h = name === 'congreso' ? 360 : 200;
  await sharp(trimmed).resize({ height: h }).webp({ quality: 90, alphaQuality: 95, effort: 6 }).toFile(`${out}/logos/${name}.webp`);
  const info = await sharp(`${out}/logos/${name}.webp`).metadata();
  console.log(name, m.width + 'x' + m.height, '->', info.width + 'x' + info.height);
}

// 3) Favicon e icono táctil a partir del logotipo
{
  const input = path.join(logoDir, logos.congreso);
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
