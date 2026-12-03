import type { APIRoute } from 'astro';
import { secciones } from '../data/secciones';

export const GET: APIRoute = ({ site }) => {
  const base = import.meta.env.BASE_URL;
  const rutas = ['', ...secciones.map((s) => `${s.slug}/`)];
  const urls = site ? rutas.map((r) => `  <url><loc>${new URL(`${base}${r}`, site).href}</loc></url>`) : [];
  const xml = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.join('\n')}\n</urlset>\n`;
  return new Response(xml, { headers: { 'Content-Type': 'application/xml; charset=utf-8' } });
};
