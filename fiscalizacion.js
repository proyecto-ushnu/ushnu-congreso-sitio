// Fiscalización: de la solicitud a la comparecencia. La lista de la pestaña y el bloque de la ficha de una moción.
// Los datos salen de hitos.json (`fis`, fiscalizacion.py) y mociones.json. Este módulo no conoce app.js: recibe los datos y, en `u`,
// las funciones que usa. Solo cuenta lo que consta: ni incumplimientos deducidos, ni tasas, ni posiciones.

export const MECANISMOS = { interpelacion: 'Interpelación', invitacion: 'Invitación', censura: 'Censura', investigadora: 'Solicitud de comisión investigadora' };
const PLURAL = { interpelacion: 'Interpelaciones', invitacion: 'Invitaciones', censura: 'Censuras', investigadora: 'Solicitudes de comisión investigadora' };
const NO_IDENTIFICADA = 'no identificada en la fuente';

// Mociones tratadas junto con esta que sí registran la concurrencia, cuando esta no. Dos interpelaciones al mismo ministro se
// contestan juntas y el portal puede anotarlo en una sola.
const concurreEn = (id, hitos) => (hitos[id].fis.conc ? [] : (hitos[id].acum || []).filter((k) => hitos[k]?.fis?.conc));

// Mociones de la cámara con mecanismo, de la más reciente a la más antigua.
export function casos(mociones, hitos, c) {
  return Object.entries(mociones).filter(([id, m]) => m.camara === c && hitos[id]?.fis)
    .map(([id, m]) => ({ id, m, f: hitos[id].fis, h: hitos[id].h, en: concurreEn(id, hitos) }))
    .sort((a, b) => b.m.fecha.localeCompare(a.m.fecha) || b.m.numero - a.m.numero);
}

export function filtrar(xs, { mec = '', desde = '', hasta = '', q = '' }, norm) {
  const t = norm(q.trim());
  return xs.filter(({ id, m, f }) => (!mec || f.mec === mec) && (!desde || m.fecha >= desde) && (!hasta || m.fecha <= hasta)
    && (!t || norm([id, m.sumilla, MECANISMOS[f.mec], ...(f.aut || []), ...m.firmantes.map((x) => x[0]), m.estado].join(' ')).includes(t)));
}

// Lo que no entra en la lista, por tipo oficial y con el motivo. `x`: iniciativas.mociones de la cámara.
const MOTIVO = {
  Declarativas: 'Es un saludo o un pedido de interés nacional: no cita a nadie ni pide investigar.',
  Comisiones: 'Pide una comisión especial. Su tipo oficial no es de investigación, así que no se cuenta como tal.',
  'Control político': 'Es un mecanismo de control que esta lista todavía no recoge.',
  Otras: 'Sin clasificar: el tipo oficial no dice qué pide.',
};
export function fuera(x, mociones, c) {
  if (!x) return [];
  return x.tipos.map((tipo, k) => {
    const clase = x.clases[x.clase_tipo[k]];
    return { tipo, n: x.mecanismo_tipo?.[k] ? 0 : x.filas.filter((f) => f[0] === k).length, motivo: MOTIVO[clase], sin: clase === 'Otras',
      ids: clase === 'Otras' ? Object.keys(mociones).filter((id) => mociones[id].camara === c && mociones[id].tipo === tipo) : [] };
  }).filter((y) => y.n).sort((a, b) => b.n - a.n);
}

const autoridad = (f, esc) => (f.aut ? f.aut.map(esc).join(' · ') : `<span class="meta">${NO_IDENTIFICADA}</span>`);
const plural = (n, uno, varios) => `${n.toLocaleString('es-CO')} ${n === 1 ? uno : varios}`;

// ---------- La lista ----------
// Algunas las firman más de treinta: aquí van los tres primeros, en el orden del portal. Todos están en la ficha.
const TOPE = 3;
function proponentes(id, m, u) {
  const mas = m.firmantes.length - TOPE;
  return u.firmantes(mas > 0 ? { ...m, firmantes: m.firmantes.slice(0, TOPE), adherentes: 0 } : m)
    + (mas > 0 ? ` y <a href="${u.enlace(id)}" aria-label="${mas} firmantes más en la ficha de la moción ${m.numero}">${mas} más</a>` : '');
}
function fila({ id, m, f, h, en }, u) {
  const { esc, norm } = u, z = u.hitoFinal(h), control = f.mec !== 'investigadora';
  return `<tr><td>${u.dia(m.fecha)}</td>${control ? `<td>${MECANISMOS[f.mec]}</td><td>${autoridad(f, esc)}</td>` : ''}
    <td><a href="${u.enlace(id)}">Moción ${m.numero}</a>: ${esc(u.corto(u.legible(m.sumilla), 220))}${m.firmantes.length ? `<br><span class="meta">${proponentes(id, m, u)}</span>` : ''}</td>
    <td><b>${esc(z.t)}</b><br><span class="meta">${u.dia(z.f)}${norm(z.t) === norm(m.estado) ? '' : `<br>Estado en el portal: ${esc(u.legible(m.estado))}`}${en.map((k) => `<br>La concurrencia consta en la <a href="${u.enlace(k)}">moción ${u.numero(k)}</a>`).join('')}</span></td></tr>`;
}
const FAMILIAS = {
  control: { t: 'Citaciones y censuras', es: (x) => x.f.mec !== 'investigadora', nada: 'No hay ninguna con estos filtros.',
    cab: ['Presentada', 'Mecanismo', 'Autoridad', 'Asunto y proponentes', 'Último hito'],
    ayuda: `<p><b>Invitación</b>: se pide que una autoridad informe. <b>Interpelación</b>: un ministro responde un pliego de preguntas ante el Pleno de Diputados. <b>Censura</b>: el Pleno de Diputados vota si le retira la confianza.</p>
      <p><b>Autoridad</b>: el cargo, solo si la sumilla lo escribe entero al decir a quién se dirige. Si no, «${NO_IDENTIFICADA}».</p>
      <p><b>Último hito</b>: el del trámite, no el estado del portal, que va debajo. Si la autoridad concurrió y luego hubo debate, se muestra la concurrencia.</p>` },
  investigadora: { t: PLURAL.investigadora, es: (x) => x.f.mec === 'investigadora', nada: 'No hay ninguna con estos filtros.',
    cab: ['Presentada', 'Asunto y proponentes', 'Último hito'],
    ayuda: '<p>Mociones cuyo tipo oficial es «Conformación de Comisiones de Investigación». Las de comisiones especiales tienen otro tipo y no están aquí, aunque su texto hable de investigar.</p>' },
};
export function vista(xs, otras, u) {
  const { esc } = u, de = (k) => xs.filter((x) => x.f.mec === k).length, n = otras.reduce((a, x) => a + x.n, 0), sin = otras.filter((x) => x.sin).reduce((a, x) => a + x.n, 0);
  const seccion = ([k, F]) => {
    const total = xs.filter(F.es).length;
    return `<section data-familia="${k}">${u.titulo('h2', `${F.t} <span class="meta">(${total})</span>`, F.ayuda)}
      ${k === 'investigadora' && total ? '<p class="meta">Son pedidos. Que una moción esté en trámite no quiere decir que la comisión exista.</p>' : ''}
      ${total ? '<div data-lista></div><nav class="paginas" aria-label="Páginas"></nav>' : '<p class="meta">El portal no registra ninguna en esta cámara.</p>'}</section>`;
  };
  return `<div id="fis">
    ${u.titulo('h2', 'De la solicitud a la comparecencia', `<p>Mociones de esta cámara que citan a una autoridad, la censuran o piden una comisión investigadora, según su tipo oficial en el <a href="${u.portalMociones}">portal de mociones</a>.</p>
      <p>Abre una para ver por separado la admisión a debate, la decisión de fondo, la citación y la concurrencia, cada una con su fecha y su fuente.</p>
      <p><b>Lo que no consta no se interpreta</b>: que falte un registro no quiere decir que alguien haya incumplido.</p>`)}
    <p>Qué se pidió a cada autoridad, qué decidió el Pleno y si consta que concurrió.</p>
    <p class="meta">Fuente: <a href="${u.portalMociones}">portal de mociones</a> y actas del Pleno</p>
    <div class="filtros"><input type="search" data-q placeholder="Buscar por autoridad, asunto o proponente" aria-label="Buscar en fiscalización">
      <select data-mec aria-label="Mecanismo"><option value="">Todos los mecanismos (${xs.length})</option>${Object.keys(PLURAL).map((k) => `<option value="${k}">${PLURAL[k]} (${de(k)})</option>`).join('')}</select>
      <label>Desde <input type="date" data-desde aria-label="Presentadas desde"></label><label>Hasta <input type="date" data-hasta aria-label="Presentadas hasta"></label>
      <button type="button" class="boton-texto" data-quitar>Quitar filtros</button></div>
    <p class="meta" role="status" data-cuenta></p>
    ${Object.entries(FAMILIAS).map(seccion).join('')}
    <details class="historial"><summary>Qué queda fuera: ${plural(n, 'moción', 'mociones')}, ${sin ? `${sin} sin clasificar` : 'ninguna sin clasificar'}</summary>
      <p class="meta">Por tipo oficial, que no se cambia.</p>
      <ul class="lista">${otras.map((x) => `<li><b>${x.n.toLocaleString('es-CO')}</b> · ${esc(u.legible(x.tipo))}<br><span class="meta">${x.motivo}${x.ids.length ? ` ${x.ids.map((id) => `<a href="${u.enlace(id)}">Moción ${u.numero(id)}</a>`).join(', ')}` : ''}</span></li>`).join('')}</ul></details></div>`;
}
export function montar(raiz, xs, u) {
  if (!raiz) return;
  const $ = (s) => raiz.querySelector(s), campos = { q: $('[data-q]'), mec: $('[data-mec]'), desde: $('[data-desde]'), hasta: $('[data-hasta]') };
  const familias = Object.entries(FAMILIAS).map(([k, F]) => {
    const caja = $(`[data-familia="${k}"]`), nav = caja.querySelector('.paginas');
    return { k, F, caja, lista: caja.querySelector('[data-lista]'), pag: nav && u.paginador(nav, 10), nav };
  });
  const pintar = () => {
    const v = Object.fromEntries(Object.entries(campos).map(([k, x]) => [k, x.value])), hall = filtrar(xs, v, u.norm);
    $('[data-cuenta]').textContent = `${hall.length} de ${plural(xs.length, 'moción', 'mociones')}`;
    $('[data-quitar]').hidden = !Object.values(v).some(Boolean);
    for (const { k, F, caja, lista, pag, nav } of familias) {
      caja.hidden = !!v.mec && (v.mec === 'investigadora') !== (k === 'investigadora');
      if (!lista) continue;
      const suyos = hall.filter(F.es);
      lista.innerHTML = suyos.length ? `<div class="tabla"><table class="fis-tabla"><thead><tr>${F.cab.map((t) => `<th>${t}</th>`).join('')}</tr></thead><tbody>${suyos.map((x) => fila(x, u)).join('')}</tbody></table></div>`
        : `<p class="meta">${F.nada}</p>`;
      nav.hidden = !suyos.length;
      pag.aplicar([...lista.querySelectorAll('tbody tr')], true);
    }
  };
  campos.q.addEventListener('input', pintar);
  for (const k of ['mec', 'desde', 'hasta']) campos[k].addEventListener('change', pintar);
  $('[data-quitar]').addEventListener('click', () => { for (const x of Object.values(campos)) x.value = ''; pintar(); campos.q.focus(); });
  pintar();
}

// ---------- El bloque de la ficha ----------
const PASOS = [['admision', 'Admisión a debate'], ['fondo', 'Decisión de fondo'], ['mesa', 'Propuesta de la Mesa o la Presidencia'], ['otra', 'Otras votaciones'],
  ['citacion', 'Citación'], ['concurrencia', 'Concurrencia acreditada'], ['cierre', 'Cierre']];
const AYUDA_DETALLE = `<p><b>Admisión a debate</b>: el Pleno acepta tratar la moción. No es aprobarla. <b>Decisión de fondo</b>: vota lo que la moción pide. Una <b>propuesta de la Mesa o la Presidencia</b>, por ejemplo la fecha de la cita, se vota aparte.</p>
  <p><b>Resultado</b>: el que declara el Diario de los Debates u otra fuente oficial, nunca el estado del portal.</p>
  <p><b>Citación, concurrencia y cierre</b>: registros del portal, con su texto. La fecha es la del registro, que puede ser posterior al hecho.</p>
  <p><b>No consta</b>: el expediente no trae ese registro. No quiere decir que no ocurriera ni que alguien incumpliera.</p>`;
export function detalle(id, mociones, hitos, u) {
  const m = mociones[id], f = hitos[id].fis, { esc } = u;
  const voto = (ev) => {
    const e = u.votacion(ev);
    return e && `<a href="${u.enlaceVotacion(e)}">${u.dia(e.fecha)}, ${e.hora}</a> · ${u.resultado(e)}<br><span class="meta">${[u.fuente(e), u.portal(m, e)].filter(Boolean).join(' ')}</span>`;
  };
  const texto = (r) => (r.x ? `«${esc(u.legible(r.x))}»` : `«${esc(u.legible(r.e))}»`);
  const registro = (r, que = '') => `${que ? `<b>${que}</b> · ` : ''}${u.dia(r.f)}, ${r.h}: ${texto(r)}<br>
    <span class="meta">Registro ${esc(r.s)} del <a href="${esc(m.url)}">portal de mociones</a>${r.p ? ` · <a href="${esc(r.p[1])}" aria-label="Documento del registro ${esc(r.s)}">Documento</a>` : ''}</span>`;
  const enOtra = concurreEn(id, hitos).map((k) => `En esta moción no consta. Se trató junto con la <a href="${u.enlace(k)}">moción ${u.numero(k)}</a>, donde sí consta: ${u.dia(hitos[k].fis.conc[0].f)}, ${hitos[k].fis.conc[0].h}, ${texto(hitos[k].fis.conc[0])}`);
  const que = {
    citacion: (f.cita || []).map((r) => registro(r, r.k === 'propuesta' ? 'Fecha propuesta' : 'Fecha acordada')),
    concurrencia: f.conc ? f.conc.map((r) => registro(r)) : enOtra,
    cierre: f.cierre ? [registro(f.cierre)] : [],
  };
  const filas = PASOS.map(([k, t]) => {
    const xs = que[k] || (f.votos || []).filter((v) => v[1] === k).map((v) => voto(v[0])).filter(Boolean);
    if (!xs.length && !f.etapas.includes(k)) return '';
    return `<div><dt>${t}</dt>${xs.length ? xs.map((x) => `<dd>${x}</dd>`).join('') : '<dd class="meta">No consta.</dd>'}</div>`;
  }).join('');
  const control = f.mec !== 'investigadora';
  return `${u.titulo('h2', control ? 'De la solicitud a la comparecencia' : 'De la solicitud a la decisión', AYUDA_DETALLE)}
    <p><b>${MECANISMOS[f.mec]}</b>. ${control ? `Autoridad: ${autoridad(f, esc)}.` : 'Es un pedido: una comisión solicitada no es una comisión constituida.'}</p>
    <dl class="fis-pasos">${filas}</dl>`;
}
