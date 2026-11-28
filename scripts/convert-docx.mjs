// Convierte los .docx de source/docx a fragmentos HTML limpios en src/content/*.html
// y extrae la portada (título del congreso) a src/data/portada.json.
// Uso: pnpm convert
import mammoth from 'mammoth';
import * as cheerio from 'cheerio';
import sharp from 'sharp';
import fs from 'node:fs';
import path from 'node:path';

const SRC = 'source/docx';
const OUT = 'src/content';
fs.mkdirSync(OUT, { recursive: true });
fs.mkdirSync('public/img/contenido', { recursive: true });

const clean = (s) => s.replace(/\u00a0/g, ' ').replace(/\s+/g, ' ').trim();
const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

async function toHtml(folder) {
  const dir = path.join(SRC, folder);
  const file = fs.readdirSync(dir).find((f) => f.endsWith('.docx'));
  const images = [];
  const r = await mammoth.convertToHtml(
    { path: path.join(dir, file) },
    {
      convertImage: mammoth.images.imgElement(async (im) => {
        const buf = await im.read();
        images.push({ buf, type: im.contentType, alt: im.altText || '' });
        return { src: `__IMG${images.length - 1}__`, alt: im.altText || '' };
      }),
    },
  );
  const $ = cheerio.load(`<div id="root">${r.value}</div>`, null, false);
  // lista plana de nodos de primer nivel
  const nodes = $("#root").children().toArray().map((el) => ({ el, tag: el.tagName, text: clean($(el).text()), html: $.html(el), hasImg: $(el).find('img').length > 0 }));
  return { $, nodes, images, file };
}

// Bloques repetidos en todos los docx (cabecera de plantilla): logo, logo IPA y tres líneas de título
const TITLE_LINES = ['IX Congreso Ibérico de la', 'International Permafrost Association', '28-30 junio, 2027-Potes, Cantabria (España)', 'Potes, Cantabria (España)', '28-30 junio, 2027'];
const isBanner = (n) => (n.hasImg && n.text === '') || TITLE_LINES.includes(n.text);

// "Resumen" de las tres jornadas (aparece en varias plantillas)
function resumenJornadas(nodes) {
  const i = nodes.findIndex((n) => n.text === 'Lunes 28');
  if (i < 0) return { html: '', start: -1, end: -1 };
  // desde "IX IPA Ibérico" previo hasta "Picos de Europa"
  let start = i; while (start > 0 && nodes[start].text !== 'IX IPA Ibérico') start--;
  const endIdx = nodes.findIndex((n, k) => k > i && n.text === 'Picos de Europa');
  const head = nodes.slice(start + 1, i).map((n) => n.text); // 28-30 junio 2027 / Potes (Cantabria)
  const days = [
    { day: 'Lunes 28 junio', items: ['Registro', 'Apertura', 'Presentaciones'] },
    { day: 'Martes 29 junio', items: ['Presentaciones', 'Clausura', 'Cena congreso'] },
    { day: 'Miércoles 30 junio', items: ['Salida de campo –', 'Picos de Europa'] },
  ];
  // Verificación contra el texto original
  const flat = nodes.slice(i, endIdx + 1).map((n) => n.text.replace(/^\s+/, '')).join('|').replace(/\s+/g, ' ');
  const must = ['Lunes 28|junio|Registro|Apertura|Presentaciones|Martes 29|junio|Presentaciones|Clausura|Cena congreso|Miércoles 30 junio|Salida de campo –|Picos de Europa'];
  if (flat.replace(/\| /g, '|').replace(/ \|/g, '|').trim() !== must[0]) console.warn('! Resumen de jornadas distinto al esperado:', flat);
  const html = `<aside class="resumen" aria-label="Resumen de jornadas">
<p class="resumen__titulo">IX IPA Ibérico</p>
<p class="resumen__fecha"><strong>${esc(head[0])}</strong><br>${esc(head[1])}</p>
<ol class="resumen__dias">
${days.map((d) => `<li><span class="resumen__dia">${esc(d.day)}</span><ul>${d.items.map((x) => `<li>${esc(x)}</li>`).join('')}</ul></li>`).join('\n')}
</ol>
</aside>`;
  return { html, start, end: endIdx };
}

// Lista de fechas: párrafos "<strong>1st circular</strong>: <strong>julio 2026</strong>"
function listaFechas(frag) {
  return `<ul class="fechas">\n${frag.map((h) => `<li>${h}</li>`).join('\n')}\n</ul>`;
}
const innerOf = (n) => n.html.replace(/^<p>/, '').replace(/<\/p>$/, '').replace(/\u00a0/g, ' ').trim();

const out = {};

// Correcciones editoriales acordadas (se reaplican en cada `pnpm convert`).
// No se toca el PDF de la 1.ª circular. Se mantiene "bianual" del original.
const NOMBRES_DRA = new Set(['carolina']);
function trato(nombre) {
  if (/^Dr[a]?\.?\s/.test(nombre)) return nombre;
  const first = nombre.split(/\s+/)[0].normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
  return `${NOMBRES_DRA.has(first) ? 'Dra.' : 'Dr.'} ${nombre}`;
}

function aplicarCorrecciones(html) {
  const pares = [
    ['Spainish', 'Spanish'],
    ['Portuuese', 'Portuguese'],
    ['specialists researchers', 'specialist researchers'],
    ['which bring together', 'which brings together'],
    ['which defined its landscape nowadays', 'which have shaped its landscape today'],
    ['wil lbe', 'will be'],
    ['All abstracts Will be', 'All abstracts will be'],
    ['poster Communications', 'poster communications'],
    ['Researches', 'Researchers'],
    ['Universitat Barcelona', 'Universitat de Barcelona'],
    ['collaborations', 'collaborators'],
    ['Geografia', 'Geografía'],
    ['16.00', '16:00'],
    ['IX-IPA Ibérico', 'IX IPA Ibérico'],
  ];
  for (const [a, b] of pares) html = html.replaceAll(a, b);
  html = html.replaceAll('Registro participación', 'Registro de participación');
  // Fechas oficiales en la web: diciembre 2026 (el PDF de la 1.ª circular no se modifica).
  html = html.replace(/(2nd circular<\/strong>: <strong>)noviembre 2026/g, '$1diciembre 2026');
  html = html.replace(/(Envío resúmenes<\/strong> \(abstracts\): <strong>)noviembre 2026/g, '$1diciembre 2026');
  html = html.replace(/(Registro de participación ?<\/strong>\(registration\): <strong>)noviembre 2026/g, '$1diciembre 2026');
  html = html.replace(/antes del 25 de abril(?! de 2027)/g, 'antes del 25 de abril de 2027');
  html = html.replace(/después del 25 de abril(?! de 2027)/g, 'después del 25 de abril de 2027');
  html = html.replace(/before 25<sup>th<\/sup> april/gi, 'before 25 April 2027');
  html = html.replace(/after 25<sup>th<\/sup> april/gi, 'after 25 April 2027');
  html = html.replace(/before 25th april/gi, 'before 25 April 2027');
  html = html.replace(/after 25th april/gi, 'after 25 April 2027');
  html = html.replace(/<td>(250|275|175|200)<\/td>/g, '<td>$1&nbsp;€</td>');
  html = html.replaceAll('Miércoles, 30 de junio, 21:30', 'Miércoles, 30 de junio, 9:30');
  return html;
}

const save = (name, html) => fs.writeFileSync(path.join(OUT, name + '.html'), aplicarCorrecciones(html).trim() + '\n');

// ---------- 01 Portada: título del congreso ----------
{
  const { nodes } = await toHtml('01_PortadaWeb');
  const lines = nodes.filter((n) => !n.hasImg).map((n) => n.text);
  const portada = { linea1: lines[0], linea2: lines[1], lugar: lines[2], fechas: lines[3] };
  fs.writeFileSync('src/data/portada.json', JSON.stringify(portada, null, 2) + '\n');
  console.log('Portada:', portada);
}

// ---------- 02 Bienvenida ----------
{
  const { nodes } = await toHtml('02_BienvenidaWeb');
  const n = nodes.filter((x) => !isBanner(x));
  const iEs = n.findIndex((x) => x.text.startsWith('Siguiendo la tradicional'));
  const iEn = n.findIndex((x) => x.text.startsWith('In keeping with'));
  const res = resumenJornadas(n);
  save('bienvenida', `
<div class="lead" lang="es">${n[iEs].html}</div>
${res.html}
<section lang="en" aria-labelledby="welcome">
<h2 id="welcome">Welcome</h2>
${n[iEn].html}
</section>`);
}

// ---------- 03 Circulares ----------
{
  const { nodes } = await toHtml('03_CircularesWeb');
  const n = nodes.filter((x) => !isBanner(x) && !(x.hasImg && x.text === ''));
  const iEs = n.findIndex((x) => x.text.startsWith('Siguiendo la tradicional'));
  const iEn = n.findIndex((x) => x.text.startsWith('In keeping with'));
  const res = resumenJornadas(n);
  const iF = n.findIndex((x) => x.text.startsWith('Fechas importantes'));
  const iLugar = n.findIndex((x) => x.text.startsWith('Lugar de Celebración'));
  const fechas = n.slice(iF + 1, iLugar).map(innerOf);
  const lugar = n[iLugar + 1];
  const firma = n.filter((x) => x.text.startsWith('El Comité Organizador') || x.text.startsWith('Santander,')).map((x) => clean(x.text).replace(/,$/, ''));
  save('circulares', `
<article class="circular" aria-labelledby="circular-titulo">
<h2 id="circular-titulo">1<sup>st</sup> Circular</h2>
<div class="lead" lang="es">${n[iEs].html}</div>
${res.html}
<section lang="en" aria-labelledby="circular-en"><h3 id="circular-en" class="sr-only">English version</h3>
${n[iEn].html}
</section>
<section aria-labelledby="circ-fechas">
<h3 id="circ-fechas">Fechas importantes <span class="alt" lang="en">/ Important deadlines</span></h3>
${listaFechas(fechas)}
</section>
<section aria-labelledby="circ-lugar">
<h3 id="circ-lugar">Lugar de Celebración <span class="alt" lang="en">/ place</span></h3>
<p>${innerOf(lugar).replace(/<a href="([^"]+)">[^<]*<\/a>/, '<br><a href="$1">$1</a>')}</p>
</section>
<p class="firma">${esc(firma[0])},<br>${esc(firma[1])}</p>
</article>`);
}

// ---------- 04 Comités ----------
{
  const { nodes } = await toHtml('04_ComitesWeb');
  const n = nodes.filter((x) => !isBanner(x));
  let html = '';
  let open = false;
  let id = '';
  for (const x of n) {
    if (/^Comité /.test(x.text)) {
      if (open) html += '</ul>\n</section>\n';
      const [es, en] = x.text.split('/');
      id = es.includes('Organizador') ? 'organizador' : 'cientifico';
      html += `<section aria-labelledby="${id}">\n<h2 id="${id}">${esc(es)} <span class="alt" lang="en">/ ${esc(en)}</span></h2>\n<ul class="personas">\n`;
      open = true;
    } else {
      const m = x.text.match(/^(.*?)\s*\|\s*(.*)$/);
      if (!m) { console.warn('! línea de comité no reconocida:', x.text); continue; }
      const nombre = id === 'organizador' ? trato(m[1]) : m[1];
      html += `<li><span class="persona">${esc(nombre)}</span> <span class="centro">${esc(m[2])}</span></li>\n`;
    }
  }
  html += '</ul>\n</section>';
  save('comites', html);
}

// ---------- 05 Fechas importantes ----------
{
  const { nodes } = await toHtml('05_FechasImportantesWeb');
  const n = nodes.filter((x) => !isBanner(x));
  const iCirc = n.findIndex((x) => /^1st circular/.test(x.text));
  const iFin = n.findIndex((x) => /^Celebración de congreso/.test(x.text));
  const fechas = n.slice(iCirc, iFin + 1).map(innerOf);
  const res = resumenJornadas(n);
  save('fechas', `
<section aria-label="Fechas importantes / Important deadlines">
${listaFechas(fechas)}
</section>
${res.html}`);
}

// ---------- 06 Información general ----------
{
  const { nodes, images } = await toHtml('06_InformacionGeneral');
  const n = nodes.filter((x) => !(x.hasImg && x.text === ''));
  const imgIdx = images.findIndex((i) => i.type.includes('jpeg'));
  const buf = await sharp(images[imgIdx].buf).webp({ quality: 82 }).toBuffer();
  fs.writeFileSync('public/img/contenido/estudios-lebaniegos.webp', buf);
  const maps = n.find((x) => x.html.includes('maps.app.goo.gl')).html.match(/href="([^"]+)"/)[1];
  const web = n.find((x) => x.text.startsWith('https://centros.culturadecantabria')).text;
  // El docx trae "¡¡¡recomendación de reservar…!!!". En la web se usa una redacción
  // revisada (no volver a generar el texto original en mayúsculas y exclamaciones).
  const advHtml = '<strong>Se recomienda reservar con antelación</strong>, ya que son fechas de mucha afluencia turística en Potes.';
  save('informacion-general', `
<section aria-labelledby="lugar">
<h2 id="lugar">Lugar de Celebración <span class="alt" lang="en">/ place</span></h2>
<p class="destacado"><strong>Centro de Estudios Lebaniegos, Potes (Cantabria, España)</strong></p>
<figure class="foto">
<img src="/img/contenido/estudios-lebaniegos.webp" width="1000" height="200" alt="Sala de exposiciones del Centro de Estudios Lebaniegos, vista desde arriba, con arcos de piedra y paneles expositivos" loading="lazy" decoding="async">
</figure>
<ul class="enlaces">
<li><a href="${maps}">${maps}</a></li>
<li><a href="${web}">${web}</a></li>
</ul>
</section>
<section aria-labelledby="alojamientos">
<h2 id="alojamientos">Alojamientos <span class="alt" lang="en">/ accommodations</span></h2>
<p><strong>Listado de alojamientos posibles</strong></p>
</section>
<section class="aviso" aria-labelledby="advertencia">
<h2 id="advertencia">Advertencia importante</h2>
<p>${advHtml}</p>
</section>`);
}

// ---------- 07 Contribuciones y normas ----------
{
  const { nodes } = await toHtml('07_ContribucionesNormas');
  const n = nodes.filter((x) => !isBanner(x));
  const t = (s) => n.findIndex((x) => x.text.startsWith(s));
  const iEn = t('Contributions'), iEs = t('Comunicaciones');
  const en = [n[iEn + 1], n[iEn + 2]], es = [n[iEs + 1], n[iEs + 2]];
  const tema = n[t('Meter los temas')].text;
  const iTop = t('Tópicos');
  const iFmt = t('Formatos resúmenes');
  const iPos = t('Formatos contribuciones póster');
  const enlace = (x) => esc(x.text);
  save('contribuciones', `
<section aria-labelledby="comunicaciones">
<h2 id="comunicaciones">Comunicaciones</h2>
<div lang="es">${es.map((x) => x.html).join('\n')}</div>
</section>
<section lang="en" aria-labelledby="contributions">
<h2 id="contributions">Contributions</h2>
${en.map((x) => x.html).join('\n')}
</section>
<section aria-labelledby="topicos">
<h2 id="topicos">Tópicos <span class="alt" lang="en">/ topics</span></h2>
<p>${esc(tema)}</p>
</section>
<section aria-labelledby="formatos">
<h2 id="formatos">Formatos resúmenes <span class="alt" lang="en">/ abstracts</span></h2>
<p>${enlace(n[iFmt + 1])}</p>
<h3>Formatos contribuciones póster <span class="alt" lang="en">/ poster contributions</span></h3>
<p>${enlace(n[iPos + 1])}</p>
</section>`);
  console.log('07 notas:', { iTop, iFmt, iPos });
}

// ---------- 08 Inscripciones ----------
{
  const { $, nodes } = await toHtml('08_Inscripciones');
  const tableEl = nodes.find((x) => x.tag === 'table');
  const $t = cheerio.load(tableEl.html, null, false);
  const rows = $t('tr').toArray().map((tr) => $t(tr).children('td').toArray().map((td) => $t(td).find('p').toArray().map((p) => clean($t(p).text()))));
  // rows[0] = ['' , [tarifa reducida...], [tarifa general...]]
  const head = rows[0].slice(1), body = rows.slice(1);
  const th = (lines) => lines.map((l, i) => (i === 0 ? `<strong>${esc(l)}</strong>` : `<span class="nota">${esc(l)}</span>`)).join('<br>');
  const rowHtml = (r) => `<tr><th scope="row">${r[0].map(esc).join(' ')}</th><td>${esc(r[1][0])}</td><td>${esc(r[2][0])}</td></tr>`;
  const blocks = nodes.filter((x) => x.tag === 'ul' || (x.tag === 'p' && x.html.startsWith('<p><strong>') && /^(FORMULARIO|INSCRIPCIÓN)/.test(x.text)));
  let secs = '';
  for (let i = 0; i < blocks.length; i += 2) {
    const $u = cheerio.load(blocks[i + 1].html, null, false);
    const items = $u('li').toArray().map((li) => clean($u(li).text()));
    const titulo = blocks[i].text.toLocaleLowerCase('es').replace(/^\w/, (c) => c.toLocaleUpperCase('es'));
    secs += `<section class="tramite" aria-labelledby="t${i / 2}">\n<h3 id="t${i / 2}">${esc(titulo)}</h3>\n<ul>\n${items.map((x) => `<li>${esc(x)}</li>`).join('\n')}\n</ul>\n</section>\n`;
  }
  save('inscripciones', `
<section aria-label="Cuotas de inscripción">
<div class="tabla-wrap">
<table class="cuotas">
<caption class="sr-only">Cuotas de inscripción</caption>
<thead><tr><th scope="col"><span class="sr-only">Categoría</span></th><th scope="col">${th(head[0])}</th><th scope="col">${th(head[1])}</th></tr></thead>
<tbody>
${body.map(rowHtml).join('\n')}
</tbody>
</table>
</div>
</section>
${secs}`);
}

// ---------- 09 Colaboradores y patrocinadores ----------
{
  const { nodes } = await toHtml('09_ColaboradoresPatrocinadores');
  const n = nodes.filter((x) => !isBanner(x) && x.text !== '.');
  save('colaboradores', `
<section aria-labelledby="colab">
<h2 id="colab">Colaboradores <span class="alt" lang="en">/ collaborations</span></h2>
<p><em>${esc(n[1].text)}</em></p>
</section>
<section aria-labelledby="patro">
<h2 id="patro">Patrocinadores <span class="alt" lang="en">/ sponsors</span></h2>
<p><em>${esc(n[3].text)}</em></p>
</section>`);
  console.log('09:', n.map((x) => x.text));
}

// ---------- 10 Programa ----------
{
  const { nodes } = await toHtml('10_ProgramaWeb');
  const tables = nodes.filter((x) => x.tag === 'table' && x.text !== '');
  let html = `<section aria-labelledby="prog">\n<h2 id="prog">Programa preliminar <span class="alt" lang="en">/ program</span></h2>\n`;
  for (const [k, tb] of tables.entries()) {
    const $t = cheerio.load(tb.html, null, false);
    const trs = $t('tr').toArray();
    const capRaw = clean($t(trs[0]).text()).toLocaleLowerCase('es');
    const cap = capRaw.replace(/^\p{L}/u, (c) => c.toLocaleUpperCase('es'));
    const cell = (td) => {
      const attrs = ['rowspan', 'colspan'].map((a) => ($t(td).attr(a) ? ` ${a}="${$t(td).attr(a)}"` : '')).join('');
      const inner = $t(td).find('p').toArray().map((p) => $t(p).html()).map((h) => h.replace(/&nbsp;|&#xA0;|\u00a0/g, ' ').trim()).filter(Boolean).join('<br>');
      return { attrs, inner };
    };
    let rowsHtml = '';
    for (const tr of trs.slice(2)) {
      const tds = $t(tr).children('td').toArray().map(cell);
      const isFirst = tds.length === 3 || (tds[0] && /^\d/.test(clean($t(tr).children('td').first().text())));
      rowsHtml += '<tr>' + tds.map((c, i) => (i === 0 && isFirst ? `<th scope="row"${c.attrs}>${c.inner}</th>` : `<td${c.attrs}>${c.inner}</td>`)).join('') + '</tr>\n';
    }
    html += `<div class="tabla-wrap">
<table class="programa">
<caption>${esc(cap)}</caption>
<thead><tr><th scope="col">Horas</th><th scope="col" colspan="2">Actividad</th></tr></thead>
<tbody>
${rowsHtml}</tbody>
</table>
</div>\n`;
  }
  html += '</section>';
  save('programa', html);
}
console.log('OK');
