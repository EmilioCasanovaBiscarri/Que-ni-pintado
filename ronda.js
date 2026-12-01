/* Que ni pintado — lógica sin pantalla: elegir los cuadros de la ronda, cortar las piezas
   y calcular dónde va cada cosa. Funciona en el navegador (window.PintadoRonda) y en Node
   (para herramientas/comprobar.js). */
(function (raiz, fabrica) {
  var api = fabrica();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else raiz.PintadoRonda = api;
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  /* Número de piezas de cada rompecabezas de la ronda: dificultad creciente. */
  var PIEZAS_POR_CUADRO = [4, 5, 6];

  function barajar(lista, azar) {
    azar = azar || Math.random;
    var a = lista.slice();
    for (var i = a.length - 1; i > 0; i--) {
      var j = Math.floor(azar() * (i + 1));
      var t = a[i]; a[i] = a[j]; a[j] = t;
    }
    return a;
  }

  /* Elige n cuadros al azar, evitando los vistos hace poco.
     «recientes» va del más antiguo al más nuevo; si no hay bastantes cuadros sin ver,
     se completan con los vistos hace más tiempo. */
  function elegirCuadros(cuadros, recientes, n, azar) {
    n = n || PIEZAS_POR_CUADRO.length;
    recientes = Array.isArray(recientes) ? recientes : [];
    var nuevos = barajar(cuadros.filter(function (c) { return recientes.indexOf(c.id) === -1; }), azar);
    var elegidos = nuevos.slice(0, n);
    for (var i = 0; elegidos.length < n && i < recientes.length; i++) {
      var viejo = cuadros.filter(function (c) { return c.id === recientes[i]; })[0];
      if (viejo && elegidos.indexOf(viejo) === -1) elegidos.push(viejo);
    }
    return elegidos;
  }

  /* Cómo se corta el cuadro. Devuelve piezas en coordenadas relativas (de 0 a 1),
     numeradas en orden de lectura.
     4 piezas: 2×2.
     5 piezas: una fila de 2 y otra de 3 (en los cuadros verticales, una columna de 2 y otra
               de 3, para que las piezas no salgan demasiado estrechas).
     6 piezas: 3 columnas × 2 filas en los horizontales, 2 × 3 en los verticales. */
  function cortar(n, aspecto, azar) {
    azar = azar || Math.random;
    var grupos, enColumnas = false;
    if (n === 4) grupos = [2, 2];
    else if (n === 5) { grupos = azar() < 0.5 ? [2, 3] : [3, 2]; enColumnas = aspecto < 1; }
    else if (n === 6) grupos = aspecto >= 1 ? [3, 3] : [2, 2, 2];
    else throw new Error('Número de piezas no previsto: ' + n);

    var piezas = [];
    grupos.forEach(function (partes, g) {
      for (var c = 0; c < partes; c++) {
        var a = g / grupos.length, b = c / partes, ta = 1 / grupos.length, tb = 1 / partes;
        piezas.push(enColumnas
          ? { x: a, y: b, w: ta, h: tb }
          : { x: b, y: a, w: tb, h: ta });
      }
    });
    // Orden de lectura: de arriba abajo y de izquierda a derecha.
    piezas.sort(function (p, q) { return (p.y - q.y) || (p.x - q.x); });
    piezas.forEach(function (p, i) { p.indice = i; });
    return piezas;
  }

  /* Orden desordenado de las piezas en la bandeja (nunca el orden correcto). */
  function ordenBandeja(n, azar) {
    var base = [];
    for (var i = 0; i < n; i++) base.push(i);
    if (n < 2) return base;
    var orden;
    do { orden = barajar(base, azar); } while (orden.every(function (v, i) { return v === i; }));
    return orden;
  }

  /* Rectángulo en píxeles de una pieza dentro de un lienzo de bw × bh.
     Se redondean los bordes, no los tamaños, para que las piezas encajen sin rendijas. */
  function rectPx(p, bw, bh) {
    var x0 = Math.round(p.x * bw), x1 = Math.round((p.x + p.w) * bw);
    var y0 = Math.round(p.y * bh), y1 = Math.round((p.y + p.h) * bh);
    return { x: x0, y: y0, w: x1 - x0, h: y1 - y0 };
  }

  /* Coloca rectángulos en filas (de izquierda a derecha, saltando de fila cuando no caben),
     cada fila centrada. Devuelve el ancho y alto del bloque y la posición de cada uno. */
  function empaquetar(tamanos, anchoMax, hueco) {
    var filas = [], fila = null;
    tamanos.forEach(function (t, i) {
      if (!fila || fila.ancho + hueco + t.w > anchoMax) {
        fila = { items: [], ancho: -hueco, alto: 0 };
        filas.push(fila);
      }
      fila.items.push(i);
      fila.ancho += hueco + t.w;
      fila.alto = Math.max(fila.alto, t.h);
    });
    var ancho = 0, alto = -hueco;
    filas.forEach(function (f) { ancho = Math.max(ancho, f.ancho); alto += hueco + f.alto; });
    var pos = [], y = 0;
    filas.forEach(function (f) {
      var x = (ancho - f.ancho) / 2;
      f.items.forEach(function (i) {
        pos[i] = { x: x, y: y + (f.alto - tamanos[i].h) / 2 };
        x += tamanos[i].w + hueco;
      });
      y += f.alto + hueco;
    });
    return { ancho: Math.max(0, ancho), alto: Math.max(0, alto), pos: pos, filas: filas.length };
  }

  /* Calcula la disposición de la mesa (W × H px): el tablero lo más grande posible y todas
     las piezas sueltas a la vista, sin que ninguna mida menos de «minimo» px de lado.
     Las piezas sueltas se colocan a la derecha del tablero y, las que no quepan, debajo
     (con cero a la derecha es «tablero arriba, piezas abajo»; con todas, «una al lado de otra»).
     Las piezas sueltas pueden mostrarse algo más pequeñas que su hueco (escala k).
     Si nada cabe, devuelve una disposición más alta que H y la página hará scroll. */
  function calcularDisposicion(W, H, aspecto, piezas, orden, op) {
    op = op || {};
    var m = op.marco != null ? op.marco : 10;            // grosor del marco del tablero
    var g = op.separacion != null ? op.separacion : 16;  // entre el tablero y las piezas sueltas
    var hueco = op.hueco != null ? op.hueco : 10;        // entre piezas sueltas
    var minimo = op.minimo != null ? op.minimo : 90;

    function medir(bw) {
      var bh = bw / aspecto;
      var rects = piezas.map(function (p) { return rectPx(p, bw, bh); });
      var lado = Infinity;
      rects.forEach(function (r) { lado = Math.min(lado, r.w, r.h); });
      return { bw: bw, bh: bh, rects: rects, lado: lado };
    }

    /* Prueba a poner «nLado» piezas a la derecha del tablero y el resto debajo. */
    function probar(med, k, nLado, altoMax) {
      var tam = orden.map(function (i) { return { w: med.rects[i].w * k, h: med.rects[i].h * k }; });
      var ex = { w: med.bw + 2 * m, h: med.bh + 2 * m };
      var lado = null, abajo = null;
      if (nLado > 0) {
        var anchoLado = W - ex.w - g;
        if (anchoLado <= 0) return null;
        lado = empaquetar(tam.slice(0, nLado), anchoLado, hueco);
        if (lado.ancho > anchoLado + 0.5 || lado.alto > Math.max(ex.h, nLado === tam.length ? altoMax : ex.h) + 0.5) return null;
      }
      if (nLado < tam.length) {
        abajo = empaquetar(tam.slice(nLado), W, hueco);
        if (abajo.ancho > W + 0.5) return null;
      }
      var arriba = Math.max(ex.h, lado ? lado.alto : 0);
      var alto = arriba + (abajo ? g + abajo.alto : 0);
      if (alto > altoMax + 0.5) return null;
      return { ex: ex, lado: lado, abajo: abajo, nLado: nLado, arriba: arriba, alto: alto };
    }

    function montar(med, k, r, altoMesa) {
      var d = { bw: med.bw, bh: med.bh, k: k, marco: m, rects: med.rects, lado: med.lado,
                modo: r.nLado === 0 ? 'apilado' : (r.abajo ? 'ele' : 'lado') };
      var y0 = Math.max(0, (altoMesa - r.alto) / 2);
      var anchoArriba = r.ex.w + (r.lado ? g + r.lado.ancho : 0);
      var x0 = (W - anchoArriba) / 2;
      var bx = x0, by = y0 + (r.arriba - r.ex.h) / 2;
      d.tablero = { x: Math.round(bx), y: Math.round(by), w: Math.round(r.ex.w), h: Math.round(r.ex.h) };
      d.lienzo = { x: d.tablero.x + m, y: d.tablero.y + m, w: Math.round(med.bw), h: Math.round(med.bh) };
      d.enBandeja = [];
      orden.forEach(function (indice, i) {
        var x, y;
        if (i < r.nLado) {
          x = x0 + r.ex.w + g + r.lado.pos[i].x;
          y = y0 + (r.arriba - r.lado.alto) / 2 + r.lado.pos[i].y;
        } else {
          var j = i - r.nLado;
          x = (W - r.abajo.ancho) / 2 + r.abajo.pos[j].x;
          y = y0 + r.arriba + g + r.abajo.pos[j].y;
        }
        d.enBandeja[indice] = { x: Math.round(x), y: Math.round(y) };
      });
      d.alto = Math.max(altoMesa, Math.ceil(y0 + r.alto - 0.5));
      d.desborda = d.alto > altoMesa;
      return d;
    }

    var mejor = null;
    var maxBw = Math.floor(Math.min(W - 2 * m, (H - 2 * m) * aspecto));
    for (var nLado = 0; nLado <= orden.length; nLado++) {
      for (var k = 1; k >= 0.5; k -= 0.05) {
        for (var bw = maxBw; bw >= 40; bw -= 2) {
          var med = medir(bw);
          if (med.lado < minimo || med.lado * k < minimo) break; // a partir de aquí, aún más pequeñas
          var r = probar(med, k, nLado, H);
          if (!r) continue;
          // Se premia un tablero grande y piezas sueltas de su tamaño real.
          var puntos = bw * med.bh * (0.5 + 0.5 * k);
          if (!mejor || puntos > mejor.puntos + 1) mejor = { puntos: puntos, med: med, k: k, r: r };
          break;
        }
      }
    }
    if (mejor) return montar(mejor.med, mejor.k, mejor.r, H);

    /* Pantalla demasiado pequeña: la mesa crece hacia abajo. Se busca el tablero más pequeño
       que respeta el mínimo (o el más ancho posible) y la disposición menos alta. */
    var bwMax = Math.max(40, Math.floor(W - 2 * m));
    var bwMin = bwMax;
    for (var b = 40; b <= bwMax; b += 2) { if (medir(b).lado >= minimo) { bwMin = b; break; } }
    var med2 = medir(bwMin);
    var kMin = Math.min(1, minimo / med2.lado);
    var opcion = null;
    for (var n2 = 0; n2 <= orden.length; n2++) {
      var r2 = probar(med2, Math.max(kMin, 0.5), n2, Infinity);
      if (r2 && (!opcion || r2.alto < opcion.r.alto)) opcion = { r: r2, k: Math.max(kMin, 0.5) };
    }
    return montar(med2, opcion.k, opcion.r, H);
  }

  return {
    PIEZAS_POR_CUADRO: PIEZAS_POR_CUADRO,
    barajar: barajar,
    elegirCuadros: elegirCuadros,
    cortar: cortar,
    ordenBandeja: ordenBandeja,
    rectPx: rectPx,
    empaquetar: empaquetar,
    calcularDisposicion: calcularDisposicion
  };
});
