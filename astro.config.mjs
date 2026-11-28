import { defineConfig } from 'astro/config';

// SITE y BASE se pueden definir por variables de entorno (por ejemplo, en GitHub Pages).
// En local, si no se indican, el sitio se sirve en la raíz.
const site = process.env.SITE;
const base = process.env.BASE || '/';

export default defineConfig({
  ...(site ? { site } : {}),
  base,
  output: 'static',
  trailingSlash: 'always',
  build: { format: 'directory', inlineStylesheets: 'auto' },
  compressHTML: true,
});
