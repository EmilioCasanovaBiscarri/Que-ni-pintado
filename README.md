# Que ni pintado

Juego de estimulación cognitiva para personas con Alzheimer, deterioro cognitivo leve o similares. Hermano de «Dicho y hecho» y «Garbanzo negro».

Rompecabezas de cuadros célebres. Cada ronda son tres cuadros elegidos al azar, de dificultad creciente: 4 piezas, 5 piezas y 6 piezas. Las piezas son rectangulares y nunca están giradas. En el tablero se ve el cuadro muy tenue, como guía.

- Se juega de dos maneras, las dos válidas: **tocar una pieza y después su hueco**, o **arrastrarla**.
- Si la pieza va ahí, encaja suavemente. Si no, vuelve despacio a su sitio: sin mensajes de error ni sonidos.
- **Ver el cuadro** muestra el cuadro completo unos segundos. **Una ayuda** coloca una pieza (la elegida, si hay una).
- No hay tiempo, ni puntos, ni vidas.
- Al completar cada cuadro se ve entero, con un mensaje amable, el título, el autor, el año y una frase sobre la obra. Al final de la ronda, las tres miniaturas.

Detalles técnicos:

- HTML, CSS y JavaScript sin frameworks ni compilación.
- PWA instalable y que funciona sin conexión.
- Sin cuentas, anuncios ni analíticas. Solo se guarda en el dispositivo (`localStorage`) qué cuadros han salido en las últimas rondas (unos 15), para no repetirlos.

## Archivos

```
index.html               Las cuatro pantallas (inicio, rompecabezas, cuadro terminado, final)
styles.css               Aspecto
ronda.js                 Elegir los cuadros, cortar las piezas y calcular dónde cabe cada cosa
app.js                   Funcionamiento de las pantallas: tocar, arrastrar, ayudas
data/cuadros.json        Los cuadros
img/cuadros/             Las imágenes (JPEG de 1200 px de lado mayor)
fonts/                   Fraunces y Source Sans 3 (licencia SIL OFL, incluida)
icons/                   Logo e iconos (ver icons/LEEME.md)
manifest.webmanifest     Datos de la app instalable
sw.js                    Service worker: lo guarda todo para usarlo sin conexión
CREDITOS.md              Procedencia y licencia de cada imagen
herramientas/descargar-cuadros.py  Descarga las imágenes de Wikimedia Commons
herramientas/comprobar.js          Revisa los cuadros y prueba la disposición en muchas pantallas
```

## Probarlo en el ordenador

El service worker necesita un servidor (no funciona abriendo el archivo con doble clic). Desde la carpeta del proyecto:

```sh
python3 -m http.server 8000
```

y abra `http://localhost:8000`. Para verlo como en un móvil, use el modo de dispositivo de las herramientas de desarrollo del navegador (en Chrome: `Cmd+Opción+I` y después `Cmd+Mayús+M`).

Para probarlo en un móvil o tableta de la misma red wifi, arranque el servidor con `python3 -m http.server 8000 --bind 0.0.0.0` y abra `http://<IP-del-ordenador>:8000`. En ese caso no funcionará el modo sin conexión (el navegador solo lo permite con `https` o en `localhost`), pero el juego sí.

## Publicarlo en GitHub Pages

1. Suba los cambios a GitHub (rama `main`).
2. En el repositorio: **Settings → Pages → Build and deployment**, origen «Deploy from a branch», rama `main` y carpeta `/ (root)`. Guarde.
3. En uno o dos minutos estará en `https://<usuario>.github.io/Que-ni-pintado/`.

Todas las rutas son relativas, así que funciona dentro de esa subcarpeta. Para instalarlo en el móvil: abra la dirección y elija «Añadir a pantalla de inicio» (Safari, en el botón de compartir) o «Instalar aplicación» (Chrome).

## Cómo añadir cuadros

Los cuadros están en `data/cuadros.json`. Para añadir uno, copie un bloque y cámbielo:

```json
{
  "id": "goya-quitasol",
  "archivo": "img/cuadros/goya-quitasol.jpg",
  "titulo": "El quitasol",
  "autor": "Francisco de Goya",
  "anio": "1777",
  "orientacion": "horizontal",
  "frase": "Un joven protege del sol a una muchacha con una sombrilla verde. …",
  "fuente": "https://commons.wikimedia.org/wiki/File:El_Quitasol_(Goya).jpg"
}
```

| Campo | Qué es |
|---|---|
| `id` | Nombre corto y único, en minúsculas, sin tildes ni espacios (use guiones). |
| `archivo` | Dónde se guarda la imagen: `img/cuadros/<id>.jpg`. |
| `titulo`, `autor`, `anio` | Lo que se muestra al completar el cuadro. `anio` es texto: vale «1777», «h. 1650» o «Finales del siglo XIX». |
| `orientacion` | `horizontal` o `vertical`. La herramienta de descarga la corrige sola. Decide cómo se corta el rompecabezas de 6 piezas (3×2 o 2×3) y el de 5 (en filas o en columnas). |
| `frase` | Una o dos frases cortas y amenas sobre la obra. |
| `fuente` | La página del archivo en Wikimedia Commons (la que empieza por `https://commons.wikimedia.org/wiki/File:`). |

Después, descargue la imagen y compruebe:

```sh
python3 herramientas/descargar-cuadros.py   # descarga las que falten (necesita macOS para reducirlas)
node herramientas/comprobar.js              # revisa los datos, las imágenes y la disposición
```

Añada también la línea correspondiente en `CREDITOS.md`.

### Qué cuadros elegir

- De dominio público, conocidos y agradables de mirar.
- Con colores vivos, formas reconocibles y zonas bien diferenciadas, para que cada pieza se distinga de las demás. Un cuadro con medio lienzo oscuro (por ejemplo, *Las Meninas*) da piezas casi iguales.
- Nada de temas tristes o violentos.
- Ni muy alargados ni muy estrechos: entre 1,7:1 y 1:1,7. Si no, las piezas no caben en un móvil con el tamaño mínimo de 90 px (`comprobar.js` lo avisa).

### Actualizar la app ya instalada

La app guarda una copia de todo para funcionar sin conexión y la renueva en segundo plano cada vez que se abre con internet; los cambios se ven la vez siguiente que se abre. Para forzar que todos los dispositivos descarguen la versión nueva, cambie `VERSION` al principio de `sw.js` (por ejemplo, de `'v1'` a `'v2'`). Las imágenes de `data/cuadros.json` se guardan solas. Si añade otro tipo de archivo (otra fuente, otro icono), añádalo a la lista `RECURSOS` de `sw.js`.

## Accesibilidad

- Texto base de 20 px (22 px en tableta y ordenador). Botones de 64 px de alto como mínimo.
- Ninguna pieza ni hueco mide menos de 90 px de lado. El tablero se hace lo más grande posible, y las piezas sueltas se colocan debajo, al lado o alrededor según la pantalla. Solo en móviles muy pequeños, algún rompecabezas necesita desplazar la pantalla; entonces los botones de ayuda quedan fijos abajo.
- Al arrastrar, basta con soltar la pieza cerca de su hueco.
- Contraste AA o superior en todos los textos. La pieza elegida se marca con un borde azul grueso.
- Piezas, huecos y botones son `<button>` reales, navegables con el teclado: Tab hasta una pieza, Intro, Tab hasta su hueco, Intro. Los avisos se anuncian a los lectores de pantalla.
- Sin ventanas emergentes ni pulsaciones largas.
- Respeta la opción del sistema «reducir movimiento».

## Créditos

Ver [CREDITOS.md](CREDITOS.md). Cuadros de dominio público procedentes de Wikimedia Commons; fuentes Fraunces y Source Sans 3 con licencia SIL Open Font License 1.1; logo e iconos propios del proyecto.
