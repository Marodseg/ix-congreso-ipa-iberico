import manifest from './carrusel-manifest.json';

// Texto alternativo y encuadre (object-position) de cada fotografía, por nombre de archivo original.
const meta: Record<string, { alt: string; pos?: string; grafico?: boolean }> = {
  '11040578_817067961664134_9020207271914185264_o.jpg': { alt: 'Dos investigadores con casco junto a un sondeo abierto en la nieve', pos: '50% 16%' },
  '11187137_817068071664123_797830806343049633_o.jpg': { alt: 'Esquiador de montaña ascendiendo por una ladera nevada de gran pendiente', pos: '50% 52%' },
  '20260829_155921.jpg': { alt: 'Depósito de bloques con forma de lóbulos junto a lagos de alta montaña', pos: '50% 38%' },
  'IMG-20260826-WA0034.jpg': { alt: 'Trípode con antena GNSS sobre un terreno de bloques, con la montaña al fondo', pos: '50% 58%' },
  'IMG_20160321_110524_.jpg': { alt: 'Panorámica de un campo de nieve con una tienda de campaña naranja y varias personas al fondo', pos: '50% 58%' },
  'IMG_20160321_110548.jpg': { alt: 'Panorámica de un campo de nieve con cumbres al fondo', pos: '50% 58%' },
  'IMG_20160321_151634_.jpg': { alt: 'Montañera con mochila roja y casco descendiendo por una ladera nevada', pos: '50% 52%' },
  'Picos-2012-H9-09.jpg': { alt: 'Tres personas en el interior de una cueva helada, frente a una gran pared de hielo', pos: '50% 70%' },
  // Añadidas en diciembre de 2026 (source/carrusel/).
  'CirculosCoropuna1.jpg': { alt: 'Círculo de piedras en un campo de bloques del volcán Coropuna, con un montañero al fondo', pos: '50% 20%' },
  'CirculosCoropuna2.jpg': { alt: 'Llanura de gravas rojizas del volcán Coropuna con círculos de piedras apenas marcados y la ladera del volcán al fondo', pos: '50% 8%' },
  // Gráficos (PNG): se muestran completos, sin recortar.
  '01.png': { alt: 'Mapas de precisión horizontal (XY) y vertical (Z) de un levantamiento de un glaciar rocoso, con errores de entre 13 y 108 milímetros según la zona y el método', grafico: true },
  '02.png': { alt: 'Mapa con la posición de seis estaciones de escáner láser (SCAN 1 a SCAN 6) sobre una imagen aérea de un glaciar rocoso y su entorno nevado', grafico: true },
  '03.png': { alt: 'Modelo tridimensional de un terreno de alta montaña con el área levantada mediante dron, las rutas de vuelo y el solape de imágenes', grafico: true },
  '04.png': { alt: 'Mapa de los desplazamientos medios anuales entre 2013 y 2020 en un glaciar rocoso, medidos con GNSS, con flechas de movimiento vertical y horizontal', grafico: true },
  '05.png': { alt: 'Mapa de las distancias M3C2 entre 2019 y 2020 en un glaciar rocoso, con un detalle de nubes de puntos de escáner láser terrestre y dos perfiles del terreno', grafico: true },
  '06.png': { alt: 'Serie de mapas de los desplazamientos anuales de un glaciar rocoso medidos con GNSS entre 2008 y 2016, en colores del azul al rojo', grafico: true },
};

export interface Diapositiva {
  id: string;
  alt: string;
  pos: string;
  grafico: boolean;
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
    grafico: Boolean(info.grafico),
    width: m.width,
    height: m.height,
    fallback: url(mid.file),
    srcset: m.files.map((f) => `${url(f.file)} ${f.width}w`).join(', '),
  };
});

// Orden de las diapositivas (por nombre de archivo original). La cueva helada queda hacia el centro
// y los gráficos se intercalan con las fotografías.
const orden = [
  '11040578_817067961664134_9020207271914185264_o.jpg',
  '20260829_155921.jpg',
  'IMG-20260826-WA0034.jpg',
  '04.png',
  'CirculosCoropuna2.jpg',
  '06.png',
  '11187137_817068071664123_797830806343049633_o.jpg',
  'Picos-2012-H9-09.jpg',
  '01.png',
  '02.png',
  'CirculosCoropuna1.jpg',
  '05.png',
  'IMG_20160321_110524_.jpg',
  '03.png',
  'IMG_20160321_110548.jpg',
  'IMG_20160321_151634_.jpg',
];
const porNombre = new Map(manifest.map((m, i) => [m.original, todas[i]]));
export const diapositivas: Diapositiva[] = orden.map((nombre) => {
  const d = porNombre.get(nombre);
  if (!d) throw new Error(`Falta la imagen ${nombre} en el manifiesto del carrusel`);
  return d;
});
