// Hoja de vida declarada ante el JNE (EG 2026). Se carga solo al abrir Trayectoria; el navegador no consulta al JNE.
const PORTAL = 'https://plataformaelectoral.jne.gob.pe/';
const ARTICULO = { Senado: 'al', 'Cámara de Diputados': 'a la' };
const VISIBLES = 6;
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

function lista(items) {
  if (items.length <= VISIBLES + 2) return `<ol class="djhv">${items.join('')}</ol>`;
  return `<ol class="djhv">${items.slice(0, VISIBLES).join('')}</ol>
    <details class="djhv-mas"><summary>Ver ${items.length - VISIBLES} más</summary><ol class="djhv">${items.slice(VISIBLES).join('')}</ol></details>`;
}

function item(fecha, titulo, debajo, meta) {
  return `<li><span>${fecha}</span><div><strong>${titulo}</strong>${debajo ? `<br>${debajo}` : ''}${meta ? `<div class="meta">${meta}</div>` : ''}</div></li>`;
}

function intervalo(x) {
  if (x.desde && x.vigente) return `${x.desde}–hasta la declaración`;
  if (x.desde && x.hasta && x.desde !== x.hasta) return `${x.desde}–${x.hasta}`;
  if (x.desde && x.hasta) return `${x.desde}`;
  if (x.desde) return `Desde ${x.desde}`;
  if (x.hasta) return `Hasta ${x.hasta}`;
  return x.vigente ? 'Hasta la declaración' : '—';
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
    const filas = b.filas.filter((x) => niveles.includes(x.nivel)).sort((x, y) => (y.anio || 0) - (x.anio || 0));
    if (!filas.length) return '';
    const items = filas.map((x) => item(x.anio || '—', esc(x.detalle || 'Sin carrera declarada'), esc(x.institucion),
      [...condicion(x).map(esc), pagina(h, x, esc)].filter(Boolean).join(' · ')));
    return `<h3>${titulo}</h3>${lista(items)}`;
  }).join('');
  return `<h2>Formación académica</h2>${grupos}${corregida(b, esc)}${basica}`;
}

function experiencia(h, esc) {
  const b = h.experiencia;
  if (b.estado !== 'declarado') return `<h2>Experiencia laboral</h2>${aviso('experiencia', b, esc)}`;
  const filas = [...b.filas].sort((x, y) => (!!y.vigente - !!x.vigente) || (y.hasta || y.desde || 0) - (x.hasta || x.desde || 0) || (y.desde || 0) - (x.desde || 0));
  return `<h2>Experiencia laboral</h2>${lista(filas.map((x) => item(esc(intervalo(x)), esc(x.detalle || 'Ocupación no especificada'),
    esc(x.institucion), pagina(h, x, esc))))}${corregida(b, esc)}`;
}

function politica(h, esc) {
  const b = h.politica;
  if (b.estado !== 'declarado') return `<h2>Trayectoria política previa</h2>${aviso('politica', b, esc)}`;
  const partes = POLITICA.map(([tipo, titulo]) => {
    const filas = b.filas.filter((x) => x.tipo === tipo)
      .sort((x, y) => (!!y.vigente - !!x.vigente) || (y.hasta || y.desde || y.anio || 0) - (x.hasta || x.desde || x.anio || 0));
    if (!filas.length) return '';
    const items = filas.map((x) => (tipo === 'renuncia'
      ? item(x.anio || '—', esc(x.institucion), '', pagina(h, x, esc))
      : item(esc(intervalo(x)), esc(x.detalle || 'Cargo no especificado en la declaración'), esc(x.institucion),
        [x.sin_fechas ? 'Sin fechas interpretables en la declaración' : '',
          x.cargo_solo_digital && x.detalle ? 'Cargo según la tabla digital; el PDF no marca ninguna casilla' : '',
          pagina(h, x, esc)].filter(Boolean).join(' · '))));
    return `<h3>${titulo}</h3>${lista(items)}`;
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
