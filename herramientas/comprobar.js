/* Comprueba los cuadros y la disposición de los rompecabezas en muchos tamaños de pantalla.
   Uso, desde la carpeta del proyecto:  node herramientas/comprobar.js            */
'use strict';
const fs = require('fs');
const path = require('path');
const R = require('../ronda.js');

const raiz = path.join(__dirname, '..');
const datos = JSON.parse(fs.readFileSync(path.join(raiz, 'data/cuadros.json'), 'utf8'));
const creditos = fs.existsSync(path.join(raiz, 'CREDITOS.md')) ? fs.readFileSync(path.join(raiz, 'CREDITOS.md'), 'utf8') : '';
const errores = [];
const avisos = [];
const error = (m) => errores.push(m);
const aviso = (m) => avisos.push(m);

/* Medidas de un JPEG leyendo su cabecera (sin dependencias). */
function medidasJpeg(archivo) {
  const b = fs.readFileSync(archivo);
  if (b[0] !== 0xFF || b[1] !== 0xD8) return null;
  let i = 2;
  while (i < b.length) {
    if (b[i] !== 0xFF) { i++; continue; }
    const marca = b[i + 1];
    const largo = b.readUInt16BE(i + 2);
    if (marca >= 0xC0 && marca <= 0xCF && ![0xC4, 0xC8, 0xCC].includes(marca)) {
      return { alto: b.readUInt16BE(i + 5), ancho: b.readUInt16BE(i + 7) };
    }
    i += 2 + largo;
  }
  return null;
}

/* 1. Los cuadros */
const ids = new Set();
const aspectos = {};
for (const c of datos.cuadros) {
  const id = c.id || '(sin id)';
  if (ids.has(id)) error(`Cuadro repetido: ${id}`);
  ids.add(id);
  if (!/^[a-z0-9-]+$/.test(id)) error(`${id}: el id solo puede llevar minúsculas sin tildes, números y guiones`);
  for (const campo of ['archivo', 'titulo', 'autor', 'anio', 'orientacion', 'frase', 'fuente']) {
    if (!c[campo]) error(`${id}: falta «${campo}»`);
  }
  if (c.fuente && !/^https:\/\/commons\.wikimedia\.org\/wiki\/File:/.test(c.fuente)) error(`${id}: «fuente» debe ser una página de Wikimedia Commons`);
  if (c.frase && c.frase.length > 190) aviso(`${id}: la frase es larga (${c.frase.length} caracteres); conviene que sea breve`);
  if (creditos && !creditos.includes(c.fuente)) error(`${id}: no aparece en CREDITOS.md`);
  const ruta = c.archivo && path.join(raiz, c.archivo);
  if (!ruta || !fs.existsSync(ruta)) { error(`${id}: no existe la imagen ${c.archivo}`); continue; }
  const m = medidasJpeg(ruta);
  if (!m) { error(`${id}: ${c.archivo} no es un JPEG legible`); continue; }
  const orientacion = m.ancho >= m.alto ? 'horizontal' : 'vertical';
  if (c.orientacion !== orientacion) error(`${id}: la imagen es ${orientacion} (${m.ancho}×${m.alto}) pero el JSON dice «${c.orientacion}»`);
  if (Math.max(m.ancho, m.alto) > 1400) aviso(`${id}: la imagen mide ${m.ancho}×${m.alto}; basta con 1200 px de lado mayor`);
  if (Math.max(m.ancho, m.alto) < 900) aviso(`${id}: la imagen es pequeña (${m.ancho}×${m.alto}); en tableta se verá borrosa`);
  const kb = fs.statSync(ruta).size / 1024;
  if (kb > 800) aviso(`${id}: la imagen pesa ${Math.round(kb)} KB`);
  aspectos[id] = m.ancho / m.alto;
  if (m.ancho / m.alto > 1.7 || m.alto / m.ancho > 1.7) error(`${id}: demasiado alargado (${(m.ancho / m.alto).toFixed(2)}); las piezas no cabrían en un móvil`);
}
if (datos.cuadros.length < 9) error(`Hay ${datos.cuadros.length} cuadros; hacen falta al menos 9 para no repetir en rondas seguidas`);
const espanoles = datos.cuadros.filter((c) => /Sorolla|Velázquez|Goya|Murillo|Zurbarán|Greco|Rusiñol|Fortuny|Romero de Torres/.test(c.autor)).length;

/* 2. Las piezas */
for (const n of R.PIEZAS_POR_CUADRO) {
  for (const asp of [0.6, 1, 1.6]) {
    const p = R.cortar(n, asp);
    if (p.length !== n) error(`cortar(${n}) devuelve ${p.length} piezas`);
    const area = p.reduce((s, q) => s + q.w * q.h, 0);
    if (Math.abs(area - 1) > 1e-9) error(`cortar(${n}, ${asp}): las piezas no cubren el cuadro entero`);
  }
}
for (let i = 0; i < 2000; i++) {
  const n = 4 + (i % 3);
  const o = R.ordenBandeja(n);
  if (o.every((v, j) => v === j)) error('ordenBandeja devolvió las piezas en su orden correcto');
}

/* 3. La disposición en distintas pantallas (tamaño aproximado de la mesa, en px) */
const pantallas = [
  ['Móvil pequeño, navegador', 328, 430],
  ['Móvil, navegador', 358, 520],
  ['Móvil, app instalada', 358, 610],
  ['Móvil grande, app', 398, 680],
  ['Móvil en horizontal', 560, 340],
  ['Tableta vertical', 736, 800],
  ['Tableta horizontal', 940, 560],
  ['Ordenador', 1100, 620]
];
const solapan = (a, b) => a.x < b.x + b.w - 0.5 && b.x < a.x + a.w - 0.5 && a.y < b.y + b.h - 0.5 && b.y < a.y + a.h - 0.5;
const resumen = [];
for (const [nombre, W, H] of pantallas) {
  let desbordan = 0, total = 0, minimo = Infinity;
  for (const id of Object.keys(aspectos)) {
    for (const n of R.PIEZAS_POR_CUADRO) {
      total++;
      const cortes = R.cortar(n, aspectos[id]);
      const orden = R.ordenBandeja(n);
      const estrecha = W < 520;
      const d = R.calcularDisposicion(W, H, aspectos[id], cortes, orden,
        { marco: estrecha ? 8 : 12, separacion: estrecha ? 12 : 20, hueco: estrecha ? 8 : 14, minimo: 90 });
      if (d.desborda) desbordan++;
      minimo = Math.min(minimo, d.lado * d.k);
      // Las piezas sueltas no se pisan entre sí ni tapan el tablero, y no se salen por los lados.
      const cajas = cortes.map((c) => ({ x: d.enBandeja[c.indice].x, y: d.enBandeja[c.indice].y,
        w: d.rects[c.indice].w * d.k, h: d.rects[c.indice].h * d.k }));
      cajas.forEach((a, i) => {
        if (a.x < -1 || a.x + a.w > W + 1) error(`${nombre}, ${id}, ${n} piezas: una pieza se sale por un lado`);
        if (solapan(a, d.tablero)) error(`${nombre}, ${id}, ${n} piezas: una pieza suelta tapa el tablero`);
        cajas.forEach((b, j) => { if (j > i && solapan(a, b)) error(`${nombre}, ${id}, ${n} piezas: dos piezas sueltas se pisan`); });
      });
      if (d.lado < 89.5 && W >= 300) error(`${nombre}, ${id}, ${n} piezas: hueco de ${Math.round(d.lado)} px (mínimo 90)`);
    }
  }
  resumen.push(`  ${nombre.padEnd(26)} pieza suelta más pequeña: ${Math.round(minimo)} px · ` +
    (desbordan ? `${desbordan} de ${total} rompecabezas necesitan desplazar la pantalla` : 'todo cabe sin desplazar'));
}

/* Resultado */
console.log(`${datos.cuadros.length} cuadros (${espanoles} de pintores españoles).`);
console.log('Disposición en distintas pantallas:');
console.log(resumen.join('\n'));
if (avisos.length) {
  console.log(`\n${avisos.length} aviso(s):`);
  avisos.forEach((a) => console.log('  · ' + a));
}
if (errores.length) {
  console.log(`\n${errores.length} error(es):`);
  [...new Set(errores)].slice(0, 60).forEach((e) => console.log('  ✗ ' + e));
  process.exit(1);
}
console.log('\nTodo correcto.');
