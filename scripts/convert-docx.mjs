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
    { day: 'Lunes, 28 de junio', items: ['Registro', 'Apertura', 'Presentaciones'] },
    { day: 'Martes, 29 de junio', items: ['Presentaciones', 'Clausura', 'Cena congreso'] },
    { day: 'Miércoles, 30 de junio', items: ['Salida de campo: Picos de Europa'] },
  ];
  // Verificación contra el texto original
  const flat = nodes.slice(i, endIdx + 1).map((n) => n.text.replace(/^\s+/, '')).join('|').replace(/\s+/g, ' ');
  const must = ['Lunes 28|junio|Registro|Apertura|Presentaciones|Martes 29|junio|Presentaciones|Clausura|Cena congreso|Miércoles 30 junio|Salida de campo –|Picos de Europa'];
  if (flat.replace(/\| /g, '|').replace(/ \|/g, '|').trim() !== must[0]) console.warn('! Resumen de jornadas distinto al esperado:', flat);
  const html = `<aside class="resumen" aria-label="Resumen de jornadas">
<p class="resumen__titulo">IX IPA Ibérico</p>
<p class="resumen__fecha"><strong>${esc(fechaCongreso(head[0]))}</strong><br>${esc(head[1])}</p>
<ol class="resumen__dias">
${days.map((d) => `<li><span class="resumen__dia">${esc(d.day)}</span><ul>${d.items.map((x) => `<li>${esc(x)}</li>`).join('')}</ul></li>`).join('\n')}
</ol>
</aside>`;
  return { html, start, end: endIdx };
}

// Fechas del congreso con raya corta y sin coma antes del año: "28-30 junio, 2027" -> "28–30 de junio de 2027".
const fechaCongreso = (s) => s.replace(/^(\d+)\s*[-–]\s*(\d+)\s+(?:de\s+)?([a-záéíóú]+),?\s+(?:de\s+)?(\d{4})$/i, '$1–$2 de $3 de $4');

// Lista de fechas: párrafos "<strong>1st circular</strong>: <strong>julio 2026</strong>"
function listaFechas(frag) {
  return `<ul class="fechas">\n${frag.map((h) => `<li>${h}</li>`).join('\n')}\n</ul>`;
}
const innerOf = (n) => n.html.replace(/^<p>/, '').replace(/<\/p>$/, '').replace(/\u00a0/g, ' ').trim();

const out = {};

// Correcciones editoriales acordadas (se reaplican en cada `pnpm convert`).
// No se toca el PDF de la 1.ª circular.
const NOMBRES_DRA = new Set(['carolina']);
// Miembros del comité organizador que se muestran sin "Dr./Dra." por indicación de la organización.
const SIN_TITULO = new Set(['Luis Ernesto Díez', 'Luis Ernesto Diez']);
function trato(nombre) {
  if (SIN_TITULO.has(nombre.trim())) return nombre.trim();
  if (/^Dr[a]?\.?\s/.test(nombre)) return nombre;
  const first = nombre.split(/\s+/)[0].normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
  return `${NOMBRES_DRA.has(first) ? 'Dra.' : 'Dr.'} ${nombre}`;
}

function aplicarCorrecciones(html) {
  const pares = [
    ['congress of International Permafrost Association', 'congress of the International Permafrost Association'],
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
  // Bienvenida (mejoras_web02, diciembre de 2026).
  html = html.replace('celebración bianual', 'celebración bienal');
  html = html.replace('(IPA) en las que se reúnen', '(IPA) en los que se reúnen');
  html = html.replace('con los resultados más recientes o en ejecución de aquellas investigaciones', 'con los resultados de investigaciones recientes o en curso');
  // Fechas oficiales en la web: diciembre 2026 (el PDF de la 1.ª circular no se modifica).
  html = html.replace(/(2nd circular<\/strong>: <strong>)noviembre 2026/g, '$1diciembre 2026');
  html = html.replace(/(Envío resúmenes<\/strong> \(abstracts\): <strong>)noviembre 2026/g, '$1diciembre 2026');
  html = html.replace(/(Registro de participación ?<\/strong>\(registration\): <strong>)noviembre 2026/g, '$1diciembre 2026');
  // Calendario definitivo (mejoras de la organización, diciembre de 2026).
  html = html.replace(/<li>Habilitación de web: septiembre 2026<\/li>\n?/g, '');
  html = html.replace(/(Envío resúmenes<\/strong> \(abstracts\): <strong>diciembre 2026<\/strong> – )<strong>enero 2027<\/strong>/g, '$1<strong>28 febrero 2027</strong>');
  html = html.replace('<li>Aceptación de resúmenes: febrero 2027</li>', '<li><strong>Aceptación de resúmenes</strong>: <strong>14 abril 2027</strong></li>');
  html = html.replace('<strong>Registro de participación </strong>(registration)', '<strong>Registro de participación</strong> (registration)');
  html = html.replace('<strong>mayo de 2027</strong>', '<strong>mayo 2027</strong>');
  html = html.replace('<strong>Celebración de congreso</strong>: finales de junio 2027', '<strong>Celebración del congreso</strong>: <strong>28–30 junio 2027</strong>');
  html = html.replaceAll('SESIÓN POSTERS', 'SESIÓN PÓSTERES');
  html = html.replace(/(\(registration\): ?<strong>diciembre 2026<\/strong>) - <strong>marzo 2027<\/strong>/g, '$1 – <strong>25 abril 2027</strong> (pronto pago)');
  // Tramos de la tabla de cuotas: el 25 de abril entra en la tarifa reducida.
  html = html.replace(/\(antes del 25 de abril(?: de 2027)? \/ before 25(?:<sup>th<\/sup>|th)? april(?: 2027)?\)/gi, '(hasta el 25 de abril de 2027, incluido / up to and including 25 April 2027)');
  html = html.replace(/\(después del 25 de abril(?: de 2027)? \/ after 25(?:<sup>th<\/sup>|th)? april(?: 2027)?\)/gi, '(desde el 26 de abril de 2027 / from 26 April 2027 onwards)');
  html = html.replace(/<td>(250|275|175|200)<\/td>/g, '<td>$1&nbsp;€</td>');
  html = html.replaceAll('Miércoles, 30 de junio, 21:30', 'Miércoles, 30 de junio, 9:30');
  return html;
}

const save = (name, html) => fs.writeFileSync(path.join(OUT, name + '.html'), aplicarCorrecciones(html).trim() + '\n');

// ---------- 01 Portada: título del congreso ----------
{
  const { nodes } = await toHtml('01_PortadaWeb');
  const lines = nodes.filter((n) => !n.hasImg).map((n) => n.text);
  const portada = { linea1: lines[0], linea2: lines[1], lugar: lines[2], fechas: fechaCongreso(lines[3]) };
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
// Solo enlaces a las circulares publicadas (sin texto). El texto de la 1.ª circular ya no se muestra
// en la web: lo recoge el PDF. Para publicar otra circular, añadir un <li> a esta lista y copiar su PDF a public/docs/.
{
  const CIRCULARES = [
    { etiqueta: 'Descargar la 2.ª circular (PDF)', archivo: '02_Circular_IX_IPA_Iberico.pdf', info: '4 páginas, 242 KB' },
    { etiqueta: 'Descargar la 1.ª circular (PDF)', archivo: '01_Circular_IX_IPA_Iberico.pdf', info: '3 páginas, 263 KB' },
  ];
  const flecha = '<svg class="ico" viewBox="0 0 16 16" width="16" height="16" aria-hidden="true" focusable="false"><path d="M8 1.5v9m0 0L4.5 7M8 10.5L11.5 7M2.5 13.5h11" fill="none" stroke="currentColor" stroke-width="1.8"/></svg>';
  save('circulares', `
<ul class="circulares">
${CIRCULARES.map((c) => `<li class="descarga"><a class="btn btn--primario" href="/docs/${c.archivo}" download>${flecha}${esc(c.etiqueta)}</a><span class="descarga__info">${esc(c.info)}</span></li>`).join('\n')}
</ul>`);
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
  // Incorporaciones al comité científico posteriores al docx (por indicación de la organización).
  html += '<li><span class="persona">Dr. Miguel Ramos</span> <span class="centro">Universidad de Alcalá</span></li>\n';
  html += '</ul>\n</section>';
  // Persona de contacto del comité organizador (por indicación de la organización).
  html = html.replace('</ul>\n</section>\n', '</ul>\n<p class="contacto"><span class="contacto__etiqueta">Persona de contacto <span class="alt" lang="en">/ person to contact</span></span> Manuel Gómez Lende, <a href="mailto:gomezlendem@unican.es">gomezlendem@unican.es</a></p>\n</section>\n');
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
<h2 id="lugar">Lugar de celebración <span class="alt" lang="en">/ Venue</span></h2>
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
<p>Libre elección</p>
</section>
<section class="aviso" aria-labelledby="advertencia">
<h2 id="advertencia">Advertencia importante</h2>
<p>${advHtml}</p>
</section>`);
}

// ---------- 07 Contribuciones y normas ----------
// Los apartados de comunicaciones/contributions salen del docx. Tópicos, formatos y normas de envío
// (Instructions.docx) y plantilla de resúmenes (Contribution_template.docx) son texto aprobado por la organización.
{
  const { nodes } = await toHtml('07_ContribucionesNormas');
  const n = nodes.filter((x) => !isBanner(x));
  const t = (s) => n.findIndex((x) => x.text.startsWith(s));
  const iEn = t('Contributions'), iEs = t('Comunicaciones');
  const en = [n[iEn + 1], n[iEn + 2]], es = [n[iEs + 1], n[iEs + 2]];
  const PLANTILLA = '/descargas/plantilla-resumenes-ix-ipa-iberico.docx';
  const LOGO = '/descargas/logo-ix-ipa-iberico.png';
  const CORREO = 'gomezlendem@unican.es';
  const correo = `<a href="mailto:${CORREO}">${CORREO}</a>`;
  const logoEs = `<a href="${LOGO}" download>descárguelo aquí<span class="sr-only"> (logotipo del congreso, PNG)</span></a>`;
  const logoEn = `<a href="${LOGO}" download>download here<span class="sr-only"> (congress logo, PNG)</span></a>`;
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
<p>Temas / tópicos a tratar: permafrost, periglaciarismo de altas latitudes, glaciares rocosos, morfologías y procesos periglaciares actuales, morfologías y procesos periglaciares heredados, técnicas e instrumentación, criosfera.</p>
</section>
<section aria-labelledby="formatos">
<h2 id="formatos">Formatos resúmenes <span class="alt" lang="en">/ abstracts</span></h2>
<p>Los resúmenes se ajustarán a la plantilla especificada: <a href="${PLANTILLA}" download>plantilla resúmenes / <span lang="en">Abstract template</span></a> (Word, .docx).</p>
<h3>Formatos contribuciones <span class="alt" lang="en">/ contributions</span></h3>
<p>Las contribuciones se ajustarán a la plantilla especificada: <a href="#instrucciones">instrucciones contribuciones / <span lang="en">instructions</span></a>.</p>
</section>
<section class="normas" id="instrucciones" lang="es" aria-labelledby="normas-es">
<h2 id="normas-es">Normas establecidas para el envío de resúmenes</h2>
<p class="plazo"><strong><em>Hasta el 28 de febrero de 2027</em></strong></p>
<p>Una vez se haya registrado, puede enviarnos el resumen de su aportación por email (<strong>cada autor puede enviar un máximo de dos resúmenes como primer autor</strong>) a ${correo}.</p>
<p>Se solicita a los participantes registrados que envíen sus trabajos en formato Word (.doc o .docx) utilizando la <a href="${PLANTILLA}" download><strong>plantilla oficial</strong></a> proporcionada.</p>
<ul>
<li><strong>Asunto</strong>: <strong><em>Contribución al IX Congreso Ibérico Permafrost</em></strong></li>
<li>El <strong>cuerpo del mensaje</strong> deberá indicar: <strong><em>título</em></strong>, <strong><em>autores</em></strong> y <strong><em>modalidad</em></strong> (oral o póster)</li>
<li><strong>Adjunte</strong> la contribución (archivo de Word) según la <a href="${PLANTILLA}" download><strong><em>plantilla</em></strong></a>.</li>
</ul>
<p>Será responsabilidad del autor que envíe la contribución llevar la presentación al congreso.</p>
<p>Para más información no dude en contactarnos.</p>
<h3>Directrices para cada tipo de contribución</h3>
<h4>Presentaciones orales</h4>
<ul class="directrices">
<li><span class="et">a1)</span> Es obligatorio que el logotipo del congreso (${logoEs}), el lugar y la fecha aparezcan al inicio de su presentación.</li>
<li><span class="et">a2)</span> La duración de las <strong>presentaciones orales</strong> probablemente estará limitada a <strong>10 minutos</strong>, seguidos de 2 minutos para preguntas.</li>
</ul>
<h4>Pósteres</h4>
<ul class="directrices">
<li><span class="et">b1)</span> Dimensiones de un póster vertical tamaño A0 (84 × 119 cm; 33,1 × 46,8 pulgadas).</li>
<li><span class="et">b2)</span> Es obligatorio que aparezca el logotipo del congreso (${logoEs}).</li>
</ul>
</section>
<section class="normas" lang="en" aria-labelledby="normas-en">
<h2 id="normas-en">Rules for abstract submissions</h2>
<p class="plazo"><strong><em>Until February 28th, 2027</em></strong></p>
<p>Once you have registered, you can send us the abstract of your contribution by email (<strong>each author may submit a maximum of two abstracts as the first author</strong>) to ${correo}.</p>
<p>Registered participants are requested to submit their papers in Word format (.doc or .docx) using the <a href="${PLANTILLA}" download><strong>official template</strong></a> provided.</p>
<ul>
<li><strong>Subject</strong>: <strong><em>Contribución al IX Congreso Ibérico Permafrost</em></strong></li>
<li>The body of the <strong>message</strong> should indicate: <strong><em>title</em></strong>, <strong><em>authors</em></strong>, <strong><em>modality</em></strong> (oral or poster)</li>
<li><strong>Attach</strong> the contribution (Word file) according to the <a href="${PLANTILLA}" download>template</a>.</li>
</ul>
<p>It will be the responsibility of the author submitting the contribution to bring the presentation to the congress.</p>
<p>For further information or inquiries, please do not hesitate to contact us.</p>
<h3>Guidelines for each type of contribution</h3>
<h4>Oral presentations</h4>
<ul class="directrices">
<li><span class="et">a1)</span> It is mandatory that the logo of the congress (${logoEn}), place and date appear at the beginning of your presentation.</li>
<li><span class="et">a2)</span> <strong>Oral presentations</strong> will probably be limited to <strong>10 minutes</strong>, followed by 2 minutes for questions.</li>
</ul>
<h4>Posters</h4>
<ul class="directrices">
<li><span class="et">b1)</span> Portrait A0 size (84 cm wide by 119 cm tall; 33.1 by 46.8 inches).</li>
<li><span class="et">b2)</span> It is mandatory that the logo of the congress appears (${logoEn}).</li>
</ul>
</section>`);
}

// ---------- 08 Inscripciones ----------
// La tabla de cuotas sale del docx. Qué incluye el precio, reembolsos y enlace al formulario son texto
// aprobado por la organización; la cena y la salida de campo ya no tienen inscripción aparte.
{
  const { $, nodes } = await toHtml('08_Inscripciones');
  const tableEl = nodes.find((x) => x.tag === 'table');
  const $t = cheerio.load(tableEl.html, null, false);
  const rows = $t('tr').toArray().map((tr) => $t(tr).children('td').toArray().map((td) => $t(td).find('p').toArray().map((p) => clean($t(p).text()))));
  // rows[0] = ['' , [tarifa reducida...], [tarifa general...]]
  const head = rows[0].slice(1), body = rows.slice(1);
  const th = (lines) => lines.map((l, i) => (i === 0 ? `<strong>${esc(l)}</strong>` : `<span class="nota">${esc(l)}</span>`)).join('<br>');
  const rowHtml = (r) => `<tr><th scope="row">${r[0].map(esc).join(' ')}</th><td>${esc(r[1][0])}</td><td>${esc(r[2][0])}</td></tr>`;
  const FORMULARIO = 'https://www.fltq.com/congresos/CONIPA-27.html';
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
<section class="tramite" lang="es" aria-labelledby="incluye-es">
<h2 id="incluye-es">El precio incluye</h2>
<ul>
<li>Acreditación para asistir a todas las actividades del congreso y presentar comunicaciones en las sesiones</li>
<li>Documentación del congreso (actas, programa)</li>
<li>Certificados de asistencia y presentación de comunicaciones</li>
<li>Participación en la salida de campo</li>
<li>Café de pausas</li>
<li>Cena de clausura</li>
</ul>
<h2 id="reembolsos-es">Reembolsos</h2>
<p>En caso de baja del congreso, se podrá reembolsar el importe total de la inscripción hasta el 16 de mayo (incluido) y el 50&nbsp;% del importe entre el 17 de mayo y el 1 de junio. No se realizarán reembolsos después del 1 de junio.</p>
</section>
<section class="tramite" lang="en" aria-labelledby="incluye-en">
<h2 id="incluye-en">The price includes</h2>
<ul>
<li>Accreditation to attend all congress activities and present papers in the sessions</li>
<li>Congress materials (proceedings, program)</li>
<li>Certificates of attendance and presentation of papers</li>
<li>Participation in the field trip</li>
<li>Coffee breaks</li>
<li>Closing dinner</li>
</ul>
<h2 id="reembolsos-en">Refunds</h2>
<p>In case of cancellation, the full registration fee will be refunded up to and including May 16th, and 50% of the fee will be refunded between May 17th and June 1st. No refunds will be issued after June 1st.</p>
</section>
<section class="tramite" lang="es" aria-labelledby="form-es">
<h2 id="form-es">Formulario de inscripción</h2>
<p>La inscripción debe realizarse desde la página web: <a href="${FORMULARIO}">enlace al formulario de Torres Quevedo</a>.</p>
</section>
<section class="tramite" lang="en" aria-labelledby="form-en">
<h2 id="form-en">Registration form</h2>
<p>Registration must be completed on the website: <a href="${FORMULARIO}">link to the Torres Quevedo registration form</a>.</p>
</section>`);
}

// ---------- 09 Colaboradores y patrocinadores ----------
// Los logotipos de colaboradores los envió la organización (mejoras_web02, diciembre de 2026);
// los originales están en source/logos/ y `pnpm images` genera los WebP de public/img/colaboradores/.
// Para añadir otro, inclúyalo en esta lista y en la de scripts/optimize-images.mjs.
{
  const { nodes } = await toHtml('09_ColaboradoresPatrocinadores');
  const n = nodes.filter((x) => !isBanner(x) && x.text !== '.');
  const COLABORADORES = [
    { file: 'departamento-geografia-geo', w: 320, h: 320, nombre: 'Departamento de Geografía, Urbanismo y Ordenación del Territorio', centro: 'Universidad de Cantabria' },
    { file: 'gimena', w: 589, h: 320, nombre: 'Grupo de Estudio y Gestión del Medio Natural (GIMENA)', centro: 'Departamento de Geografía, Urbanismo y Ordenación del Territorio' },
    // Logotipo pequeño (163 × 54 px una vez recortado): se muestra a su tamaño para que no se vea borroso.
    { file: 'ministerio-ciencia', w: 163, h: 54, alto: 3.4, nombre: 'Proyecto PID2024-161150NB-I00', centro: 'Ministerio de Ciencia, Innovación y Universidades' },
  ];
  save('colaboradores', `
<section aria-labelledby="colab">
<h2 id="colab">Colaboradores <span class="alt" lang="en">/ collaborations</span></h2>
<ul class="colaboradores">
${COLABORADORES.map((c) => `<li><img src="/img/colaboradores/${c.file}.webp" width="${c.w}" height="${c.h}" alt=""${c.alto ? ` style="--alto:${c.alto}rem"` : ''} loading="lazy" decoding="async"><p><span class="colaboradores__nombre">${esc(c.nombre)}</span> <span class="colaboradores__centro">${esc(c.centro)}</span></p></li>`).join('\n')}
</ul>
</section>
<section aria-labelledby="patro">
<h2 id="patro">Patrocinadores <span class="alt" lang="en">/ sponsors</span></h2>
<p><em>Próximamente <span lang="en">/ coming soon</span></em></p>
</section>`);
  console.log('09:', n.map((x) => x.text));
}

// ---------- 10 Programa ----------
// Programa preliminar (Programa.docx): una tabla por jornada, columnas Horas | Actividad.
{
  const { nodes } = await toHtml('10_ProgramaWeb');
  const tables = nodes.filter((x) => x.tag === 'table' && x.text !== '');
  // Horas con dos cifras ("8:00 – 09:15" -> "08:00 – 09:15")
  const horas = (s) => s.replace(/\b(\d{1,2}):(\d{2})\b/g, (_, h, m) => `${h.padStart(2, '0')}:${m}`);
  let html = `<section aria-labelledby="prog">\n<h2 id="prog">Programa preliminar <span class="alt" lang="en">/ program</span></h2>\n`;
  for (const tb of tables) {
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
    let anterior = 0; // numeración de las sesiones de comunicaciones
    let cols = 2;
    for (const tr of trs.slice(2)) {
      const tds = $t(tr).children('td').toArray().map(cell);
      if (tds.every((c) => c.inner === '')) continue; // fila separadora vacía
      cols = Math.max(cols, tds.length);
      const isFirst = tds[0] && /^\d/.test(clean($t(tr).children('td').first().text()));
      rowsHtml += '<tr>' + tds.map((c, i) => {
        let inner = c.inner;
        if (i === 0 && isFirst) inner = horas(inner);
        const m = i > 0 && inner.match(/^SESIÓN COMUNICACIONES (\d+)$/);
        if (m) {
          let num = Number(m[1]);
          if (num <= anterior) { num = anterior + 1; console.warn(`! Programa: sesión repetida en "${cap}", se numera como ${num}`); }
          anterior = num;
          inner = `SESIÓN COMUNICACIONES ${num}`;
        }
        return i === 0 && isFirst ? `<th scope="row"${c.attrs}>${inner}</th>` : `<td${c.attrs}>${inner}</td>`;
      }).join('') + '</tr>\n';
    }
    html += `<div class="tabla-wrap">
<table class="programa">
<caption>${esc(cap)}</caption>
<thead><tr><th scope="col">Horas</th><th scope="col"${cols > 2 ? ` colspan="${cols - 1}"` : ''}>Actividad</th></tr></thead>
<tbody>
${rowsHtml}</tbody>
</table>
</div>\n`;
  }
  html += '</section>';
  save('programa', html);
}
console.log('OK');
