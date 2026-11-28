# IX Congreso Ibérico de la IPA

Sitio web del IX Congreso Ibérico de la International Permafrost Association, que se celebrará en Potes (Cantabria, España) del 28 al 30 de junio de 2027.

El sitio es estático. Está pensado para consultarse en cualquier navegador, con atención a la accesibilidad y a un tamaño de página reducido.

Los textos, las fotografías y los logotipos son material del congreso.

## Requisitos

- Node.js 22 o posterior
- [pnpm](https://pnpm.io/) 10

## Uso

```bash
pnpm install
pnpm dev
```

El servidor de desarrollo queda en `http://localhost:4321`.

Otras órdenes:

| Orden | Descripción |
| --- | --- |
| `pnpm build` | Genera el sitio estático en `dist/` |
| `pnpm preview` | Sirve el contenido de `dist/` en local |
| `pnpm convert` | Regenera el HTML de `src/content/` a partir de los documentos Word de `source/docx/` |
| `pnpm images` | Actualiza los logotipos de `public/img/logos/` a partir de `source/logos/` |
| `pnpm images "<carpeta>"` | Además, genera el carrusel (solo archivos JPG de esa carpeta) |

`pnpm convert` vuelve a escribir los archivos de `src/content/`. Si ha editado esos HTML a mano, revise el resultado antes de conservarlo.

## Cómo está organizado

```
source/docx/       Documentos de origen (una carpeta por sección)
source/logos/      Logotipos en PNG
scripts/           Conversión de documentos e imágenes
src/content/       HTML de cada sección
src/data/          Menú, título de portada y datos del carrusel
src/components/    Cabecera, carrusel, menú y pie
src/pages/         Rutas del sitio
public/            Imágenes del carrusel, logotipos, favicon y la circular en PDF
```

Las secciones del menú se declaran en `src/data/secciones.ts`. El título que aparece junto al logotipo está en `src/data/portada.json`. Los textos alternativos de las fotografías del carrusel están en `src/data/carrusel.ts`.

## Publicación en GitHub Pages

El flujo de trabajo `.github/workflows/deploy.yml` instala las dependencias, compila el sitio y lo publica en GitHub Pages cuando hay un envío a la rama `main`.

1. Cree en GitHub un repositorio público vacío, sin archivo README ni licencia.
2. En este directorio:

```bash
git remote add origin https://github.com/<cuenta>/<repositorio>.git
git push -u origin main
```

3. En el repositorio, abra *Settings → Pages* y, en *Source*, elija *GitHub Actions*.

La dirección habitual del sitio queda en `https://<cuenta>.github.io/<repositorio>/`.

Si el repositorio se llama `<cuenta>.github.io`, el sitio se publica en la raíz (`https://<cuenta>.github.io/`).

### Dirección propia y variables

La compilación respeta dos variables de entorno, `SITE` (URL pública, sin barra final) y `BASE` (ruta de instalación, con barras, por ejemplo `/` o `/congreso-web/`).

En GitHub puede definirlas como variables del repositorio (*Settings → Secrets and variables → Actions → Variables*):

| Variable | Cuándo hace falta | Ejemplo |
| --- | --- | --- |
| `SITE` | Dominio propio, o si quiere fijar la URL | `https://www.ejemplo.es` |
| `BASE` | Dominio propio, o un repositorio `*.github.io` | `/` |

Si no se definen, el flujo de trabajo usa `https://<cuenta>.github.io` y, como ruta, `/<repositorio>/` (o `/` si el repositorio termina en `.github.io`).

En local puede comprobar una instalación en una subruta así:

```bash
SITE=https://<cuenta>.github.io BASE=/<repositorio>/ pnpm build
```

En el HTML y el CSS de `dist/` las rutas deben empezar por `/<repositorio>/`. Eso es lo que GitHub Pages servirá en `https://<cuenta>.github.io/<repositorio>/`.
