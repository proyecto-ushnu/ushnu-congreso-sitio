/* Coincidencias observadas: las votaciones que hay detrás de cada celda de la matriz de bancadas del Pleno.
   app.js lo carga aparte y le pasa los datos y sus propias funciones: aquí no se vuelve a calcular la matriz ni la mayoría. */

export const MINIMO = 5;  // decisiones comparables para dar un porcentaje en el detalle o en la matriz filtrada
const OPCION = { S: 'Sí', N: 'No', A: 'Abstención' };

// ---------- Funciones puras (pruebas/test_coincidencias.py) ----------

// División de una votación: 1 − max(S, N, A) / V, en votos: `fuera` son los que no fueron a la opción más votada, de `v` válidos.
export function division(n) {
  const xs = [n.S || 0, n.N || 0, n.A || 0], v = xs[0] + xs[1] + xs[2];
  return { v, fuera: v - Math.max(...xs) };
}
// ¿Llega a `min` por ciento? Con enteros, para que un 10 % exacto cuente. Sin votos válidos no hay división.
export function divididas(vots, min, cuenta) {
  if (!min) return vots;
  return vots.filter((e) => { const { v, fuera } = division(cuenta(e)); return v > 0 && fuera * 100 >= min * v; });
}

// Un par de bancadas, votación por votación. `mayorias(e)`: {sigla: {may, n}}, con may = null si la bancada empata.
// Solo se comparan las votaciones en que las dos tienen posición única; un empate no es desacuerdo ni abstención.
export function comparar(vots, a, b, mayorias) {
  const r = { iguales: { S: [], N: [], A: [] }, distintas: [], sinUnica: [], sinVoto: [] };
  for (const e of vots) {
    const M = mayorias(e), x = M[a], y = M[b];
    if (!x || !y) r.sinVoto.push(e);
    else if (!x.may || !y.may) r.sinUnica.push(e);
    else (x.may === y.may ? r.iguales[x.may] : r.distintas).push(e);
  }
  r.x = r.iguales.S.length + r.iguales.N.length + r.iguales.A.length;
  r.y = r.x + r.distintas.length;
  return r;
}

// Bancadas que compartieron posición en una votación: {S: […], N: […], A: […], '': sin posición única}.
export function grupos(M) {
  const g = { S: [], N: [], A: [], '': [] };
  for (const s of Object.keys(M).sort()) g[M[s].may || ''].push(s);
  return g;
}

// Parte de la dirección que guarda el par abierto y el filtro: «/FP~RP/25».
export const cola = (par, min) => (par || min ? `/${par ? par.map(encodeURIComponent).join('~') : '-'}${min ? `/${min}` : ''}` : '');
export function leerCola(par, min, siglas) {
  const p = (par || '').split('~');
  return { par: p.length === 2 && p[0] !== p[1] && p.every((s) => siglas.includes(s)) ? p : null, min: [10, 25].includes(+min) ? +min : 0 };
}

// ---------- Vista ----------

// x: { c, d, vots, co, par, min, enfocar, alCambiar, y las funciones de app.js que se usan abajo }
export function montar(caja, x) {
  const { d, vots, esc, pct, ayuda, titulo } = x;
  const mayorias = (e) => x.mayorias(d, e);
  let min = x.min, par = null, usadas = vots, co = x.co, desde = null;

  const ayDiv = ayuda(`<p><b>División</b>: qué parte de los votos quedó fuera de la opción más votada. Con 80 Sí, 15 No y 5 abstenciones es 20 %. La abstención cuenta como una opción más. Las ausencias y las licencias no cuentan.</p>
    <p>Si dos opciones empatan en el primer lugar, solo una se toma como la más votada: con 50 Sí y 50 No, la división es 50 %.</p>
    <p>No mide polarización ni distancia ideológica.</p>
    <p><b>El filtro</b> cambia esta matriz y su detalle. No cambia el resumen, el mapa ni las coordenadas. Con filtro, un par con menos de ${MINIMO} votaciones comparables no lleva porcentaje.</p>`, 'Qué es la división');
  caja.innerHTML = `<div class="controles"><span>División del Pleno ${ayDiv.b}</span>${ayDiv.c}
      <div class="botones" role="group" aria-label="División mínima del Pleno">${[[0, 'Sin filtro'], [10, '10 % o más'], [25, '25 % o más']].map(([k, t]) => `<button type="button" data-min="${k}">${t}</button>`).join('')}</div></div>
    <p class="meta" data-quedan role="status"></p>
    <p>Elige una celda para ver las votaciones de ese par.<span class="con-teclado"> Con el teclado: flechas para moverte e Intro para abrirla.</span></p>
    <div data-matriz></div>
    <section class="par" aria-labelledby="par-titulo" hidden></section>`;
  const zona = caja.querySelector('[data-matriz]'), sec = caja.querySelector('.par'), quedan = caja.querySelector('[data-quedan]');

  const celdaDe = (td) => {
    const a = co.activas[td.parentElement.rowIndex - 1], b = co.activas[td.cellIndex - 1];
    return a && b && a !== b ? [a, b] : null;
  };
  function marcar() {
    zona.querySelectorAll('td[aria-current]').forEach((td) => td.removeAttribute('aria-current'));
    const f = par ? co.activas.indexOf(par[0]) : -1, k = par ? co.activas.indexOf(par[1]) : -1;
    const td = f >= 0 && k >= 0 ? zona.querySelector('table').rows[f + 1].cells[k + 1] : null;
    td?.setAttribute('aria-current', 'true');
    return td;
  }
  function pintarMatriz() {
    usadas = divididas(vots, min, x.cuenta);
    co = min ? x.coincidencias(d, usadas, 3, MINIMO) : x.co;  // sin filtro, la matriz de siempre
    zona.innerHTML = usadas.length ? co.matriz : '<p class="meta">Ninguna votación del periodo llega a esa división.</p>';
    caja.querySelectorAll('[data-min]').forEach((b) => b.setAttribute('aria-pressed', String(+b.dataset.min === min)));
    quedan.textContent = min
      ? `Quedan ${usadas.length} de las ${vots.length} votaciones informativas del periodo. Al quitar las menos divididas, la coincidencia puede bajar solo por eso.`
      : `Se usan las ${vots.length} votaciones informativas del periodo.`;
  }

  const recuento = (n) => `Sí ${n.S || 0} · No ${n.N || 0} · Abst. ${n.A || 0}`;
  const barra = (n) => { const v = division(n).v; return `<span class="barra ancha apilada" aria-hidden="true">${['S', 'N', 'A'].map((k) => (n[k] ? `<i style="width:${(100 * n[k]) / v}%;background:${x.VOTO[k][1]}"></i>` : '')).join('')}</span>`; };
  function fila(e, que) {
    const M = mayorias(e), n = x.cuenta(e), { v, fuera } = division(n), g = grupos(M);
    const linea = (nombre, k, nota) => `<div><dt>${nombre}</dt><dd>${barra(k)}<span>${recuento(k)}<span class="meta"> · ${nota}</span></span></dd></div>`;
    const bancada = (s) => (M[s] ? linea(`<span class="punto" style="background:${d.color[s]}"></span>${esc(s)}`, M[s].n, M[s].may ? `posición: ${OPCION[M[s].may]}` : 'sin posición única')
      : `<div><dt><span class="punto" style="background:${d.color[s]}"></span>${esc(s)}</dt><dd><span class="meta">Ningún voto válido</span></dd></div>`);
    const juntos = [['S', 'Sí'], ['N', 'No'], ['A', 'Abstención'], ['', 'Sin posición única']].filter(([k]) => g[k].length).map(([k, t]) => `<b>${t}</b>: ${g[k].map(esc).join(', ')}`);
    return `<li><a href="#/${x.c}/v/${esc(e.id)}">${esc(x.corto(x.legible(e.asunto, e.presidente) || 'Votación', 200))}</a><br>
      <span class="meta">${x.fecha(e.fecha)}, ${e.hora} · ${x.desenlace(e)}</span><br><span class="etq">${que}</span>
      <dl class="par__votos">${bancada(par[0])}${bancada(par[1])}${linea('Pleno', n, `${v} votos, división de ${pct(fuera, v)}`)}</dl>
      <span class="meta">Posición de cada bancada. ${juntos.join('. ')}.</span></li>`;
  }

  function pintarDetalle() {
    const [a, b] = par, r = comparar(usadas, a, b, mayorias), una = (k, s, p) => `${k} ${k === 1 ? s : p}`;
    const cifra = r.y >= MINIMO ? ` (${pct(r.x, r.y)})` : '';
    const frase = !r.y ? 'No hay ninguna decisión comparable de este par.'
      : `<b>Coincidieron en ${r.x} de ${r.y}</b> ${r.y === 1 ? 'decisión comparable' : 'decisiones comparables'}${cifra} y discreparon en ${r.distintas.length}.${cifra ? '' : ` Son menos de ${MINIMO}: no se da porcentaje.`}`;
    const fuera = [r.sinUnica.length ? `${una(r.sinUnica.length, 'votación', 'votaciones')} sin posición única` : '', r.sinVoto.length ? `${una(r.sinVoto.length, 'votación', 'votaciones')} en que alguna de las dos no emitió ningún voto válido` : ''].filter(Boolean);
    const clases = [['Coincidieron en Sí', r.iguales.S], ['Coincidieron en No', r.iguales.N], ['Coincidieron en Abstención', r.iguales.A], ['Discreparon', r.distintas], ['Sin posición única', r.sinUnica]];
    const todas = clases.flatMap(([t, es], k) => es.map((e) => ({ e, t, k }))).sort((p, q) => (q.e.fecha + q.e.hora).localeCompare(p.e.fecha + p.e.hora));
    const nombre = (s) => esc(x.nombreSigla(d, s));
    sec.innerHTML = `<div class="par__cab">${titulo('h3', `Coincidencias observadas: ${esc(a)} y ${esc(b)}`, `<p><b>Posición de una bancada</b>: la opción más votada entre sus miembros (Sí, No o Abstención). No hace falta que pase de la mitad.</p>
        <p><b>Sin posición única</b>: dos opciones empatan dentro de la bancada. No es un desacuerdo ni una abstención, así que esa votación no entra en la cuenta del par.</p>
        <p><b>Bancada</b>: la que tenía cada parlamentario en el momento de la votación.</p>
        <p>Votar igual no dice por qué votaron así.</p>`, ' id="par-titulo" tabindex="-1"')}<button type="button" class="boton-texto" data-cerrar>Cerrar</button></div>
      <p class="meta">${nombre(a)} y ${nombre(b)}, en ${min ? `las ${usadas.length} votaciones con división de ${min} % o más` : `las ${usadas.length} votaciones informativas`} del periodo.</p>
      <p>${frase}${fuera.length ? ` Fuera de la cuenta: ${fuera.join(' y ')}.` : ''}</p>
      <ul class="indicadores pequenos">${clases.map(([t, es]) => `<li><b>${es.length}</b><span>${t}</span></li>`).join('')}</ul>
      ${todas.length ? `<div class="filtros"><label>Ver <select aria-label="Qué votaciones ver"><option value="">Todas (${todas.length})</option>${clases.map(([t, es], k) => (es.length ? `<option value="${k}">${t} (${es.length})</option>` : '')).join('')}</select></label></div>
      <ul class="lista">${todas.map(({ e, t }) => fila(e, t)).join('')}</ul><nav class="paginas" aria-label="Páginas de votaciones del par"></nav>` : ''}`;
    sec.hidden = false;
    if (!todas.length) return;
    const pag = x.paginador(sec.querySelector('.paginas'), 5), li = [...sec.querySelectorAll('.lista > li')], ver = sec.querySelector('.filtros select');
    const elegir = () => {
      li.forEach((z) => { z.hidden = true; });
      pag.aplicar(li.filter((_, k) => ver.value === '' || todas[k].k === +ver.value), true);
    };
    ver.addEventListener('change', elegir);
    elegir();
  }

  function abrir(p, enfocar, suave) {
    par = p; desde = marcar();
    pintarDetalle();
    if (!enfocar) return;
    const h = sec.querySelector('h3');
    h.focus({ preventScroll: true });
    h.scrollIntoView({ block: 'start', behavior: suave && !matchMedia('(prefers-reduced-motion: reduce)').matches ? 'smooth' : 'auto' });
  }
  function cerrar() {
    par = null; sec.hidden = true; sec.innerHTML = '';
    const td = desde?.isConnected ? desde : null;
    marcar();
    (td || caja.querySelector(`[data-min="${min}"]`)).focus();
    x.alCambiar(par, min);
  }

  // Clic, toque o Intro abren el detalle; la barra espaciadora sigue mostrando solo el numerador y el denominador (app.js).
  const elegida = (ev) => { const td = ev.target.closest('td.celda[data-frac]'), p = td && celdaDe(td); if (p) { ev.preventDefault(); abrir(p, true, true); x.alCambiar(par, min); } };
  zona.addEventListener('click', elegida);
  zona.addEventListener('keydown', (ev) => { if (ev.key === 'Enter' && !ev.ctrlKey && !ev.metaKey && !ev.altKey) elegida(ev); });
  sec.addEventListener('click', (ev) => { if (ev.target.closest('[data-cerrar]')) cerrar(); });
  sec.addEventListener('keydown', (ev) => { if (ev.key === 'Escape' && !document.querySelector('.ayuda__caja:popover-open')) cerrar(); });
  caja.querySelector('.botones').addEventListener('click', (ev) => {
    const b = ev.target.closest('[data-min]');
    if (!b) return;
    min = +b.dataset.min;
    pintarMatriz();
    if (par) abrir(par, false);
    x.alCambiar(par, min);
  });

  pintarMatriz();
  if (x.par) abrir(x.par, x.enfocar);
}
