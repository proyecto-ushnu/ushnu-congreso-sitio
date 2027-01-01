// Hoja de vida declarada ante el JNE (EG 2026). Se carga solo al abrir Trayectoria; el navegador no consulta al JNE.
const PORTAL = 'https://plataformaelectoral.jne.gob.pe/';
const ARTICULO = { Senado: 'al', 'Cámara de Diputados': 'a la' };
const GRUPOS = [['Posgrado', ['posgrado', 'otro_posgrado']], ['Universitarios', ['universitario']],
  ['Técnicos y no universitarios', ['tecnico', 'no_universitario']]];
const POLITICA = [['eleccion', 'Cargos de elección popular'], ['partidario', 'Cargos partidarios'],
  ['renuncia', 'Renuncias a organizaciones políticas']];
const ESTADO = {
  no_declaro: { formacion: 'No declaró estudios técnicos, universitarios ni de posgrado.', otro: 'No declaró información en esta sección.' },
  no_disponible: 'Sin información en la fuente.',
  discrepante: 'La tabla digital del JNE y el PDF no coinciden en esta sección; queda pendiente de revisión.',
};

function pagina(h, x, esc) {
  return h.documento && x.pagina ? `<a href="${esc(h.documento.url)}#page=${x.pagina}">p. ${x.pagina}</a>` : '';
}

const clave = (t) => (t || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toUpperCase().replace(/[^A-Z0-9]+/g, ' ').trim();

function agrupar(filas, llave) {
  const grupos = new Map();
  for (const x of filas) {
    const k = llave(x);
    if (!grupos.has(k)) grupos.set(k, []);
    grupos.get(k).push(x);
  }
  return [...grupos.values()];
}

function intervalo(x) {
  if (x.desde && x.vigente) return `${x.desde}–hasta la declaración`;
  if (x.desde && x.hasta && x.desde !== x.hasta) return `${x.desde}–${x.hasta}`;
  if (x.desde && x.hasta) return `${x.desde}`;
  if (x.desde) return `Desde ${x.desde}`;
  if (x.hasta) return `Hasta ${x.hasta}`;
  return x.vigente ? 'Hasta la declaración' : 'Sin fechas';
}

function condicion(x) {
  const partes = [];
  if (x.nivel === 'no_universitario') partes.push('No universitario');
  if (x.nivel === 'otro_posgrado') partes.push('Otro estudio de posgrado');
  if (x.concluido === false) partes.push('No concluidos');
  else if (x.concluido === true) partes.push(x.egresado === true ? 'Concluidos · egresado' : 'Concluidos');
  if (x.grado === 'doctor') partes.push('grado de doctor declarado');
  else if (x.grado === 'maestro') partes.push('grado de maestro declarado');
  else if (x.grado) partes.push(x.grado);
  return partes;
}

// Línea de tiempo: una fila por cargo u ocupación (los periodos repetidos van en la misma fila), agrupadas por
// institución; las barras comparten un eje de años. «Hasta la declaración» termina en el año en que se declaró.
const anioRef = (h) => +((h.declaracion || h.consulta || '').slice(0, 4)) || new Date().getFullYear();
const ini = (x) => x.desde || x.hasta || null;
const finDe = (ref) => (x) => (x.vigente ? Math.max(ref, x.desde || ref) : x.hasta || x.desde || null);

// Un mismo eje para experiencia y cargos, para poder compararlos.
function rango(h) {
  const fin = finDe(anioRef(h));
  const filas = [...(h.experiencia.filas || []), ...(h.politica.filas || []).filter((x) => x.tipo !== 'renuncia')].filter(ini);
  return filas.length ? [Math.min(...filas.map(ini)), Math.max(...filas.map(fin))] : null;
}

// Periodos contiguos o solapados del mismo cargo se leen como uno («2020–2025 · 4 periodos declarados»).
function resumenPeriodos(periodos, fin) {
  const tramos = [];
  for (const x of periodos) {
    const a = ini(x), z = fin(x), u = tramos[tramos.length - 1];
    const solo = !x.desde || (!x.hasta && !x.vigente);
    if (u && a && u.z && !solo && !u.solo && a <= u.z + 1) {
      u.z = Math.max(u.z, z); u.n += 1; u.vigente = u.vigente || x.vigente;
    } else tramos.push({ a, z, n: 1, vigente: x.vigente, solo, x });
  }
  const fechados = tramos.filter((t) => t.a);
  const texto = fechados.map((t) => (t.n === 1 ? intervalo(t.x)
    : `${t.a}–${t.vigente ? 'hasta la declaración' : t.z}`)).join(', ');
  return { texto: periodos.length > tramos.length ? `${texto} (${periodos.length} periodos declarados)` : texto, tramos: fechados };
}

function paginas(h, filas, esc) {
  if (!h.documento) return '';
  const ps = [...new Set(filas.map((x) => x.pagina).filter(Boolean))].sort((a, b) => a - b);
  return ps.map((n, i) => `<a href="${esc(h.documento.url)}#page=${n}">${i ? '' : ps.length > 1 ? 'pp. ' : 'p. '}${n}</a>`).join(', ');
}

function cronologia(filas, h, esc, notas = () => []) {
  const fin = finDe(anioRef(h));
  const fechadas = filas.filter((x) => ini(x));
  const [min, max] = rango(h) || [0, 0];
  const span = max - min + 1;
  const pos = (y) => ((y - min) / span) * 100;
  const paso = span <= 8 ? 1 : span <= 16 ? 2 : span <= 40 ? 5 : 10;
  const marcas = [];
  for (let y = Math.ceil(min / paso) * paso; y <= max; y += paso) marcas.push(y);
  const reja = marcas.map((y) => `<i style="left:${pos(y)}%"></i>`).join('');
  const eje = `<div class="tl-fila tl-eje" aria-hidden="true"><div></div><div class="tl-pista">${marcas.map((y) => `<span class="${pos(y) < 6 ? 'ini' : pos(y) > 90 ? 'fin' : ''}" style="left:${pos(y)}%">${y}</span>`).join('')}</div></div>`;
  const ultimo = (xs) => Math.max(...xs.map((x) => fin(x) || 0));
  const instituciones = agrupar(filas, (x) => clave(x.institucion)).sort((a, b) => ultimo(b) - ultimo(a));
  const cuerpo = instituciones.map((grupo) => {
    const roles = agrupar(grupo, (x) => clave(x.detalle)).sort((a, b) => ultimo(b) - ultimo(a));
    const filasHtml = roles.map((rol) => {
      const periodos = [...rol].sort((a, b) => (ini(a) || 0) - (ini(b) || 0));
      const x0 = periodos[0];
      const { texto, tramos } = resumenPeriodos(periodos, fin);
      const barras = tramos.map((t) => `<b class="${t.vigente ? 'vigente' : ''}${t.solo ? ' punto' : ''}" style="left:${pos(t.a)}%;width:${t.solo ? 0 : ((t.z - t.a + 1) / span) * 100}%" title="${esc(`${x0.detalle || ''} · ${x0.institucion} · ${t.n === 1 ? intervalo(t.x) : `${t.a}–${t.vigente ? 'hasta la declaración' : t.z}`}`)}"></b>`).join('');
      const meta = [texto, ...notas(x0), paginas(h, periodos, esc)].filter(Boolean).join(' · ');
      return `<div class="tl-fila"><div class="tl-etq"><strong>${esc(x0.detalle || 'Sin especificar')}</strong><span class="meta">${meta}</span></div><div class="tl-pista">${reja}${barras}</div></div>`;
    }).join('');
    return `<div class="tl-grupo"><div class="tl-inst">${esc(grupo[0].institucion)}</div>${filasHtml}</div>`;
  }).join('');
  return fechadas.length ? `<div class="tl">${eje}${cuerpo}</div>` : `<div class="tl">${cuerpo}</div>`;
}

function estudios(filas, h, esc) {
  const instituciones = agrupar([...filas].sort((a, b) => (b.anio || 0) - (a.anio || 0)), (x) => clave(x.institucion));
  return `<ul class="fm">${instituciones.map((grupo) => `<li><div class="tl-inst">${esc(grupo[0].institucion)}</div><ul>${grupo.map((x) =>
    `<li><strong>${esc(x.detalle || 'Sin carrera declarada')}</strong> <span class="meta">${[x.anio, ...condicion(x).map(esc), pagina(h, x, esc)].filter(Boolean).join(' · ')}</span></li>`).join('')}</ul></li>`).join('')}</ul>`;
}

function aviso(seccion, b, esc) {
  if (b.estado === 'pendiente') {
    return `<p class="meta">El JNE corrigió esta sección mediante anotación marginal (${b.anotaciones.map(esc).join('; ')}). Ushnu aún no ha incorporado la versión corregida: <a href="${PORTAL}">consúltala en la Plataforma Electoral</a>.</p>`;
  }
  const t = ESTADO[b.estado];
  return `<p class="meta">${esc(typeof t === 'object' ? t[seccion] || t.otro : t || 'Sección pendiente de lectura.')}</p>`;
}

function corregida(b, esc) {
  return b.anotaciones?.length && b.estado !== 'pendiente'
    ? `<p class="meta">Incluye la corrección del JNE por anotación marginal (${b.anotaciones.map(esc).join('; ')}).</p>` : '';
}

function formacion(h, esc) {
  const b = h.formacion;
  const basica = h.basica && h.basica.secundaria !== undefined
    ? `<p class="meta">Educación básica: secundaria ${h.basica.secundaria ? 'completa' : 'incompleta'}.</p>` : '';
  if (b.estado !== 'declarado') return `<h2>Formación académica</h2>${aviso('formacion', b, esc)}${corregida(b, esc)}${basica}`;
  const grupos = GRUPOS.map(([titulo, niveles]) => {
    const filas = b.filas.filter((x) => niveles.includes(x.nivel));
    return filas.length ? `<h3>${titulo}</h3>${estudios(filas, h, esc)}` : '';
  }).join('');
  return `<h2>Formación académica</h2>${grupos}${corregida(b, esc)}${basica}`;
}

function experiencia(h, esc) {
  const b = h.experiencia;
  if (b.estado !== 'declarado') return `<h2>Experiencia laboral</h2>${aviso('experiencia', b, esc)}`;
  return `<h2>Experiencia laboral</h2>${cronologia(b.filas, h, esc)}${corregida(b, esc)}`;
}

function politica(h, esc) {
  const b = h.politica;
  if (b.estado !== 'declarado') return `<h2>Trayectoria política previa</h2>${aviso('politica', b, esc)}`;
  const notas = (x) => [x.sin_fechas ? 'sin fechas interpretables en la declaración' : '',
    x.cargo_solo_digital && x.detalle ? 'cargo según la tabla digital; el PDF no marca ninguna casilla' : ''].filter(Boolean);
  const partes = POLITICA.map(([tipo, titulo]) => {
    const filas = b.filas.filter((x) => x.tipo === tipo);
    if (!filas.length) return '';
    if (tipo === 'renuncia') {
      const items = [...filas].sort((a, b2) => (b2.anio || 0) - (a.anio || 0)).map((x) =>
        `<li><strong>${esc(x.institucion)}</strong> <span class="meta">${[x.anio, pagina(h, x, esc)].filter(Boolean).join(' · ')}</span></li>`);
      return `<h3>${titulo}</h3><ul class="fm renuncias">${items.join('')}</ul>`;
    }
    const sinCargo = filas.map((x) => (x.detalle ? x : { ...x, detalle: 'Cargo no especificado en la declaración' }));
    return `<h3>${titulo}</h3>${cronologia(sinCargo, h, esc, notas)}`;
  }).join('');
  return `<h2>Trayectoria política previa</h2>${partes}${corregida(b, esc)}`;
}

function candidatura(c) {
  const cargo = /vicepresidencia/.test(c.cargo) ? c.cargo.toLowerCase() : c.cargo;
  return `${ARTICULO[c.cargo] || 'a la'} ${cargo}`;
}

function enumerar(xs) {
  return xs.length > 1 ? `${xs.slice(0, -1).join(', ')} y ${xs[xs.length - 1]}` : xs[0] || '';
}

export function render(registro, esc, fecha) {
  if (registro?.estado !== 'confirmada') {
    const motivo = registro?.estado === 'identidad_pendiente'
      ? 'Hoja de vida electoral: la identidad está pendiente de confirmación.'
      : 'Hoja de vida electoral: Ushnu aún no la ha incorporado.';
    return { cuerpo: '', fuentes: `<li>${motivo} <a href="${PORTAL}">Plataforma Electoral del JNE</a>.</li>` };
  }
  const h = registro.hoja;
  const doc = h.documento
    ? `<a href="${esc(h.documento.url)}">PDF original</a> (${h.documento.paginas} páginas) y tabla digital de la <a href="${PORTAL}">Plataforma Electoral</a>`
    : `tabla digital de la <a href="${PORTAL}">Plataforma Electoral</a>; el JNE no ofrece el PDF de esta declaración`;
  const fuentes = `<li>Hoja de vida presentada al JNE para su candidatura ${enumerar(h.candidaturas.map((c) => candidatura({ cargo: esc(c.cargo) })))} por ${esc(h.partido)}: ${doc}.
      ${h.declaracion ? `Terminada de llenar el ${fecha(h.declaracion)}. ` : ''}Consultada el ${fecha(h.consulta)}.</li>
    <li class="meta">Información declarada por el candidato ante el Jurado Nacional de Elecciones para las elecciones generales de 2026. Corresponde a la fecha de presentación de su hoja de vida y no constituye una verificación independiente de los méritos declarados.</li>`;
  return { cuerpo: formacion(h, esc) + experiencia(h, esc) + politica(h, esc), fuentes };
}

export async function cargar(camara, id, esc, fecha) {
  const r = await fetch(`datos/${camara}-djhv.json`, { cache: 'no-cache' });
  if (!r.ok && r.status !== 404) throw new Error('DJHV');
  return render(r.ok ? (await r.json())[id] : null, esc, fecha);
}
