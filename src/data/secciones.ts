// Secciones del menú lateral (carpetas 03 a 10 del material original).
export interface Seccion {
  slug: string;
  etiqueta: string;
  contenido: string; // nombre del fragmento en src/content
  descripcion: string;
}

export const secciones: Seccion[] = [
  { slug: 'circulares', etiqueta: 'Circulares', contenido: 'circulares', descripcion: 'Circulares del IX Congreso Ibérico de la International Permafrost Association, en PDF.' },
  { slug: 'comites', etiqueta: 'Comités', contenido: 'comites', descripcion: 'Comité organizador y comité científico del IX Congreso Ibérico de la IPA.' },
  { slug: 'fechas-importantes', etiqueta: 'Fechas importantes', contenido: 'fechas', descripcion: 'Calendario de circulares, envío y aceptación de resúmenes e inscripción.' },
  { slug: 'informacion-general', etiqueta: 'Información general', contenido: 'informacion-general', descripcion: 'Lugar de celebración y alojamiento en Potes (Cantabria).' },
  { slug: 'contribuciones-y-normas', etiqueta: 'Contribuciones y normas', contenido: 'contribuciones', descripcion: 'Comunicaciones orales y pósteres: idiomas, evaluación, tópicos, plantilla y normas de envío de resúmenes.' },
  { slug: 'inscripciones', etiqueta: 'Inscripciones', contenido: 'inscripciones', descripcion: 'Cuotas, qué incluye la inscripción, reembolsos y formulario de inscripción al congreso.' },
  { slug: 'colaboradores-y-patrocinadores', etiqueta: 'Colaboradores y patrocinadores', contenido: 'colaboradores', descripcion: 'Entidades colaboradoras y patrocinadoras del congreso.' },
  { slug: 'programa', etiqueta: 'Programa', contenido: 'programa', descripcion: 'Programa preliminar del congreso, jornada a jornada.' },
];
