# Que ni pintado — logo

Logo elegido: caballete con el lienzo dividido en cuatro piezas de puzle; la de arriba a la derecha, inclinada, a punto de encajar.

## Colores
- Fondo crema `#F4ECDD` (también buen `background_color` / `theme_color`)
- Azul `#1F4E79` · Verde `#5E7D4F` · Ocre `#C9973A` · Terracota `#B5523B` · Madera `#7A5530`

## Archivos
- `logo.svg` / `png/logo-1024.png`: icono con esquinas redondeadas, para cabeceras y la portada.
- `logo-transparente.svg` / `png/logo-transparente.png`: solo el caballete, sin fondo.
- `icon.svg`, `png/icon-192.png`, `png/icon-512.png`: iconos cuadrados para el manifest (purpose "any").
- `icon-maskable.svg`, `png/icon-maskable-192.png`, `png/icon-maskable-512.png`: versión con margen de seguridad (purpose "maskable").
- `png/apple-touch-icon.png` (180×180), `favicon.ico`, `png/favicon-32.png`, `png/favicon-16.png`.

## Manifest (fragmento)
```json
"icons": [
  { "src": "png/icon-192.png", "sizes": "192x192", "type": "image/png", "purpose": "any" },
  { "src": "png/icon-512.png", "sizes": "512x512", "type": "image/png", "purpose": "any" },
  { "src": "png/icon-maskable-192.png", "sizes": "192x192", "type": "image/png", "purpose": "maskable" },
  { "src": "png/icon-maskable-512.png", "sizes": "512x512", "type": "image/png", "purpose": "maskable" }
],
"background_color": "#F4ECDD",
"theme_color": "#F4ECDD"
```
