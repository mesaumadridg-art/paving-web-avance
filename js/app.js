/* PAVING · lógica del sitio
   1. Aparición al desplazar
   2. Visor del modelo digital del terreno
   3. Formulario de contacto (POST a enviar.php)
   4. Progreso de lectura y aparición escalonada
   El calculador AASHTO vive en js/paquete.js (modelo 3D).
*/

const $ = id => document.getElementById(id);

/* ---------------------------------------------------- 1. revelado */
const io = new IntersectionObserver((entradas) => {
  entradas.forEach(e => {
    if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target); }
  });
}, { threshold: .14, rootMargin: '0px 0px -60px 0px' });
document.querySelectorAll('.rv').forEach(el => io.observe(el));

/* ---------------------------------------------------- 3. visores */
const icoPlay = '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M8 5v14l11-7z"/></svg>';
const icoPausa = '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M6 5h4v14H6zM14 5h4v14h-4z"/></svg>';

document.querySelectorAll('.visor').forEach(visor => {
  const video  = visor.querySelector('video');
  const play   = visor.querySelector('.visor-play');
  const fill   = visor.querySelector('.visor-fill');
  const track  = visor.querySelector('.visor-track');
  const tiempo = visor.querySelector('.visor-tiempo');
  if (!video || !play) return;

  const pintar = () => {
    const t = video.currentTime || 0;
    const d = video.duration || 0;
    const mm = s => String(Math.floor(s / 60)).padStart(2, '0');
    const ss = s => String(Math.floor(s % 60)).padStart(2, '0');
    if (tiempo) tiempo.textContent = `${mm(t)}:${ss(t)} / ${mm(d)}:${ss(d)}`;
    if (fill) fill.style.width = d ? (t / d * 100) + '%' : '0%';
  };

  const icono = pausado => { play.innerHTML = pausado ? icoPlay : icoPausa; };

  play.addEventListener('click', () => {
    if (video.paused) video.play().catch(() => {});
    else video.pause();
  });
  video.addEventListener('timeupdate', pintar);
  video.addEventListener('loadedmetadata', pintar);
  video.addEventListener('play', () => icono(false));
  video.addEventListener('pause', () => icono(true));
  video.addEventListener('ended', () => icono(true));

  if (track) {
    const buscar = e => {
      const r = track.getBoundingClientRect();
      const x = (e.touches ? e.touches[0].clientX : e.clientX) - r.left;
      const p = Math.min(1, Math.max(0, x / r.width));
      if (video.duration) video.currentTime = p * video.duration;
      pintar();
    };
    let arrastrando = false;
    track.addEventListener('pointerdown', e => { arrastrando = true; buscar(e); });
    window.addEventListener('pointermove', e => { if (arrastrando) buscar(e); });
    window.addEventListener('pointerup', () => { arrastrando = false; });
  }

  /* carga en cuanto el visor asoma, para que el póster y el primer fotograma estén listos */
  const ioCarga = new IntersectionObserver(es => {
    es.forEach(e => {
      if (e.isIntersecting) {
        video.preload = 'auto';
        if (video.readyState === 0) video.load();
        ioCarga.unobserve(video);
      }
    });
  }, { rootMargin: '260px 0px' });
  ioCarga.observe(video);

  /* reproducción silenciosa cuando al menos una parte se ve: un visor alto nunca llega al 45 % */
  const ioAuto = new IntersectionObserver(es => {
    es.forEach(e => {
      if (e.isIntersecting && e.intersectionRatio > .18) video.play().catch(() => {});
      else if (!video.paused) video.pause();
    });
  }, { threshold: [0, .18, .35, .6] });
  ioAuto.observe(video);
});

/* ---------------------------------------------------- 4. formulario */
const form = $('form');
if (form) {
  const nota = $('nota');
  const boton = $('enviar');
  const rotulo = boton ? boton.textContent : '';
  const avisar = (texto, ok) => {
    if (!nota) return;
    nota.textContent = texto;
    nota.style.color = ok ? '#FBB03B' : '#E4574C';
  };

  /* Si el navegador no ejecutó JS, el POST vuelve aquí con ?enviado=1 */
  const qs = new URLSearchParams(location.search);
  if (qs.get('enviado')) avisar('Recibido. Le respondemos al correo que dejó.', true);
  else if (qs.get('error')) avisar(qs.get('error'), false);

  form.addEventListener('submit', async e => {
    e.preventDefault();

    if (!form.checkValidity()) { form.reportValidity(); return; }

    if (boton) { boton.disabled = true; boton.textContent = 'Enviando…'; }
    avisar('', true);

    try {
      const r = await fetch(form.action, {
        method: 'POST',
        body: new FormData(form),
        headers: { 'Accept': 'application/json' }
      });
      const d = await r.json();
      avisar(d.mensaje || (d.ok ? 'Recibido.' : 'No se pudo enviar.'), !!d.ok);
      if (d.ok) form.reset();
    } catch (err) {
      avisar('No pudimos conectar. Escríbanos a contacto@pavinghn.com.', false);
    } finally {
      if (boton) { boton.disabled = false; boton.textContent = rotulo; }
    }
  });
}

/* ---------------------------------------------------- menú móvil */
document.querySelector('.burger').addEventListener('click', () => {
  const n = document.querySelector('.nav-links');
  const abierto = n.style.display === 'flex';
  n.style.display = abierto ? 'none' : 'flex';
  n.style.position = 'absolute'; n.style.top = '66px'; n.style.left = '0'; n.style.right = '0';
  n.style.flexDirection = 'column'; n.style.background = '#F4F6F7';
  n.style.padding = '18px 24px'; n.style.gap = '14px';
  n.style.borderBottom = '1px solid rgba(16,28,44,.12)';
});

/* ---------------------------------------------------- 5. relato con scroll */
(function () {
  const pasos = [...document.querySelectorAll('.paso')];
  if (!pasos.length) return;
  const imgs = [0, 1, 2].map(i => document.getElementById('sc-img-' + i));
  const tag = document.getElementById('sc-tag');
  const etiquetas = ['FASE 01 · RECONOCIMIENTO', 'FASE 02 · MODELO DIGITAL', 'FASE 03 · TRAZADO Y ESTRUCTURA'];

  function activar(i) {
    imgs.forEach((im, k) => im && im.classList.toggle('on', k === i));
    pasos.forEach((p, k) => p.classList.toggle('on', k === i));
    if (tag) tag.textContent = etiquetas[i];
  }

  const obs = new IntersectionObserver(entradas => {
    entradas.forEach(e => {
      if (e.isIntersecting) activar(+e.target.dataset.i);
    });
  }, { rootMargin: '-46% 0px -46% 0px', threshold: 0 });

  pasos.forEach(p => obs.observe(p));
  activar(0);
})();

/* ---------------------------------------------------- 7. comparador de condición */
(function () {
  const input = document.getElementById('comp');
  if (!input) return;
  const layer = document.getElementById('compLayer');
  const handle = document.getElementById('compHandle');
  const fichas = [...document.querySelectorAll('.comp-ficha')];

  function mover() {
    const v = +input.value;
    layer.style.clipPath = `inset(0 0 0 ${v}%)`;
    handle.style.left = v + '%';
    // divisor a la izquierda → se ve la condición B; a la derecha → la A
    const lado = v < 50 ? 'b' : 'a';
    fichas.forEach(f => f.classList.toggle('on', f.dataset.lado === lado));
  }
  input.addEventListener('input', mover);

  /* ---- arrastre directo: en el teléfono el pulgar del range es invisible y hay que
     acertarle; aquí se toma cualquier punto de la imagen ---- */
  const stage = document.querySelector('.comp-stage');
  let arrastrando = false;

  function fijar(clientX) {
    const r = stage.getBoundingClientRect();
    const v = Math.min(100, Math.max(0, ((clientX - r.left) / r.width) * 100));
    input.value = v;
    mover();
  }

  stage.addEventListener('pointerdown', e => {
    arrastrando = true;
    if (stage.setPointerCapture) { try { stage.setPointerCapture(e.pointerId); } catch (_) {} }
    fijar(e.clientX);
    e.preventDefault();
  });
  stage.addEventListener('pointermove', e => { if (arrastrando) fijar(e.clientX); });
  stage.addEventListener('pointerup', () => { arrastrando = false; });
  stage.addEventListener('pointercancel', () => { arrastrando = false; });
  stage.addEventListener('pointerleave', () => { arrastrando = false; });
  mover();
})();

/* ---------------------------------------------------- 8. progreso de lectura */
(function () {
  const bar = document.getElementById('prog');
  if (!bar) return;
  let raf = 0;
  function pintar() {
    raf = 0;
    const alto = document.documentElement.scrollHeight - window.innerHeight;
    const p = alto > 0 ? window.scrollY / alto : 0;
    bar.style.width = (Math.min(1, Math.max(0, p)) * 100).toFixed(2) + '%';
  }
  window.addEventListener('scroll', () => { if (!raf) raf = requestAnimationFrame(pintar); }, { passive: true });
  window.addEventListener('resize', pintar);
  pintar();
})();

/* ---------------------------------------------------- 9. parallax de portada */
(function () {
  const hero = document.getElementById('inicio');
  if (!hero) return;
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const img = hero.querySelector('.hero-media img');
  const cont = hero.querySelector('.hero-in');
  if (!img) return;
  let raf = 0;
  function pintar() {
    raf = 0;
    const y = window.scrollY;
    const alto = hero.offsetHeight || 1;
    if (y > alto * 1.2) return;
    const f = Math.min(1, y / alto);
    img.style.transform = 'translate3d(0,' + (y * 0.26).toFixed(1) + 'px,0) scale(1.06)';
    if (cont) {
      cont.style.transform = 'translate3d(0,' + (y * 0.10).toFixed(1) + 'px,0)';
      cont.style.opacity = (1 - f * 0.85).toFixed(3);
    }
  }
  window.addEventListener('scroll', () => { if (!raf) raf = requestAnimationFrame(pintar); }, { passive: true });
  pintar();
})();

/* ---------------------------------------------------- 10. aparición escalonada */
(function () {
  if (!('IntersectionObserver' in window)) return;
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const grupos = document.querySelectorAll('.pilares, .proys, .metricas, .tablero, .pedido, .cap-lista, .giro-datos');
  const io = new IntersectionObserver(entradas => {
    entradas.forEach(e => {
      if (!e.isIntersecting) return;
      const hijos = [...e.target.children];
      hijos.forEach((c, i) => {
        c.animate(
          [{ opacity: 0, transform: 'translateY(16px)' }, { opacity: 1, transform: 'none' }],
          { duration: 620, delay: i * 80, easing: 'cubic-bezier(.22,1,.36,1)', fill: 'both' }
        );
      });
      io.unobserve(e.target);
    });
  }, { threshold: 0.12 });
  grupos.forEach(g => io.observe(g));
})();

  /* la cabecera se encoge al bajar y vuelve al subir */
  (function () {
    var cab = document.querySelector('header.nav');
    if (!cab) return;
    var chico = false, umbralAbajo = 70, umbralArriba = 30;
    function revisar() {
      var y = window.scrollY || window.pageYOffset;
      if (!chico && y > umbralAbajo) { chico = true; cab.classList.add('chico'); }
      else if (chico && y < umbralArriba) { chico = false; cab.classList.remove('chico'); }
    }
    revisar();
    window.addEventListener('scroll', revisar, { passive: true });
  })();

  /* ---------- lectura compacta en celular ---------- */
  (function () {
    var compacto = window.matchMedia('(max-width: 760px)');
    var tarjetas = [].slice.call(document.querySelectorAll('details.acordeon'));

    function acordeon() {
      if (!compacto.matches) {
        tarjetas.forEach(function (d) { d.open = true; delete d.dataset.tocado; });
        return;
      }
      var grupos = [];
      tarjetas.forEach(function (d) {
        var padre = d.parentNode, g = null;
        for (var k = 0; k < grupos.length; k++) if (grupos[k].padre === padre) g = grupos[k];
        if (!g) { g = { padre: padre, items: [] }; grupos.push(g); }
        g.items.push(d);
      });
      grupos.forEach(function (g) {
        g.items.forEach(function (d, i) {
          if (d.hasAttribute('data-cerrado')) {
            if (!d.dataset.tocado) { d.open = false; d.dataset.tocado = '1'; }
            return;
          }
          if (!d.dataset.tocado) { d.open = (i === 0); d.dataset.tocado = '1'; }
        });
      });
    }

    function plegables() {
      [].slice.call(document.querySelectorAll('.seguible')).forEach(function (p) {
        var btn = p.nextElementSibling;
        var tiene = btn && btn.classList && btn.classList.contains('seguir-btn');
        if (!compacto.matches) {
          p.classList.remove('abierto');
          if (tiene) { btn.parentNode.removeChild(btn); }
          return;
        }
        if (tiene) return;
        btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'seguir-btn';
        btn.textContent = 'Seguir leyendo \u2193';
        btn.setAttribute('aria-expanded', 'false');
        btn.addEventListener('click', function () {
          var abierto = p.classList.toggle('abierto');
          btn.textContent = abierto ? 'Leer menos \u2191' : 'Seguir leyendo \u2193';
          btn.setAttribute('aria-expanded', abierto ? 'true' : 'false');
        });
        p.parentNode.insertBefore(btn, p.nextSibling);
      });
    }

    function aplicar() { acordeon(); plegables(); }
    aplicar();
    if (compacto.addEventListener) compacto.addEventListener('change', aplicar);
    else if (compacto.addListener) compacto.addListener(aplicar);
  })();

  /* ---------- visor de fotos de la galería ---------- */
  (function () {
    var visor = document.getElementById('visorFoto');
    if (!visor || typeof visor.showModal !== 'function') return;
    var img = visor.querySelector('img');
    var cap = visor.querySelector('figcaption');
    var cerrar = visor.querySelector('.cerrar');
    var pista = visor.querySelector('.pista');

    function abrir(f) {
      var foto = f.querySelector('img');
      if (!foto) return;
      img.classList.remove('zoom');
      pista.textContent = 'Toca la foto para ampliar \u00b7 desliza para recorrer';
      img.src = foto.currentSrc || foto.src;
      img.alt = foto.alt || '';
      cap.textContent = (f.querySelector('figcaption') || {}).textContent || '';
      visor.showModal();
    }

    [].slice.call(document.querySelectorAll('.gal .foto')).forEach(function (f) {
      f.addEventListener('click', function () { abrir(f); });
      f.addEventListener('keydown', function (e) {
        if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); abrir(f); }
      });
    });

    img.addEventListener('click', function () { img.classList.toggle('zoom'); });
    img.addEventListener('click', function () {
      pista.textContent = img.classList.contains('zoom')
        ? 'Desliza para recorrer \u00b7 toca para volver'
        : 'Toca la foto para ampliar \u00b7 desliza para recorrer';
    });
    cerrar.addEventListener('click', function () { img.classList.remove('zoom'); visor.close(); });
    visor.addEventListener('click', function (e) {
      if (e.target === visor) visor.close();
    });
  })();
