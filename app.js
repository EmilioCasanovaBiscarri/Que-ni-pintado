/* Que ni pintado — rompecabezas de cuadros */
(function () {
  'use strict';

  var R = window.PintadoRonda;
  var CLAVE_RECIENTES = 'qnp-recientes';
  var CUADROS_RECORDADOS = 15; // unas cinco rondas
  var SEGUNDOS_VER_CUADRO = 4;
  var FELICITACIONES = [
    '¡Que ni pintado!',
    'Ha quedado perfecto',
    '¡Muy bien hecho!',
    '¡Qué bien le ha quedado!',
    'Precioso, ¿verdad?',
    'Ni el propio pintor lo habría hecho mejor'
  ];

  var reducirMovimiento = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  /* Duración de una animación (cero si el sistema pide reducir el movimiento). */
  function ms(n) { return reducirMovimiento ? 0 : n; }
  function esperar(n) { return new Promise(function (r) { setTimeout(r, ms(n)); }); }
  /* Pausa que no es animación (por ejemplo, el tiempo para mirar el cuadro). */
  function pausa(n) { return new Promise(function (r) { setTimeout(r, n); }); }

  /* ---------- Almacenamiento: solo qué cuadros han salido hace poco ---------- */
  function leer(clave, porDefecto) {
    try {
      var v = localStorage.getItem(clave);
      return v ? JSON.parse(v) : porDefecto;
    } catch (e) { return porDefecto; }
  }
  function guardar(clave, valor) {
    try { localStorage.setItem(clave, JSON.stringify(valor)); } catch (e) { /* sin almacenamiento */ }
  }

  var $ = function (id) { return document.getElementById(id); };
  var mesa = $('mesa');

  /* ---------- Pantallas ---------- */
  var pantallaActual = $('pantalla-inicio');

  /* Cambia de pantalla con un fundido. «alMostrar» se ejecuta en cuanto la nueva pantalla
     ocupa su sitio (antes de que aparezca), para poder medirla. */
  function mostrarPantalla(id, foco, alMostrar) {
    var siguiente = $(id);
    if (siguiente === pantallaActual) {
      if (alMostrar) alMostrar();
      return Promise.resolve();
    }
    var anterior = pantallaActual;
    pantallaActual = siguiente;
    anterior.classList.add('saliendo');
    return esperar(400).then(function () {
      anterior.hidden = true;
      anterior.classList.remove('saliendo');
      siguiente.classList.add('entrando');
      siguiente.hidden = false;
      window.scrollTo(0, 0);
      if (alMostrar) alMostrar();
      void siguiente.offsetWidth; // para que se aplique la transición de entrada
      siguiente.classList.remove('entrando');
      var f = foco ? $(foco) : siguiente.querySelector('[tabindex="-1"]');
      if (f) f.focus({ preventScroll: true });
    });
  }

  function avisar(texto) {
    var a = $('aviso');
    a.textContent = '';
    setTimeout(function () { a.textContent = texto; }, 60);
  }

  /* ---------- Datos e imágenes ---------- */
  var cuadros = [];

  function cargarDatos() {
    return fetch('data/cuadros.json')
      .then(function (r) { if (!r.ok) throw new Error(r.status); return r.json(); })
      .then(function (d) {
        if (!d || !Array.isArray(d.cuadros)) throw new Error('formato');
        cuadros = d.cuadros.filter(function (c) { return c && c.id && c.archivo && c.titulo && c.autor; });
        if (cuadros.length < 3) throw new Error('pocos cuadros');
      });
  }

  var imagenes = {};
  function cargarImagen(src) {
    if (!imagenes[src]) {
      imagenes[src] = new Promise(function (resolver, rechazar) {
        var img = new Image();
        img.onload = function () { resolver(img); };
        img.onerror = function () { delete imagenes[src]; rechazar(new Error('No se pudo cargar ' + src)); };
        img.src = src;
      });
    }
    return imagenes[src];
  }

  /* ---------- Ronda ---------- */
  var ronda = [];
  var indiceRonda = 0;
  var felicitacionesUsadas = [];
  var bloqueado = true; // mientras cambia de pantalla o se completa un cuadro

  function nuevaRonda() {
    var recientes = leer(CLAVE_RECIENTES, []);
    if (!Array.isArray(recientes)) recientes = [];
    ronda = R.elegirCuadros(cuadros, recientes, R.PIEZAS_POR_CUADRO.length);
    var ids = ronda.map(function (c) { return c.id; });
    guardar(CLAVE_RECIENTES, recientes
      .filter(function (id) { return ids.indexOf(id) === -1; })
      .concat(ids)
      .slice(-CUADROS_RECORDADOS));
    ronda.forEach(function (c) { cargarImagen(c.archivo).catch(function () {}); });
    indiceRonda = 0;
    empezarCuadro();
  }

  /* Si una imagen no carga (sin conexión y sin copia guardada), se cambia por otro cuadro. */
  function sustituto(cuadro) {
    var usados = ronda.map(function (c) { return c.id; });
    var libres = cuadros.filter(function (c) { return usados.indexOf(c.id) === -1; });
    return libres.length ? libres[Math.floor(Math.random() * libres.length)] : null;
  }

  function empezarCuadro(intentos) {
    intentos = intentos || 0;
    bloqueado = true;
    var cuadro = ronda[indiceRonda];
    cargarImagen(cuadro.archivo).then(function (img) {
      prepararCuadro(cuadro, img);
      return mostrarPantalla('pantalla-juego', 'progreso', function () { disponer(); });
    }).then(function () {
      bloqueado = false;
    }).catch(function () {
      var otro = intentos < 5 ? sustituto(cuadro) : null;
      if (otro) {
        ronda[indiceRonda] = otro;
        empezarCuadro(intentos + 1);
      } else {
        $('aviso-carga').textContent = 'No se han podido cargar los cuadros. Compruebe la conexión y vuelva a intentarlo.';
        mostrarPantalla('pantalla-inicio');
      }
    });
  }

  /* ---------- El rompecabezas ---------- */
  var estado = null;
  var arrastre = null;
  var viendo = false;

  function tr(x, y, s) { return 'translate(' + x + 'px,' + y + 'px) scale(' + s + ')'; }

  function transicion(el, duracion) {
    var d = ms(duracion);
    el.style.transition = d > 0
      ? 'transform ' + d + 'ms cubic-bezier(.4,0,.2,1), box-shadow 400ms ease, border-radius 700ms ease'
      : 'box-shadow 400ms ease, border-radius 700ms ease';
  }

  function prepararCuadro(cuadro, img) {
    // Limpiar el anterior
    if (estado) {
      estado.piezas.forEach(function (p) { p.el.remove(); });
      estado.huecos.forEach(function (h) { h.remove(); });
    }
    arrastre = null;
    viendo = false;
    mesa.classList.remove('completo', 'con-elegida');
    mesa.classList.add('preparando');
    $('vista').classList.remove('visible');
    $('btn-ver').disabled = false;
    $('btn-ayuda').disabled = false;
    $('progreso').textContent = 'Cuadro ' + (indiceRonda + 1) + ' de ' + ronda.length;

    var n = R.PIEZAS_POR_CUADRO[indiceRonda] || 6;
    var aspecto = img.naturalWidth / img.naturalHeight;
    var cortes = R.cortar(n, aspecto);
    var orden = R.ordenBandeja(n);
    estado = { cuadro: cuadro, aspecto: aspecto, cortes: cortes, orden: orden, piezas: [], huecos: [],
               elegida: null, disp: null, colocadas: 0 };

    $('guia').src = cuadro.archivo;
    $('vista').src = cuadro.archivo;
    $('vista').alt = cuadro.titulo;

    var fondo = 'url("' + cuadro.archivo.replace(/"/g, '%22') + '")';
    cortes.forEach(function (c) {
      var h = document.createElement('button');
      h.type = 'button';
      h.className = 'hueco';
      h.setAttribute('aria-label', 'Hueco ' + (c.indice + 1) + ' de ' + n);
      h.addEventListener('click', function () { alTocarHueco(c.indice); });
      $('lienzo').appendChild(h);
      estado.huecos.push(h);
    });

    orden.forEach(function (indice, i) {
      var el = document.createElement('button');
      el.type = 'button';
      el.className = 'pieza';
      el.setAttribute('aria-label', 'Pieza ' + (i + 1) + ' de ' + n);
      el.setAttribute('aria-pressed', 'false');
      el.style.backgroundImage = fondo;
      var p = { indice: indice, el: el, colocada: false, ocupada: false };
      el.addEventListener('pointerdown', function (e) { alPulsar(e, p); });
      el.addEventListener('pointermove', function (e) { alMover(e, p); });
      el.addEventListener('pointerup', function (e) { alSoltar(e, p, false); });
      el.addEventListener('pointercancel', function (e) { alSoltar(e, p, true); });
      el.addEventListener('lostpointercapture', function (e) { alSoltar(e, p, true); });
      // Teclado (Intro o espacio): el «click» llega sin puntero (detail = 0).
      el.addEventListener('click', function (e) { if (e.detail === 0) alternarSeleccion(p); });
      mesa.appendChild(el);
      estado.piezas[indice] = p;
    });
  }

  /* Mide la mesa y calcula la disposición. */
  function medirMesa() {
    mesa.style.minHeight = '';
    var W = mesa.clientWidth;
    var H = Math.max(mesa.clientHeight, 200);
    var estrecha = W < 520;
    return R.calcularDisposicion(W, H, estado.aspecto, estado.cortes, estado.orden, {
      marco: estrecha ? 8 : 12,
      separacion: estrecha ? 12 : 20,
      hueco: estrecha ? 8 : 14,
      minimo: 90
    });
  }

  /* Coloca tablero, huecos y piezas. Se repite al girar la pantalla. */
  function disponer() {
    if (!estado) return;
    if (arrastre) cancelarArrastre();
    var pantalla = $('pantalla-juego');
    pantalla.classList.remove('compacta', 'desborda');
    var d = medirMesa();
    if (d.desborda) {
      // Sin la línea de instrucción quizá quepa.
      pantalla.classList.add('compacta');
      d = medirMesa();
    }
    if (d.desborda) {
      pantalla.classList.add('desborda');
      mesa.style.minHeight = d.alto + 'px';
    }
    estado.disp = d;

    var t = $('tablero').style;
    t.left = d.tablero.x + 'px'; t.top = d.tablero.y + 'px';
    t.width = d.tablero.w + 'px'; t.height = d.tablero.h + 'px';
    var l = $('lienzo').style;
    l.left = d.marco + 'px'; l.top = d.marco + 'px';
    l.width = d.lienzo.w + 'px'; l.height = d.lienzo.h + 'px';
    var v = $('vista').style;
    v.left = d.lienzo.x + 'px'; v.top = d.lienzo.y + 'px';
    v.width = d.lienzo.w + 'px'; v.height = d.lienzo.h + 'px';

    var tamFondo = d.lienzo.w + 'px ' + d.lienzo.h + 'px';
    estado.cortes.forEach(function (c) {
      var r = d.rects[c.indice];
      var h = estado.huecos[c.indice].style;
      h.left = r.x + 'px'; h.top = r.y + 'px'; h.width = r.w + 'px'; h.height = r.h + 'px';

      var p = estado.piezas[c.indice];
      var s = p.el.style;
      s.width = r.w + 'px'; s.height = r.h + 'px';
      s.backgroundSize = tamFondo;
      s.backgroundPosition = (-r.x) + 'px ' + (-r.y) + 'px';
      p.el.classList.remove('volando');
      transicion(p.el, 0);
      var pos = posicion(p);
      s.transform = tr(pos.x, pos.y, pos.s);
    });
    void mesa.offsetWidth;
    mesa.classList.remove('preparando');
  }

  function posicion(p) {
    var d = estado.disp;
    if (p.colocada) {
      var r = d.rects[p.indice];
      return { x: d.lienzo.x + r.x, y: d.lienzo.y + r.y, s: 1 };
    }
    var b = d.enBandeja[p.indice];
    return { x: b.x, y: b.y, s: d.k };
  }

  function moverA(p, pos, duracion) {
    transicion(p.el, duracion);
    p.el.style.transform = tr(pos.x, pos.y, pos.s);
  }

  /* --- Selección (tocar una pieza y después su hueco) --- */
  function alternarSeleccion(p) {
    if (bloqueado || p.colocada || p.ocupada) return;
    if (estado.elegida === p) { soltarSeleccion(); return; }
    soltarSeleccion();
    estado.elegida = p;
    p.el.classList.add('elegida');
    p.el.setAttribute('aria-pressed', 'true');
    mesa.classList.add('con-elegida');
    avisar('Pieza elegida. Ahora toque su hueco en el cuadro.');
  }

  function soltarSeleccion() {
    if (!estado || !estado.elegida) return;
    estado.elegida.el.classList.remove('elegida');
    estado.elegida.el.setAttribute('aria-pressed', 'false');
    estado.elegida = null;
    mesa.classList.remove('con-elegida');
  }

  function alTocarHueco(indice) {
    if (bloqueado || !estado) return;
    var p = estado.elegida;
    if (!p) { invitar(); return; }
    if (p.ocupada) return;
    if (p.indice === indice) {
      soltarSeleccion();
      colocar(p, 650);
    } else {
      probarYVolver(p, indice);
    }
  }

  /* Se ha tocado un hueco sin elegir pieza: las piezas sueltas se iluminan un momento. */
  function invitar() {
    estado.piezas.forEach(function (p) { if (!p.colocada) p.el.classList.add('elegida'); });
    avisar('Primero toque una pieza.');
    pausa(900).then(function () {
      estado.piezas.forEach(function (p) { if (p !== estado.elegida) p.el.classList.remove('elegida'); });
    });
  }

  /* La pieza no va en ese hueco: se acerca, y vuelve despacio a su sitio. Sin mensajes. */
  function probarYVolver(p, indice) {
    var d = estado.disp;
    var rh = d.rects[indice], rp = d.rects[p.indice];
    p.ocupada = true;
    p.el.classList.add('volando');
    moverA(p, {
      x: d.lienzo.x + rh.x + (rh.w - rp.w) / 2,
      y: d.lienzo.y + rh.y + (rh.h - rp.h) / 2,
      s: 1
    }, 450);
    esperar(650).then(function () {
      if (p.colocada) return;
      moverA(p, posicion(p), 850);
      return esperar(850);
    }).then(function () {
      p.ocupada = false;
      p.el.classList.remove('volando');
    });
  }

  /* --- Arrastrar --- */
  function alPulsar(e, p) {
    if (bloqueado || p.colocada || p.ocupada || arrastre) return;
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    e.preventDefault();
    try { p.el.setPointerCapture(e.pointerId); } catch (err) { /* sin captura */ }
    arrastre = { p: p, id: e.pointerId, x0: e.clientX, y0: e.clientY,
                 rm: mesa.getBoundingClientRect(), activo: false, x: 0, y: 0 };
  }

  function alMover(e, p) {
    var a = arrastre;
    if (!a || a.p !== p || e.pointerId !== a.id) return;
    var dx = e.clientX - a.x0, dy = e.clientY - a.y0;
    if (!a.activo) {
      if (dx * dx + dy * dy < 100) return; // menos de 10 px: todavía es un toque
      a.activo = true;
      soltarSeleccion();
      var pos = posicion(p);
      // Punto de la pieza que queda bajo el dedo (la pieza crece a su tamaño real).
      a.ox = (a.x0 - a.rm.left - pos.x) / pos.s;
      a.oy = (a.y0 - a.rm.top - pos.y) / pos.s;
      p.el.classList.add('arrastrando');
      transicion(p.el, 0);
    }
    a.x = e.clientX - a.rm.left - a.ox;
    a.y = e.clientY - a.rm.top - a.oy;
    p.el.style.transform = tr(a.x, a.y, 1);
  }

  function alSoltar(e, p, cancelado) {
    var a = arrastre;
    if (!a || a.p !== p || e.pointerId !== a.id) return;
    arrastre = null;
    if (!a.activo) {
      if (!cancelado) alternarSeleccion(p);
      return;
    }
    p.el.classList.remove('arrastrando');
    var d = estado.disp, r = d.rects[p.indice];
    var cx = a.x + r.w / 2, cy = a.y + r.h / 2;
    var hx = d.lienzo.x + r.x + r.w / 2, hy = d.lienzo.y + r.y + r.h / 2;
    // Tolerante: basta con que el centro de la pieza caiga en su hueco (o muy cerca).
    if (!cancelado && Math.abs(cx - hx) <= r.w * 0.6 && Math.abs(cy - hy) <= r.h * 0.6) {
      colocar(p, 350);
    } else {
      moverA(p, posicion(p), 850);
    }
  }

  function cancelarArrastre() {
    var a = arrastre;
    arrastre = null;
    if (a && a.activo) a.p.el.classList.remove('arrastrando');
  }

  /* --- Encajar --- */
  function colocar(p, duracion) {
    p.colocada = true;
    p.ocupada = false;
    if (estado.elegida === p) soltarSeleccion();
    p.el.classList.remove('elegida');
    p.el.classList.add('colocada');
    p.el.disabled = true;
    p.el.setAttribute('aria-label', 'Pieza colocada');
    estado.huecos[p.indice].disabled = true;
    moverA(p, posicion(p), duracion);
    estado.colocadas++;
    var quedan = estado.piezas.length - estado.colocadas;
    if (quedan > 0) {
      avisar(quedan === 1 ? 'Pieza colocada. Queda una.' : 'Pieza colocada. Quedan ' + quedan + '.');
    } else {
      bloqueado = true;
      esperar(duracion + 200).then(completar);
    }
  }

  /* --- Botones de ayuda --- */
  function verCuadro() {
    if (bloqueado || viendo || !estado) return;
    viendo = true;
    $('btn-ver').disabled = true;
    var vista = $('vista');
    vista.classList.add('visible');
    avisar('Este es el cuadro completo.');
    pausa(SEGUNDOS_VER_CUADRO * 1000 + ms(700)).then(function () {
      vista.classList.remove('visible');
      return esperar(700);
    }).then(function () {
      viendo = false;
      if (estado && estado.colocadas < estado.piezas.length) $('btn-ver').disabled = false;
    });
  }

  function ayudar() {
    if (bloqueado || !estado) return;
    var libres = estado.piezas.filter(function (p) {
      return !p.colocada && !p.ocupada && !(arrastre && arrastre.p === p);
    });
    if (!libres.length) return;
    var p = estado.elegida && libres.indexOf(estado.elegida) !== -1
      ? estado.elegida
      : libres[Math.floor(Math.random() * libres.length)];
    soltarSeleccion();
    p.el.classList.add('volando');
    colocar(p, 900);
    esperar(900).then(function () { p.el.classList.remove('volando'); });
  }

  /* --- Cuadro completo --- */
  function completar() {
    soltarSeleccion();
    mesa.classList.add('completo');
    $('btn-ver').disabled = true;
    $('btn-ayuda').disabled = true;
    $('vista').classList.remove('visible');
    avisar('¡Cuadro completo!');
    pausa(1600).then(mostrarObra);
  }

  /* La primera de cada ronda es el nombre del juego; las demás, al azar y sin repetir. */
  function elegirFelicitacion() {
    if (indiceRonda === 0) felicitacionesUsadas = [];
    var libres = [];
    FELICITACIONES.forEach(function (f, i) { if (i > 0 && felicitacionesUsadas.indexOf(i) === -1) libres.push(i); });
    var i = indiceRonda === 0 || !libres.length ? 0 : libres[Math.floor(Math.random() * libres.length)];
    felicitacionesUsadas.push(i);
    return FELICITACIONES[i];
  }

  function mostrarObra() {
    var c = ronda[indiceRonda];
    var ultimo = indiceRonda === ronda.length - 1;
    $('progreso-obra').textContent = 'Cuadro ' + (indiceRonda + 1) + ' de ' + ronda.length;
    $('felicitacion').textContent = elegirFelicitacion();
    var img = $('obra-img');
    img.src = c.archivo;
    img.alt = c.titulo + ', de ' + c.autor;
    $('obra-titulo').textContent = c.titulo;
    $('obra-autor').textContent = c.autor + (c.anio ? ' · ' + c.anio : '');
    $('obra-frase').textContent = c.frase || '';
    $('btn-siguiente').textContent = ultimo ? 'Continuar' : 'Siguiente cuadro';
    mostrarPantalla('pantalla-obra', 'felicitacion').then(function () { bloqueado = false; });
  }

  function siguiente() {
    if (pantallaActual !== $('pantalla-obra')) return;
    if (indiceRonda < ronda.length - 1) {
      indiceRonda++;
      empezarCuadro();
    } else {
      mostrarFinal();
    }
  }

  function mostrarFinal() {
    var lista = $('resumen');
    lista.innerHTML = '';
    ronda.forEach(function (c) {
      var li = document.createElement('li');
      var marco = document.createElement('div');
      marco.className = 'mini-marco';
      var img = document.createElement('img');
      img.src = c.archivo;
      img.alt = '';
      marco.appendChild(img);
      var nombre = document.createElement('span');
      nombre.textContent = c.titulo;
      li.appendChild(marco);
      li.appendChild(nombre);
      lista.appendChild(li);
    });
    mostrarPantalla('pantalla-final', 'titulo-final');
  }

  function volverAlInicio() {
    bloqueado = true;
    cancelarArrastre();
    mostrarPantalla('pantalla-inicio', 'titulo-app');
  }

  /* ---------- Eventos ---------- */
  $('btn-jugar').addEventListener('click', nuevaRonda);
  $('btn-salir').addEventListener('click', volverAlInicio);
  $('btn-ver').addEventListener('click', verCuadro);
  $('btn-ayuda').addEventListener('click', ayudar);
  $('btn-siguiente').addEventListener('click', siguiente);
  $('btn-otra').addEventListener('click', nuevaRonda);
  $('btn-volver').addEventListener('click', volverAlInicio);
  mesa.addEventListener('contextmenu', function (e) { e.preventDefault(); });

  var pendiente = false;
  function alCambiarTamano() {
    if (pendiente) return;
    pendiente = true;
    requestAnimationFrame(function () {
      pendiente = false;
      if (pantallaActual === $('pantalla-juego') && estado) disponer();
    });
  }
  window.addEventListener('resize', alCambiarTamano);
  window.addEventListener('orientationchange', function () { setTimeout(alCambiarTamano, 250); });

  /* ---------- Arranque ---------- */
  $('aviso-carga').textContent = 'Preparando los cuadros…';
  cargarDatos().then(function () {
    $('aviso-carga').textContent = '';
    $('btn-jugar').disabled = false;
  }).catch(function () {
    $('aviso-carga').textContent = 'No se han podido cargar los cuadros. Compruebe la conexión y vuelva a abrir el juego.';
  });

  if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost' || location.hostname === '127.0.0.1')) {
    window.addEventListener('load', function () {
      navigator.serviceWorker.register('sw.js').catch(function () { /* sin modo sin conexión */ });
    });
  }
})();
