/* Rankings: el bloque de Análisis (tres gráficos de cinco) y la página con la lista completa.
   app.js lo carga aparte y le pasa los datos y sus propias funciones (`u`): las inasistencias, los autores y la cohesión no se
   vuelven a calcular aquí. Reglas (HOJA-DE-RUTA.md, U36): una medida por ranking, sin nota global; empates que comparten puesto. */

// ---------- Funciones puras (pruebas/test_rankings.py) ----------

// Puestos seguidos: los empatados comparten el suyo y después viene el siguiente número (1, 2, 2, 3). Entre empatados, por nombre.
export function puestos(xs, asc = false) {
  const s = asc ? 1 : -1;
  const orden = [...xs].sort((a, b) => s * (a.v - b.v) || a.nombre.localeCompare(b.nombre, 'es', { numeric: true }));
  let puesto = 0;
  return orden.map((x, k) => { if (!k || x.v !== orden[k - 1].v) puesto++; return { ...x, puesto }; });
}
// Los n primeros y todos los que empatan con el último. Si así pasan de `max` (hay empates de decenas), solo los n y cuántos más hay.
export function primeros(filas, n = 5, max = 15) {
  const ver = filas.slice(0, n), ultimo = ver[ver.length - 1], mas = filas.slice(n).filter((f) => f.v === ultimo.v);
  return n + mas.length <= max ? { ver: [...ver, ...mas], empatan: 0 } : { ver, empatan: mas.length };
}
// ¿Hay bastante para ordenar? Al menos una autoría por miembro de la cámara, en promedio: con menos, casi todos tendrían cero o uno.
export const alcanza = (autorias, miembros) => autorias >= miembros;

// Autores de cada fila (proyecto o moción), por persona y por bancada. Lo que firman varios de una bancada le cuenta una vez.
export function contar(filas, autores, bancada) {
  const personas = new Map(), bancadas = new Map();
  let autorias = 0;
  const poner = (m, k, f) => { if (!m.has(k)) m.set(k, []); m.get(k).push(f); };
  for (const f of filas) {
    const quienes = [...new Set(autores(f))];
    autorias += quienes.length;
    quienes.forEach((i) => poner(personas, i, f));
    new Set(quienes.map(bancada).filter(Boolean)).forEach((s) => poner(bancadas, s, f));
  }
  return { personas, bancadas, autorias };
}

// Un CSV que se abre bien en una hoja de cálculo: con comillas donde hacen falta y sin que un texto se lea como fórmula.
export const csv = (filas) => '\ufeff' + filas.map((f) => f.map((x) => {
  const t = typeof x === 'string' && /^[=+\-@\t\r]/.test(x) ? `'${x}` : String(x ?? '');
  return /[",\n\r]/.test(t) ? `"${t.replace(/"/g, '""')}"` : t;
}).join(',')).join('\r\n') + '\r\n';

// Los envíos a comisión que acabaron en dictamen. El que propone el archivo y el dictamen en minoría no cuentan: no sacan adelante el proyecto.
export const conDictamen = (envios) => envios.filter((k) => k[3].some(([, que]) => que === 'Dictamen'));
export const diasEntre = (a, b) => Math.round((Date.parse(b) - Date.parse(a)) / 864e5);

// Mínimos, fijados antes de ver quién sale: votaciones para un porcentaje de una persona, proyectos recibidos para el de una comisión y
// comisiones que tienen que llegar a eso para que haya algo que ordenar.
export const MINIMOS = { votaciones: 20, recibidos: 20, comisiones: 3 };

// ---------- Qué mide cada ranking ----------

// t: el nombre en el selector; mas/menos: el título según el orden; no: lo que no mide, siempre a la vista. para: p, parlamentarios;
// b, bancadas; c, comisiones, proyectos y votaciones. de: sobre qué se calcula; pct: manda el porcentaje. nota: el título de la cifra que acompaña.
export const RANKINGS = {
  jornadas: { t: 'Inasistencias, por jornada', mas: 'Más inasistencias al Pleno', menos: 'Menos inasistencias al Pleno', col: 'Jornadas a las que faltó', de: 'jornadas', nota: 'Con licencia',
    no: 'No dice por qué faltó: puede haber motivos que el acta no recoge.',
    ayuda: '<p>Jornadas del Pleno en que figura <b>ausente en todos</b> los llamados de lista. Si estuvo en alguno, no cuenta. Las licencias van aparte y no son inasistencias, y las constancias de asistencia del acta ya están aplicadas.</p><p>Se ordena por la parte de las jornadas que le tocaron. Es el mismo cálculo de «Más inasistencias», en Asistencia. En las bancadas se suman las de sus miembros.</p>' },
  llamados: { t: 'Inasistencias, por llamado de lista', mas: 'Más ausencias en los llamados de lista', menos: 'Menos ausencias en los llamados de lista', col: 'Llamados en que estuvo ausente', de: 'llamados', nota: 'Con licencia',
    no: 'No dice por qué faltó: puede haber motivos que el acta no recoge.',
    ayuda: '<p>Cada pase de lista del Pleno cuenta una vez: quien llega tarde o se va antes suma una ausencia por cada llamado que se perdió. Las licencias van aparte y no son inasistencias, y las constancias de asistencia del acta ya están aplicadas.</p><p>Se ordena por la parte de los llamados que le tocaron. Es el mismo cálculo de «Más inasistencias», en Asistencia. En las bancadas se suman los de sus miembros.</p>' },
  sinvotar: { t: 'Votaciones en que no votó', mas: 'Más votaciones sin votar', menos: 'Menos votaciones sin votar', col: 'Sin votar', de: 'votaciones', pct: true, nota: 'Estando presente',
    no: 'No dice por qué no votó: puede haber motivos que el acta no recoge.',
    ayuda: `<p>Votaciones del Pleno en que figura <b>ausente</b> o <b>sin respuesta</b>, sobre las que le tocaron. Abstenerse es votar. No cuentan aquellas en que tenía licencia o presidía. «Estando presente» son las que figuran sin respuesta.</p><p>Se ordena por porcentaje, con al menos ${MINIMOS.votaciones} votaciones. Cuentan los votos consolidados: el registro electrónico más las constancias del acta.</p>` },
  disidencia: { t: 'Votos distintos de su bancada', mas: 'Más votos distintos de su bancada', menos: 'Menos votos distintos de su bancada', col: 'Votos distintos', de: 'votaciones', pct: true, para: 'p',
    no: 'No es un mérito ni una falta: solo dice cuánto se aparta.',
    ayuda: `<p>Votaciones en que votó Sí, No o Abstención y no coincidió con la mayoría del <b>resto</b> de su bancada: su propio voto no cuenta para esa mayoría. Si el resto empata, la votación no entra.</p><p>Se ordena por porcentaje, con al menos ${MINIMOS.votaciones} votaciones comparables. Es lo contrario de «Coincidencia con su bancada», en Parlamentarios.</p>` },
  proyectos: { t: 'Proyectos de ley presentados', mas: 'Más proyectos presentados', menos: 'Menos proyectos presentados', col: 'Proyectos', clase: 'proyectos',
    no: 'No dice si son buenos ni si avanzaron.',
    ayuda: '<p>Proyectos de ley en que figura como <b>autor principal</b> según el SPLEY. No cuentan las coautorías ni las adhesiones.</p>' },
  dictamen: { t: 'Proyectos con dictamen', mas: 'Más proyectos con dictamen', menos: 'Menos proyectos con dictamen', col: 'Con dictamen', clase: 'proyectos', nota: 'Presentados',
    no: 'Que un proyecto avance depende también de la comisión y de la mayoría.',
    ayuda: '<p>Proyectos de los que es <b>autor principal</b> y que ya tienen dictamen de una comisión para seguir adelante, aunque después no se aprueben. No cuentan los dictámenes que proponen el archivo ni los de minoría.</p><p>Se ordena por cantidad, con los presentados al lado. No es una tasa de éxito: los más recientes aún no han tenido tiempo.</p>' },
  mociones: { t: 'Mociones, sin las declarativas', mas: 'Más mociones, sin las declarativas', menos: 'Menos mociones, sin las declarativas', col: 'Mociones', clase: 'mociones',
    no: 'No dice si se admitieron ni qué lograron.',
    ayuda: '<p>Mociones de control político (interpelación, invitación o censura) y para formar comisiones especiales o de investigación. Quedan fuera las <b>declarativas</b>: los saludos y los pedidos de interés nacional, que son la gran mayoría.</p><p>Cuentan sus autores, los marcados «(P)» en el portal. Una moción con varios autores cuenta para cada uno.</p>' },
  control: { t: 'Mociones de control político', mas: 'Más mociones de control político', menos: 'Menos mociones de control político', col: 'Mociones', clase: 'mociones',
    no: 'No dice si se admitieron ni qué lograron.',
    ayuda: '<p>Mociones de interpelación, invitación a informar, censura o vacancia. Son pocas y las firman muchos, así que hay muchos empates.</p><p>Cuentan sus autores, los marcados «(P)» en el portal. Una moción con varios autores cuenta para cada uno.</p>' },
  'mociones-todas': { t: 'Mociones, todas', mas: 'Más mociones presentadas', menos: 'Menos mociones presentadas', col: 'Mociones', clase: 'mociones', nota: 'Declarativas',
    no: 'Casi todas son saludos. Sin ellos, el orden es otro.',
    ayuda: '<p>Todas las mociones, también las <b>declarativas</b>: los saludos y los pedidos de interés nacional. Junto a cada cifra se dice cuántas lo son.</p><p>Cuentan sus autores, los marcados «(P)» en el portal. Una moción con varios autores cuenta para cada uno.</p>' },
  intervenciones: { t: 'Intervenciones en el Pleno', mas: 'Más intervenciones en el Pleno', menos: 'Menos intervenciones en el Pleno', col: 'Intervenciones', nota: 'Palabras',
    no: 'Una interrupción breve cuenta igual que un discurso: mira también las palabras.',
    ayuda: '<p>Veces que tomó la palabra en el Pleno según el Diario de los Debates, también en la otra cámara. No cuenta lo que dijo al presidir la sesión. Solo están las sesiones cuyo Diario ya se publicó.</p>' },
  visitas: { t: 'Visitas registradas', mas: 'Más visitas registradas', menos: 'Menos visitas registradas', col: 'Visitas',
    no: 'No dice de qué se habló ni prueba influencia.',
    ayuda: '<p>Ingresos anotados en el registro de visitas del Congreso para ver al parlamentario o a su despacho. No cuentan los invitados a eventos ni las reuniones fuera de los edificios del Congreso.</p>' },
  cohesion: { t: 'Cohesión al votar', mas: 'Bancadas más unidas al votar', menos: 'Bancadas menos unidas al votar', col: 'Votos con la mayoría', de: 'votos', para: 'b',
    no: 'Votar unidos no es mejor ni peor.',
    ayuda: '<p>Parte de los votos de sus miembros que coincidieron con la mayoría de su bancada, en las votaciones informativas de todo el periodo. Es la «Cohesión interna» de la tabla de bancadas de esta misma sección. No entran las bancadas con un solo miembro.</p>' },
  comisiones: { t: 'Comisiones: proyectos con dictamen', mas: 'Comisiones que más dictaminan', menos: 'Comisiones que menos dictaminan', col: 'Con dictamen', de: 'proyectos', pct: true, para: 'c', nombre: 'Comisión',
    no: 'Las que reciben muchos proyectos de golpe, o recientes, salen perdiendo.',
    ayuda: `<p>De los proyectos que recibió cada comisión, cuántos tienen ya un dictamen <b>suyo</b> para seguir adelante. No cuentan los dictámenes que proponen el archivo ni los de minoría. Un proyecto enviado a dos comisiones cuenta como recibido en las dos, y como dictaminado solo en la que dictaminó.</p><p>Se ordena por porcentaje. Solo entran las comisiones que recibieron ${MINIMOS.recibidos} proyectos o más.</p>` },
  espera: { t: 'Proyectos que esperan en comisión', mas: 'Proyectos que más llevan en comisión', menos: 'Proyectos que menos llevan en comisión', col: 'Días', para: 'c', nombre: 'Proyecto', sub: 'Comisión', unidad: 'días',
    no: 'No dice por qué esperan ni si deberían avanzar.',
    ayuda: '<p>Días desde que el proyecto llegó a su primera comisión hasta la fecha de los datos, si hoy sigue en comisión. Son días corridos. En los que vienen del periodo 2021-2026, se cuenta desde que llegaron en este.</p>' },
  renidas: { t: 'Votaciones más reñidas', mas: 'Votaciones más reñidas', menos: 'Votaciones menos reñidas', col: 'Diferencia', para: 'c', nombre: 'Votación', sub: 'Fecha y resultado', alReves: true,
    no: 'Algunas necesitan más que la mayoría simple: poca diferencia no siempre es poco margen.',
    ayuda: '<p>Diferencia entre los votos Sí y No de cada votación del Pleno, con los votos consolidados: el registro electrónico más las constancias del acta. Las abstenciones no entran en la diferencia. No figuran las votaciones cuyo recuento está por revisar.</p>' },
};
export const paraQuien = (quien) => Object.keys(RANKINGS).filter((k) => !RANKINGS[k].materia && (RANKINGS[k].para || 'pb').includes(quien));

// Un ranking de proyectos por cada materia (materia-EDU…). Se ofrecen solo los que llegan al mínimo de siempre, una autoría por miembro;
// con un enlace directo a cualquier otra, la página dice por qué no hay ranking.
export function ponerMaterias(nombres, ayudaMaterias = '') {
  for (const [k, n] of Object.entries(nombres)) {
    RANKINGS[`materia-${k}`] = { t: `Proyectos de ley: ${n}`, corta: n, mas: `Más proyectos: ${n}`, menos: `Menos proyectos: ${n}`, col: 'Proyectos', clase: 'proyectos', materia: k, nota: 'Presentados',
      no: 'La materia la asigna un programa, que a veces se equivoca: uno o dos proyectos de diferencia dicen poco.',
      ayuda: `<p>Proyectos de esta materia en que figura como <b>autor principal</b> según el SPLEY, con el total de los que presentó al lado. No dice si está a favor o en contra de algo.</p><p>Solo se ofrecen las materias con bastantes proyectos: en promedio, al menos una autoría por miembro de la cámara.</p>${ayudaMaterias}` };
  }
}
const ofrecidas = new WeakMap();
export function materiasCon(d, R, u) {
  if (!R?.mat) return [];
  if (!ofrecidas.has(R.mat)) ofrecidas.set(R.mat, Object.keys(R.mat.nombres).map((k) => `materia-${k}`).filter((id) => !calcular(d, R, id, 'p', false, u).motivo).sort((a, b) => RANKINGS[a].corta.localeCompare(RANKINGS[b].corta, 'es')));
  return ofrecidas.get(R.mat);
}
// Las opciones del selector: las de siempre y, aparte, las materias. `elegida` sale siempre, aunque hoy no llegue al mínimo.
function opciones(d, R, quien, elegida, valor, u) {
  const una = (k) => `<option value="${valor(k)}"${k === elegida ? ' selected' : ''}>${u.esc(RANKINGS[k].corta || RANKINGS[k].t)}</option>`;
  const mat = quien === 'c' ? [] : materiasCon(d, R, u), todas = RANKINGS[elegida].materia && !mat.includes(elegida) ? [...mat, elegida] : mat;
  return paraQuien(quien).map(una).join('') + (todas.length ? `<optgroup label="Proyectos de una materia">${todas.map(una).join('')}</optgroup>` : '');
}

/* Las filas de un ranking: {xs, motivo}. Cada x: id, nombre, v (lo que ordena), n (la cantidad), de (sobre cuántas) y, según el
   caso, nota (texto junto a la cifra) y prueba (lo que cuenta). `motivo`: por qué no hay ranking. `porM`: bancadas, por miembro.
   `todos`: también quien no llega al mínimo; lo usa la lista de una bancada, para que sus miembros sumen la cifra. */
export function calcular(d, R, id, quien, porM, u, todos = false) {
  if (quien === 'c') return deLaCamara(d, R, id, u);
  const q = RANKINGS[id], P = d.parlamentarios, deBancada = quien === 'b';
  const miembros = new Map();
  P.forEach((m, i) => { if (m.bancada) miembros.set(m.bancada, [...(miembros.get(m.bancada) || []), i]); });
  const persona = (i, x) => ({ id: P[i].id, i, nombre: P[i].nombre, s: P[i].bancada, ...x });
  const grupo = (s, x) => ({ id: s, s, nombre: u.nombreSigla(d, s), m: miembros.get(s)?.length || 0, ...x });
  const cantidad = (s, n, x) => grupo(s, { n, v: porM ? n / miembros.get(s).length : n, ...x });
  const suma = (is, f) => is.reduce((a, i) => a + f(i), 0);

  if (id === 'cohesion') {
    const co = u.cohesion(d);
    return { xs: co.activas.filter((s) => co.miembros[s].size > 1).map((s) => grupo(s, { n: co.coh[s][0], de: co.coh[s][1], v: co.coh[s][0] / co.coh[s][1] })) };
  }
  if (id === 'sinvotar' || id === 'disidencia') {
    const vots = d.eventos.filter((e) => e.tipo === 'votacion');
    const cuenta = (i) => {
      if (id === 'disidencia') return { n: P[i].compar - P[i].coinc, de: P[i].compar, r: 0 };
      const n = { a: 0, R: 0, si: 0 };
      for (const e of vots) { const v = e.v[i]; if (v === 'a' || v === 'R') n[v]++; else if ('SNA'.includes(v)) n.si++; }
      return { n: n.a + n.R, de: n.a + n.R + n.si, r: n.R };
    };
    const fila = (x) => ({ n: x.n, de: x.de, v: x.n / x.de, nota: q.nota ? `${u.miles(x.r)} estando presente` : '' });
    const ns = P.map((_, i) => cuenta(i)), bastan = (x) => x.de >= (todos ? 1 : MINIMOS.votaciones);
    if (deBancada) return { xs: [...miembros].map(([s, is]) => grupo(s, fila({ n: suma(is, (i) => ns[i].n), de: suma(is, (i) => ns[i].de), r: suma(is, (i) => ns[i].r) }))).filter(bastan) };
    const xs = P.map((_, i) => persona(i, fila(ns[i]))).filter(bastan);
    return { xs, fuera: P.length - xs.length, porque: `con menos de ${MINIMOS.votaciones} votaciones` };
  }
  if (q.de) {
    const { filas } = u.conteoAsistencia(d), k = id === 'jornadas' ? 'sesion' : 'llamado', min = todos ? 1 : u.MINIMO_ASISTENCIA[k];
    const fila = (x) => ({ n: x.a, de: x.n, v: x.a / x.n, nota: x.l ? `${u.miles(x.l)} con licencia` : '' });
    if (deBancada) return { xs: [...miembros].map(([s, is]) => grupo(s, fila({ a: suma(is, (i) => filas[i][k].a), l: suma(is, (i) => filas[i][k].l), n: suma(is, (i) => filas[i][k].n) }))).filter((x) => x.de >= min) };
    const xs = filas.map((f, i) => persona(i, fila(f[k]))).filter((x) => x.de >= min);
    return { xs, fuera: P.length - xs.length, porque: `con menos de ${min} ${q.de}` };
  }
  if (q.clase) {
    const x = d.iniciativas?.[q.clase], moc = q.clase === 'mociones';
    if (!x) return { xs: [], motivo: 'Todavía no hay datos.' };
    const clase = (f) => x.clases[x.clase_tipo[f[0]]], declara = (f) => moc && clase(f) === 'Declarativas';
    let entra = { control: (f) => clase(f) === 'Control político', mociones: (f) => !declara(f) }[id] || (() => true);
    if (q.materia) {
      if (!R?.mat) return { xs: [], motivo: 'No se pudieron cargar las materias. Recarga la página.' };
      entra = (f) => R.mat.de.get(f).includes(q.materia);
    }
    if (id === 'dictamen') {
      const L = R?.lista;
      if (!L || !u.mismaLista(x, L.proyectos)) return { xs: [], motivo: 'No se pudo cargar la lista de proyectos. Recarga la página.' };
      const con = new Set(x.filas.filter((_, i) => conDictamen(L.proyectos[i][11]).length));
      entra = (f) => con.has(f);
    }
    const previos = new Set((x.ant || []).map(([k]) => x.filas[k]));  // los del periodo anterior no son de ninguna bancada actual
    const filas = x.filas.filter(entra), autores = (f) => f[f.length - 1];
    const g = contar(filas, autores, (i) => P[i].bancada), porB = deBancada && contar(filas.filter((f) => !previos.has(f)), autores, (i) => P[i].bancada).bancadas;
    const presentados = (id === 'dictamen' || q.materia) && contar(x.filas.filter((f) => !deBancada || !previos.has(f)), autores, (i) => P[i].bancada);
    if (!alcanza(g.autorias, P.length)) {
      const con = filas.filter((f) => autores(f).length).length;
      if (!con) return { xs: [], motivo: `No hay ranking: todavía no hay ${moc ? 'mociones' : 'proyectos'}${q.materia ? ' de esta materia' : ''} con autor parlamentario.` };
      return { xs: [], motivo: `No hay ranking: solo hay ${u.miles(con)} ${con === 1 ? (moc ? 'moción' : 'proyecto') : moc ? 'mociones' : 'proyectos'}${id === 'dictamen' ? ' con dictamen y' : q.materia ? ' de esta materia' : ''} con autor parlamentario para ${P.length} miembros, y la mayoría quedaría con cero o uno.` };
    }
    const nota = (fs, g, k) => (id === 'mociones-todas' ? `${u.miles(fs.filter(declara).length)} declarativas` : presentados ? `de ${u.miles((presentados[g].get(k) || []).length)}` : '');
    if (deBancada) return { xs: [...miembros.keys()].map((s) => { const fs = porB.get(s) || []; return cantidad(s, fs.length, { prueba: fs, nota: nota(fs, 'bancadas', s) }); }) };
    return { xs: P.map((_, i) => { const fs = g.personas.get(i) || []; return persona(i, { n: fs.length, v: fs.length, prueba: fs, nota: nota(fs, 'personas', i) }); }) };
  }
  // Intervenciones: [cuántas, palabras]; visitas: [cuántas]. Quien no figura no tiene cero: no hay dato.
  const T = R?.[id];
  if (!T) return { xs: [], motivo: 'Todavía no hay datos.' };
  const nota = (pal) => (id === 'intervenciones' ? `${u.miles(pal)} palabras` : ''), con = (i) => T.de[P[i].id];
  if (deBancada) return { xs: [...miembros].filter(([, is]) => is.some(con)).map(([s, is]) => cantidad(s, suma(is, (i) => con(i)?.[0] || 0), { nota: nota(suma(is, (i) => con(i)?.[1] || 0)) })) };
  const xs = P.flatMap((_, i) => (con(i) ? [persona(i, { n: con(i)[0], v: con(i)[0], nota: nota(con(i)[1]), pal: con(i)[1] })] : []));
  return { xs, fuera: P.length - xs.length, porque: 'sin datos' };
}

// Comisiones, proyectos y votaciones: cada fila lleva su enlace (href). fijo: su cifra se abre aunque sea cero.
function deLaCamara(d, R, id, u) {
  if (id === 'renidas') {
    const xs = d.votaciones.filter((e) => ['ok', 'conciliado'].includes(e.estado)).flatMap((e) => {
      const n = { S: 0, N: 0, A: 0, ...u.cuenta(e) }, v = Math.abs(n.S - n.N);
      return n.S + n.N ? [{ id: e.id, e, fijo: true, n: v, v, votos: n, href: `#/${d.c}/v/${e.id}`, nombre: u.legible(e.asunto, e.presidente) || 'Votación', sub: `${u.fecha(e.fecha)} · ${e.res ? u.textoResultado(e.res.r, e.res.adm) : 'Resultado no declarado'}` }] : [];
    });
    const fuera = d.votaciones.length - xs.length;
    return { xs, fuera, porque: 'por revisar o sin votos Sí ni No', motivo: xs.length ? '' : 'Todavía no hay votaciones.' };
  }
  const ps = R?.lista?.proyectos;
  if (!ps) return { xs: [], motivo: 'No se pudo cargar la lista de proyectos. Recarga la página.' };
  if (id === 'espera') {
    const xs = ps.filter((p) => p[10][0] === 'comision' && p[11][0]?.[3][0]?.[0]).map((p) => {
      const n = diasEntre(p[11][0][3][0][0], u.fechaLima(R.lista.actualizado));
      return { id: p[0], fijo: true, p, n, v: n, href: u.enlaceIni('pl', p[0]), nombre: `Proyecto ${p[1]}: ${u.legible(p[5])}`, sub: p[11].map((k) => k[0]).join(' · ') };
    });
    return { xs, motivo: xs.length ? '' : 'Ningún proyecto espera hoy en comisión.' };
  }
  const coms = new Map();
  for (const p of ps) {
    const dicen = new Set(conDictamen(p[11]));
    for (const k of p[11]) {
      if (!coms.has(k[0])) coms.set(k[0], { id: k[0], nombre: k[0], href: k[1] ? `#/${d.c}/comisiones/${k[1]}` : '', de: 0, prueba: [] });
      const x = coms.get(k[0]);
      x.de++;
      if (dicen.has(k)) x.prueba.push(p);
    }
  }
  const xs = [...coms.values()].filter((x) => x.de >= MINIMOS.recibidos).map((x) => ({ ...x, n: x.prueba.length, v: x.prueba.length / x.de }));
  if (xs.length < MINIMOS.comisiones) return { xs: [], motivo: `No hay ranking: ${xs.length === 1 ? 'solo una comisión recibió' : `solo ${xs.length} comisiones recibieron`} ${MINIMOS.recibidos} proyectos o más. Con menos, uno solo cambia mucho el porcentaje.` };
  return { xs, fuera: coms.size - xs.length, porque: `con menos de ${MINIMOS.recibidos} proyectos recibidos` };
}
// De más a menos, salvo donde «más» es la cifra más baja: cuanto menor la diferencia, más reñida.
export const enOrden = (id, xs, asc = false) => puestos(xs, asc !== Boolean(RANKINGS[id].alReves));

// ---------- Vista ----------

const estados = {};  // por cámara: lo elegido se conserva al ir a otra página y volver
function estadoDe(d, R, u) {
  if (estados[d.c]) return estados[d.c];
  const hay = (id, quien = 'p') => !calcular(d, R, id, quien, false, u).motivo;
  return (estados[d.c] = { quien: 'p', porM: true, sel: ['jornadas', hay('proyectos') ? 'proyectos' : 'mociones', 'intervenciones'], otras: paraQuien('c').sort((a, b) => hay(b, 'c') - hay(a, 'c')), asc: [false, false, false] });
}

const colorDe = (d, x) => d.color[x.s] || 'var(--azul)';
const rutaDe = (d, id, quien, porM) => `#/${d.c}/rankings/${id}/${quien === 'c' ? 'camara' : quien === 'b' ? (porM ? 'bancadas' : 'bancadas-total') : 'parlamentarios'}`;
const tieneCuota = (id) => Boolean(RANKINGS[id].de);

// La cifra: «5 de 20», «45» o, por miembro, «14,3». Y lo que la acompaña.
function cifra(id, x, quien, porM, u) {
  if (id === 'renidas') return [u.miles(x.n), `${x.n === 1 ? 'voto' : 'votos'} · ${x.votos.S} a ${x.votos.N}`];
  if (RANKINGS[id].unidad) return [u.miles(x.n), RANKINGS[id].unidad];
  if (tieneCuota(id)) return quien === 'b' || RANKINGS[id].pct ? [u.pct(x.n, x.de), `${u.miles(x.n)} de ${u.miles(x.de)}`] : [u.miles(x.n), `de ${u.miles(x.de)}`];
  if (quien === 'b') return porM ? [x.n ? u.tasa(x.v) : '0', `${u.miles(x.n)} en total`] : [u.miles(x.n), `${x.m} miembros`];
  return [u.miles(x.n), x.nota || ''];
}
// En los gráficos, la bancada la dice el color de la barra; en texto, al posar el cursor y para lectores de pantalla.
const bancadaDe = (d, x) => d.siglas.find((s) => s.sigla === x.s)?.nombre || '';
const enlaceDe = (d, x, quien, u, largo = 80) => (quien === 'c' ? (x.href ? `<a href="${x.href}">${u.esc(u.corto(x.nombre, largo))}</a>` : u.esc(x.nombre)) : quien === 'b' ? `<a href="#/${d.c}/parlamentarios/${encodeURIComponent(x.s)}">${u.esc(x.nombre)}</a>` : `<a href="#/${d.c}/p/${x.id}" title="${u.esc(bancadaDe(d, x))}">${u.esc(x.nombre)}</a><span class="sr"> ${u.esc(bancadaDe(d, x))}</span>`);

function grafico(d, R, k, e, u) {
  const id = (e.quien === 'c' ? e.otras : e.sel)[k], q = RANKINGS[id], asc = e.asc[k], r = calcular(d, R, id, e.quien, e.porM, u);
  const ay = u.ayuda(q.ayuda + (e.quien === 'b' && !tieneCuota(id) ? AYUDA_MIEMBROS : ''));
  const cab = `<div class="rk-sel"><select data-rk-sel="${k}" aria-label="Ranking del gráfico ${k + 1}">${opciones(d, R, e.quien, id, (x) => x, u)}</select></div>
    <h3>${asc ? q.menos : q.mas} ${ay.b}</h3>${ay.c}`;
  if (r.motivo) return `<section class="rk" data-rk="${k}">${cab}<p class="meta">${u.esc(r.motivo)}</p></section>`;
  const filas = enOrden(id, r.xs, asc), { ver, empatan } = primeros(filas), tope = Math.max(...r.xs.map((x) => x.v)) || 1;
  // Una votación se dibuja con sus votos Sí y No, en los colores de siempre; lo demás, con su cifra.
  const tramos = (x) => (x.votos ? ['S', 'N'].map((k) => [(100 * x.votos[k]) / (x.votos.S + x.votos.N), u.VOTO[k][1]]) : [[(100 * x.v) / tope, colorDe(d, x)]]);
  const lista = ver.map((x) => {
    const [n, meta] = cifra(id, x, e.quien, e.porM, u);
    return `<li data-rk-id="${u.esc(x.id)}"><span class="rk-p">${x.puesto}</span><span class="rk-n">${enlaceDe(d, x, e.quien, u)}${x.sub ? `<br><span class="meta">${u.esc(u.corto(x.sub, 90))}</span>` : ''}</span>
      <span class="rk-v">${boton(x, `<b>${n}</b>`, u)}${meta ? ` <span class="meta">${meta}</span>` : ''}</span>
      <span class="barra ancha">${tramos(x).map(([w, color]) => `<i style="width:${w.toFixed(1)}%;background:${color}"></i>`).join('')}</span></li>`;
  }).join('');
  const ultimo = ver[ver.length - 1], igual = empatan && cifra(id, ultimo, e.quien, e.porM, u)[0];
  return `<section class="rk" data-rk="${k}">${cab}
    <ol class="rk-lista">${lista}</ol>
    ${empatan ? `<p class="meta">${u.miles(empatan)} más empatan en el puesto ${ultimo.puesto}, con ${igual}. Están en «Ver todos».</p>` : ''}
    <p class="meta rk-no">${q.no}</p>
    <p class="rk-pie"><button type="button" class="boton-texto" data-rk-asc="${k}">${asc ? 'Ver de más a menos' : 'Ver de menos a más'}</button><a href="${rutaDe(d, id, e.quien, e.porM)}">Ver todos</a></p></section>`;
}
const boton = (x, html, u) => (x.n || x.fijo ? `<button type="button" class="est-ver" aria-expanded="false" aria-label="${u.esc(`${x.nombre}: ver qué se cuenta`)}">${html}</button>` : html);
const AYUDA_MIEMBROS = '<p><b>Por miembro</b>: la cantidad entre los miembros que tiene hoy la bancada. Lo que presentan juntos varios de una bancada le cuenta una vez, y lo que presentan varias bancadas cuenta en cada una. En las bancadas pequeñas, una sola persona cambia mucho la cifra.</p>';

const pulsar = (attr, ops, actual, etq) => `<div class="botones" role="group" aria-label="${etq}">${ops.map(([k, t]) => `<button type="button" data-${attr}="${k}" aria-pressed="${k === actual}">${t}</button>`).join('')}</div>`;

const AYUDA_BLOQUE = `<p>Cada ranking mide <b>una sola cosa</b>. No hay una nota global ni un «mejor parlamentario»: habría que decidir cuánto pesa cada cosa, y ese orden sería una opinión.</p>
  <p><b>Empates</b>: comparten puesto, y después viene el siguiente número: tras varios en el 3, el 4. Si no caben todos, se dice cuántos faltan.</p>
  <p><b>Cada cifra se puede comprobar</b>: púlsala y se abre la lista de lo que cuenta.</p>
  <p><b>Con muy pocos datos no hay ranking</b>: de proyectos y mociones hace falta, en promedio, al menos una autoría por miembro de la cámara.</p>
  <p>La bancada es la actual, la de la última acta.</p>`;

export function bloque(d, R, u) {
  const e = estadoDe(d, R, u);
  return `${u.titulo('h2', 'Rankings', AYUDA_BLOQUE, ' id="rankings"')}<div id="rk-bloque" class="rk-bloque">${interior(d, R, e, u)}</div>`;
}
const interior = (d, R, e, u) => `<div class="botones-fila rk-quien">${pulsar('rk-quien', [['p', 'Parlamentarios'], ['b', 'Bancadas'], ['c', 'Comisiones y votaciones']], e.quien, 'Comparar')}${e.quien === 'b' ? pulsar('rk-porm', [['1', 'Por miembro'], ['0', 'En total']], e.porM ? '1' : '0', 'Cantidad') : ''}</div>
  <div class="rk-tres">${[0, 1, 2].map((k) => grafico(d, R, k, e, u)).join('')}</div><div class="rk-detalle"></div>`;

export function montarBloque(d, R, u) {
  const caja = document.getElementById('rk-bloque');
  if (!caja) return;
  const e = estadoDe(d, R, u);
  const pintar = (foco) => { caja.innerHTML = interior(d, R, e, u); if (foco) caja.querySelector(foco)?.focus(); };
  caja.addEventListener('change', (ev) => {
    const k = ev.target.dataset.rkSel;
    if (k === undefined) return;
    (e.quien === 'c' ? e.otras : e.sel)[k] = ev.target.value; e.asc[k] = false;
    pintar(`[data-rk-sel="${k}"]`);
  });
  caja.addEventListener('click', (ev) => {
    const b = ev.target.closest('button'), x = b?.dataset || {};
    if (x.rkQuien) {
      e.quien = x.rkQuien; e.asc = [false, false, false];
      // Lo que no vale para los dos (la cohesión, los votos distintos) deja su sitio al primero que falte.
      if (e.quien !== 'c') { const hay = paraQuien(e.quien); e.sel.forEach((id, k) => { if (!hay.includes(id) && !RANKINGS[id].materia) e.sel[k] = hay.find((z) => !e.sel.includes(z)); }); }
      return pintar(`[data-rk-quien="${e.quien}"]`);
    }
    if (x.rkPorm) { e.porM = x.rkPorm === '1'; return pintar(`[data-rk-porm="${x.rkPorm}"]`); }
    if (x.rkAsc !== undefined) { e.asc[x.rkAsc] = !e.asc[x.rkAsc]; return pintar(`[data-rk-asc="${x.rkAsc}"]`); }
    const li = ev.target.closest('[data-rk-id]');
    if (!li || ev.target.closest('a')) return;
    const tarjeta = li.closest('.rk'), id = (e.quien === 'c' ? e.otras : e.sel)[tarjeta.dataset.rk];
    const fila = calcular(d, R, id, e.quien, e.porM, u).xs.find((z) => z.id === li.dataset.rkId);
    // Con los tres gráficos a la vista la lista va debajo de ellos; con uno solo (celular), debajo de su fila.
    if (fila?.n || fila?.fijo) alternar(caja, li, id, fila, e.quien, d, u, (p) => (matchMedia(ESTRECHO).matches ? li.append(p) : caja.querySelector('.rk-detalle').append(p)), !ev.detail);
  });
}
const ESTRECHO = '(max-width: 900px)';

// ---------- La lista de lo que cuenta una cifra ----------

function alternar(caja, fila, id, x, quien, d, u, colocar, foco) {
  const abierta = fila.classList.contains('activa');
  cerrar(caja);
  if (abierta) return;
  const panel = document.createElement('section'), b = fila.querySelector('.est-ver'), q = RANKINGS[id];
  panel.className = 'est-lista';
  panel.tabIndex = -1;
  panel.setAttribute('aria-label', `Lista: ${x.nombre}`);
  panel.innerHTML = `<button class="micro__x" type="button" aria-label="Cerrar la lista" title="Cerrar la lista">×</button>
    <p><b>${u.esc(u.corto(x.nombre, 160))}</b> <span class="meta">${u.esc(q.t)}</span></p><ul class="lista" aria-live="polite"><li class="meta">Cargando…</li></ul><nav class="paginas" aria-label="Páginas de la lista" hidden></nav>`;
  colocar(panel);
  fila.classList.add('activa');
  b?.setAttribute('aria-expanded', 'true');
  panel.addEventListener('click', (ev) => { ev.stopPropagation(); if (ev.target.closest('.micro__x')) { cerrar(caja); b?.focus(); } });
  if (foco) panel.focus();
  const ul = panel.querySelector('ul'), nav = panel.querySelector('nav');
  pruebas(id, x, quien, d, u).then((items) => {
    if (!panel.isConnected) return;
    ul.innerHTML = items.map((t) => `<li>${t}</li>`).join('') || '<li class="meta">Nada que mostrar.</li>';
    nav.hidden = items.length <= 5;
    if (items.length) u.paginador(nav, 5).aplicar([...ul.children], true);
  }).catch(() => { ul.innerHTML = '<li class="meta">No se pudo cargar la lista. Recarga la página e inténtalo de nuevo.</li>'; });
}
function cerrar(caja) {
  caja.querySelectorAll('.est-lista').forEach((p) => (p.closest('tr.rk-fila') || p).remove());
  caja.querySelectorAll('.activa').forEach((f) => f.classList.remove('activa'));
  caja.querySelectorAll('.est-ver[aria-expanded="true"]').forEach((b) => b.setAttribute('aria-expanded', 'false'));
}

const leer = (ruta) => fetch(ruta, { cache: 'no-cache' }).then((r) => { if (!r.ok) throw new Error(ruta); return r.json(); });
// Lo que cuenta la cifra de una fila, ya escrito. En las bancadas, la de cada miembro (o sus proyectos y mociones, una vez cada uno).
async function pruebas(id, x, quien, d, u) {
  const { esc, miles, fecha } = u, q = RANKINGS[id];
  if (q.clase) { const fichas = await u.fichas(d, q.clase); return x.prueba.map((f) => fichas.get(f)() + (q.materia ? `<br><span class="meta">Por qué esta materia: ${u.porque(f, q.materia)}</span>` : '')); }
  const votacion = (e, detalle) => `<a href="#/${d.c}/v/${e.id}">${esc(u.corto(u.legible(e.asunto, e.presidente) || 'Votación', 160))}</a><br><span class="meta">${fecha(e.fecha)}, ${esc(e.hora)} · ${detalle}</span>`;
  if (id === 'comisiones') return x.prueba.map((p) => `<a href="${u.enlaceIni('pl', p[0])}">Proyecto ${p[1]}: ${esc(u.corto(u.legible(p[5]), 200))}</a><br><span class="meta">Dictamen: ${p[11].find((k) => k[0] === x.id)[3].filter(([, que]) => que === 'Dictamen').map(([f]) => fecha(f)).join(' y ')}</span>`);
  if (id === 'espera') return x.p[11].flatMap((k) => k[3].map(([f, que]) => [f, que, k])).sort((a, b) => a[0].localeCompare(b[0])).map(([f, que, k]) => `${fecha(f)} · ${esc(que)}<br><span class="meta">${k[1] ? `<a href="#/${d.c}/comisiones/${k[1]}">${esc(k[0])}</a>` : esc(k[0])}</span>`);
  if (id === 'renidas') {
    const M = u.mayorias(d, x.e), partes = Object.entries(M).map(([s, m]) => [u.nombreSigla(d, s), m.n]);
    const sin = { S: 0, N: 0, A: 0 };
    for (const k of Object.keys(sin)) sin[k] = x.votos[k] - partes.reduce((a, [, n]) => a + n[k], 0);
    if (sin.S || sin.N || sin.A) partes.push(['Sin bancada', sin]);
    return partes.sort((a, b) => a[0].localeCompare(b[0], 'es')).map(([t, n]) => `${esc(t)}<br><span class="meta">${n.S} Sí · ${n.N} No · ${n.A} ${n.A === 1 ? 'abstención' : 'abstenciones'}</span>`);
  }
  if (quien === 'p' && id === 'sinvotar') return d.eventos.filter((e) => e.tipo === 'votacion' && 'aR'.includes(e.v[x.i])).reverse().map((e) => votacion(e, u.VOTO[e.v[x.i]][0]));
  if (id === 'disidencia') {
    return d.eventos.filter((e) => e.tipo === 'votacion' && 'SNA'.includes(e.v[x.i])).map((e) => [e, u.mayoria(d, e, d.sigla(e, x.i), x.i)]).filter(([e, m]) => m && m !== e.v[x.i])
      .reverse().map(([e, m]) => votacion(e, `votó ${u.VOTO[e.v[x.i]][0]}; el resto de su bancada, ${u.VOTO[m][0]}`));
  }
  if (id === 'cohesion') {
    return u.cohesion(d).vots.map((e) => [e, u.mayorias(d, e)[x.s]]).filter(([, m]) => m)
      .sort(([a, m], [b, n]) => m.con / m.tot - n.con / n.tot || b.fecha.localeCompare(a.fecha))
      .map(([e, m]) => votacion(e, `${m.con} de ${m.tot} votaron con la mayoría`));
  }
  if (quien === 'b') {
    const suyos = calcular(d, u.R, id, 'p', false, u, true).xs.filter((z) => z.s === x.s && z.n);
    return enOrden(id, suyos).map((z) => { const [n, meta] = cifra(id, z, 'p', false, u); return `<a href="#/${d.c}/p/${z.id}">${esc(z.nombre)}</a><br><span class="meta">${n} ${RANKINGS[id].pct ? `(${meta})` : meta}</span>`; });
  }
  if (q.de) {
    const { filas } = u.conteoAsistencia(d);
    if (id === 'jornadas') return filas[x.i].faltas.jornada.map((f) => `<a href="#/${d.c}/sesion/${f.slice(0, 10)}">${fecha(f.slice(0, 10))}${f.slice(11) ? ` (${esc(f.slice(11))})` : ''}</a>`).reverse();
    return filas[x.i].faltas.llamado.map((e) => `<a href="#/${d.c}/sesion/${e.fecha}">${fecha(e.fecha)}, ${esc(e.hora)}</a> <span class="meta">· <a href="${esc(u.pdf(e))}">acta (PDF)</a></span>`).reverse();
  }
  if (id === 'intervenciones') {
    const { discursos } = await leer(`datos/discursos/${d.c}/${x.id}.json`);
    return discursos.filter((z) => !u.alPresidir(z)).map((z) => `<a href="${u.enlaceAlDiario(z)}">${esc(u.corto(z.tema || 'Sin tema identificado', 160))}</a><br><span class="meta">${fecha(z.fecha)}${z.camara !== d.c ? ` · ${u.CAMARAS[z.camara]}` : ''} · ${miles(z.palabras)} palabras</span>`);
  }
  const { filas } = await leer(`datos/visitas/${d.c}/${x.id}.json`);
  return filas.slice().reverse().map((r) => `${esc(u.nombreVisita(r[4]))}${r[5] ? ` <span class="meta">· ${esc(r[5])}</span>` : ''}<br><span class="meta">${fecha(r[0])}, ${esc(r[1])} · ${esc(u.REL_TXT[r[3]] || r[3])}${r[6] ? ` · ${esc(r[6])}` : ''}</span>`);
}

// ---------- La lista completa: #/diputados/rankings/proyectos/parlamentarios ----------

const VISTAS = { parlamentarios: ['p', false], bancadas: ['b', true], 'bancadas-total': ['b', false], camara: ['c', false] };
export function pagina(d, R, arg, modo, u) {
  const [quien, porM] = VISTAS[modo] || VISTAS.parlamentarios;
  const vale = (k, x) => paraQuien(k).includes(x) || Boolean(k !== 'c' && RANKINGS[x]?.materia);
  const id = vale(quien, arg) ? arg : paraQuien(quien)[0], q = RANKINGS[id], cuota = tieneCuota(id), r = calcular(d, R, id, quien, porM, u);
  const filas = enOrden(id, r.xs), notas = q.nota && filas.some((x) => x.nota);
  const enlace = (k, t, on) => `<a class="boton" href="${k}" aria-current="${on}">${t}</a>`;
  // Columnas: [título, valor para ordenar y descargar, lo que se ve, ¿número?]. La primera es el nombre: desempata al ordenar.
  const cols = [
    [q.nombre || (quien === 'b' ? 'Bancada' : 'Nombre'), (x) => x.nombre, (x) => (quien === 'c' ? enlaceDe(d, x, 'c', u, 160) : quien === 'b' ? `<span class="punto" style="background:${colorDe(d, x)}"></span> ${enlaceDe(d, x, 'b', u)}` : `<a href="#/${d.c}/p/${x.id}">${u.esc(x.nombre)}</a>`)],
    ['Puesto', (x) => x.puesto, (x) => x.puesto, 1],
    ...(quien === 'c' ? (q.sub ? [[q.sub, (x) => x.sub, (x) => u.esc(x.sub)]] : []) : quien === 'p' ? [['Bancada', (x) => x.s || '', (x) => u.sigla(d, x.s)]] : [['Miembros', (x) => x.m, (x) => x.m, 1]]),
    [q.col, (x) => x.n, (x) => boton(x, u.miles(x.n), u), 1],
    ...(cuota ? [[['jornadas', 'votaciones'].includes(q.de) ? 'De cuántas' : 'De cuántos', (x) => x.de, (x) => u.miles(x.de), 1], ['Porcentaje', (x) => Math.round(x.v * 1e5) / 1e3, (x) => u.pct(x.n, x.de), 1]] : []),
    ...(quien === 'b' && !cuota ? [['Por miembro', (x) => Math.round((x.n / x.m) * 100) / 100, (x) => (x.n ? u.tasa(x.n / x.m) : '0'), 1]] : []),
    ...(notas ? [[q.nota, (x) => +(x.nota || '0').replace(/\D/g, ''), (x) => (x.nota || '0').match(/[\d.]+/)[0], 1]] : []),
    ...(id === 'renidas' ? [['Sí', 'S'], ['No', 'N'], ['Abstención', 'A']].map(([t, k]) => [t, (x) => x.votos[k], (x) => x.votos[k], 1]) : []),
  ];
  const orden = [1, 0, ...cols.keys()].filter((k, i, xs) => xs.indexOf(k) === i);  // a la vista, el puesto va delante
  const tabla = `<div class="tabla"><table class="ordenable" id="rk-tabla"><thead><tr>${orden.map((k) => `<th${cols[k][3] ? ' class="n"' : ''}${k === 1 ? ' aria-sort="ascending"' : ''}><button type="button" class="orden" data-orden="${k}"${cols[k][3] ? ' data-num' : ''}>${cols[k][0]}<span aria-hidden="true"></span></button></th>`).join('')}</tr></thead>
    <tbody>${filas.map((x) => `<tr data-rk-id="${u.esc(x.id)}" data-rk-b="${u.esc(x.s || '')}" data-k="${u.esc(JSON.stringify(cols.map((c) => c[1](x))))}">${orden.map((k) => `<td${cols[k][3] ? ' class="n"' : ''}>${cols[k][2](x)}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`;
  const bancadas = quien === 'p' ? d.siglas.filter((s) => filas.some((x) => x.s === s.sigla)) : [];
  const html = `${u.migas(d.c, ['rankings', 'Rankings'])}
    ${u.titulo('h1', `${u.CAMARAS[d.c]}: ${quien === 'b' && q.para !== 'b' ? `${q.mas}, por bancada` : q.mas}`, q.ayuda + (quien === 'b' && !cuota ? AYUDA_MIEMBROS : '') + AYUDA_BLOQUE)}
    <p>${q.no}</p>
    <div class="controles"><label>Ranking <select id="rk-cual">${opciones(d, R, quien, id, (k) => rutaDe(d, k, quien, porM), u)}</select></label>
      <div class="botones rk-quien" role="group" aria-label="Comparar">${[['p', 'Parlamentarios'], ['b', 'Bancadas'], ['c', 'Comisiones y votaciones']].map(([k, t]) => enlace(rutaDe(d, vale(k, id) ? id : paraQuien(k)[0], k, true), t, quien === k)).join('')}</div>
      ${quien === 'b' && !cuota ? `<div class="botones" role="group" aria-label="Cantidad">${enlace(rutaDe(d, id, 'b', true), 'Por miembro', porM)}${enlace(rutaDe(d, id, 'b', false), 'En total', !porM)}</div>` : ''}
      ${bancadas.length ? `<label>Bancada <select id="rk-ban"><option value="">Todas</option>${bancadas.map((s) => `<option value="${u.esc(s.sigla)}">${u.esc(s.nombre)}</option>`).join('')}</select></label>` : ''}
      ${r.motivo ? '' : '<button type="button" class="boton-texto" id="rk-csv">Descargar (CSV)</button>'}</div>
    <div id="rk-pagina">${r.motivo ? `<p>${u.esc(r.motivo)}</p>` : `<p class="meta">Pulsa una cifra para ver qué cuenta. El puesto es el de toda la cámara, también al filtrar.${periodo(d, R, id, u)}</p>${tabla}${r.fuera ? `<p class="meta">${r.fuera} no ${r.fuera === 1 ? 'aparece' : 'aparecen'} (${r.porque}).</p>` : ''}`}</div>
    <p class="meta"><a href="#/${d.c}">Volver a Análisis</a></p>`;
  const montar = () => {
    document.getElementById('rk-cual')?.addEventListener('change', (ev) => { location.hash = ev.target.value; });
    const caja = document.getElementById('rk-pagina'), t = document.getElementById('rk-tabla');
    if (!t) return;
    // Antes de reordenar, fuera la lista abierta: es una fila que no se ordena.
    t.tHead.addEventListener('click', () => cerrar(caja), true);
    document.getElementById('rk-ban')?.addEventListener('change', (ev) => { cerrar(caja); for (const tr of t.tBodies[0].rows) tr.hidden = Boolean(ev.target.value) && tr.dataset.rkB !== ev.target.value; });
    t.tBodies[0].addEventListener('click', (ev) => {
      const tr = ev.target.closest('.est-ver')?.closest('tr');
      if (!tr) return;
      alternar(caja, tr, id, filas.find((x) => x.id === tr.dataset.rkId), quien, d, u, (p) => {
        const fila = document.createElement('tr'), td = fila.insertCell();
        fila.className = 'rk-fila'; td.colSpan = cols.length; td.append(p); tr.after(fila);
      }, !ev.detail);
    });
    document.getElementById('rk-csv').addEventListener('click', () => {
      const ban = document.getElementById('rk-ban')?.value;
      const url = URL.createObjectURL(new Blob([csv([orden.map((k) => cols[k][0]), ...filas.filter((x) => !ban || x.s === ban).map((x) => orden.map((k) => cols[k][1](x)))])], { type: 'text/csv;charset=utf-8' }));
      const a = Object.assign(document.createElement('a'), { href: url, download: `${d.c}-${id}-${VISTAS[modo] ? modo : 'parlamentarios'}.csv` });
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    });
  };
  return { html, montar };
}
// De cuándo a cuándo hay datos.
function periodo(d, R, id, u) {
  if (['comisiones', 'espera'].includes(id)) return ` Datos al ${u.fecha(u.fechaLima(R.lista.actualizado))}.`;
  const T = R?.[id];
  const evs = id === 'cohesion' ? u.cohesion(d).vots : ['sinvotar', 'disidencia', 'renidas'].includes(id) ? d.votaciones : ['jornadas', 'llamados'].includes(id) ? u.conteoAsistencia(d).asis : [];
  const xs = evs.map((e) => e.fecha).sort();
  const [a, b] = T ? [T.desde, T.hasta] : [xs[0], xs[xs.length - 1]];
  return a && b ? ` Datos del ${u.fecha(a)} al ${u.fecha(b)}${T?.sesiones ? `, de ${u.miles(T.sesiones)} sesiones con Diario publicado` : ''}${T?.faltan ? '. Falta leer algún mes' : ''}.` : '';
}
