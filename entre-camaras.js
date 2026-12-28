/* Entre cámaras: qué pasó en la segunda cámara con lo que aprobó la primera (datos/entre-camaras.json).
   Las funciones sin DOM van primero (pruebas/test_entre_camaras.py las ejecuta); lo demás recibe de app.js los
   componentes que ya existen: no hay una segunda versión de la barra ni del historial. */

const SUFIJO = { CD: 'Diputados', S: 'el Senado', CR: 'el Congreso en conjunto' };
const camaraDe = (id) => id.split('-').pop();
const num = (id) => +id.split('-')[0];

/** «520», «520-CD», «00520-2026-2031-CD» → { n: 520, c: 'CD' }. null si no es un número de proyecto. */
export function leerNumero(texto) {
  const m = /^\s*0*(\d{1,5})(?:-\d{4}-\d{4})?(?:\s*-?\s*(CD|CR|S))?\s*$/i.exec(texto || '');
  return m ? { n: +m[1], c: (m[2] || '').toUpperCase() } : null;
}
const esNumero = (id, { n, c }) => num(id) === n && (!c || camaraDe(id) === c);
const idsDe = (f) => [f.id, ...f.de.map((o) => o.id)];

/** La fila a la que lleva un número, sea el de la cámara que recibe o el de cualquiera de sus proyectos de origen. */
export function filaDe(filas, texto) {
  const x = leerNumero(texto);
  return x ? filas.find((f) => idsDe(f).some((id) => esNumero(id, x))) : undefined;
}

/** Filtros de la lista. `norm` quita tildes y mayúsculas. Sin fecha de recepción, una fila no pasa un filtro de fecha. */
export function filtrar(filas, { q = '', etapa = '', origen = '', desde = '', hasta = '' }, norm) {
  const x = leerNumero(q), t = norm(q.trim());
  return filas.filter((f) => (!etapa || f.e === etapa) && (!origen || f.de.some((o) => o.p === origen))
    && (!desde || (f.rec && f.rec >= desde)) && (!hasta || (f.rec && f.rec <= hasta))
    && (!t || (x ? idsDe(f).some((id) => esNumero(id, x)) : norm(`${f.t} ${f.de.map((o) => o.t).join(' ')}`).includes(t))));
}

/** Días entre dos fechas de la fuente; null si falta una o van hacia atrás. */
export function diasEntre(a, b) {
  const n = a && b ? Math.round((Date.parse(b) - Date.parse(a)) / 864e5) : -1;
  return n >= 0 ? n : null;
}

/** Cómo consta que un proyecto de origen llegó a la otra cámara. */
export function relacion(o, fila) {
  const cad = fila.de.find((y) => y.r === 'cad');
  if (o.r === 'cad') return `En ${SUFIJO[camaraDe(fila.id)]} es el expediente ${num(fila.id)}, según el portal.`;
  if (o.r === 'junto') return `Se remitió con el mismo oficio que el ${num(cad.id)}. No tiene número propio en ${SUFIJO[camaraDe(fila.id)]}.`;
  return 'Figura como acumulado, pero no consta que se remitiera. La acumulación no prueba que se aprobara.';
}

const lista = (ids) => ids.map(num).sort((a, b) => a - b).join(', ').replace(/, (\d+)$/, ' y $1');

// ---------- Vistas ----------
const nombre = (id) => `${camaraDe(id) === 'S' ? 'Senado' : 'Diputados'} ${num(id)}`;
const SIN = 'Sin fecha en la fuente';
const guardado = {};  // los filtros se conservan al volver de un recorrido

function origenes(f, { esc, legible, enlaceIni }) {
  return `<ul class="lista compacta">${f.de.map((o) => `<li><a href="${enlaceIni('pl', o.id)}">${nombre(o.id)}</a>: ${esc(legible(o.t))}<br>
    <span class="meta">${esc(o.p)} · ${relacion(o, f)}${o.conj ? ` Dictamen conjunto con ${o.conj.length > 1 ? 'los proyectos' : 'el proyecto'} ${lista(o.conj)}.` : ''}</span></li>`).join('')}</ul>`;
}

function fechas(f, { esc, dia, enDias, hoy }) {
  const otra = SUFIJO[camaraDe(f.id)], una = SUFIJO[camaraDe(f.de[0].id)], n = diasEntre(f.rec, f.dec || hoy);
  const xs = [[`Aprobado en ${una}`, f.ap ? dia(f.ap) : SIN], ['Remitido', f.rem ? dia(f.rem) : SIN],
    [`Recibido en ${otra}`, f.rec ? `${dia(f.rec)}${f.d === undefined ? '' : f.d ? ` (${enDias(f.d)} después)` : ' (el mismo día)'}` : SIN],
    ['Último hito', `${esc(f.u[0])}, ${dia(f.u[1])}`]];
  if (n !== null) xs.push([f.dec ? 'Hasta la decisión del Pleno' : 'Desde que lo recibió', n ? enDias(n) : 'Menos de un día']);
  return `<dl class="tramite-datos">${xs.map(([k, v]) => `<div><dt>${k}</dt><dd>${v}</dd></div>`).join('')}</dl>`;
}

const AYUDA = `<p>Un proyecto que aprueba la Cámara de Diputados pasa al Senado, que le da otro número. Cada fila es uno de esos expedientes, con los proyectos de los que viene.</p>
  <p><b>Cómo se unen</b>: porque el portal dice de qué proyecto viene, o porque varios se enviaron con un mismo oficio. Nunca por parecido del título.</p>
  <p><b>Fechas</b>: las del portal. Si falta una, se dice; no se estima. Los días se cuentan entre fechas de registro.</p>
  <p><b>Etapa</b>: el estado actual del expediente. Que siga en comisión no significa que se haya rechazado, y aquí no se dice si el texto cambió: eso se ve en los documentos de cada recorrido.</p>`;

/** La lista. `K`: { E, esc, legible, corto, dia, enDias, norm, titulo, ruta, enlaceIni, paginador, hoy }. */
export function vistaLista(K) {
  const { E, esc, legible, titulo, ruta, enlaceIni } = K;
  const remitidos = E.filas.reduce((a, f) => a + f.de.filter((o) => o.r !== 'acum').length, 0);
  const cuantas = (e) => E.filas.filter((f) => f.e === e).length;
  const origen = [...new Set(E.filas.flatMap((f) => f.de.map((o) => o.p)))].sort((a, b) => a.localeCompare(b, 'es'));
  const proyectos = (xs) => `<ul class="lista compacta">${xs.map((x) => `<li><a href="${enlaceIni('pl', x.id)}">${/-CR$/.test(x.id) ? `Congreso ${num(x.id)}` : nombre(x.id)}</a>: ${esc(legible(x.t))}</li>`).join('')}</ul>`;
  const fuera = (t, xs, no) => (xs.length ? `<details class="leyes-flujo__det"><summary>${t} (${xs.length})</summary>${proyectos(xs)}</details>` : `<p class="meta">${no}</p>`);
  return `${ruta([['#/', 'Inicio'], [null, 'Entre cámaras']])}
    ${titulo('h1', 'Entre cámaras: qué hizo el Senado con lo que aprobó Diputados', AYUDA)}
    <p>La Cámara de Diputados remitió <b>${remitidos} proyectos</b>. El Senado los recibió en <b>${E.filas.length} expedientes</b>, porque varios proyectos pueden ir en un solo texto.</p>
    <ul class="indicadores pequenos">${Object.entries(E.etapas).map(([e, t]) => `<li><b>${cuantas(e)}</b> ${esc(t)}</li>`).join('')}</ul>
    <div class="filtros"><input type="search" id="ec-q" placeholder="Número (520-CD, 40-S) o palabras del título" aria-label="Buscar por número de cualquiera de las cámaras o por título">
      <select id="ec-etapa" aria-label="Etapa"><option value="">Todas las etapas</option>${Object.entries(E.etapas).map(([e, t]) => `<option value="${e}">${esc(t)}</option>`).join('')}</select>
      <select id="ec-origen" aria-label="Quién lo propuso"><option value="">Todos los proponentes</option>${origen.map((o) => `<option>${esc(o)}</option>`).join('')}</select>
      <label>Recibido desde <input type="date" id="ec-desde"></label><label>hasta <input type="date" id="ec-hasta" aria-label="Recibido hasta"></label>
      <button type="button" class="boton-texto" id="ec-limpiar">Quitar filtros</button></div>
    <p class="meta" id="ec-cuenta" role="status"></p>
    <ul class="lista entre" id="ec-lista"></ul>
    <nav class="paginas" id="ec-paginas" aria-label="Páginas de expedientes"></nav>
    <h2>Lo que no está en la lista</h2>
    ${fuera('Remitidos sin número en la otra cámara', E.sin, 'Todos los proyectos remitidos constan en algún expediente del Senado.')}
    ${fuera('Aprobados, sin remisión registrada', E.espera, 'No hay proyectos aprobados por Diputados pendientes de remitir.')}
    ${fuera('No pasan de una cámara a la otra: resoluciones de una sola cámara y asuntos del Congreso en conjunto', E.aparte, 'No hay procedimientos especiales aprobados.')}`;
}

export function montarLista(K) {
  const { E, esc, legible, corto, norm, paginador } = K, $ = (id) => document.getElementById(id);
  const campos = { q: $('ec-q'), etapa: $('ec-etapa'), origen: $('ec-origen'), desde: $('ec-desde'), hasta: $('ec-hasta') };
  const pag = paginador($('ec-paginas'), 10);
  Object.entries(campos).forEach(([k, el]) => { el.value = guardado[k] || ''; });
  const pintar = () => {
    Object.entries(campos).forEach(([k, el]) => { guardado[k] = el.value; });
    const xs = filtrar(E.filas, guardado, norm);
    $('ec-cuenta').textContent = xs.length === E.filas.length ? `${xs.length} expedientes` : `${xs.length} de ${E.filas.length} expedientes`;
    $('ec-lista').innerHTML = xs.map((f) => `<li>
      <p class="entre__cab"><b>${nombre(f.id)}</b> <span class="etq">${esc(E.etapas[f.e])}</span></p>
      <a href="#/entre-camaras/${f.id}">${esc(corto(legible(f.t), 220))}</a>
      ${fechas(f, K)}
      <details><summary>Viene de ${f.de.length === 1 ? 'un proyecto' : `${f.de.length} proyectos`} de Diputados: ${lista(f.de.map((o) => o.id))}</summary>${origenes(f, K)}</details></li>`).join('')
      || '<li class="meta">Ningún expediente cumple esos filtros.</li>';
    pag.aplicar([...$('ec-lista').children], true);
  };
  Object.values(campos).forEach((el) => el.addEventListener('input', pintar));
  $('ec-limpiar').addEventListener('click', () => { Object.values(campos).forEach((el) => { el.value = ''; }); pintar(); campos.q.focus(); });
  // Intro en un número completo («520-CD», «40-S») abre su recorrido.
  campos.q.addEventListener('keydown', (ev) => {
    const f = ev.key === 'Enter' && leerNumero(campos.q.value)?.c && filaDe(E.filas, campos.q.value);
    if (f) location.hash = `#/entre-camaras/${f.id}`;
  });
  pintar();
}

/** Un recorrido. Además de lo de la lista, `K`: { f, H, porId, tramite, barraTramite, historialTramite, resultado }. */
export function vistaRecorrido(K) {
  const { f, H, porId, esc, legible, titulo, ruta, enlaceIni, dia, tramite, barraTramite, historialTramite, resultado } = K;
  const t = tramite(H, 'pl', f.id), una = f.de.map((o) => o.id);
  // Cada Pleno, con las votaciones enlazadas a cualquiera de los expedientes de esa cámara.
  const pleno = (ids, cuando) => {
    const vs = [...new Set(ids.flatMap((k) => (H.pl[k]?.h || []).flatMap((h) => h.v || [])))].map((v) => porId[v]).filter(Boolean)
      .sort((a, b) => `${a.fecha} ${a.hora}`.localeCompare(`${b.fecha} ${b.hora}`));
    const falta = cuando && !vs.some((e) => e.fecha === cuando)
      ? `<p class="meta">El expediente registra su aprobación el ${dia(cuando)}. Esa votación no está enlazada: puede que su acta aún no se haya publicado o leído.</p>` : '';
    return `${vs.length ? `<ul class="lista compacta">${vs.map((e) => `<li><a href="#/${/^S/.test(e.id) ? 'senado' : 'diputados'}/v/${e.id}">${dia(e.fecha)}, ${e.hora}</a> · ${resultado(e)}<br>${esc(legible(e.asunto, e.presidente) || 'Sin asunto en el acta')}</li>`).join('')}</ul>` : ''}
      ${falta || (vs.length ? '' : '<p class="meta">No consta una votación del Pleno.</p>')}
      ${vs.length > 1 ? '<p class="meta">Cada votación decide sobre el texto que nombra su asunto. Que uno se rechace y otro se apruebe no es un cambio de posición sobre el mismo texto.</p>' : ''}`;
  };
  return `${ruta([['#/', 'Inicio'], ['#/entre-camaras', 'Entre cámaras'], [null, nombre(f.id)]])}
    <p class="antetitulo">Expediente ${esc(f.id)} · viene de ${lista(una).replace(/^(\d+)$/, 'el proyecto $1').replace(/^(\d+[, ].*)$/, 'los proyectos $1')} de Diputados</p>
    <h1 class="asunto">${esc(legible(f.t))}</h1>
    ${fechas(f, K)}
    ${titulo('h2', `Proyectos de origen <span class="meta">(${f.de.length})</span>`, AYUDA)}
    ${origenes(f, K)}
    <h2>Qué votó cada Pleno</h2>
    <div class="textos"><div><h3>Cámara de Diputados</h3>${pleno(una, f.ap)}</div><div><h3>Senado</h3>${pleno([f.id], f.dec)}</div></div>
    <h2>Trámite en las dos cámaras</h2>
    <p class="meta">En Diputados se muestra el trámite del proyecto ${num(t.cad[0])}, el que tiene número en el Senado. El de los demás está en su ficha.</p>
    ${barraTramite(t)}${historialTramite('pl', t)}
    <p><a href="${enlaceIni('pl', f.id)}">Ficha completa del expediente ${num(f.id)} del Senado</a>: documentos, último texto y cuánto tarda frente a otros.</p>`;
}
