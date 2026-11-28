import manifest from './carrusel-manifest.json';

// Texto alternativo y encuadre (object-position) de cada fotografía, por nombre de archivo original.
const meta: Record<string, { alt: string; pos?: string }> = {
  '11040578_817067961664134_9020207271914185264_o.jpg': { alt: 'Dos investigadores con casco junto a un sondeo abierto en la nieve', pos: '50% 16%' },
  '11187137_817068071664123_797830806343049633_o.jpg': { alt: 'Esquiador de montaña ascendiendo por una ladera nevada de gran pendiente', pos: '50% 52%' },
  '20260826_145709_GR_Argualas.jpg': { alt: 'Ladera de bloques y derrubios en alta montaña bajo un cielo con nubes', pos: '50% 48%' },
  '20260829_155921.jpg': { alt: 'Depósito de bloques con forma de lóbulos junto a lagos de alta montaña', pos: '50% 38%' },
  'IMG-20260826-WA0013.jpg': { alt: 'Ladera pedregosa de alta montaña con un amplio valle al fondo', pos: '50% 58%' },
  'IMG-20260826-WA0034.jpg': { alt: 'Trípode con antena GNSS sobre un terreno de bloques, con la montaña al fondo', pos: '50% 58%' },
  'IMG-20260826-WA0037.jpg': { alt: 'Cresta rocosa y valle de alta montaña con nubes y cielo azul', pos: '50% 48%' },
  'IMG-20260827-WA0051.jpg': { alt: 'Valle de montaña con laderas de derrubios y bloques', pos: '50% 48%' },
  'IMG-20260829-WA0032.jpg': { alt: 'Panorámica de un macizo de alta montaña con lagos al fondo', pos: '50% 46%' },
  'IMG_20160321_110524_.jpg': { alt: 'Panorámica de un campo de nieve con una tienda de campaña naranja y varias personas al fondo', pos: '50% 58%' },
  'IMG_20160321_110548.jpg': { alt: 'Panorámica de un campo de nieve con cumbres al fondo', pos: '50% 58%' },
  'IMG_20160321_151634_.jpg': { alt: 'Montañera con mochila roja y casco descendiendo por una ladera nevada', pos: '50% 52%' },
  'Picos-2012-H9-09.jpg': { alt: 'Tres personas en el interior de una cueva helada, frente a una gran pared de hielo', pos: '50% 70%' },
};

export interface Diapositiva {
  id: string;
  alt: string;
  pos: string;
  width: number;
  height: number;
  fallback: string;
  srcset: string;
}

const todas: Diapositiva[] = manifest.map((m) => {
  const info = meta[m.original];
  if (!info) throw new Error(`Falta texto alternativo para ${m.original}`);
  const base = import.meta.env.BASE_URL.replace(/\/$/, '');
  const url = (f: string) => `${base}/img/carrusel/${f}`;
  const mid = m.files.find((f) => f.width >= 1200) ?? m.files[m.files.length - 1];
  return {
    id: m.id,
    alt: info.alt,
    pos: info.pos ?? '50% 50%',
    width: m.width,
    height: m.height,
    fallback: url(mid.file),
    srcset: m.files.map((f) => `${url(f.file)} ${f.width}w`).join(', '),
  };
});

// La fotografía de la cueva helada (la 13.ª del material original) abre el carrusel.
const iCueva = manifest.findIndex((m) => m.original.startsWith('Picos-2012'));
export const diapositivas: Diapositiva[] =
  iCueva >= 0 ? [todas[iCueva], ...todas.filter((_, i) => i !== iCueva)] : todas;
