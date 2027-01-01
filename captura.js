// Un botón discreto en cada gráfico para copiarlo o descargarlo como imagen (PNG, fondo blanco o transparente, sin controles).
// La imagen la dibuja el navegador: no sale de él ni pide permisos.
const ANCHO = 2000; // px que se busca para la imagen (como mucho, 4 veces el tamaño en pantalla)
// [gráfico, dónde va el botón, su leyenda, si la tiene aparte]. El botón va en la esquina del gráfico («esquina») o junto al título.
const GRAFICOS = [
  ['.coord__lienzo', 'esquina'],
  ['.pm-lienzo', 'esquina'],
  ['.pm-wnom', 'esquina', '.pm-leyenda, .voto-leyenda .leyenda'],
  ['.voto-grafico__hemi', 'esquina', '.voto-leyenda .leyenda'],
  ['.hemi', 'esquina'],
  ['.km__grafico', 'esquina', '.km__leyenda'],
  ['.leyes-grupos, .leyes-flujo > .leyes-grid', 'titulo'],
  ['svg.serie', 'titulo'],
  ['.barras', 'titulo', '.leyenda, .barras__ley'],
  ['table.matriz', 'titulo'],
  ['.rk-lista', 'titulo'],
  ['.histo', 'titulo'],
  ['.tl', 'titulo'],
];
// No salen en la imagen: los controles, las ayudas y los textos que dicen cómo usar el gráfico en la página.
const FUERA = '.cap, .ayuda, .ayuda__caja, .toque, .km__tip, .pm-pie .meta, .est-lista, details, script';
const ICONO = '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M14.5 4h-5L7 7H4a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2V9a2 2 0 0 0-2-2h-3z"/><circle cx="12" cy="13" r="3"/></svg>';

let app, menu, actual;
const botones = new Map(); // gráfico → su botón

const anterior = (g) => [...app.querySelectorAll('h1, h2, h3, .est-cifra')].filter((h) => h.compareDocumentPosition(g) & 4 && h.getClientRects().length).pop();
const texto = (h) => { const k = h?.cloneNode(true); k?.querySelectorAll('button, .meta, .sr').forEach((x) => x.remove()); return k?.textContent.trim() || ''; };

function poner() {
  botones.forEach((b, g) => { if (!g.isConnected || !b.isConnected) { b.remove(); botones.delete(g); } });
  GRAFICOS.forEach(([sel, donde, extra]) => app.querySelectorAll(sel).forEach((g) => {
    if (botones.has(g) || g.closest('.cap__copia') || !g.childElementCount || !g.getClientRects().length) return;
    if (donde === 'esquina' && !g.querySelector('svg, canvas')) return; // todavía sin dibujar
    const h = anterior(g), sitio = donde === 'esquina' ? g : h;
    if (!sitio) return;
    const b = document.createElement('button');
    b.type = 'button';
    b.className = `cap${donde === 'esquina' ? ' cap--esquina' : ''}`;
    b.title = 'Copiar o descargar este gráfico';
    b.setAttribute('aria-label', b.title);
    b.setAttribute('aria-haspopup', 'dialog');
    b.innerHTML = ICONO;
    b.addEventListener('click', (ev) => { ev.preventDefault(); ev.stopPropagation(); abrir(b, g, extra, h); });
    if (donde === 'esquina') { g.classList.add('cap-caja'); g.append(b); } else {
      const ay = [...sitio.querySelectorAll('.cap, .ayuda')].pop();
      if (ay) ay.after(b); else sitio.append(b);
    }
    botones.set(g, b);
  }));
}

function crearMenu() {
  menu = document.createElement('div');
  menu.className = 'cap__menu';
  menu.popover = 'auto';
  menu.setAttribute('role', 'dialog');
  menu.setAttribute('aria-label', 'Imagen del gráfico');
  menu.innerHTML = `<label><input type="checkbox"> Fondo transparente</label>
    ${window.ClipboardItem && navigator.clipboard?.write ? '<button type="button" data-cap="copiar">Copiar imagen</button>' : ''}
    <button type="button" data-cap="bajar">Descargar PNG</button><p class="meta" role="status"></p>`;
  menu.addEventListener('click', (ev) => { const b = ev.target.closest('[data-cap]'); if (b) hacer(b.dataset.cap); });
  document.body.append(menu);
}

function abrir(boton, g, extra, h) {
  if (!menu) crearMenu();
  actual = { g, extra, nombre: nombre(h) };
  decir('');
  menu.showPopover();
  const b = boton.getBoundingClientRect(), r = menu.getBoundingClientRect();
  menu.style.left = `${Math.max(8, Math.min(b.right - r.width, innerWidth - r.width - 8))}px`;
  menu.style.top = `${b.bottom + 4 + r.height > innerHeight - 8 ? Math.max(8, b.top - r.height - 4) : b.bottom + 4}px`;
  menu.querySelector('button').focus();
}
const decir = (t) => { menu.querySelector('[role=status]').textContent = t; };

function nombre(h) {
  const camara = location.hash.split('/')[1];
  const t = [['senado', 'diputados'].includes(camara) ? camara : '', texto(h)].join(' ').normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  return `ushnu-${t.toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 70).replace(/^-|-$/g, '') || 'grafico'}.png`;
}

async function hacer(que) {
  const { g, extra, nombre: archivo } = actual, bs = menu.querySelectorAll('button, input');
  const fondo = menu.querySelector('input').checked ? null : '#fff';
  bs.forEach((b) => { b.disabled = true; });
  decir('Dibujando…');
  try {
    const png = imagen(g, extra, fondo);
    if (que === 'copiar') {
      // La promesa va dentro del ClipboardItem: Safari solo deja copiar durante el clic.
      await navigator.clipboard.write([new ClipboardItem({ 'image/png': png })]);
      decir('Copiada. Ya puedes pegarla.');
    } else {
      const a = document.createElement('a');
      a.href = URL.createObjectURL(await png);
      a.download = fondo ? archivo : archivo.replace('.png', '-transparente.png');
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 10000);
      decir('Descargada.');
    }
  } catch (err) {
    console.error(err);
    decir(que === 'copiar' ? 'No se pudo copiar. Prueba a descargarla.' : 'No se pudo crear la imagen.');
  } finally {
    bs.forEach((b) => { b.disabled = false; });
  }
}

const aPng = (lienzo) => new Promise((ok, mal) => lienzo.toBlob((b) => (b ? ok(b) : mal(new Error('sin imagen'))), 'image/png'));

async function imagen(g, extra, fondo) {
  const tres = g.querySelector('canvas');
  if (tres?.captura) return aPng(tres.captura(2 * ANCHO, fondo)); // la vista 3D se vuelve a dibujar a más resolución
  const { domToCanvas } = await import('./vendor/modern-screenshot/index.mjs');
  // Se dibuja una copia, sin los controles, al lado del original para que le lleguen los mismos estilos.
  const caja = document.createElement('div');
  caja.className = 'cap__copia';
  caja.setAttribute('aria-hidden', 'true');
  caja.inert = true;
  if (!fondo) caja.classList.add('cap__copia--sin');
  // La leyenda es la que está bajo el mismo título que el gráfico; van en el orden de la página.
  const ancho = Math.ceil(Math.max(g.getBoundingClientRect().width, g.scrollWidth || 0));
  const h = anterior(g), par = g.closest('.voto-graficos-sec'); // los dos gráficos de una votación comparten leyenda
  [...app.querySelectorAll(extra || ':not(*)')].filter((x) => x.getClientRects().length && (anterior(x) === h || par?.contains(x))).concat(g)
    .sort((a, b) => (a.compareDocumentPosition(b) & 4 ? -1 : 1)).forEach((x) => {
    const k = x.cloneNode(true);
    k.querySelectorAll(FUERA).forEach((y) => y.remove());
    if (!fondo) k.querySelectorAll('svg > rect[fill="#fff"]').forEach((y) => y.remove()); // el fondo propio de los mapas
    Object.assign(k.style, { margin: x === g ? '0' : '8px 0', width: `${ancho}px`, maxWidth: 'none', border: '0' });
    caja.append(k);
  });
  g.parentElement.append(caja);
  try {
    const { width, height } = caja.getBoundingClientRect();
    return await aPng(await domToCanvas(caja, {
      width: Math.ceil(width), height: Math.ceil(height), scale: Math.max(2, Math.min(4, ANCHO / width)), backgroundColor: fondo,
      style: { position: 'static' },
    }));
  } finally {
    caja.remove();
  }
}

export function montar(el) {
  app = el;
  let espera = 0;
  new MutationObserver(() => { espera ||= requestAnimationFrame(() => { espera = 0; poner(); }); }).observe(app, { childList: true, subtree: true });
  // Lo que estaba plegado o en otra pestaña se hace visible sin cambiar el contenido.
  app.addEventListener('toggle', poner, true);
  app.addEventListener('click', () => setTimeout(poner));
  poner();
}
