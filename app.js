/* Congreso bicameral · Ushnu. Página estática: lee datos/{camara}.json y dibuja según la dirección (#/...). */
(() => {
  'use strict';
  const CAMARAS = { senado: 'Senado', diputados: 'Cámara de Diputados' };
  const VOTO = {
    S: ['Sí', '#2e7d32'], N: ['No', '#c62828'], A: ['Abstención', '#f2c94c'], R: ['Sin respuesta', '#9e9e9e'],
    P: ['Presidencia', '#1f2a68'], p: ['Presente', '#2e7d32'], a: ['Ausente', '#e6e6e9'], u: ['Suspendido', '#5d4037'],
    e: ['Licencia por enfermedad', '#90caf9'], o: ['Licencia oficial', '#64b5f6'], l: ['Licencia personal', '#bbdefb'],
    v: ['Licencia por viaje', '#42a5f5'], g: ['Licencia sin goce', '#b3e5fc'], c: ['Licencia por sesión de comisión', '#81d4fa'],
    m: ['Licencia por Mesa Directiva', '#4fc3f7'], '-': ['Sin dato', '#ffffff'], '?': ['Código desconocido', '#000000'],
  };
  const LICENCIA = 'eolvgcmu';
  // Llamados que cuentan para los indicadores de asistencia: no los de la Junta Preparatoria ni la instalación.
  const ordinaria = (e) => e.tipo === 'asistencia' && !e.clase;
  const CLASE = { junta_preparatoria: 'Junta Preparatoria', instalacion: 'sesión de instalación' };
  const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'setiembre', 'octubre', 'noviembre', 'diciembre'];
  const cache = {};
  let proyectos = {};
  let mociones = {};
  const app = document.getElementById('app');

  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const fecha = (f) => { const [y, m, d] = f.split('-'); return `${+d} de ${MESES[m - 1]} de ${y}`; };
  // [cifras] Funciones puras: pruebas/test_sitio_cifras.py las ejecuta tal cual.
  // Un decimal siempre; «100 %» y «0 %» solo si son exactos: 1.639 de 1.646 es 99,6 %, y 9.999 de 10.000, «más de 99,9 %».
  function pct(a, b, dec = 1) {
    if (!b) return '—';
    if (a === b) return '100 %';
    if (!a) return '0 %';
    const x = ((100 * a) / b).toFixed(dec), nueves = `99,${'9'.repeat(dec)}`, uno = `0,${'0'.repeat(dec - 1)}1`;
    return +x === 100 ? `más de ${nueves} %` : +x === 0 ? `menos de ${uno} %` : `${x.replace('.', ',')} %`;
  }
  const pctN = (x) => pct(x, 1);
  const NUM = 'es-CO';  // miles con punto y decimales con coma: «1.303» y «83,5 %» (es-PE escribe «1,303», que junto a un decimal con coma se confunde)
  const miles = (n) => n.toLocaleString(NUM);
  // Numerador y denominador de un porcentaje: al pasar el cursor, al tocarlo o con el teclado (en las tablas, con las flechas).
  const detalle = (txt) => ` data-frac="${esc(txt)}" title="${esc(txt)}" tabindex="0"`;
  const frac = (a, b, de) => (b ? `<span class="frac"${detalle(`${miles(a)} de ${miles(b)} ${de}`)}>${pct(a, b)}</span>` : '—');

  // Resumen de Análisis: frases armadas con reglas fijas sobre los conteos, sin valorar nada.
  // x: { votos, info, revisar, coh: [[sigla, con la mayoría, total]…], par: [[a, b, iguales, comunes]…], ubicados, escanos }
  function frasesAnalisis(x) {
    const cuota = ([, c, n]) => c / n, y = (xs) => (xs.length > 1 ? `${xs.slice(0, -1).join(', ')} y ${xs[xs.length - 1]}` : xs[0]);
    // Si todas las bancadas (o todos los pares) dan lo mismo, no hay una más alta y otra más baja.
    const extremo = (xs, valor, signo) => { const v = Math.max(...xs.map((z) => signo * valor(z))); return xs.filter((z) => signo * valor(z) === v); };
    const filas = [], resto = x.votos - x.info;
    filas.push(['Votaciones informativas', `${x.info} de ${x.votos} (${pct(x.info, x.votos)})`,
      resto ? `${resto === 1 ? 'La otra no separa' : `Las otras ${resto} no separan`} posiciones${x.revisar ? ` o ${resto === 1 ? 'está' : 'están'} por revisar (${x.revisar})` : ''}.` : '']);
    if (x.coh.length > 1) {
      const c = x.coh.reduce((a, z) => a + z[1], 0), n = x.coh.reduce((a, z) => a + z[2], 0);
      const txt = (xs) => `${y(xs.map((z) => z[0]))}, ${pct(xs[0][1], xs[0][2])}`, alta = extremo(x.coh, cuota, 1);
      filas.push(['Cohesión', `${pct(c, n)} de los votos siguió a la mayoría de su bancada (${miles(c)} de ${miles(n)})`,
        alta.length === x.coh.length ? 'Todas las bancadas, igual.' : `La más alta: ${txt(alta)}. La más baja: ${txt(extremo(x.coh, cuota, -1))}.`]);
    }
    if (x.par.length > 1) {
      const v = ([, , c, n]) => c / n, uno = ([a, b, c, n]) => `${a} y ${b}, ${pct(c, n)} (${c} de ${n})`;
      const txt = (xs) => (xs.length > 2 ? `${xs.length} pares de bancadas, ${pct(xs[0][2], xs[0][3])}` : xs.map(uno).join('; ')), alta = extremo(x.par, v, 1);
      filas.push(alta.length === x.par.length ? ['Coincidencia entre bancadas', `Todos los pares, ${pct(alta[0][2], alta[0][3])}`, '']
        : ['Coincidencia entre bancadas', `La más alta: ${txt(alta)}`, `La más baja: ${txt(extremo(x.par, v, -1))}.`]);
    }
    filas.push(['Cobertura', `${x.ubicados} de ${x.escanos} parlamentarios con coordenadas (${pct(x.ubicados, x.escanos)})`,
      x.escanos === x.ubicados ? '' : `${x.escanos - x.ubicados === 1 ? 'El otro no votó' : `Los otros ${x.escanos - x.ubicados} no votaron`} lo suficiente en común con los demás.`]);
    return filas;
  }
  // [/cifras]
  const pdf = (e) => `${e.url}#page=${e.pagina}`;
  const nombreVisita = (s) => String(s ?? '').replace(/\s+,/g, ',').replace(/\s{2,}/g, ' ').trim();
  const corto = (s, n = 140) => (s.length > n ? s.slice(0, n - 1) + '…' : s);
  const MESES_CORTOS = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'set', 'oct', 'nov', 'dic'];
  const fechaCorta = (f) => { const [y, m, d] = f.split('-'); return `${+d} ${MESES_CORTOS[m - 1]} ${y}`; };
  // Los asuntos oficiales llegan en mayúsculas: se muestran en minúsculas con inicial, siglas y nombres propios. El dato no cambia.
  const SIGLAS_OFICIALES = ['SPLEY', 'MEF', 'MINSA', 'JNE', 'SUNAT', 'RENIEC', 'OSCE', 'PNP', 'INEI', 'SUNAFIL', 'DNI', 'PCM', 'TUO', 'RUC'];
  const NOMBRES_PROPIOS = ['Senado', 'Cámara', 'Diputados', 'República', 'Perú', 'Congreso', 'Pleno', 'Constitución', 'Código', 'Penal', 'Reglamento', 'Consejo', 'Ministros', 'Ministerio', 'Junta', 'Portavoces', 'Mesa', 'Directiva', 'Niño'];
  const SIN_TILDE = { republica: 'República', peru: 'Perú', nino: 'Niño', camara: 'Cámara' };
  const palabra = (w) => new RegExp(`(?<!\\p{L})${w}(?!\\p{L})`, 'gu');
  // presidencia: nombres tal como vienen en la votación (se respetan).
  function legible(s, presidente = '') {
    if (!s) return s;
    const letras = s.match(/\p{L}/gu) || [];
    if (!letras.length || letras.filter((c) => c === c.toUpperCase()).length / letras.length < 0.6) return s;
    let t = s.toLowerCase().replace(/(^|[.:;]\s+|\(\s*)(\p{Ll})/gu, (m, x, y) => x + y.toUpperCase());
    for (const w of SIGLAS_OFICIALES) t = t.replace(palabra(w.toLowerCase()), w);
    t = t.replace(/(\d-\d{4}-\d{4}-)([cs])\b/g, (m, a, b) => a + b.toUpperCase());  // expedientes: 26-2026-2031-S
    for (const w of NOMBRES_PROPIOS) t = t.replace(palabra(w.toLowerCase()), w);
    for (const [k, v] of Object.entries(SIN_TILDE)) t = t.replace(palabra(k), v);
    // Persona nombrada tras su cargo («al diputado JULIAN LUIS PÉREZ…»): de dos a cuatro palabras en mayúsculas, sin partículas.
    const PARTICULA = /^(de|del|la|las|los|y|e|al|el)$/i;
    for (const [, n] of s.matchAll(/(?:diputad[oa]|senador[a]?|congresista|ministr[oa])\s+((?:\p{Lu}{2,}\s?){2,4})/gu)) {
      const nombre = n.trim();
      if (nombre.split(/\s+/).some((w) => PARTICULA.test(w))) continue;
      const propio = nombre.toLowerCase().replace(/(^|\s)(\p{Ll})/gu, (q, x, y) => x + y.toUpperCase());
      t = t.replace(new RegExp(`(?<!\\p{L})${nombre.toLowerCase()}(?!\\p{L})`, 'giu'), propio);
    }
    // Nombre de quien preside: se respeta tal como viene (campo de la votación o, si falta, el que sigue a «Presidente:»).
    const nombre = presidente || (s.match(/presidente:\s*([^,]+,\s*\S+(?:\s\S+)?)/i) || [])[1] || '';
    if (nombre) {
      const propio = presidente || nombre.toLowerCase().replace(/(^|\s)(\p{Ll})/gu, (m, x, y) => x + y.toUpperCase());
      t = t.replace(new RegExp(`(?<!\\p{L})${nombre.toLowerCase().replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?!\\p{L})`, 'giu'), propio);
    }
    return t;
  }

  async function cargar(c) {
    if (cache[c]) return cache[c];
    const [d, p, mo] = await Promise.all([
      fetch(`datos/${c}.json`, { cache: 'no-cache' }).then((r) => r.json()),
      Object.keys(proyectos).length ? proyectos : fetch('datos/proyectos.json', { cache: 'no-cache' }).then((r) => r.json()),
      // Sin mociones.json (datos anteriores a las mociones) el sitio sigue funcionando sin ellas.
      Object.keys(mociones).length ? mociones : fetch('datos/mociones.json', { cache: 'no-cache' }).then((r) => (r.ok ? r.json() : {})).catch(() => ({})),
    ]);
    proyectos = p;
    mociones = mo;
    d.eventos.forEach((e) => { e.mociones = e.mociones || []; });
    d.c = c;
    d.color = Object.fromEntries(d.siglas.map((s) => [s.sigla, s.color]));  // color oficial de cada bancada
    d.sigla = (e, i) => (e.b[i] === '-' ? '' : d.siglas[e.b.charCodeAt(i) - 65].sigla);
    d.votaciones = d.eventos.filter((e) => e.tipo === 'votacion');
    d.porId = Object.fromEntries(d.eventos.map((e) => [e.id, e]));
    d.idx = Object.fromEntries(d.parlamentarios.map((m, i) => [m.id, i]));
    d.porParl = Object.fromEntries(d.parlamentarios.map((m) => [m.id, m]));
    resumir(d);
    return (cache[c] = d);
  }

  // Asistencia, votos, coincidencia con su bancada y cambios de bancada de cada parlamentario.
  function resumir(d) {
    d.parlamentarios.forEach((m, i) => {
      Object.assign(m, { asis: { p: 0, a: 0, l: 0, n: 0 }, votos: {}, coinc: 0, compar: 0, tramos: [] });
      for (const e of d.eventos) {
        const v = e.v[i], s = d.sigla(e, i);
        if (v === '-') continue;
        const t = m.tramos[m.tramos.length - 1];
        if (!t || t.sigla !== s) m.tramos.push({ sigla: s, desde: e.fecha, hasta: e.fecha });
        else t.hasta = e.fecha;
        if (e.tipo === 'asistencia') {
          if (e.clase) continue;
          m.asis.n++;
          if (v === 'p' || v === 'P') m.asis.p++; else if (v === 'a') m.asis.a++; else m.asis.l++;
        } else {
          m.votos[v] = (m.votos[v] || 0) + 1;
          const may = mayoria(d, e, s, i);
          if ('SNA'.includes(v) && may) { m.compar++; if (may === v) m.coinc++; }
        }
      }
      m.bancada = m.tramos.length ? m.tramos[m.tramos.length - 1].sigla : '';
    });
  }

  // Opción mayoritaria (Sí, No o Abstención) de una bancada en una votación, sin contar a quien se compara.
  function mayoria(d, e, s, salvo) {
    const n = { S: 0, N: 0, A: 0 };
    for (let j = 0; j < e.v.length; j++) if (j !== salvo && d.sigla(e, j) === s && n[e.v[j]] !== undefined) n[e.v[j]]++;
    const orden = Object.entries(n).sort((a, b) => b[1] - a[1]);
    return orden[0][1] > 0 && orden[0][1] > orden[1][1] ? orden[0][0] : null;
  }

  function cuenta(e) {
    const n = {};
    for (const v of e.v) n[v] = (n[v] || 0) + 1;
    return n;
  }

  // El acta imprime los votos, no el resultado. Se muestra el que declara una fuente oficial (`res`, resultados.py); si
  // ninguna lo declara, se dice: nunca se deduce de comparar Sí y No. El mismo criterio en el Pleno y en las comisiones.
  const FUENTE_RES = { diario: 'el Diario de los Debates', presidencia: 'la Presidencia de la sesión, según el Diario de los Debates',
    portal: 'el portal de mociones', spley: 'el expediente del SPLEY' };
  const SIN_DECLARAR = '<span class="etq" title="Se muestra solo el recuento: tener más votos a favor que en contra no basta, porque puede exigirse otra mayoría">resultado no declarado por la fuente</span>';
  const textoResultado = (r, adm) => (r === 'aprobado' ? (adm ? 'Admitida' : 'Aprobada') : adm ? 'No admitida' : 'Rechazada');
  const declarada = (r, fuente, adm) => `<b class="desenlace ${r === 'aprobado' ? 'si' : 'no'}" title="Resultado declarado por ${esc(fuente)}">${textoResultado(r, adm)}</b>`;
  const desenlace = (e) => (e.res ? declarada(e.res.r, FUENTE_RES[e.res.f], e.res.adm) : SIN_DECLARAR);
  // Lo que el Diario dice de otra manera (`diario.d`): no se usa como declaración, pero se enseña.
  const AVISO_DIARIO = {
    'referencia-diario': (t) => `La fórmula escrita del Diario de los Debates cita otro asunto y no se usa: «${esc(t)}»`,
    'referencia-presidencia': (t) => `La Presidencia nombró otro asunto y no se usa: «${esc(t)}»`,
    'rectifica-presidencia': (t) => `La Presidencia se rectificó. Antes había dicho: «${esc(t)}»`,
  };
  // Los totales impresos del reporte: los leídos, salvo que alguien los haya comprobado a la vista en el PDF (`impreso`).
  const totalesImpresos = (e) => e.impreso?.t || ['si', 'no', 'abstencion'].map((k) => e.totales?.[k] ?? null);
  // Compara cifra a cifra, y solo donde las dos fuentes la dan: lo que una no dice no es una diferencia.
  function cotejar(fuentes) {  // {nombre: [a favor, en contra, abstenciones] o nada}
    const cat = ['los votos a favor', 'los votos en contra', 'las abstenciones'], nombres = Object.keys(fuentes);
    const sin = nombres.filter((k) => !fuentes[k]?.some((z) => z != null)), con = nombres.filter((k) => !sin.includes(k));
    const difieren = cat.filter((_, i) => new Set(con.map((k) => fuentes[k][i]).filter((z) => z != null)).size > 1);
    const faltan = con.map((k) => [k, cat.filter((_, i) => fuentes[k][i] == null)]).filter(([, xs]) => xs.length);
    return { estado: difieren.length ? 'discrepancia' : sin.length ? 'sin_informacion' : faltan.length ? 'parcial' : 'completa', difieren, sin, faltan };
  }
  const enLista = (xs, y = 'y') => (xs.length > 1 ? `${xs.slice(0, -1).join(', ')} ${y} ${xs.at(-1)}` : xs.join(''));
  const DICE_COTEJO = {
    completa: () => 'El registro digital, la fórmula escrita, el anuncio oral y el consolidado nominal coinciden.',
    parcial: (c) => `Los recuentos coinciden en las cifras que dan. ${c.faltan.map(([k, xs]) => `${k}: no dice ${enLista(xs, 'ni')}.`).join(' ')}`,
    sin_informacion: (c) => `Los recuentos que constan coinciden. No hay cifra de: ${enLista(c.sin).toLowerCase()}.`,
  };
  // Detalle en la página de la votación: quién declara el resultado y con qué palabras, y los recuentos, cada uno con su nombre.
  function resultadoOficial(e) {
    const x = e.res, n = cuenta(e), di = e.diario || {}, visto = e.impreso;
    const tot = ([s, no, a]) => `Sí ${s ?? '–'} · No ${no ?? '–'} · Abst. ${a ?? '–'}`;
    const orig = e.v.split('');
    for (const [i, de] of e.const || []) orig[i] = de;
    const filas = ['S', 'N', 'A'].map((v) => orig.filter((o) => o === v).length), acta = totalesImpresos(e);
    // Las filas validadas con el desglose por bancada mandan sobre un total general que no cuadra.
    const choca = acta.some((z, i) => z != null && z !== filas[i]), valen = choca && e.criterio;
    const enPdf = visto ? `<a href="${esc(e.url)}#page=${e.pagina}">comprobado en el PDF, p. ${e.pagina}</a>` : '';
    const leido = ['si', 'no', 'abstencion'].map((k) => e.totales?.[k] ?? null), malLeido = visto && leido.some((z, i) => z !== acta[i]);
    const consolidado = [n.S || 0, n.N || 0, n.A || 0];
    const recuentos = [
      ['Registro digital', tot(valen ? filas : acta), (!choca ? (visto ? `Total impreso en el acta, ${enPdf}.` : acta.includes(null) ? 'El acta deja en blanco lo que falta.' : 'Total impreso en el acta.')
        : !valen ? `Total impreso en el acta; sus filas suman ${tot(filas)}.`
          : `Suma de las filas, igual al desglose por bancada. El total general ${visto ? `impreso dice ${tot(acta)} (${enPdf})` : e.ocr ? `se leyó de una página escaneada como ${tot(acta)} y nadie lo ha comprobado a la vista: puede ser un error de nuestra lectura` : `impreso dice ${tot(acta)}`}.`)
        + (malLeido ? ` La lectura automática del escaneo dio por error ${tot(leido)}.` : '') + (visto?.c ? ` El propio reporte lo explica: «${esc(visto.c)}».` : '')],
      ...(di.n ? [['Fórmula escrita', tot(di.n), 'La que redacta el Diario de los Debates («Efectuada la votación…»).']] : []),
      ...(di.o ? [['Anuncio oral', tot(di.o), `Lo último que dice la Presidencia: «${esc(di.ot)}»`]] : []),
      ['Consolidado nominal', tot(consolidado), e.const ? 'Las filas del acta más las constancias con nombre. Es el que usan los indicadores.' : 'Los votos con nombre. Es el que usan los indicadores.'],
    ];
    const mayoria = (n.S || 0) - (n.N || 0), distinto = x && (x.r === 'aprobado' ? mayoria <= 0 : mayoria >= 0);
    const cotejo = cotejar({ 'Registro digital': acta, 'Filas del registro': filas, 'Fórmula escrita': di.n, 'Anuncio oral': di.o, 'Consolidado nominal': consolidado });
    return `<div class="resultado-fuente">
      ${x ? `<p><b>Resultado oficial</b>: lo declara ${x.u ? `<a href="${esc(x.u)}">${FUENTE_RES[x.f]}</a>` : FUENTE_RES[x.f]}: «${esc(x.t)}»</p>`
        : '<p><b>Resultado oficial</b>: ninguna de las fuentes leídas (Diario de los Debates, portal de mociones y SPLEY) lo declara para esta votación. Se muestra solo el recuento; no se deduce un resultado.</p>'}
      ${distinto ? '<p>No es el que daría una mayoría simple del recuento: la regla de esta votación es otra o la Presidencia dirimió. Vale lo declarado.</p>' : ''}
      ${(x?.x || []).map(([f, r, z]) => `<p class="aviso-datos">Otra fuente no coincide: según ${FUENTE_RES[f]}, ${r === 'aprobado' ? 'se aprobó' : 'se rechazó'} («${esc(z)}»).</p>`).join('')}
      ${(di.d || []).map(([k, f, z]) => `<p class="aviso-datos">${AVISO_DIARIO[`${k}-${f}`](z)} (<a href="${esc(di.u)}">Diario</a>).</p>`).join('')}
      ${cotejo.estado !== 'discrepancia' ? `<p class="meta">${DICE_COTEJO[cotejo.estado](cotejo)}${malLeido ? ` ${recuentos[0][2]}` : ''}</p>` : `<div class="tabla"><table class="recuentos"><caption>Los recuentos de las fuentes no coinciden en ${enLista(cotejo.difieren)}</caption><tbody>${recuentos.map(([k, r, z]) => `<tr><th scope="row">${k}</th><td>${r}</td><td class="meta">${z}</td></tr>`).join('')}</tbody></table></div>
      <p class="meta">No se ajusta ninguno para que cuadren: un voto de viva voz solo entra al consolidado cuando un documento permite atribuirlo sin dudas a una persona y a una votación.</p>`}
    </div>`;
  }
  // Tres capas: el registro original del reporte, las constancias nominales (actas y reporte) y el consolidado.
  const CRITERIO = {
    sentido_no_explicito: 'el acta no dice el sentido del voto', sin_fila_en_el_registro: 'no figura en el registro',
    contradice_voto_registrado_sin_cambio_explicito: 'contradice un voto ya registrado sin decir que lo cambia',
    identidad_no_resuelta: 'no se identifica a la persona', evento_ambiguo: 'no se sabe a qué votación se refiere',
    evento_no_encontrado: 'no se encuentra la votación', evento_por_revisar: 'el registro de esta votación está por revisar',
    fuentes_contradictorias: 'las fuentes no coinciden', sin_llamado: 'no se encuentra el llamado', sin_total_en_el_acta: 'el acta no da el total',
    registro_nominal_sin_votacion_igual: 'la lista de votos del acta no es la de ninguna votación leída de ese día',
    varias_votaciones_con_el_mismo_registro: 'más de una votación tiene esa lista de votos',
    asunto_del_acta_distinto: 'la votación con esa lista de votos trata de otro asunto',
    orden_del_acta_distinto: 'el orden del acta no es el de las votaciones',
    total_y_registro_nominal_distintos: 'el total y la lista de votos del acta llevan a votaciones distintas',
  };
  const PEDIDO = { si: 'a favor', no: 'en contra', abstencion: 'abstención', presente: 'presente' };
  function totalesTexto(n, vot) {
    return vot ? `Sí ${n.S || 0} · No ${n.N || 0} · Abst. ${n.A || 0} · Sin resp. ${n.R || 0}` : `Presentes ${(n.p || 0) + (n.P || 0)} · Ausentes ${n.a || 0}`;
  }
  function constancias(d, e) {
    if (!e.const && !e.cpend) return '';
    const vot = e.tipo === 'votacion';
    const orig = e.v.split('');
    for (const [i, de] of e.const || []) orig[i] = de;
    const n0 = {}; for (const v of orig) n0[v] = (n0[v] || 0) + 1;
    const imp = e.totales || {}, tv = totalesImpresos(e).map((z) => z ?? '–');
    const impreso = vot ? `Sí ${tv[0]} · No ${tv[1]} · Abst. ${tv[2]}` : `Presentes ${imp.presente ?? '–'} · Ausentes ${imp.ausente ?? '–'}`;
    const fila = ([i, de, f]) => `<tr><td><a href="#/${d.c}/p/${d.parlamentarios[i].id}">${esc(d.parlamentarios[i].nombre)}</a></td><td>${VOTO[de][0]}</td><td>${VOTO[e.v[i]][0]}</td><td>${esc(f)}</td></tr>`;
    const nombre = (i, n) => (i >= 0 ? esc(d.parlamentarios[i].nombre) : esc(n || 'sin nombre'));
    const pend = (e.cpend || []).map(([i, n, a, k]) => `<li>${nombre(i, n)}: ${esc(PEDIDO[a] || a || 'sin sentido')} · ${esc(CRITERIO[k] || k.replaceAll('_', ' '))}</li>`).join('');
    return `<h2>Constancias</h2>
      <p class="meta">La Presidencia dejó constancia ${vot ? 'del voto' : 'de la asistencia'} de estas personas (en el acta o al pie del reporte). El registro original no cambia; el resultado consolidado las incorpora una sola vez y se usa en los indicadores. Los totales impresos se conservan tal cual.</p>
      <div class="tabla"><table><tbody><tr><th>Totales impresos</th><td>${impreso}</td></tr><tr><th>Registro original</th><td>${totalesTexto(n0, vot)}</td></tr><tr><th>Consolidado</th><td>${totalesTexto(cuenta(e), vot)}</td></tr></tbody></table></div>
      ${e.const ? `<div class="tabla"><table><thead><tr><th>Nombre</th><th>Registro original</th><th>Consolidado</th><th>Fuente</th></tr></thead><tbody>${e.const.map(fila).join('')}</tbody></table></div>` : ''}
      ${pend ? `<p class="meta">Pendientes de revisión (no se aplican):</p><ul class="lista">${pend}</ul>` : ''}`;
  }

  // Las que no están en ningún evento: se cuentan y se enlaza el acta, sin asignarles una votación o un llamado.
  function constanciasSueltas(d) {
    if (!d.constancias) return '';
    const { voto: v, asistencia: a, sin_evento: sueltas } = d.constancias, juntas = new Map();
    for (const [f, tipo, i, n, valor, k, url, p] of sueltas) {
      const clave = [f, tipo, valor, k, url, p].join('|');
      if (!juntas.has(clave)) juntas.set(clave, { f, tipo, valor, k, url, p, quienes: [] });
      juntas.get(clave).quienes.push(i >= 0 ? d.parlamentarios[i].nombre : n || 'sin nombre');
    }
    const enEvento = (v.pendiente || 0) + (a.pendiente || 0) - sueltas.length;
    const cuantas = (n, uno, varios) => `${miles(n || 0)} ${n === 1 ? uno : varios}`;
    return `<h2>Constancias sin votación o llamado (${sueltas.length})</h2>
      <p class="meta">El acta deja constancia del voto o de la asistencia de estas personas, pero no se puede ligar con certeza a ninguna votación o llamado de los leídos: no se aplican. Del resto, se incorporaron ${cuantas(v.aplicada, 'voto', 'votos')} y ${cuantas(a.aplicada, 'asistencia', 'asistencias')}, ${cuantas((v.ya_registrada || 0) + (a.ya_registrada || 0), 'ya constaba', 'ya constaban')} y ${cuantas(enEvento, 'sigue pendiente', 'siguen pendientes')} en la página de su votación o llamado.</p>
      <ul class="lista">${[...juntas.values()].map((x) => `<li>${fecha(x.f)}, ${x.tipo === 'voto' ? `voto ${PEDIDO[x.valor] || 'sin sentido'}` : 'asistencia'}: ${esc(x.quienes.join('; '))} · ${esc(CRITERIO[x.k] || x.k.replaceAll('_', ' '))} <span class="meta">(<a href="${esc(x.url)}#page=${x.p}">acta, p. ${x.p}</a>)</span></li>`).join('') || '<li>Ninguna.</li>'}</ul>`;
  }

  function resultado(e) {
    const n = cuenta(e);
    return e.tipo === 'votacion'
      ? `${desenlace(e)} · Sí ${n.S || 0} · No ${n.N || 0} · Abst. ${n.A || 0}${e.const ? ' <span class="meta">(con constancias)</span>' : ''}`
      : `Presentes ${(n.p || 0) + (n.P || 0)} de ${e.v.length}`;
  }

  // Sesiones y días: `jornadas` (publicar.py) trae el número oficial de cada sesión. Una sesión puede durar varios días y un día,
  // tener dos sesiones. Una jornada es un día de una cámara; si las dos sesionan el mismo día son dos jornadas y un solo día.
  // Si algún día no tiene número publicado, el indicador cuenta jornadas, no sesiones.
  function contarSesiones(ds) {
    const js = ds.flatMap((d) => d.jornadas.map((j) => ({ ...j, jornada: d.c + j.f }))).filter((j) => j.k !== 'junta_preparatoria');
    const distintos = (k) => new Set(js.map((j) => j[k])).size;
    const ses = js.filter((j) => j.n && !j.c).length, dias = distintos('f'), jornadas = distintos('jornada'), sin = js.filter((j) => !j.n).length;
    const enDias = `en ${dias} ${dias === 1 ? 'día' : 'días distintos'}`;
    return { n: sin ? jornadas : ses, que: sin ? 'jornadas con datos' : 'sesiones', dias, jornadas, sin, ses,
      detalle: `del Pleno ${enDias}${sin ? `: ${ses} sesiones numeradas y ${sin} ${sin === 1 ? 'jornada' : 'jornadas'} sin número de sesión publicado` : ''}` };
  }
  const nombreSesion = (j) => (j.n ? `${j.n}.ª sesión${j.k === 'instalacion' ? ', de instalación' : ''}${j.c ? ', continuación' : ''}${j.t ? ` (${j.t})` : ''}`
    : j.k === 'junta_preparatoria' ? 'Junta Preparatoria' : 'Sesión sin número publicado');

  // Hemiciclo: filas concéntricas, asientos repartidos según el largo de cada arco y ordenados de izquierda a derecha.
  function asientos(n) {
    const filas = n <= 20 ? 2 : n <= 60 ? 5 : 8, r0 = 0.4;  // una comisión cabe en dos filas
    const radios = Array.from({ length: filas }, (_, k) => r0 + ((1 - r0) * k) / (filas - 1));
    const suma = radios.reduce((a, b) => a + b, 0);
    let por = radios.map((r) => Math.round((n * r) / suma));
    por[filas - 1] += n - por.reduce((a, b) => a + b, 0);
    const out = [];
    radios.forEach((r, k) => {
      for (let j = 0; j < por[k]; j++) {
        const t = Math.PI * (1 - (por[k] === 1 ? 0.5 : j / (por[k] - 1)));
        out.push({ x: r * Math.cos(t), y: -r * Math.sin(t), t });
      }
    });
    out.sort((a, b) => b.t - a.t);
    // Lo que quepa entre filas y entre vecinos de una misma fila (en una comisión hay pocos por fila).
    const entreVecinos = Math.min(...radios.map((r, k) => (Math.PI * r) / Math.max(por[k] - 1, 1)));
    return { out, radio: Math.min(((1 - r0) / (filas - 1)) * 0.42, entreVecinos * 0.45) };
  }

  // Orden de presentación de las bancadas en el hemiciclo, de izquierda a derecha (propuesta de Andre Carrillo,
  // proyecto-ushnu/ushnu-congreso-sitio#1). No reordena `d.siglas`: ese array indexa los códigos de las actas.
  // Una bancada que no esté en la lista va al final, en el orden de siempre.
  const ORDEN_HEMICICLO = ['JP', 'AN', 'PCO', 'GM', 'PBG', 'RP', 'FP'];

  function hemicicloPartes(d, e, modo, rotulo, resalta = '') {
    const orden = [
      ...ORDEN_HEMICICLO.filter((s) => d.siglas.some((x) => x.sigla === s)),
      ...d.siglas.map((s) => s.sigla).filter((s) => !ORDEN_HEMICICLO.includes(s)),
    ];
    const prio = 'SNARPp' + LICENCIA + 'a-?';
    const gente = d.parlamentarios.map((m, i) => ({ m, i, s: d.sigla(e, i), v: e.v[i] }))
      .filter((g) => g.v !== '-')
      .sort((a, b) => (orden.indexOf(a.s) - orden.indexOf(b.s)) || (prio.indexOf(a.v) - prio.indexOf(b.v)) || a.m.nombre.localeCompare(b.m.nombre));
    const { out, radio } = asientos(gente.length);
    const m = Math.max(0.06, radio + 0.01);  // margen del lienzo: que los asientos de los extremos no se corten
    const puntos = gente.map((g, k) => {
      const color = resalta ? (g.s === resalta ? d.color[g.s] : '#d6d6dc') : modo === 'bancada' ? d.color[g.s] : VOTO[g.v][1];
      const borde = color === '#ffffff' || color === '#e6e6e9' ? ' stroke="#b5b5bb" stroke-width="0.004"' : '';
      return `<a href="#/${d.c}/p/${g.m.id}"><circle cx="${out[k].x.toFixed(4)}" cy="${out[k].y.toFixed(4)}" r="${radio.toFixed(4)}" fill="${color}"${borde}><title>${esc(g.m.nombre)} (${g.s}): ${esc(rotulo ? rotulo(g.m.id) : VOTO[g.v][0])}</title></circle></a>`;
    }).join('');
    const n = {};
    gente.forEach((g) => { const k = modo === 'bancada' ? g.s : g.v; n[k] = (n[k] || 0) + 1; });
    const claves = resalta ? [resalta].filter((s) => n[s]) : modo === 'bancada' ? orden.filter((s) => n[s]) : prio.split('').filter((v) => n[v]);
    const leyenda = claves.map((k) => modo === 'bancada'
      ? `<li><span class="punto" style="background:${d.color[k]}"></span>${esc(d.siglas.find((s) => s.sigla === k).nombre)} (${k})<b>${n[k]}</b></li>`
      : `<li><span class="punto" style="background:${VOTO[k][1]}"></span>${VOTO[k][0]}<b>${n[k]}</b></li>`).join('');
    return {
      svg: `<svg viewBox="${(-1 - m).toFixed(3)} ${(-1 - m).toFixed(3)} ${(2 + 2 * m).toFixed(3)} ${(1 + 2 * m).toFixed(3)}" role="img" aria-label="Hemiciclo con ${gente.length} escaños">${puntos}</svg>`,
      leyenda: `<ul class="leyenda">${leyenda}</ul>`,
    };
  }
  function hemiciclo(d, e, modo, rotulo, resalta = '') {
    const p = hemicicloPartes(d, e, modo, rotulo, resalta);
    return `<div class="hemi">${p.svg}${p.leyenda}</div>`;
  }

  // Ruta de navegación (›): enlace a cada nivel; el último se muestra como página actual.
  const ruta = (partes) => `<nav class="migas" aria-label="Ruta de navegación">${partes.map(([h, t], k) => `${k ? '<span class="migas__sep" aria-hidden="true">›</span>' : ''}${h ? `<a href="${h}">${t}</a>` : `<span aria-current="page">${t}</span>`}`).join('')}</nav>`;
  const migas = (c, seccion, actual) => {
    if (!c) return '';
    const p = [['#/', 'Inicio']];
    p.push(seccion ? [`#/${c}`, CAMARAS[c]] : [null, CAMARAS[c]]);
    if (seccion) p.push(actual ? [`#/${c}/${seccion[0]}`, seccion[1]] : [null, seccion[1]]);
    if (actual) p.push([null, actual]);
    return ruta(p);
  };

  // Asientos de comisión: semicírculo en filas concéntricas, con ángulos escalonados entre filas
  // (sin columnas radiales) y reparto proporcional de escaños al largo de cada arco.
  function asientosComision(n) {
    if (!n) return { out: [], radio: 0.1 };
    const filas = n <= 6 ? 1 : n <= 13 ? 2 : n <= 27 ? 3 : n <= 45 ? 4 : 5;
    const r0 = filas === 1 ? 0.82 : filas === 2 ? 0.52 : filas === 3 ? 0.48 : filas === 4 ? 0.46 : 0.45;
    const radios = filas === 1 ? [r0] : Array.from({ length: filas }, (_, k) => r0 + ((1 - r0) * k) / (filas - 1));
    const suma = radios.reduce((a, b) => a + b, 0);
    const exactos = radios.map((r) => (n * r) / suma);
    const por = exactos.map(Math.round);
    let dif = n - por.reduce((a, b) => a + b, 0);
    for (let k = filas - 1; dif > 0; k = (k - 1 + filas) % filas) { por[k]++; dif--; }
    for (let k = filas - 1; dif < 0; k = (k - 1 + filas) % filas) {
      if (por[k] > 1) { por[k]--; dif++; }
    }
    const out = [];
    radios.forEach((r, k) => {
      for (let j = 0; j < por[k]; j++) {
        const t = Math.PI * (1 - (j + 0.5) / por[k]);
        out.push({ x: r * Math.cos(t), y: -r * Math.sin(t), t });
      }
    });
    out.sort((a, b) => b.t - a.t);
    const separacion = filas > 1 ? (1 - r0) / (filas - 1) : 0.4;
    const cuerdas = radios.flatMap((r, k) => por[k] > 1 ? [2 * r * Math.sin(Math.PI / (2 * por[k]))] : [0.4]);
    const radio = Math.min(0.42 * separacion, ...cuerdas.map((c) => 0.42 * c), 0.17);
    return { out, radio };
  }

  // Comisión: hemiciclo con los miembros y la presidencia fuera del arco, en la mesa (centro inferior).
  function sala(d, e, modo, rotulo, resalta = '') {
    const orden = [
      ...ORDEN_HEMICICLO.filter((s) => d.siglas.some((x) => x.sigla === s)),
      ...d.siglas.map((s) => s.sigla).filter((s) => !ORDEN_HEMICICLO.includes(s)),
    ];
    const prio = 'SNARPp' + LICENCIA + 'a-?';
    const gente = d.parlamentarios.map((m, i) => ({ m, i, s: d.sigla(e, i), v: e.v[i] }))
      .filter((g) => g.v !== '-');
    const esPres = (g) => !!rotulo && rotulo(g.m.id) === 'Presidente';
    const pres = gente.find(esPres);
    const resto = gente.filter((g) => !esPres(g))
      .sort((a, b) => (orden.indexOf(a.s) - orden.indexOf(b.s)) || (prio.indexOf(a.v) - prio.indexOf(b.v)) || a.m.nombre.localeCompare(b.m.nombre));
    const { out, radio } = asientosComision(resto.length);
    const r = Math.min(radio, 0.22);
    const m = Math.max(0.06, r + 0.01);
    const color = (g) => (resalta ? (g.s === resalta ? d.color[g.s] : '#d6d6dc') : modo === 'bancada' ? d.color[g.s] : VOTO[g.v][1]);
    const punto = (g, x, y) => {
      const fill = color(g), borde = fill === '#ffffff' || fill === '#e6e6e9' ? ' stroke="#b5b5bb" stroke-width="0.004"' : '';
      const cargo = rotulo ? rotulo(g.m.id) : '';
      return `<a href="#/${d.c}/p/${g.m.id}"><circle cx="${x.toFixed(4)}" cy="${y.toFixed(4)}" r="${r.toFixed(4)}" fill="${fill}"${borde}><title>${esc(g.m.nombre)} (${g.s})${cargo ? ' · ' + esc(cargo) : ''}: ${esc(VOTO[g.v][0])}</title></circle></a>`;
    };
    const puntos = resto.map((g, k) => punto(g, out[k].x, out[k].y)).join('');
    // La presidencia va en la mesa, fuera del hemiciclo (centro inferior).
    const mesaY = r + 0.16;
    const mesa = pres ? `<g class="mesa-presidencia">${punto(pres, 0, mesaY)}<text x="0" y="${(mesaY + r + 0.085).toFixed(4)}" text-anchor="middle" class="etq-mesa" font-size="0.085">Presidencia</text></g>` : '';
    const yb = pres ? mesaY + r + 0.18 : m;
    const n = {};
    gente.forEach((g) => { const k = modo === 'bancada' ? g.s : g.v; n[k] = (n[k] || 0) + 1; });
    const claves = resalta ? [resalta].filter((x) => n[x]) : modo === 'bancada' ? orden.filter((x) => n[x]) : prio.split('').filter((v) => n[v]);
    const leyenda = claves.map((k) => modo === 'bancada'
      ? `<li><span class="punto" style="background:${d.color[k]}"></span>${esc(d.siglas.find((x) => x.sigla === k).nombre)} (${k})<b>${n[k]}</b></li>`
      : `<li><span class="punto" style="background:${VOTO[k][1]}"></span>${VOTO[k][0]}<b>${n[k]}</b></li>`).join('');
    return `<div class="hemi sala"><svg viewBox="${(-1 - m).toFixed(3)} ${(-1 - m).toFixed(3)} ${(2 + 2 * m).toFixed(3)} ${(yb + 1 + m).toFixed(3)}" role="img" aria-label="Comisión: ${gente.length} miembros en hemiciclo, con la presidencia en la mesa">${puntos}${mesa}</svg><ul class="leyenda">${leyenda}</ul></div>`;
  }

  // ---------- Vistas ----------

  async function inicio() {
    const [flujo, ...ds] = await Promise.all([fetch('datos/flujo.json', { cache: 'no-cache' }).then((r) => (r.ok ? r.json() : null)).catch(() => null), ...Object.keys(CAMARAS).map(cargar)]);
    const hora = new Date(ds[0].actualizado).toLocaleString('es-PE', { dateStyle: 'long', timeStyle: 'short', timeZone: 'America/Lima' });
    const nIni = (d, k) => d.iniciativas?.[k]?.filas.length || 0;
    const sum = (fn) => ds.reduce((a, d) => a + fn(d), 0);
    const tot = {
      escaños: sum((d) => d.parlamentarios.length),
      bancadas: sum((d) => d.siglas.length),
      sesiones: contarSesiones(ds),
      votaciones: sum((d) => d.votaciones.length),
      proyectos: sum((d) => nIni(d, 'proyectos')),
      mociones: sum((d) => nIni(d, 'mociones')),
    };
    const tarjetas = ds.map((d) => {
      const ult = d.eventos[d.eventos.length - 1];
      const vots = d.votaciones.filter((e) => e.fecha === ult.fecha).slice(-3).reverse();
      const asis = ['p', 'n'].map((k) => d.parlamentarios.reduce((a, m) => a + m.asis[k], 0));
      const lista = vots.length
        ? `<ul class="lista compacta">${vots.map((e) => `<li><a href="#/${d.c}/v/${e.id}">${esc(corto(legible(e.asunto, e.presidente) || 'Votación', 120))}</a><br><span class="meta">${e.hora} · ${resultado(e)}</span></li>`).join('')}</ul>`
        : '<p class="meta">Esa sesión no tuvo votaciones.</p>';
      return `<section class="tarjeta tarjeta--camara" aria-labelledby="t-${d.c}">
        <div class="tarjeta__cab"><h2 id="t-${d.c}"><a href="#/${d.c}">${CAMARAS[d.c]}</a></h2><span class="etq">${d.parlamentarios.length} escaños</span></div>
        <p class="meta">${d.siglas.length} bancadas · última sesión con datos: <a href="#/${d.c}/sesion/${ult.fecha}">${fecha(ult.fecha)}</a></p>
        ${hemiciclo(d, ult, 'bancada')}
        <ul class="indicadores pequenos"><li><b>${frac(...asis, 'registros de asistencia')}</b> asistencia media</li><li><b>${d.votaciones.length}</b> votaciones</li><li><b>${nIni(d, 'proyectos').toLocaleString(NUM)}</b> expedientes de proyectos</li><li><b>${nIni(d, 'mociones').toLocaleString(NUM)}</b> mociones</li></ul>
        <h3>Votaciones de esa sesión</h3>
        ${lista}
      </section>`;
    }).join('');
    const num = (n) => n.toLocaleString(NUM);
    const diagramaLeyes = () => {
      const x = flujo;
      if (!x?.ley) return '';
      const escala = 10, altoDe = (cols) => Math.ceil(Math.max(1, ...cols.map((k) => k.n / escala)) / 8) * 12 - 4;  // 8 puntos por fila
      const alto = Math.max(72, altoDe(x.grupos.flatMap((g) => g.cols)));
      const sub = (k) => (k.x < k.n ? (k.t === 'Publicado como ley' ? `en ${k.x} leyes` : `en ${k.x} textos`) : '');
      const grupos = x.grupos.map((g) => `<div class="leyes-grupo" style="--cols:${g.cols.length};--alto-grupo:${altoDe(g.cols)}px"><h3>${esc(g.t)}</h3><div class="leyes-grid">${g.cols.map((k) => columnaEtapa(k.t, k.n, escala, sub(k))).join('')}</div></div>`).join('');
      const cierre = x.cierre.map((k) => `<span>${esc(k.t)}: <b>${num(k.n)}</b></span>`).join(' · ');
      const esp = x.especiales.map((v) => `<li><b>${esc(v.t)}</b>: ${num(v.n)}${v.e.length ? ` (${v.e.map(([t, n]) => `${num(n)} ${esc(t.toLowerCase())}`).join(', ')})` : ''}${v.fuera ? ' <span class="meta">· numeración propia, fuera de los totales</span>' : ''}<br><span class="meta">${esc(v.nota.replace(/^[^:]+: /, ''))}</span></li>`).join('');
      const enlacePl = (k) => `<a href="${enlaceIni('pl', k)}">${numIni(k)}</a>`;
      const leyes = x.leyes.map((l) => `<li><a href="${enlaceIni('pl', l.id)}">${esc(l.n)}</a>: ${esc(corto(legible(l.t).replace(/^Ley (que |de )?/i, (m, y) => y || ''), 150))}<br><span class="meta">${l.id.endsWith('-CR') ? 'Tramitada por el Congreso en conjunto' : `${l.de.length === 1 ? 'De una iniciativa' : `De ${l.de.length} iniciativas`}: ${l.de.map(enlacePl).join(', ')}`}</span></li>`).join('');
      const varias = x.leyes.filter((l) => l.de.length > 1).length;
      return `<section class="leyes-flujo" aria-labelledby="t-flujo">
        <div class="leyes-flujo__cab">
          <span>PROYECTOS DE LEY EN CURSO</span>
          <span>${num(x.unicas)} iniciativas únicas · ${num(x.expedientes)} expedientes</span>
        </div>
        ${titulo('h2', 'En qué etapa está cada proyecto', `<p><b>Expedientes</b>: los números que asignó cada cámara (${num(x.por_camara.diputados)} en Diputados y ${num(x.por_camara.senado)} en el Senado).</p>
          <p><b>Iniciativas únicas</b>: un proyecto aprobado en Diputados recibe otro número en el Senado. ${num(x.reinscritas)} expedientes del Senado son esa segunda numeración: la misma iniciativa, que cuenta una vez, en la etapa de la cámara que la tramita ahora.</p>
          <p><b>Textos</b>: ${num(x.fusionadas)} iniciativas se aprobaron fusionadas en el texto de otra. Siguen siendo iniciativas distintas y se cuentan todas; debajo de la cifra se dice en cuántos textos van.</p>
          <p><b>Etapas</b>: agrupan el estado actual del SPLEY. «Aprobado por el Senado» y «Con autógrafa» ya pasaron por las dos cámaras; «Publicado» es el último paso. El SPLEY todavía no ha usado un estado de promulgación ni de observación del Ejecutivo: tendrán su propia columna cuando aparezcan.</p>
          <p><b>Procedimientos especiales</b>: las reformas constitucionales, los cambios al Reglamento, las resoluciones de una sola cámara y lo que ve el Congreso en conjunto no siguen este recorrido y van aparte.</p>`, ' id="t-flujo"')}
        <p class="leyes-flujo__sub">${num(x.ley)} iniciativas con trámite de ley, según su etapa actual en el SPLEY. Cada punto representa ~${escala}.</p>
        <div class="leyes-grupos" style="--alto-puntos:${alto}px">${grupos}</div>
        <p class="leyes-flujo__nota">Trámite terminado sin ley: ${cierre}.</p>
        <details class="leyes-flujo__det"><summary>Leyes publicadas y de qué iniciativas vienen (${x.leyes.length})</summary><p class="meta">${varias} de estas ${x.leyes.length} leyes reúnen varias iniciativas. Además se publicaron ${x.otras_normas} resoluciones legislativas, que no son leyes.</p><ul class="lista">${leyes}</ul></details>
        <details class="leyes-flujo__det"><summary>Procedimientos especiales (${num(x.especiales.reduce((a, v) => a + v.n, 0))})</summary><ul class="lista">${esp}</ul></details>
        <p class="leyes-flujo__pie"><a href="#/entre-camaras">Qué hizo el Senado con lo que aprobó Diputados&nbsp;→</a></p>
        <p class="leyes-flujo__pie">Ver todos los proyectos y mociones: <a href="#/diputados/iniciativas">Cámara de Diputados →</a> <a href="#/senado/iniciativas">Senado →</a></p>
      </section>`;
    };
    return `<section class="portada-hero">
      <div class="portada-hero__contenido">
        <h1>Conducta legislativa,<br><em>acta por acta</em></h1>
        <p class="portada__intro">Un observatorio de lo que ocurre en Plaza Bolívar: Asistencia, votaciones nominales e iniciativas de los 190 parlamentarios, reconstruidas desde las actas del Pleno.</p>
        <div class="portada__acciones">
          <a class="portada__btn" href="#/senado">Explorar Senado →</a>
          <a class="portada__btn" href="#/diputados">Explorar Diputados →</a>
        </div>
      </div>
    </section>
    <ul class="indicadores portada-ind">
      <li><b>${tot.escaños}</b> parlamentarios<span>${tot.bancadas} bancadas en las dos cámaras</span></li>
      <li><b>${tot.sesiones.n}</b> ${tot.sesiones.que}<span>${tot.sesiones.detalle}</span></li>
      <li><b>${tot.votaciones}</b> votaciones<span>nominales leídas de las actas</span></li>
      <li><b>${num((flujo?.unicas ?? tot.proyectos) + tot.mociones)}</b> iniciativas<span>${flujo ? `${num(flujo.unicas)} proyectos distintos (${num(flujo.expedientes)} expedientes)` : `${num(tot.proyectos)} expedientes de proyectos`} y ${num(tot.mociones)} mociones</span></li>
    </ul>
    ${diagramaLeyes()}
    <div class="tarjetas">${tarjetas}</div>`;
  }

  // Una columna de los gráficos de etapas (portada y comisiones): puntos, cifra y nombre.
  function columnaEtapa(et, n, escala, sub = '') {
    const dots = '<span class="leyes-punto"></span>'.repeat(n ? Math.max(1, Math.round(n / escala)) : 0);
    return `<div class="leyes-col">
        <div class="leyes-puntos" aria-hidden="true">${dots}</div>
        <div class="leyes-num">${n.toLocaleString(NUM)}</div>
        <div class="leyes-etq">${esc(et)}</div>${sub ? `<div class="leyes-sub">${esc(sub)}</div>` : ''}
      </div>`;
  }

  async function trabajoParlamentario(c) {
    const d = await cargar(c);
    const s = contarSesiones([d]);
    const nIni = (k) => d.iniciativas?.[k]?.filas.length || 0;
    return `${migas(c, ['trabajo', 'Trabajo parlamentario'])}
      <h1>${CAMARAS[c]}: Trabajo parlamentario</h1>
      <p class="meta">Explora las votaciones, la asistencia al Pleno y los proyectos de ley y mociones presentados en esta cámara.</p>
      <div class="tarjetas">
        <a class="tarjeta" href="#/${c}/votaciones">
          <h2>Sesiones y Debates</h2>
          <p class="meta">${d.votaciones.length} votaciones registradas en ${s.n} ${s.que} del Pleno.</p>
        </a>
        <a class="tarjeta" href="#/${c}/asistencia">
          <h2>Asistencia</h2>
          <p class="meta">Registro de asistencia, licencias y ausencias por sesión y parlamentario.</p>
        </a>
        <a class="tarjeta" href="#/${c}/iniciativas">
          <h2>Proyectos y mociones</h2>
          <p class="meta">${nIni('proyectos').toLocaleString(NUM)} proyectos de ley (SPLEY) y ${nIni('mociones').toLocaleString(NUM)} mociones de orden del día.</p>
        </a>
      </div>`;
  }

  // ---------- Kaplan-Meier: tiempo en comisión hasta dictamen, archivo o retiro (módulo de Análisis) ----------
  // Cohorte: proyectos que fueron dirigidos a una comisión. Evento: salida de comisión (primer dictamen,
  // dictamen de inhibición, archivo o retiro). Quien sigue en comisión al corte cuenta con los días que lleva.
  const KM_COLORES = ['#1f2a68', '#c2185b', '#00838f', '#bf360c', '#2e7d32', '#6a1b9a', '#ad8b00', '#455a64',
    '#5d4037', '#0277bd', '#d84315', '#558b2f', '#4527a0', '#00897b', '#8e24aa', '#c62828'];
  const KM_MIN = 5, KM_MAX = 12, KM_RIESGO_MIN = 5;
  const DEL_PERIODO_ANTERIOR = 'Vienen del periodo 2021-2026';  // los que Diputados actualizó: el proponente del portal no es quien los presentó
  const KM_FUERA = /^(camara de diputados( - actualizacion)?|instituciones publicas autonomas)$/;
  const KM_SALIDA = new Set(['dictamen', 'dictamen_no', 'inhibicion', 'archivado', 'retirado']);
  const kmDias = (a, b) => Math.max(0, Math.round((Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / 86400000));
  function kmPasos(obs) {
    const times = [...new Set(obs.map((o) => o.t))].sort((a, b) => a - b);
    const pasos = [[0, 1]], ticks = [];
    let riesgo = obs.length, s = 1, mediana = null, hasta = 0;
    for (const t of times) {
      if (riesgo < KM_RIESGO_MIN) break;  // con muy pocos proyectos la cola no es fiable
      hasta = t;
      const enT = obs.filter((o) => o.t === t);
      const d = enT.filter((o) => o.evento).length, c = enT.length - d;
      if (d) {
        s *= 1 - d / riesgo;
        pasos.push([t, s]);
        if (mediana === null && s <= 0.5) mediana = t;
      }
      if (c) ticks.push([t, s]);
      riesgo -= enT.length;
    }
    return { pasos, ticks, mediana, final: s, hasta };
  }
  const kmValor = (r, t) => r.pasos.reduce((s, [tt, ss]) => (tt <= t ? ss : s), 1);
  const kmPct = pctN;
  // Comisión de un proyecto: la del primer dictamen o, si aún no lo tiene, la última asignada.
  // Si el registro nombra varias comisiones en un mismo paso, se usa la primera.
  function kmComision(x) {
    const h = x?.h || [];
    const dic = h.find((r) => (r.c === 'dictamen' || r.c === 'dictamen_no') && r.d);
    const asig = h.filter((r) => r.c === 'comision' && r.d).slice(-1)[0];
    return ((dic || asig)?.d || '').split(';')[0].trim() || 'Sin comisión asignada';
  }
  const kmNombreComision = (d) => (/^Comisi[oó]n\b/i.test(d) ? d : /^Bicameral\b/i.test(d) ? `Comisión ${d}`
    : d === 'Sin comisión asignada' ? d : `Comisión de ${d}`);
  // Gráfico interactivo: cambiar de agrupación, mostrar u ocultar series y consultar valores al pasar el cursor.
  function montarKm(caja, modos) {
    const estado = { modo: 'bancada', ampliar: false, ocultos: { bancada: new Set(), comision: new Set() }, resalta: null, geom: null, vis: [], mostrados: [] };
    caja.innerHTML = `<div class="km__controles">
      <div class="botones" role="group" aria-label="Agrupar los proyectos por"><button type="button" data-km-modo="bancada" aria-pressed="true">Por bancada</button><button type="button" data-km-modo="comision" aria-pressed="false">Por comisión</button></div>
      <button type="button" class="boton-texto km__ampliar" hidden></button></div>
      <div class="km__grafico"><div class="km__svg"></div><div class="km__tip" role="status" hidden></div></div>
      <p class="meta km__sin-series" hidden>Todas las series están ocultas; pulsa una en la leyenda para mostrarla.</p>
      <p class="meta km__resumen" hidden></p>
      <ul class="km__leyenda" aria-label="Series del gráfico: pulsa para ocultar o mostrar"></ul>
      <div class="km__datos"></div>`;
    const elSvg = caja.querySelector('.km__svg'), elTip = caja.querySelector('.km__tip');
    const elLey = caja.querySelector('.km__leyenda'), elRes = caja.querySelector('.km__resumen');
    const elDat = caja.querySelector('.km__datos'), elVacio = caja.querySelector('.km__sin-series');
    const btnAmpliar = caja.querySelector('.km__ampliar');
    const ocultarTip = () => {
      elTip.hidden = true;
      const svg = elSvg.querySelector('svg');
      if (!svg) return;
      svg.querySelector('.km__guia')?.style.setProperty('display', 'none');
      svg.querySelector('.km__punto')?.style.setProperty('display', 'none');
    };
    function resaltar(id) {
      estado.resalta = id;
      const set = estado.ocultos[estado.modo];
      caja.querySelectorAll('.km__curva').forEach((el) => {
        const visible = !set.has(el.dataset.kmId);
        el.classList.toggle('km__oculta', !visible);
        el.classList.toggle('km__atenuada', !!id && el.dataset.kmId !== id);
        if (id && el.dataset.kmId === id) el.classList.remove('km__atenuada');
      });
    }
    function aplicarVisibilidad(mostrados) {
      const set = estado.ocultos[estado.modo];
      estado.vis = mostrados.filter((g) => !set.has(g.id));
      caja.querySelectorAll('.km__ley').forEach((b) => {
        const on = !set.has(b.dataset.kmId);
        b.setAttribute('aria-pressed', String(on));
        b.classList.toggle('km__apagada', !on);
      });
      elVacio.hidden = estado.vis.length > 0;
      if (!estado.vis.length) ocultarTip();
      resaltar(null);
    }
    function dibujar() {
      ocultarTip();
      const modo = estado.modo, todos = modos[modo];
      const elegibles = todos.filter((g) => g.obs.length >= KM_MIN);
      const mostrados = estado.ampliar ? elegibles : elegibles.slice(0, KM_MAX);
      const resto = elegibles.slice(KM_MAX);
      const chicos = todos.length - elegibles.length;
      estado.mostrados = mostrados;
      btnAmpliar.hidden = !resto.length;
      if (resto.length) btnAmpliar.textContent = estado.ampliar ? `Ver solo los ${KM_MAX} grupos más numerosos`
        : `Ver los ${resto.length} grupos restantes (${resto.reduce((a, g) => a + g.obs.length, 0)} proyectos)`;
      const xMax = Math.max(1, ...mostrados.flatMap((g) => g.obs.map((o) => o.t)));
      const paso = [7, 14, 30, 60, 90, 180, 365, 730].find((w) => xMax / w <= 8) || 1000;
      const ticksX = [];
      for (let t = 0; t <= xMax; t += paso) ticksX.push(t);
      const W = 860, HH = 360, L0 = 58, R0 = 18, T0 = 16, B0 = 46;
      const X = (t) => L0 + (t / xMax) * (W - L0 - R0);
      const Y = (s) => T0 + (1 - s) * (HH - T0 - B0);
      const geo = { W, HH, L0, R0, T0, B0, xMax, X, Y };
      estado.geom = geo;
      const visSet = estado.ocultos[modo];
      const por = modo === 'bancada' ? 'bancada o proponente' : 'comisión';
      let svg = `<svg viewBox="0 0 ${W} ${HH}" tabindex="0" role="img" aria-label="Curvas de Kaplan-Meier del tiempo en comisión hasta dictamen, archivo o retiro, agrupadas por ${por}">`;
      [0, 0.25, 0.5, 0.75, 1].forEach((s) => {
        svg += `<line x1="${L0}" x2="${W - R0}" y1="${Y(s).toFixed(1)}" y2="${Y(s).toFixed(1)}" stroke="#e3e3e6" stroke-width="1"/>`
          + `<text x="${L0 - 8}" y="${(Y(s) + 4).toFixed(1)}" text-anchor="end" font-size="11" fill="#6b6b6b">${Math.round(s * 100)} %</text>`;
      });
      ticksX.forEach((t) => {
        svg += `<line x1="${X(t).toFixed(1)}" x2="${X(t).toFixed(1)}" y1="${T0}" y2="${HH - B0}" stroke="#f0f0f3" stroke-width="1"/>`
          + `<text x="${X(t).toFixed(1)}" y="${HH - B0 + 18}" text-anchor="middle" font-size="11" fill="#6b6b6b">${t}</text>`;
      });
      svg += `<line x1="${L0}" x2="${W - R0}" y1="${HH - B0}" y2="${HH - B0}" stroke="#6b6b6b" stroke-width="1"/>`
        + `<line x1="${L0}" x2="${L0}" y1="${T0}" y2="${HH - B0}" stroke="#6b6b6b" stroke-width="1"/>`
        + `<text x="${(L0 + W - R0) / 2}" y="${HH - 8}" text-anchor="middle" font-size="12" fill="#6b6b6b">Días desde que pasó a comisión</text>`
        + `<text transform="translate(16 ${(T0 + HH - B0) / 2}) rotate(-90)" text-anchor="middle" font-size="12" fill="#6b6b6b">Proporción que sigue en comisión</text>`;
      mostrados.forEach((g) => {
        const r = g.r;
        let path = `M${X(0).toFixed(1)} ${Y(1).toFixed(1)}`;
        for (const [t, s] of r.pasos.slice(1)) path += ` H${X(t).toFixed(1)} V${Y(s).toFixed(1)}`;
        path += ` H${X(r.hasta || Math.max(...g.obs.map((o) => o.t))).toFixed(1)}`;
        let marcas = '';
        if (r.ticks.length) {
          const td = r.ticks.map(([t, s]) => `M${X(t).toFixed(1)} ${(Y(s) - 4).toFixed(1)}v8`).join('');
          marcas = `<path d="${td}" fill="none" stroke="${g.color}" stroke-width="1" opacity=".45"/>`;
        }
        svg += `<g class="km__curva${visSet.has(g.id) ? ' km__oculta' : ''}" data-km-id="${esc(g.id)}">`
          + `<path d="${path}" fill="none" stroke="${g.color}" stroke-width="2.2" stroke-linejoin="round"/>${marcas}</g>`;
      });
      svg += `<line class="km__guia" x1="0" x2="0" y1="${T0}" y2="${HH - B0}" stroke="#6b6b6b" stroke-width="1" stroke-dasharray="4 3" style="display:none"/>`
        + `<circle class="km__punto" r="4.5" fill="#000" stroke="#fff" stroke-width="1.5" style="display:none"/></svg>`;
      elSvg.innerHTML = svg;
      elLey.innerHTML = mostrados.map((g) => {
        const on = !visSet.has(g.id);
        return `<li><button type="button" class="km__ley${on ? '' : ' km__apagada'}" data-km-id="${esc(g.id)}" aria-pressed="${on}" title="${on ? 'Ocultar' : 'Mostrar'} ${esc(g.nombre)}"><span class="punto" style="background:${g.color}"></span>${esc(g.nombre)} <span class="meta">(${g.obs.length})</span></button></li>`;
      }).join('');
      const nota = [chicos ? `Se omiten ${chicos} grupo${chicos === 1 ? '' : 's'} con menos de ${KM_MIN} proyectos.` : '',
        resto.length && !estado.ampliar ? `Se muestran los ${KM_MAX} grupos más numerosos; quedan fuera ${resto.length} con ${resto.reduce((a, g) => a + g.obs.length, 0)} proyectos.` : '',
      ].filter(Boolean).join(' ');
      elRes.hidden = !nota;
      elRes.textContent = nota;
      const col = modo === 'bancada' ? 'Bancada o proponente' : 'Comisión';
      elDat.innerHTML = `<details class="km__datos"><summary>Ver las cifras por grupo</summary><div class="tabla"><table><thead><tr><th>${col}</th><th class="n">Pasaron por comisión</th><th class="n">Salieron de comisión</th><th class="n">Siguen en comisión</th><th class="n">Mediana</th></tr></thead><tbody>${mostrados.map((g) => `<tr><td><span class="punto" style="background:${g.color}"></span>${esc(g.nombre)}</td><td class="n">${g.obs.length}</td><td class="n">${g.eventos}</td><td class="n">${g.obs.length - g.eventos}</td><td class="n">${g.r.mediana === null ? '<span class="meta">no alcanzada</span>' : `${g.r.mediana} días`}</td></tr>`).join('')}</tbody></table></div></details>`;
      aplicarVisibilidad(mostrados);
    }
    const mover = (ev) => {
      const svg = elSvg.querySelector('svg'), geo = estado.geom;
      if (!svg || !geo || !estado.vis.length) { ocultarTip(); return; }
      const rect = svg.getBoundingClientRect();
      if (!rect.width || !rect.height) return;
      const x = ((ev.clientX - rect.left) / rect.width) * geo.W, y = ((ev.clientY - rect.top) / rect.height) * geo.HH;
      if (x < geo.L0 || x > geo.W - geo.R0 || y < geo.T0 || y > geo.HH - geo.B0) { ocultarTip(); return; }
      const t = Math.max(0, Math.min(geo.xMax, ((x - geo.L0) / (geo.W - geo.L0 - geo.R0)) * geo.xMax));
      let mejor = null, dm = Infinity;
      for (const g of estado.vis) {
        const s = kmValor(g.r, t), yy = geo.Y(s), d = Math.abs(yy - y);
        if (d < dm) { dm = d; mejor = { g, s }; }
      }
      if (!mejor) { ocultarTip(); return; }
      const guia = svg.querySelector('.km__guia'), punto = svg.querySelector('.km__punto');
      if (guia) { guia.setAttribute('x1', geo.X(t).toFixed(1)); guia.setAttribute('x2', geo.X(t).toFixed(1)); guia.style.display = ''; }
      if (punto) {
        punto.setAttribute('cx', geo.X(t).toFixed(1)); punto.setAttribute('cy', geo.Y(mejor.s).toFixed(1));
        punto.setAttribute('fill', mejor.g.color); punto.style.display = '';
      }
      elTip.hidden = false;
      const dia = Math.round(t), km = mejor.g.r;
      const hasta = km.hasta || Math.max(...mejor.g.obs.map((o) => o.t));
      elTip.innerHTML = `<b class="km__tip-tit"><span class="punto" style="background:${mejor.g.color}"></span>${esc(mejor.g.nombre)}</b>
        ${dia > hasta
          ? `<p class="km__tip-dato">La curva se detiene en el día <b>${hasta}</b>: quedan muy pocos proyectos con ese tiempo.</p>`
          : `<p class="km__tip-dato">A los <b>${dia} días</b>, <b>${kmPct(mejor.s)}</b> sigue sin dictaminar, archivar ni retirar.</p>`}`;
      const wrap = caja.querySelector('.km__grafico'), wr = wrap.getBoundingClientRect();
      const px = (rect.left - wr.left) + geo.X(t) * (rect.width / geo.W);
      const py = (rect.top - wr.top) + geo.Y(mejor.s) * (rect.height / geo.HH);
      elTip.style.top = `${Math.max(4, py - 58)}px`;
      if (px > wr.width - 270) { elTip.style.left = `${Math.max(4, px - 12)}px`; elTip.style.transform = 'translateX(-100%)'; }
      else { elTip.style.left = `${px + 12}px`; elTip.style.transform = 'none'; }
      resaltar(mejor.g.id);
    };
    elSvg.addEventListener('pointermove', mover);
    elSvg.addEventListener('pointerleave', () => { ocultarTip(); resaltar(null); });
    const ver = (ev) => {
      const b = ev.target.closest('.km__ley');
      resaltar(b && !b.classList.contains('km__apagada') ? b.dataset.kmId : null);
    };
    elLey.addEventListener('mouseover', ver);
    elLey.addEventListener('focusin', ver);
    elLey.addEventListener('mouseleave', () => resaltar(null));
    elLey.addEventListener('focusout', () => resaltar(null));
    elLey.addEventListener('click', (ev) => {
      const b = ev.target.closest('.km__ley');
      if (!b) return;
      const set = estado.ocultos[estado.modo], id = b.dataset.kmId;
      if (set.has(id)) set.delete(id); else set.add(id);
      aplicarVisibilidad(estado.mostrados);
    });
    caja.querySelectorAll('[data-km-modo]').forEach((b) => b.addEventListener('click', () => {
      estado.modo = b.dataset.kmModo;
      estado.ampliar = false;
      caja.querySelectorAll('[data-km-modo]').forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
      dibujar();
    }));
    btnAmpliar.addEventListener('click', () => { estado.ampliar = !estado.ampliar; dibujar(); });
    dibujar();
  }
  const AYUDA_KM2 = `<p>Este gráfico mide <b>cuánto tiempo pasan los proyectos de ley en comisión</b> desde que son dirigidos a una comisión hasta que salen de ella: por <b>dictamen</b>, <b>archivo</b> o <b>retiro</b>.</p>
    <p>El eje horizontal son los días desde que el proyecto pasó a comisión. El eje vertical es la proporción estimada de proyectos del grupo que <b>todavía sigue en comisión</b> (sin dictamen, archivo ni retiro). Todas las curvas empiezan en 100 % y bajan cuando los proyectos van saliendo.</p>
    <p>Cada línea es un grupo: una <b>bancada</b> (o el proponente, si los autores no son parlamentarios) o una <b>comisión</b>. Los que vienen del periodo 2021-2026 van en un grupo propio, y sus días se cuentan desde que entraron a comisión en este periodo. Los proyectos que al corte siguen en comisión cuentan con los días que llevan hasta la fecha de los datos. La curva se detiene cuando quedan menos de ${KM_RIESGO_MIN} proyectos con ese tiempo o más, porque con tan pocos un solo dictamen cambia mucho el resultado.</p>
    <p><b>Cómo usarlo</b>: pasa el cursor por el gráfico para ver un grupo y un día concretos; pulsa un nombre de la leyenda para ocultarlo o mostrarlo; cambia arriba entre verlo por bancada o por comisión.</p>
    <p>Técnicamente es una curva de <b>Kaplan-Meier</b> del tiempo en comisión.</p>`;
  async function seccionTiemposKm(c, d) {
    const cab = titulo('h2', 'Tiempo en comisión', AYUDA_KM2, ' id="t-km"');
    let H, L;
    try {
      [H, L] = await Promise.all([cargarHitos(), cargarProyectos(c)]);
    } catch (err) {
      return `<section class="modulo-tiempos" aria-labelledby="t-km">${cab}<p class="meta">No se pudieron cargar los hitos de los proyectos: ${esc(err.message)}.</p></section>`;
    }
    const ini = d.iniciativas?.proyectos, filas = L.proyectos || [];
    if (!ini?.filas?.length || !filas.length) {
      return `<section class="modulo-tiempos" aria-labelledby="t-km">${cab}<p class="meta">Todavía no hay proyectos de ley con trámite para estimar los tiempos.</p></section>`;
    }
    const gruposB = new Map(), gruposC = new Map();
    const corte = fechaLima(H.actualizado);
    let totalCom = 0;
    filas.forEach((p, i) => {
      const [id] = p, x = H.pl?.[id], h = x?.h || [];
      const ent = h.find((e) => e.c === 'comision' && e.f);
      if (!ent) return;
      const sal = h.find((e) => KM_SALIDA.has(e.c) && e.f);
      const obs = { t: kmDias(ent.f, sal ? sal.f : corte), evento: sal ? 1 : 0 };
      totalCom += 1;
      const f = ini.filas[i] || [], autores = f[3] || [];
      const bs = [...new Set(autores.map((j) => d.parlamentarios[j]?.bancada).filter(Boolean))];
      const com = kmComision(x), claveC = 'C:' + norm(com);
      if (!gruposC.has(claveC)) gruposC.set(claveC, { id: claveC, nombre: kmNombreComision(com), color: null, obs: [] });
      gruposC.get(claveC).obs.push(obs);
      let clave, nombre, color = null, okB = true;
      if (p[9]) {
        clave = 'ANTERIOR'; nombre = DEL_PERIODO_ANTERIOR; color = '#8d6e63';
      } else if (bs.length === 1) {
        clave = 'B:' + bs[0]; nombre = nombreSigla(d, bs[0]); color = d.color[bs[0]] || '#1f2a68';
      } else if (bs.length > 1) {
        clave = 'VARIAS'; nombre = 'Varias bancadas'; color = '#5d6d7e';
      } else {
        const prop = ini.proponentes?.[f[2]] || p[4] || 'Sin proponente';
        const nprop = norm(prop);
        if (KM_FUERA.test(nprop)) okB = false;
        else { clave = 'P:' + nprop; nombre = /ejecutivo/i.test(nprop) ? 'Poder Ejecutivo' : prop; }
      }
      if (okB) {
        if (!gruposB.has(clave)) gruposB.set(clave, { id: clave, nombre, color, obs: [] });
        gruposB.get(clave).obs.push(obs);
      }
    });
    if (!totalCom) {
      return `<section class="modulo-tiempos" aria-labelledby="t-km">${cab}<p class="meta">Todavía no hay proyectos con registro de paso a comisión en el SPLEY.</p></section>`;
    }
    const armar = (mapa) => {
      const todos = [...mapa.values()].sort((a, b) => b.obs.length - a.obs.length || a.nombre.localeCompare(b.nombre, 'es'));
      todos.forEach((g, k) => { if (!g.color) g.color = KM_COLORES[k % KM_COLORES.length]; });
      return todos.map((g) => ({ ...g, r: kmPasos(g.obs), eventos: g.obs.filter((o) => o.evento).length }));
    };
    const modos = { bancada: armar(gruposB), comision: armar(gruposC) };
    if (!Object.values(modos).some((gs) => gs.some((g) => g.obs.length >= KM_MIN))) {
      return `<section class="modulo-tiempos" aria-labelledby="t-km">${cab}<p class="meta">Todavía no hay grupos con al menos ${KM_MIN} proyectos que hayan pasado por comisión.</p></section>`;
    }
    despues.push(() => {
      const caja = document.getElementById(`km-${c}`);
      if (caja && caja.isConnected) montarKm(caja, modos);
    });
    return `<section class="modulo-tiempos" aria-labelledby="t-km">
      ${cab}
      <p>Cada curva muestra, para un grupo de proyectos (una bancada o una comisión), cuántos siguen en comisión <b>sin dictamen, archivo ni retiro</b> a medida que pasan los días desde que entraron a comisión. Cuanto más alta está la curva, más proyectos del grupo siguen pendientes.</p>
      <p class="meta">${totalCom.toLocaleString(NUM)} proyectos con paso a comisión en el SPLEY · datos al ${fecha(corte)}.</p>
      <div class="km" id="km-${c}"></div>
      <p class="meta km__nota">Cada escalón es un dictamen, archivo o retiro; una curva más alta indica que el grupo mantiene más proyectos en comisión, no que apruebe más. Las marcas verticales son proyectos que al corte seguían en comisión y se cuentan con los días que llevan. Cada curva se detiene cuando quedan menos de ${KM_RIESGO_MIN} proyectos con ese tiempo o más.</p>
    </section>`;
  }

  // ---------- Análisis: votaciones en el plano de parámetros (θ, p) ----------
  const pmLinea = (cut) => {
    const [ux, uy, c] = cut;
    const r = Math.hypot(ux, uy) || 1;
    const a = ux / r, b = uy / r;
    let p = c / r, theta = Math.atan2(b, a);
    if (theta < 0) { theta += Math.PI; p = -p; } else if (theta >= Math.PI) { theta -= Math.PI; p = -p; }
    const nx = Math.cos(theta), ny = Math.sin(theta);
    if (nx * a + ny * b < 0) p = -p;
    return { theta: theta * 180 / Math.PI, p };
  };
  const pmClipPoly = (poly, a, b, c) => {
    const out = [];
    for (let k = 0; k < poly.length; k++) {
      const q = poly[k], w = poly[(k + 1) % poly.length];
      const dq = a * q[0] + b * q[1] - c, dw = a * w[0] + b * w[1] - c;
      if (dq >= 0) out.push(q);
      if ((dq >= 0) !== (dw >= 0)) { const t = dq / (dq - dw); out.push([q[0] + t * (w[0] - q[0]), q[1] + t * (w[1] - q[1])]); }
    }
    return out;
  };
  const pmSegmento = (a, b, c, R) => {
    const pts = [];
    const add = (x, y) => {
      if (x < -R - 1e-9 || x > R + 1e-9 || y < -R - 1e-9 || y > R + 1e-9) return;
      if (!pts.some(([px, py]) => Math.hypot(px - x, py - y) < 1e-6)) pts.push([x, y]);
    };
    if (Math.abs(b) > 1e-9) for (const x of [-R, R]) add(x, (c - a * x) / b);
    if (Math.abs(a) > 1e-9) for (const y of [-R, R]) add((c - b * y) / a, y);
    return pts.length >= 2 ? [pts[0], pts[1]] : null;
  };
  const pmCentro = (poly) => (poly.length ? [poly.reduce((s, p) => s + p[0], 0) / poly.length, poly.reduce((s, p) => s + p[1], 0) / poly.length] : null);
  function pmSvgWnominate(d, wn, e, v, porBancada = false) {
    const W = 560, H = 420, P = 20, R = 1.12;
    const a = v.ux, b = v.uy, c = v.c;
    if (Math.hypot(a, b) < 1e-9) return '';
    const escX = Math.min((W - 2 * P) / (2 * R), (H - 2 * P) / (2 * R));
    const sx = (x) => W / 2 + x * escX, sy = (y) => H / 2 - y * escX;
    const caja = [[-R, -R], [R, -R], [R, R], [-R, R]];
    const pos = pmClipPoly(caja, a, b, c), neg = pmClipPoly(caja, -a, -b, -c);
    const poly = (pts, color) => (pts.length ? `<polygon points="${pts.map(([x, y]) => `${sx(x).toFixed(1)},${sy(y).toFixed(1)}`).join(' ')}" fill="${color}"/>` : '');
    const seg = pmSegmento(a, b, c, R);
    const linea = seg ? `<line x1="${sx(seg[0][0]).toFixed(1)}" y1="${sy(seg[0][1]).toFixed(1)}" x2="${sx(seg[1][0]).toFixed(1)}" y2="${sy(seg[1][1]).toFixed(1)}" stroke="#1f2a68" stroke-width="2.5"/>` : '';
    const etq = (pts, txt, color) => {
      const g = pmCentro(pts);
      return g && pts.length >= 3 ? `<text x="${sx(g[0]).toFixed(1)}" y="${sy(g[1]).toFixed(1)}" text-anchor="middle" dominant-baseline="middle" class="pm-lado" fill="${color}">${txt}</text>` : '';
    };
    const pts = wn.puntos.map(([i, x, y]) => {
      const voto = e.v[i] || '-', nombre = d.parlamentarios[i]?.nombre || `#${i}`;
      const sigla = d.sigla(e, i), b = d.siglas.find((s) => s.sigla === sigla);
      const clave = (voto === 'S' || voto === 'N') ? 2 : voto === 'A' ? 1 : 0;
      return { i, x, y, voto, nombre, sigla, b, clave };
    }).sort((p, q) => p.clave - q.clave || p.nombre.localeCompare(q.nombre, 'es'));
    const circulos = pts.map(({ x, y, voto, nombre, sigla, b }) => {
      const cx = sx(x).toFixed(1), cy = sy(y).toFixed(1);
      if (porBancada) {
        const color = d.color[sigla] || '#9a9aa8';
        const claro = color === '#ffffff' || color === '#e6e6e9';
        const ausente = !['S', 'N', 'A'].includes(voto);
        const nombreB = b ? `${b.nombre} (${sigla})` : (sigla || 'Sin bancada');
        return `<circle cx="${cx}" cy="${cy}" r="${ausente ? 3.8 : 4.6}" fill="${esc(color)}" stroke="${claro ? '#b5b5bb' : '#fff'}" stroke-width="1.2"${ausente ? ' opacity=".5"' : ''}><title>${esc(nombre)} · ${esc(nombreB)} · ${esc(VOTO[voto]?.[0] || 'Sin dato')}</title></circle>`;
      }
      if (voto === 'S') return `<circle cx="${cx}" cy="${cy}" r="4.6" fill="#2e7d32" stroke="#fff" stroke-width="1.2"><title>${esc(nombre)} · Sí</title></circle>`;
      if (voto === 'N') return `<circle cx="${cx}" cy="${cy}" r="4.6" fill="#c62828" stroke="#fff" stroke-width="1.2"><title>${esc(nombre)} · No</title></circle>`;
      if (voto === 'A') return `<circle cx="${cx}" cy="${cy}" r="4.6" fill="#fff4d6" stroke="#9a6b00" stroke-width="1.8"><title>${esc(nombre)} · Abstención</title></circle>`;
      return `<circle cx="${cx}" cy="${cy}" r="3" fill="#e1e1e8" stroke="#9a9aa8" stroke-width=".8" opacity=".85"><title>${esc(nombre)} · sin voto</title></circle>`;
    }).join('');
    return `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Mapa de posiciones de la votación ${esc(e.id)}: puntos por parlamentario, ${porBancada ? 'coloreados por bancada' : 'coloreados por voto'}, y línea que separa Sí de No">
      <style>.pm-lado{font:700 13px system-ui,sans-serif;opacity:.78}</style>
      <rect width="${W}" height="${H}" fill="#fff"/>${poly(pos, '#e9f5ea')}${poly(neg, '#fdeeee')}
      ${etq(pos, 'Sí', '#2e7d32')}${etq(neg, 'No', '#c62828')}${linea}${circulos}</svg>`;
  }
  function seccionParametrosVotaciones(c, d) {
    const w = (d.alianzas || []).find((x) => x.id === 'todo');
    const wn = w?.metodos?.wnominate?.['2'];
    if (!wn || !wn.cortes) return '';
    const votos = Object.entries(wn.cortes).map(([id, cut]) => {
      const e = d.porId[id];
      if (!e) return null;
      const p = pmLinea(cut);
      return { id, e, theta: p.theta, p: p.p, ux: cut[0], uy: cut[1], c: cut[2] };
    }).filter(Boolean);
    if (!votos.length) return '';
    const uid = `pm-${c}`;
    despues.push(() => montarParametrosVotaciones(d, wn, votos, uid));
    const ayuda = `<p><b>Cada punto es una votación del Pleno.</b> El gráfico resume cómo se dividió el voto en cada votación informativa del periodo: qué parlamentarios quedaron de un lado y cuáles del otro de la línea que separa el Sí del No.</p>
      <ul>
        <li><b>Un punto, una votación.</b> Haz clic en un punto para ver la fecha, el asunto, el resultado y el mapa de posiciones de quienes votaron Sí, No o se abstuvieron.</li>
        <li><b>De izquierda a derecha (θ): la dirección de la línea divisoria.</b> Dos votaciones con θ parecido dividen a los parlamentarios de forma parecida. Los extremos 0° y 180° son la misma dirección; se muestran separados solo para leer el plano como un cuadrado.</li>
        <li><b>De abajo arriba (p): qué tan lejos del centro pasa esa línea.</b> Cerca de 0 pasa cerca del centro del mapa de posiciones; cuanto más lejos en valor absoluto, más cerca queda de un borde y menos parlamentarios quedan del lado minoritario. El signo de p no significa «Sí» ni «No».</li>
        <li><b>Puntos juntos = divisiones parecidas; puntos alejados = el voto se dividió de otra manera.</b></li>
      </ul>
      <p class="meta">No es un mapa geográfico ni un eje de izquierda a derecha: es un resumen de cómo se agruparon los votos. Solo entran votaciones informativas del periodo; las abstenciones y ausencias no se usan para estimar la línea divisoria.</p>`;
    return `${titulo('h2', 'Votaciones en el plano', ayuda, ' id="votaciones-parametros"')}
      <div class="pm-explica"><p><b>Cómo leer este gráfico.</b> Cada punto es una votación. Los ejes no son geográficos ni políticos: resumen cómo se dividió el voto entre los parlamentarios.</p>
        <ul class="pm-explica__lista">
          <li><b>Horizontal (θ):</b> dirección de la línea que separa a quienes votaron Sí de quienes votaron No. Puntos parecidos en horizontal = divisiones parecidas.</li>
          <li><b>Vertical (p):</b> qué tan lejos del centro pasa esa línea. Cerca de 0 = pasa cerca del centro; lejos de 0 = pasa cerca de un borde. El signo no indica «Sí» ni «No».</li>
          <li><b>Un punto = una votación:</b> al hacer clic (o pulsar Enter) se ven su fecha, su asunto, su resultado y el mapa de posiciones de los parlamentarios.</li>
        </ul>
      </div>
      <p class="meta">${votos.length} votaciones informativas del periodo · selecciona un punto para ver el detalle.</p>
      <div class="pm-votos"><div id="${uid}-lienzo" class="pm-lienzo"></div><div id="${uid}-detalle" class="pm-detalle" aria-live="polite"></div></div>`;
  }
  function montarParametrosVotaciones(d, wn, votos, uid) {
    const cajaL = document.getElementById(`${uid}-lienzo`), cajaD = document.getElementById(`${uid}-detalle`);
    if (!cajaL || !cajaD) return;
    let sel = votos[0].id;
    const pintarDetalle = () => {
      const v = votos.find((x) => x.id === sel) || votos[0], e = v.e;
      cajaD.innerHTML = `<p class="pm-det-fecha">${fecha(e.fecha)}${e.hora ? ` · ${esc(e.hora)}` : ''}</p>
        <h3 class="pm-det-titulo">${esc(legible(e.asunto, e.presidente) || 'Votación')}</h3>
        <p class="resultado-global">${resultado(e)}</p>
        <div class="pm-wnom">${pmSvgWnominate(d, wn, e, v)}</div>
        <ul class="leyenda pm-leyenda"><li><span class="pm-muestra" style="background:#2e7d32"></span>Sí</li><li><span class="pm-muestra" style="background:#c62828"></span>No</li><li><span class="pm-muestra" style="background:#fff4d6;border:2px solid #9a6b00"></span>Abstención</li><li><span class="pm-muestra" style="background:#e1e1e8;border-color:#9a9aa8"></span>Ausente o sin voto</li></ul>
        <p class="meta">En el mapa de posiciones, la línea separa el lado que el método predice Sí (verde) del lado que predice No (rojo). Las abstenciones y ausencias quedan fuera del ajuste y no se les asigna un lado.</p>
        <p class="meta">En el gráfico de arriba, la línea divisoria de esta votación apunta en esa dirección (horizontal) y pasa a esa distancia del centro (vertical).</p>
        <p class="meta"><a href="#/${d.c}/v/${esc(e.id)}">Ver la ficha de la votación</a> · θ = ${v.theta.toFixed(1).replace('.', ',')}° · p = ${v.p.toFixed(3).replace('.', ',')}</p>`;
    };
    const pintarPlano = () => {
      const W = 760, H = 470, ml = 58, mr = 20, mt = 20, mb = 54;
      const iw = W - ml - mr, ih = H - mt - mb;
      const pMax = Math.max(0.25, ...votos.map((v) => Math.abs(v.p))) * 1.16;
      const px = (th) => ml + (th / 180) * iw, py = (p) => mt + ((pMax - p) / (2 * pMax)) * ih;
      let s = `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Cada punto es una votación. Eje horizontal: dirección de la línea que separa Sí de No, de 0 a 180 grados. Eje vertical: qué tan lejos del centro pasa la línea divisoria."><rect width="${W}" height="${H}" fill="#fff"/>`;
      for (let th = 0; th <= 180; th += 15) {
        const x = px(th);
        s += `<line x1="${x}" y1="${mt}" x2="${x}" y2="${mt + ih}" stroke="${th === 0 || th === 180 ? '#b9b9c6' : '#ececf2'}" stroke-dasharray="${th === 0 || th === 180 ? '4 4' : ''}"/><text x="${x}" y="${mt + ih + 18}" text-anchor="middle" class="eje">${th}°</text>`;
      }
      const paso = (2 * pMax) / 4;
      for (let t = -pMax; t <= pMax + 1e-9; t += paso) {
        const y = py(t);
        s += `<line x1="${ml}" y1="${y}" x2="${ml + iw}" y2="${y}" stroke="${Math.abs(t) < 1e-9 ? '#8a8a99' : '#ececf2'}" stroke-width="${Math.abs(t) < 1e-9 ? 1.4 : 1}"/><text x="${ml - 8}" y="${y + 4}" text-anchor="end" class="eje">${t.toFixed(1).replace('.', ',')}</text>`;
      }
      s += `<text x="${ml + iw / 2}" y="${H - 12}" text-anchor="middle" class="eje">θ: dirección de la línea que separa Sí de No (grados)</text><text x="15" y="${mt + ih / 2}" text-anchor="middle" transform="rotate(-90 15 ${mt + ih * 0.5})" class="eje">p: qué tan lejos del centro pasa la línea (0 = centro)</text>`;
      votos.forEach((v) => {
        const x = px(v.theta), y = py(v.p);
        const c = cuenta(v.e);
        const resumen = `${fecha(v.e.fecha)} · ${legible(v.e.asunto, v.e.presidente) || 'Votación'} · Sí ${c.S || 0}, No ${c.N || 0}, Abstención ${c.A || 0}`;
        s += `<g class="pm-pto${v.id === sel ? ' sel' : ''}" data-id="${esc(v.id)}" tabindex="0" role="button" aria-label="${esc(resumen)}"><circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="12" fill="transparent"/><circle class="dot" cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="6" style="fill:${v.id === sel ? '#c0392b' : '#1f2a68'}"><title>${esc(resumen)}</title></circle></g>`;
      });
      s += `</svg><div class="pm-pie"><ul class="leyenda pm-leyenda"><li><span class="pm-muestra" style="background:#1f2a68"></span>Votación</li><li><span class="pm-muestra" style="background:#c0392b"></span>Seleccionada</li><li><span class="meta">Clic o Enter para cambiar</span></li></ul><p class="meta">0° y 180° son la misma dirección; el gráfico los muestra separados solo para leerlo como plano. Pasar el cursor por un punto muestra la fecha y el resultado.</p></div>`;
      cajaL.innerHTML = s;
      cajaL.querySelectorAll('.pm-pto').forEach((g) => {
        const act = () => { sel = g.dataset.id; pintarPlano(); pintarDetalle(); };
        g.addEventListener('click', act);
        g.addEventListener('keydown', (ev) => { if (ev.key === 'Enter' || ev.key === ' ') { ev.preventDefault(); act(); } });
      });
    };
    pintarPlano(); pintarDetalle();
  }

  async function resumen(c, wid, vistaCoord, par, div) {
    const d = await cargar(c);
    return `${migas(c)}
      <h1>${CAMARAS[c]}: Análisis</h1>
      ${await mapa(c, wid, vistaCoord, par, div, await rankings(d))}
      ${await seccionTiemposKm(c, d)}`;
  }

  // Rankings (rankings.js): el bloque de Análisis y la página con la lista completa.
  const datosRankings = {};
  async function moduloRankings(d) {
    const [M, datos, lista, Mat] = await Promise.all([import('./rankings.js?v=20261231i'),
      (datosRankings[d.c] = datosRankings[d.c] || fetch(`datos/${d.c}-rankings.json`, { cache: 'no-cache' }).then((r) => (r.ok ? r.json() : null)).catch(() => null)), cargarProyectos(d.c).catch(() => null), cargarMaterias()]);
    const x = d.iniciativas?.proyectos;
    if (Mat && lista && d.matTodo === undefined) d.matTodo = materiasEstadisticas(Mat, x, lista.proyectos);
    if (d.matTodo) M.ponerMaterias(d.matTodo.nombres, AYUDA_MATERIAS);
    const R = { ...datos, lista, mat: d.matTodo };
    const porque = (f, k) => baseMateria(Mat.pl[lista.proyectos[x.filas.indexOf(f)][0]].find((m) => m[0] === k));
    // Las votaciones informativas de todo el periodo, las mismas de la matriz de bancadas al abrir Análisis.
    const cohesion = () => {
      if (d.cohesionTodo) return d.cohesionTodo;
      const w = d.alianzas[0], vots = w ? d.votaciones.filter((e) => e.info && e.fecha >= w.desde && e.fecha <= w.hasta) : [];
      return (d.cohesionTodo = { ...coincidencias(d, vots), vots });
    };
    const fichas = (x, clase) => fichasEstadisticas(x, clase, (f) => [...new Set(f[f.length - 1].map((i) => x.parlamentarios[i].bancada).filter(Boolean))].map((s) => nombreSigla(x, s)).join(', '));
    return { M, R, u: { R, porque, CAMARAS, REL_TXT, VOTO, cuenta, mayoria, mismaLista, textoResultado, enlaceIni, fechaLima, MINIMO_ASISTENCIA, conteoAsistencia, cohesion, mayorias, fichas, esc, miles, pct, tasa, fecha, corto, legible, pdf, ayuda, titulo, migas, sigla, nombreSigla, nombreVisita, paginador, alPresidir, enlaceAlDiario } };
  }
  async function rankings(d) {
    try {
      const { M, R, u } = await moduloRankings(d);
      despues.push(() => M.montarBloque(d, R, u));
      return M.bloque(d, R, u);
    } catch (err) { console.error(err); return ''; }  // sin el módulo, Análisis sigue como siempre
  }
  async function rankingsVista(c, arg, modo) {
    const d = await cargar(c), { M, R, u } = await moduloRankings(d), { html, montar } = M.pagina(d, R, arg, modo, u);
    despues.push(montar);
    return html;
  }

  async function sesiones(c) {
    const d = await cargar(c);
    const s = contarSesiones([d]);
    const filas = [...d.jornadas].reverse().map((j) => `<tr><td><a href="#/${c}/sesion/${j.f}">${nombreSesion(j)}</a></td><td>${fecha(j.f)}</td><td class="n">${j.a}</td><td class="n">${j.v}</td><td>${j.ver.join(', ') || '<span class="meta">solo Diario de los Debates</span>'}</td></tr>`).join('');
    despues.push(() => {
      const nav = document.getElementById('ses-paginas');
      if (nav) paginador(nav, 5).aplicar([...document.querySelectorAll('#ses-tabla tbody tr')]);
    });
    return `${migas(c, ['votaciones', 'Sesiones y Debates'])}
      ${titulo('h1', `${CAMARAS[c]}: Sesiones y Debates del Pleno`, '<p>Cada fila es una sesión en un día. El número es el oficial: sale del Diario de los Debates o, si aún no se publica, del nombre del acta.</p><p>Una sesión que se suspende y sigue otro día es la misma sesión («continuación») y cuenta una vez. Dos sesiones convocadas el mismo día, como una matutina y otra vespertina, cuentan aparte. La Junta Preparatoria no es una sesión de la legislatura y no entra en la cuenta.</p>')}
      <p class="meta">${s.n} ${s.que} ${s.detalle}. Cada una enlaza a su acta, a lo que se votó ese día y al debate transcrito en el Diario de los Debates.</p>
      <div class="tabla"><table id="ses-tabla"><thead><tr><th>Sesión</th><th>Fecha</th><th class="n">Asistencias</th><th class="n">Votaciones</th><th>Versión del acta</th></tr></thead><tbody>${filas}</tbody></table></div>
      <nav class="paginas" id="ses-paginas" aria-label="Páginas de sesiones"></nav>`;
  }
  const norm = (s) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

  // --- Diario de los Debates: transcripción por sesión y debate previo a cada votación ---
  let debatesIndice;
  let debatesIndiceCargado = false;
  const debatesCache = {};
  async function cargarIndiceDebates() {
    if (debatesIndiceCargado) return debatesIndice;
    debatesIndiceCargado = true;
    try {
      const r = await fetch('datos/debates/indice.json', { cache: 'no-cache' });
      debatesIndice = r.ok ? await r.json() : null;
    } catch { debatesIndice = null; }
    return debatesIndice;
  }
  // Quien habla puede ser de la otra cámara (senadores en el Pleno de Diputados): su ficha, su foto y su bancada salen de la suya.
  const cargarOradores = (xs) => Promise.all([...new Set(xs.map((x) => x.camara_orador).filter(Boolean))].map((c) => cargar(c).catch(() => null)));
  const deOrador = (d, x) => cache[x.camara_orador] || d;
  // El Diario suele escribir solo «El señor…»: ahí el rol se pone por la cámara de la sesión, así que manda la de la ficha.
  const ROL_DE = { senado: ['Senador', 'Senadora'], diputados: ['Diputado', 'Diputada'] };
  const rolOrador = (x) => x.cargo || (x.camara_orador && /^(Senador|Diputad)/.test(x.rol || '') ? ROL_DE[x.camara_orador][+x.rol.endsWith('a')] : x.rol) || '';
  // Presidir (dar la palabra, llevar el orden) se cuenta aparte; no se valora el contenido del resto.
  const alPresidir = (x) => x.rol === 'Presidencia';
  const presidencia = (xs) => { const n = xs.filter(alPresidir).length; return [xs.length - n, n]; };
  const cuentaIntervenciones = (vis, todas) => {
    const [otras, n] = presidencia(vis);
    return `${miles(vis.length)} de ${miles(todas.length)} ${todas.length === 1 ? 'intervención' : 'intervenciones'}${n && otras ? `: ${miles(otras)} sin presidir y ${miles(n)} al presidir la sesión` : ''}`;
  };
  const opcionesPresidencia = (xs) => {
    const [otras, n] = presidencia(xs);
    return `<option value="">Todas (${miles(xs.length)})</option><option value="otras">Sin presidir la sesión (${miles(otras)})</option><option value="presidir">Al presidir la sesión (${miles(n)})</option>`;
  };
  const pasaPresidencia = (x, v) => !v || alPresidir(x) === (v === 'presidir');
  const enlaceAlDiario = (x) => `#/${x.camara}/sesion/${x.fecha}/transcripcion/${encodeURIComponent(x.sesion_id)}/${encodeURIComponent(x.participacion_id)}`;
  async function cargarDebateArchivo(archivo) {
    if (!archivo) throw new Error('La sesión no tiene transcripción disponible.');
    if (!debatesCache[archivo]) {
      debatesCache[archivo] = fetch(archivo, { cache: 'no-cache' }).then((r) => {
        if (!r.ok) throw new Error('No se encontró la transcripción.');
        return r.json();
      }).then(async (ses) => { await cargarOradores(ses.participaciones || []); return ses; });
    }
    try { return await debatesCache[archivo]; }
    catch (e) { delete debatesCache[archivo]; throw e; }
  }
  function sesionesDebateDe(c, f, idx) {
    return ((idx && idx.sesiones) || []).filter((s) => s.camara === c && s.fecha === f && (s.ambito || 'pleno') === 'pleno');
  }
  const textoIntervencion = (t) => esc(t || '').replace(/^[ \t]*#{1,6}[ \t]+(.+)$/gm, '<strong>$1</strong>');
  // Normaliza el texto carácter por carácter conservando la posición en el texto original para resaltar coincidencias.
  function normalizarConMapa(texto) {
    let out = '';
    const mapa = [];
    for (let i = 0; i < texto.length; i++) {
      const base = texto[i].normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
      for (const ch of base) { out += ch; mapa.push(i); }
    }
    return { out, mapa };
  }
  function resaltarCoincidencias(texto, consulta) {
    const needle = norm((consulta || '').trim());
    if (!needle) return textoIntervencion(texto);
    const { out, mapa } = normalizarConMapa(texto);
    let html = '', ultimo = 0, desde = 0;
    while (true) {
      const pos = out.indexOf(needle, desde);
      if (pos < 0) break;
      const ini = mapa[pos];
      const fin = pos + needle.length < mapa.length ? mapa[pos + needle.length] : texto.length;
      if (fin <= ini || ini < ultimo) { desde = pos + 1; continue; }
      html += esc(texto.slice(ultimo, ini)) + `<mark>${esc(texto.slice(ini, fin))}</mark>`;
      ultimo = fin;
      desde = pos + needle.length;
    }
    html += esc(texto.slice(ultimo));
    return html.replace(/^[ \t]*#{1,6}[ \t]+(.+)$/gm, '<strong>$1</strong>');
  }
  function extractoCoincidencia(texto, consulta) {
    const needle = norm((consulta || '').trim());
    if (!needle) return '';
    const { out, mapa } = normalizarConMapa(texto || '');
    const pos = out.indexOf(needle);
    if (pos < 0) return '';
    const ini = mapa[pos];
    const inicio = Math.max(0, ini - 180);
    const fin = Math.min(texto.length, ini + needle.length + 320);
    return `${inicio > 0 ? '…' : ''}${resaltarCoincidencias(texto.slice(inicio, fin), consulta)}${fin < texto.length ? '…' : ''}`;
  }
  function cuerpoDiscurso(texto, consulta) {
    const extracto = extractoCoincidencia(texto, consulta);
    if (extracto) {
      return `<div class="discurso__extracto"><span class="meta">Coincidencia en el texto:</span> ${extracto}</div>
        <details class="discurso__completo"><summary>Ver discurso completo</summary><div class="intervencion__texto">${resaltarCoincidencias(texto, consulta)}</div></details>`;
    }
    const largo = (texto || '').length > 620;
    return `<div class="intervencion__texto${largo ? ' plegado' : ''}">${textoIntervencion(texto)}</div>
      ${largo ? '<button type="button" class="interv-btn" aria-expanded="false">Leer discurso completo</button>' : ''}`;
  }
  function renderIntervencion(d, p, n, sesionId = '') {
    const texto = p.texto || '';
    const largo = texto.length > 620;
    const rol = rolOrador(p), dO = deOrador(d, p);
    const m = p.parlamentario ? dO.porParl[p.parlamentario] : null;
    const nombre = p.orador || (m && m.nombre) || 'Orador no identificado';
    const nombreHtml = m ? `<a href="#/${dO.c}/p/${esc(m.id)}">${esc(nombre)}</a>` : esc(nombre);
    const foto = m ? avatar(m, 64) : `<span class="avatar avatar--ini" style="width:64px;height:64px" aria-hidden="true">${esc(iniciales(nombre))}</span>`;
    const bancada = p.grupo ? sigla(dO, p.grupo) : '';
    return `<article class="intervencion"${sesionId ? ` data-sesion-id="${esc(sesionId)}"` : ''} data-participacion="${esc(p.id)}">
      <div class="intervencion__foto">${foto}</div>
      <div class="intervencion__cuerpo">
        <div class="intervencion__cab"><span class="etq">${n}</span> <b>${nombreHtml}</b>${rol ? ` <span class="meta">${esc(rol)}</span>` : ''}${bancada}</div>
        <div class="intervencion__texto${largo ? ' plegado' : ''}">${textoIntervencion(texto)}</div>
        ${largo ? '<button type="button" class="interv-btn" aria-expanded="false">Leer intervención completa</button>' : ''}
      </div>
    </article>`;
  }
  function activarIntervenciones(root) {
    root.querySelectorAll('.interv-btn').forEach((btn) => {
      if (btn.dataset.listo) return;
      btn.dataset.listo = '1';
      btn.addEventListener('click', () => {
        const texto = btn.previousElementSibling;
        const plegado = texto.classList.toggle('plegado');
        btn.textContent = plegado ? 'Leer intervención completa' : 'Contraer';
        btn.setAttribute('aria-expanded', String(!plegado));
      });
    });
  }
  const idTemaTranscripcion = (sesionId, temaId) => `tema-${String(sesionId || '').replace(/[^\w-]/g, '_')}-${String(temaId || 'sin').replace(/[^\w-]/g, '_')}`;
  function gruposTranscripcion(ses) {
    const temas = [...(ses.temas || [])].sort((a, b) => (a.orden || 0) - (b.orden || 0));
    const porTema = new Map();
    for (const p of ses.participaciones || []) {
      const k = p.tema_id || '__sin__';
      if (!porTema.has(k)) porTema.set(k, []);
      porTema.get(k).push(p);
    }
    const ordenar = (lista) => [...lista].sort((a, b) => (a.inicio ?? a.orden ?? 0) - (b.inicio ?? b.orden ?? 0));
    const grupos = [];
    temas.forEach((t, i) => {
      const ps = porTema.get(t.id);
      if (!ps || !ps.length) return;
      grupos.push({ id: idTemaTranscripcion(ses.sesion_id, t.id), temaId: t.id, titulo: `${i + 1}. ${t.titulo || `Asunto ${i + 1}`}`, ps: ordenar(ps) });
      porTema.delete(t.id);
    });
    for (const [k, ps] of porTema) {
      if (!ps.length) continue;
      const titulo = k === '__sin__' ? 'Intervenciones sin asunto asignado' : `Asunto ${k}`;
      grupos.push({ id: idTemaTranscripcion(ses.sesion_id, k), temaId: k, titulo, ps: ordenar(ps) });
    }
    return grupos;
  }
  function renderGruposTranscripcion(d, ses) {
    const grupos = gruposTranscripcion(ses);
    if (!grupos.length) return '<p class="meta">Esta sesión no tiene participaciones transcritas.</p>';
    return grupos.map((g) => `<section class="transcripcion-tema" id="${esc(g.id)}" data-tema-id="${esc(g.temaId || '')}">
      <h4>${esc(g.titulo)}</h4>${g.ps.map((p, j) => renderIntervencion(d, p, j + 1, ses.sesion_id)).join('')}</section>`).join('');
  }
  const STOP_DEBATE = new Set('de la el los las del en y a que por para con se un una al su sus lo como mas o e es son fue ser esta este da van von'.split(' '));
  function tokensDebate(s) {
    return new Set((String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().match(/[a-z0-9]+/g) || [])
      .filter((t) => t && !STOP_DEBATE.has(t) && t.length > 1));
  }
  function numerosDebate(s) {
    return new Set((String(s || '').match(/\d+/g) || []).map((n) => n.replace(/^0+(?=\d)/, '')));
  }
  function similitudDebate(a, b) {
    const A = tokensDebate(a), B = tokensDebate(b);
    if (!A.size || !B.size) return 0;
    let comun = 0;
    for (const t of A) if (B.has(t)) comun++;
    const contencion = comun / Math.min(A.size, B.size);
    const jaccard = comun / (A.size + B.size - comun);
    const na = numerosDebate(a), nb = numerosDebate(b);
    const union = new Set([...na, ...nb]);
    const nums = na.size && nb.size ? [...na].filter((n) => nb.has(n)).length / union.size : 0;
    return 0.55 * contencion + 0.15 * jaccard + 0.30 * nums;
  }
  function temaDeVoto(ses, voto) {
    const temas = ses.temas || [];
    const actual = temas.find((t) => t.id === voto.tema_id) || null;
    const asunto = voto.asunto || voto.texto_literal || '';
    const texto = (t) => `${t.titulo || ''} ${(t.referencias || []).join(' ')}`;
    let mejor = actual;
    let mejorSc = actual ? similitudDebate(asunto, texto(actual)) : 0;
    for (const t of temas) {
      const sc = similitudDebate(asunto, texto(t));
      if (sc > mejorSc + 0.15 && sc > 0.2) { mejor = t; mejorSc = sc; }
    }
    return mejor || actual;
  }
  async function debatePrevioHtml(d, archivo, votacionId) {
    const ses = await cargarDebateArchivo(archivo);
    const voto = (ses.votaciones || []).find((v) => v.id === votacionId);
    if (!voto) throw new Error('No se encontró la votación en la transcripción.');
    const tema = temaDeVoto(ses, voto);
    const temaId = tema ? tema.id : voto.tema_id;
    const limite = voto.inicio ?? Infinity;
    const esSaludo = tema && /mociones de saludo/i.test(tema.titulo || '');
    const partes = (ses.participaciones || [])
      .filter((p) => p.tema_id === temaId && (p.inicio ?? 0) < limite
        && !(!esSaludo && norm(p.texto || '').replace(/^[^a-z0-9]+/, '').startsWith('mociones de saludo')))
      .sort((a, b) => (a.inicio ?? a.orden ?? 0) - (b.inicio ?? b.orden ?? 0));
    return `<div class="debate-previo__cab"><b>Debate previo</b>${tema && tema.titulo ? `<span class="meta"> · ${esc(corto(tema.titulo, 240))}</span>` : ''}</div>`
      + (partes.length ? partes.map((p, i) => renderIntervencion(d, p, i + 1)).join('')
        : '<p class="meta">La transcripción no registra intervenciones anteriores a esta votación en el mismo asunto.</p>')
      + `<p class="meta">Fuente: <a href="${esc(ses.url_pdf || '#')}" target="_blank" rel="noopener">Diario de los Debates (PDF)</a> · ${esc(ses.nombre_sesion || '')}</p>`;
  }
  function montarDebatesEnSesion(c, f, idx, d, abrirTranscripcion = false, sesionDestino = '', participacionDestino = '') {
    const cont = document.getElementById('sesion-transcripcion');
    const btnIndice = document.getElementById('transcripcion-volver-indice');
    let transcripcionPedida = false;
    const irAlIndice = () => {
      const indice = document.getElementById('transcripcion-indice');
      (indice || cont)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    };
    btnIndice?.addEventListener('click', irAlIndice);
    const cargarTranscripcion = () => {
      if (transcripcionPedida || !cont) return;
      transcripcionPedida = true;
      if (!idx) {
        cont.innerHTML = '<p class="meta">No están disponibles las transcripciones del Diario de los Debates.</p>';
        return;
      }
      const entradas = sesionesDebateDe(c, f, idx);
      if (!entradas.length) {
        cont.innerHTML = '<p class="meta">La cámara todavía no ha publicado la transcripción de esta sesión en el Diario de los Debates.</p>';
        return;
      }
      cont.innerHTML = '<p class="meta">Cargando la transcripción del Diario de los Debates…</p>';
      Promise.all(entradas.map(async (entrada) => {
        try { return { entrada, ses: await cargarDebateArchivo(entrada.archivo) }; }
        catch (err) { return { entrada, error: err }; }
      })).then((resultados) => {
        if (!cont.isConnected) return;
        const cargadas = resultados.filter((r) => r.ses);
        if (btnIndice) btnIndice.hidden = !cargadas.length;
        const cajaOficial = document.getElementById('transcripcion-oficial');
        if (cajaOficial) {
          const conDoc = cargadas.filter(({ ses }) => ses.url_pdf);
          cajaOficial.innerHTML = conDoc.length ? `<span class="meta">Documento oficial:</span> ${conDoc.map(({ entrada, ses }) => {
            const nombre = conDoc.length > 1 ? `${esc(ses.nombre_sesion || entrada.nombre_sesion || 'Sesión')} · ` : '';
            return `<a class="doc-oficial" href="${esc(ses.url_pdf)}" target="_blank" rel="noopener">${nombre}Diario de los Debates (PDF oficial)</a>`;
          }).join('<span class="migas__sep" aria-hidden="true">·</span>')}` : '';
        }
        const indiceHtml = cargadas.length ? `<nav class="transcripcion-indice" id="transcripcion-indice" aria-label="Índice del debate">
          <h3>Índice del debate</h3>
          ${cargadas.map(({ entrada, ses }) => {
            const grupos = gruposTranscripcion(ses);
            const tituloSesion = cargadas.length > 1 ? `<h4>${esc(ses.nombre_sesion || entrada.nombre_sesion || 'Sesión')} <span class="meta">· ${fecha(ses.fecha)}</span></h4>` : '';
            return `<div class="transcripcion-indice__sesion">${tituloSesion}<ol>${grupos.map((g) => `<li><button type="button" class="indice-tema" data-indice="${esc(g.id)}">${esc(g.titulo)}</button><span class="meta">${g.ps.length} ${g.ps.length === 1 ? 'intervención' : 'intervenciones'}</span></li>`).join('')}</ol></div>`;
          }).join('')}
        </nav>` : '';
        cont.innerHTML = indiceHtml + resultados.map(({ entrada, ses, error }) => {
          if (error) return `<p class="meta">No se pudo cargar la transcripción de ${esc(entrada.nombre_sesion || fecha(entrada.fecha))}: ${esc(error.message)}</p>`;
          const total = (ses.participaciones || []).length;
          return `<section class="transcripcion-sesion" data-sesion-id="${esc(ses.sesion_id)}">
            <h3>${esc(ses.nombre_sesion || entrada.nombre_sesion || 'Sesión')}</h3>
            <p class="meta">${fecha(ses.fecha)} · ${total} intervenciones · <a href="${esc(ses.url_pdf || '#')}" target="_blank" rel="noopener">Diario de los Debates (PDF)</a>${ses.legislatura ? ` · ${esc(ses.legislatura)}` : ''}${ses.presidencia ? ` · Presidencia: ${esc(ses.presidencia)}` : ''}</p>
            ${renderGruposTranscripcion(d, ses)}</section>`;
        }).join('');
        activarIntervenciones(cont);
        cont.querySelectorAll('[data-indice]').forEach((btn) => {
          btn.addEventListener('click', () => {
            const destino = document.getElementById(btn.dataset.indice);
            if (!destino) return;
            destino.scrollIntoView({ behavior: 'smooth', block: 'start' });
          });
        });
        if (sesionDestino && participacionDestino) {
          const art = [...cont.querySelectorAll('[data-participacion]')].find((el) =>
            el.dataset.participacion === participacionDestino && (!el.dataset.sesionId || el.dataset.sesionId === sesionDestino));
          if (art) {
            const texto = art.querySelector('.intervencion__texto');
            const btn = art.querySelector('.interv-btn');
            if (texto && texto.classList.contains('plegado')) {
              texto.classList.remove('plegado');
              if (btn) { btn.textContent = 'Contraer'; btn.setAttribute('aria-expanded', 'true'); }
            }
            art.classList.add('intervencion--destacada');
            art.tabIndex = -1;  // el teclado sigue desde el pasaje, no desde el inicio de la página
            setTimeout(() => { art.scrollIntoView({ behavior: 'auto', block: 'start' }); art.focus({ preventScroll: true }); }, 0);
          }
        }
      });
    };
    const mostrarVista = (vista) => {
      document.querySelectorAll('[data-vista-sesion]').forEach((b) => b.setAttribute('aria-selected', String(b.dataset.vistaSesion === vista)));
      const estructura = document.getElementById('sesion-estructura');
      const transcripcion = document.getElementById('sesion-transcripcion-panel');
      if (estructura) estructura.hidden = vista !== 'estructura';
      if (transcripcion) transcripcion.hidden = vista !== 'transcripcion';
      if (vista === 'transcripcion') cargarTranscripcion();
    };
    document.querySelectorAll('[data-vista-sesion]').forEach((btn) => {
      btn.addEventListener('click', () => mostrarVista(btn.dataset.vistaSesion));
    });
    if (abrirTranscripcion) mostrarVista('transcripcion');
    document.querySelectorAll('[data-debate]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const id = btn.dataset.debate;
        const panel = document.getElementById(`debate-${id}`);
        if (!panel) return;
        const abrir = panel.hidden;
        if (!abrir) {
          panel.hidden = true;
          btn.setAttribute('aria-expanded', 'false');
          btn.textContent = 'Ver debate previo';
          return;
        }
        panel.hidden = false;
        btn.setAttribute('aria-expanded', 'true');
        btn.textContent = 'Ocultar debate previo';
        if (panel.dataset.cargado === '1') return;
        panel.innerHTML = '<p class="meta">Cargando el debate previo…</p>';
        try {
          const mapa = idx.votos[id];
          panel.innerHTML = await debatePrevioHtml(d, mapa.archivo, mapa.votacion_id);
          panel.dataset.cargado = '1';
          activarIntervenciones(panel);
        } catch (err) {
          panel.innerHTML = `<p class="meta">No se pudo cargar el debate previo: ${esc(err.message)}</p>`;
        }
      });
    });
  }

  async function sesion(c, f, modo, sesionDestino = '', participacionDestino = '') {
    const [d, debIdx] = await Promise.all([cargar(c), cargarIndiceDebates()]);
    const es = d.eventos.filter((e) => e.fecha === f);
    const entradasDeb = sesionesDebateDe(c, f, debIdx);
    if (!es.length && !entradasDeb.length) return noHay();
    const docs = [...new Map(es.map((e) => [e.url, e])).values()];
    const nv = es.filter((e) => e.tipo === 'votacion').length;
    const abrirTranscripcion = modo === 'transcripcion' || !es.length;
    despues.push(() => {
      const nav = document.getElementById('sesion-paginas');
      if (nav && es.length) paginador(nav, 5).aplicar([...document.querySelectorAll('#sesion-lista > li')]);
      montarDebatesEnSesion(c, f, debIdx, d, abrirTranscripcion, sesionDestino, participacionDestino);
    });
    const mapa = (debIdx && debIdx.votos) || {};
    const js = d.jornadas.filter((j) => j.f === f), varias = js.length > 1;
    const inicioDe = (j) => d.jornadas.filter((x) => x.n === j.n && !x.c && x.f < j.f).pop();
    const queSesion = js.map((j) => { const x = j.c && inicioDe(j); return nombreSesion(j) + (x ? `, que empezó el <a href="#/${c}/sesion/${x.f}">${fecha(x.f)}</a>` : ''); }).join(' y ');
    const metaDocs = es.length
      ? `${es.length - nv} llamados de asistencia y ${nv} votaciones · Documentos: ${docs.map((e) => `<a href="${esc(e.url)}">${esc(e.url.split('/').pop())}</a> (${e.version})`).join(' · ')}`
      : `Sesión del Diario de los Debates sin asistencias ni votaciones leídas todavía · Documentos: ${entradasDeb.map((s) => s.url_pdf ? `<a href="${esc(s.url_pdf)}">${esc(s.url_pdf.split('/').pop())}</a>` : esc(s.nombre_sesion || s.sesion_id)).join(' · ')}`;
    return `${ruta([['#/', 'Inicio'], [`#/${c}`, CAMARAS[c]], [`#/${c}/votaciones`, 'Sesiones y Debates'], [null, `Sesión del ${fecha(f)}`]])}
      <h1>${varias ? 'Sesiones' : 'Sesión'} del ${fecha(f)}</h1>
      ${queSesion ? `<p>${queSesion}.</p>` : ''}
      <p class="meta">${metaDocs}</p>
      <div class="vistas-sesion" role="tablist" aria-label="Vistas de la sesión">
        <button type="button" role="tab" data-vista-sesion="estructura" aria-selected="${!abrirTranscripcion}" aria-controls="sesion-estructura">Estructura</button>
        <button type="button" role="tab" data-vista-sesion="transcripcion" aria-selected="${abrirTranscripcion}" aria-controls="sesion-transcripcion-panel">Transcripción</button>
      </div>
      <div id="sesion-estructura" role="tabpanel"${abrirTranscripcion ? ' hidden' : ''}>
        <ul class="lista" id="sesion-lista">${es.map((e) => `<li>${varias && e.n ? `<span class="etq">${e.n}.ª sesión</span>` : ''}<span class="etq">${e.hora}</span><span class="etq">${e.tipo === 'votacion' ? 'Votación' : 'Asistencia'}</span>${e.estado === 'revisar' ? '<span class="etq aviso">por revisar</span>' : ''}${e.clase ? `<span class="etq">${CLASE[e.clase] || e.clase}</span>` : ''}
          <a href="#/${c}/v/${e.id}">${esc(e.tipo === 'votacion' ? corto(legible(e.asunto, e.presidente) || 'Votación', 220) : 'Llamado de asistencia')}</a>${e.tipo === 'votacion' ? (mapa[e.id] ? ` <button type="button" class="btn-debate" data-debate="${esc(e.id)}" aria-expanded="false" aria-controls="debate-${esc(e.id)}">Ver debate previo</button>` : '<span class="meta debate-sin">Sin debate en el Diario de los Debates</span>') : ''}<br><span class="meta">${resultado(e)}</span>${e.tipo === 'votacion' && mapa[e.id] ? `<div class="debate-previo" id="debate-${esc(e.id)}" hidden></div>` : ''}</li>`).join('')}${es.length ? '' : '<li class="meta">No hay llamados de asistencia ni votaciones leídas para esta sesión; consulta la pestaña Transcripción.</li>'}</ul>
        <nav class="paginas" id="sesion-paginas" aria-label="Páginas de la sesión"></nav>
      </div>
      <section id="sesion-transcripcion-panel" class="transcripcion" role="tabpanel" aria-labelledby="transcripcion-titulo"${abrirTranscripcion ? '' : ' hidden'}>
        <div class="transcripcion-cab"><h2 id="transcripcion-titulo" class="sr">Transcripción</h2><div id="transcripcion-oficial"></div></div>
        <div id="sesion-transcripcion"></div>
        <button type="button" class="volver-indice" id="transcripcion-volver-indice" hidden>↑ Volver al índice</button>
      </section>`;
  }

  // Votos por bancada y lista nominal de una votación o un llamado (Pleno y comisiones).
  function tablaBancadas(d, e) {
    const vot = e.tipo === 'votacion';
    const filas = d.siglas.map((s) => {
      const n = {};
      for (let i = 0; i < e.v.length; i++) if (e.v[i] !== '-' && d.sigla(e, i) === s.sigla) n[e.v[i]] = (n[e.v[i]] || 0) + 1;
      const total = Object.values(n).reduce((a, b) => a + b, 0);
      if (!total) return '';
      const lic = [...LICENCIA].reduce((a, k) => a + (n[k] || 0), 0);
      return vot
        ? `<tr><td><span class="punto" style="background:${d.color[s.sigla]}"></span> ${esc(s.nombre)}</td><td class="n">${n.S || 0}</td><td class="n">${n.N || 0}</td><td class="n">${n.A || 0}</td>${e.comision ? '' : `<td class="n">${(n.R || 0) + (n.P || 0)}</td><td class="n">${n.a || 0}</td><td class="n">${lic}</td>`}<td class="n">${total}</td></tr>`
        : `<tr><td><span class="punto" style="background:${d.color[s.sigla]}"></span> ${esc(s.nombre)}</td><td class="n">${(n.p || 0) + (n.P || 0)}</td><td class="n">${n.a || 0}</td><td class="n">${lic}</td><td class="n">${total}</td></tr>`;
    }).join('');
    const cab = vot
      ? `<th>Bancada</th><th class="n">Sí</th><th class="n">No</th><th class="n">Abst.</th>${e.comision ? '' : '<th class="n">Sin resp.</th><th class="n">Ausentes</th><th class="n">Licencias</th>'}<th class="n">Total</th>`
      : '<th>Bancada</th><th class="n">Presentes</th><th class="n">Ausentes</th><th class="n">Licencias</th><th class="n">Total</th>';
    const nominal = d.parlamentarios.map((m, i) => [m, i]).filter(([, i]) => e.v[i] !== '-')
      .map(([m, i]) => `<tr><td><a href="#/${d.c}/p/${m.id}">${esc(m.nombre)}</a></td><td>${d.sigla(e, i)}</td><td>${VOTO[e.v[i]][0]}</td></tr>`).join('');
    return `<h2>Por bancada</h2><div class="tabla"><table><thead><tr>${cab}</tr></thead><tbody>${filas}</tbody></table></div>
      ${vot && !e.comision ? lineaDivision(d, e) : ''}
      <details><summary><h2 style="display:inline">${vot ? 'Votación nominal' : 'Lista de asistencia'}</h2></summary><div class="tabla"><table><thead><tr><th>Nombre</th><th>Bancada</th><th>${vot ? 'Voto' : 'Asistencia'}</th></tr></thead><tbody>${nominal}</tbody></table></div></details>`;
  }

  // ---------- Mociones de orden del día (portal de mociones) ----------
  const PORTAL_MOCIONES = 'https://wb2server.congreso.gob.pe/smociones-portal/';
  function firmantesMocion(c, m) {
    const fs = m.firmantes, ad = m.adherentes || 0;
    return fs.map(([n, slug, rol]) => `${slug ? `<a href="#/${c}/p/${esc(slug)}">${esc(n)}</a>` : esc(n)}${rol === 'coautor' ? ' (coautor)' : ''}`).join(' · ')
      + (ad ? ` y ${ad} ${ad === 1 ? 'adherente' : 'adherentes'}` : '');
  }
  const COMO = {
    numero: 'el asunto de la votación cita la moción',
    hora: 'el asunto no la cita; se enlaza porque la hora de un resultado registrado en el portal coincide con esta votación y con ninguna otra',
  };
  const COMO_CORTO = { numero: 'Citada en el asunto', hora: 'Enlazada por la hora del portal' };
  // Cómo se enlazó una votación con la moción y qué registró el portal, con la diferencia de hora.
  function enlacePortal(m, e) {
    const v = m.votaciones.find((x) => x[0] === e.id) || [];
    const [fp, hp] = (v[4] || '').split(' ');
    const dif = v[3] === 0 ? 'en el mismo minuto que el acta' : `${Math.abs(v[3]) >= 120 ? `${Math.floor(Math.abs(v[3]) / 60)} h ${Math.abs(v[3]) % 60} min` : `${Math.abs(v[3])} min`} ${v[3] > 0 ? 'después' : 'antes'} de la hora del acta (${e.hora})`;
    const seg = v[2] ? ` Según el portal, «${esc(v[2])}» a las ${hp}${fp !== e.fecha ? ` del ${fecha(fp)}` : ''}: ${dif}.${v[5] ? ' <span class="etq aviso">problemático: más de 12 horas de diferencia</span>' : ''}` : '';
    return `${COMO_CORTO[v[1]] || ''}.${seg}`;
  }
  function mocionesVotacion(c, e) {
    const ms = e.mociones.filter((id) => mociones[id]);
    if (!ms.length) return '';
    const items = ms.map((id) => {
      const m = mociones[id];
      return `<li><b><a href="${enlaceIni('moc', id)}">Moción ${m.numero}</a></b>: ${esc(corto(m.sumilla, 320))}<br>
        <span class="meta">${esc(m.tipo)} · presentada el ${fecha(m.fecha)}${m.firmantes.length ? `. Autores: ${firmantesMocion(c, m)}` : ''} · Estado en el portal: ${esc(legible(m.estado))}</span><br>
        <span class="meta">${enlacePortal(m, e)}</span></li>`;
    }).join('');
    return `${titulo('h2', 'Mociones de orden del día', `<p>Mociones del <a href="${PORTAL_MOCIONES}">portal de mociones</a> enlazadas con esta votación.</p>
      <p><b>Citada en el asunto</b>: ${COMO.numero}. <b>Por la hora del portal</b>: ${COMO.hora}.</p>
      <p>Si el portal y el acta dan horas distintas, se muestran las dos; con más de 12 horas de diferencia el caso se marca como problemático.</p>`)}<ul class="lista">${items}</ul><p class="meta"><a href="#/${c}/iniciativas/mociones">Todas las mociones de la cámara</a></p>`;
  }

  // ---------- Trámite de una iniciativa: hitos con fecha (hitos.json) ----------
  let hitosDatos = null;
  const cargarHitos = () => (hitosDatos = hitosDatos || fetch('datos/hitos.json', { cache: 'no-cache' })
    .then((r) => { if (!r.ok) throw new Error(`hitos.json: ${r.status}`); return r.json(); })
    .catch((err) => { hitosDatos = null; throw err; }));
  const MES = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'set', 'oct', 'nov', 'dic'];
  const dia = (f) => `${+f.slice(8, 10)} ${MES[+f.slice(5, 7) - 1]} ${f.slice(0, 4)}`;
  const diasEntre = (a, b) => Math.round((Date.parse(b) - Date.parse(a)) / 864e5);
  const enDias = (n) => (n === 0 ? 'mismo día' : n === 1 ? '1 día' : `${n.toLocaleString(NUM)} días`);
  const fechaLima = (iso) => new Date(iso).toLocaleDateString('en-CA', { timeZone: 'America/Lima' });
  // Las propuestas al Congreso en conjunto (-CR) no son de una cámara: se abren desde cualquiera de las dos.
  const enlaceIni = (tipo, id) => `#/${/-CD$/.test(id) ? 'diputados' : 'senado'}/iniciativas/${tipo}/${encodeURIComponent(id)}`;
  const esSaludo = (m) => /saludo/i.test(m.tipo) && !m.votaciones.length;
  // Las mociones de saludo son la mayoría y van aparte: se suman a `mociones` cuando hacen falta.
  let saludosDatos = null;
  const cargarSaludos = () => (saludosDatos = saludosDatos || fetch('datos/saludos.json', { cache: 'no-cache' })
    .then((r) => { if (!r.ok) throw new Error(`saludos.json: ${r.status}`); return r.json(); })
    .then((x) => { Object.assign(mociones, x); })
    .catch((err) => { saludosDatos = null; throw err; }));
  const numIni = (id) => +id.split('-')[0];
  // Toda la cadena: un proyecto que pasa a la otra cámara tiene dos expedientes.
  function tramite(H, tipo, id) {
    const x = H[tipo][id];
    if (!x) return null;
    const cad = (x.cad || [id]).filter((k) => H[tipo][k]);
    const ult = H[tipo][cad[cad.length - 1]];
    const hs = cad.flatMap((k) => H[tipo][k].h.map((h) => ({ ...h, id: k })))
      .sort((a, b) => a.f.localeCompare(b.f) || cad.indexOf(a.id) - cad.indexOf(b.id));
    return { x, cad, hs, abierto: !!ult.ab, falta: ult.falta || [], et: ult.et, hoy: fechaLima(H.actualizado) };
  }
  // El debate que sigue a la concurrencia es parte de esa sesión (hitos.etapa_mocion): el hito que cuenta es la concurrencia.
  const hitoFinal = (hs) => { let k = hs.length - 1; while (k > 0 && hs[k].c === 'debate') k -= 1; return hs[k].c === 'concurre' ? hs[k] : hs[hs.length - 1]; };
  // Días desde la presentación. null si la fuente fecha un paso antes de ella: no se sabe cuál fecha está mal.
  const diasTramite = ({ hs, abierto, hoy }) => (hs[0].c === 'presentado' ? diasEntre(hs[0].f, abierto ? hoy : hs[hs.length - 1].f) : null);
  const ultimoRegistro = (hs) => hs.reduce((z, h) => { const f = h.u || h.f; return f > z ? f : z; }, '');
  const SIN_DURACION = 'La fuente registra un paso con fecha anterior a la presentación, así que no se calcula cuánto duró.';
  function resumenTramite(t) {
    const { hs, abierto } = t, z = hitoFinal(hs), total = diasTramite(t);
    if (total === null) return SIN_DURACION;
    if (!abierto) return `Trámite terminado (${esc(z.t.toLowerCase())}): ${total === 0 ? 'empezó y terminó el mismo día' : `<b>${enDias(total)}</b> desde la presentación`}.`;
    return `<b>${esc(t.et?.t || z.t)}</b>. Lleva <b>${total === 0 ? 'menos de un día' : enDias(total)}</b> desde la presentación; el último registro es del ${dia(ultimoRegistro(hs))}.`;
  }
  // Lo esencial, en cifras: dónde está, quién tiene que actuar, qué suele seguir y cuánto lleva.
  function datosTramite(t) {
    const { hs, abierto, hoy, et } = t, z = hitoFinal(hs), total = diasTramite(t), ult = ultimoRegistro(hs);
    const xs = abierto ? [['Etapa actual', et?.t || z.t], ['A quién le toca actuar', et?.o], ['Siguiente trámite habitual', et?.s]]
      : [['Resultado', [z.t, z.k?.[0]].filter(Boolean).join(z.c === 'publicado' ? ': ' : ', ')], ['Fecha', dia(z.f)]];
    if (total !== null) xs.push([abierto ? 'Desde la presentación' : 'Duración del trámite', total === 0 ? 'Menos de un día' : enDias(total)]);
    if (abierto) xs.push(['Desde el último registro', diasEntre(ult, hoy) <= 0 ? 'Menos de un día' : enDias(diasEntre(ult, hoy))]);
    return `<dl class="tramite-datos">${xs.filter(([, v]) => v).map(([k, v]) => `<div><dt>${k}</dt><dd>${esc(v)}</dd></div>`).join('')}</dl>
      ${abierto && et?.n?.length ? `<p class="tramite-nota">${et.n.map(esc).join(' ')}</p>` : ''}${total === null ? `<p class="meta">${SIN_DURACION}</p>` : ''}`;
  }
  // Fases: tramos seguidos en una misma cámara, y el cierre (autógrafa, promulgación y publicación). Si vuelve a una, es otra fase.
  const CIERRE_FASE = new Set(['autografa', 'promulgado', 'publicado', 'observado']);
  const NOMBRE_FASE = { S: 'Senado', CD: 'Cámara de Diputados', CR: 'Congreso en conjunto', fin: 'Autógrafa, promulgación y publicación', fin1: 'Autógrafa y publicación' };
  function fases({ hs, x }) {
    const ys = [];
    hs.forEach((h, k) => {
      const f = CIERRE_FASE.has(h.c) && x.via ? (x.via === 'camara' || x.via === 'reglamento' ? 'fin1' : 'fin') : h.id.split('-').pop();
      if (!ys.length || ys[ys.length - 1].f !== f) ys.push({ f, ks: [] });
      ys[ys.length - 1].ks.push(k);
    });
    return ys;
  }
  function barraTramite(t) {
    const { hs, abierto, falta } = t;
    const nodo = (k) => {
      const h = hs[k], sig = hs[k + 1], deVoto = /^S/.test(h.v?.[0] || '') ? 'senado' : 'diputados';
      const etq = h.v && h.v.length === 1 ? `<a href="#/${deVoto}/v/${esc(h.v[0])}">${esc(h.t)}</a>` : esc(h.t);
      const notas = [h.d ? esc(h.d) : '', h.k ? esc(h.k.join(', ').replace(/^./, (l) => l.toUpperCase())) : '', h.q ? esc(h.q.join(' · ')) : '', h.v && h.v.length > 1 ? `${h.v.length} votaciones` : '',
        h.s ? `Acordado en comisión el ${dia(h.s)}` : '', h.n && !h.q ? `${h.n} registros${h.u ? `, hasta el ${dia(h.u)}` : ''}` : '', h.a ? 'Consta en el acta, no en el expediente' : '',
        h.p ? `<a href="${esc(h.p[1])}" aria-label="Documento de «${esc(h.t)}», ${dia(h.f)}">Documento</a>` : ''].filter(Boolean);
      return `<li class="hito hito--${esc(h.c)}${!sig ? ' hito--ultimo' : ''}${!sig && !abierto ? ' hito--fin' : ''}"${!sig && abierto ? ' aria-current="step"' : ''}>
        <span class="hito__tramo">${sig ? `<span class="sr">Hasta el siguiente hito: </span>${enDias(diasEntre(h.f, sig.f))}` : ''}</span>
        <span class="hito__t">${etq}</span><time datetime="${h.f}">${h.s ? 'Registrado: ' : ''}${dia(h.f)}</time>${notas.map((x) => `<span class="hito__d">${x}</span>`).join('')}</li>`;
    };
    const pend = falta.map((x) => `<li class="hito hito--falta"><span class="hito__tramo"></span><span class="hito__t">${esc(x)}<span class="sr"> (paso habitual que aún no consta)</span></span></li>`).join('');
    const lista = (ks, ultima) => `<ol class="tramite" aria-label="Hitos del trámite">${ks.map(nodo).join('')}${ultima ? pend : ''}</ol>`;
    const nota = falta.length ? '<p class="meta">En gris, los pasos habituales que faltan. No es seguro que lleguen a ocurrir.</p>' : '';
    const fs = fases(t);
    if (fs.length < 2) return lista(hs.map((_, k) => k), true) + nota;
    return fs.map(({ f, ks }, i) => {
      const ultima = i === fs.length - 1, a = hs[ks[0]].f, z = hs[ks[ks.length - 1]];
      return `<details class="fase"${ultima ? ' open' : ''}><summary><b>${NOMBRE_FASE[f]}</b> <span class="meta">${a === z.f ? dia(a) : `${dia(a)} – ${dia(z.f)} · ${enDias(diasEntre(a, z.f))}`} · ${ultima && abierto ? 'en curso' : esc(z.t[0].toLowerCase() + z.t.slice(1))}</span></summary>${lista(ks, ultima)}</details>`;
    }).join('') + nota;
  }
  // Propuesta original y último texto. No se resume qué cambió: la fuente solo dice si el texto es sustitutorio.
  function textoTramite(H, t, id) {
    const tx = t.x.tx;
    if (!tx) return '';
    const conj = (H.pl[tx.id]?.conj || []).map(numIni), aprobado = t.hs.some((h) => h.c === 'aprobado');
    const QUE = { dictamen: conj.length ? `El dictamen conjunto de los proyectos ${[...conj, numIni(tx.id)].sort((a, b) => a - b).join(', ').replace(/, (\d+)$/, ' y $1')}` : 'El dictamen de la comisión',
      texto: 'El texto sustitutorio presentado en el Pleno', oficio: 'El texto aprobado por la Cámara de Diputados', autografa: 'La autógrafa', publicado: 'La norma publicada' };
    const sinArt = (s) => s.replace(/^(El|La) (.)/, (_, a, b) => b.toUpperCase());
    const aviso = tx.k === 1 ? `<b>El texto cambió.</b> ${id === tx.o.id ? 'El título de esta página es el de la propuesta original. ' : ''}${QUE[tx.c]} ${conj.length && tx.c === 'dictamen' ? 'propone un solo texto para todos' : tx.c === 'dictamen' ? 'propone un texto distinto' : 'recoge un texto sustitutorio'}: lo que pedía la propuesta original puede no estar ahí.`
      : tx.k === 0 ? 'La comisión recomendó aprobar la propuesta sin cambios.'
        : 'La fuente no dice si el texto cambió respecto de la propuesta original. Conviene comparar los dos documentos.';
    const estado = tx.c === 'dictamen' || tx.c === 'texto' ? (aprobado ? '' : t.abierto ? ' El Pleno todavía no lo ha aprobado.' : ' El trámite terminó sin que el Pleno lo aprobara.') : '';
    const col = (nombre, f, x, p) => `<div><h3>${nombre}</h3><p class="meta">${f}</p><p>${x ? esc(legible(x)) : 'La fuente no da su título.'}</p>${p ? `<p><a href="${esc(p[1])}">Abrir el documento (PDF)</a></p>` : ''}</div>`;
    return `${titulo('h2', 'Qué texto se tramita', `<p>Un proyecto suele cambiar por el camino. El dictamen de una comisión puede reemplazar el texto original por otro, llamado <b>texto o fórmula sustitutoria</b>, y puede juntar varios proyectos en uno.</p>
      <p>Aquí se ven el título original y el del último texto que da la fuente. El observatorio no resume qué cambió: hay que leer los documentos.</p>`)}
      <p class="tramite-nota">${aviso}${estado}</p>
      <div class="textos">${col('Propuesta original', `Proyecto ${numIni(tx.o.id)}${/-S$/.test(tx.o.id) ? ' del Senado' : ''}, ${dia(t.hs[0].f)}`, tx.o.x, tx.o.p)}${col('Último texto disponible', `${sinArt(QUE[tx.c])}, ${dia(tx.f)}`, tx.x, tx.p)}</div>`;
  }
  let historialDatos = null;
  const cargarHistorial = () => (historialDatos = historialDatos || fetch('datos/historial.json', { cache: 'no-cache' })
    .then((r) => { if (!r.ok) throw new Error(`historial.json: ${r.status}`); return r.json(); })
    .catch((err) => { historialDatos = null; throw err; }));
  // Todos los registros, sin resumir. Solo se cargan al desplegarlo.
  function historialTramite(tipo, t) {
    despues.push(() => {
      const caja = document.getElementById('historial');
      caja?.addEventListener('toggle', async () => {
        const cuerpo = caja.querySelector('div');
        if (!caja.open || cuerpo.dataset.listo) return;
        try {
          const R = await cargarHistorial(), rs = t.cad.flatMap((k) => (R[tipo][k] || []).map((x) => ({ ...x, id: k })));
          t.hs.filter((h) => h.a).forEach((h) => rs.push(h));  // votaciones que solo constan en el acta
          rs.sort((a, b) => a.f.localeCompare(b.f) || t.cad.indexOf(a.id) - t.cad.indexOf(b.id) || (a.h || '').localeCompare(b.h || ''));
          cuerpo.innerHTML = `<div class="tabla"><table><thead><tr><th>Registro</th><th>Qué consta</th><th>Documentos</th></tr></thead><tbody>${rs.map((x) => `<tr><td>${dia(x.f)}${x.h ? `<br><span class="meta">${x.h}</span>` : ''}</td>
            <td><b>${esc(x.t)}</b>${x.k ? ` <span class="meta">(${esc(x.k.join(', '))})</span>` : ''}${x.d ? `<br>${esc(x.d)}` : ''}${x.s ? `<br>Sesión de la comisión: ${dia(x.s)}` : ''}${x.x ? `<br>${esc(legible(x.x))}` : ''}<br><span class="meta">${x.a ? 'Según el acta del Pleno; no figura en el expediente' : x.e ? `En la fuente: «${esc(x.e)}»` : 'Fecha de presentación del portal'}${t.cad.length > 1 ? ` · proyecto ${numIni(x.id)} ${/-S$/.test(x.id) ? 'del Senado' : 'de Diputados'}` : ''}</span></td>
            <td>${x.a ? x.v.map((v) => `<a href="#/${/^S/.test(v) ? 'senado' : 'diputados'}/v/${esc(v)}">Votación</a>`).join('<br>') : (x.p || []).map((p) => `<a href="${esc(p[1])}">${esc(p[0])}</a>`).join('<br>') || '<span class="meta">—</span>'}</td></tr>`).join('')}</tbody></table></div>`;
          cuerpo.dataset.listo = '1';
        } catch { cuerpo.innerHTML = '<p class="meta">No se pudo cargar el historial.</p>'; }
      });
    });
    return `<details class="historial" id="historial"><summary>Historial completo, registro por registro</summary><div><p class="meta">Cargando…</p></div></details>`;
  }
  const AYUDA_TRAMITE = `<p>Los hitos salen de la fuente oficial: el <a href="https://wb2server.congreso.gob.pe/spley-portal/">SPLEY</a> para los proyectos y el <a href="https://wb2server.congreso.gob.pe/smociones-portal/">portal de mociones</a> para las mociones.</p>
    <p><b>Fechas</b>: son las del registro, que puede ser posterior al hecho. Los días se cuentan entre registros. Si el dictamen dice cuándo sesionó la comisión, esa fecha se muestra aparte y no cambia la cuenta.</p>
    <p><b>La barra resume</b>: junta los trámites administrativos seguidos y lo ocurrido en un mismo debate. Los regresos a comisión y los dictámenes sucesivos se conservan. Todo, sin resumir, está en el historial.</p>
    <p><b>Etapa actual, a quién le toca y siguiente trámite</b>: es nuestra lectura del último registro según los reglamentos de las cámaras, no un dato de la fuente.</p>
    <p><b>Un dictamen no es una aprobación</b>: es lo que la comisión recomienda al Pleno. Puede recomendar también el archivo.</p>
    <p><b>En gris</b>: pasos habituales que faltan. Puede haber exoneraciones, y muchas iniciativas nunca los alcanzan.</p>
    <p>Un proyecto que pasa a la otra cámara recibe otro número. Se muestran juntos cuando el SPLEY dice cuál corresponde a cuál, o cuando se remitieron con el mismo oficio.</p>`;
  // Barra de las iniciativas de una votación: se rellena cuando llega hitos.json.
  function ponerBarras() {
    const cajas = [...document.querySelectorAll('[data-tramite]')];
    if (!cajas.length) return;
    cargarHitos().then((H) => cajas.forEach((caja) => {
      const [tipo, id] = caja.dataset.tramite.split(':'), t = tramite(H, tipo, id);
      if (caja.isConnected && t) caja.innerHTML = `${barraTramite(t)}<p class="meta tramite-resumen">${resumenTramite(t)}</p>`;
    })).catch(() => cajas.forEach((caja) => { caja.innerHTML = '<p class="meta">No se pudo cargar el trámite.</p>'; }));
  }
  // Lo votado, arriba en la página de la votación. Una o dos iniciativas: barras a la vista; con más, plegadas juntas.
  function tramiteVotacion(e) {
    const xs = [...e.proyectos.filter((p) => proyectos[p]).map((p) => ['pl', p, 'Proyecto', proyectos[p].titulo]),
      ...e.mociones.filter((m) => mociones[m]).map((m) => ['moc', m, 'Moción', mociones[m].sumilla])];
    if (!xs.length) return '';
    const cajas = xs.map(([tipo, id, nombre, t]) => `<div class="tramite-caja"><p><a href="${enlaceIni(tipo, id)}"><b>${nombre} ${numIni(id)}</b></a>: ${esc(corto(legible(t), 160))}</p>
      <div data-tramite="${tipo}:${esc(id)}"></div></div>`).join('');
    return `${titulo('h2', 'Trámite', AYUDA_TRAMITE)}${xs.length > 2 ? `<details class="tramite-caja"><summary>Ver el trámite de las ${xs.length} iniciativas de esta votación</summary>${cajas}</details>` : cajas}`;
  }

  // ---------- Cuánto tarda: la iniciativa entre las comparables ----------
  const CAMARA_DE = { S: 'del Senado', CD: 'de Diputados', CR: 'presentados al Congreso en conjunto' };
  const ORIGEN = { ejecutivo: ' presentados por el Ejecutivo', remitido: ' remitidos por la otra cámara', demas: ' no presentados por el Ejecutivo', anterior: ' que vienen del periodo 2021-2026, contados desde que recibieron el número nuevo', congreso: '' };
  const sufijo = (id) => id.split('-').pop();
  // Tramos: [clave, opción, qué se espera (para «ya tenía…»), título de los que llegaron, título de los que esperan]
  const TRAMOS = [
    ['dictamen', 'Hasta el dictamen', 'ya tenía dictamen', 'Con dictamen', 'Sin dictamen todavía', 'ya tenían dictamen'],
    ['pleno', 'Hasta la decisión del Pleno', 'ya tenía la decisión del Pleno', 'Aprobados o rechazados por el Pleno', 'Sin decisión del Pleno todavía', 'ya tenían la decisión del Pleno'],
    ['publicacion', 'Hasta la publicación', 'ya estaba publicado', 'Publicados', 'Sin publicar todavía', 'ya estaban publicados'],
  ];
  const TRAMO_MOC = ['fin', '', 'ya había terminado', 'Terminadas', 'Siguen abiertas', 'ya habían terminado'];
  // Comparables de una iniciativa: { yo: {d, ab}, xs: [{d, ab, edad}], fuera, grupo }. `edad`: días desde la presentación.
  function comparables(H, tipo, id, tramo) {
    const hoy = fechaLima(H.actualizado), xs = [];
    let fuera = 0, yo = null, grupo;
    const sumar = (k, dur, h, propio) => {
      if (!dur) { fuera += 1; return; }
      const x = { d: dur[0], ab: !!dur[1], edad: diasEntre(h[0].f, hoy) };
      xs.push(x); if (propio) yo = x;
    };
    if (tipo === 'moc') {
      const m = mociones[id];
      for (const [k, x] of Object.entries(mociones)) {
        const y = x.h ? x : H.moc[k];
        if (x.camara === m.camara && x.tipo === m.tipo && y?.h) sumar(k, y.dur, y.h, k === id);
      }
      grupo = `mociones ${CAMARA_DE[sufijo(id)]} de tipo «${m.tipo.toLowerCase()}»`;
    } else {
      // Hasta la publicación cuenta el trámite entero: el del primer expediente de la cadena.
      const k0 = tramo === 'publicacion' ? (H.pl[id].cad || [id]).find((k) => H.pl[k]) : id, g = H.pl[k0].g;
      for (const [k, x] of Object.entries(H.pl)) if (x.g === g && sufijo(k) === sufijo(k0)) sumar(k, x.dur[tramo], x.h, k === k0);
      grupo = `proyectos ${CAMARA_DE[sufijo(k0)]}${ORIGEN[g]}`;
    }
    return { yo, xs, fuera, grupo };
  }
  function histograma({ yo, xs, fuera, grupo }, T, moc) {
    const num = (n) => n.toLocaleString(NUM), dd = (n) => `${num(n)} ${n === 1 ? 'día' : 'días'}`;
    const hechas = xs.filter((x) => !x.ab), abiertas = xs.filter((x) => x.ab);
    const una = moc ? 'Esta moción' : 'Este proyecto', art = moc ? 'las' : 'los';
    if (!yo) return `<p class="meta">${una} no se compara${moc ? ': la fuente fecha un paso antes de la presentación' : ' en este tramo: terminó sin llegar a él, se lo saltó o la fuente no da fechas válidas'}.</p>`;
    // Justo con las abiertas: de las que tuvieron al menos esos días, cuántas ya habían llegado.
    const conTiempo = xs.filter((x) => x !== yo && x.edad >= yo.d), antes = conTiempo.filter((x) => !x.ab && x.d <= yo.d).length;
    const parte = (a, b) => pct(a, b).replace(/^(?=\d)/, 'el ');
    const total = conTiempo.length, resto = total - antes;
    const frase = `${una} ${yo.ab ? `lleva <b>${dd(yo.d)}</b> y sigue en espera` : `tardó <b>${dd(yo.d)}</b>`}. ${total >= 10
      ? (yo.ab || resto < total / 2 ? `Con esos días desde la presentación, <b>${parte(antes, total)}</b> de ${art} comparables ${T[2]} (${num(antes)} de ${num(total)}).`
        : `${moc ? 'Fue más rápida' : 'Fue más rápido'} que <b>${parte(resto, total)}</b> de ${art} comparables: con esos días, solo ${num(antes)} de ${num(total)} ${T[5]}.`)
      : `Hay muy ${moc ? 'pocas' : 'pocos'} comparables con tantos días para sacar un porcentaje (${num(conTiempo.length)}).`}`;
    const max = Math.max(...xs.map((x) => x.d));
    const ancho = [1, 2, 5, 10, 15, 30, 60, 90, 180, 365].find((w) => (max + 1) / w <= 20) || 730;
    const n = Math.floor(max / ancho) + 1, mio = Math.floor(yo.d / ancho);
    const contar = (ys) => { const v = Array(n).fill(0); ys.forEach((x) => { v[Math.floor(x.d / ancho)] += 1; }); return v; };
    const rango = (k) => (ancho === 1 ? dd(k) : `${k * ancho} a ${(k + 1) * ancho - 1} días`);
    const cada = Math.ceil(n / 7);
    const panel = (ys, nombre, clase, esMio) => {
      const v = contar(ys), tope = Math.max(...v, 1), alto = v.indexOf(tope);
      return `<div class="histo__panel${esMio ? ' histo__panel--mio' : ''}"><p class="histo__nombre">${nombre} <span class="meta">(${num(ys.length)})</span></p>
        <div class="histo__barras ${clase}" aria-hidden="true">${v.map((c, k) => `<span class="histo__col${esMio && k === mio ? ' histo__col--mia' : ''}${k > n * 0.7 ? ' histo__col--der' : ''}" data-tip="${rango(k)}: ${num(c)}${esMio && k === mio ? `, con ${una.toLowerCase()}` : ''}">
          <i style="height:${c ? Math.max(3, (100 * c) / tope).toFixed(1) : 0}%">${c && k === alto && !(esMio && k === mio) ? `<b>${num(c)}</b>` : ''}</i>${esMio && k === mio ? `<b class="histo__yo">${una}</b>` : ''}</span>`).join('')}</div></div>`;
    };
    const vh = contar(hechas), va = contar(abiertas);
    return `<p>${frase}</p>
      <div class="histo" style="--n:${n}">
        ${panel(hechas, T[3], 'histo__barras--hechas', !yo.ab)}
        ${panel(abiertas, `${T[4]}, según los días que llevan`, 'histo__barras--abiertas', yo.ab)}
        <div class="histo__eje" aria-hidden="true">${vh.map((_, k) => `<span>${k % cada === 0 ? k * ancho : ''}</span>`).join('')}</div>
        <p class="histo__pie">Días desde la presentación</p>
      </div>
      <p class="meta">Se compara con ${art} ${num(xs.length)} ${grupo}${hechas.length ? `. Mediana de ${art} que ya llegaron: ${dd(mediana(hechas.map((x) => x.d)))}` : ''}.${fuera ? ` No se cuentan ${num(fuera)}: ${moc ? 'la fuente les pone un paso antes de la presentación' : 'terminaron sin llegar a este paso, se lo saltaron o no tienen fechas válidas'}.` : ''}</p>
      <details class="histo__tabla"><summary>Ver las cifras</summary><div class="tabla"><table><thead><tr><th>Días</th><th class="n">${T[3]}</th><th class="n">${T[4]}</th></tr></thead><tbody>${vh.map((x, k) => `<tr><td>${rango(k)}${k === mio ? ` (${una.toLowerCase()})` : ''}</td><td class="n">${num(x)}</td><td class="n">${num(va[k])}</td></tr>`).join('')}</tbody></table></div></details>`;
  }
  const AYUDA_DURACION = `<p>Días que pasan desde la presentación en las iniciativas del mismo tipo, y dónde cae esta.</p>
    <p><b>Con cuáles se compara</b>: una moción, con las de su cámara y su tipo. Un proyecto, con los de su cámara y su origen (el Ejecutivo, la otra cámara, el periodo 2021-2026 o los demás). «Hasta la publicación» cuenta el trámite entero, también en la otra cámara.</p>
    <p><b>Las que siguen en espera</b> van aparte, con los días que llevan. Mirar solo las que ya llegaron engañaría, porque son las más rápidas. Por eso el porcentaje se calcula con todas las que tuvieron al menos esos días.</p>
    <p><b>Los que vienen del periodo 2021-2026</b> se comparan solo entre ellos. Sus días empiezan cuando recibieron el número nuevo, no cuando se presentaron por primera vez.</p>
    <p>Un trámite rápido puede indicar prioridad, pero también urgencia legal o un asunto sencillo.</p>`;
  function seccionDuracion(H, tipo, id) {
    const moc = tipo === 'moc', yo = moc ? null : H.pl[id];
    if (!moc && !yo?.dur) return '';
    // Al abrir: el último tramo que completó; si ninguno, el primero que espera.
    const dur = (k) => (k === 'publicacion' ? H.pl[(yo.cad || [id]).find((j) => H.pl[j])].dur[k] : yo.dur[k]);
    const listos = moc ? [] : TRAMOS.filter(([k]) => dur(k)), hechos = listos.filter(([k]) => !dur(k)[1]);
    const ini = moc ? TRAMO_MOC : hechos[hechos.length - 1] || listos[0];
    if (!ini) return '';
    const pintar = (T) => histograma(comparables(H, tipo, id, T[0]), T, moc);
    if (!moc) despues.push(() => {
      const sel = document.getElementById('dur-tramo'), caja = document.getElementById('dur-caja');
      sel?.addEventListener('change', () => { caja.innerHTML = pintar(TRAMOS.find(([k]) => k === sel.value)); });
    });
    return `${titulo('h2', '¿Cuánto tarda?', AYUDA_DURACION)}
      ${moc ? '' : `<div class="filtros"><label>Tramo <select id="dur-tramo">${listos.map(([k, t]) => `<option value="${k}"${k === ini[0] ? ' selected' : ''}>${t}</option>`).join('')}</select></label></div>`}
      <div id="dur-caja">${pintar(ini)}</div>`;
  }

  // Fiscalización: la lista y el bloque de la ficha viven en fiscalizacion.js, que recibe de aquí todo lo que usa.
  const cargarFiscalizacion = () => import('./fiscalizacion.js?v=20261228a');
  const paraFiscalizacion = (c) => ({
    esc, legible, corto, dia, norm, hitoFinal, enlace: (id) => enlaceIni('moc', id), numero: numIni,
    votacion: (ev) => cache[c].porId[ev], enlaceVotacion: (e) => `#/${c}/v/${esc(e.id)}`, resultado, portal: enlacePortal,
    fuente: (e) => (e.res ? `Resultado según ${e.res.u ? `<a href="${esc(e.res.u)}">${FUENTE_RES[e.res.f]}</a>` : FUENTE_RES[e.res.f]}.` : ''),
    firmantes: (m) => firmantesMocion(c, m), titulo, paginador, portalMociones: PORTAL_MOCIONES,
  });
  async function iniciativa(c, tipo, id) {
    const [d, H, M] = await Promise.all([cargar(c), cargarHitos(), tipo === 'moc' ? null : cargarMaterias()]);
    const moc = tipo === 'moc';
    let x;
    if (moc) {
      if (!mociones[id]) await cargarSaludos();
      const m = mociones[id];
      if (m && /saludo/i.test(m.tipo)) await cargarSaludos();
      if (m?.h) H.moc[id] = m;
      if (m && m.camara === c) x = { n: m.numero, titulo: legible(m.sumilla), estado: `Estado en el portal: <b>${esc(legible(m.estado))}</b>`, url: m.url, vs: m.votaciones.map((v) => v[0]),
        meta: `${esc(m.tipo)}${m.firmantes.length ? ` · ${firmantesMocion(c, m)}` : ''}` };
    } else {
      const L = await cargarProyectos(c), p = [...L.proyectos, ...(L.congreso || [])].find((q) => q[0] === id);
      if (p) x = { n: p[1], titulo: legible(p[5]), estado: `Etapa: <b>${esc(dondeEsta(p[10], L.etapas))}</b> · Estado en el portal: «${esc(legible(p[3]))}»`, url: H.pl[id]?.url || SPLEY[c], vs: p[7], meta: `${quienPropone(p)}${firmanAhora(p)}`, ant: avisoAnterior(H.pl[id]?.ant, p), coms: comisionesFicha(c, p[11]) };
    }
    if (!x) return noHay();
    const t = tramite(H, tipo, id), nombre = moc ? 'Moción' : 'Proyecto';
    const otros = t ? t.cad.filter((k) => k !== id) : [];
    const conj = t?.x.conj || [], acum = (t?.x.acum || []).filter((k) => !conj.includes(k));
    const enlaces = (ks) => ks.map((k) => `<a href="${enlaceIni(tipo, k)}">${numIni(k)}</a>`).join(', ').replace(/, (<a [^,]*)$/, ' y $1');
    const vs = [...new Set(x.vs)].map((v) => d.porId[v]).filter(Boolean);
    const fis = moc && t?.x.fis ? await cargarFiscalizacion().then((F) => F.detalle(id, mociones, H.moc, paraFiscalizacion(c)))
      .catch(() => '<p class="meta">No se pudo cargar el detalle de fiscalización.</p>') : '';
    return `${ruta([['#/', 'Inicio'], [`#/${c}`, CAMARAS[c]], [`#/${c}/iniciativas${moc ? '/mociones' : ''}`, moc ? 'Mociones' : 'Proyectos de ley'], [null, `${nombre} ${x.n}`]])}
      <p class="antetitulo">${nombre} ${esc(id)}${/-CR$/.test(id) ? ' · presentado al Congreso en conjunto' : ''}</p>
      <h1 class="asunto">${esc(x.titulo)}</h1>
      ${t?.x.tx?.k === 1 ? `<p class="meta">${t.x.tx.o.id === id ? 'Este es el título de la propuesta original. ' : ''}El texto cambió durante el trámite: abajo se ve en «Qué texto se tramita».</p>` : ''}
      ${x.ant || ''}
      ${moc ? '' : materiasFicha(M, id, c)}
      ${titulo('h2', 'Trámite', AYUDA_TRAMITE)}
      ${t ? `${datosTramite(t)}${barraTramite(t)}${historialTramite(tipo, t)}` : '<p class="meta">Todavía no se ha leído el expediente de esta iniciativa.</p>'}
      ${x.coms || ''}
      ${otros.length ? `<p>En la otra cámara: ${otros.map((k) => `<a href="${enlaceIni('pl', k)}">proyecto ${numIni(k)} ${/-S$/.test(k) ? 'del Senado' : 'de Diputados'}</a>`).join(', ')}. <a href="#/entre-camaras/${esc(id)}">Ver su recorrido entre las dos cámaras</a>.</p>` : ''}
      ${t?.x.junto ? `<p>Se aprobó en un solo texto con el <a href="${enlaceIni('pl', t.x.junto)}">proyecto ${numIni(t.x.junto)}</a> y se remitieron con el mismo oficio.</p>` : ''}
      ${conj.length ? `<p>Dictamen conjunto con ${conj.length > 1 ? 'los proyectos' : 'el proyecto'} ${enlaces(conj)}.</p>` : ''}
      ${acum.length ? `<p>${moc ? `Se trató junto con ${acum.length > 1 ? 'las mociones' : 'la moción'}` : `Acumulado con ${acum.length > 1 ? 'los proyectos' : 'el proyecto'}`} ${enlaces(acum)}.</p>` : ''}
      ${t && !moc ? textoTramite(H, t, id) : ''}${fis ? `${fis}<p class="meta"><a href="#/${c}/iniciativas/fiscalizacion">Toda la fiscalización de la cámara</a></p>` : ''}
      ${t ? seccionDuracion(H, tipo, id) : ''}
      <h2>Datos</h2>
      <p>${x.meta}</p>
      <p>${x.estado}${t?.x.urg ? ' · Procedimiento de urgencia' : ''} · Fuente: <a href="${esc(x.url)}">expediente oficial</a>${t?.x.leido ? `, leído el ${dia(t.x.leido)}` : ''}</p>
      ${H.vias?.[t?.x.via] ? `<p>Procedimiento: ${esc(H.vias[t.x.via])}.</p>` : ''}
      ${vs.length ? `<h2>Votaciones del Pleno</h2><ul class="lista">${vs.map((e) => `<li><a href="#/${c}/v/${e.id}">${fecha(e.fecha)}, ${e.hora}</a>: ${esc(corto(legible(e.asunto, e.presidente), 200))}</li>`).join('')}</ul>` : ''}`;
  }

  // ---------- Entre cámaras (#/entre-camaras): la lista y cada recorrido, en entre-camaras.js ----------
  let entreDatos = null;
  const cargarEntre = () => (entreDatos = entreDatos || fetch('datos/entre-camaras.json', { cache: 'no-cache' })
    .then((r) => { if (!r.ok) throw new Error(`entre-camaras.json: ${r.status}`); return r.json(); })
    .catch((err) => { entreDatos = null; throw err; }));
  async function entreCamaras(id) {
    const [V, E, ...ds] = await Promise.all([import('./entre-camaras.js?v=20261228f'), cargarEntre(), ...Object.keys(CAMARAS).map(cargar)]);
    const K = { E, hoy: fechaLima(E.actualizado), esc, legible, corto, dia, enDias, norm, titulo, ruta, enlaceIni, paginador };
    if (!id) { despues.push(() => V.montarLista(K)); return V.vistaLista(K); }
    const f = V.filaDe(E.filas, id);
    if (!f) return `<h1>Ese proyecto no tiene un recorrido entre cámaras</h1><p>No consta que se haya remitido de una cámara a la otra. <a href="#/entre-camaras">Ver los que sí</a>.</p>`;
    return V.vistaRecorrido({ ...K, f, H: await cargarHitos(), porId: Object.assign({}, ...ds.map((d) => d.porId)), tramite, barraTramite, historialTramite, resultado });
  }

  async function contenidoMociones(c) {
    await cargar(c);
    const x = cache[c].iniciativas?.mociones, total = x?.filas.length || 0;
    const saludos = x ? x.filas.filter((f) => /saludo/i.test(x.tipos[f[0]])).length : 0;
    const num = (n) => n.toLocaleString(NUM);
    const fila = ([id, m]) => {
      const vs = m.votaciones.map(([ev]) => cache[c].porId[ev]).filter(Boolean);
      return `<tr><td class="n"><a href="${enlaceIni('moc', id)}">${m.numero}</a></td><td>${fecha(m.fecha)}</td><td><a href="${enlaceIni('moc', id)}">${esc(corto(legible(m.sumilla), 220))}</a><br><span class="meta">${esc(m.tipo)}${m.firmantes.length ? ` · ${firmantesMocion(c, m)}` : ''}</span></td><td>${esc(legible(m.estado))}</td>
        <td>${vs.length ? vs.map((e) => `<a href="#/${c}/v/${e.id}">${fecha(e.fecha).replace(/ de 20\d\d$/, '')}, ${e.hora}</a>`).join('<br>') : '<span class="meta">—</span>'}</td></tr>`;
    };
    despues.push(() => {
      const q = document.getElementById('moc-q'), clase = document.getElementById('moc-clase'), caja = document.getElementById('moc-lista');
      if (!caja) return;
      const pag = paginador(document.getElementById('moc-paginas'), 10);
      let turno = 0;
      const pintar = async () => {
        const k = clase.value, mio = ++turno;
        if (k !== 'pleno') {
          try { await cargarSaludos(); } catch { if (mio === turno) caja.innerHTML = '<p class="meta">No se pudieron cargar las mociones de saludo.</p>'; return; }
        }
        if (mio !== turno || !caja.isConnected) return;
        const t = norm(q.value.trim());
        const de = Object.entries(mociones).filter(([, m]) => m.camara === c && (k === 'todas' || esSaludo(m) === (k === 'saludo')));
        const hall = de.filter(([id, m]) => !t || norm(`${id} ${m.sumilla} ${m.tipo} ${m.estado} ${m.firmantes.map((f) => f[0]).join(' ')}`).includes(t))
          .sort((a, b) => b[1].numero - a[1].numero);
        caja.innerHTML = `<p class="meta">${num(hall.length)} de ${num(de.length)} mociones</p>
          <div class="tabla"><table id="moc-tabla"><thead><tr><th class="n">N.º</th><th>Presentada</th><th>Sumilla</th><th>Estado en el portal</th><th>Votaciones</th></tr></thead><tbody>${hall.map(fila).join('')}</tbody></table></div>`;
        pag.aplicar([...caja.querySelectorAll('tbody tr')], true);
      };
      q.addEventListener('input', pintar); clase.addEventListener('change', pintar); pintar();
    });
    despues.push(() => {
      const caja = document.getElementById('firmas');
      caja?.addEventListener('toggle', async () => {
        const cuerpo = caja.querySelector('div');
        if (!caja.open || cuerpo.dataset.listo) return;
        cuerpo.dataset.listo = '1';
        try {
          const F = await import('./firmas.js?v=20261229a');
          F.montar(cuerpo, { c, d: cache[c], mociones, NUM, esc, legible, corto, dia, ayuda, detalle, paginador, nombreSigla, enlace: (id) => enlaceIni('moc', id) });
        } catch { delete cuerpo.dataset.listo; cuerpo.innerHTML = '<p class="meta">No se pudieron cargar las firmas.</p>'; }
      });
    });
    return `<details class="estadisticas-caja" id="firmas"><summary>Firmas conjuntas entre bancadas</summary><div><p class="meta">Cargando…</p></div></details>
      ${titulo('h2', `Lista <span class="meta">(${num(total)})</span>`,
      `<p>Mociones del periodo 2026–2031 según el <a href="${PORTAL_MOCIONES}">portal de mociones</a> del Congreso. Al abrir una se ven los hitos de su trámite.</p>
       <p>Al entrar se muestran las que pueden pasar por el Pleno. Las de saludo las tramita la Junta de Portavoces; elígelas en el filtro para verlas.</p>
       <p><b>Votaciones</b>: una votación se enlaza con una moción cuando su asunto cita el número de la moción, o cuando el portal registró un resultado de la moción («admitida a debate», «aprobada»…) a la hora de una sola votación de esa sesión. Lo que no cumple eso no se enlaza. Si el portal y el acta dan horas distintas, se muestran las dos; con más de 12 horas de diferencia el caso se marca como problemático.</p>`)}
      <p class="meta">Fuente: <a href="${PORTAL_MOCIONES}">portal de mociones</a></p>
      <div class="filtros"><input type="search" id="moc-q" placeholder="Buscar por número, sumilla, autor o tipo" aria-label="Buscar mociones">
        <select id="moc-clase" aria-label="Clase de moción"><option value="pleno">Pueden pasar por el Pleno (${num(total - saludos)})</option><option value="saludo">De saludo (${num(saludos)})</option><option value="todas">Todas (${num(total)})</option></select></div>
      <div id="moc-lista"></div>
      <nav class="paginas" id="moc-paginas" aria-label="Páginas de mociones"></nav>`;
  }

  // ---------- Materias: de qué trata cada proyecto (datos/materias.json) ----------
  // Las asigna un clasificador local con el título y la sumilla (materias.py). Sin ese archivo el sitio se ve igual, sin materias.
  let materias = null;
  const cargarMaterias = () => (materias = materias || fetch('datos/materias.json', { cache: 'no-cache' })
    .then((r) => (r.ok ? r.json() : null)).catch(() => { materias = null; return null; }));
  // [materias]
  const AVISO_MATERIAS = 'Materias asignadas por un programa a partir del título y la sumilla. Pueden tener errores.';
  // Las cifras son las de informes/materias-lexico-2026-12-30/resultados.json («sin_usar», con asociaciones); una prueba comprueba que coincidan.
  const AYUDA_MATERIAS = `<p>De qué trata el proyecto, según su <b>título</b> y su <b>sumilla</b> (el resumen del portal); no se lee el articulado. Un proyecto puede tener varias materias y cuenta en cada una: las cifras por materia suman más que el total de proyectos.</p>
    <p><b>Cómo se asignan</b>: cada vez que se actualizan los datos, un programa busca en el título y en la sumilla las expresiones propias de cada materia y las combina con el resto de las palabras del título mediante un modelo estadístico (regresión logística, con <a href="https://scikit-learn.org">scikit-learn</a>).</p>
    <p><b>Palabras nuevas y contexto</b>: en los proyectos recién llegados, un segundo paso lee la frase entera. Dos diccionarios temáticos (<a href="https://op.europa.eu/es/web/eu-vocabularies/dataset/-/resource?uri=http://publications.europa.eu/resource/dataset/eurovoc">EuroVoc</a> y <a href="https://www.wikidata.org">Wikidata</a>) proponen materias para palabras que no habíamos previsto, y un <a href="https://huggingface.co/sentence-transformers/paraphrase-multilingual-MiniLM-L12-v2">modelo de inteligencia artificial</a> que mide el parecido entre textos las confirma o las descarta: un tanque de guerra es Defensa, y uno de leche, no. Si el proyecto sigue sin materia, el programa busca los términos y los títulos más parecidos: así relaciona «arrecifes» con Ambiente. Ese modelo funciona en nuestro propio programa y no redacta nada. Todavía confunde algunos contextos y deja sin reconocer muchas palabras nuevas.</p>
    <p><b>En qué se basa cada una</b>: la ficha del proyecto distingue lo que <b>dice el título</b>, lo que <b>dice la sumilla</b> y lo que solo está en el <b>nombre de una norma citada</b>, que es una pista más débil. Si ninguna de las expresiones que buscamos aparece, la materia figura como <b>inferida</b>: la sugiere el modelo por parecido con otros proyectos, y eso no la prueba.</p>
    <p><b>De qué aprendió</b>: de 1.764 títulos ya clasificados, con sus sumillas, entre ellos los proyectos presentados hasta el 28 de diciembre de 2026. Esos ejemplos los clasificó una inteligencia artificial; una persona resolvió dudas en 108.</p>
    <p><b>Cuánto acierta</b>: en 373 proyectos que no conocía, 86 de cada 100 materias asignadas coincidieron con la clasificación de referencia, y encontró 83 de cada 100. Esa referencia es la lectura de una inteligencia artificial, no la de una persona, y con esos proyectos se compararon versiones del programa; se volverá a medir con los que lleguen. Encuentra menos materias de integridad pública y derechos humanos.</p>
    <p>No es una clasificación oficial del Congreso ni dice si el proyecto está a favor o en contra de algo.</p>`;
  // Los proyectos con la materia `m`; con «-», los que no tienen ninguna.
  const tieneMateria = (M, id, m) => !m || (m === '-' ? !M.pl[id]?.length : (M.pl[id] || []).some((x) => x[0] === m));
  const opcionesMateria = (M, ids) => [...Object.entries(M.nombres).sort((a, b) => a[1].localeCompare(b[1], 'es')), ['-', 'Sin materia asignada']]
    .map(([k, t]) => [k, t, ids.filter((id) => tieneMateria(M, id, k)).length]).filter((x) => x[2]);
  const materiasFila = (M, id) => (M?.pl[id]?.length ? `<span class="materias">${M.pl[id].map(([k]) => `<span class="materia">${esc(M.nombres[k])}</span>`).join('')}</span>` : '');
  // En qué se basa una materia: [código, expresión, dónde está, día en que se leyó la sumilla]. «t» título, «s» sumilla; con «n», solo en el
  // nombre de una norma citada; «td», una palabra del título que está en el diccionario temático. Sin expresión es una inferencia y no se cita nada.
  function baseMateria([, t, donde = 't', dia]) {
    if (!t) return '<b>inferida</b> por parecido con otros proyectos o con términos de esa materia. Ninguna de las expresiones que buscamos aparece en el título ni en la sumilla disponible.';
    const donde1 = donde[0] === 's' ? 'la sumilla' : 'el título', cita = `«${esc(t.toLowerCase())}»`;
    if (donde === 'td') return `el título dice ${cita}, que un diccionario temático (EuroVoc o Wikidata) relaciona con esta materia; el resto del texto no lo contradice.`;
    return `${donde[1] === 'n' ? `${donde1} cita una norma con ${cita} en su nombre` : `${donde1} dice ${cita}`}${dia ? ` (leída el ${fecha(dia)})` : ''}.`;
  }
  function materiasFicha(M, id, c) {
    if (!M) return '';
    const xs = M.pl[id], a = ayuda(AYUDA_MATERIAS, 'Cómo se asignan las materias');
    if (!xs?.length) return `<p class="meta">${xs ? 'Sin materia: por el título y la sumilla no se puede asignar ninguna con suficiente seguridad.' : 'Materias: todavía sin asignar.'} ${a.b}</p>${a.c}`;
    return `<div class="materias"><b>${xs.length === 1 ? 'Materia' : 'Materias'}</b>${xs.map(([k, t]) => `<a class="materia${t ? '' : ' inferida'}" href="#/${c}/iniciativas/m/${k}">${esc(M.nombres[k])}</a>`).join('')}${a.b}</div>${a.c}
      <details class="materias-porque"><summary>${xs.length === 1 ? 'Asignada' : 'Asignadas'} por un programa a partir del título y la sumilla: ver en qué se basa${xs.length === 1 ? '' : ' cada una'}</summary>
        <ul>${xs.map((x) => `<li><b>${esc(M.nombres[x[0]])}</b>: ${baseMateria(x)}</li>`).join('')}</ul>
        <p class="meta">Pueden tener errores.</p></details>`;
  }
  // Para las estadísticas: { nombres, de: fila → códigos }. Las filas van en el orden de la lista de proyectos; si alguna no
  // coincide en estado y proponente (archivos de fechas distintas), null: mejor sin materias que con las de otro proyecto.
  const mismaLista = (x, lista) => x.filas.length === lista.length && x.filas.every((f, i) => x.estados[f[1]] === lista[i][3] && x.proponentes[f[2]] === lista[i][4]);
  function materiasEstadisticas(M, x, lista) {
    if (!M || !x || !mismaLista(x, lista)) return null;
    return { nombres: M.nombres, de: new Map(x.filas.map((f, i) => [f, (M.pl[lista[i][0]] || []).map((m) => m[0])])) };
  }
  // [/materias]

  // ---------- Proyectos de ley (SPLEY), todos los de la cámara ----------
  const SPLEY = { senado: 'https://wb2server.congreso.gob.pe/spley-portal/#/senado/expediente/consulta', diputados: 'https://wb2server.congreso.gob.pe/spley-portal/#/diputados/expediente/consulta' };
  const listas = {};
  // Proyectos del Congreso 2021-2026 que siguen en este periodo. fila[9]: quién los presentó entonces (1 si no se sabe). El portal
  // les pone otro proponente: casi siempre «PODER EJECUTIVO», porque la Presidencia los devolvió con observaciones.
  const autorOriginal = (p) => (p[9] === 1 ? '' : p[9]);
  const quienPropone = (p) => (p[9] ? `<b>Viene del periodo 2021-2026</b> · ${p[9] === 1 ? `en el portal, a nombre de «${esc(p[4])}»` : `proponente original: ${esc(p[9])}`}` : esc(p[4]));
  const firmanAhora = (p, n) => (p[6] ? ` · ${p[9] ? 'lo firman ahora: ' : ''}${esc(n ? corto(p[6], n) : p[6])}` : '');
  function avisoAnterior(a, p) {
    if (!a) return '';
    const antes = a.u ? `<a href="${esc(a.u)}">proyecto ${a.n} del Congreso anterior</a>` : 'un proyecto del Congreso anterior';
    const juntos = a.ac ? `, que se tramitó junto con ${a.ac === 1 ? 'otro proyecto' : `otros ${a.ac} proyectos`}` : '';
    const paso = a.obs ? `Se aprobó como ley y la Presidencia la devolvió con observaciones el ${fecha(a.obs)}. La Cámara de Diputados la registró como iniciativa nueva el ${fecha(p[2])}.`
      : `La Cámara de Diputados le dio otro número el ${fecha(p[2])}${a.pide ? `, a pedido de ${esc(a.pide)}, según el título` : ''}.`;
    return `<div class="aviso-anterior"><p><b>Viene del periodo 2021-2026.</b> ${a.q ? `Proponente original: <b>${esc(a.q)}</b>, el ${fecha(a.f)}. Era el ${antes}${juntos}.` : `Era el ${antes}.`} ${paso}</p>
      ${a.q && norm(a.p) === norm(p[4]) ? '' : `<p class="meta">En el portal figura a nombre de «${esc(p[4])}»${a.q ? '' : ', que puede no ser quien lo presentó'}.</p>`}</div>`;
  }
  // Dónde está hoy un proyecto: [etapa, lo que la precisa] (iniciativas.situacion en Python). El estado literal del portal, en la ficha.
  const dondeEsta = ([e, x], nombres) => `${nombres[e] || nombres.otro}${x ? `, ${x}` : ''}`;
  const celdaEtapa = ([e, x], nombres) => `${esc(nombres[e] || nombres.otro)}${x ? `<br><span class="meta">${esc(x)}</span>` : ''}`;
  const minuscula = (s) => s.slice(0, 1).toLowerCase() + s.slice(1);  // «En el Senado» → «en el Senado»
  const AYUDA_ETAPA = '<b>Etapa</b>: dónde está hoy cada proyecto. Agrupa los estados del portal, que a veces nombra lo mismo de dos maneras. Los que Diputados aprobó y envió siguen en el portal como «remitidos al Senado» aunque ya sean ley: aquí figura lo que pasó después, según su expediente del Senado. «Con autógrafa»: el texto final ya aprobado, que espera su promulgación o su publicación. «Publicado»: en el diario oficial El Peruano, como ley o como resolución legislativa.';
  // Comisiones de un proyecto, p[11]: [nombre, id si tiene página, cómo llegó, [[fecha, qué pasó en ella]]] (hitos.asignaciones en Python).
  const AYUDA_ENVIOS = '<b>Comisiones</b>: aquellas a las que se envió cada proyecto, según su expediente. El primer envío puede ir a una o a dos a la vez; en ese caso el portal no dice cuál es la principal. Después, la Junta de Portavoces puede sumar una segunda comisión o pasarlo a otra si la primera se inhibe, y el Pleno puede devolverlo o mandarlo a otra. Un proyecto con dos comisiones cuenta en las dos.';
  const enlaceComision = (c, n, id) => (id ? `<a href="#/${c}/comisiones/${id}">${esc(n)}</a>` : esc(n));
  // «Primer envío, 25 nov · Dictamen, 10 dic»
  const movimientos = (ms) => ms.map(([f, t]) => `${esc(t)}, ${fechaCorta(f)}`).join(' · ');
  const comisionesFila = (p) => (p[11].length ? `${p[11].length > 1 ? 'Comisiones' : 'Comisión'}: ${p[11].map(([n, , via]) => `${esc(n)}${via === 'inicio' ? '' : ' (envío posterior)'}`).join('; ')}` : '');
  const comisionesFicha = (c, xs) => (xs.length ? `<h3>${xs.length > 1 ? 'Comisiones' : 'Comisión'}</h3><ul class="lista">${xs.map(([n, id, , ms]) => `<li>${enlaceComision(c, n, id)}<br><span class="meta">${movimientos(ms)}</span></li>`).join('')}</ul>` : '');
  const cargarProyectos = async (c) => listas[c] || (listas[c] = await fetch(`datos/${c}-proyectos.json`, { cache: 'no-cache' }).then((r) => r.json()));
  async function contenidoProyectos(c, q0 = '', m0 = '') {
    const [d, L, M] = await Promise.all([cargar(c), cargarProyectos(c), cargarMaterias()]);
    const opciones = M ? opcionesMateria(M, L.proyectos.map((p) => p[0])) : [], a = ayuda(AYUDA_MATERIAS, 'Cómo se asignan las materias');
    const cuantos = {};
    for (const p of L.proyectos) cuantos[p[10][0]] = (cuantos[p[10][0]] || 0) + 1;
    const deCom = new Map();
    for (const p of L.proyectos) for (const [n] of p[11].length ? p[11] : [['']]) deCom.set(n, (deCom.get(n) || 0) + 1);
    const coms = [...deCom.keys()].filter(Boolean).sort((x, y) => x.localeCompare(y, 'es'));
    despues.push(() => {
      const q = document.getElementById('proy-q'), est = document.getElementById('proy-est'), mat = document.getElementById('proy-mat'), per = document.getElementById('proy-per'), com = document.getElementById('proy-com'), caja = document.getElementById('proy-lista'), nav = document.getElementById('proy-paginas');
      const pag = paginador(nav, 10);
      if (q0) q.value = q0;
      const pintar = () => {
        const t = norm(q.value.trim()), e = est.value, m = mat?.value || '', o = per?.value || '', k = com.value;
        const hall = L.proyectos.filter((p) => (!o || (o === '1') === !!p[9]) && (!e || p[10][0] === e) && (!k || (k === '-' ? !p[11].length : p[11].some((x) => x[0] === k))) && (!m || tieneMateria(M, p[0], m)) && (!t || norm(`${p[0]} ${p[1]} ${p[5]} ${p[6]} ${autorOriginal(p) || p[4]}`).includes(t)));
        caja.innerHTML = `<p class="meta">${hall.length} de ${L.proyectos.length} proyectos</p>
          <div class="tabla"><table><thead><tr><th class="n">N.º</th><th>Presentado</th><th>Título</th><th>Etapa</th><th>Votaciones</th></tr></thead><tbody>${hall.map((p) => `<tr><td class="n"><a href="${enlaceIni('pl', p[0])}">${p[1]}</a></td><td>${fecha(p[2])}</td><td><a href="${enlaceIni('pl', p[0])}">${esc(corto(legible(p[5]), 260))}</a>${materiasFila(M, p[0]) || '<br>'}<span class="meta">${p[8] ? '<b>Con texto sustitutorio</b> · ' : ''}${quienPropone(p)}${firmanAhora(p, 160)}${p[11].length ? `<br>${comisionesFila(p)}` : ''}</span></td><td>${celdaEtapa(p[10], L.etapas)}</td><td>${p[7].map((id) => d.porId[id]).filter(Boolean).map((x) => `<a href="#/${c}/v/${x.id}">${fecha(x.fecha).replace(/ de 20\d\d$/, '')}, ${x.hora}</a>`).join('<br>') || '<span class="meta">—</span>'}</td></tr>`).join('')}</tbody></table></div>`;
        pag.aplicar([...caja.querySelectorAll('tbody tr')], true);
      };
      q.addEventListener('input', pintar); est.addEventListener('change', pintar); mat?.addEventListener('change', pintar); per?.addEventListener('change', pintar); com.addEventListener('change', pintar); pintar();
    });
    const previos = L.proyectos.filter((p) => p[9]).length;
    return `${titulo('h2', `Lista <span class="meta">(${L.proyectos.length.toLocaleString(NUM)})</span>`,
      `<p>Proyectos del periodo 2026–2031 presentados en esta cámara, según el <a href="${SPLEY[c]}">sistema SPLEY</a>. Al abrir un proyecto se ven los hitos de su trámite.</p>
       <p><b>Título</b>: el de la propuesta original. «Con texto sustitutorio» avisa de que el dictamen o el Pleno lo cambiaron por otro: el contenido puede ser distinto.</p>
       <p>${AYUDA_ETAPA}</p>
       <p>${AYUDA_ENVIOS}</p>
       ${previos ? '<p><b>Vienen del periodo 2021-2026</b>: proyectos del Congreso anterior que la Cámara de Diputados sigue tramitando con otro número y otra fecha. La mayoría son leyes que la Presidencia devolvió con observaciones: el Reglamento del Congreso manda tramitarlas como iniciativas nuevas y el portal las pone a nombre del Poder Ejecutivo. Aquí figura quién presentó cada uno, según su expediente original.</p>' : ''}
       ${M ? '<p><b>Materias</b>: de qué trata cada proyecto, según su título. Las asigna un programa; el «?» junto al filtro explica cómo y cuánto acierta.</p>' : ''}
       <p><b>Votaciones</b>: las del Pleno cuyo asunto cita el número del proyecto.</p>`)}
      <p class="meta">Fuente: <a href="${SPLEY[c]}">sistema SPLEY</a> · lectura del ${leido(L.actualizado)}</p>
      <div class="filtros"><input type="search" id="proy-q" placeholder="Buscar por número, título, autor o proponente" aria-label="Buscar proyectos">
        <select id="proy-est" aria-label="Etapa"><option value="">Todas las etapas</option>${Object.keys(L.etapas).filter((e) => cuantos[e]).map((e) => `<option value="${e}">${esc(L.etapas[e])} (${cuantos[e].toLocaleString(NUM)})</option>`).join('')}</select>
        <select id="proy-com" aria-label="Comisión"><option value="">Todas las comisiones</option>${coms.map((n) => `<option value="${esc(n)}">${esc(n)} (${deCom.get(n).toLocaleString(NUM)})</option>`).join('')}${deCom.has('') ? `<option value="-">Sin comisión asignada (${deCom.get('').toLocaleString(NUM)})</option>` : ''}</select>
        ${previos ? `<select id="proy-per" aria-label="Periodo en que se presentó"><option value="">Nuevos y del periodo anterior</option><option value="0">Nuevos de este periodo (${(L.proyectos.length - previos).toLocaleString(NUM)})</option><option value="1">Vienen del periodo 2021-2026 (${previos.toLocaleString(NUM)})</option></select>` : ''}
        ${M ? `<select id="proy-mat" aria-label="Materia"><option value="">Todas las materias</option>${opciones.map(([k, t, n]) => `<option value="${k}"${k === m0 ? ' selected' : ''}>${esc(t)} (${n.toLocaleString(NUM)})</option>`).join('')}</select>` : ''}</div>
      ${M ? `<p class="meta">${AVISO_MATERIAS} ${a.b}</p>${a.c}` : ''}
      <div id="proy-lista"></div>
      <nav class="paginas" id="proy-paginas" aria-label="Páginas de proyectos"></nav>
      ${L.congreso?.length ? `${titulo('h2', `Presentados al Congreso en conjunto <span class="meta">(${L.congreso.length})</span>`, '<p>Los que tramitan las dos cámaras juntas, como el presupuesto. Tienen numeración propia y no entran en las cuentas de ninguna cámara.</p>')}
        <ul class="lista">${L.congreso.map((p) => `<li><a href="${enlaceIni('pl', p[0])}">Proyecto ${p[1]}: ${esc(corto(legible(p[5]), 200))}</a><br><span class="meta">${fecha(p[2])} · ${esc(p[4])} · ${esc(dondeEsta(p[10], L.etapas))}</span></li>`).join('')}</ul>` : ''}`;
  }

  async function contenidoFiscalizacion(c) {
    const [d, H, F] = await Promise.all([cargar(c), cargarHitos(), cargarFiscalizacion()]);
    const casos = F.casos(mociones, H.moc, c), u = paraFiscalizacion(c);
    despues.push(() => F.montar(document.getElementById('fis'), casos, u));
    return F.vista(casos, F.fuera(d.iniciativas?.mociones, mociones, c), u);
  }

  // Iniciativas: cada pestaña dice su contenido, cuántas cuenta y qué estadísticas lleva. Fiscalización no lleva: sus casos son
  // pocos y de mecanismos distintos, y una barra de porcentajes se leería como tasa de éxito.
  const PESTANAS_INI = {
    proyectos: { t: 'Proyectos de ley', ruta: '', estadisticas: 'proyectos', n: (x) => x?.proyectos?.filas.length || 0, contenido: contenidoProyectos },
    mociones: { t: 'Mociones', ruta: '/mociones', estadisticas: 'mociones', n: (x) => x?.mociones?.filas.length || 0, contenido: contenidoMociones },
    fiscalizacion: { t: 'Fiscalización', ruta: '/fiscalizacion', estadisticas: '', contenido: contenidoFiscalizacion,
      n: (x) => x?.mociones?.filas.filter((f) => x.mociones.mecanismo_tipo?.[f[0]]).length || 0 },
  };
  async function iniciativas(c, tab, extra) {
    if (tab === 'pl' || tab === 'moc') return iniciativa(c, tab, extra);
    const d = await cargar(c);
    const busq = tab === 'p' ? extra : '', materia = tab === 'm' ? extra : '';  // iniciativas/p/texto e iniciativas/m/materia: la lista ya filtrada
    const activa = Object.keys(PESTANAS_INI).includes(tab) ? tab : 'proyectos', P = PESTANAS_INI[activa];
    const enlace = ([k, x]) => `<a href="#/${c}/iniciativas${x.ruta}"${k === activa ? ' aria-current="page"' : ''}>${x.t} <span class="meta">${x.n(d.iniciativas).toLocaleString(NUM)}</span></a>`;
    const cuerpo = await P.contenido(c, busq, materia);
    const mat = activa === 'proyectos' ? materiasEstadisticas(await cargarMaterias(), d.iniciativas?.proyectos, (await cargarProyectos(c)).proyectos) : null;
    return `${migas(c, ['iniciativas', 'Proyectos y mociones'])}
      ${titulo('h1', `${CAMARAS[c]}: Proyectos de ley y mociones`, '<p>Lo que se presenta en la cámara: proyectos de ley del SPLEY y mociones de orden del día del portal del Congreso. Las estadísticas se calculan sobre el conjunto elegido. «Fiscalización» reúne, de esas mismas mociones, las que piden cuentas a una autoridad o una comisión investigadora.</p>')}
      <nav class="pestanas" aria-label="Proyectos de ley y mociones">${Object.entries(PESTANAS_INI).map(enlace).join('')}</nav>
      ${P.estadisticas ? `<details class="estadisticas-caja"><summary>Estadísticas</summary>${estadisticas(d, P.estadisticas, mat)}</details>` : ''}
      ${cuerpo}`;
  }

  // Estadísticas de mociones o proyectos: agrupar por una variable y, si se quiere, desglosar cada barra por otra
  // cualquiera de las mismas (barras apiladas), en cifras o en porcentaje de la barra.
  // d.iniciativas[clase].filas: [tipo, estado, (proponente,) autores como índices de d.parlamentarios].
  const AGRUPAR = [['clase', 'Clase'], ['tipo', 'Tipo'], ['etapa', 'Etapa'], ['comision', 'Comisión'], ['estado', 'Estado en el portal'], ['bancada', 'Bancada'], ['parl', 'Parlamentario proponente']];
  const PALETA = ['#1f2a68', '#d9a514', '#2e7d32', '#c62828', '#7a8cc8', '#9c27b0', '#5d4037', '#9e9e9e', '#26c6da', '#e07bb0'];
  // Con muchas categorías (24 materias, 121 autores), color para las más frecuentes y un gris para el resto; la tabla las da todas.
  const COLOR_RESTO = '#b8bcc8', PALETA_LIBRE = PALETA.filter((c) => c !== '#9e9e9e');
  const PALETA_PROPONENTES = ['#1f2a68', '#9c27b0', '#5d4037', '#26c6da', '#e07bb0'];  // los que no son bancada: lejos de los colores oficiales
  const PLURAL_RESTO = { materia: 'Las demás', comision: 'Las demás', bancada: 'Otros proponentes' };
  // Un proyecto puede tener varias de estas y cuenta en cada una.
  const VARIAS = { materia: ['varias materias', 'una'], comision: ['más de una comisión', 'una'], parl: ['varios autores', 'uno'] };
  // [cruce]
  // Categorías de más a menos frecuentes. `siempre`: las que no se pliegan nunca (las bancadas).
  function categorias(filas, a, max, resto, siempre = () => false) {
    const n = new Map();
    for (const f of filas) for (const c of new Set(a(f))) n.set(c, (n.get(c) || 0) + 1);
    const todas = [...n.keys()].sort((p, q) => n.get(q) - n.get(p) || p.localeCompare(q, 'es'));
    let sitio = max - todas.filter(siempre).length;
    const ver = new Set(todas.filter((c) => siempre(c) || sitio-- > 0)), fuera = todas.filter((c) => !ver.has(c));
    const alFinal = (c) => /^(Varias|Sin |Del periodo)/.test(c);
    const nombre = fuera.length === 1 ? fuera[0] : `${resto} (${fuera.length})`;
    return { todas, ver: [...ver].sort((p, q) => alFinal(p) - alFinal(q)), resto: fuera.length ? nombre : '', plegar: (c) => (ver.has(c) ? c : nombre) };
  }
  // Grupos con [nombre, iniciativas por categoría ya plegada, iniciativas, iniciativas por categoría sin plegar]. Una iniciativa con
  // dos materias cuenta en las dos, pero una sola vez en el total del grupo y una sola vez en «Las demás».
  function cruzar(filas, de, a, plegar) {
    const grupos = new Map(), total = {};
    for (const f of filas) {
      const cs = [...new Set(a(f))], pleg = new Set(cs.map(plegar)), ks = new Set(de(f));
      if (ks.size) for (const c of cs) total[c] = (total[c] || 0) + 1;
      for (const k of ks) {
        if (!grupos.has(k)) grupos.set(k, [k, {}, 0, {}]);
        const g = grupos.get(k);
        g[2] += 1;
        for (const c of pleg) g[1][c] = (g[1][c] || 0) + 1;
        for (const c of cs) g[3][c] = (g[3][c] || 0) + 1;
      }
    }
    return { lista: [...grupos.values()], total };
  }
  // El ancho de cada color de una barra: según su cantidad o, si se compara por miembro, según su cantidad entre los miembros de esa bancada.
  function repartir(g, cats, largo, entre = () => 1) {
    const suma = Object.keys(g).reduce((a, c) => a + g[c] / entre(c), 0);
    return cats.filter((c) => g[c]).map((c) => [c, (largo * g[c]) / entre(c) / suma]);
  }
  // Las filas de una barra o de uno de sus colores: las mismas que cuenta `cruzar`. `cat` null: la barra entera.
  const deBarra = (filas, de, k, a, plegar, cat = null) => filas.filter((f) => de(f).includes(k) && (cat === null || a(f).some((c) => plegar(c) === cat)));
  // [/cruce]
  // Cada fila de las estadísticas con su proyecto o moción, ya escrito. Van en el orden de las listas; si no casan (archivos de fechas
  // distintas), error: mejor sin lista que con la de otro.
  async function fichasEstadisticas(d, clase, deBancada) {
    const x = d.iniciativas[clase], c = d.c;
    if (clase === 'proyectos') {
      const L = await cargarProyectos(c);
      if (!mismaLista(x, L.proyectos)) throw new Error('listas de fechas distintas');
      return new Map(x.filas.map((f, i) => [f, () => {
        const p = L.proyectos[i];
        return `<a href="${enlaceIni('pl', p[0])}">Proyecto ${p[1]}: ${esc(corto(legible(p[5]), 220))}</a><br><span class="meta">${fecha(p[2])} · ${esc(dondeEsta(p[10], L.etapas))}<br>${p[9] ? quienPropone(p) : esc(deBancada(f))}${firmanAhora(p, 160)}</span>`;
      }]));
    }
    await cargarSaludos();
    const ms = Object.entries(mociones).filter(([, m]) => m.camara === c).sort((a, b) => (a[0] < b[0] ? 1 : -1));
    if (ms.length !== x.filas.length || x.filas.some((f, i) => x.tipos[f[0]] !== ms[i][1].tipo || x.estados[f[1]] !== ms[i][1].estado)) throw new Error('listas de fechas distintas');
    return new Map(x.filas.map((f, i) => [f, () => {
      const [id, m] = ms[i], mas = m.firmantes.length - 3;
      return `<a href="${enlaceIni('moc', id)}">Moción ${m.numero}: ${esc(corto(legible(m.sumilla), 220))}</a><br><span class="meta">${fecha(m.fecha)} · ${esc(legible(m.estado))}<br>${esc(m.tipo)}${m.firmantes.length ? ` · ${esc(deBancada(f))}: ${firmantesMocion(c, mas > 0 ? { ...m, firmantes: m.firmantes.slice(0, 3), adherentes: 0 } : m)}${mas > 0 ? ` y ${mas} más` : ''}` : ''}</span>`;
    }]));
  }
  const tasa = (v) => v.toLocaleString(NUM, { minimumFractionDigits: v < 1 ? 2 : 1, maximumFractionDigits: v < 1 ? 2 : 1 });
  let nEst = 0;
  // mat: las materias de cada fila (materiasEstadisticas), o null si no hay; añade «Materia» y los filtros por materia y bancada.
  function estadisticas(d, clase, mat = null) {
    const x = d.iniciativas?.[clase];
    if (!x || !x.filas.length) return '';
    const id = `est-${clase}-${++nEst}`, moc = clase === 'mociones';
    const saludo = new Set(x.tipos.map((t, k) => (/saludo/i.test(t) ? k : -1)).filter((k) => k >= 0));
    // En los proyectos la etapa va por fila (la de quien siguió en el Senado es la de allí); en las mociones la da el estado.
    const etapas = new Map(x.filas.map((f, i) => [f, x.etapas[x.etapa_fila ? x.etapa_fila[i] : x.etapa_estado[f[1]]]]));
    const comsDe = new Map(x.filas.map((f, i) => [f, (x.com_fila?.[i] || []).map((k) => x.comisiones[k])]));
    const val = {
      tipo: (f) => x.tipos[f[0]], clase: (f) => x.clases[x.clase_tipo[f[0]]],
      estado: (f) => legible(x.estados[f[1]]), etapa: (f) => etapas.get(f),
    };
    const orden = { clase: x.clases, etapa: x.etapas };
    const estado = { agr: 'clase', des: '', pct: false, miembro: false, ord: '', mat: '', ban: '', tabla: false };
    const MINIMO = 5;  // para ordenar por porcentaje: con menos iniciativas, un 100 % no dice nada
    const previos = new Map((x.ant || []).map(([k, quien]) => [x.filas[k], quien ? `Del periodo 2021-2026: ${quien}` : DEL_PERIODO_ANTERIOR]));
    const siglasDe = (f) => [...new Set(f[f.length - 1].map((i) => d.parlamentarios[i].bancada).filter(Boolean))];
    const miembros = {};
    for (const m of d.parlamentarios) if (m.bancada) miembros[nombreSigla(d, m.bancada)] = (miembros[nombreSigla(d, m.bancada)] || 0) + 1;
    // Por miembro, lo que presentan varias bancadas cuenta en cada una: si no, las que más comparten saldrían perdiendo.
    const bancadasDe = (f, color = {}) => (previos.has(f) ? [] : siglasDe(f).map((s) => { color[nombreSigla(d, s)] = d.color[s]; return nombreSigla(d, s); }));
    const deBancada = (f, color = {}) => {
      if (previos.has(f)) return previos.get(f);
      const bs = siglasDe(f);
      const k = bs.length === 1 ? nombreSigla(d, bs[0]) : bs.length > 1 ? 'Varias bancadas'
        : moc ? 'Sin autor identificado' : `Sin autor parlamentario: ${x.proponentes[f[2]]}`;
      if (bs.length === 1) color[k] = d.color[bs[0]];
      return k;
    };
    const porMiembro = () => estado.miembro && [estado.agr, estado.des].includes('bancada');
    // Claves de una fila según `por`: una (tipo, estado, bancada…) o varias (cada materia o cada autor).
    const claves = (f, por, color = {}, enlace = {}) => {
      if (val[por]) return [val[por](f)];
      if (por === 'bancada') return porMiembro() ? bancadasDe(f, color) : [deBancada(f, color)];
      if (por === 'materia') return mat.de.get(f).length ? mat.de.get(f).map((k) => mat.nombres[k]) : ['Sin materia asignada'];
      if (por === 'comision') return comsDe.get(f).length ? comsDe.get(f).map(([n, k]) => { if (k) enlace[n] = `#/${d.c}/comisiones/${k}`; return n; }) : ['Sin comisión asignada'];
      return f[f.length - 1].map((i) => {
        const m = d.parlamentarios[i];
        color[m.nombre] = d.color[m.bancada]; enlace[m.nombre] = `#/${d.c}/p/${m.id}`;
        return m.nombre;
      });
    };
    despues.push(() => {
      const caja = document.getElementById(id);
      if (!caja) return;
      const pintar = () => {
        const sin = moc && caja.querySelector('[data-sin-saludo]').checked;
        const elegidas = x.filas.filter((f) => !(sin && saludo.has(f[0])) && (!estado.mat || mat.de.get(f).includes(estado.mat)) && (!estado.ban || deBancada(f) === estado.ban));
        // Por miembro solo entra lo que presentó una bancada: el Ejecutivo o el periodo anterior no tienen miembros entre los que dividir.
        const cap = porMiembro(), filas = cap ? elegidas.filter((f) => bancadasDe(f).length) : elegidas;
        const des = estado.des, color = {}, enlace = {}, colorDes = {};
        // Quien no tiene autor parlamentario no se pierde al desglosar: va en su propia categoría.
        const sub = (f) => { const s = des ? claves(f, des, colorDes) : ['']; return s.length ? s : [moc ? 'Sin autor identificado' : 'Sin autor parlamentario']; };
        // Clase y etapa, en su orden. Las demás, por frecuencia en toda la cámara, para que al filtrar no cambien de color; los autores,
        // entre lo filtrado, porque los más frecuentes de la cámara pueden no estar en la bancada elegida.
        const K = des && !orden[des] ? categorias(des === 'parl' || (cap && des === 'bancada') ? filas : x.filas, sub, des === 'bancada' ? 10 : 9, PLURAL_RESTO[des] || 'Los demás', (c) => des === 'bancada' && c in colorDes)
          : { todas: orden[des] || [''], ver: orden[des] || [''], resto: '', plegar: (c) => c };
        const { lista: cruzada, total } = cruzar(filas, (f) => claves(f, estado.agr, color, enlace), sub, K.plegar);
        const cats = [...K.ver, ...(K.resto ? [K.resto] : [])];
        const libres = K.ver.filter((c) => !colorDes[c]), paleta = des === 'bancada' ? PALETA_PROPONENTES : PALETA_LIBRE;
        const colorCat = (c) => (orden[des] ? PALETA[cats.indexOf(c) % PALETA.length] : c === K.resto ? COLOR_RESTO : colorDes[c] || paleta[libres.indexOf(c) % paleta.length]);
        const enFrase = (c) => (['bancada', 'parl', 'comision'].includes(des) ? c : minuscula(c));
        let lista = cruzada;
        const sinGrupo = filas.filter((f) => !claves(f, estado.agr).length).length;
        const fijo = orden[estado.agr];
        // Criterios de orden: los de siempre y, con desglose, cantidad y porcentaje de cada categoría.
        const criterios = [...(fijo ? [['propio', 'Orden de la clasificación']] : []), ['total', 'Total, de mayor a menor'],
          ['total-asc', 'Total, de menor a mayor'], ['nombre', 'Nombre (A–Z)'],
          ...cats.filter(Boolean).flatMap((c, i) => [[`n:${i}`, `Cantidad de «${enFrase(c)}»`], [`p:${i}`, `Porcentaje de «${enFrase(c)}»`]])];
        if (!criterios.some(([k]) => k === estado.ord)) estado.ord = fijo ? 'propio' : 'total';
        const sel = caja.querySelector('[data-ord]');
        sel.innerHTML = criterios.map(([k, t]) => `<option value="${k}"${k === estado.ord ? ' selected' : ''}>${esc(t)}</option>`).join('');
        const [modo, ci] = estado.ord.split(':'), cat = ci !== undefined ? cats[+ci] : '';
        const nombre = (a, b) => a[0].localeCompare(b[0], 'es');
        // Entre cuántos se divide: los miembros de la bancada de la barra o los de la bancada del color.
        const entreGrupo = (k) => (cap && estado.agr === 'bancada' ? miembros[k] : 1), entreCat = (c) => (cap && des === 'bancada' ? miembros[c] : 1);
        const valor = (r) => r[2] / entreGrupo(r[0]), deCat = (r, c) => (r[1][c] || 0) / entreGrupo(r[0]) / entreCat(c);
        const porTotal = (a, b) => valor(b) - valor(a) || nombre(a, b);
        const cuota = (r) => (cap && des === 'bancada' ? (repartir(r[1], cats, 1, entreCat).find(([c]) => c === cat) || [0, 0])[1] : (r[1][cat] || 0) / r[2]);
        if (modo === 'p') lista = lista.filter((r) => r[2] >= MINIMO);
        lista.sort({
          propio: (a, b) => fijo.indexOf(a[0]) - fijo.indexOf(b[0]),
          total: porTotal, 'total-asc': (a, b) => valor(a) - valor(b) || nombre(a, b), nombre,
          n: (a, b) => deCat(b, cat) - deCat(a, cat) || porTotal(a, b),
          p: (a, b) => cuota(b) - cuota(a) || porTotal(a, b),
        }[modo]);
        const max = { parl: 20, materia: Infinity, comision: Infinity }[estado.agr] || 14, top = lista.slice(0, max), resto = lista.slice(max);
        // La cifra junto a la barra: la categoría por la que se ordena o, si no, la primera del desglose (por etapa, «En comisión», donde está
        // la mayoría). En los demás desgloses solo si se ordena por ella: ninguna bancada o materia se destaca sin que se pida.
        const destacada = cat || (orden[des] ? cats.find((k) => k === 'En comisión') || cats[0] : '');
        const tope = Math.max(...top.map(valor), cap && estado.agr === 'bancada' ? 0 : 1);
        const cosas = (n) => `${n.toLocaleString(NUM)} ${moc ? (n === 1 ? 'moción' : 'mociones') : n === 1 ? 'proyecto' : 'proyectos'}`;
        const barra = (r, i) => {
          const [k, g, n] = r;
          // El largo es el número de iniciativas (o cuántas por miembro); si una cuenta en varias categorías, los tramos se reparten ese largo.
          const segs = repartir(g, cats, estado.pct ? 100 : (100 * valor(r)) / tope, entreCat).map(([c, w]) => {
            const ms = cap ? miembros[des === 'bancada' ? c : k] : 0;
            const tip = `${des ? `${c}: ${g[c]} (${pct(g[c], n)})` : `${g[c]} de ${filas.length}`}${cap ? `; ${tasa(g[c] / ms)} por miembro (${ms})` : ''}`;
            return `<i data-cat="${cats.indexOf(c)}" style="width:${w.toFixed(2)}%;background:${des ? colorCat(c) : color[k] || 'var(--azul)'}" title="${esc(tip)}"></i>`;
          }).join('');
          const parte = cap && modo === 'n' ? tasa(deCat(r, destacada)) : cap && des === 'bancada' ? pct(cuota(r), 1) : pct(g[destacada] || 0, n);
          const primera = destacada ? ` <span class="meta">${parte} ${orden[des] ? esc(enFrase(destacada)) : `<span class="punto" style="background:${colorCat(destacada)}" title="${esc(destacada)}"></span>`}</span>` : '';
          return `<div class="fila-barra" data-barra="${i}">${enlace[k] ? `<a href="${enlace[k]}">${esc(k)}</a>` : `<span>${esc(k)}${cap && estado.agr === 'bancada' ? ` <span class="meta" title="Miembros">${miembros[k]}</span>` : ''}</span>`}<div class="barra ancha apilada">${segs}</div><b><button type="button" class="est-ver" aria-expanded="false" aria-label="${esc(`${k}: ver la lista (${cosas(n)})`)}">${cap && estado.agr === 'bancada' ? tasa(valor(r)) : n.toLocaleString(NUM)}</button>${primera}</b></div>`;
        };
        const notas = {
          clase: moc ? 'Clase: regla fija sobre el tipo del portal. «Declarativas»: saludos y pedidos de interés nacional; «Control político»: interpelación, invitación, censura o vacancia; «Comisiones»: especiales o de investigación.'
            : 'Clase: agrupa el tipo de cada proyecto, deducido del título. «Declarativos»: solo los simbólicos, que declaran algo de interés o necesidad pública, instituyen un día o reconocen una fecha, un legado o un benemérito. No lo son, aunque digan «declara» o «reconoce»: declarar en emergencia o en reorganización (abre un régimen de excepción) ni reconocer un derecho, un pago o una condición (crean obligaciones); van en «Crean, regulan o autorizan». Una reforma constitucional va siempre en «Modifican o derogan normas».',
          tipo: moc ? 'Tipo que da el portal de mociones.' : `Tipo indicativo, deducido del título con reglas fijas (${esc(x.regla_tipo || '')}).`,
          etapa: moc ? 'Etapa: agrupa el estado del portal («Tramitada o leída»: el destino habitual de los saludos).' : AYUDA_ETAPA.replace(/<\/?b>/g, ''),
          estado: moc ? 'Estado actual en el portal de mociones.' : 'Estado que da el portal (SPLEY), con sus palabras. A veces nombra lo mismo de dos maneras, y no dice qué pasó después en el Senado: para eso, «Etapa».',
          bancada: cap ? `Bancada actual (la de la última acta) ${moc ? 'de los autores' : 'del autor principal'}. Lo que presentan varias bancadas cuenta en cada una.` : `Bancada actual (la de la última acta) ${moc ? 'de los autores' : 'del autor principal'}; si son de varias bancadas, «Varias bancadas».${moc ? '' : ` Sin autor parlamentario: el proponente que da el SPLEY.${previos.size ? ` «Del periodo 2021-2026»: los que Diputados sigue tramitando con otro número, por quien los presentó entonces.` : ''}`} Cada ${moc ? 'moción' : 'proyecto'} cuenta una vez.`,
          materia: AYUDA_MATERIAS.replace(/^<p>|<\/p>$/g, ''),
          comision: `${AYUDA_ENVIOS.replace(/<\/?b>/g, '')} «Sin comisión asignada»: los que esperan ese paso y los que terminaron sin él, como los archivados de plano.`,
          parl: `${moc ? 'Autores de cada moción (los marcados «(P)» en el portal): una moción con varios autores cuenta para cada uno.' : 'Autor principal según el SPLEY.'}`,
        };
        const leyenda = des ? `<ul class="leyenda">${cats.filter((c) => lista.some((r) => r[1][c])).map((c) => `<li><span class="punto" style="background:${colorCat(c)}"></span>${esc(c)}${cap && des === 'bancada' ? ` <span class="meta">${miembros[c]}</span>` : ''}</li>`).join('')}</ul>` : '';
        // A la vista, la cifra; lo que explica cómo se cuenta, en el «?» de al lado.
        const explica = ayuda([`<p>${notas[estado.agr]}${estado.agr === 'parl' ? ' Las barras muestran los 20 primeros según el orden elegido.' : ''}</p>`, des ? `<p><b>Colores</b>: ${notas[des].replace(/^(Clase|Etapa|Comisiones): /, '')}</p>` : '',
          K.resto ? `<p>Llevan color ${des === 'bancada' ? 'las bancadas y los proponentes más frecuentes' : 'las categorías más frecuentes'}; el resto va junto, en gris. «Ver la tabla completa» las da una por una.</p>` : '',
          VARIAS[des] ? `<p>${moc ? 'Una moción' : 'Un proyecto'} puede tener ${VARIAS[des][0]} y cuenta en cada ${VARIAS[des][1]}: los porcentajes pueden sumar más de 100 %. El largo de la barra es el número de ${moc ? 'mociones' : 'proyectos'}, y los colores se lo reparten.</p>`
            : estado.pct ? '<p>En porcentaje, cada barra suma 100 %.</p>' : '',
          modo === 'p' ? `<p>Al ordenar por porcentaje solo entran quienes tienen al menos ${MINIMO} ${moc ? 'mociones' : 'proyectos'}: con menos, un 100 % no dice nada.</p>` : '',
          cap ? `<p><b>Por miembro</b>: ${moc ? 'mociones' : 'proyectos'} entre los miembros que tiene hoy la bancada: el número junto a cada nombre. ${des === 'bancada' ? 'Los colores se reparten la barra como si todas las bancadas tuvieran el mismo tamaño; su largo sigue siendo el total. ' : ''}En las bancadas pequeñas, una sola persona cambia mucho la cifra. No mide el trabajo ni la calidad de lo presentado.</p>` : '',
          moc && sin ? '<p>Sin las de saludo.</p>' : ''].join(''), 'Cómo se cuenta');
        caja.querySelector('.est-cuerpo').innerHTML = `<p class="meta est-cifra">${filas.length.toLocaleString(NUM)} ${estado.mat || estado.ban ? `de ${x.filas.length.toLocaleString(NUM)} ` : ''}${moc ? 'mociones' : 'proyectos'}${moc && sin ? ' (sin las de saludo)' : ''}${cap && !estado.ban ? ` · ${tasa(filas.length / Object.values(miembros).reduce((a, b) => a + b, 0))} por miembro en toda la cámara` : ''} ${explica.b}</p>${explica.c}${[estado.agr, des].includes('materia') || estado.mat ? `<p class="meta">${AVISO_MATERIAS}</p>` : ''}
          ${leyenda}<p class="meta">Pulsa ${des ? 'un color, o el número de la barra,' : 'una barra'} para ver la lista.</p><div class="est-dos"><div class="barras">${top.map(barra).join('')}
          ${resto.length ? `<p class="meta">Y ${resto.length} más (${resto.reduce((a, r) => a + r[2], 0)}).</p>` : ''}${cap && elegidas.length > filas.length ? `<p class="meta">Fuera de esta cuenta: ${(elegidas.length - filas.length).toLocaleString(NUM)} ${moc ? 'sin autor identificado' : 'que no presentó una bancada actual (el Ejecutivo, otras instituciones o el periodo 2021-2026)'}.</p>` : ''}${sinGrupo ? `<p class="meta">No aparecen aquí ${sinGrupo.toLocaleString(NUM)} ${moc ? 'sin autor identificado' : 'sin autor parlamentario'}.</p>` : ''}</div><div class="est-lado"></div></div>
          ${des ? `<details class="est-tabla"${estado.tabla ? ' open' : ''}><summary>Ver la tabla completa</summary><div></div></details>` : ''}`;
        // La lista de una barra se abre a la derecha o, si no cabe, debajo de ella, con todos sus colores para elegir: los tramos finos no se aciertan con el dedo.
        const barras = caja.querySelector('.barras'), lado = caja.querySelector('.est-lado');
        const cerrar = () => { caja.querySelector('.est-lista')?.remove(); barras.querySelector('.activa')?.classList.remove('activa'); barras.querySelector('[aria-expanded="true"]')?.setAttribute('aria-expanded', 'false'); };
        const abrir = (i, cat) => {
          cerrar();
          const r = top[i], linea = barras.querySelector(`[data-barra="${i}"]`), boton = linea.querySelector('.est-ver'), panel = document.createElement('section');
          const suyas = (c) => deBarra(filas, (f) => claves(f, estado.agr), r[0], sub, K.plegar, c);
          const filtros = [estado.mat && mat.nombres[estado.mat], estado.ban, moc && sin && 'sin las de saludo'].filter((t) => t && t !== r[0]);
          panel.className = 'est-lista';
          panel.setAttribute('aria-label', `Lista: ${r[0]}`);
          panel.tabIndex = -1;
          panel.innerHTML = `<button class="micro__x" type="button" aria-label="Cerrar la lista" title="Cerrar la lista">×</button>
            <p><b>${esc(r[0])}</b>${filtros.length ? ` <span class="meta">${esc(filtros.join(' · '))}</span>` : ''}</p>
            ${des ? `<label class="meta">Ver <select>${[null, ...cats.filter((c) => r[1][c])].map((c) => `<option value="${c === null ? '' : cats.indexOf(c)}"${c === cat ? ' selected' : ''}>${esc(c === null ? 'Todo' : c)} (${(c === null ? r[2] : r[1][c]).toLocaleString(NUM)})</option>`).join('')}</select></label>` : ''}
            <ul class="lista" aria-live="polite"><li class="meta">Cargando…</li></ul><nav class="paginas" aria-label="Páginas de la lista" hidden></nav>`;
          if (getComputedStyle(lado).display === 'none') linea.after(panel);
          else { lado.append(panel); panel.style.marginTop = `${linea.offsetTop - barras.offsetTop}px`; }  // a la altura de su barra
          linea.classList.add('activa');
          boton.setAttribute('aria-expanded', 'true');
          const nav = panel.querySelector('nav'), ul = panel.querySelector('ul'), pag = paginador(nav, 5);
          const pintarLista = (fichas, c) => {
            const xs = suyas(c);
            ul.innerHTML = xs.map((f) => `<li>${fichas.get(f)()}</li>`).join('');
            nav.hidden = xs.length <= 5;
            pag.aplicar([...ul.children], true);
          };
          panel.querySelector('.micro__x').addEventListener('click', () => { cerrar(); boton.focus(); });
          fichasEstadisticas(d, clase, (f) => deBancada(f)).then((fichas) => {
            if (!panel.isConnected) return;
            const s = panel.querySelector('select'), elegida = () => (s?.value ? cats[+s.value] : null);
            pintarLista(fichas, elegida());
            s?.addEventListener('change', () => pintarLista(fichas, elegida()));
          }).catch(() => { ul.innerHTML = '<li class="meta">No se pudo cargar la lista. Recarga la página e inténtalo de nuevo.</li>'; });
        };
        barras.addEventListener('click', (ev) => {
          const linea = ev.target.closest('.fila-barra');
          if (!linea || ev.target.closest('a')) return;
          // El color se busca por la posición horizontal: vale pulsar un poco por encima o por debajo de una barra tan fina.
          const tramo = ev.target.closest('button') ? null : [...linea.querySelectorAll('[data-cat]')].find((t) => { const q = t.getBoundingClientRect(); return ev.clientX >= q.left && ev.clientX <= q.right + 1; });
          const cat = des && tramo ? cats[+tramo.dataset.cat] : null, clave = `${linea.dataset.barra}|${cat}`;
          const abierta = linea.querySelector('[aria-expanded="true"]') && barras.dataset.abierta === clave;
          if (abierta) cerrar(); else abrir(+linea.dataset.barra, cat);
          if (!ev.detail) caja.querySelector('.est-lista')?.focus();  // con el teclado, a la lista, que no va justo después
          barras.dataset.abierta = clave;
        });
        // La tabla completa: todos los grupos y todas las categorías, sin plegar. En filas, lo que tenga más elementos.
        const det = caja.querySelector('.est-tabla');
        const tabla = () => {
          const cs = K.todas.filter((c) => total[c]), porCat = cs.length > lista.length, cifra = (v, entre) => (v && cap && entre ? tasa(v / entre) : v.toLocaleString(NUM));
          const celda = (r, c) => cifra(r[3][c] || 0, miembros[des === 'bancada' ? c : r[0]]);
          const filasT = porCat ? cs.map((c) => [c, cifra(total[c], des === 'bancada' && miembros[c]), lista.map((r) => celda(r, c))])
            : lista.map((r) => [r[0], cifra(r[2], estado.agr === 'bancada' && miembros[r[0]]), cs.map((c) => celda(r, c))]);
          const enNumero = cap && (porCat ? des : estado.agr) !== 'bancada';  // las filas no son bancadas: su total no se puede dividir
          const nombreDe = (k) => variables.find(([a]) => a === k)[1];
          det.lastElementChild.innerHTML = `${cap ? `<p class="meta">Cifras por miembro${enNumero ? `, salvo el total, que es el número de ${moc ? 'mociones' : 'proyectos'}` : ''}.</p>` : ''}<div class="tabla"><table><thead><tr><th>${nombreDe(porCat ? des : estado.agr)}</th><th class="n">Total</th>${(porCat ? lista.map((r) => r[0]) : cs).map((c) => `<th class="n">${esc(c)}</th>`).join('')}</tr></thead>
            <tbody>${filasT.map(([k, n, xs]) => `<tr><th scope="row">${esc(k)}</th><td class="n"><b>${n}</b></td>${xs.map((v) => `<td class="n">${v === '0' ? '<span class="meta">0</span>' : v}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`;
        };
        det?.addEventListener('toggle', () => { estado.tabla = det.open; if (det.open && !det.lastElementChild.innerHTML) tabla(); });
        caja.querySelectorAll('[data-agr]').forEach((b) => b.setAttribute('aria-pressed', b.dataset.agr === estado.agr));
        caja.querySelectorAll('[data-des]').forEach((b) => {
          b.setAttribute('aria-pressed', b.dataset.des === estado.des);
          b.disabled = b.dataset.des === estado.agr;  // desglosar por lo mismo que agrupa no dice nada
        });
        // El interruptor va dentro de «Bancada», en la fila donde esté elegida.
        caja.querySelectorAll('[data-miembro]').forEach((b) => { b.hidden = estado[b.dataset.miembro] !== 'bancada'; b.setAttribute('aria-checked', estado.miembro); });
        caja.querySelectorAll('[data-pct]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.pct === '1') === String(estado.pct)));
      };
      // «Cantidad de…» y «Porcentaje de…» son de un desglose concreto: con otro, se vuelve al orden de partida.
      const cambiar = (cosas) => { Object.assign(estado, cosas); if (/^[np]:/.test(estado.ord)) estado.ord = ''; pintar(); };
      caja.querySelectorAll('[data-agr]').forEach((b) => b.addEventListener('click', () => {
        if (estado.des === b.dataset.agr) estado.des = estado.agr;  // agrupar por lo que desglosaba: se intercambian
        cambiar({ agr: b.dataset.agr });
      }));
      caja.querySelectorAll('[data-des]').forEach((b) => b.addEventListener('click', () => cambiar({ des: b.dataset.des })));
      caja.querySelectorAll('[data-pct]').forEach((b) => b.addEventListener('click', () => { estado.pct = b.dataset.pct === '1'; pintar(); }));
      // Al desglosar por bancada cambian las categorías, y con ellas los órdenes por una de ellas.
      caja.querySelectorAll('[data-miembro]').forEach((b) => b.addEventListener('click', () => {
        estado.miembro = !estado.miembro;
        if (estado.des === 'bancada') cambiar({}); else pintar();
      }));
      caja.querySelector('[data-sin-saludo]')?.addEventListener('change', pintar);
      caja.querySelector('[data-ord]').addEventListener('change', (ev) => { estado.ord = ev.target.value; pintar(); });
      ['mat', 'ban'].forEach((k) => caja.querySelector(`[data-${k}]`)?.addEventListener('change', (ev) => { estado[k] = ev.target.value; pintar(); }));
      pintar();
    });
    const grupo = (attr, ops, etq) => `<div class="botones" role="group" aria-label="${etq}">${ops.map(([k, t]) => `<button type="button" data-${attr}="${k}">${t}</button>${k === 'bancada' ? `<button type="button" class="por-miembro" role="switch" data-miembro="${attr}" aria-checked="false" hidden>por miembro</button>` : ''}`).join('')}</div>`;
    const lista = (attr, etq, todas, ops) => `<label class="meta">${etq} <select data-${attr}><option value="">${todas}</option>${ops.map(([k, t]) => `<option value="${esc(k)}">${esc(t)}</option>`).join('')}</select></label>`;
    const az = (a, b) => a.localeCompare(b, 'es');
    // Bancadas por nombre y, al final, «Varias bancadas» y los proponentes que no son parlamentarios.
    const bancadas = mat ? [...new Set(x.filas.map((f) => deBancada(f)))].sort((a, b) => /^(Varias|Sin autor|Vienen|Del periodo)/.test(a) - /^(Varias|Sin autor|Vienen|Del periodo)/.test(b) || az(a, b)) : [];
    const variables = AGRUPAR.filter(([k]) => k !== 'comision' || x.com_fila);  // las mociones no van a comisión
    if (mat) variables.splice(1, 0, ['materia', 'Materia']);
    return `<div class="estadisticas" id="${id}">
      <div class="botones-fila"><span class="meta">Agrupar por</span>${grupo('agr', variables, 'Agrupar por')}</div>
      <div class="botones-fila"><span class="meta">Desglosar por</span>${grupo('des', [['', 'Nada'], ...variables], 'Desglosar por')}${grupo('pct', [['0', 'Cifras'], ['1', 'Porcentaje']], 'Mostrar')}
      ${moc && saludo.size ? '<label class="meta"><input type="checkbox" data-sin-saludo> Sin las de saludo</label>' : ''}</div>
      <div class="botones-fila">${mat ? `${lista('mat', 'Solo la materia', 'Todas', Object.entries(mat.nombres).sort((a, b) => az(a[1], b[1])))}${lista('ban', 'Solo la bancada', 'Todas', bancadas.map((b) => [b, b]))}` : ''}<label class="meta">Ordenar por <select data-ord aria-label="Ordenar las barras"></select></label></div><div class="est-cuerpo"></div></div>`;
  }
  function seccionGraficosVotacion(d, e, modo) {
    const h = hemicicloPartes(d, e, modo);
    const w = (d.alianzas || []).find((x) => x.id === 'todo');
    const wn = w?.metodos?.wnominate?.['2'];
    const cut = wn?.cortes?.[e.id];
    const porBancada = modo === 'bancada';
    const ayuda = `<p>El hemiciclo muestra los escaños con registro en la votación. Las coordenadas W-NOMINATE son los puntos ideales de los parlamentarios, estimados con todas las votaciones informativas del periodo; la recta de esta votación separa el lado predicho Sí (verde) del lado predicho No (rojo). Solo se ajusta con votos Sí y No; las abstenciones y ausencias quedan fuera del ajuste y no se les asigna un lado. Los colores siguen el selector «Colorear por»: voto o bancada.</p>`;
    if (!wn?.cortes || !cut) {
      return `<section class="voto-graficos-sec" aria-labelledby="voto-graficos-titulo">
        ${titulo('h2', 'Hemiciclo y coordenadas W-NOMINATE', ayuda, ' id="voto-graficos-titulo"')}
        <div class="voto-graficos">
          <div class="voto-grafico"><h3 class="voto-grafico__titulo">Hemiciclo</h3><div class="voto-grafico__hemi">${h.svg}</div></div>
          <div class="voto-grafico"><h3 class="voto-grafico__titulo">Coordenadas W-NOMINATE</h3><p class="meta">Esta votación no tiene recta W-NOMINATE: el ajuste solo usa votaciones con votos Sí y No, y aquí no hubo ambas posiciones.</p></div>
        </div>
        <div class="voto-leyendas">
          <div class="voto-leyenda"><span class="voto-leyenda__titulo">Leyenda</span>${h.leyenda}</div>
        </div>
      </section>`;
    }
    const v = { ux: cut[0], uy: cut[1], c: cut[2] };
    const p = pmLinea(cut);
    const nota = porBancada
      ? `Colores por bancada; los puntos atenuados corresponden a quienes no votaron.${wn.puntos.length < d.parlamentarios.length ? ` Las coordenadas W-NOMINATE incluyen ${wn.puntos.length} de los ${d.parlamentarios.length} parlamentarios.` : ''}`
      : 'En W-NOMINATE, los puntos fuera de Sí, No y Abstención se muestran en gris.';
    return `<section class="voto-graficos-sec" aria-labelledby="voto-graficos-titulo">
      ${titulo('h2', 'Hemiciclo y coordenadas W-NOMINATE', ayuda, ' id="voto-graficos-titulo"')}
      <div class="voto-graficos">
        <div class="voto-grafico"><h3 class="voto-grafico__titulo">Hemiciclo</h3><div class="voto-grafico__hemi">${h.svg}</div></div>
        <div class="voto-grafico"><h3 class="voto-grafico__titulo">Coordenadas W-NOMINATE</h3><div class="pm-wnom wnom-ficha">${pmSvgWnominate(d, wn, e, v, porBancada)}</div></div>
      </div>
      <div class="voto-leyendas">
        <div class="voto-leyenda"><span class="voto-leyenda__titulo">Leyenda</span>${h.leyenda}<p class="meta">${nota}</p><p class="meta">Recta de la votación: x·cos θ + y·sin θ = p, con θ = ${p.theta.toFixed(1).replace('.', ',')}° y p = ${p.p.toFixed(3).replace('.', ',')}.</p></div>
      </div>
    </section>`;
  }

  async function evento(c, id, modo) {
    const [d, debIdx] = await Promise.all([cargar(c), cargarIndiceDebates()]);
    const e = d.porId[id];
    if (!e) return noHay();
    const vot = e.tipo === 'votacion';
    modo = modo || 'voto';
    const mapaDeb = vot && debIdx && debIdx.votos ? debIdx.votos[e.id] : null;
    const proys = e.proyectos.map((p) => proyectos[p]
      ? `<li><b><a href="${enlaceIni('pl', p)}">${esc(p)}</a></b>: ${esc(corto(proyectos[p].titulo, 260))}<br><span class="meta">${proyectos[p].ant ? `Viene del periodo 2021-2026${proyectos[p].ant.q ? `; proponente original: ${esc(proyectos[p].ant.q)}` : ''}; con este número desde el ${fecha(proyectos[p].fecha)}` : `Presentado el ${fecha(proyectos[p].fecha)} por ${esc(proyectos[p].proponente)}`} · ${esc(dondeEsta(proyectos[p].sit, d.iniciativas.proyectos.etapas_nombre))}</span></li>` : '').join('');
    if (vot) despues.push(ponerBarras);
    if (mapaDeb) despues.push(async () => {
      const caja = document.getElementById('evento-debate');
      if (!caja) return;
      try {
        caja.innerHTML = await debatePrevioHtml(d, mapaDeb.archivo, mapaDeb.votacion_id);
        if (!caja.isConnected) return;
        activarIntervenciones(caja);
      } catch (err) {
        caja.innerHTML = `<p class="meta">No se pudo cargar el debate previo: ${esc(err.message)}</p>`;
      }
    });
    return `${ruta([['#/', 'Inicio'], [`#/${c}`, CAMARAS[c]], [`#/${c}/votaciones`, 'Sesiones y Debates'], [`#/${c}/sesion/${e.fecha}`, fecha(e.fecha)], [null, vot ? 'Votación' : 'Asistencia']])}
      <h1${vot ? ' class="asunto"' : ''}>${vot ? esc(legible(e.asunto, e.presidente) || 'Votación') : 'Llamado de asistencia'}</h1>
      ${e.tipo === 'votacion' ? `<p class="resultado-global">${resultado(e)}</p>${resultadoOficial(e)}` : ''}
      <p class="meta">${fecha(e.fecha)}, ${e.hora}${e.presidente ? ` · Preside: ${esc(e.presidente)}` : ''} · Fuente: <a href="${esc(pdf(e))}">acta ${e.version}, página ${e.pagina}</a>${e.estado === 'revisar' ? ' · <span class="etq aviso">por revisar: no cuadra con los totales impresos</span>' : ''}${e.estado === 'conciliado' ? ` · <span class="etq">conciliado</span> los totales generales impresos no cuadran con las filas; prevalecen las filas porque están completas y ${e.criterio === 'filas_y_rectificacion_explicita' ? 'coinciden con la rectificación impresa' : 'coinciden con el desglose impreso por bancada'}` : ''}${e.const ? ` · <span class="etq">${e.const.length} constancia${e.const.length > 1 ? 's' : ''}</span>` : ''}${e.clase ? ` · ${CLASE[e.clase] || e.clase}: no cuenta en los indicadores de asistencia` : ''}</p>
      ${vot ? tramiteVotacion(e) : ''}
      <div class="botones" role="group" aria-label="Colorear por"><button data-modo="voto" aria-pressed="${modo === 'voto'}">${vot ? 'Por voto' : 'Por asistencia'}</button><button data-modo="bancada" aria-pressed="${modo === 'bancada'}">Por bancada</button></div>
      ${vot ? seccionGraficosVotacion(d, e, modo) : hemiciclo(d, e, modo)}
      ${constancias(d, e)}
      ${tablaBancadas(d, e)}
      ${proys ? `<h2>Proyectos de ley</h2><ul class="lista">${proys}</ul>` : ''}
      ${mocionesVotacion(c, e)}
      ${mapaDeb ? `<details class="debate-evento"><summary><h2 id="debate-evento-titulo">Debate previo</h2></summary><div class="debate-previo" id="evento-debate"><p class="meta">Cargando el debate previo…</p></div></details>` : ''}`;
  }

  // Tramos de composición: actas seguidas con la misma bancada impresa para cada escaño.
  function tramosComposicion(d) {
    const out = [];
    for (const e of d.eventos) {
      const t = out[out.length - 1];
      if (t && t.e.b === e.b) { t.hasta = e.fecha; t.fechas.add(e.fecha); continue; }
      out.push({ e, desde: e.fecha, hasta: e.fecha, fechas: new Set([e.fecha]) });
    }
    return out;
  }
  const rango = (t) => (t.desde === t.hasta ? `el ${fecha(t.desde)}` : `del ${fecha(t.desde)} al ${fecha(t.hasta)}`);

  async function composicion(c, n) {
    const d = await cargar(c);
    const tramos = tramosComposicion(d);
    const k = n !== undefined && tramos[+n] ? +n : tramos.length - 1;
    const t = tramos[k], antes = tramos[k - 1];
    const cambios = antes ? d.parlamentarios.map((m, i) => [m, d.sigla(antes.e, i), d.sigla(t.e, i)]).filter(([, x, y]) => x && y && x !== y) : [];
    const lista = tramos.map((x, j) => `<li>${j === k ? '<b>' : `<a href="#/${c}/composicion/${j}">`}${rango(x)[0].toUpperCase() + rango(x).slice(1)}${j === k ? '</b>' : '</a>'} <span class="meta">· ${x.fechas.size} ${x.fechas.size === 1 ? 'día con actas' : 'días con actas'}${j === tramos.length - 1 ? ' · composición actual' : ''}</span></li>`).join('');
    return `${migas(c, ['parlamentarios', 'Parlamentarios'], 'Composición')}
      <h1>${CAMARAS[c]}: Composición</h1>
      <h2>Composición por tramos</h2>
      <p>Bancada de cada parlamentario según la sigla impresa en las actas. Cada tramo reúne las sesiones con la misma composición; uno nuevo empieza cuando alguien cambia de bancada.</p>
      <ol class="lista tramos">${lista}</ol>
      <h3>${rango(t)[0].toUpperCase() + rango(t).slice(1)}</h3>
      ${hemiciclo(d, t.e, 'bancada')}
      ${antes ? `<h3>Qué cambió respecto del tramo anterior</h3><ul class="lista">${cambios.map(([m, x, y]) => `<li><a href="#/${c}/p/${m.id}">${esc(m.nombre)}</a>: de ${x} a ${y}</li>`).join('')}</ul>` : ''}
      <p class="meta"><a href="#/${c}/parlamentarios">Ver la tabla de parlamentarios y bancadas</a> · <a href="#/${c}/analisis">Coordenadas parlamentarias</a>.</p>`;
  }

  async function vistaTodos(c, d) {
    const filas = d.parlamentarios.slice().sort((a, b) => a.nombre.localeCompare(b.nombre)).map((m) => {
      const a = m.asis.n ? m.asis.p / m.asis.n : 0;
      const k = [m.nombre, m.bancada, m.distrito, m.asis.n ? a : -1, m.compar ? m.coinc / m.compar : -1];
      return `<tr data-q="${esc(norm(m.nombre + ' ' + m.bancada + ' ' + m.distrito))}" data-k="${esc(JSON.stringify(k))}"><td><a href="#/${c}/p/${m.id}">${esc(m.nombre)}</a></td><td>${m.bancada}</td><td>${esc(m.distrito)}</td>
        <td class="n">${frac(m.asis.p, m.asis.n, 'llamados de asistencia')}</td><td><div class="barra"><i style="width:${Math.round(a * 100)}%"></i></div></td><td class="n">${frac(m.coinc, m.compar, 'votaciones con mayoría definida en su bancada')}</td></tr>`;
    }).join('');
    return `${migas(c, ['parlamentarios', 'Parlamentarios'])}
      ${titulo('h1', `${CAMARAS[c]}: Parlamentarios`, '<p><b>Asistencia</b>: presentes sobre los llamados de asistencia en que figura (las licencias cuentan como no presentes; las constancias de asistencia del acta cuentan como presente; no cuentan la Junta Preparatoria ni la sesión de instalación).</p><p><b>Coincidencia</b>: votaciones en que votó como la mayoría del resto de su bancada, sobre las que votó Sí, No o Abstención. Cuentan los votos consolidados: el registro electrónico más las constancias nominales de voto del acta o del reporte.</p><p>Pulsa el título de una columna para ordenar por ella; otra vez, para invertir el orden. Quien no tiene datos va al final.</p>')}
      <div class="filtros"><input type="search" id="filtro-p" placeholder="Filtrar por nombre, bancada o región" aria-label="Filtrar parlamentarios"></div>
      <div class="tabla"><table id="tabla-p" class="ordenable"><thead><tr>${[['Nombre', 0, ''], ['Bancada', 1, ''], ['Distrito electoral', 2, ''], ['Asistencia', 3, 'n', 2], ['Coincidencia con su bancada', 4, 'n']].map(([t, k, cl, span]) => `<th class="${cl}"${span ? ` colspan="${span}"` : ''}${k ? '' : ' aria-sort="ascending"'}><button type="button" class="orden" data-orden="${k}"${cl ? ' data-num' : ''}>${t}<span aria-hidden="true"></span></button></th>`).join('')}</tr></thead><tbody>${filas}</tbody></table></div>`;
  }

  // ---------- Comisiones ----------

  const datosComisiones = {};
  const cargarComisiones = (c) => (datosComisiones[c] = datosComisiones[c] || fetch(`datos/${c}-comisiones.json`, { cache: 'no-cache' })
    .then((r) => { if (!r.ok) throw new Error('todavía no hay datos de comisiones'); return r.json(); }));
  const hoyLima = () => new Date().toLocaleDateString('en-CA', { timeZone: 'America/Lima' });
  const MARCA = { A: 'asistió', L: 'licencia', J: 'inasistencia justificada', I: 'inasistencia injustificada', S: 'sin marca' };

  function estadoSesion(s) {
    const docs = !!(s.asis || s.acta || s.trans);
    const programada = !docs && (s.f > hoyLima() || s.e === 'Convocada');
    const etqs = [];
    if (programada && !s.nv) etqs.push(`<span class="etq">${s.f > hoyLima() ? 'programada' : 'convocada'}</span>`);
    else if (!docs && !s.nv) etqs.push('<span class="etq">estado desconocido · sin documentos publicados</span>');
    if (!programada || s.nv) { if (!s.leida) etqs.push('<span class="etq aviso">asistencia pendiente</span>'); }
    if (docs && !s.acta && !s.vot) etqs.push('<span class="etq aviso">sin acta ni votaciones publicadas</span>');
    if (s.asis && s.leida === false) etqs.push('<span class="etq aviso">hoja de asistencia no legible</span>');
    return { docs, programada: programada && !s.nv, etqs: etqs.join('') };
  }

  // Votaciones de comisión: totales de la fuente, recuento y fuentes de cada dato.
  const impresosDe = (e) => Object.fromEntries((e.impresos || '').split(';').filter(Boolean).map((x) => x.split('=')).map(([k, n]) => [k, +n]));
  // Resultado que declara la fuente; nunca se deduce del recuento (sí > no no basta, un total ausente no es cero).
  function desenlaceCom(e) {
    if (e.resultado) return declarada(e.resultado, 'la fuente');
    if (e.modo === 'agregado' && e.nota) return `<b class="desenlace">${esc(e.nota.split('. ')[0])}</b>`;
    return SIN_DECLARAR;
  }
  function recuentoCom(e) {
    const n = cuenta(e), imp = impresosDe(e), k = Object.keys(imp).length;
    const tot = (x) => `Sí ${x.S ?? '—'} · No ${x.N ?? '—'} · Abst. ${x.A ?? '—'}`;
    if (e.modo === 'agregado') return `${desenlaceCom(e)}${k ? ' · ' + tot(imp) : ''} · <span class="etq">Resultado informado por el Congreso · sin desglose nominal</span>`;
    if (e.desglose === 'pendiente') return `${desenlaceCom(e)} · <span class="etq aviso">nombres pendientes de extracción</span> <span class="meta">la fuente nombra a los votantes en el texto, pero aún no se leyeron; no son cero votos</span>`;
    return `${desenlaceCom(e)} · ${e.desglose === 'completo' ? '' : 'nombres: '}${tot({ S: n.S || 0, N: n.N || 0, A: n.A || 0 })}${e.sin_atribuir ? ` · <span class="meta">resultado oficial ${Object.entries(impresosDe(e)).map(([k, n]) => `${n} ${{ S: 'a favor', N: 'en contra', A: n === 1 ? 'abstención' : 'abstenciones' }[k]}`).join(', ')}: ${e.sin_atribuir} voto${e.sin_atribuir > 1 ? 's' : ''} sin atribuir</span>` : ''}`;
  }
  const IDENT = { grupo: 'grupo ambiguo de pasajes, no confirmado', discrepante: 'listas discrepantes (votación identificada)', incierta: 'correspondencia por revisar' };
  const DESGLOSE = { parcial: 'lista incompleta', discrepancia: 'discrepancia entre fuentes', sin_total: 'lista sin total oficial', conflicto: 'conflicto de identidad en la lista', pendiente: 'nombres pendientes de extracción' };
  const etqDesglose = (e) => `${DESGLOSE[e.desglose] ? `<span class="etq${e.desglose === 'sin_total' ? '' : ' aviso'}">${DESGLOSE[e.desglose]}</span>` : ''}${IDENT[e.identidad] ? `<span class="etq aviso" title="Ver la nota de la votación">${IDENT[e.identidad]}</span>` : ''}`;
  const fuentesCom = (e) => (e.fuentes || []).map(([t, u]) => (/^https?:/.test(u) ? `<a href="${esc(u)}">${esc(t)}</a>` : esc(t))).join(' · ');

  // Celebrada acreditada: hay documentos o votaciones publicadas. Sin ellos y con fecha pasada, estado desconocido.
  function asistenciaComision(com) {
    const leidas = com.sesiones.filter((s) => s.leida);
    const pres = leidas.reduce((a, s) => a + s.pres, 0), tit = leidas.reduce((a, s) => a + s.tit, 0);
    const pasadas = com.sesiones.filter((s) => !estadoSesion(s).programada);
    const acreditadas = pasadas.filter((s) => estadoSesion(s).docs || s.nv);
    return { leidas: leidas.length, pres, tit, acreditadas: acreditadas.length, programadas: com.sesiones.length - pasadas.length,
      desconocidas: pasadas.length - acreditadas.length, excluidas: acreditadas.filter((s) => !s.leida).length,
      nominales: acreditadas.filter((s) => s.nn).length };
  }
  const coberturaTxt = (a) => `${a.leidas} de ${a.acreditadas} sesiones celebradas acreditadas (${pct(a.leidas, a.acreditadas)})`;
  // Frescura, por separado: publicación, último intento, versión validada que se muestra, recursos conservados y
  // la consulta al SBSC (último intento y último éxito completo; una consulta parcial no cuenta como completa).
  // Vigencia de los datos de comisiones: una línea con versión, cobertura e incidencias; a la vista, solo lo que obliga a leer la
  // tabla con cuidado (versión no actual, extracción rechazada, consulta parcial); el resto, íntegro, en el desplegable.
  const DIAS_VIEJO = 10;  // la extracción se intenta a diario
  function frescura(dc, cobertura = '') {
    const x = dc.sbsc, val = dc.validacion, rec = dc.recursos, conservada = val?.estado === 'conservada';
    const f = (z) => (z ? leido(z) + ', ' + new Date(z).toLocaleTimeString('es-PE', { hour: '2-digit', minute: '2-digit', timeZone: 'America/Lima' }) : 'fecha desconocida');
    const n = (k, uno, varios) => `${miles(k)} ${k === 1 ? uno : varios}`;
    const edad = val?.version_valida ? Math.floor((Date.now() - new Date(val.version_valida)) / 864e5) : null;
    const corta = [val ? `<b>Datos del ${leido(val.version_valida)}</b>, ${conservada ? 'última versión válida' : 'versión validada'}` : `<b>Publicado el ${leido(dc.actualizado)}</b>`, cobertura];
    const avisos = [], detalles = [`Sitio publicado el ${f(dc.actualizado)}.`];
    if (val) detalles.push(`Datos de comisiones: ${val.estado === 'validada' ? 'versión validada' : 'última versión válida'} del ${f(val.version_valida)}. Último intento de actualización: ${f(val.ultimo_intento)}.`);
    if (conservada) avisos.push(`${esc(val.motivo)}${edad === null ? '' : ` Esa versión tiene ${n(edad, 'día', 'días')}.`}`);
    else if (edad > DIAS_VIEJO) avisos.push(`Estos datos tienen ${edad} días: no se ha publicado una extracción más reciente.`);
    if (rec) {
      const inc = [rec.conservados && n(rec.conservados, 'recurso conservado', 'recursos conservados') + ' de una consulta anterior', rec.fallos && `${miles(rec.fallos)} sin respuesta`].filter(Boolean);
      corta.push(inc.length ? `incidencias${cobertura ? '' : ' en toda la cámara'}: ${inc.join(' y ')}` : 'sin incidencias de extracción');
      detalles.push(`Consulta del ${f(rec.ejecucion)}: ${n(rec.ok, 'recurso respondió', 'recursos respondieron')} bien (sesiones, documentos, hojas o votaciones).`);
      if (rec.conservados) detalles.push(`${n(rec.conservados, 'recurso no respondió o vino vacío', 'recursos no respondieron o vinieron vacíos')}: se muestra su última extracción válida, y cada sesión afectada lo indica con «Datos conservados». Una respuesta vacía no se toma como retirada.`);
      if (rec.fallos) detalles.push(`${n(rec.fallos, 'recurso falló', 'recursos fallaron')} y no hay una extracción anterior que mostrar: lo que contenían falta en estas páginas.`);
    }
    if (x) {
      const exito = x.ultimo_exito_completo ?? (x.reutilizado ? '' : x.consultado), intento = x.ultimo_intento || x.consultado, inc = x.incremental;
      detalles.push(`Agendas del SBSC y dictámenes de SPLEY: último intento el ${f(intento)}, última consulta completa ${exito ? 'el ' + f(exito) : 'desconocida'}` +
        (inc && (inc.agendas_reutilizadas || inc.expedientes_reutilizados) ? ` (se pidió lo que podía haber cambiado: ${n(inc.agendas_pedidas, 'agenda', 'agendas')} y ${n(inc.expedientes_pedidos, 'expediente', 'expedientes')}; ${inc.agendas_reutilizadas + inc.expedientes_reutilizados} se tomaron de consultas anteriores)` : '') + '.');
      const sinResp = [...(x.agendas_sin_respuesta || []).map((s) => `la agenda de la sesión ${s}`), ...(x.expedientes_sin_respuesta || []).map((k) => `el expediente de la proposición ${k}`)];
      if (x.reutilizado) {
        avisos.push(`La última consulta al SBSC y SPLEY (${leido(intento)}) fue parcial: lo que faltó viene de una consulta anterior.`);
        detalles.push(`Consulta parcial al SBSC y SPLEY${x.motivo ? ' (no respondió)' : ''}${sinResp.length ? `: faltaron ${sinResp.join(', ')}` : ''}.`);
      }
    }
    return `<div class="vigencia"><p class="meta">${corta.filter(Boolean).join(' · ')}</p>
      ${avisos.map((z) => `<p class="aviso-datos">${z}</p>`).join('')}
      <details><summary>Ver detalles de actualización y validación</summary><ul class="lista">${detalles.map((z) => `<li>${esc(z.replaceAll('m..', 'm.'))}</li>`).join('')}</ul></details></div>`;
  }

  const AYUDA_COMISIONES = `<p>Datos de las páginas de comisiones de la cámara: sesiones, documentos publicados y la hoja de asistencia («declaración jurada» o «constancia de asistencia») de cada sesión, leída automáticamente.</p>
    <p><b>Celebradas acreditadas</b>: sesiones con documentos o votaciones publicadas. La <b>cobertura</b> es la parte de ellas con asistencia leída.</p>
    <p><b>Membresías titulares</b>: las observadas en las hojas de asistencia. Una persona puede integrar varias comisiones, así que hay más membresías que personas.</p>
    <p><b>Asistencia</b>: sesiones en que el miembro figura como presente, sobre las sesiones con hoja legible en que figura como titular (presidente, vicepresidente, secretario o titular). Las licencias y las inasistencias justificadas cuentan como no presentes. Los suplentes solo cuentan cuando asistieron.</p>
    <p><b>Sin acta ni votaciones publicadas</b>: la sesión tiene algún documento (asistencia o transcripción) pero la cámara no ha publicado su acta ni el registro de sus votaciones.</p>
    <p><b>Hoja de asistencia no legible</b>: la hoja está publicada pero no se pudo leer; se puede consultar en el PDF. Las hojas escaneadas o partidas en varias páginas se leen por su disposición o se transcriben mirando cada firma, y se indica cómo.</p>
    <p><b>Asistencia pendiente</b>: la sesión se celebró pero no hay hoja ni otra evidencia explícita de quién asistió. Haber votado no cuenta como asistencia. Esas sesiones no entran en los porcentajes de asistencia, y se dice cuántas quedan fuera.</p>
    <p>La Cámara de Diputados publica los documentos de cada sesión con cerca de un mes de retraso.</p>`;

  // Nombre corto verificable: el oficial sin «Comisión (Especial) de» y, si es muy largo, su comienzo con «…».
  function nombreCorto(n) {
    const s = n.replace(/^Comisi[oó]n\s+(Especial\s+)?(de\s+(la\s+|los\s+|las\s+)?)?/i, '');
    const t = s.charAt(0).toUpperCase() + s.slice(1);
    return t.length <= 60 ? t : t.slice(0, t.lastIndexOf(' ', 57)) + '…';
  }
  document.addEventListener('click', (ev) => {
    const b = ev.target.closest('[data-ver-det]');
    if (!b) return;
    const on = b.getAttribute('aria-pressed') !== 'true';
    b.setAttribute('aria-pressed', on);
    b.textContent = on ? 'Ocultar el desglose' : 'Ver el desglose de sesiones y votaciones';
    document.querySelector('.tabla-comisiones')?.classList.toggle('con-det', on);
  });

  async function comisiones(c, id, modo, extra) {
    const [d, dc] = await Promise.all([cargar(c), cargarComisiones(c)]);
    if (id) {
      const com = dc.comisiones.find((x) => x.id === id);
      if (com) prepararVotos(d, com);
      return modo === 'v' ? votoComision(c, d, com, extra) : comision(c, d, com, modo, dc.min_votaciones, dc);
    }
    const filas = dc.comisiones.map((com) => {
      const a = asistenciaComision(com), ses = com.sesiones.filter((s) => !estadoSesion(s).programada);
      const sin = ses.filter((s) => { const e = estadoSesion(s); return e.docs && !s.acta && !s.vot; }).length;
      const vs = com.votaciones || [], cuenta = (...ds) => vs.filter((e) => ds.includes(e.desglose)).length;
      const nc = cuenta('completo'), nst = cuenta('sin_total'), npar = cuenta('parcial', 'discrepancia'), nag = cuenta('sin_desglose'), ni = vs.filter((e) => e.info).length;
      const npen = cuenta('pendiente', 'conflicto');
      const k = [nombreCorto(com.nombre), a.acreditadas, a.leidas, a.tit ? a.pres / a.tit : -1, vs.length, ni, a.desconocidas, sin, nc, nst, npar + npen, nag];
      return `<tr data-k="${esc(JSON.stringify(k))}"><td><a href="#/${c}/comisiones/${com.id}" title="${esc(com.nombre)}">${esc(nombreCorto(com.nombre))}</a>${com.tipo.includes('especial') ? ' <span class="etq">especial</span>' : ''}</td>
        <td class="n">${frac(a.pres, a.tit, 'registros de titulares')}<br><span class="meta">cobertura ${frac(a.leidas, a.acreditadas, 'sesiones celebradas acreditadas')}</span></td><td class="n">${vs.length || '—'}</td><td class="n">${ni || '—'}${com.alianzas ? ' <span class="etq">mapa</span>' : ''}</td><td class="n">${a.acreditadas}</td><td class="n">${a.leidas}</td>
        <td class="n det">${a.desconocidas || '—'}</td><td class="n det">${sin || '—'}</td><td class="n det">${nc || '—'}</td><td class="n det">${nst || '—'}</td><td class="n det">${npar + npen || '—'}</td><td class="n det">${nag || '—'}</td></tr>`;
    }).join('');
    const cob = ['leidas', 'acreditadas'].map((k) => dc.comisiones.reduce((s, com) => s + asistenciaComision(com)[k], 0));
    // Membresías, no personas: quien integra dos comisiones cuenta dos veces.
    const tits = dc.comisiones.flatMap((com) => com.miembros.filter((m) => m.vigente && (m.tramos || []).slice(-1)[0]?.papel === 'Titular').map((m) => m.id));
    return `${migas(c, ['comisiones', 'Comisiones'])}
      ${titulo('h1', `${CAMARAS[c]}: Comisiones`, AYUDA_COMISIONES)}
      <p class="meta">${dc.comisiones.length} comisiones · ${tits.length} membresías titulares (${new Set(tits).size} personas). Pulsa el título de una columna para ordenar por ella.</p>
      ${frescura(dc, `asistencia leída en ${miles(cob[0])} de ${miles(cob[1])} sesiones acreditadas (${pct(...cob)})`)}
      <div class="botones"><button type="button" aria-pressed="false" data-ver-det>Ver el desglose de sesiones y votaciones</button></div>
      <div class="tabla"><table class="ordenable tabla-comisiones"><thead><tr>${[['Comisión', 0], ['Asistencia de titulares', 3, 1], ['Votaciones', 4, 1], ['Elegibles para el análisis', 5, 1], ['Celebradas acreditadas', 1, 1], ['Con asistencia leída', 2, 1], ['Estado desconocido', 6, 1, 1], ['Sin acta ni votaciones', 7, 1, 1], ['Lista conciliada con el total', 8, 1, 1], ['Lista sin total oficial', 9, 1, 1], ['Lista incompleta, en conflicto o pendiente', 10, 1, 1], ['Solo resultado', 11, 1, 1]].map(([t, k, num, det]) => `<th class="${num ? 'n' : ''}${det ? ' det' : ''}"${k ? '' : ' aria-sort="ascending"'}><button type="button" class="orden" data-orden="${k}"${num ? ' data-num' : ''}>${t}<span aria-hidden="true"></span></button></th>`).join('')}</tr></thead><tbody>${filas}</tbody></table></div>`;
  }

  // Votaciones de comisión con lo que el resto del dashboard espera de un evento.
  function prepararVotos(d, com) {
    (com.votaciones || []).forEach((e) => { e.comision = com.id; e.tipo = 'votacion'; e.proyectos = e.proyectos || []; });
    if (com.alianzas) com.alianzas.id = 'com-' + com.id;
  }

  const AYUDA_VOT_COMISION = `<p>Votaciones de la comisión con los nombres de quienes votaron, de cinco fuentes oficiales: la página de la comisión («Votaron a favor los congresistas: …»), el acta de la sesión, la transcripción (revisada a mano, con su página), el dictamen publicado en el expediente de SPLEY (que dice en qué sesión se votó y quiénes votaron) y, solo para el resultado, las notas oficiales del Centro de Noticias. Una votación que está en varias fuentes se cuenta una vez y se citan todas. Cada nombre se reconoce por sus apellidos.</p>
    <p><b>Sin atribuir</b>: votos del total oficial que la fuente no atribuye a nadie (por ejemplo, un llamado cuya respuesta no se transcribió). Nunca se reparten a mano.</p>
    <p><b>Resultado informado por el Congreso · sin desglose nominal</b>: se conoce el resultado (y a veces el recuento) pero no quién votó qué. No cuenta para la similitud ni las coordenadas.</p>
    <p><b>Lista conciliada con el total oficial</b>: los nombres de cada posición suman exactamente el recuento que da la fuente. <b>Lista sin total oficial</b>: la fuente nombra a quienes votaron pero no da un recuento con que contrastarla, así que no se sabe si la lista es exhaustiva.</p>
    <p><b>Elegible para el análisis</b>: lista conciliada con el total oficial y con al menos dos posiciones distintas (una votación unánime no dice quién se parece a quién). Solo las elegibles cuentan para la similitud y las coordenadas; las listas sin total oficial quedan fuera porque nada prueba que estén completas.</p>
    <p><b>Lista incompleta</b>: hay un resultado oficial compatible y faltan nombres (por ejemplo, 15 nombres de 16 votos anunciados). <b>Discrepancia entre fuentes</b>: dos documentos dan cifras incompatibles; se muestran ambos. Ninguno de los dos casos cuenta para la similitud, las coordenadas ni las métricas individuales. El «voto dirimente» del presidente se suma dos veces en los totales impresos y aquí se cuenta una.</p>
    <p><b>Resultado</b>: «Aprobada» o «Rechazada» solo cuando la fuente lo declara («Se ha APROBADO», «aprobado por unanimidad»…). Si no lo declara, se muestra únicamente el recuento: tener más votos a favor que en contra no basta (puede exigirse otra mayoría), y un total que la fuente no da no se toma como cero.</p>`;

  // Similitud entre miembros: en qué parte de las votaciones informativas que ambos votaron, votaron igual.
  const MIN_PAR = 5;  // votaciones compartidas mínimas para mostrar un porcentaje de similitud en una comisión
  const insuficiente = (c, t) => `<td class="n celda insuf"${detalle(`Evidencia insuficiente: ${c} de ${t} votaciones compartidas (hacen falta ${MIN_PAR})`)}>${t ? `<small>${c} de ${t}</small>` : '—'}</td>`;
  function similitudMiembros(d, vots) {
    const quien = [...new Set(vots.flatMap((e) => [...e.v].map((x, i) => ('SNA'.includes(x) ? i : -1)).filter((i) => i >= 0)))];
    const ultima = (i) => { for (let k = vots.length - 1; k >= 0; k--) if (vots[k].v[i] !== '-') return d.sigla(vots[k], i); return ''; };
    const orden = d.siglas.map((s) => s.sigla);
    quien.sort((a, b) => orden.indexOf(ultima(a)) - orden.indexOf(ultima(b)) || d.parlamentarios[a].nombre.localeCompare(d.parlamentarios[b].nombre));
    const tono = (x) => `rgba(31,42,104,${(0.08 + 0.92 * x).toFixed(2)})`;
    const apellido = (i) => esc(d.parlamentarios[i].nombre.split(',')[0].split(' ')[0]);
    const filas = quien.map((a) => `<tr><th><span class="punto" style="background:${d.color[ultima(a)] || '#ccc'}"></span> <a href="#/${d.c}/p/${d.parlamentarios[a].id}">${esc(d.parlamentarios[a].nombre)}</a></th>${quien.map((b) => {
      if (a === b) return '<td class="n celda">—</td>';
      let t = 0, c = 0;
      for (const e of vots) if ('SNA'.includes(e.v[a]) && 'SNA'.includes(e.v[b])) { t++; if (e.v[a] === e.v[b]) c++; }
      if (t < MIN_PAR) return insuficiente(c, t);
      const x = c / t;
      return `<td class="n celda" style="${t ? `background:${tono(x)};color:${x > 0.55 ? '#fff' : 'var(--tinta)'}` : ''}" title="${esc(d.parlamentarios[a].nombre)} y ${esc(d.parlamentarios[b].nombre)} votaron igual en ${c} de ${t} votaciones elegibles">${t ? `${pctN(x)}<small>${c} de ${t}</small>` : '—'}</td>`;
    }).join('')}</tr>`).join('');
    return `<div class="tabla"><table class="matriz matriz--miembros"><thead><tr><th></th>${quien.map((i) => `<th class="n" title="${esc(d.parlamentarios[i].nombre)}">${apellido(i)}</th>`).join('')}</tr></thead><tbody>${filas}</tbody></table></div>`;
  }

  function votoComision(c, d, com, id) {
    const e = com && (com.votaciones || []).find((x) => x.id === id);
    if (!e) return noHay();
    const pagSes = (com.sesiones || []).find((x) => x.id === e.sesion)?.pag || com.url;
    const fuente = fuentesCom(e) || (e.fuente === 'acta' && e.url ? `<a href="${esc(e.url)}">acta de la sesión</a>` : `<a href="${esc(pagSes)}sesiones/">página de sesiones de la comisión</a>`);
    const cab = `${ruta([['#/', 'Inicio'], [`#/${c}`, CAMARAS[c]], [`#/${c}/comisiones`, 'Comisiones'], [`#/${c}/comisiones/${com.id}`, esc(com.nombre)], [null, 'Votación']])}
      <h1 class="asunto">${esc(legible(e.asunto, e.presidente) || 'Votación')}</h1>
      <p class="resultado-global">${recuentoCom(e)}</p>`;
    if (e.modo === 'agregado') return `${cab}<p class="meta">${fecha(e.fecha)} · Fuentes: ${fuente}</p>${e.nota ? `<p>${esc(e.nota)}</p>` : ''}<p class="meta">Sin desglose nominal: no se sabe quién votó qué; los votos contados no equivalen a asistentes.${com.sesiones.find((x) => x.id === e.sesion)?.leida ? '' : ' La asistencia de la sesión queda pendiente hasta que haya una hoja, un acta u otra evidencia explícita.'}</p>`;
    despues.push(() => app.querySelectorAll('[data-cmodo]').forEach((b) => b.addEventListener('click', () => {
      app.querySelectorAll('[data-cmodo]').forEach((x) => x.setAttribute('aria-pressed', x === b));
      app.querySelectorAll('[data-hemi]').forEach((h) => { h.hidden = h.dataset.hemi !== b.dataset.cmodo; });
    })));
    return `${cab}
      <p class="meta">${fecha(e.fecha)} · ${e.info ? '<span class="etq">elegible para el análisis</span>' : e.desglose === 'completo' && !e.identidad ? '<span class="etq">sin posiciones distintas</span>' : ''} ${etqDesglose(e)} · Fuentes: ${fuente}</p>
      ${e.desglose === 'parcial' ? '<p class="meta">Desglose nominal incompleto: hay un resultado oficial y faltan nombres. Los nombres que se muestran constan en la fuente; los votos sin atribuir no se reparten. No entra en la similitud ni en las coordenadas.</p>' : ''}
      ${e.desglose === 'discrepancia' ? '<p class="meta">Discrepancia entre fuentes: dos documentos oficiales dan cifras incompatibles. Se muestran los dos recuentos con su fuente; la atribución no se da por confirmada y no entra en la similitud, las coordenadas ni las métricas individuales.</p>' : ''}
      ${e.nota ? `<p class="meta">${esc(e.nota)}</p>` : ''}
      <div class="botones" role="group" aria-label="Colorear por"><button data-cmodo="voto" aria-pressed="true">Por voto</button><button data-cmodo="bancada" aria-pressed="false">Por bancada</button></div>
      <div data-hemi="voto">${hemiciclo(d, e, 'voto')}</div><div data-hemi="bancada" hidden>${hemiciclo(d, e, 'bancada')}</div>
      ${tablaBancadas(d, e)}`;
  }

  function seccionVotos(c, d, com, modo, minVot) {
    const vots = com.votaciones || [];
    if (!vots.length) return { analisis: '', lista: `${titulo('h2', 'Votaciones', AYUDA_VOT_COMISION)}<p class="meta">Todavía no hay votaciones documentadas de esta comisión.</p>` };
    const info = vots.filter((e) => e.info), nomin = vots.filter((e) => e.modo !== 'agregado');
    const nd = (k) => vots.filter((e) => e.desglose === k).length;
    const lista = vots.slice().reverse().map((e) => `<li>${e.desglose === 'completo' && !e.info && !e.identidad ? '<span class="etq">unánime</span>' : ''}${etqDesglose(e)}<a href="#/${c}/comisiones/${com.id}/v/${e.id}">${esc(corto(legible(e.asunto, e.presidente) || 'Votación', 200))}</a><br><span class="meta">${fecha(e.fecha)} · ${recuentoCom(e)}</span></li>`).join('');
    let mapa = '';
    const w = com.alianzas;
    if (w) {
      const [metodo, dimsTxt] = (modo || 'mds-2d').split('-');
      const met = metodo === 'pca' ? 'pca' : 'mds', dims = dimsTxt === '3d' ? '3' : '2';
      const ruta = (mv, dv) => `#/${c}/comisiones/${com.id}/${mv}-${dv}d`;
      despues.push(() => montarCoordenadas(d, w, met, dims, info));
      mapa = `${titulo('h3', 'Coordenadas', '<p>Igual que las coordenadas parlamentarias de la cámara (ver el <a href="#/' + c + '/analisis">análisis parlamentario</a>), solo con las votaciones elegibles de esta comisión. Cada punto es un parlamentario; estar cerca significa votar parecido.</p>')}
        <div class="controles"><div class="botones" role="group" aria-label="Método">${[['mds', 'MDS'], ['pca', 'PCA']].map(([k, t]) => `<a class="boton" href="${ruta(k, dims)}" aria-current="${k === met}">${t}</a>`).join('')}</div>
        <div class="botones" role="group" aria-label="Dimensiones">${[['2', '2D'], ['3', '3D']].map(([k, t]) => `<a class="boton" href="${ruta(met, k)}" aria-current="${k === dims}">${t}</a>`).join('')}</div>
        <div class="zoom" role="group" aria-label="Acercar o alejar"><button type="button" data-cam3="mas" aria-label="Acercar">+</button><button type="button" data-cam3="menos" aria-label="Alejar">−</button><button type="button" data-cam3="reset" aria-label="Restablecer vista">⟲</button></div></div>
        <p class="meta">${w.votaciones} votaciones elegibles, del ${fecha(w.desde)} al ${fecha(w.hasta)}.</p>
        ${coordenadas(d, w, met, dims)}`;
    } else {
      const n = info.filter((e) => e.estado === 'ok').length;
      mapa = com.sin_mapa
        ? `<h3>Coordenadas</h3><p class="meta">La comisión ya tiene ${n} votaciones elegibles, pero sus miembros no comparten al menos tres entre sí (cambian los que votan), así que todavía no se pueden ubicar.</p>`
        : `<h3>Coordenadas</h3><p class="meta">Hacen falta ${minVot} votaciones elegibles (listas conciliadas con su total oficial y con más de una posición); esta comisión tiene ${n}. Se dibujarán solas cuando lleguen a ese número.</p>`;
    }
    const usadas = info.filter((e) => e.estado === 'ok');
    const co = usadas.length ? coincidencias(d, usadas, 0, MIN_PAR) : null;
    const sim = usadas.length ? `${titulo('h3', 'Similitud entre bancadas', `<p><b>Coincidencia</b> (celdas): en qué porcentaje de las votaciones elegibles de la comisión la mayoría de los miembros de una bancada votó igual que la de la otra. <b>Cohesión interna</b>: votos de sus miembros que coincidieron con la mayoría de su bancada; con un solo miembro en la comisión es siempre 100 %.</p><p>La bancada de cada miembro es la que tenía en el Pleno en la fecha de la votación. Con menos de ${MIN_PAR} votaciones compartidas (en la cohesión, votaciones en que votó la bancada) no se da porcentaje: se muestra el número y «evidencia insuficiente».</p>`)}
      ${co.activas.length > 1 ? co.matriz : '<p class="meta">Hace falta que voten al menos dos bancadas.</p>'}
      ${titulo('h3', 'Similitud entre miembros', `<p>Cada celda: porcentaje y número de las votaciones elegibles que ambos votaron en que votaron igual (a favor, en contra o abstención). Con menos de ${MIN_PAR} votaciones compartidas no se da porcentaje ni color: se muestra solo el número («evidencia insuficiente»), porque una sola votación cambiaría mucho el resultado.</p>`)}
      ${similitudMiembros(d, usadas)}` : '<h3>Similitud</h3><p class="meta">Todavía no hay votaciones elegibles: hacen falta listas conciliadas con su total oficial y con más de una posición.</p>';
    return {
      analisis: `${titulo('h2', 'Similitud y coordenadas', `<p>Similitudes y coordenadas calculadas solo con las votaciones elegibles (${info.length} en esta comisión): listas conciliadas con el total oficial y con más de una posición. Son exploratorias: con pocas votaciones describen esas votaciones, no la conducta habitual de los miembros.</p>`)}<p class="meta">${info.length} votacion${info.length === 1 ? '' : 'es'} elegible${info.length === 1 ? '' : 's'} de ${vots.length}. Umbral de similitud: ${MIN_PAR} votaciones compartidas; coordenadas: ${minVot} votaciones elegibles.</p>${sim}${mapa}`,
      lista: `${titulo('h2', `Votaciones (${vots.length})`, AYUDA_VOT_COMISION)}
      <p class="meta">${vots.length} votaciones publicadas: ${[[nd('completo'), 'con lista conciliada con el total oficial'], [nd('sin_total'), 'con lista sin total oficial'], [nd('parcial'), 'con lista incompleta'], [nd('discrepancia'), 'con discrepancia entre fuentes'], [nd('conflicto'), 'con conflictos de identidad en la lista'], [nd('pendiente'), 'con nombres pendientes de extracción'], [nd('sin_desglose'), 'solo con el resultado']].filter(([n]) => n).map(([n, t]) => `${n} ${t}`).join(', ')}. ${info.length} elegible${info.length === 1 ? '' : 's'} para el análisis (lista conciliada, identidad segura y más de una posición). ${vots.filter((e) => e.resultado).length} con resultado declarado por la fuente.</p>
      ${(() => { const r = resumenIdentidad(vots, com.sin_asignar || []); return r ? `<p class="meta">${r}</p>` : ''; })()}
      <ul class="lista">${lista}</ul>${pasajesSinAsignar(com.sin_asignar || [])}`,
    };
  }

  // Tres situaciones distintas, que no se mezclan: una votación identificada cuya lista nominal se repite con otra
  // lista (existe; no se sabe cuál lista es la correcta), un registro que representa a un grupo ambiguo de pasajes
  // del acta (no se sabe si es una votación o varias) y pasajes del acta sin asignar (no se publican ni se cuentan).
  function resumenIdentidad(vots, sinAsignar) {
    const n = (k) => vots.filter((e) => e.identidad === k).length;
    const disc = n('discrepante'), grupo = n('grupo'), inc = n('incierta');
    if (!disc && !grupo && !inc && !sinAsignar.length) return '';
    const partes = [];
    if (disc) partes.push(`${disc} ${disc === 1 ? 'votación identificada' : 'votaciones identificadas'} con listas discrepantes: la votación existe, pero la fuente la repite con otra lista nominal y no se sabe cuál es la correcta`);
    if (grupo) partes.push(`${grupo} ${grupo === 1 ? 'registro representa' : 'registros representan'} a un grupo ambiguo de pasajes del acta con los mismos votantes: no está confirmado si cada grupo es una votación o varias`);
    if (inc) partes.push(`${inc} de correspondencia no única con una votación revisada`);
    if (sinAsignar.length) partes.push(`${sinAsignar.length} ${sinAsignar.length === 1 ? 'pasaje' : 'pasajes'} del acta sin asignar (abajo): coinciden en votantes con acuerdos de la página y no se publican ni se cuentan`);
    return `Identidad: ${partes.join('; ')}. Ninguno de esos casos entra en el análisis.`;
  }

  function pasajesSinAsignar(xs) {
    if (!xs.length) return '';
    return `<details class="sin-asignar"><summary>${xs.length} ${xs.length === 1 ? 'pasaje' : 'pasajes'} del acta sin asignar (no se cuentan)</summary>
      <p class="meta">Pasajes de actas cuyos votantes coinciden con uno o más acuerdos de la página de la comisión. Lo más probable es que describan esas mismas votaciones, pero coincidir en votantes no prueba a cuál corresponde cada uno, así que no se cuentan aparte ni se asignan.</p>
      <ul class="lista">${xs.map((x) => `<li>${esc(corto(legible(x.asunto), 200))}<br><span class="meta">${fecha(x.fecha)} · ${esc(x.detalle)}${/^https?:/.test(x.url) ? ` · <a href="${esc(x.url)}">acta</a>` : ''}</span></li>`).join('')}</ul></details>`;
  }

  function directorioComision(d, com) {
    const dir = (com.directorio || []).filter((x) => d.idx[x.id] !== undefined);
    if (!dir.length) return '';
    const tit = dir.filter((x) => x.papel === 'Titular'), sup = dir.filter((x) => x.papel === 'Suplente');
    const ORDEN = { Presidente: 0, Vicepresidente: 1, Secretario: 2, Coordinador: 3, Titular: 4, Suplente: 5 };
    const ordenar = (xs) => xs.slice().sort((a, b) => (ORDEN[a.cargo] ?? 9) - (ORDEN[b.cargo] ?? 9));
    const fila = (x) => {
      const p = d.parlamentarios[d.idx[x.id]];
      return `<tr${x.papel === 'Suplente' ? ' data-dir-sup-fila hidden' : ''}><td><a href="#/${d.c}/p/${p.id}">${esc(p.nombre)}</a></td><td><span class="punto" style="background:${d.color[p.bancada] || '#ccc'}"></span> ${esc(p.bancada)}</td><td>${esc(x.cargo)}</td></tr>`;
    };
    // Composición oficial: solo titulares, con la bancada actual en el Pleno.
    const ult = d.eventos[d.eventos.length - 1];
    const ids = new Set(tit.map((x) => x.id));
    const cargo = Object.fromEntries(tit.map((x) => [x.id, x.cargo]));
    const hemi = tit.length && ult ? sala(d, { b: ult.b, v: d.parlamentarios.map((p) => (ids.has(p.id) ? 'p' : '-')).join('') },
      'bancada', (id) => cargo[id] || 'Titular') : '';
    const filas = ordenar(tit).map(fila).join('') + ordenar(sup).map(fila).join('');
    const casilla = sup.length ? `<label class="meta"><input type="checkbox" data-dir-sup> Mostrar suplentes (${sup.length})</label>` : '';
    return `${titulo('h2', `Directorio oficial (${tit.length} titulares${sup.length ? ` y ${sup.length} suplentes` : ''})`, '<p>Nómina publicada por la cámara en la página de la comisión («Sobre la comisión» en el Senado; «Integrantes» en la Cámara de Diputados). Es la composición oficial vigente y la bancada que se muestra es la actual en el Pleno. La composición usa solo a los titulares; marca la casilla para ver también a los suplentes. No depende de las hojas de asistencia, así que incluye comisiones cuyas hojas aún no se han publicado o leído.</p>')}
      <div class="dos-col directorio-oficial">
        <div>${hemi || '<p class="meta">La página oficial no publica titulares para esta comisión.</p>'}</div>
        <div>
          <div class="dir-cabecera">${casilla}<span class="meta">${tit.length} titulares</span></div>
          <div class="tabla"><table id="dir-miembros"><thead><tr><th>Nombre</th><th>Bancada</th><th>Cargo</th></tr></thead><tbody>${filas}</tbody></table></div>
        </div>
      </div>
      <p class="meta">Fuente: <a href="${esc(dir[0].url || com.url)}">página de la comisión</a>.</p>`;
  }

  // «En qué etapa está cada proyecto» en una comisión: el mismo gráfico de puntos de la portada, con los proyectos que
  // constan en el trámite de la comisión (proyectos_por_comision en publicar.py) y la etapa en que están hoy (iniciativas.situacion).
  function diagramaProyectosComision(d, com) {
    const x = d.iniciativas?.proyectos;
    const titulo = '<h2 id="t-flujo-comision">En qué etapa está cada proyecto</h2>';
    if (!x?.etapas?.length) return '';
    const cuenta = com.proyectos || {};
    const total = Object.values(cuenta).reduce((a, n) => a + n, 0), nombre = x.etapas_nombre;
    // Las etapas habituales de la cámara van siempre; las demás, si algún proyecto está en ellas.
    const fijas = ['comision', 'dictaminado', 'agenda', ...(d.c === 'senado' ? ['aprobado', 'autografa'] : ['enviado']), 'publicado'], CIERRE = ['archivado', 'retirado', 'otro'];
    const flujo = Object.keys(nombre).filter((k) => !CIERRE.includes(k) && (fijas.includes(k) || cuenta[k]));
    const cab = (n) => `<div class="leyes-flujo__cab"><span>PROYECTOS DE LEY EN LA COMISIÓN</span><span>${n.toLocaleString(NUM)} ${n === 1 ? 'proyecto' : 'proyectos'} en la comisión</span></div>`;
    if (!total) {
      return `<section class="leyes-flujo" aria-labelledby="t-flujo-comision">${cab(0)}${titulo}
        <p class="leyes-flujo__sub">Todavía no hay proyectos de ley asociados a esta comisión en los expedientes del SPLEY leídos.</p></section>`;
    }
    const max = Math.max(...Object.values(cuenta), 1);
    const escala = 6;
    const filas = Math.max(1, Math.ceil(Math.ceil(max / escala) / 12));
    const alto = Math.max(96, filas * 12 - 4);
    const cols = flujo.map((k) => columnaEtapa(nombre[k], cuenta[k] || 0, escala)).join('');
    const cierre = CIERRE.map((k) => `<span>${esc(nombre[k])}: <b>${(cuenta[k] || 0).toLocaleString(NUM)}</b></span>`).join(' · ');
    return `<section class="leyes-flujo" aria-labelledby="t-flujo-comision">${cab(total)}${titulo}
      <p class="leyes-flujo__sub">Distribución de los proyectos de ley que constan en el trámite de esta comisión, según dónde está hoy cada uno.${escala > 1 ? ` Cada punto representa ~${escala} proyectos.` : ''} Si un proyecto pasó por varias comisiones, cuenta en cada una.</p>
      <div class="leyes-grid" style="--cols:${flujo.length};--alto-puntos:${alto}px">${cols}</div>
      <p class="leyes-flujo__nota">Cerrados o sin etapa: ${cierre}.</p>
      <p class="leyes-flujo__pie"><a href="#/${d.c}/iniciativas">Ver todos los proyectos y mociones →</a></p>
    </section>`;
  }

  // Lista de proyectos asignados a la comisión: buscador y páginas, como en la pestaña de proyectos de la cámara.
  function listaProyectosComision(c, com, nombres) {
    const xs = com.proyectos_lista || [];
    const etq = `Proyectos asignados a la comisión <span class="meta">(${xs.length.toLocaleString(NUM)})</span>`;
    const ayuda = `<p>Proyectos cuyo expediente en el SPLEY nombra esta comisión. «En esta comisión» dice cómo llegó cada uno y qué hizo ella: su dictamen, si se inhibió o si se lo devolvieron. La fecha es la del registro en el portal.</p><p>${AYUDA_ENVIOS}</p><p>${AYUDA_ETAPA}</p>`;
    if (!xs.length) return `${titulo('h2', etq, ayuda)}<p class="meta">Todavía no hay proyectos asignados a esta comisión en los expedientes del SPLEY leídos.</p>`;
    const fila = (p) => {
      const [id, numero, fecha, sit, tit, , ms, otras] = p;
      return `<tr><td class="n"><a href="${enlaceIni('pl', id)}">${numero}</a></td><td>${fecha ? fechaCorta(fecha) : '—'}</td><td><a href="${enlaceIni('pl', id)}">${esc(corto(legible(tit), 260))}</a>${otras.length ? `<br><span class="meta">También en: ${otras.map(([n]) => esc(n)).join('; ')}</span>` : ''}</td><td>${ms.map(([f, t]) => `${esc(t)}<br><span class="meta">${fechaCorta(f)}</span>`).join('<br>')}</td><td>${celdaEtapa(sit, nombres)}</td></tr>`;
    };
    const iniciales = xs.filter((p) => p[5] === 'inicio'), aLaVez = iniciales.filter((p) => p[7].some(([, v]) => v === 'inicio')).length, luego = xs.length - iniciales.length;
    const num = (n) => n.toLocaleString(NUM);
    const resumen = `<p>${num(iniciales.length)} ${iniciales.length === 1 ? 'llegó' : 'llegaron'} en el primer envío${aLaVez ? ` (${num(aLaVez)} a la vez que a otra comisión)` : ''} y ${luego ? `${num(luego)} en un envío posterior` : 'ninguno en un envío posterior'}.</p>`;
    despues.push(() => {
      const q = document.getElementById('com-proy-q'), env = document.getElementById('com-proy-env'), caja = document.getElementById('com-proy-lista'), nav = document.getElementById('com-proy-paginas');
      if (!q || !caja || !nav) return;
      const pag = paginador(nav, 10);
      const pintar = () => {
        const t = norm(q.value.trim());
        const hall = xs.filter((p) => (!env?.value || (env.value === '1') === (p[5] === 'inicio')) && (!t || norm(`${p[1]} ${p[2]} ${dondeEsta(p[3], nombres)} ${p[4]}`).includes(t)));
        caja.innerHTML = `<p class="meta">${hall.length.toLocaleString(NUM)} de ${xs.length.toLocaleString(NUM)} proyectos</p>
          <div class="tabla"><table><thead><tr><th class="n">N.º</th><th>Presentado</th><th>Título</th><th>En esta comisión</th><th>Etapa</th></tr></thead><tbody>${hall.map(fila).join('')}</tbody></table></div>`;
        pag.aplicar([...caja.querySelectorAll('tbody tr')], true);
      };
      q.addEventListener('input', pintar); env?.addEventListener('change', pintar);
      pintar();
    });
    return `${titulo('h2', etq, ayuda)}${resumen}
      <div class="filtros"><input type="search" id="com-proy-q" placeholder="Buscar por número, título o etapa" aria-label="Buscar proyectos asignados a la comisión">
        ${luego ? `<select id="com-proy-env" aria-label="Cómo llegó"><option value="">Todos los envíos</option><option value="1">Primer envío (${num(iniciales.length)})</option><option value="0">Envío posterior (${num(luego)})</option></select>` : ''}</div>
      <div id="com-proy-lista"></div>
      <nav class="paginas" id="com-proy-paginas" aria-label="Páginas de proyectos asignados a la comisión"></nav>`;
  }

  function comision(c, d, com, modo, minVot, dc) {
    if (!com) return noHay();
    const persona = (id) => d.parlamentarios[d.idx[id]];
    // Registro documental (publicar.py, _pertenencia): apariciones, omisiones y cambios documentados, por separado.
    // Un hueco en los documentos no es una baja; solo un acta u oficio acredita altas y bajas.
    const ultimoTramo = (m) => (m.tramos || []).slice(-1)[0];
    const fueTitular = (m) => (m.tramos || []).some((t) => t.papel === 'Titular');
    const tit = com.miembros.filter((m) => persona(m.id) && m.vigente && ultimoTramo(m)?.papel === 'Titular');
    const otros = com.miembros.filter((m) => persona(m.id) && fueTitular(m) && !tit.includes(m));
    const tramosTit = (m) => m.tramos.filter((t) => t.papel === 'Titular');
    const primera = (com.hojas || [])[0];
    const corta = (f) => { const [y, mm, dd] = f.split('-'); return `${+dd} ${MESES[mm - 1].slice(0, 3)} ${y}`; };
    const doc = (x) => (/^https?:/.test(x.url) ? `<a href="${esc(x.url)}">${esc(x.fuente)}</a>` : esc(x.fuente));
    const plural = (n, a, b) => `${n} ${n === 1 ? a : b}`;
    const omis = (m) => (m.omisiones || []).length ? ` <span class="meta" title="Documentos de esas sesiones que no lo nombran (actas que solo listan asistentes, hojas parciales…). No es una baja.">· no figura en ${plural(m.omisiones.length, 'documento intermedio', 'documentos intermedios')} (${m.omisiones.map(corta).join(', ')}): omisión documental</span>` : '';
    const altas = (m) => (m.cambios || []).filter((x) => x.cambio === 'alta').map((x) => ` <span class="meta">· alta documentada el ${corta(x.fecha)} (${doc(x)})</span>`).join('');
    // Mientras figura: «registrado desde»; ya cerrado: primera y última aparición («registrado únicamente el…»).
    const registro = (m, vigente) => tramosTit(m).map((t, k, ts) => (vigente && k === ts.length - 1
      ? `registrado desde ${corta(t.primera)}${t.primera === primera ? ' <span class="meta">(primera hoja)</span>' : ''}`
      : t.primera === t.ultima ? `registrado únicamente el ${corta(t.primera)}` : `registrado del ${corta(t.primera)} al ${corta(t.ultima)}`)).join('; ');
    const situacion = (m) => {
      const baja = (m.cambios || []).find((x) => x.cambio === 'baja' && x.papel === 'Titular');
      if (baja) return `Baja documentada el ${corta(baja.fecha)}: ${doc(baja)}${baja.cita ? ` <span class="meta">(«${esc(baja.cita)}»)</span>` : ''}`;
      const u = ultimoTramo(m);
      if (u.papel === 'Suplente') return `Figura como suplente desde ${corta(u.primera)}, según las hojas; no hay documento del cambio${m.despues.length ? `. No figura en ${plural(m.despues.length, 'hoja completa posterior', 'hojas completas posteriores')}` : ''}`;
      return `No figura en ${plural(m.despues.length, 'hoja completa posterior', 'hojas completas posteriores')} (desde el ${corta(m.despues[0])}); no hay documento de baja`;
    };
    const supl = com.miembros.filter((m) => m.cargo === 'Suplente' && m.supl && persona(m.id)).sort((x, y) => y.supl - x.supl);
    const ORDEN_CARGO = ['Presidente', 'Vicepresidente', 'Secretario', 'Coordinador'];
    const filas = tit.map((m) => {
      const p = persona(m.id), a = m.n ? m.A / m.n : -1;
      const desde = tramosTit(m).slice(-1)[0]?.primera || '';
      const k = [p.nombre, p.bancada, (ORDEN_CARGO.indexOf(m.cargo) + 5) % 5 + m.cargo, desde, a, m.L, m.J, m.I];
      return `<tr data-k="${esc(JSON.stringify(k))}"><td><a href="#/${c}/p/${m.id}">${esc(p.nombre)}</a></td><td><span class="punto" style="background:${d.color[p.bancada] || '#ccc'}"></span> ${esc(p.bancada)}</td><td>${esc(m.cargo)}</td><td>${registro(m, true)}${altas(m)}${omis(m)}</td>
        <td class="n">${pct(m.A, m.n)} <span class="meta">(${m.A} de ${m.n}${m.P ? ` · ${m.P} pendiente${m.P > 1 ? 's' : ''}` : ''})</span></td><td class="n">${m.L}</td><td class="n">${m.J}</td><td class="n">${m.I}${m.S ? ` <span class="meta" title="sin marca en la hoja">+${m.S}</span>` : ''}</td></tr>`;
    }).join('');
    const enlace = (u, t) => (u && /^https?:/.test(u) ? `<a href="${esc(u)}">${t}</a>` : '');
    const sesiones = com.sesiones.map((s) => {
      const e = estadoSesion(s);
      // La página donde está listada la sesión (una comisión puede tener dos páginas en la web de la cámara).
      const vot = s.vot === 'acuerdos' ? `<a href="${esc(s.pag || com.url)}sesiones/">votaciones</a>` : s.vot && s.vot !== 'acta' ? enlace(s.vot, 'votaciones') : '';
      const docs = [enlace(s.asis, 'asistencia'), enlace(s.acta, 'acta'), vot, enlace(s.trans, 'transcripción')].filter(Boolean).join(' · ');
      const BASE = { acta: 'acta, con contexto de la transcripción', hoja: 'hoja leída', xlsx: 'hoja en Excel', mosaico: 'hoja partida en páginas, reconstruida', firmas: 'hoja escaneada, firmas comprobadas a la vista', lista: 'lista de apertura de la transcripción' };
      const pres = s.leida ? ` · ${s.pres} de ${s.tit} titulares presentes${s.pend ? ` (${s.pend} con estado pendiente, fuera del cálculo)` : ''}${s.supl ? ` y ${s.supl} suplente${s.supl > 1 ? 's' : ''}` : ''} (${(s.base || []).map((b) => BASE[b] || b).join(', ')})` : '';
      const extra = [enlace(s.sbsc, 'agenda en el SBSC'), enlace(s.video, 'video')].filter(Boolean).join(' · ');
      const nvs = (n) => `${n} votaci${n === 1 ? 'ón' : 'ones'}`;
      const vs = s.nv ? ' · ' + [s.nn && `${nvs(s.nn)} con nombres`, s.nv > s.nn && `${nvs(s.nv - s.nn)} solo con el resultado`].filter(Boolean).join(', ') : '';
      return `<li>${e.etqs}<b>${esc(s.t || 'Sesión')}</b><br><span class="meta">${fecha(s.f)}${s.h ? ', ' + s.h : ''}${pres}${vs}${docs ? ' · ' + docs : ''}${extra ? ' · ' + extra : ''}</span>${s.paginas ? `<br><span class="meta">Hoja de asistencia: ${esc(s.paginas)} (cada fila se empareja por su altura en la página y por la bancada impresa)</span>` : ''}${(s.pendientes || []).map((x) => `<br><span class="meta">Pendiente: <a href="#/${c}/p/${x.id}">${esc(persona(x.id)?.nombre || x.id)}</a>. ${esc(x.ref)}</span>`).join('')}${s.nota ? `<br><span class="meta">${esc(s.nota)}</span>` : ''}</li>`;
    }).join('');
    const a = asistenciaComision(com);
    const vs = seccionVotos(c, d, com, modo, minVot);
    // Hemiciclo de la comisión: sus titulares, con la bancada que tienen hoy en el Pleno.
    const ult = d.eventos[d.eventos.length - 1], ids = new Set(tit.map((m) => m.id)), cargo = Object.fromEntries(tit.map((m) => [m.id, m.cargo]));
    const hemi = tit.length ? sala(d, { b: ult.b, v: d.parlamentarios.map((p) => (ids.has(p.id) ? 'p' : '-')).join('') }, 'bancada', (id) => cargo[id]) : '';
    const directorioTitulares = (com.directorio || []).some((x) => x.papel === 'Titular' && d.idx[x.id] !== undefined);
    const AYUDA_REGISTRO = '<p>Lo que consta en los documentos, sin deducir más: <b>registro</b> = primera y última hoja en que figura; <b>omisión documental</b> = un documento intermedio que no lo nombra (un acta que solo lista a los asistentes, una hoja parcial), que no es una baja. Una ausencia solo cuenta en una <b>hoja completa</b>: la que registra también a quienes no asistieron en ese papel. <b>Altas y bajas</b> solo se afirman con un documento (acta, oficio), que se cita.</p>';
    const moduloDirectorio = directorioComision(d, com) || '<p class="meta">La cámara no publica directorio de esta comisión.</p>';
    const moduloProyectos = `${diagramaProyectosComision(d, com)}${listaProyectosComision(c, com, d.iniciativas.proyectos.etapas_nombre)}`;
    const moduloAsistencia = `${hemi && !directorioTitulares ? `${titulo('h2', `Composición observada (${tit.length} titulares)`, '<p>Titulares en la última hoja completa en que se puede comprobar su presencia en la nómina, coloreados por la bancada que tienen hoy en el Pleno. La presidencia va arriba y los demás miembros abajo, en filas. Quien no figura en las hojas completas más recientes se lista aparte, en «Asistencia de los miembros», con lo que consta de su salida. Pasa el cursor sobre un asiento para ver el nombre y el cargo.</p>' + AYUDA_REGISTRO)}
      <p class="meta">Base: ${(com.hojas || []).length} hojas de asistencia leídas, del ${fecha(com.hojas[0])} al ${fecha(com.hojas[com.hojas.length - 1])}. Es la composición que consta en esos documentos, no la nómina acreditada por la cámara: las altas y bajas solo se afirman con un acta u oficio.</p>${hemi}` : ''}
      ${titulo('h2', tit.length ? `Asistencia de los miembros (${tit.length})` : 'Asistencia de los miembros', AYUDA_REGISTRO)}
      ${tit.length ? `<p class="meta">Titulares vigentes según las hojas (la más reciente leída: ${(com.hojas || []).length ? fecha(com.hojas[com.hojas.length - 1]) : '—'}). Asistencia sobre las sesiones con hoja leída en que figuran como titulares: quien se incorporó después o falta en algún documento tiene un denominador menor. Pulsa el título de una columna para ordenar.</p>
      <div class="tabla"><table class="ordenable"><thead><tr>${[['Nombre', 0], ['Bancada', 1], ['Cargo', 2], ['Registro como titular', 3], ['Asistencia', 4, 1], ['Licencias', 5, 1], ['Inas. justificadas', 6, 1], ['Inas. injustificadas', 7, 1]].map(([t, k, num]) => `<th class="${num ? 'n' : ''}"${k ? '' : ' aria-sort="ascending"'}><button type="button" class="orden" data-orden="${k}"${num ? ' data-num' : ''}>${t}<span aria-hidden="true"></span></button></th>`).join('')}</tr></thead><tbody>${filas}</tbody></table></div>` : (com.hojas || []).length ? '<p class="meta">Sin registros de asistencia disponibles para los titulares actuales: las hojas leídas no permiten confirmar quiénes integran hoy la comisión. Esto no significa que no tenga miembros.</p>' : `<p class="meta">Sin registros de asistencia disponibles: la comisión no ha publicado hojas de asistencia legibles${com.votaciones?.length ? ` (sí ${com.votaciones.length} votaciones)` : ''}. Esto no significa que no tenga miembros ni que no asistieran.</p>`}
      ${otros.length ? `${titulo('h3', `Titulares sin registro en las hojas completas más recientes (${otros.length})`, '<p>Figuraron como titulares en alguna hoja, pero no en las hojas completas posteriores (o figuran ahora como suplentes). Solo se afirma una baja si hay un documento que la acredite; si no, se dice únicamente que no figuran. Su asistencia se cuenta solo en las sesiones en que figuraron como titulares.</p>' + AYUDA_REGISTRO)}
      <div class="tabla"><table><thead><tr><th>Nombre</th><th>Bancada</th><th>Registro como titular</th><th class="n">Asistencia en ese registro</th><th>Situación documentada</th></tr></thead><tbody>${otros.map((m) => { const p = persona(m.id); return `<tr><td><a href="#/${c}/p/${m.id}">${esc(p.nombre)}</a></td><td><span class="punto" style="background:${d.color[p.bancada] || '#ccc'}"></span> ${esc(p.bancada)}</td><td>${registro(m, false)}${omis(m)}</td><td class="n">${pct(m.A, m.n)} <span class="meta">(${m.A} de ${m.n})</span></td><td>${situacion(m)}</td></tr>`; }).join('')}</tbody></table></div>` : ''}
      ${supl.length ? `<p><b>Suplentes que asistieron</b>: ${supl.map((m) => `<a href="#/${c}/p/${m.id}">${esc(persona(m.id).nombre)}</a> (${m.supl})`).join(', ')}.</p>` : ''}`;
    const moduloSesiones = `<h2>Sesiones (${com.sesiones.length})</h2><ul class="lista">${sesiones || '<li>Sin sesiones registradas.</li>'}</ul>`;
    const activo = /^(mds|pca)-[23]d$|^wnominate-2d$/.test(modo || '') ? 'analisis' : 'directorio';
    const modulos = [
      ['directorio', 'Directorio', moduloDirectorio],
      ['proyectos', 'Proyectos de ley', moduloProyectos],
      ['asistencia', 'Asistencia', moduloAsistencia],
      ['sesiones', `Sesiones <span class="meta">(${com.sesiones.length})</span>`, moduloSesiones],
      ['votaciones', `Votaciones <span class="meta">(${(com.votaciones || []).length})</span>`, vs.lista],
      ['analisis', 'Análisis', vs.analisis],
    ];
    despues.push(() => {
      const nav = document.getElementById('modulos-comision');
      if (!nav) return;
      const btns = [...nav.querySelectorAll('[role="tab"]')];
      const activar = (k, foco = false) => {
        const i = btns.findIndex((b) => b.dataset.modulo === k);
        if (i < 0) return;
        btns.forEach((b) => {
          const on = b.dataset.modulo === k;
          b.setAttribute('aria-selected', String(on));
          b.tabIndex = on ? 0 : -1;
          const panel = document.getElementById(`mod-com-${b.dataset.modulo}`);
          if (panel) panel.hidden = !on;
        });
        if (foco) btns[i].focus();
        window.dispatchEvent(new Event('resize'));
      };
      btns.forEach((b) => {
        b.addEventListener('click', () => activar(b.dataset.modulo));
        b.addEventListener('keydown', (ev) => {
          const i = btns.indexOf(b);
          let j = null;
          if (ev.key === 'ArrowRight') j = (i + 1) % btns.length;
          else if (ev.key === 'ArrowLeft') j = (i - 1 + btns.length) % btns.length;
          else if (ev.key === 'Home') j = 0;
          else if (ev.key === 'End') j = btns.length - 1;
          if (j === null) return;
          ev.preventDefault();
          activar(btns[j].dataset.modulo, true);
        });
      });
    });
    return `${migas(c, ['comisiones', 'Comisiones'], esc(com.nombre))}
      ${titulo('h1', esc(com.nombre), AYUDA_COMISIONES)}
      <p class="meta">${com.sesiones.length} sesiones registradas: ${a.acreditadas} celebradas acreditadas (con documentos o votaciones publicadas)${a.programadas ? `, ${a.programadas} convocadas o programadas` : ''}${a.desconocidas ? `, ${a.desconocidas} de estado desconocido (fecha pasada, nada publicado)` : ''} · ${a.nominales} con votaciones con nombres · Fuente: <a href="${esc(com.url)}">página de la comisión</a>${(com.otras || []).length ? ` (la cámara la lista también en ${com.otras.map((u, i) => `<a href="${esc(u)}">otra página${com.otras.length > 1 ? ' ' + (i + 1) : ''}</a>`).join(', ')}; aquí se reúnen las sesiones de todas)` : ''}</p>
      <p class="meta"><b>Asistencia de titulares: ${pct(a.pres, a.tit)}</b> (${a.pres} de ${a.tit} registros) · cobertura: ${coberturaTxt(a)}${a.excluidas ? `; ${a.excluidas === 1 ? 'la otra no tiene' : `las otras ${a.excluidas} no tienen`} evidencia de asistencia y queda${a.excluidas === 1 ? '' : 'n'} fuera` : ''}. Las licencias y las inasistencias justificadas no son incumplimientos: cuentan como no presentes porque el indicador mide presencia.</p>
      ${dc ? frescura(dc) : ''}
      <nav class="pestanas modulos-comision" id="modulos-comision" role="tablist" aria-label="Módulos de la comisión">${modulos.map(([k, t]) => `<button type="button" role="tab" id="tab-com-${k}" aria-controls="mod-com-${k}" aria-selected="${k === activo}" tabindex="${k === activo ? '0' : '-1'}" data-modulo="${k}">${t}</button>`).join('')}</nav>
      ${modulos.map(([k, , html]) => `<section class="modulo-com" id="mod-com-${k}" role="tabpanel" aria-labelledby="tab-com-${k}"${k === activo ? '' : ' hidden'} tabindex="0">${html}</section>`).join('')}`;
  }

  async function comisionesDe(d, m) {
    let dc;
    try { dc = await cargarComisiones(d.c); } catch { return ''; }
    const suyas = dc.comisiones.map((com) => {
      const miembro = com.miembros.find((x) => x.id === m.id);
      return [com, miembro && miembro.vigente ? miembro : undefined,
        (com.directorio || []).find((x) => x.id === m.id)];
    }).filter(([, x, dir]) => x || dir);
    if (!suyas.length) return '';
    return `${titulo('h2', 'Comisiones', '<p>Según las hojas de asistencia de las comisiones: cargo de mesa directiva según el directorio oficial publicado por la cámara (si lo hay) y, si no, en la hoja más reciente en que figura; asistencia sobre las sesiones con hoja legible en que figura como titular vigente. Las licencias cuentan como no presentes. Si la comisión aún no tiene hojas leídas, se muestra el cargo del directorio oficial.</p>')}
      <ul class="lista">${suyas.map(([com, x, dir]) => {
        if (x) return `<li><a href="#/${d.c}/comisiones/${com.id}">${esc(com.nombre)}</a> <span class="etq">${esc(x.cargo)}</span><br><span class="meta">${x.cargo === 'Suplente' ? `asistió como suplente a ${x.supl} sesión${x.supl === 1 ? '' : 'es'}` : `asistió a ${x.A} de ${x.n} sesiones (${pct(x.A, x.n)})${x.L ? ` · ${x.L} con licencia` : ''}${x.J ? ` · ${x.J} inasistencia${x.J > 1 ? 's' : ''} justificada${x.J > 1 ? 's' : ''}` : ''}${x.I ? ` · ${x.I} inasistencia${x.I > 1 ? 's' : ''} injustificada${x.I > 1 ? 's' : ''}` : ''}`}</span></li>`;
        return `<li><a href="#/${d.c}/comisiones/${com.id}">${esc(com.nombre)}</a> <span class="etq">${esc(dir.cargo)}</span><br><span class="meta">Según el directorio oficial de la comisión; sin hojas de asistencia leídas.</span></li>`;
      }).join('')}</ul>`;
  }

  // ---------- Ficha parlamentaria ----------

  const fichas = {};
  const cargarFicha = (c) => (fichas[c] = fichas[c] || fetch(`datos/${c}-ficha.json`, { cache: 'no-cache' }).then((r) => r.json()));
  let mediosDatos;
  const cargarMedios = () => (mediosDatos = mediosDatos || fetch('datos/medios.json', { cache: 'no-cache' }).then((r) => r.json()).catch(() => ({ por: {} })));
  const PESTANAS = [['resumen', 'Resumen'], ['votaciones', 'Votaciones'], ['trayectoria', 'Trayectoria'], ['actividad', 'Actividad legislativa'], ['despacho', 'Despacho'], ['discursos', 'Discursos'], ['medios', 'Medios'], ['visitas', 'Visitas']];
  const filtrosFicha = JSON.parse(sessionStorage.getItem('ushnu-filtros') || '{}');  // se conservan al navegar
  const guardarFiltros = () => sessionStorage.setItem('ushnu-filtros', JSON.stringify(filtrosFicha));
  const soles = (x) => 'S/ ' + x.toLocaleString('es-PE', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const mes = (ym) => { const [y, m] = ym.split('-'); return `${MESES[m - 1]} de ${y}`; };
  const largo = (t, n = 150) => (t.length > n ? `<details class="largo"><summary>${esc(corto(t, n))}</summary>${esc(t)}</details>` : esc(t));
  const leido = (f) => (f ? new Date(f).toLocaleDateString('es-PE', { dateStyle: 'long', timeZone: 'America/Lima' }) : '');

  function bancadaEn(m, f) { const t = m.tramos.find((t) => t.desde <= f && f <= t.hasta) || m.tramos[m.tramos.length - 1]; return t ? t.sigla : ''; }

  function cabecera(d, m) {
    const ult = d.eventos.length ? d.eventos[d.eventos.length - 1].fecha : '';
    const b = bancadaEn(m, ult);
    return `<header class="ficha-cab">${avatar(m, 96)}<div>
      <h1>${esc(m.nombre)}</h1>
      <p>${CAMARAS[d.c] === 'Senado' ? 'Senador(a)' : 'Diputado(a)'} por ${esc(m.representa || m.distrito)}${m.periodo ? ' · mandato ' + esc(m.periodo) : ''}${m.condicion_oficial ? ' · ' + esc(m.condicion_oficial) : ''}</p>
      <dl class="ficha-dl">
        <div><dt>Grupo parlamentario</dt><dd><span class="punto" style="background:${d.color[b] || '#ccc'}"></span> ${esc(nombreSigla(d, b))} <span class="meta">al ${ult ? fecha(ult) : '—'}, según las actas</span></dd></div>
        <div><dt>Organización política con que fue elegido</dt><dd>${esc(m.partido || '—')}${m.votacion ? ` <span class="meta">· ${m.votacion.toLocaleString(NUM)} votos</span>` : ''}</dd></div>
      </dl>
      <p class="meta">Fuente: <a href="${esc(m.link)}">ficha oficial de la cámara</a>${m.ficha_leida ? `, leída el ${leido(m.ficha_leida)}` : ''}. El grupo parlamentario es la bancada en el Congreso; la organización política es el partido por el que postuló.</p>
    </div></header>`;
  }

  async function parlamentario(c, id, pestana) {
    const d = await cargar(c);
    const i = d.idx[id], m = d.parlamentarios[i];
    if (!m) return noHay();
    const tab = PESTANAS.some(([k]) => k === pestana) ? pestana : 'resumen';
    const nav = `<nav class="pestanas" aria-label="Secciones de la ficha">${PESTANAS.map(([k, t]) => `<a href="#/${c}/p/${id}/${k}"${k === tab ? ' aria-current="page"' : ''}>${t}</a>`).join('')}</nav>`;
    let cuerpo;
    try {
      cuerpo = await { resumen: resumenFicha, votaciones: votacionesFicha, trayectoria, actividad, despacho, discursos, medios: mediosFicha, visitas }[tab](d, i, m);
    } catch (err) {
      cuerpo = `<p>No se pudieron cargar los datos de esta pestaña (${esc(err.message)}).</p>`;
    }
    const p = PESTANAS.find(([k]) => k === tab);
    return `${ruta([['#/', 'Inicio'], [`#/${c}`, CAMARAS[c]], [`#/${c}/parlamentarios`, 'Parlamentarios'], [null, esc(m.nombre)]])}${cabecera(d, m)}${nav}<section class="ficha-cuerpo">${cuerpo}</section>`;
  }

  async function resumenFicha(d, i, m) {
    const f = await cargarFicha(d.c);
    const asis = d.eventos.filter((e) => ordinaria(e) && e.v[i] !== '-');
    const vots = d.votaciones.filter((e) => e.v[i] !== '-');
    const per = (es) => (es.length ? `del ${fecha(es[0].fecha)} al ${fecha(es[es.length - 1].fecha)}` : 'sin registros');
    const emitidos = (m.votos.S || 0) + (m.votos.N || 0) + (m.votos.A || 0);
    const ini = f.actividad[m.id] || [];
    return `<h2 class="sr">Resumen</h2>
      <ul class="indicadores">
        <li><b>${pct(m.asis.p, m.asis.n)}</b> asistencia<span>${m.asis.p} presentes de ${m.asis.n} llamados de asistencia en que figura (${m.asis.l} con licencia, ${m.asis.a} ausente) · ${per(asis)}</span></li>
        <li><b>${emitidos}</b> votos emitidos<span>Sí, No o Abstención en ${vots.length} votaciones en que figura · ${per(vots)}</span></li>
        <li><b>${pct(m.coinc, m.compar)}</b> coincidencia con su bancada<span>votó como la mayoría del resto de su bancada en ${m.coinc} de ${m.compar} votaciones con mayoría definida · mismo periodo</span></li>
        <li><b>${ini.length}</b> iniciativas firmadas<span>proyectos de ley del periodo 2026–2031 con su firma, según el SPLEY · al ${leido(f.actualizado)}</span></li>
      </ul>
      <p class="meta">Fuente: actas de asistencia y votación de la cámara · <a href="#/${d.c}/datos">datos y metodología</a></p>
      ${await comisionesDe(d, m)}
      ${seccionParecidos(d, i)}
      ${titulo('h2', 'Bancada en cada periodo', '<p>Según la bancada impresa en cada acta; las fechas son las de la primera y la última acta con esa bancada.</p><p>La asistencia cuenta las licencias como no presentes. La coincidencia con su bancada compara su voto con la mayoría del resto de su bancada, solo en votaciones donde esa mayoría está definida.</p>')}
      <ol class="linea">${m.tramos.map((t) => `<li><span class="punto" style="background:${d.color[t.sigla] || '#ccc'}"></span> ${esc(nombreSigla(d, t.sigla))}: del ${fecha(t.desde)} al ${fecha(t.hasta)}</li>`).join('') || '<li>Sin registros.</li>'}</ol>
      <h2>Últimas votaciones</h2>${tablaVotos(d, i, vots.slice(-5).reverse())}
      <p class="meta"><a href="#/${d.c}/p/${m.id}/votaciones">Ver las ${vots.length} votaciones con filtros</a></p>`;
  }

  const catVoto = (v) => (LICENCIA.includes(v) ? 'Licencia' : VOTO[v][0]);
  function tablaVotos(d, i, es, id = '') {
    const filas = es.map((e) => {
      const su = e.v[i];
      const may = 'SNA'.includes(su) ? mayoria(d, e, d.sigla(e, i), i) : null;
      const mayTxt = may ? VOTO[may][0] : 'SNA'.includes(su) ? 'Sin mayoría clara' : '—';
      return `<tr data-voto="${esc(catVoto(su))}" data-q="${esc(norm(`${e.asunto} ${e.fecha}`))}"><td class="nowrap">${fechaCorta(e.fecha)}, ${e.hora}</td><td><a href="#/${d.c}/v/${e.id}">${largo(legible(e.asunto, e.presidente) || 'Votación', 110)}</a></td><td>${VOTO[su][0]}</td><td>${mayTxt}</td></tr>`;
    }).join('');
    return `<div class="tabla"><table${id ? ` id="${id}"` : ''}><thead><tr><th>Fecha</th><th>Asunto</th><th>Su voto</th><th>Mayoría de su bancada</th></tr></thead><tbody>${filas || '<tr><td colspan="4" class="meta">Ninguna votación con este filtro.</td></tr>'}</tbody></table></div>`;
  }

  async function votacionesFicha(d, i, m) {
    const vots = d.votaciones.filter((e) => e.v[i] !== '-');
    if (!vots.length) return '<p>No hay votaciones nominales de este parlamentario en el periodo.</p>';
    const cats = [...new Set(vots.map((e) => catVoto(e.v[i])))].sort((a, b) => a.localeCompare(b, 'es'));
    despues.push(() => montarFiltroTabla('vot', ['voto'], 5));
    return `${titulo('h2', `Sus votaciones (${vots.length})`, '<p>Su voto en cada votación nominal en que figura. «Mayoría de su bancada» compara con el resto de su bancada en esa votación; si no hay mayoría clara o no votó Sí, No o Abstención, no se compara.</p>')}
      <div class="filtros" id="vot-filtros"><input type="search" data-f="q" placeholder="Buscar en el asunto o la fecha" aria-label="Buscar votaciones">
        <label>Su voto <select data-f="voto"><option value="">Todos</option>${cats.map((c) => `<option value="${esc(c)}">${esc(c)}</option>`).join('')}</select></label>
        <span class="meta" data-cuenta></span></div>
      ${tablaVotos(d, i, vots.slice().reverse(), 'vot-tabla')}
      <nav class="paginas" id="vot-paginas" aria-label="Páginas de votaciones"></nav>`;
  }

  async function trayectoria(d, i, m) {
    const [f, hoja] = await Promise.all([cargarFicha(d.c),
      import('./trayectoria.js?v=11').then((t) => t.cargar(d.c, m.id, esc, fecha))
        .catch(() => ({ cuerpo: '', fuentes: '<li class="meta">No se pudo cargar la hoja de vida electoral.</li>' }))]);
    const fuenteF = `<a href="${esc(m.link)}">ficha oficial</a>${m.ficha_leida ? `, ${leido(m.ficha_leida)}` : ''}`;
    const filas = [
      ['Periodo parlamentario', m.periodo], ['Condición', m.condicion_oficial], ['Representa a', m.representa],
      ['Organización política', m.partido], ['Votación obtenida', m.votacion ? m.votacion.toLocaleString(NUM) : ''],
      ['Grupo parlamentario (según la ficha)', m.grupo],
    ].filter(([, v]) => v).map(([k, v]) => `<tr><th scope="row">${k}</th><td>${esc(v)}</td><td>Publicado por la cámara</td><td>${fuenteF}</td></tr>`).join('');
    const tramos = m.tramos.map((t) => `<tr><th scope="row">Grupo parlamentario</th><td>${esc(nombreSigla(d, t.sigla))}, del ${fecha(t.desde)} al ${fecha(t.hasta)}</td><td>Comprobado en las actas</td><td><a href="#/${d.c}/sesion/${t.desde}">actas del ${fecha(t.desde)}</a></td></tr>`).join('');
    const cg = f.cargos[m.id];
    const cargos = cg ? cg.filas.slice().sort((a, b) => (b.estado === 'Activo') - (a.estado === 'Activo') || b.desde.localeCompare(a.desde)).map((x) => `<tr><td>${esc(x.organo)}<br><span class="meta">${esc(x.tipo)}</span></td><td>${esc(x.cargo)}</td><td>${x.desde ? fecha(x.desde) : '—'}</td><td>${x.hasta ? fecha(x.hasta) : '—'}</td><td>${esc(x.estado)}</td></tr>`).join('') : '';
    const bio = f.bios[m.id];
    return `<h2>Datos oficiales</h2>
      <div class="tabla"><table><thead><tr><th>Dato</th><th>Valor</th><th>Tipo</th><th>Fuente y fecha</th></tr></thead><tbody>${filas}</tbody></table></div>
      <h2>Comisiones y cargos</h2>
      ${cg ? `<div class="tabla"><table><thead><tr><th>Órgano o comisión</th><th>Cargo</th><th>Desde</th><th>Hasta</th><th>Estado</th></tr></thead><tbody>${cargos}</tbody></table></div>
        <p class="meta">Publicado por la cámara en <a href="${esc(cg.url)}">«Cargos» de su ficha</a>, leído el ${leido(cg.leido)}. «Hasta» es el fin previsto del cargo.</p>` : '<p class="meta">La cámara no publica cargos para este parlamentario.</p>'}
      ${tramos ? `<h2>Grupo parlamentario en las actas</h2><div class="tabla"><table><thead><tr><th>Dato</th><th>Grupo y periodo observado</th><th>Tipo</th><th>Fuente</th></tr></thead><tbody>${tramos}</tbody></table></div>` : ''}
      <div class="trayectoria-djhv">${hoja.cuerpo}</div>
      ${bio ? `<h2>Biografía</h2><details class="bio"><summary>Biografía publicada por la cámara (${bio.parrafos.length} párrafos) · declarada, no verificada por Ushnu</summary>${bio.parrafos.map((p) => `<p>${esc(p)}</p>`).join('')}<p class="meta">Fuente: <a href="${esc(bio.link)}">ficha oficial</a>, modificada el ${leido(bio.modificado)}.</p></details>` : ''}
      <h2>Fuentes</h2>
      <ul class="fuentes-tray"><li>Datos, cargos y grupo parlamentario: ${fuenteF}.</li>${hoja.fuentes}</ul>`;
  }

  const ROL_TXT = { 'autor principal': 'Autor principal', coautor: 'Coautor', adherente: 'Adherente', firmante: 'Firmante' };
  function enlaceSpley(p) { return `https://wb2server.congreso.gob.pe/spley-portal/#/${p.camara === 'senado' ? 'senado' : p.camara === 'diputados' ? 'diputados' : 'congreso'}/expediente/2026/${p.numero}`; }

  async function actividad(d, i, m) {
    const f = await cargarFicha(d.c);
    const ini = (f.actividad[m.id] || []).map(([id, rol, pos, n]) => ({ id, rol, pos, n, ...f.proyectos[id] }));
    if (!ini.length) return '<p>No hay proyectos de ley del periodo 2026–2031 con su firma en el SPLEY.</p>';
    const ETAPA_TXT = d.iniciativas.proyectos.etapas_nombre;
    const etapas = Object.keys(ETAPA_TXT).map((k) => [k, ini.filter((p) => p.sit[0] === k).length]).filter(([, n]) => n);
    const roles = [...new Set(ini.map((p) => p.rol))];
    despues.push(() => montarFiltroTabla('act', ['rol', 'etapa']));
    const fil = ini.sort((a, b) => b.fecha.localeCompare(a.fecha) || b.numero - a.numero).map((p) => `<tr data-rol="${esc(p.rol)}" data-etapa="${p.sit[0]}" data-q="${esc(norm(p.titulo + ' ' + p.numero + ' ' + p.mecanismo))}">
      <td><a href="${enlaceIni('pl', p.id)}">${p.numero}/2026</a><br><span class="meta">${fecha(p.fecha)} · <a href="${enlaceSpley(p)}">SPLEY</a></span></td>
      <td>${largo(p.titulo)}${p.acumulados.length ? `<br><span class="meta">Acumula: ${p.acumulados.map(([a, t]) => `<a href="${enlaceIni('pl', a)}" title="${esc(t)}">${esc(a)}</a>`).join(', ')}</span>` : ''}</td>
      <td class="meta">No disponible</td>
      <td>${esc(p.mecanismo)}</td>
      <td>${celdaEtapa(p.sit, ETAPA_TXT)}</td>
      <td>${ROL_TXT[p.rol] || esc(p.rol)}${p.n > 1 ? `<br><span class="meta">${p.pos}.ª de ${p.n} firmas</span>` : ''}</td></tr>`).join('');
    const met = `<p>${AYUDA_ETAPA}</p>
        <p><b>Qué propone</b> es el título oficial: el texto del proyecto (el articulado) solo se consulta en el expediente del SPLEY, que exige un código de acceso que la página genera para cada visita. Por eso no hay resumen del articulado ni se dice <b>a quién afecta</b>: eso no se puede afirmar a partir del título.</p>
        <p><b>Mecanismo</b> es una clasificación automática por reglas sobre el título (${esc(f.clasificacion)}): indicativa y revisable. «Sin clasificar» significa que ninguna regla aplicó.</p>
        <p><b>Rol</b>: ${f.roles_spley ? 'el que el SPLEY asigna a cada firmante (autor principal, coautor o adherente)' : 'autor principal si firma solo; si no, «firmante»'}. El orden de las firmas es el de la lista de autores del SPLEY. <b>Acumula</b>: proyectos que se tramitan juntos con este.</p>`;
    return `${titulo('h2', 'Proyectos de ley', met)}<ul class="indicadores pequenos">${etapas.map(([k, n]) => `<li><b>${n}</b> ${minuscula(ETAPA_TXT[k])}</li>`).join('')}</ul>
      <p class="meta">${ini.length} proyectos de ley del periodo 2026–2031 con su firma, según el <a href="https://wb2server.congreso.gob.pe/spley-portal/">SPLEY</a> (${leido(f.actualizado)}).</p>
      <div class="filtros" id="act-filtros"><input type="search" data-f="q" placeholder="Buscar en el título o el número" aria-label="Buscar iniciativas">
        <label>Rol <select data-f="rol"><option value="">Todos</option>${roles.map((r) => `<option value="${esc(r)}">${ROL_TXT[r] || esc(r)}</option>`).join('')}</select></label>
        <label>Etapa <select data-f="etapa"><option value="">Todas</option>${etapas.map(([k]) => `<option value="${k}">${ETAPA_TXT[k]}</option>`).join('')}</select></label>
        <span class="meta" data-cuenta></span></div>
      <div class="tabla"><table id="act-tabla"><thead><tr><th>Iniciativa</th><th>Qué propone <span class="meta">(según el título)</span></th><th>A quién afecta</th><th>Mecanismo <span class="meta">(indicativo)</span></th><th>Etapa</th><th>Rol</th></tr></thead><tbody>${fil}</tbody></table></div>`;
  }

  // Paginación en el navegador: «Mostrar» cuántos y páginas. Oculta los elementos que no van en la página.
  function paginador(nav, porInicial = 10) {
    const opciones = [...new Set([porInicial, 5, 10, 15, 25, 50])].sort((a, b) => a - b);
    let por = porInicial, pag = 0, items = [];
    const pintar = () => {
      const total = Math.max(1, Math.ceil(items.length / por));
      pag = Math.min(pag, total - 1);
      const desde = pag * por, hasta = Math.min(items.length, desde + por);
      items.forEach((x, k) => { x.hidden = k < desde || k >= hasta; });
      const num = (x) => x.toLocaleString(NUM);
      nav.innerHTML = `<span class="meta">${items.length ? `${num(desde + 1)}–${num(hasta)} de ${num(items.length)}` : 'Ninguno'}</span>
        <label class="meta">Mostrar <select aria-label="Elementos por página">${opciones.map((n) => `<option${n === por ? ' selected' : ''}>${n}</option>`).join('')}</select></label>
        ${total > 1 ? `<button type="button" data-pag="0" ${pag ? '' : 'disabled'} aria-label="Primera página">«</button><button type="button" data-pag="${pag - 1}" ${pag ? '' : 'disabled'}>‹ Anterior</button>
          <span>Página ${pag + 1} de ${total}</span>
          <button type="button" data-pag="${pag + 1}" ${pag < total - 1 ? '' : 'disabled'}>Siguiente ›</button><button type="button" data-pag="${total - 1}" ${pag < total - 1 ? '' : 'disabled'} aria-label="Última página">»</button>` : ''}`;
    };
    nav.addEventListener('click', (ev) => {
      const b = ev.target.closest('[data-pag]');
      if (!b || b.disabled) return;
      pag = +b.dataset.pag; pintar();
    });
    nav.addEventListener('change', (ev) => {
      if (ev.target.tagName !== 'SELECT') return;
      por = +ev.target.value; pag = 0; pintar();
    });
    return { aplicar(xs, reiniciar = false) { items = xs; if (reiniciar) pag = 0; pintar(); } };
  }

  function montarFiltroTabla(clave, campos, por) {
    const caja = document.getElementById(clave + '-filtros'), tabla = document.getElementById(clave + '-tabla');
    if (!caja || !tabla) return;
    const navPag = document.getElementById(clave + '-paginas');
    const pag = por && navPag ? paginador(navPag, por) : null;
    const est = (filtrosFicha[clave] = filtrosFicha[clave] || {});
    const ctrls = [...caja.querySelectorAll('[data-f]')];
    ctrls.forEach((el) => { if (est[el.dataset.f] !== undefined && [...(el.options || [{ value: est[el.dataset.f] }])].some((o) => o.value === est[el.dataset.f])) el.value = est[el.dataset.f]; });
    const aplicar = () => {
      ctrls.forEach((el) => { est[el.dataset.f] = el.value; });
      guardarFiltros();
      const q = norm((est.q || '').trim());
      const visibles = [];
      const filas = tabla.tBodies[0].rows;
      for (const tr of filas) {
        const ok = (!q || tr.dataset.q.includes(q)) && campos.every((k) => !est[k] || tr.dataset[k] === est[k]);
        tr.hidden = !ok;
        if (ok) visibles.push(tr);
      }
      if (pag) pag.aplicar(visibles, true);
      caja.querySelector('[data-cuenta]').textContent = `${visibles.length} de ${filas.length}`;
    };
    ctrls.forEach((el) => el.addEventListener('input', aplicar));
    aplicar();
  }

  function mediana(xs) { const s = xs.slice().sort((a, b) => a - b), k = s.length >> 1; return s.length ? (s.length % 2 ? s[k] : (s[k - 1] + s[k]) / 2) : 0; }

  async function despacho(d, i, m) {
    const f = await cargarFicha(d.c), dp = f.despacho, filas = dp.personal[m.id] || [];
    const TOT = 4 + dp.conceptos.indexOf('total');
    const meses = dp.publicados;
    const porMes = meses.map((ym) => {
      const r = filas.filter((x) => x[0] === ym);
      const otros = Object.values(dp.personal).map((rs) => rs.filter((x) => x[0] === ym).reduce((a, x) => a + x[TOT], 0)).filter((x) => x > 0);
      return { ym, n: r.length, total: r.reduce((a, x) => a + x[TOT], 0), med: mediana(otros), nDesp: otros.length };
    });
    const sinPub = dp.meses.filter((x) => !meses.includes(x));
    const ult = meses[meses.length - 1];
    const sel = (filtrosFicha.despMes && meses.includes(filtrosFicha.despMes)) ? filtrosFicha.despMes : ult;
    despues.push(() => { const s = document.getElementById('desp-mes'); if (s) s.addEventListener('change', () => { filtrosFicha.despMes = s.value; guardarFiltros(); rutear(); }); });
    const delMes = filas.filter((x) => x[0] === sel).sort((a, b) => b[TOT] - a[TOT]);
    return `${titulo('h2', 'Personal del despacho', `
        <p>Es el <b>ingreso mensual bruto</b> que el Congreso reporta por cada trabajador: remuneración más honorarios, incentivos, gratificación y otros beneficios, tal como figuran en el portal. <b>No es el gasto total del despacho</b>: no incluye aportes del empleador (EsSalud), CTS, bienes ni servicios. No se anualiza ni se suponen bonificaciones que el mes no reporte.</p>
        <p>La comparación usa solo despachos de la misma cámara, el mismo mes y los mismos conceptos. Un importe de S/ 0 suele ser una alta o baja a mitad de mes. Los meses anteriores a agosto de 2026 corresponden al periodo anterior y no se muestran.</p>
        <p>La atribución es por el nombre del parlamentario en la dependencia; los nombres del personal son los que publica el portal, y una coincidencia de nombre con otra persona no prueba que sea la misma.</p>`)}
      <p class="meta">Fuente: <a href="${dp.fuente}">Portal de Transparencia Estándar</a>, Congreso de la República, sección Personal (régimen 728 y CAS). Se atribuye al despacho el personal cuya dependencia es el nombre del parlamentario.</p>
      <div class="tabla"><table><thead><tr><th>Mes</th><th class="n">Personas</th><th class="n">Ingresos reportados</th><th class="n">Mediana de los despachos de ${CAMARAS[d.c]}</th></tr></thead><tbody>
      ${porMes.map((x) => `<tr><td>${mes(x.ym)}</td><td class="n">${x.n}</td><td class="n">${x.n ? soles(x.total) : '—'}</td><td class="n">${soles(x.med)} <span class="meta">(${x.nDesp} despachos)</span></td></tr>`).join('')}
      ${sinPub.map((ym) => `<tr><td>${mes(ym)}</td><td colspan="3" class="meta">El Congreso aún no publica la planilla de este mes</td></tr>`).join('')}</tbody></table></div>
      <h2>Detalle de ${sel ? mes(sel) : '—'}</h2>
      <div class="filtros"><label>Mes <select id="desp-mes">${meses.map((ym) => `<option value="${ym}"${ym === sel ? ' selected' : ''}>${mes(ym)}</option>`).join('')}</select></label></div>
      ${delMes.length ? `<div class="tabla"><table><thead><tr><th>Nombre</th><th>Cargo</th><th>Régimen</th><th class="n">Remuneración</th><th class="n">Otros conceptos</th><th class="n">Total reportado</th></tr></thead><tbody>
        ${delMes.map((x) => `<tr><td>${esc(x[1])}</td><td>${esc(x[2])}</td><td>${esc(x[3])}</td><td class="n">${soles(x[4])}</td><td class="n">${soles(x[TOT] - x[4])}</td><td class="n">${soles(x[TOT])}${x[TOT + 1] ? `<br><span class="meta">${esc(x[TOT + 1])}</span>` : ''}</td></tr>`).join('')}</tbody></table></div>` : '<p>No hay personal atribuido a este despacho en ese mes.</p>'}`;
  }

  async function discursos(d, i, m) {
    let datos = { discursos: [] };
    try {
      const r = await fetch(`datos/discursos/${d.c}/${m.id}.json`, { cache: 'no-cache' });
      if (r.ok) datos = await r.json();
    } catch { /* sin datos de discursos: se muestra el estado vacío */ }
    const lista = datos.discursos || [];
    const minimo = datos.minimo_por_defecto ?? 0;
    const ayuda = `<p>Intervenciones de ${esc(m.nombre)} en el Pleno, según la transcripción del Diario de los Debates. El filtro de mínimo de palabras empieza en <b>${minimo} palabras</b>; puedes cambiarlo para ver intervenciones más breves. Lo que dijo al presidir la sesión se cuenta aparte. Cada discurso enlaza a su pasaje en la transcripción, también si habló en la otra cámara; el texto es literal y puede contener marcas de la conversión del PDF.</p>`;
    if (!lista.length) return `${titulo('h2', 'Discursos', ayuda)}<p class="meta">No se registraron intervenciones de este parlamentario en las sesiones publicadas del Diario de los Debates.</p>`;
    despues.push(() => montarDiscursos(d, lista, minimo));
    const [otras, presidiendo] = presidencia(lista);
    return `${titulo('h2', `Discursos (${miles(otras)}${presidiendo ? ` sin presidir y ${miles(presidiendo)} al presidir la sesión` : ''})`, ayuda)}
      <div class="filtros" id="disc-filtros">
        <input type="search" id="disc-q" placeholder="Buscar por tema, fecha, sesión o texto" aria-label="Buscar discursos">
        ${presidiendo ? `<label class="meta">Intervenciones <select id="disc-rol">${opcionesPresidencia(lista)}</select></label>` : ''}
        <label class="meta">Mínimo de palabras <input type="number" id="disc-min" value="${minimo}" min="0" step="10"></label>
        <button type="button" class="boton-texto" id="disc-limpiar">Quitar filtros</button>
      </div>
      <p class="meta" id="disc-cuenta"></p>
      <div id="disc-lista"></div>`;
  }

  function montarDiscursos(d, lista, minimo = 0) {
    const caja = document.getElementById('disc-lista'), campo = document.getElementById('disc-q'), cuenta = document.getElementById('disc-cuenta');
    const minCampo = document.getElementById('disc-min'), rol = document.getElementById('disc-rol');
    if (!caja || !campo || !minCampo) return;
    const claves = lista.map((x) => norm(`${x.fecha} ${x.sesion || ''} ${x.tema || ''} ${x.texto || ''}`));
    const pintar = () => {
      const q = norm(campo.value.trim());
      const min = minCampo.value === '' ? 0 : Math.max(0, Number(minCampo.value) || 0);
      const vis = lista.filter((x, k) => x.palabras >= min && (!q || claves[k].includes(q)) && pasaPresidencia(x, rol?.value));
      cuenta.textContent = cuentaIntervenciones(vis, lista);
      caja.innerHTML = vis.map((x) => `<article class="intervencion discurso">
        <div class="intervencion__cuerpo">
          <div class="discurso__cab"><b><a href="${enlaceAlDiario(x)}">Sesión del ${fecha(x.fecha)}</a></b>${x.camara !== d.c ? `<span class="meta">${CAMARAS[x.camara]}</span>` : ''}${alPresidir(x) ? '<span class="meta">Al presidir la sesión</span>' : ''}</div>
          <p class="meta">${x.tema ? `${esc(x.tema)} · ` : ''}${x.palabras.toLocaleString(NUM)} palabras · <a href="${esc(x.url_pdf || '#')}" target="_blank" rel="noopener">Diario de los Debates (PDF)</a></p>
          ${cuerpoDiscurso(x.texto, campo.value)}
        </div>
      </article>`).join('') || '<p class="meta">Ningún discurso coincide con los filtros.</p>';
      activarIntervenciones(caja);
    };
    campo.addEventListener('input', pintar);
    minCampo.addEventListener('input', pintar);
    rol?.addEventListener('change', pintar);
    document.getElementById('disc-limpiar')?.addEventListener('click', () => {
      campo.value = ''; minCampo.value = minimo; if (rol) rol.value = ''; pintar(); campo.focus();
    });
    pintar();
  }

  const TIPO_MEDIO = { noticia: 'Noticia', entrevista: 'Entrevista', video: 'Video', audio: 'Audio' };
  async function mediosFicha(d, i, m) {
    const md = await cargarMedios();
    const lista = (md.por && md.por[m.id]) || [];
    const ayuda = `<p>Notas del <b>Centro de Noticias del Congreso</b> y de medios de prensa, radio y TV (<b>América Noticias</b>, <b>ATV Noticias</b>, <b>Canal N</b>, <b>El Comercio</b>, <b>Exitosa</b>, <b>La República</b>, <b>Latina Noticias</b>, <b>Panamericana</b>, <b>RPP Noticias</b>, <b>TV Perú Noticias</b> y otros), incluidas sus cuentas de X/Twitter, que mencionan a este parlamentario. Cada entrada enlaza a la fuente original; no se copia el texto íntegro. El <b>tipo</b> (noticia, entrevista, video o audio) es una clasificación automática por palabras del título y la fuente, indicativa y revisable.</p>
      <p class="meta">Las menciones se emparejan por nombre completo contra el padrón: nombre de pila más primer apellido, o apellidos completos, y se descartan las variantes compartidas por dos parlamentarios. Una mención ambigua o un homónimo fuera del padrón puede quedar fuera; una ausencia no significa que no haya aparecido en otros medios.</p>`;
    if (!lista.length) {
      return `${titulo('h2', 'Medios', ayuda)}<p class="meta">No se han encontrado noticias ni entrevistas de este parlamentario en las fuentes consultadas${md.actualizado ? ` (actualizado el ${leido(md.actualizado)})` : ''}.</p>`;
    }
    const fila = (x) => `<li><span class="meta">${fecha(x.f)} · ${esc(x.m)} · <span class="medios-tipo medios-tipo--${esc(x.t)}">${TIPO_MEDIO[x.t] || esc(x.t)}</span></span><br>
      <a href="${esc(x.u)}" target="_blank" rel="noopener noreferrer">${esc(x.ti)}</a>${x.r && x.r !== x.ti ? `<br><span class="meta">${esc(x.r)}</span>` : ''}</li>`;
    const primeras = lista.slice(0, 6), resto = lista.slice(6);
    const fuentes = [...new Set(lista.map((x) => x.m))].join(', ');
    return `${titulo('h2', `Medios y entrevistas (${lista.length})`, ayuda)}
      <p class="meta">Fuentes con menciones: ${esc(fuentes)} · ordenado de más reciente a más antiguo${md.actualizado ? ` · actualizado el ${leido(md.actualizado)}` : ''}.</p>
      <ol class="medios-lista">${primeras.map(fila).join('')}</ol>
      ${resto.length ? `<details class="medios-mas"><summary>Ver las ${resto.length} menciones restantes</summary><ol class="medios-lista">${resto.map(fila).join('')}</ol></details>` : ''}`;
  }

  const REL_TXT = { reunion: 'Con el parlamentario', despacho: 'Con su despacho' };
  async function visitas(d, i, m) {
    const f = await cargarFicha(d.c), vi = f.visitas, cob = vi.cobertura.filter((x) => x.leido);
    const desde = cob.length ? cob[0].desde : '', hasta = cob.length ? cob[cob.length - 1].hasta : '';
    if (!cob.length) return '<p>No hay datos del registro de visitas.</p>';
    const r = vi.resumen[m.id];
    const periodo = `del ${fecha(desde)} al ${fecha(hasta)}`;
    if (!r) return `<p><b>Sin registros atribuidos</b> en el registro de visitas del Congreso ${periodo}: ninguna visita figura con este parlamentario como anfitrión ni en su despacho. Eso no equivale a cero reuniones (pudo haberlas fuera de los edificios del Congreso).</p>`;
    const datos = await fetch(`datos/visitas/${d.c}/${m.id}.json`, { cache: 'no-cache' }).then((x) => x.json());
    const filas = datos.filas.slice().reverse();  // más recientes primero
    despues.push(() => montarVisitas(filas));
    const dias = [...new Set(filas.map((x) => x[0]))];  // descendente
    const porMes = {};
    dias.forEach((f) => (porMes[f.slice(0, 7)] = porMes[f.slice(0, 7)] || []).push(f));
    const opciones = (sel) => Object.entries(porMes).map(([ym, fs]) => `<optgroup label="${mes(ym)}">${fs.map((f) => `<option value="${f}"${f === sel ? ' selected' : ''}>${fecha(f)}</option>`).join('')}</optgroup>`).join('');
    return `<p class="meta"><a href="#/${d.c}/visitas/b/${encodeURIComponent(m.bancada)}">Visitas de su bancada</a> · <a href="#/${d.c}/visitas">Visitas de la cámara</a>.</p>
      ${titulo('h2', 'Registro de visitas', `
        <p><b>Con el parlamentario</b>: el registro lo nombra como la persona visitada (cargo senador o diputado). <b>Con su despacho</b>: la visita fue a la unidad que lleva su nombre y la recibió su personal. El registro solo anota el ingreso al edificio y a quién se visita; el motivo es el que declaró el visitante (a menudo «Normal» o «Reunión»).</p>
        <p><b>Entidades y visitantes más frecuentes</b>: se cuentan los ingresos del periodo y del tipo elegidos. Las variantes de una misma entidad se unen: siglas («MEF», «MINSA») con su nombre completo, sin el prefijo «Entidad pública –», sin tildes ni signos ni palabras como «de» o «la», y erratas en una sola palabra («Ministerio de Slaud»). No se unen nombres que difieren en algo más (otra provincia, otro sindicato), así que alguna variante puede quedar aparte. Se omiten las vacías o «sin institución». Al pulsar una entidad se ven todas sus variantes; la tabla muestra la entidad tal como se escribió. Los visitantes se cuentan por nombre: dos personas homónimas se sumarían. Varias visitas no indican qué se trató.</p>
        <p>No se publican los números de documento de los visitantes. «Sin registros» no es lo mismo que «cero visitas»: el registro no cubre reuniones fuera de los edificios del Congreso.</p>`)}<ul class="indicadores pequenos"><li><b>${r[0]}</b> visitas registradas con el parlamentario</li><li><b>${r[1]}</b> a su despacho, recibidas por su personal</li><li><b>${r[2]}</b> eventos organizados en su despacho</li></ul>
      <p class="meta">Fuente: <a href="https://wb2server.congreso.gob.pe/regvisitastransparencia/">Registro de visitas del Congreso</a>, ${periodo}. Cada fila es un ingreso registrado en un edificio del Congreso con la persona o la unidad que la recibió; no dice qué se trató ni prueba influencia alguna.</p>
      <div class="filtros" id="vis-filtros">
        <label>Desde <select data-f="desde">${opciones(dias[dias.length - 1])}</select></label>
        <label>Hasta <select data-f="hasta">${opciones(dias[0])}</select></label>
        <label>Con <select data-f="rel"><option value="">Todas</option><option value="reunion">el parlamentario</option><option value="despacho">su despacho</option></select></label>
        <input type="search" data-f="q" placeholder="Buscar visitante, entidad o motivo" aria-label="Buscar visitas">
        <button type="button" class="boton-texto" data-vis="limpiar">Quitar filtros</button></div>
      <div class="vis-tops" id="vis-tops"></div>
      <div class="tabla"><table id="vis-tabla"><thead><tr><th>Fecha</th><th>Hora</th><th>Visitante</th><th>Entidad declarada</th><th>Motivo</th><th>Recibido por</th><th>Lugar</th></tr></thead><tbody></tbody></table></div>
      <nav class="paginas" id="vis-paginas" aria-label="Páginas de visitas"></nav>
      <p class="meta"><a href="datos/visitas/${d.c}/${m.id}.json">Descargar todas las visitas (JSON)</a></p>
      ${datos.eventos.length ? `<h2>Eventos y ceremonias</h2><p class="meta">Invitaciones masivas registradas en su despacho: se muestra cuántos invitados ingresaron, no sus nombres.</p>
        <div class="tabla"><table><thead><tr><th>Fecha</th><th>Evento</th><th>Lugar</th><th class="n">Invitados registrados</th></tr></thead><tbody>${datos.eventos.slice().reverse().map((e) => `<tr><td>${e[0]}</td><td>${largo(e[1], 110)}</td><td class="meta">${esc(e[2])}</td><td class="n">${e[3]}</td></tr>`).join('')}</tbody></table></div>` : ''}`;
  }

  // Visitas: filtros, cinco más frecuentes y páginas de 25, todo en el navegador (el JSON ya trae todas).
  const SIN_ENTIDAD = /^(|-+|\.+|s\.?\/?\s?[in]\.?|sin|sin institucion|ningun[ao]?|particular|independiente|no|no aplica|n\/a|na)$/;
  function montarVisitas(filas) {
    const caja = document.getElementById('vis-filtros'), cuerpo = document.querySelector('#vis-tabla tbody');
    if (!caja || !cuerpo) return;
    const POR = 25, ctrl = (k) => caja.querySelector(`[data-f="${k}"]`);
    const inicial = { desde: ctrl('desde').value, hasta: ctrl('hasta').value };
    // x[11]: entidad unificada (siglas, prefijos y erratas), solo cuando difiere de la declarada.
    const ent = (x) => (x.length > 11 ? x[11] : x[5]);
    const claves = filas.map((x) => norm(x[4] + ' ' + x[5] + ' ' + x[6] + ' ' + ent(x)));
    let pagina = 0;
    const top = (lista, campo, excluir) => {
      const c = new Map();
      for (const x of lista) {
        const t = campo === 5 ? ent(x) : x[campo], k = norm(t).replace(/\s+/g, ' ').trim();
        if (excluir && excluir.test(k)) continue;
        const v = c.get(k) || { n: 0, txt: {} };
        v.n++; v.txt[t] = (v.txt[t] || 0) + 1; c.set(k, v);
      }
      return [...c.values()].sort((a, b) => b.n - a.n).slice(0, 5)
        .map((v) => [Object.entries(v.txt).sort((a, b) => b[1] - a[1])[0][0], v.n]);
    };
    const bloque = (tit, items) => `<div><h3>${tit}</h3>${items.length ? `<ol>${items.map(([t, n]) => `<li><button type="button" data-buscar="${esc(t)}" title="Ver estas visitas">${esc(nombreVisita(t))}</button><span class="meta">${n} ${n === 1 ? 'visita' : 'visitas'}</span></li>`).join('')}</ol>` : '<p class="meta">Sin datos en este rango.</p>'}</div>`;
    const pintar = () => {
      let { desde, hasta } = { desde: ctrl('desde').value, hasta: ctrl('hasta').value };
      if (desde > hasta) [desde, hasta] = [hasta, desde];
      const rel = ctrl('rel').value, q = norm(ctrl('q').value.trim());
      const enRango = filas.filter((x) => x[0] >= desde && x[0] <= hasta && (!rel || x[3] === rel));
      const vis = filas.filter((x, k) => x[0] >= desde && x[0] <= hasta && (!rel || x[3] === rel) && (!q || claves[k].includes(q)));
      document.getElementById('vis-tops').innerHTML = bloque('Entidades declaradas más frecuentes', top(enRango, 5, SIN_ENTIDAD)) + bloque('Visitantes más frecuentes', top(enRango, 4));
      const total = Math.max(1, Math.ceil(vis.length / POR));
      pagina = Math.min(pagina, total - 1);
      cuerpo.innerHTML = vis.slice(pagina * POR, (pagina + 1) * POR).map((x) => `<tr><td>${x[0]}</td><td>${esc(x[1])}${x[2] ? '–' + esc(x[2]) : ''}</td><td>${esc(nombreVisita(x[4]))}</td><td>${esc(x[5]) || '<span class="meta">—</span>'}</td><td>${esc(x[6])}</td>
        <td>${REL_TXT[x[3]]}${x[7] ? `<br><span class="meta">${esc(x[7])} (${esc(x[8].toLowerCase())})</span>` : ''}</td><td class="meta">${esc(x[10] || x[9])}</td></tr>`).join('') || '<tr><td colspan="7" class="meta">Ninguna visita con estos filtros.</td></tr>';
      const nav = document.getElementById('vis-paginas');
      nav.innerHTML = `<span class="meta">${vis.length} ${vis.length === 1 ? 'visita' : 'visitas'}${vis.length ? ` · ${pagina * POR + 1}–${Math.min(vis.length, (pagina + 1) * POR)}` : ''}</span>
        ${total > 1 ? `<button type="button" data-pag="0" ${pagina ? '' : 'disabled'} aria-label="Primera página">«</button><button type="button" data-pag="${pagina - 1}" ${pagina ? '' : 'disabled'}>‹ Anterior</button>
        <span>Página ${pagina + 1} de ${total}</span>
        <button type="button" data-pag="${pagina + 1}" ${pagina < total - 1 ? '' : 'disabled'}>Siguiente ›</button><button type="button" data-pag="${total - 1}" ${pagina < total - 1 ? '' : 'disabled'} aria-label="Última página">»</button>` : ''}`;
    };
    caja.addEventListener('input', () => { pagina = 0; pintar(); });
    caja.querySelector('[data-vis="limpiar"]').addEventListener('click', () => {
      ctrl('desde').value = inicial.desde; ctrl('hasta').value = inicial.hasta; ctrl('rel').value = ''; ctrl('q').value = ''; pagina = 0; pintar();
    });
    document.getElementById('vis-paginas').addEventListener('click', (ev) => {
      const b = ev.target.closest('[data-pag]'); if (!b) return;
      pagina = +b.dataset.pag; pintar();
      document.getElementById('vis-tabla').scrollIntoView({ block: 'start', behavior: 'smooth' });
    });
    document.getElementById('vis-tops').addEventListener('click', (ev) => {
      const b = ev.target.closest('[data-buscar]'); if (!b) return;
      ctrl('q').value = b.dataset.buscar; pagina = 0; pintar();
    });
    pintar();
  }

  // --- Discursos del Pleno: buscador por bancada, tema, fechas y texto ---
  let discursosCamaraIndice;
  function renderDiscursoCamara(d, x, consulta = '') {
    const dO = deOrador(d, x), rol = rolOrador(x);
    const m = x.parlamentario ? dO.porParl[x.parlamentario] : null;
    const nombre = x.orador || (m && m.nombre) || 'Orador no identificado';
    const foto = m ? avatar(m, 48) : `<span class="avatar avatar--ini" style="width:48px;height:48px" aria-hidden="true">${esc(iniciales(nombre))}</span>`;
    const nombreHtml = m ? `<a href="#/${dO.c}/p/${esc(m.id)}">${esc(nombre)}</a>` : esc(nombre);
    const bancada = x.grupo ? sigla(dO, x.grupo) : '';
    return `<article class="intervencion discurso">
      <div class="intervencion__foto">${foto}</div>
      <div class="intervencion__cuerpo">
        <div class="discurso__cab"><b>${nombreHtml}</b>${bancada}<span class="meta">${rol ? `${esc(rol)} · ` : ''}${fecha(x.fecha)} · ${x.palabras.toLocaleString(NUM)} palabras</span></div>
        <p class="meta">${x.tema ? `${esc(x.tema)} · ` : ''}<a href="${enlaceAlDiario(x)}">Ver sesión y transcripción</a> · <a href="${esc(x.url_pdf || '#')}" target="_blank" rel="noopener">Diario de los Debates (PDF)</a></p>
        ${cuerpoDiscurso(x.texto, consulta)}
      </div>
    </article>`;
  }
  function montarDiscursosCamara(d, idx) {
    const caja = document.getElementById('disc-camara-lista');
    const filtros = document.getElementById('disc-camara-filtros');
    const cuenta = document.getElementById('disc-camara-cuenta');
    const nav = document.getElementById('disc-camara-paginas');
    if (!caja || !filtros || !cuenta || !nav) return;
    const datos = idx.discursos || [];
    const claves = datos.map((x) => norm(`${x.orador || ''} ${x.tema || ''} ${x.sesion || ''} ${x.fecha} ${x.texto || ''}`));
    const ctrl = (k) => filtros.querySelector(`[data-df="${k}"]`);
    const minimo = idx.minimo_por_defecto ?? 0;
    const inicial = { desde: ctrl('desde').value, hasta: ctrl('hasta').value, min: String(minimo) };
    // Quienes hablaron en esta cámara; los de la otra, con su cámara al lado.
    const conDiscurso = new Map(datos.filter((x) => x.parlamentario).map((x) => [x.parlamentario, x]));
    const todosParl = [...conDiscurso].map(([id, x]) => ({ ...(deOrador(d, x).porParl[id] || { id, nombre: x.orador }), de: x.camara_orador }))
      .sort((a, b) => a.nombre.localeCompare(b.nombre, 'es'));
    const sinFicha = datos.some((x) => !x.parlamentario);
    const poblarParl = (grupo) => {
      const sel = ctrl('parlamentario');
      const actual = sel.value;
      const lista = todosParl.filter((m) => !grupo || m.bancada === grupo);
      sel.innerHTML = `<option value="">Todos</option>${lista.map((m) => `<option value="${esc(m.id)}">${esc(m.nombre)}${m.de !== d.c ? ` (${CAMARAS[m.de]})` : ''}</option>`).join('')}${sinFicha ? '<option value="-">Sin identificar</option>' : ''}`;
      sel.value = (sinFicha && actual === '-') || lista.some((m) => m.id === actual) ? actual : '';
    };
    poblarParl(ctrl('grupo').value);
    const POR = 20;
    let pagina = 0;
    const pintar = () => {
      let { desde, hasta } = { desde: ctrl('desde').value, hasta: ctrl('hasta').value };
      if (desde && hasta && desde > hasta) [desde, hasta] = [hasta, desde];
      const q = norm(ctrl('q').value.trim());
      const grupo = ctrl('grupo').value, sesion = ctrl('sesion').value, parlamentario = ctrl('parlamentario').value;
      const min = ctrl('min').value === '' ? 0 : Math.max(0, Number(ctrl('min').value) || 0);
      const vis = datos.filter((x, k) => x.palabras >= min && (!q || claves[k].includes(q)) && (!grupo || x.grupo === grupo)
        && (!parlamentario || (x.parlamentario || '-') === parlamentario) && pasaPresidencia(x, ctrl('rol').value)
        && (!sesion || x.sesion_id === sesion) && (!desde || x.fecha >= desde) && (!hasta || x.fecha <= hasta));
      const total = Math.max(1, Math.ceil(vis.length / POR));
      pagina = Math.min(pagina, total - 1);
      cuenta.textContent = `${cuentaIntervenciones(vis, datos)}${vis.length ? ` · ${pagina * POR + 1}–${Math.min(vis.length, (pagina + 1) * POR)}` : ''}`;
      caja.innerHTML = vis.slice(pagina * POR, (pagina + 1) * POR).map((x) => renderDiscursoCamara(d, x, ctrl('q').value)).join('')
        || '<p class="meta">Ningún discurso coincide con los filtros.</p>';
      activarIntervenciones(caja);
      nav.innerHTML = total > 1 ? `<button type="button" data-pag="0" ${pagina ? '' : 'disabled'} aria-label="Primera página">«</button><button type="button" data-pag="${pagina - 1}" ${pagina ? '' : 'disabled'}>‹ Anterior</button>
        <span>Página ${pagina + 1} de ${total}</span>
        <button type="button" data-pag="${pagina + 1}" ${pagina < total - 1 ? '' : 'disabled'}>Siguiente ›</button><button type="button" data-pag="${total - 1}" ${pagina < total - 1 ? '' : 'disabled'} aria-label="Última página">»</button>` : '';
    };
    const cambiarFiltro = (ev) => {
      if (ev.target && ev.target.dataset && ev.target.dataset.df === 'grupo') return;
      pagina = 0; pintar();
    };
    filtros.addEventListener('input', cambiarFiltro);
    ctrl('grupo').addEventListener('change', () => { poblarParl(ctrl('grupo').value); pagina = 0; pintar(); });
    filtros.querySelector('[data-dlimpiar]').addEventListener('click', () => {
      for (const k of ['q', 'grupo', 'parlamentario', 'sesion', 'rol']) ctrl(k).value = '';
      poblarParl('');
      ctrl('desde').value = inicial.desde; ctrl('hasta').value = inicial.hasta; ctrl('min').value = inicial.min;
      pagina = 0; pintar();
    });
    nav.addEventListener('click', (ev) => {
      const b = ev.target.closest('[data-pag]');
      if (!b || b.disabled) return;
      pagina = +b.dataset.pag; pintar();
      caja.scrollIntoView({ block: 'start', behavior: 'smooth' });
    });
    pintar();
  }
  async function discursosCamara(c) {
    const d = await cargar(c);
    try {
      if (!discursosCamaraIndice) {
        const r = await fetch('datos/discursos/indice.json', { cache: 'no-cache' });
        if (!r.ok) throw new Error('No se encontró el índice de discursos.');
        discursosCamaraIndice = await r.json();
      }
    } catch (err) {
      return `${migas(c, ['discursos', 'Discursos'])}<h1>${CAMARAS[c]}: Discursos</h1><p class="meta">No se pudieron cargar los discursos (${esc(err.message)}).</p>`;
    }
    const idx = discursosCamaraIndice;
    const datos = (idx.discursos || []).filter((x) => x.camara === c);
    await cargarOradores(datos);
    const sinFicha = datos.filter((x) => !x.parlamentario).length;
    const minimo = idx.minimo_por_defecto ?? 0;
    const fechas = [...new Set(datos.map((x) => x.fecha).filter(Boolean))].sort();
    const minFecha = fechas[0] || '', maxFecha = fechas[fechas.length - 1] || '';
    const sesiones = [...new Map(datos.map((x) => [x.sesion_id, x])).values()]
      .sort((a, b) => (b.fecha + (b.numero || '')).localeCompare(a.fecha + (a.numero || '')));
    const grupos = d.siglas.filter((s) => datos.some((x) => x.grupo === s.sigla));
    despues.push(() => montarDiscursosCamara(d, { ...idx, discursos: datos }));
    return `${migas(c, ['discursos', 'Discursos'])}
      <h1>${CAMARAS[c]}: Discursos</h1>
      <p class="meta">Intervenciones del Pleno según el Diario de los Debates. El filtro de mínimo de palabras empieza en <b>${minimo} palabras</b>; puedes cambiarlo para ver intervenciones más breves. Busca por bancada, sesión, rango de fechas o texto; cada discurso enlaza al perfil de quien lo pronunció, aunque sea de la otra cámara, y a la sesión donde consta. Lo que se dice al presidir la sesión se cuenta aparte.${sinFicha ? ` ${sinFicha === 1 ? 'Una intervención no enlaza' : `${miles(sinFicha)} intervenciones no enlazan`} a ningún perfil porque el Diario no da el nombre o no coincide exactamente con el padrón: están en «Sin identificar».` : ''}</p>
      <div class="filtros" id="disc-camara-filtros">
        <input type="search" data-df="q" placeholder="Buscar por texto, tema, orador o sesión" aria-label="Buscar discursos">
        <label>Bancada <select data-df="grupo"><option value="">Todas</option>${grupos.map((s) => `<option value="${esc(s.sigla)}">${esc(s.nombre)} (${esc(s.sigla)})</option>`).join('')}</select></label>
        <label>Congresista <select data-df="parlamentario"><option value="">Todos</option></select></label>
        <label>Intervenciones <select data-df="rol">${opcionesPresidencia(datos)}</select></label>
        <label>Sesión <select data-df="sesion"><option value="">Todas</option>${sesiones.map((s) => `<option value="${esc(s.sesion_id)}">${esc(fecha(s.fecha))} · ${esc(s.sesion || 'Sesión')}</option>`).join('')}</select></label>
        <label>Desde <input type="date" data-df="desde" value="${esc(minFecha)}" min="${esc(minFecha)}" max="${esc(maxFecha)}"></label>
        <label>Hasta <input type="date" data-df="hasta" value="${esc(maxFecha)}" min="${esc(minFecha)}" max="${esc(maxFecha)}"></label>
        <label>Mínimo de palabras <input type="number" data-df="min" value="${minimo}" min="0" step="10"></label>
        <button type="button" class="boton-texto" data-dlimpiar>Quitar filtros</button>
      </div>
      <p class="meta" id="disc-camara-cuenta"></p>
      <div id="disc-camara-lista" class="discursos-lista"></div>
      <nav class="paginas" id="disc-camara-paginas" aria-label="Páginas de discursos"></nav>`;
  }

  const selector = (c, d, lista, activa) => `<nav class="bancadas-sel" aria-label="Elegir bancada o ver todos">
      <a href="#/${c}/parlamentarios/todos" ${activa === 'todos' ? 'aria-current="page"' : ''}>Todos <span class="meta">${d.parlamentarios.length}</span></a>${lista.map(([x, n]) => `<a href="#/${c}/parlamentarios/${encodeURIComponent(x)}" ${x === activa ? 'aria-current="page"' : ''}><span class="punto" style="background:${d.color[x]}"></span>${esc(nombreSigla(d, x))} <span class="meta">${n}</span></a>`).join('')}</nav>`;
  // Vista única de Parlamentarios: «Todos» (tabla completa) o una bancada (su detalle), en la misma página.
  async function parlamentarios(c, s, n) {
    const d = await cargar(c), f = await cargarFicha(c);
    const miembrosDe = (x) => d.parlamentarios.filter((m) => m.bancada === x);
    const lista = d.siglas.map((x) => [x.sigla, miembrosDe(x.sigla).length]).filter(([, n]) => n).sort((a, b) => b[1] - a[1]);
    if (!lista.length) return '<p>Sin datos de bancadas.</p>';
    if (!s || s === 'todos') return vistaTodos(c, d).then((h) => h.replace('</h1>', '</h1>' + selector(c, d, lista, 'todos')));
    if (!lista.some(([x]) => x === s)) s = lista[0][0];
    const sel = selector(c, d, lista, s);
    const ms = miembrosDe(s);
    const sum = (fn) => ms.reduce((a, m) => a + fn(m), 0);
    const asis = [sum((m) => m.asis.p), sum((m) => m.asis.n)], coinc = [sum((m) => m.coinc), sum((m) => m.compar)];
    const act = (m) => (f.actividad || {})[m.id] || [];
    const proyectosB = new Set(ms.flatMap((m) => act(m).map((x) => x[0])));
    const principales = new Set(ms.flatMap((m) => act(m).filter((x) => x[1] === 'autor principal').map((x) => x[0])));
    // Coincidencia con las demás bancadas, en todas las votaciones informativas.
    const co = coincidencias(d, d.votaciones.filter((e) => e.info));
    const otras = co.activas.filter((x) => x !== s && co.par[s + '|' + x]).map((x) => [x, co.par[s + '|' + x][0] / co.par[s + '|' + x][1], co.par[s + '|' + x][1]]).sort((a, b) => b[1] - a[1]);
    // Llamados con la mitad o más de la bancada ausente sin licencia (bancada de cada acta).
    const llamados = d.eventos.filter(ordinaria).map((e) => {
      let n = 0, a = 0;
      for (let i = 0; i < e.v.length; i++) if (e.v[i] !== '-' && d.sigla(e, i) === s) { n++; if (e.v[i] === 'a') a++; }
      return { e, n, a };
    }).filter((x) => x.n && x.a / x.n >= 0.5);
    const antes = d.parlamentarios.filter((m) => m.bancada !== s && m.tramos.some((t) => t.sigla === s));
    const filas = ms.slice().sort((a, b) => a.nombre.localeCompare(b.nombre, 'es')).map((m) => `<tr><td><a href="#/${c}/p/${m.id}">${esc(m.nombre)}</a></td>
      <td class="n">${frac(m.asis.p, m.asis.n, 'llamados de asistencia')}</td><td class="n">${frac(m.coinc, m.compar, 'votaciones con mayoría definida en su bancada')}</td><td class="n">${act(m).length}</td></tr>`).join('');
    return `${migas(c, ['parlamentarios', 'Parlamentarios'], esc(nombreSigla(d, s)))}
      ${titulo('h1', `${CAMARAS[c]}: Parlamentarios`, `<p>Miembros: parlamentarios cuya última acta los registra en esta bancada. Quien se cambió de bancada cuenta en la actual y aparece en «Antes en esta bancada» de la anterior.</p>
        <p><b>Asistencia</b>: presentes sobre los llamados de asistencia en que figuran sus miembros (las licencias cuentan como no presentes). <b>Votó con su bancada</b>: votos de sus miembros iguales a la mayoría del resto de la bancada, en votaciones con Sí, No o Abstención. <b>Coincidencia con otras bancadas</b>: votaciones informativas de todo el periodo en que la mayoría de esta bancada votó como la de la otra.</p>
        <p><b>Iniciativas</b>: proyectos de ley distintos que firmó al menos un miembro actual, según el SPLEY.</p>`)}
      ${sel}
      <h2><span class="punto" style="background:${d.color[s]}"></span> ${esc(nombreSigla(d, s))}</h2>
      <ul class="indicadores"><li><b>${ms.length}</b> miembros<span>según la última acta de cada uno</span></li>
        <li><b>${pct(...asis)}</b> asistencia<span>${miles(asis[0])} presentes de ${miles(asis[1])} registros de asistencia de sus miembros</span></li>
        <li><b>${pct(...coinc)}</b> votó con su bancada<span>${miles(coinc[0])} de ${miles(coinc[1])} votos de sus miembros</span></li>
        <li><b>${proyectosB.size}</b> iniciativas firmadas<span>${principales.size} con un miembro como autor principal · SPLEY al ${leido(f.actualizado)}</span></li></ul>
      <div class="dos-col"><div>${titulo('h3', 'Coincidencia con otras bancadas', '<p>Votaciones informativas de todo el periodo en que la mayoría de esta bancada votó como la mayoría de la otra.</p>')}
        <div class="barras">${otras.map(([x, v, t]) => `<div class="fila-barra"><a href="#/${c}/parlamentarios/${encodeURIComponent(x)}">${esc(nombreSigla(d, x))}</a><div class="barra ancha" title="${Math.round(v * t)} de ${t} votaciones"><i style="width:${(v * 100).toFixed(1)}%;background:${d.color[x]}"></i></div><b>${frac(Math.round(v * t), t, 'votaciones informativas')}</b></div>`).join('') || '<p class="meta">Sin votaciones suficientes.</p>'}</div></div>
        <div>${titulo('h3', 'Llamados con media bancada ausente', '<p>Llamados de asistencia en que la mitad o más de los miembros de la bancada (según esa acta) figuran ausentes sin licencia. El registro no dice por qué: abre la sesión para ver la agenda y lo que se votó.</p>')}
        ${llamados.length ? `<ul class="lista compacta">${llamados.slice(-12).reverse().map((x) => `<li><a href="#/${c}/sesion/${x.e.fecha}">${fecha(x.e.fecha)}, ${esc(x.e.hora)}</a> <span class="meta">${x.a} de ${x.n} ausentes</span></li>`).join('')}</ul>${llamados.length > 12 ? `<p class="meta">Se muestran los 12 más recientes de ${llamados.length}.</p>` : ''}` : '<p class="meta">Ninguno.</p>'}</div></div>
      <p class="meta"><a href="#/${c}/visitas/b/${encodeURIComponent(s)}">Ver las visitas registradas con esta bancada</a>.</p>
      <h2>Miembros</h2>
      <div class="tabla"><table><thead><tr><th>Parlamentario</th><th class="n">Asistencia</th><th class="n">Votó con su bancada</th><th class="n">Iniciativas</th></tr></thead><tbody>${filas}</tbody></table></div>
      ${antes.length ? `<p class="meta">Antes en esta bancada: ${antes.map((m) => `<a href="#/${c}/p/${m.id}">${esc(m.nombre)}</a> (ahora ${esc(m.bancada)})`).join('; ')}.</p>` : ''}`;
  }

  async function datos(c) {
    const [d, M] = await Promise.all([cargar(c), cargarMaterias()]);
    const fechas = [...new Set(d.eventos.map((e) => e.fecha))];
    const filas = fechas.map((f) => {
      const es = d.eventos.filter((e) => e.fecha === f);
      const ap = es.filter((e) => e.version === 'aprobada').length, rev = es.filter((e) => e.estado === 'revisar').length;
      return `<tr><td><a href="#/${c}/sesion/${f}">${fecha(f)}</a></td><td class="n">${es.length}</td><td class="n">${ap}</td><td class="n">${es.length - ap}</td><td class="n">${rev || ''}</td></tr>`;
    }).join('');
    const ocr = d.avisos.filter((a) => /pendiente de OCR|no reconocido/.test(a.aviso));
    const otros = d.avisos.filter((a) => !ocr.includes(a));
    // Un mismo aviso se repite por cada llamado o votación del documento: se cuenta una vez, con cuántas veces aparece.
    const unicos = (xs) => [...xs.reduce((m, a) => m.set(a.aviso, (m.get(a.aviso) || 0) + 1), new Map())];
    const ocrU = unicos(ocr);
    const otrosU = [...otros.reduce((m, a) => { const x = m.get(a.aviso); if (x) x.n++; else m.set(a.aviso, { a, n: 1 }); return m; }, new Map()).values()];
    return `${migas(c, ['datos', 'Datos y metodología'])}
      ${titulo('h1', `${CAMARAS[c]}: Datos y metodología`, '<p>Cada acta se lee por coordenadas y se comprueba que las filas cuadren con los totales impresos y que estén todos los parlamentarios. Lo que no cuadra no se descarta: queda «por revisar».</p>')}
      <h2>Documentos pendientes de lectura (${ocrU.length})</h2>
      <p class="meta">Escaneos sin texto, que esperan OCR, o formatos que el lector aún no reconoce. Entre paréntesis, en cuántos llamados o votaciones aparece el documento.</p>
      <ul class="lista">${ocrU.map(([a, n]) => `<li>${esc(a)} <span class="meta">(${n})</span></li>`).join('') || '<li>Ninguno.</li>'}</ul>
      <h2>Otros avisos (${otrosU.length})</h2>
      <p class="meta">Un mismo aviso se repite por cada llamado o votación del documento; se muestra una vez, con el número de veces que aparece.</p>
      <ul class="lista">${otrosU.map(({ a, n }) => `<li>${a.evento ? `<a href="#/${c}/v/${a.evento}">${a.evento}</a>: ` : ''}${esc(a.aviso)} <span class="meta">(${n})</span></li>`).join('') || '<li>Ninguno.</li>'}</ul>
      ${constanciasSueltas(d)}
      <h2>Diferencias entre la versión provisional y la aprobada (${d.diferencias.length})</h2>
      <ul class="lista">${d.diferencias.map((x) => `<li><a href="#/${c}/v/${x.evento}">${x.evento}</a>: ${esc(d.parlamentarios[d.idx[x.parlamentario]]?.nombre || x.parlamentario)}, «${esc(x.provisional || 'sin fila')}» en la provisional y «${esc(x.aprobada || 'sin fila')}» en la aprobada</li>`).join('') || '<li>Ninguna.</li>'}</ul>
      <h2>Cómo se leen los datos</h2>
      <div class="dos-col"><div>
        <h3>Actas y versiones</h3><p>Cada sesión se lee de las actas que publican el <a href="https://senado.congreso.gob.pe">Senado</a> y la <a href="https://diputados.congreso.gob.pe">Cámara de Diputados</a>. Mientras no hay versión aprobada con texto, se usa la provisional. Cada evento enlaza al documento y la página de donde sale. Lo que no cuadra con los totales impresos queda «por revisar» y no se descarta.</p>
        <h3>Asistencia</h3><p>Presente, ausente o con licencia en cada pase de lista. Las constancias de asistencia del acta cuentan como presente. Las licencias cuentan como no presentes en el porcentaje y se muestran aparte. No cuentan la Junta Preparatoria ni la sesión de instalación.</p>
        <h3>Votaciones</h3><p>Sí, No, Abstención, sin respuesta, ausente o licencia. Los votos consolidan el registro electrónico y las constancias nominales de voto del acta o del reporte.</p>
      </div><div>
        <h3>Coincidencia y coordenadas</h3><p><b>Coincidencia con la bancada</b>: votos iguales a la mayoría del resto de su bancada, sobre las votaciones en que votó Sí, No o Abstención. <b>Coordenadas parlamentarias</b>: la distancia es 1 menos la proporción de votaciones en que dos parlamentarios votaron igual, entre las votaciones informativas que ambos votaron; solo se calculan los meses con al menos 10 de esas votaciones y, con menos de ${POCAS_VOTACIONES}, el mapa lleva un aviso porque las posiciones son menos estables.</p>
        <h3>Iniciativas</h3><p>Proyectos de ley del <a href="https://wb2server.congreso.gob.pe/spley-portal/">SPLEY</a> y mociones del <a href="https://wb2server.congreso.gob.pe/smociones-portal/">portal de mociones</a>. El tipo del proyecto es una clasificación indicativa del título. La bancada proponente es la actual, no necesariamente la que tenía al presentar la iniciativa. Los proyectos del periodo 2021-2026 que Diputados siguió tramitando con otro número se cuentan aparte, con el proponente de su expediente original: el portal pone a la mayoría a nombre del Poder Ejecutivo porque son leyes que la Presidencia devolvió con observaciones.</p>
        ${M ? `<h3>Materias de los proyectos</h3>${AYUDA_MATERIAS}` : ''}
        <h3>Visitas</h3><p>Ingresos registrados en el <a href="https://wb2server.congreso.gob.pe/regvisitastransparencia/">registro de visitas del Congreso</a>: el edificio y la persona o unidad visitada. No dicen qué se trató ni prueban influencia. Las variantes de una misma entidad se unen; los visitantes homónimos se suman.</p>
      </div></div>
      <h2>Estado de las sesiones</h2>
      <p class="meta">Cada evento de las actas, por día de sesión: cuántos se leyeron de la versión aprobada y cuántos de la provisional, y cuántos quedan por revisar porque no cuadran con los totales impresos.</p>
      <div class="tabla"><table><thead><tr><th>Día</th><th class="n">Eventos</th><th class="n">De la versión aprobada</th><th class="n">De la provisional</th><th class="n">Por revisar</th></tr></thead><tbody>${filas}</tbody></table></div>
      <p class="meta">Los datos se actualizan dos veces al día · <a href="datos/${c}.json">Descargar los datos de ${CAMARAS[c]} (JSON)</a></p>`;
  }

  // ---------- Asistencia y coordenadas parlamentarias ----------

  // Mayoría S/N/A de una bancada en una votación (con todos sus miembros).
  function mayorias(d, e) {
    const n = {};
    for (let i = 0; i < e.v.length; i++) {
      const s = d.sigla(e, i), v = e.v[i];
      if (!s || !'SNA'.includes(v)) continue;
      (n[s] = n[s] || { S: 0, N: 0, A: 0 })[v]++;
    }
    const out = {};
    for (const [s, c] of Object.entries(n)) {
      const o = Object.entries(c).sort((a, b) => b[1] - a[1]);
      out[s] = { may: o[0][1] > o[1][1] ? o[0][0] : null, con: o[0][1], tot: o[0][1] + o[1][1] + o[2][1], n: c };
    }
    return out;
  }

  // División de una votación, en votos de quienes tienen bancada conocida ese día, en dos partes que suman el total:
  // `dentro`, los que no siguieron la opción más votada de su bancada (V − ΣMᵦ), y `entre`, el resto (ΣMᵦ − M).
  // `sin`: votos Sí, No o Abstención que quedan fuera por no tener bancada conocida.
  function partesDivision(d, e) {
    const t = { S: 0, N: 0, A: 0 }, n = cuenta(e);
    let v = 0, con = 0;
    for (const b of Object.values(mayorias(d, e))) { v += b.tot; con += b.con; for (const k of 'SNA') t[k] += b.n[k]; }
    const m = Math.max(t.S, t.N, t.A);
    return { v, fuera: v - m, dentro: v - con, entre: con - m, sin: (n.S || 0) + (n.N || 0) + (n.A || 0) - v };
  }
  const AYUDA_PARTES = `<p><b>División</b>: los votos que quedaron fuera de la opción más votada del Pleno (Sí, No o Abstención). Se parte en dos:</p>
    <p><b>Dentro de las bancadas</b>: votos que no siguieron la opción más votada de su propia bancada.</p>
    <p><b>Entre bancadas</b>: el resto. Si todas las bancadas se reparten igual por dentro, es 0 aunque el Pleno esté dividido.</p>
    <p>Cuentan los votos de quienes tenían bancada conocida ese día. Las ausencias y las licencias no cuentan. No mide polarización ni distancia ideológica.</p>`;
  const votosSinBancada = (k) => (k ? ` No ${k === 1 ? 'entra 1 voto' : `entran ${miles(k)} votos`} de quien no tenía bancada conocida.` : '');
  function lineaDivision(d, e) {
    const p = partesDivision(d, e);
    if (!p.v) return '';
    const a = ayuda(AYUDA_PARTES, 'Cómo se divide una votación');
    const todos = p.fuera > 1 ? 'todos ' : '';
    const reparto = !p.dentro ? `${todos}por diferencias entre bancadas` : !p.entre ? `${todos}por diferencias dentro de las bancadas` : `${p.entre} por diferencias entre bancadas y ${p.dentro} dentro de ellas`;
    return `<p><b>División del Pleno:</b> ${p.fuera
      ? `${p.fuera} de ${p.v} votos (${pct(p.fuera, p.v)}) ${p.fuera === 1 ? 'quedó' : 'quedaron'} fuera de la opción más votada, ${reparto}.`
      : `ninguna. ${p.v === 1 ? 'Hubo un solo voto' : `Los ${p.v} votos fueron a la misma opción`}.`}${votosSinBancada(p.sin)} ${a.b}</p>${a.c}`;
  }

  // ---------- Microficha (compartida por el mapa 2D, el 3D y la lista accesible) ----------

  const fotos = new Map();  // una sola descarga por foto: la Image queda en memoria
  function foto(url) {
    if (url && !fotos.has(url)) { const im = new Image(); im.src = url; fotos.set(url, im); }
  }
  const iniciales = (n) => n.split(',').reverse().join(' ').trim().split(/\s+/).filter(Boolean).slice(0, 2).map((x) => x[0]).join('');
  function avatar(m, tam) {
    const ini = `<span class="avatar avatar--ini" style="width:${tam}px;height:${tam}px" aria-hidden="true">${esc(iniciales(m.nombre))}</span>`;
    if (!m.foto) return ini;
    foto(m.foto);
    return `<img class="avatar" src="${esc(m.foto)}" width="${tam}" height="${tam}" alt="" onerror="this.replaceWith(Object.assign(document.createElement('span'),{className:'avatar avatar--ini',textContent:'${esc(iniciales(m.nombre))}'}))">`;
  }
  const nombreSigla = (d, s) => d.siglas.find((x) => x.sigla === s)?.nombre || s || 'sin bancada';
  // ctx = {fecha, letra (bancada en esa fecha), validos, votaciones}
  // Como al elegir varios elementos en cualquier lista: Shift, Cmd (Mac) o Ctrl (en Mac, Ctrl + clic es el menú).
  const TECLA_VARIOS = /Mac/.test(navigator.platform) ? 'Shift o Cmd' : 'Shift o Ctrl';
  const conVarios = (ev) => ev.shiftKey || ev.metaKey || ev.ctrlKey;
  function microficha(d, i, ctx, conComparar = true) {
    const m = d.parlamentarios[i];
    const sHist = ctx.letra && ctx.letra !== '-' ? d.siglas[ctx.letra.charCodeAt(0) - 65].sigla : '';
    const actual = m.bancada !== sHist ? `<p class="meta">Bancada actual: ${esc(nombreSigla(d, m.bancada))} <span class="etq">actual, no la del mapa</span></p>` : '';
    return `<div class="micro__cab">${avatar(m, 56)}<div><p class="micro__nom"><a href="#/${d.c}/p/${m.id}">${esc(m.nombre)}</a></p>
      <p class="meta">${CAMARAS[d.c]} · ${esc(m.representa || m.distrito)}</p></div></div>
      <p><span class="punto" style="background:${d.color[sHist] || '#ccc'}"></span> ${esc(nombreSigla(d, sHist))} <span class="meta">al ${fecha(ctx.fecha)}</span></p>${actual}
      <p class="meta">${ctx.validos} votos válidos (Sí, No o Abstención) de ${ctx.votaciones} votaciones informativas usadas en este mapa</p>${juntosHtml(d, ctx)}
      <p><a href="#/${d.c}/p/${m.id}">Ver ficha</a></p>
      ${conComparar ? `<p class="micro__acciones"><button type="button" class="boton" data-comparar="${i}">Comparar con otro parlamentario</button> <span class="meta con-teclado">o ${TECLA_VARIOS} + clic en otro punto</span></p>` : ''}`;
  }

  // Quienes ocupan exactamente el mismo lugar del mapa comparten un punto (con gajos por bancada y un número).
  const siglaEn = (d, bancadas, j) => (bancadas[j] === '-' ? '' : d.siglas[bancadas.charCodeAt(j) - 65].sigla);
  function juntosHtml(d, ctx) {
    if (!ctx.juntos || !ctx.juntos.length) return '';
    const n = ctx.juntos.length;
    if (n > 3) return `<p class="meta">Comparte su lugar del mapa con ${n} parlamentarios más. <button type="button" class="enlace" data-grupo="${ctx.lugar}">Ver el grupo</button></p>`;
    const nombres = ctx.juntos.map((j) => `<button type="button" class="enlace" data-sel="${j}">${esc(d.parlamentarios[j].nombre)}</button> (${esc(nombreSigla(d, siglaEn(d, ctx.bancadas, j)))})`).join('; ');
    return `<p class="meta">En el mismo lugar del mapa: ${nombres}.</p>`;
  }

  // Votaciones informativas de una ventana del Pleno, con el mismo filtro que alianzas.py; null si no cuadran
  // con las que usó el mapa (así no se afirma nada sobre votos que no son los del mapa).
  const votosDeVentana = new WeakMap();
  function votosVentana(d, w) {
    if (votosDeVentana.has(w)) return votosDeVentana.get(w);
    let v = null;
    if ((d.alianzas || []).includes(w) && w.desde && w.hasta) {  // solo ventanas del Pleno (no las de una comisión)
      v = d.votaciones.filter((e) => ['ok', 'conciliado'].includes(e.estado) && e.fecha >= w.desde && e.fecha <= w.hasta
        && new Set([...e.v].filter((c) => 'SNA'.includes(c))).size >= 2);
      if (v.length !== w.votaciones) v = null;
    }
    votosDeVentana.set(w, v);
    return v;
  }

  // Tarjeta de un lugar compartido: quiénes son, por bancada, y en cuántas votaciones coinciden.
  function grupoHtml(d, w, ids) {
    const vots = votosVentana(d, w);
    let coinciden = 'Tienen las mismas coordenadas en este mapa.';
    if (vots) {
      const comunes = vots.filter((e) => ids.every((i) => 'SNA'.includes(e.v[i])));
      const iguales = comunes.every((e) => ids.every((i) => e.v[i] === e.v[ids[0]]));
      if (iguales) coinciden = `Votaron igual en ${comunes.length === 1 ? 'la única votación informativa' : `las ${comunes.length} votaciones informativas`} que votaron ${ids.length === 2 ? 'los dos' : 'todos'} (de ${w.votaciones} del periodo).`;
    }
    const porS = {};
    ids.forEach((i) => { const s = siglaEn(d, w.bancadas, i); (porS[s] = porS[s] || []).push(i); });
    const filas = Object.entries(porS).map(([s, gente]) => `<li><span class="punto" style="background:${d.color[s] || '#c8c8c8'}"></span> <b>${esc(nombreSigla(d, s))}</b> (${gente.length})
      <ul>${gente.map((i) => `<li><button type="button" class="enlace" data-sel="${i}">${esc(d.parlamentarios[i].nombre)}</button> <span class="meta">· ${w.validos[i]} votos válidos</span></li>`).join('')}</ul></li>`).join('');
    return `<p class="micro__nom">${ids.length} parlamentarios en el mismo lugar</p>
      <p class="meta">${coinciden} Por eso el mapa los dibuja en un solo punto.</p>
      <ul class="micro__grupo">${filas}</ul>
      <p class="meta">Bancada al ${fecha(w.referencia)}. Elige un nombre para ver su tarjeta.</p>`;
  }

  const micro = { el: null, fijo: false, i: null, tPosar: 0, tSalir: 0, html: null, ancla: null };
  function microEl() {
    if (micro.el) return micro.el;
    const el = document.createElement('div');
    el.className = 'micro'; el.hidden = true; el.setAttribute('role', 'dialog'); el.setAttribute('aria-label', 'Microficha');
    el.innerHTML = '<button class="micro__x" type="button" aria-label="Cerrar">×</button><div class="micro__in"></div>';
    el.querySelector('.micro__x').addEventListener('click', () => cerrarMicro(true));
    el.addEventListener('pointerenter', () => clearTimeout(micro.tSalir));
    el.addEventListener('pointerleave', () => { if (!micro.fijo) micro.tSalir = setTimeout(() => cerrarMicro(), 250); });
    document.body.appendChild(el);
    return (micro.el = el);
  }
  function abrirMicro(html, x, y, fijo, i) {
    const el = microEl();
    el.querySelector('.micro__in').innerHTML = html;
    el.hidden = false; micro.fijo = fijo; micro.i = i;
    el.classList.toggle('es-fijo', fijo);
    // Junto al punto, sin salirse de la ventana.
    const r = el.getBoundingClientRect(), mg = 8;
    let L = x + 14, T = y + 14;
    if (L + r.width > innerWidth - mg) L = Math.max(mg, x - r.width - 14);
    if (T + r.height > innerHeight - mg) T = Math.max(mg, innerHeight - r.height - mg);
    el.style.left = L + 'px'; el.style.top = T + 'px';
    if (fijo) el.querySelector('.micro__x').focus({ preventScroll: true });
  }
  function cerrarMicro(liberar) {
    clearTimeout(micro.tPosar);
    if (!micro.el || (micro.fijo && !liberar)) return;
    micro.el.hidden = true; micro.fijo = false; micro.i = null;
    if (liberar && micro.alLiberar) micro.alLiberar();
  }
  document.addEventListener('keydown', (ev) => { if (ev.key !== 'Escape') return; if (micro.el && !micro.el.hidden) cerrarMicro(true); else micro.alEscape?.(); });
  window.addEventListener('hashchange', () => { if (micro.el) { micro.el.hidden = true; micro.fijo = false; } });

  // ---------- Pares similares y «Votan más parecido» ----------
  // Coincidencia de un par = votos iguales / votaciones que ambos votaron (la misma similitud del mapa).
  // Los niveles son porcentajes exactos: 2 de 3 y 4 de 6 empatan. Se muestran los tres primeros, con todos los empatados.
  let paresMisma = false;  // interruptor «Incluir la misma bancada»: apagado al abrir (dentro de una bancada casi todo coincide)
  let coordElegir = null;  // elige un parlamentario en el mapa montado (lo fija montarCoordenadas)
  const NIVELES = 3;
  const mismoNivel = (a, b) => a[0] * b[1] === b[0] * a[1];  // [iguales, comunes]
  function primerosNiveles(items, ic) {  // ic(x) = [iguales, comunes]
    const orden = items.slice().sort((a, b) => ic(b)[0] * ic(a)[1] - ic(a)[0] * ic(b)[1]);
    const niveles = [];
    for (const x of orden) {
      const ult = niveles[niveles.length - 1];
      if (ult && mismoNivel(ic(ult[0]), ic(x))) ult.push(x);
      else if (niveles.length < NIVELES) niveles.push([x]);
      else break;
    }
    return niveles;
  }
  const pctPar = ([ig, co], dec) => pct(ig, co, dec);
  // Etiqueta de cada nivel: con un decimal; con dos si dos niveles distintos redondean igual (45/46 y 44/45 son 97,8 %).
  const etiquetasNiveles = (fr) => { const uno = fr.map((f) => pctPar(f)); return fr.map((f, k) => (uno.filter((x) => x === uno[k]).length > 1 ? pctPar(f, 2) : uno[k])); };
  const interruptorPares = (txt) => `<label class="interruptor"><input type="checkbox" data-pares-misma${paresMisma ? ' checked' : ''}> ${txt}</label>`;
  const nomBancada = (d, w, i) => { const s = siglaEn(d, w.bancadas, i); return `<span class="punto" style="background:${d.color[s] || '#c8c8c8'}"></span>${esc(d.parlamentarios[i].nombre)} <span class="meta">(${esc(s || 'sin bancada')})</span>`; };
  const rangoCompartidas = (cs) => { const a = Math.min(...cs), b = Math.max(...cs); return a === b ? `${a} votaciones compartidas` : `entre ${a} y ${b} votaciones compartidas`; };

  function paresHtml(d, w) {
    const otra = (i, j) => { const a = siglaEn(d, w.bancadas, i), b = siglaEn(d, w.bancadas, j); return a && b && a !== b; };
    const lista = w.pares.lista.filter(([i, j]) => paresMisma || otra(i, j));
    const niveles = primerosNiveles(lista, (p) => [p[2], p[3]]);
    if (!niveles.length) return `<p class="meta">Ningún par comparte al menos ${w.pares.minimo} votaciones.</p>`;
    const boton = (i) => `<button type="button" class="enlace" data-par="${i}">${nomBancada(d, w, i)}</button>`;
    const etq = etiquetasNiveles(niveles.map((nv) => [nv[0][2], nv[0][3]]));
    return `<ol class="pares">${niveles.map((nivel, k) => {
      // Componentes del nivel: si están todos los pares posibles (en este modo), se muestran como un grupo.
      const padre = {}, raiz = (x) => (padre[x] === undefined || padre[x] === x ? x : (padre[x] = raiz(padre[x])));
      nivel.forEach(([i, j]) => { padre[raiz(i)] = raiz(j); });
      const comp = {};
      nivel.forEach((p) => { (comp[raiz(p[0])] = comp[raiz(p[0])] || []).push(p); });
      const grupos = [], sueltos = [];
      Object.values(comp).forEach((ps) => {
        const gente = [...new Set(ps.flatMap((p) => [p[0], p[1]]))];
        let posibles = 0;
        gente.forEach((a, x) => gente.slice(x + 1).forEach((b) => { if (paresMisma || otra(a, b)) posibles++; }));
        if (gente.length >= 3 && ps.length === posibles) {
          const porS = {};
          gente.forEach((i) => { const s = siglaEn(d, w.bancadas, i) || 'sin bancada'; porS[s] = (porS[s] || 0) + 1; });
          const composicion = Object.entries(porS).map(([s, n]) => `${s} ${n}`).join(', ');
          const que = paresMisma ? 'todos con todos' : 'todos con todos los de otra bancada';
          grupos.push(`<li class="pares__grupo"><details><summary><b>${gente.length} parlamentarios</b> (${composicion}), ${que} · ${rangoCompartidas(ps.map((p) => p[3]))}</summary>
            <ul class="pares__gente">${gente.sort((a, b) => d.parlamentarios[a].nombre.localeCompare(d.parlamentarios[b].nombre)).map((i) => `<li>${boton(i)}</li>`).join('')}</ul></details></li>`);
          return;
        }
        sueltos.push(...ps);
      });
      // Primero los grupos; luego los pares con más votaciones compartidas (el mismo porcentaje con más votos es más evidencia).
      const MAX = 8;
      const orden = (ps) => ps.sort((a, b) => b[3] - a[3] || d.parlamentarios[a[0]].nombre.localeCompare(d.parlamentarios[b[0]].nombre));
      const fila = ([i, j, , co]) => `<li>${boton(i)} y ${boton(j)} <span class="meta">· ${co} votaciones compartidas</span></li>`;
      let bloques;
      if (sueltos.length <= MAX) bloques = grupos.concat(orden(sueltos).map(fila));
      else {
        // Muchos empates: se resumen por combinación de bancadas, con quiénes participan y cuántos pares tiene cada uno.
        const porCombo = {};
        sueltos.forEach((p) => { const k = [siglaEn(d, w.bancadas, p[0]) || 'sin bancada', siglaEn(d, w.bancadas, p[1]) || 'sin bancada'].sort().join(' y '); (porCombo[k] = porCombo[k] || []).push(p); });
        bloques = grupos.concat(Object.entries(porCombo).sort((a, b) => b[1].length - a[1].length).map(([k, ps]) => {
          const cuenta = {};
          ps.forEach(([i, j]) => { cuenta[i] = (cuenta[i] || 0) + 1; cuenta[j] = (cuenta[j] || 0) + 1; });
          const gente = Object.keys(cuenta).map(Number).sort((a, b) => cuenta[b] - cuenta[a] || d.parlamentarios[a].nombre.localeCompare(d.parlamentarios[b].nombre));
          const porS = {};
          gente.forEach((i) => { const x = siglaEn(d, w.bancadas, i) || 'sin bancada'; porS[x] = (porS[x] || 0) + 1; });
          const [s1, s2] = k.split(' y ');
          const titulo = s1 === s2 ? `dentro de ${s1}` : k;
          return `<li class="pares__combo"><details><summary><b>${ps.length} pares ${esc(titulo)}</b> (${gente.length} parlamentarios: ${Object.entries(porS).map(([x, n]) => `${n} de ${x}`).join(' y ')}) · ${rangoCompartidas(ps.map((p) => p[3]))}</summary>
            <ul class="pares__gente">${gente.map((i) => `<li>${boton(i)} <span class="meta">· en ${cuenta[i]} pares</span></li>`).join('')}</ul>
            <details><summary>Ver los ${ps.length} pares</summary><ul>${orden(ps).map(fila).join('')}</ul></details></details></li>`;
        }));
      }
      const vistos = bloques.slice(0, MAX).join(''), resto = bloques.slice(MAX);
      return `<li><p class="pares__nivel">${k + 1}.º · ${etq[k]} de coincidencia${nivel.length > 1 ? ` <span class="meta">(${nivel.length} pares empatados)</span>` : ''}</p>
        <ul>${vistos}</ul>${resto.length ? `<details><summary>y ${resto.length} más</summary><ul>${resto.join('')}</ul></details>` : ''}</li>`;
    }).join('')}</ol>`;
  }

  function seccionPares(d, w) {
    if (!w.pares) return '';
    return `<section class="pares-sec">${titulo('h2', 'Pares similares', `<p>Los pares de parlamentarios que más votaron igual en las ${w.votaciones} votaciones informativas del periodo. La <b>coincidencia</b> de un par es el porcentaje de votos iguales (Sí, No o Abstención) entre las votaciones que ambos votaron: la misma medida con la que se dibuja el mapa.</p><p>Solo entran los pares que compartieron al menos <b>${w.pares.minimo}</b> votaciones (la mitad de las del periodo), para que no ganen quienes coincidieron en tres o cuatro votos.</p><p>Se muestran los tres primeros niveles de coincidencia con <b>todos los empates</b>. Cuando en un nivel están todos los pares posibles de un grupo de parlamentarios, se muestra el grupo.</p><p>Por defecto solo cuentan los pares de bancadas distintas (bancada al ${fecha(w.referencia)}): dentro de una bancada casi todos votan igual. El interruptor incluye también a los de la misma bancada.</p><p>Votar igual no prueba un acuerdo entre ellos.</p>`)}
      ${interruptorPares('Incluir pares de la misma bancada')}
      <div id="pares-lista">${paresHtml(d, w)}</div></section>`;
  }

  function montarPares(d, w) {
    const caja = document.getElementById('pares-lista');
    if (!caja) return;
    const caj = document.querySelector('[data-pares-misma]');
    caj.addEventListener('change', () => { paresMisma = caj.checked; caja.innerHTML = paresHtml(d, w); });
    caja.addEventListener('click', (ev) => {
      const b = ev.target.closest('[data-par]');
      if (!b || !coordElegir) return;
      document.getElementById('coord-lienzo')?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
      coordElegir(+b.dataset.par);
    });
  }

  // Ficha: quienes votaron más parecido a este parlamentario en todo el periodo.
  function parecidosHtml(d, w, i) {
    const s = siglaEn(d, w.bancadas, i);
    const lista = (w.parecidos[i] || []).filter(([j]) => paresMisma || (s && siglaEn(d, w.bancadas, j) && siglaEn(d, w.bancadas, j) !== s));
    const niveles = primerosNiveles(lista, (x) => [x[1], x[2]]);
    if (!niveles.length) return `<p class="meta">Nadie${paresMisma ? '' : ' de otra bancada'} compartió con este parlamentario al menos ${w.pares.minimo} votaciones informativas.</p>`;
    const etq = etiquetasNiveles(niveles.map((nv) => [nv[0][1], nv[0][2]]));
    return `<ol class="pares">${niveles.map((nivel, k) => {
      const filas = nivel.sort((a, b) => d.parlamentarios[a[0]].nombre.localeCompare(d.parlamentarios[b[0]].nombre))
        .map(([j, , co]) => `<li><a href="#/${d.c}/p/${d.parlamentarios[j].id}">${nomBancada(d, w, j)}</a> <span class="meta">· ${co} votaciones compartidas</span></li>`);
      const MAX = 6;
      return `<li><p class="pares__nivel">${k + 1}.º · ${etq[k]} de coincidencia${nivel.length > 1 ? ` <span class="meta">(${nivel.length} empatados)</span>` : ''}</p>
        <ul>${filas.slice(0, MAX).join('')}</ul>${filas.length > MAX ? `<details><summary>y ${filas.length - MAX} más</summary><ul>${filas.slice(MAX).join('')}</ul></details>` : ''}</li>`;
    }).join('')}</ol>`;
  }

  function seccionParecidos(d, i) {
    const w = (d.alianzas || []).find((x) => x.id === 'todo');
    if (!w || !w.parecidos) return '';
    despues.push(() => {
      const caja = document.getElementById('parecidos-lista'), caj = document.querySelector('[data-pares-misma]');
      if (caja && caj) caj.addEventListener('change', () => { paresMisma = caj.checked; caja.innerHTML = parecidosHtml(d, w, i); });
    });
    return `${titulo('h2', 'Votan más parecido', `<p>Los parlamentarios que más votaron igual que este en las ${w.votaciones} votaciones informativas de todo el periodo (del ${fecha(w.desde)} al ${fecha(w.hasta)}). La <b>coincidencia</b> es el porcentaje de votos iguales (Sí, No o Abstención) entre las votaciones que ambos votaron, la misma medida de las <a href="#/${d.c}/analisis">coordenadas parlamentarias</a>.</p><p>Solo entran quienes compartieron al menos <b>${w.pares.minimo}</b> votaciones con él (la mitad de las del periodo). Se muestran los tres primeros niveles con todos los empates.</p><p>Por defecto solo cuentan los de otras bancadas (bancada al ${fecha(w.referencia)}); el interruptor incluye a los de su misma bancada.</p><p>Votar igual no prueba un acuerdo.</p>`)}
      ${interruptorPares('Incluir a los de su misma bancada')}
      <div id="parecidos-lista">${parecidosHtml(d, w, i)}</div>`;
  }

  // ---------- Coordenadas parlamentarias ----------

  const coordSel = {};  // parlamentario seleccionado por cámara: sobrevive al cambio de vista y de método
  const coordZoom = {};  // acercamiento 2D por cámara, periodo y método
  const POCAS_VOTACIONES = 15;  // con menos, el mapa se dibuja (mínimo: MIN_VOTACIONES en alianzas.py) con un aviso
  function coordenadas(d, w, metodo, dims) {
    const r = w.metodos[metodo][dims];
    const otra = w.metodos[metodo][dims === '2' ? '3' : '2'];
    const ajuste = metodo === 'wnominate'
      ? `W-NOMINATE 2D: acierto ${pctN(r.acierto)} sobre ${r.observaciones.toLocaleString(NUM)} votos Sí/No en ${r.votos} votaciones; fuera del ajuste quedan ${r.abstenciones.toLocaleString(NUM)} abstenciones y ${r.sin_voto.toLocaleString(NUM)} ausencias o votos sin posición.`
      : metodo === 'pca'
      ? `Varianza explicada acumulada de las ${dims} componentes visibles: ${pctN(r.varianza)} (con ${dims === '2' ? 3 : 2}: ${pctN(otra.varianza)}).`
      : `Estrés-1 de Kruskal: ${r.estres.toFixed(3).replace('.', ',')} (con ${dims === '2' ? 3 : 2} dimensiones: ${otra.estres.toFixed(3).replace('.', ',')}); r² entre distancias de voto y del mapa: ${r.r2.toFixed(3).replace('.', ',')}. No es varianza explicada.`;
    const enMapa = new Set(r.puntos.map((p) => p[0]));
    // En una comisión, fuera del mapa solo cuentan sus votantes, no el resto de la cámara.
    const fuera = d.parlamentarios.filter((_, i) => !enMapa.has(i) && (!String(w.id).startsWith('com-') || w.validos[i] > 0));
    const pocas = w.votaciones < POCAS_VOTACIONES
      ? `<p class="aviso-datos"><b>Mapa con pocas votaciones (${w.votaciones})</b>: las posiciones son orientativas y pueden cambiar bastante con unas pocas votaciones más.</p>` : '';
    return `${pocas}<div class="coord" data-metodo="${metodo}" data-dims="${dims}">
      <div class="coord__lienzo" id="coord-lienzo"></div>
      <div class="coord__lado"><div id="coord-ficha" class="micro en-lado" role="region" aria-label="Parlamentario seleccionado" aria-live="polite" hidden></div><p class="meta">Bancada de cada punto: la que tenía al ${fecha(w.referencia)}, última votación del periodo.</p>
        ${fuera.length ? `<p class="meta">Fuera del mapa por no compartir al menos tres votaciones válidas con los demás: ${fuera.map((m) => esc(m.nombre)).join('; ')}.</p>` : ''}
      </div></div>
      <p class="meta">${ajuste}</p>${seccionPares(d, w)}`;
  }

  function montarCoordenadas(d, w, metodo, dims, vots) {
    const caja = document.getElementById('coord-lienzo');
    if (!caja) return;
    const r = w.metodos[metodo][dims];
    const siglaDe = (i) => { const b = w.bancadas[i]; return b === '-' ? '' : d.siglas[b.charCodeAt(0) - 65].sigla; };
    const colorDe = (i) => d.color[siglaDe(i)] || '#c8c8c8';
    // Lugares del mapa: quienes tienen las mismas coordenadas publicadas comparten un solo punto, partido en
    // gajos por bancada y con el número de parlamentarios (antes uno tapaba al otro y se veía otro color).
    const lugares = [], porClave = {}, lugarDe = {};
    r.puntos.forEach((p) => {
      const clave = p.slice(1).join(',');
      let L = porClave[clave];
      if (!L) { L = porClave[clave] = { k: lugares.length, x: p[1], y: p[2], z: p[3], ids: [] }; lugares.push(L); }
      L.ids.push(p[0]); lugarDe[p[0]] = L.k;
    });
    const orden = d.siglas.map((s) => s.sigla).concat(['']);
    lugares.forEach((L) => {
      L.ids.sort((a, b) => (orden.indexOf(siglaDe(a)) - orden.indexOf(siglaDe(b))) || d.parlamentarios[a].nombre.localeCompare(d.parlamentarios[b].nombre));
      const n = {};
      L.ids.forEach((i) => { n[siglaDe(i)] = (n[siglaDe(i)] || 0) + 1; });
      L.gajos = orden.filter((s) => n[s]).map((s) => [d.color[s] || '#c8c8c8', n[s], s]);
    });
    const ctx = (i) => ({ fecha: w.referencia, letra: w.bancadas[i], validos: w.validos[i], votaciones: w.votaciones, juntos: lugares[lugarDe[i]].ids.filter((j) => j !== i), lugar: lugarDe[i], bancadas: w.bancadas });
    r.puntos.forEach(([i]) => foto(d.parlamentarios[i].foto));  // miniaturas (~5 KB) precargadas: la microficha sale con foto
    const grupo = (k) => grupoHtml(d, w, lugares[k].ids);
    // Votaciones informativas de esta ventana (las mismas del mapa) para comparar dos parlamentarios.
    const votosInfo = vots || votosVentana(d, w) || [];
    const esComision = !(d.alianzas || []).some((x) => x.id === w.id);
    const urlVoto = (e) => (esComision ? `#/${d.c}/comisiones/${w.id}/v/${e.id}` : `#/${d.c}/v/${e.id}`);
    const comparar = (a, b) => {
      const iguales = [], distintos = [];
      let comunes = 0;
      for (const e of votosInfo) {
        const va = e.v[a], vb = e.v[b];
        if (!'SNA'.includes(va) || !'SNA'.includes(vb)) continue;
        comunes++;
        if (va === vb) iguales.push(e); else distintos.push(e);
      }
      const porFecha = (x, y) => (y.fecha + (y.hora || '') + y.id).localeCompare(x.fecha + (x.hora || '') + x.id);
      iguales.sort(porFecha); distintos.sort(porFecha);
      return { comunes, iguales, distintos };
    };
    const personaCmpHtml = (i) => {
      const m = d.parlamentarios[i], s = siglaEn(d, w.bancadas, i);
      return `<div class="micro__cab">${avatar(m, 44)}<div><p class="micro__nom"><a href="#/${d.c}/p/${m.id}">${esc(m.nombre)}</a></p>
        <p class="meta"><span class="punto" style="background:${d.color[s] || '#ccc'}"></span> ${esc(s ? nombreSigla(d, s) : 'sin bancada')}</p></div></div>`;
    };
    const votosCmpHtml = (lista, tipo) => {
      if (!lista.length) return `<p class="meta">No hay votaciones informativas de este periodo en que ${tipo === 'C' ? 'coincidieran' : 'votaran distinto'}.</p>`;
      const fila = (e) => `<li><a href="${urlVoto(e)}">${esc(corto(legible(e.asunto, e.presidente) || 'Votación', 200))}</a><br><span class="meta">${fecha(e.fecha)}${e.hora ? `, ${esc(e.hora)}` : ''}${e.sesion ? ` · sesión ${esc(e.sesion)}` : ''}</span></li>`;
      return `<ol class="coord-comp__votos">${lista.slice(0, 3).map(fila).join('')}</ol>`;
    };
    const comparacionHtml = (estado) => {
      const { a, b, filtro } = estado, c = comparar(a, b), dec = c.comunes >= 3;
      const dist = dec ? 1 - c.iguales.length / c.comunes : null;
      return `${personaCmpHtml(a)}<p class="meta coord-comp__vs">comparado con</p>${personaCmpHtml(b)}
        <div class="coord-comp__resumen">
          ${dec ? `<p><b>Distancia: ${dist.toFixed(3).replace('.', ',')}</b> <span class="meta">(1 − proporción de votos iguales)</span></p>
            <p>Votaron igual en <b>${c.iguales.length}</b> de <b>${c.comunes}</b> votaciones informativas que ambos votaron: <b>${pctPar([c.iguales.length, c.comunes])}</b> de coincidencia.</p>`
            : `<p class="meta">Tienen ${c.comunes} votación${c.comunes === 1 ? '' : 'es'} informativa${c.comunes === 1 ? '' : 's'} en común: hacen falta al menos 3 para calcular la distancia.</p>`}
          <p class="meta">${c.iguales.length} votaciones en que coinciden · ${c.distintos.length} en que votan distinto, de las votaciones informativas que ambos votaron.</p>
        </div>
        <div class="botones" role="group" aria-label="Votaciones en que coinciden o votan distinto"><button type="button" data-cmp-filtro="C" aria-pressed="${filtro === 'C'}">Coinciden (${c.iguales.length})</button><button type="button" data-cmp-filtro="D" aria-pressed="${filtro === 'D'}">Votan distinto (${c.distintos.length})</button></div>
        ${votosCmpHtml(filtro === 'C' ? c.iguales : c.distintos, filtro)}
        <p class="micro__acciones"><button type="button" class="boton" data-comparar="${a}">Comparar con otro parlamentario</button></p>`;
    };
    let vista = null;
    let cmp = null;  // {a, b, filtro} mientras se elige el segundo parlamentario o se muestra la comparación
    // En pantallas anchas la ficha seleccionada queda en la columna derecha y el cursor sigue mostrando microfichas.
    const panel = document.getElementById('coord-ficha');
    const enLado = () => panel && getComputedStyle(panel.parentNode.parentNode).gridTemplateColumns.split(' ').length > 1;
    const liberarLado = () => { cmp = null; panel.classList.remove('coord__cmp'); panel.hidden = true; panel.innerHTML = ''; panel.dataset.sel = ''; micro.alLiberar(); };
    // `k2`: el otro punto de la comparación, que también queda marcado.
    const abrirPanel = (html, sel, k, k2 = null) => {
      cerrarMicro(true);
      if (typeof sel === 'number') coordSel[d.c] = sel; else delete coordSel[d.c];
      vista.marcarLugar(k, k2);
      panel.innerHTML = `<button class="micro__x" type="button" aria-label="Quitar la selección" title="Quitar la selección">×</button><div class="micro__in">${html}</div>`;
      panel.hidden = false; panel.dataset.sel = String(sel);
      panel.querySelector('.micro__x').addEventListener('click', () => { cmp = null; liberarLado(); });
      cablear(panel);
    };
    const fijarLadoHtml = (html, sel, k) => { cmp = null; abrirPanel(html, sel, k); };
    const fijarLado = (i) => fijarLadoHtml(microficha(d, i, ctx(i)), i, lugarDe[i]);
    const renderComparacion = () => {
      const estado = cmp;
      abrirPanel(comparacionHtml(estado), 'cmp', lugarDe[estado.b], lugarDe[estado.a]);
      cmp = estado;
      panel.classList.add('coord__cmp');
    };
    const iniciarComparacion = (a) => {
      const html = `${microficha(d, a, ctx(a), false)}<div class="coord-comp__aviso"><p><b>Comparando.</b> Elige otro parlamentario en el mapa para ver la distancia entre ambos y sus últimas votaciones informativas en que coinciden o votan distinto.</p>
        <p class="meta">Si eliges un punto con número, reúne a varios parlamentarios: podrás escoger a uno.</p>
        <button type="button" class="boton" data-cmp-cancel>Cancelar</button></div>`;
      abrirPanel(html, 'cmp-pend', lugarDe[a]);
      cmp = { a, b: null, filtro: 'C' };
      panel.classList.add('coord__cmp');
      if (!enLado()) panel.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
    };
    // Botones dentro de las tarjetas: un nombre abre su tarjeta; «ver el grupo», la del lugar compartido.
    const cablear = (el) => {
      el.querySelectorAll('[data-sel]').forEach((b) => b.addEventListener('click', () => desdeLista(+b.dataset.sel)));
      el.querySelectorAll('[data-grupo]').forEach((b) => b.addEventListener('click', () => { const k = +b.dataset.grupo, p = vista.pantallaLugar(k); seleccionarGrupo(k, p[0], p[1]); }));
      el.querySelectorAll('[data-comparar]').forEach((b) => b.addEventListener('click', () => iniciarComparacion(+b.dataset.comparar)));
      el.querySelectorAll('[data-cmp-cancel]').forEach((b) => b.addEventListener('click', () => { cmp = null; liberarLado(); }));
      el.querySelectorAll('[data-cmp-filtro]').forEach((b) => b.addEventListener('click', () => { if (!cmp) return; cmp.filtro = b.dataset.cmpFiltro; renderComparacion(); }));
    };
    const abrir = (html, x, y, fijo, id) => { abrirMicro(html, x, y, fijo, id); cablear(micro.el); };
    const posar = (k, x, y) => {
      clearTimeout(micro.tSalir); clearTimeout(micro.tPosar);
      if (micro.fijo || (cmp && cmp.b === null)) return;
      const L = lugares[k];
      micro.tPosar = setTimeout(() => (L.ids.length > 1 ? abrir(grupo(k), x, y, false, 'g' + k) : abrir(microficha(d, L.ids[0], ctx(L.ids[0]), false), x, y, false, L.ids[0])), 600);
    };
    const salir = () => { clearTimeout(micro.tPosar); if (!micro.fijo) micro.tSalir = setTimeout(() => cerrarMicro(), 300); };
    const seleccionar = (i, x, y) => {
      if (i === null || i === undefined) return;
      if (cmp && cmp.b === null) {  // segundo clic de «Comparar con otro parlamentario»
        if (i === cmp.a) return;
        cmp.b = i;
        renderComparacion();
        return;
      }
      if (enLado()) { if (!panel.hidden && panel.dataset.sel === String(i)) liberarLado(); else fijarLado(i); return; }
      cmp = null;
      if (panel && !panel.hidden) liberarLado();  // no dejar abierta la comparación anterior
      if (micro.fijo && micro.i === i) { cerrarMicro(true); return; }
      coordSel[d.c] = i; vista.marcar(i);
      abrir(microficha(d, i, ctx(i)), x, y, true, i);
    };
    const seleccionarGrupo = (k, x, y) => {
      const L = lugares[k];
      if (L.ids.length === 1) { seleccionar(L.ids[0], x, y); return; }
      if (cmp && cmp.b === null) {
        const estado = cmp;
        const html = `<div class="coord-comp__aviso"><p><b>Comparando.</b> Este punto reúne a ${L.ids.length} parlamentarios: elige con quién comparar.</p><button type="button" class="boton" data-cmp-cancel>Cancelar</button></div>${grupo(k)}`;
        abrirPanel(html, 'cmp-pend', k, lugarDe[estado.a]);
        cmp = estado;
        panel.classList.add('coord__cmp');
        return;
      }
      if (enLado()) { if (!panel.hidden && panel.dataset.sel === 'g' + k) liberarLado(); else fijarLadoHtml(grupo(k), 'g' + k, k); return; }
      cmp = null;
      if (panel && !panel.hidden) liberarLado();  // no dejar abierta la comparación anterior
      if (micro.fijo && micro.i === 'g' + k) { cerrarMicro(true); return; }
      delete coordSel[d.c]; vista.marcarLugar(k);
      abrir(grupo(k), x, y, true, 'g' + k);
    };
    // Clic con Shift, Cmd o Ctrl: suma el punto a la selección. Con uno elegido, los compara; con dos, cambia el segundo.
    // Repetirlo sobre un punto ya elegido lo quita.
    const sumarAComparacion = (k, x, y) => {
      const L = lugares[k], solo = L.ids.length === 1 ? L.ids[0] : null;
      if (cmp && cmp.b !== null && solo !== null && (solo === cmp.a || solo === cmp.b)) {
        const queda = solo === cmp.a ? cmp.b : cmp.a, p = vista.pantallaLugar(lugarDe[queda]);
        liberarLado(); seleccionar(queda, p[0], p[1]);
        return;
      }
      const a = cmp ? cmp.a : coordSel[d.c];
      if (a === undefined) { if (solo !== null) iniciarComparacion(solo); else seleccionarGrupo(k, x, y); return; }
      if (solo === a) { if (cmp || enLado()) liberarLado(); else cerrarMicro(true); return; }
      cmp = { a, b: null, filtro: cmp ? cmp.filtro : 'C' };
      seleccionarGrupo(k, x, y);
      if (!enLado()) panel.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
    };
    const alClic = (k, x, y, varios) => { if (k !== null && k !== undefined) (varios && panel ? sumarAComparacion : seleccionarGrupo)(k, x, y); };
    micro.alLiberar = () => { delete coordSel[d.c]; vista && vista.marcarLugar(null); };
    if (panel) micro.alEscape = () => { if (!panel.hidden && panel.isConnected) { liberarLado(); return true; } };
    const desdeLista = (i) => {
      const p = vista.pantallaLugar(lugarDe[i]) || [innerWidth / 2, innerHeight / 3];
      seleccionar(i, p[0], p[1]);
    };
    coordElegir = (i) => { if (lugarDe[i] !== undefined) desdeLista(i); };
    if (w.pares) montarPares(d, w);
    const reabrir = () => { const i = coordSel[d.c]; if (i !== undefined && lugarDe[i] !== undefined) { if (enLado()) { fijarLado(i); return; } vista.marcar(i); const p = vista.pantallaLugar(lugarDe[i]); if (p) abrir(microficha(d, i, ctx(i)), p[0], p[1], true, i); } };

    if (dims === '2') {
      // En pantallas angostas se usa un lienzo casi cuadrado: puntos, etiquetas y áreas táctiles más grandes.
      const estrecho = caja.clientWidth > 0 && caja.clientWidth < 520;
      const W = estrecho ? 420 : 640, H = estrecho ? 420 : 460, m = 22, S = (W - 2 * m) / 2.1, Sy = (H - 2 * m) / 2.1;
      const clave = `${d.c}-${w.id}-${metodo}`;
      const z = (coordZoom[clave] = coordZoom[clave] || { k: 1, x0: 0, y0: 0 });  // se conserva al volver a esta vista
      const px = (x) => W / 2 + (x - z.x0) * z.k * S, py = (y) => H / 2 - (y - z.y0) * z.k * Sy;
      const RS = estrecho ? 9.5 : 6.5;  // radio de un lugar con un solo parlamentario
      const RG = estrecho ? 12 : 8.5;   // radio de un lugar compartido
      const toque = (r) => estrecho ? `<circle class="toque" r="${r}" fill="transparent"/>` : '';
      const gajo = (a0, a1, color) => {
        const p = (a) => `${(RG * Math.cos(a)).toFixed(2)} ${(RG * Math.sin(a)).toFixed(2)}`;
        return `<path d="M0 0L${p(a0)}A${RG} ${RG} 0 ${a1 - a0 > Math.PI ? 1 : 0} 1 ${p(a1)}Z" fill="${color}"/>`;
      };
      const dibujo = (L) => {
        if (L.ids.length === 1) return `<g class="lugar" data-k="${L.k}">${toque(RS + 9)}<circle r="${RS}" fill="${colorDe(L.ids[0])}" stroke="#fff" stroke-width="2"/></g>`;
        let a = -Math.PI / 2;
        const tot = L.ids.length;
        const gajos = L.gajos.length === 1 ? `<circle r="${RG}" fill="${L.gajos[0][0]}"/>`
          : L.gajos.map(([color, n]) => { const a0 = a; a += (2 * Math.PI * n) / tot; return gajo(a0, a, color); }).join('');
        const bi = RG - 0.5, ir = estrecho ? 8 : 6.5;
        return `<g class="lugar grupo" data-k="${L.k}">${toque(RG + 8)}${gajos}<circle r="${RG}" fill="none" stroke="#fff" stroke-width="2"/>`
          + `<circle class="insignia" cx="${bi}" cy="${-bi}" r="${ir}"/><text class="insignia-n" x="${bi}" y="${-bi}" dy=".35em" text-anchor="middle">${tot}</text></g>`;
      };
      const pts = lugares.map(dibujo).join('');
      const cent = {};
      r.puntos.forEach(([i, x, y]) => { const s = siglaDe(i); if (!s) return; (cent[s] = cent[s] || []).push([x, y]); });
      const etqs = Object.entries(cent).filter(([, v]) => v.length >= 3).map(([s, v]) => [s, v.reduce((a, p) => a + p[0], 0) / v.length, v.reduce((a, p) => a + p[1], 0) / v.length]);
      caja.innerHTML = `<svg viewBox="0 0 ${W} ${H}" tabindex="0" role="img" aria-label="Coordenadas parlamentarias en 2D: cada punto es un parlamentario; un punto con número reúne a quienes tienen las mismas coordenadas. Teclas: más y menos acercan y alejan, flechas desplazan, cero restablece. La lista accesible está al lado">
        <defs><clipPath id="coord-clip"><rect width="${W}" height="${H}" rx="10"/></clipPath></defs>
        <rect width="${W}" height="${H}" fill="#fff" rx="10"/><g clip-path="url(#coord-clip)"><line class="eje-x" stroke="#ececf0"/><line class="eje-y" stroke="#ececf0"/>
        <g class="nodos">${pts}</g>${etqs.map(([s]) => `<text text-anchor="middle" class="etq-mapa">${s}</text>`).join('')}<circle class="sel" r="10" fill="none" stroke="#1c1c1c" stroke-width="2" visibility="hidden"/><circle class="sel" r="10" fill="none" stroke="#1c1c1c" stroke-width="2" visibility="hidden"/></g>
        <text class="zoom-etq" x="${W - 12}" y="${H - 12}" text-anchor="end"></text></svg>`;
      const svg = caja.querySelector('svg'), sels = [...svg.querySelectorAll('.sel')];
      const nodos = [...svg.querySelectorAll('.nodos .lugar')], textos = [...svg.querySelectorAll('.etq-mapa')];
      let marcados = [null, null];
      const colocar = () => {
        lugares.forEach((L) => nodos[L.k].setAttribute('transform', `translate(${px(L.x).toFixed(1)} ${py(L.y).toFixed(1)})`));
        etqs.forEach(([, x, y], k) => { textos[k].setAttribute('x', px(x).toFixed(1)); textos[k].setAttribute('y', (py(y) - 12).toFixed(1)); });
        const ex = svg.querySelector('.eje-x'), ey = svg.querySelector('.eje-y');
        ex.setAttribute('x1', 0); ex.setAttribute('x2', W); ex.setAttribute('y1', py(0)); ex.setAttribute('y2', py(0));
        ey.setAttribute('y1', 0); ey.setAttribute('y2', H); ey.setAttribute('x1', px(0)); ey.setAttribute('x2', px(0));
        svg.querySelector('.zoom-etq').textContent = z.k > 1.001 ? `× ${z.k.toFixed(1).replace('.', ',')}` : '';
        if (marcados[0] !== null) vista.marcarLugar(...marcados);
      };
      // Acercar con el punto (sx, sy) del lienzo fijo: lo que está bajo el cursor no se mueve.
      const acercar = (f, sx = W / 2, sy = H / 2) => {
        const k = Math.min(40, Math.max(1, z.k * f));
        const dx = (sx - W / 2) / S, dy = (H / 2 - sy) / Sy;
        z.x0 += dx / z.k - dx / k; z.y0 += dy / z.k - dy / k; z.k = k;
        if (k === 1) { z.x0 = 0; z.y0 = 0; }
        colocar();
      };
      const mover = (ddx, ddy) => { z.x0 -= ddx / (z.k * S); z.y0 += ddy / (z.k * Sy); colocar(); };
      const restablecer = () => { z.k = 1; z.x0 = 0; z.y0 = 0; colocar(); };
      const enLienzo = (ev) => { const p = new DOMPoint(ev.clientX, ev.clientY).matrixTransform(svg.getScreenCTM().inverse()); return [p.x, p.y]; };
      const lugarEv = (ev) => { const g = ev.target.closest?.('.lugar'); return g ? +g.dataset.k : null; };
      vista = {
        marcarLugar(k, k2 = null) {
          marcados = [k ?? null, k2 === k ? null : k2];
          marcados.forEach((x, j) => this.rodear(sels[j], x));
        },
        rodear(sel, k) {
          const n = k === null ? null : nodos[k];
          sel.setAttribute('visibility', n ? 'visible' : 'hidden');
          if (!n) return;
          // El marcado va al final del grupo: en SVG se pinta encima de los puntos vecinos.
          if (n.nextSibling) n.parentNode.appendChild(n);
          const L = lugares[k];
          const sr = estrecho ? 14 : 10;
          sel.setAttribute('r', L.ids.length > 1 ? sr + 2 : sr);
          sel.setAttribute('cx', px(L.x).toFixed(1)); sel.setAttribute('cy', py(L.y).toFixed(1));
        },
        marcar(i) { this.marcarLugar(i === null ? null : lugarDe[i]); },
        pantallaLugar(k) { const n = nodos[k]; if (!n) return null; const b = n.getBoundingClientRect(); return [b.left + b.width / 2, b.top + b.height / 2]; },
        restablecer, acercar: (f) => acercar(1 / f),
      };
      colocar();
      svg.addEventListener('wheel', (ev) => { ev.preventDefault(); const [sx, sy] = enLienzo(ev); acercar(Math.exp(-ev.deltaY * (ev.deltaMode ? 0.05 : 0.0015)), sx, sy); }, { passive: false });
      svg.addEventListener('dblclick', (ev) => { if (lugarEv(ev) === null) { const [sx, sy] = enLienzo(ev); acercar(2, sx, sy); } });
      // Arrastrar desplaza (y nunca abre fichas); dos dedos acercan.
      const dedos = new Map();
      let arrastre = 0, previo = null, distancia = 0;
      svg.addEventListener('pointerdown', (ev) => { dedos.set(ev.pointerId, enLienzo(ev)); arrastre = 0; previo = enLienzo(ev); if (dedos.size === 2) { const [a, b] = [...dedos.values()]; distancia = Math.hypot(a[0] - b[0], a[1] - b[1]); } });
      svg.addEventListener('pointermove', (ev) => {
        if (!dedos.has(ev.pointerId)) return;
        const p = enLienzo(ev);
        dedos.set(ev.pointerId, p);
        if (dedos.size === 2) {
          const [a, b] = [...dedos.values()], dn = Math.hypot(a[0] - b[0], a[1] - b[1]);
          if (distancia) acercar(dn / distancia, (a[0] + b[0]) / 2, (a[1] + b[1]) / 2);
          distancia = dn; arrastre = 99; return;
        }
        const ddx = p[0] - previo[0], ddy = p[1] - previo[1];
        arrastre += Math.abs(ddx) + Math.abs(ddy);
        if (arrastre > 4 && z.k > 1) { svg.setPointerCapture(ev.pointerId); clearTimeout(micro.tPosar); mover(ddx, ddy); }
        previo = p;
      });
      const soltar = (ev) => { dedos.delete(ev.pointerId); if (dedos.size < 2) distancia = 0; };
      svg.addEventListener('pointerup', soltar); svg.addEventListener('pointercancel', soltar);
      svg.addEventListener('keydown', (ev) => {
        const t = { '+': () => acercar(1.5), '=': () => acercar(1.5), '-': () => acercar(1 / 1.5), '0': restablecer,
          ArrowLeft: () => mover(40, 0), ArrowRight: () => mover(-40, 0), ArrowUp: () => mover(0, 40), ArrowDown: () => mover(0, -40) }[ev.key];
        if (t) { ev.preventDefault(); t(); }
      });
      svg.addEventListener('pointerover', (ev) => { const k = lugarEv(ev); if (k !== null && ev.pointerType !== 'touch' && !dedos.size) posar(k, ev.clientX, ev.clientY); });
      svg.addEventListener('pointerout', (ev) => { const k = lugarEv(ev); if (k !== null && !ev.relatedTarget?.closest?.(`.lugar[data-k="${k}"]`)) salir(); });
      svg.addEventListener('click', (ev) => { const k = lugarEv(ev); if (k !== null && arrastre <= 4) alClic(k, ev.clientX, ev.clientY, conVarios(ev)); });
      svg.addEventListener('mousedown', (ev) => { if (ev.shiftKey) ev.preventDefault(); });  // Shift + clic no selecciona texto
      document.querySelectorAll('[data-cam3]').forEach((b) => b.addEventListener('click', () => {
        if (b.dataset.cam3 === 'reset') restablecer(); else acercar(b.dataset.cam3 === 'mas' ? 1.5 : 1 / 1.5);
      }));
      reabrir();
      return;
    }
    caja.innerHTML = '<p class="meta">Cargando la vista 3D…</p>';
    import('./coord3d.js?v=20270101b').then(({ montar }) => {
      if (!caja.isConnected) return;
      caja.innerHTML = '';
      const v3 = montar(caja, lugares.map((L) => ({ i: L.k, x: L.x, y: L.y, z: L.z, n: L.ids.length, gajos: L.gajos })), {
        color: (k) => colorDe(lugares[k].ids[0]), alPosar: posar, alSalir: salir, alClic,
      });
      vista = {
        marcarLugar: (k, k2) => v3.marcar(k ?? null, k2 ?? null),
        marcar: (i) => v3.marcar(i === null ? null : lugarDe[i]),
        pantallaLugar: (k) => v3.pantalla(k),
        restablecer: v3.restablecer, acercar: v3.acercar,
      };
      document.querySelectorAll('[data-cam3]').forEach((b) => b.addEventListener('click', () => {
        if (b.dataset.cam3 === 'reset') v3.restablecer(); else v3.acercar(b.dataset.cam3 === 'mas' ? 0.85 : 1 / 0.85);
      }));
      window.addEventListener('hashchange', () => v3.destruir(), { once: true });
      requestAnimationFrame(reabrir);
    }).catch((err) => { caja.innerHTML = `<p class="meta">No se pudo abrir la vista 3D en este navegador (${esc(err.message)}). La vista 2D sigue disponible.</p>`; });
  }

  function coincidencias(d, vots, minVotos = 3, minPar = 0) {
    const siglas = d.siglas.map((s) => s.sigla);
    const par = {}, coh = {}, nvot = {}, miembros = {};
    for (const e of vots) {
      const M = mayorias(d, e);
      for (let i = 0; i < e.v.length; i++) if ('SNA'.includes(e.v[i]) && d.sigla(e, i)) (miembros[d.sigla(e, i)] = miembros[d.sigla(e, i)] || new Set()).add(i);
      for (const a of siglas) {
        if (!M[a]) continue;
        nvot[a] = (nvot[a] || 0) + 1;
        (coh[a] = coh[a] || [0, 0]); coh[a][0] += M[a].con; coh[a][1] += M[a].tot;
        for (const b of siglas) {
          if (!M[b] || !M[a].may || !M[b].may) continue;
          const k = a + '|' + b; (par[k] = par[k] || [0, 0]); par[k][1]++; if (M[a].may === M[b].may) par[k][0]++;
        }
      }
    }
    // Filas y columnas en el mismo orden, de más a menos cohesionada: la diagonal queda en su sitio.
    const activas = siglas.filter((s) => coh[s] && coh[s][1] >= minVotos * vots.length).sort((a, b) => coh[b][0] / coh[b][1] - coh[a][0] / coh[a][1]);
    // Escala secuencial de un solo tono (azul Ushnu): más oscuro = coinciden más.
    const tono = (x) => `rgba(31,42,104,${(0.08 + 0.92 * x).toFixed(2)})`;
    const nombre = (s) => esc(d.siglas.find((z) => z.sigla === s).nombre);
    const celdas = activas.map((a) => `<tr><th title="${nombre(a)}"><span class="punto" style="background:${d.color[a]}"></span> ${a}</th>${activas.map((b) => {
      if (a === b) return '<td class="n celda">—</td>';
      const [c, t] = par[a + '|' + b] || [0, 0];
      if (minPar && t < minPar) return insuficiente(c, t);
      const x = t ? c / t : 0;
      return `<td class="n celda" style="background:${tono(x)};color:${x > 0.55 ? '#fff' : 'var(--tinta)'}"${detalle(`${a} y ${b} votaron igual (mayoría de cada bancada) en ${c} de ${t} votaciones`)}>${pct(c, t)}</td>`;
    }).join('')}${(() => { const x = coh[a][0] / coh[a][1]; if (minPar && nvot[a] < minPar) return `<td class="cohesion insuf"${detalle(`Evidencia insuficiente: ${coh[a][0]} de ${coh[a][1]} votos en ${nvot[a]} votaciones (hacen falta ${minPar} votaciones)`)}><small>${coh[a][0]} de ${coh[a][1]} votos</small></td>`; const nm = miembros[a].size, uno = nm === 1;
      return `<td class="cohesion"${detalle(`${a}: ${miles(coh[a][0])} de ${miles(coh[a][1])} votos con la mayoría de su bancada, de ${nm} miembro${uno ? '' : 's'}`)}><div class="coh-in"><div class="barra"><i style="width:${(x * 100).toFixed(1)}%;background:${d.color[a]}"></i></div><b>${uno ? '<span class="meta">1 miembro</span>' : pctN(x)}</b></div>${uno ? '' : `<small class="meta">${nm} miembros</small>`}</td>`; })()}</tr>`).join('');
    return { matriz: `<div class="tabla"><table class="matriz"><thead><tr><th></th>${activas.map((s) => `<th class="n" title="${nombre(s)}">${s}</th>`).join('')}<th class="cohesion">Cohesión interna</th></tr></thead><tbody>${celdas}</tbody></table></div>`, par, coh, activas, miembros };
  }

  const sigla = (d, s) => (s ? `<a class="sigla" href="#/${d.c}/parlamentarios/${encodeURIComponent(s)}" style="--c:${d.color[s] || '#999'}" title="${esc(nombreSigla(d, s))}">${esc(s)}</a>` : '');

  // Visitantes o entidades más frecuentes: [texto, visitas, parlamentarios, [siglas]] (calculado al publicar).
  function listaTop(d, items, conBancadas) {
    if (!items || !items.length) return '<p class="meta">Sin datos.</p>';
    return `<ol class="top-lista">${items.map(([t, n, np, bs]) => `<li><span class="top-lista__t">${esc(nombreVisita(t))}</span>
      <span class="meta">${n} ${n === 1 ? 'visita' : 'visitas'}${np > 1 ? ` · a ${np} parlamentarios` : ''}</span>${conBancadas && bs.length ? `<span class="top-lista__b">${bs.map((b) => sigla(d, b)).join('')}</span>` : ''}</li>`).join('')}</ol>`;
  }
  const AYUDA_TOPS = '<p>Ingresos registrados en el <a href="https://wb2server.congreso.gob.pe/regvisitastransparencia/">registro de visitas del Congreso</a> con un parlamentario o con su despacho (no se cuentan los invitados a eventos). Las variantes de una misma entidad se unen: siglas («MEF», «MINSA») con su nombre completo, sin el prefijo «Entidad pública –», sin tildes ni signos ni palabras como «de» o «la», y erratas en una sola palabra («Ministerio de Slaud»). No se unen nombres que difieren en algo más (otra provincia, otro sindicato), así que alguna variante puede quedar aparte. Se omiten las vacías o «sin institución». Al pulsar una entidad se ven todas sus variantes; la tabla muestra la entidad tal como se escribió. Los visitantes se cuentan por nombre: dos homónimos se sumarían.</p><p>Las visitas se atribuyen a la bancada actual de cada parlamentario (la de su última acta). «A más bancadas»: quienes visitaron a parlamentarios de más bancadas distintas (al menos dos), luego a más parlamentarios. Una visita no dice qué se trató ni prueba influencia.</p>';
  const visitasTops = (d, k, cuatro = true) => `<p class="meta">${k.visitas.toLocaleString(NUM)} visitas registradas con ${k.parlamentarios} parlamentarios o sus despachos.</p>
    <div class="vis-tops${cuatro ? ' cuatro' : ''}"><div><h3>Entidades declaradas más frecuentes</h3>${listaTop(d, k.entidades, cuatro)}</div><div><h3>Visitantes más frecuentes</h3>${listaTop(d, k.visitantes, cuatro)}</div>
    ${cuatro ? `<div><h3>Entidades que visitaron más bancadas</h3>${listaTop(d, k.entidades_bancadas, true)}</div><div><h3>Visitantes que visitaron más bancadas</h3>${listaTop(d, k.visitantes_bancadas, true)}</div>` : ''}</div>`;

  // Visitas: una sola sección con dos pestañas, la cámara y cada bancada.
  async function visitasVista(c, tipo, arg) {
    const d = await cargar(c), f = await cargarFicha(c), v = f.visitas, k = v.camara;
    const bancada = tipo === 'b';
    const tabs = `<nav class="pestanas" aria-label="Visitas"><a href="#/${c}/visitas"${bancada ? '' : ' aria-current="page"'}>La cámara</a><a href="#/${c}/visitas/b"${bancada ? ' aria-current="page"' : ''}>Por bancada</a></nav>`;
    const intro = `<p>Ingresos registrados en el <a href="https://wb2server.congreso.gob.pe/regvisitastransparencia/">registro de visitas del Congreso</a>. El registro anota el ingreso al edificio y a quién se visita; el motivo es el que declaró el visitante. No dice qué se trató ni prueba influencia alguna. «Sin registros» no es lo mismo que «cero visitas»: no cubre reuniones fuera de los edificios del Congreso.</p>`;
    const bs = Object.entries(v.bancadas || {}).sort((a, b) => b[1].visitas - a[1].visitas);
    const clave = bs.some(([x]) => x === arg) ? arg : bs[0]?.[0];
    const rutaV = bancada && clave ? migas(c, ['visitas', 'Visitas'], esc(nombreSigla(d, clave))) : migas(c, ['visitas', 'Visitas']);
    if (!k || !k.visitas) return `${rutaV}<h1>${CAMARAS[c]}: Visitas</h1>${tabs}<p>No hay datos del registro de visitas.</p>`;
    if (bancada) {
      if (!bs.length) return `${rutaV}<h1>${CAMARAS[c]}: Visitas</h1>${tabs}${intro}<p class="meta">Sin visitas por bancada.</p>`;
      const vis = v.bancadas[clave];
      const sel = `<nav class="bancadas-sel" aria-label="Elegir bancada">${bs.map(([x, z]) => `<a href="#/${c}/visitas/b/${encodeURIComponent(x)}" ${x === clave ? 'aria-current="page"' : ''}><span class="punto" style="background:${d.color[x]}"></span>${esc(nombreSigla(d, x))} <span class="meta">${z.visitas.toLocaleString(NUM)}</span></a>`).join('')}</nav>`;
      return `${rutaV}<h1>${CAMARAS[c]}: Visitas</h1>${tabs}${intro}${sel}
        <h2><span class="punto" style="background:${d.color[clave]}"></span> ${esc(nombreSigla(d, clave))}</h2>
        ${visitasTops(d, vis, false)}
        <p class="meta"><a href="#/${c}/parlamentarios/${encodeURIComponent(clave)}">Ver la bancada en Parlamentarios</a>.</p>`;
    }
    return `${rutaV}<h1>${CAMARAS[c]}: Visitas</h1>${tabs}${intro}
      ${titulo('h2', 'Visitas registradas', AYUDA_TOPS)}
      ${visitasTops(d, k)}`;
  }

  // Faltas de cada parlamentario, por llamado y por jornada: las usan Asistencia y los rankings.
  const MINIMO_ASISTENCIA = { llamado: 10, sesion: 3 };
  function conteoAsistencia(d) {
    if (d.conteoAsis) return d.conteoAsis;
    const asis = d.eventos.filter(ordinaria);
    const ses = (e) => e.ses || e.fecha; // dos sesiones el mismo día se distinguen por su PDF (matutina, vespertina, solemne)
    const dias = [...new Set(asis.map(ses))];
    // Por llamado: ausente, con licencia o presente en cada pase de lista. Por sesión (un día): asistió (presente en
    // todos los llamados en que no tenía licencia), parcial (presente en unos y ausente en otros: llegó tarde o se fue),
    // faltó (ausente en todos) o con licencia (solo licencias). Las constancias del acta ya vienen aplicadas.
    const total = Object.fromEntries(dias.map((f) => [f, { a: 0, q: 0, l: 0, n: 0 }]));
    const filas = d.parlamentarios.map((m, i) => {
      const ll = { a: 0, l: 0, n: 0 }, se = { a: 0, q: 0, l: 0, n: 0 }, faltas = { jornada: [], llamado: [] };
      for (const f of dias) {
        let p = 0, a = 0, l = 0;
        for (const e of asis) {
          if (ses(e) !== f) continue;
          const v = e.v[i];
          if (v === '-') continue;
          if (v === 'a') { a++; faltas.llamado.push(e); } else if (LICENCIA.includes(v)) l++; else p++;
        }
        ll.a += a; ll.l += l; ll.n += p + a + l;
        if (!p && !a && !l) continue;
        const k = a && p ? 'q' : a ? 'a' : !p ? 'l' : '';
        se.n++; total[f].n++;
        if (k) { se[k]++; total[f][k]++; }
        if (k === 'a') faltas.jornada.push(f);
      }
      return { m, llamado: ll, sesion: se, faltas };
    });
    return (d.conteoAsis = { asis, dias, total, filas });
  }

  function inasistencias(d) {
    const { asis, dias, total, filas } = conteoAsistencia(d);
    // Porcentaje sobre lo que le tocó (quien se incorporó después tiene menos); con menos del mínimo no entra.
    const orden = (u, pct) => filas.map((f) => ({ m: f.m, q: 0, ...f[u], parc: f.sesion.q }))
      .filter((f) => !pct || f.n >= MINIMO_ASISTENCIA[u])
      .sort((x, y) => (pct ? (y.a / y.n - x.a / x.n) || (y.q / y.n - x.q / x.n) : (y.a - x.a) || (y.q - x.q)) || (y.l - x.l))
      .slice(0, 15);
    const lista = (u, enPct) => {
      const fs = orden(u, enPct), cuanto = (f, x) => (enPct ? x / f.n : x);
      const max = Math.max(...fs.map((f) => cuanto(f, f.a + f.q + f.l)), enPct ? 0.01 : 1);
      const num = (f, x) => (enPct ? pctN(x / f.n) : x);
      return fs.map((f) => {
        const extra = [f.q ? `${num(f, f.q)} parc.` : '', f.l ? `${num(f, f.l)} lic.` : ''].filter(Boolean).join(' + ');
        const valor = `${num(f, f.a)}${extra ? ` <span class="meta">+ ${extra}</span>` : ''}`;
        const titulo = u === 'sesion'
          ? `Faltó a ${f.a} y asistió en parte a ${f.q} de ${f.n} jornadas; ${f.l} con licencia`
          : `${f.a} ausencias y ${f.l} licencias en ${f.n} llamados de asistencia; llegó tarde o se fue antes en ${f.parc} jornadas`;
        const seg = (x, cls) => `<i style="width:${(100 * cuanto(f, x) / max).toFixed(1)}%" class="${cls}"></i>`;
        return `<div class="fila-barra"><span class="nom-b"><a href="#/${d.c}/p/${f.m.id}">${esc(f.m.nombre)}</a>${sigla(d, f.m.bancada)}</span><div class="barra ancha apilada" title="${titulo}">${seg(f.a, 'aus')}${f.q ? seg(f.q, 'par') : ''}${seg(f.l, 'lic')}</div><b${enPct ? detalle(titulo) : ''}>${valor}</b></div>`;
      }).join('');
    };
    const vistas = [['sesion', 'num'], ['sesion', 'pct'], ['llamado', 'num'], ['llamado', 'pct']]
      .map(([u, f], k) => `<div class="barras" data-ina-vista="${u}-${f}"${k ? ' hidden' : ''}>${lista(u, f === 'pct')}</div>`).join('');
    const barras = `<div class="botones-fila"><div class="botones" role="group" aria-label="Contar por"><button type="button" class="boton" data-ina-u="sesion" aria-pressed="true">Por jornada</button><button type="button" class="boton" data-ina-u="llamado" aria-pressed="false">Por llamado</button></div>
      <div class="botones" role="group" aria-label="Unidad"><button type="button" class="boton" data-ina-f="num" aria-pressed="true">Número</button><button type="button" class="boton" data-ina-f="pct" aria-pressed="false">Porcentaje</button></div></div>
      <p class="meta barras__ley"><span class="punto aus-l"></span> Faltas o ausencias <span class="punto par-l"></span> Asistencia parcial (llegó tarde o se fue antes; solo por jornada) <span class="punto lic-l"></span> Licencias.</p>
      ${vistas}`;
    despues.push(() => document.querySelectorAll('[data-ina-u], [data-ina-f]').forEach((b) => b.addEventListener('click', () => {
      const grupo = b.dataset.inaU ? '[data-ina-u]' : '[data-ina-f]';
      document.querySelectorAll(grupo).forEach((x) => x.setAttribute('aria-pressed', x === b));
      const u = document.querySelector('[data-ina-u][aria-pressed="true"]').dataset.inaU, f = document.querySelector('[data-ina-f][aria-pressed="true"]').dataset.inaF;
      document.querySelectorAll('[data-ina-vista]').forEach((x) => { x.hidden = x.dataset.inaVista !== `${u}-${f}`; });
    })));
    // Asistencia de cada llamado: puntos unidos; cada punto se puede elegir (ratón, toque o teclado).
    const W = 640, H = 200, m = 30, mi = 48;
    const xs = (k) => mi + (k / Math.max(asis.length - 1, 1)) * (W - mi - m), ys = (x) => H - m - x * (H - 2 * m);
    const val = asis.map((e) => { const n = cuenta(e); return ((n.p || 0) + (n.P || 0)) / e.v.length; });
    const linea = val.map((x, k) => `${k ? 'L' : 'M'}${xs(k).toFixed(1)},${ys(x).toFixed(1)}`).join('');
    const pts = val.map((x, k) => `<g class="llamado" data-k="${k}" tabindex="${k ? -1 : 0}" role="button" aria-label="${fecha(asis[k].fecha)}, ${asis[k].hora}: ${pctN(x)} presentes"><circle cx="${xs(k).toFixed(1)}" cy="${ys(x).toFixed(1)}" r="11" fill="transparent"/><circle class="llamado__p" cx="${xs(k).toFixed(1)}" cy="${ys(x).toFixed(1)}" r="4" fill="var(--azul)" stroke="#fff" stroke-width="2"/></g>`).join('');
    const guias = [0.5, 0.75, 1].map((x) => `<line x1="${mi}" x2="${W - m}" y1="${ys(x)}" y2="${ys(x)}" stroke="#ececf0"/><text x="${mi - 6}" y="${ys(x) + 4}" text-anchor="end" class="eje">${100 * x} %</text>`).join('');
    const serie = `<svg class="serie" viewBox="0 0 ${W} ${H}" role="group" aria-label="Porcentaje de presentes en cada llamado de asistencia; elige un punto para ver el detalle">${guias}<path d="${linea}" fill="none" stroke="var(--azul)" stroke-width="2"/>${pts}<text x="${mi}" y="${H - 8}" class="eje">${fecha(asis[0].fecha)}</text><text x="${W - m}" y="${H - 8}" text-anchor="end" class="eje">${fecha(asis[asis.length - 1].fecha)}</text></svg>
      <div id="llamado" class="llamado-detalle" aria-live="polite"></div>`;
    d.asisLlamados = asis;
    d.asisMin = val.indexOf(Math.min(...val));
    // Una barra por jornada: faltaron, asistencia parcial y licencias sobre quienes figuran; el resto asistió completa.
    const porSesion = dias.map((f) => {
      const x = total[f], w = (k) => (100 * x[k] / x.n).toFixed(1), fe = f.slice(0, 10), turno = f.slice(11);
      const completa = x.n - x.a - x.q - x.l;
      return `<div class="fila-barra"><a href="#/${d.c}/sesion/${fe}">${fecha(fe)}${turno ? ` <span class="meta">(${esc(turno)})</span>` : ''}</a><div class="barra ancha apilada" title="${completa} asistieron toda la jornada, ${x.q} en parte, ${x.a} faltaron y ${x.l} con licencia, de ${x.n}"><i style="width:${w('a')}%" class="aus"></i><i style="width:${w('q')}%" class="par"></i><i style="width:${w('l')}%" class="lic"></i></div><b>${frac(completa, x.n, 'asistieron toda la jornada')}</b></div>`;
    }).join('');
    const sesiones = `<p class="meta barras__ley"><span class="punto aus-l"></span> Faltaron <span class="punto par-l"></span> Asistencia parcial <span class="punto lic-l"></span> Licencias · el resto asistió toda la jornada (la cifra de la derecha).</p>
      <div class="barras por-sesion">${porSesion}</div>`;
    return { barras, serie, sesiones, n: asis.length, nSes: dias.length };
  }

  const DOC = { agenda: 'Agenda', temas: 'Temas tratados', acta: 'Acta', diario: 'Diario de los Debates' };
  function detalleLlamado(d, k) {
    const e = d.asisLlamados[k];
    const filas = {};
    for (let i = 0; i < e.v.length; i++) {
      const v = e.v[i]; if (v === '-') continue;
      const s = d.sigla(e, i), f = (filas[s] = filas[s] || { n: 0, p: 0, a: 0, l: 0 });
      f.n++; if (v === 'p' || v === 'P') f.p++; else if (v === 'a') f.a++; else f.l++;
    }
    const tabla = d.siglas.filter((s) => filas[s.sigla]).map((s) => {
      const f = filas[s.sigla], x = f.a / f.n;
      return `<tr${x >= 0.5 ? ' class="alerta"' : ''}><td><span class="punto" style="background:${s.color}"></span> ${esc(s.nombre)}</td><td class="n">${f.n}</td><td class="n">${f.p}</td><td class="n">${f.a}</td><td class="n">${f.l}</td><td class="n">${pct(f.a, f.n)}${x >= 0.5 ? ' ⚑' : ''}</td></tr>`;
    }).join('');
    // Un llamado es de una sola sesión: si ese día hubo varias, solo sus documentos y votaciones (`n`, al publicar).
    const misma = (n) => !e.n || !n || n === e.n;
    const docs = (d.documentos[e.fecha] || []).filter((x) => misma(x[4])).map(([t, u, ver, etq]) => `<li><a href="${esc(u)}">${DOC[t] || t}${etq ? ` · ${esc(etq)}` : ''}${ver ? ` (${esc(ver)})` : ''}</a></li>`).join('');
    const vots = d.votaciones.filter((v) => v.fecha === e.fecha && misma(v.n));
    const n = cuenta(e);
    return `<h3>${fecha(e.fecha)}, ${esc(e.hora)}</h3>
      <p>${(n.p || 0) + (n.P || 0)} presentes de ${e.v.length} · <a href="${pdf(e)}">ver el acta de asistencia</a> · <a href="#/${d.c}/sesion/${e.fecha}">ver la sesión</a></p>
      <div class="tabla"><table><thead><tr><th>Bancada</th><th class="n">Miembros</th><th class="n">Presentes</th><th class="n">Ausentes</th><th class="n">Licencias</th><th class="n">Ausencia</th></tr></thead><tbody>${tabla}</tbody></table></div>
      <p class="meta">⚑ La mitad o más de la bancada estuvo ausente sin licencia.</p>
      <div class="llamado-ctx"><div><h4>Documentos de la sesión</h4><ul class="lista">${docs || '<li class="meta">No hay agenda ni actas publicadas para esta fecha.</li>'}</ul></div>
      <div><h4>Votaciones de esa sesión (${vots.length})</h4><ul class="lista">${vots.map((v) => `<li>${esc(v.hora)} · <a href="#/${d.c}/v/${v.id}">${esc(corto(v.asunto || 'Votación', 120))}</a><br><span class="meta">${resultado(v)}</span></li>`).join('') || '<li class="meta">Ninguna.</li>'}</ul></div></div>`;
  }

  function montarLlamados(d) {
    const caja = document.getElementById('llamado');
    if (!caja) return;
    const grupos = [...document.querySelectorAll('.llamado')];
    const elegir = (k, foco) => {
      grupos.forEach((g, j) => { g.classList.toggle('activo', j === k); g.setAttribute('tabindex', j === k ? '0' : '-1'); g.setAttribute('aria-pressed', j === k); });
      caja.innerHTML = detalleLlamado(d, k);
      if (foco) grupos[k].focus();
    };
    grupos.forEach((g, k) => {
      g.addEventListener('click', () => elegir(k));
      g.addEventListener('keydown', (ev) => {
        const dk = { ArrowRight: 1, ArrowLeft: -1, Home: -1e9, End: 1e9 }[ev.key];
        if (dk !== undefined) { ev.preventDefault(); elegir(Math.max(0, Math.min(grupos.length - 1, k + dk)), true); }
        if (ev.key === 'Enter' || ev.key === ' ') { ev.preventDefault(); elegir(k); }
      });
    });
    elegir(d.asisMin);
  }

  const despues = [];  // funciones que se ejecutan después de pintar la vista

  async function asistencia(c) {
    const d = await cargar(c);
    const ina = inasistencias(d);
    despues.push(() => montarLlamados(d));
    return `${migas(c, ['asistencia', 'Asistencia'])}
      ${titulo('h1', `${CAMARAS[c]}: Asistencia`, '<p>Llamados de asistencia de las sesiones del Pleno. Las licencias cuentan como no presentes; las constancias de asistencia del acta cuentan como presente. No cuentan la Junta Preparatoria ni la sesión de instalación.</p>')}
      <nav class="ir-a" aria-label="Secciones de esta página">${[['asistencia-llamados', 'Cada llamado'], ['asistencia-sesiones', 'Por jornada'], ['inasistencias', 'Más inasistencias']].map(([id, t]) => `<a href="#/${c}/asistencia" data-ir="${id}">${t}</a>`).join('')}</nav>
      ${titulo('h2', 'Asistencia en cada llamado', `<p>Porcentaje de parlamentarios presentes en cada uno de los ${ina.n} llamados de asistencia del periodo (todas las sesiones), con las constancias de asistencia del acta ya aplicadas; las licencias cuentan como no presentes.</p><p>El detalle se abre en el llamado con menos asistencia. ⚑ marca las bancadas con la mitad o más de sus miembros ausentes sin licencia: el registro no dice por qué, por eso se muestran la agenda y lo que se votó ese día.</p>`, ' id="asistencia-llamados"')}
      <p class="meta">Elige un punto (o usa las flechas) para ver quiénes faltaron, la agenda de la sesión y lo que se votó ese día.</p>
      ${ina.serie}
      ${titulo('h2', 'Asistencia por jornada', `<p>Una <b>jornada</b> es un día de sesión. Una sesión que siguió otro día suma una jornada por día y, si hubo dos sesiones el mismo día (matutina y vespertina, o una solemne), cada una es una jornada.</p><p>Cada una de las ${ina.nSes} jornadas con llamados de asistencia, sobre los parlamentarios que figuran en ella. <b>Asistió toda la jornada</b>: presente en todos los llamados en que no tenía licencia (la cifra de la derecha). <b>Asistencia parcial</b>: presente en unos y ausente en otros (llegó tarde o se fue antes). <b>Faltó</b>: ausente en todos. <b>Licencia</b>: solo licencias.</p><p>Con las constancias de asistencia del acta ya aplicadas. No cuentan la Junta Preparatoria ni la sesión de instalación, que no son sesiones de la legislatura ordinaria.</p>`, ' id="asistencia-sesiones"')}
      ${ina.sesiones}
      ${titulo('h2', 'Más inasistencias', '<p>Los quince parlamentarios con más inasistencias del periodo. Las licencias se muestran aparte y no cuentan como inasistencias.</p><p><b>Por jornada</b>: cada día de sesión cuenta una vez (si hubo dos sesiones el mismo día, matutina y vespertina o una solemne, cuentan aparte; una sesión que siguió otro día suma uno por día). <b>Faltó</b> si figura ausente en todos los llamados de asistencia de esa jornada; <b>asistencia parcial</b> si estuvo presente en unos y ausente en otros (llegó tarde o se fue antes). Así una jornada con muchos llamados no pesa más que otra.</p><p><b>Por llamado</b>: cada pase de lista cuenta una vez; quien llega tarde o se va antes suma una ausencia por cada llamado que se perdió.</p><p><b>Número</b>: jornadas o llamados. <b>Porcentaje</b>: sobre los que le tocaron (quien se incorporó después tiene menos); solo entran quienes figuran en al menos 3 jornadas o 10 llamados.</p><p><b>Constancias</b>: quien figura ausente en el reporte de asistencia pero tiene constancia de asistencia en el acta de la sesión («más los senadores…, cuya constancia dejó la Presidencia») cuenta como presente en ese llamado (el de la hora que indica el acta o, si no la indica, el primero del día en que figuraba ausente). Un llamado impreso dos veces se cuenta una vez.</p><p>Una ausencia en un pase de lista dice que no estaba en ese momento, no que la falta sea injustificada. La sigla es la bancada actual, según la última acta.</p>', ' id="inasistencias"')}
      ${ina.barras}`;
  }

  // Resumen compacto del periodo, antes de las coordenadas: usa los mismos conteos que las matrices, no los recalcula.
  function resumenAnalisis(d, w, vots, co) {
    const todas = d.votaciones.filter((e) => w.id === 'todo' || e.fecha.startsWith(w.id));
    const par = co.activas.flatMap((a, k) => co.activas.slice(k + 1).map((b) => [a, b, ...(co.par[a + '|' + b] || [0, 0])])).filter((z) => z[3] && z[3] * 2 >= vots.length);
    const filas = frasesAnalisis({ votos: todas.length, info: vots.length, revisar: todas.filter((e) => !['ok', 'conciliado'].includes(e.estado)).length,
      coh: co.activas.filter((s) => co.miembros[s].size > 1).map((s) => [s, ...co.coh[s]]), par, ubicados: d.parlamentarios.length - w.fuera, escanos: d.parlamentarios.length });
    return `${titulo('h2', `En resumen: ${esc(w.etiqueta.toLowerCase())}`, `<p>Frases armadas con reglas fijas sobre los conteos de esta página, sin inteligencia artificial y sin valorar las cifras.</p>
        <p><b>Votaciones informativas</b>: las que tuvieron al menos dos posiciones entre Sí, No y Abstención, sobre todas las votaciones del periodo.</p>
        <p><b>Cohesión</b>: votos iguales a los de la mayoría de su bancada. Entran las bancadas de la matriz con más de un miembro.</p>
        <p><b>Coincidencia</b>: pares de bancadas con mayoría definida en común en al menos la mitad de las votaciones informativas. Los empates se nombran juntos.</p>
        <p><b>Cobertura</b>: parlamentarios con posición en el mapa. Quedan fuera quienes votaron menos de tres veces en común con los demás.</p>`)}
      <dl class="resumen-an">${filas.map(([k, a, b]) => `<div><dt>${k}</dt><dd>${esc(a)}${b ? ` <span class="meta">${esc(b)}</span>` : ''}</dd></div>`).join('')}</dl>`;
  }

  // Detalle de cada celda de la matriz del Pleno (coincidencias.js). El par y el filtro van en la dirección, sin volver a dibujar
  // la página: así se pueden compartir y se conservan al cambiar de periodo o al volver de una votación.
  function montarCoincidencias(d, vots, co, par, div) {
    const caja = document.getElementById('coincidencias');
    const enfocar = ultimaVista !== d.c + 'mapa';  // al llegar por un enlace se va al detalle; al cambiar de periodo no se mueve la página
    import('./coincidencias.js?v=20261229a').then(({ montar, cola, leerCola }) => {
      if (!caja?.isConnected) return;
      const inicial = leerCola(par, div, d.siglas.map((s) => s.sigla));
      const selectores = [...document.querySelectorAll('.controles a.boton')], bases = selectores.map((a) => a.getAttribute('href'));
      const poner = (p, m) => selectores.forEach((a, k) => a.setAttribute('href', bases[k] + cola(p, m)));
      const actual = selectores.find((a) => a.getAttribute('aria-current') === 'true').getAttribute('href');
      poner(inicial.par, inicial.min);
      montar(caja, { c: d.c, d, vots, co, ...inicial, enfocar, alCambiar: (p, m) => { poner(p, m); history.replaceState(null, '', actual + cola(p, m)); },
        esc, pct, ayuda, titulo, corto, legible, fecha, desenlace, cuenta, mayorias, coincidencias, partesDivision, AYUDA_PARTES, votosSinBancada, miles, nombreSigla, paginador, VOTO });
    }).catch((err) => console.error(err));  // sin el módulo queda la matriz de siempre
  }

  async function mapa(c, wid, vistaCoord, par, div, antes = '') {
    const d = await cargar(c);
    const ws = d.alianzas;
    const w = ws.find((x) => x.id === wid) || ws[0];
    const [metodo, dimsTxt] = (vistaCoord || 'mds-2d').split('-');
    const met = ['pca', 'wnominate'].includes(metodo) ? metodo : 'mds', dims = met === 'wnominate' ? '2' : dimsTxt === '3d' ? '3' : '2';
    const vots = w ? d.votaciones.filter((e) => e.info && e.fecha >= w.desde && e.fecha <= w.hasta) : [];
    const co = coincidencias(d, vots);
    const ruta = (wv, mv, dv) => `#/${c}/analisis/${wv}/${mv}-${dv}d`;
    const selector = ws.map((x) => `<a class="boton" href="${ruta(x.id, met, dims)}" aria-current="${x === w}">${x.etiqueta}</a>`).join('');
    const selMet = [['mds', 'MDS'], ['pca', 'PCA'], ['wnominate', 'W-NOMINATE']].map(([k, t]) => `<a class="boton" href="${ruta(w?.id, k, dims)}" aria-current="${k === met}">${t}</a>`).join('');
    const selDim = met === 'wnominate' ? '' : [['2', '2D'], ['3', '3D']].map(([k, t]) => `<a class="boton" href="${ruta(w?.id, met, k)}" aria-current="${k === dims}">${t}</a>`).join('');
    if (w) despues.push(() => { montarCoordenadas(d, w, met, dims, votosVentana(d, w)); montarCoincidencias(d, vots, co, par, div); });
    return `${w ? resumenAnalisis(d, w, vots, co) : ''}
      ${antes}
      ${titulo('h2', '<span id="mapa-de-alianzas"></span>Coordenadas parlamentarias', `<p>Cada punto es un parlamentario. La cercanía entre dos puntos refleja cuán a menudo votaron igual en las <b>votaciones informativas</b> que ambos votaron (las que tuvieron al menos dos posiciones distintas entre Sí, No y Abstención; una votación unánime no dice quién se parece a quién). Solo se calculan los meses con al menos 10. Con menos de ${POCAS_VOTACIONES} el mapa lleva un aviso: las posiciones son menos estables.</p><p>Cada voto se codifica como Sí = 1, No = −1 y Abstención = 0; ausencias y licencias no cuentan. Para cada par de parlamentarios se calcula la proporción de votaciones en que votaron igual, entre las que votaron ambos (al menos tres). La distancia es 1 menos esa proporción.</p>
        <p><b>MDS</b> (escalamiento multidimensional métrico) busca puntos cuyas distancias se parezcan a esas distancias de voto; se calcula por separado en 2 y en 3 dimensiones (no se añade una Z a la vista 2D). Su ajuste se mide con el <b>estrés-1 de Kruskal</b>, √(Σ(δ − d)² / Σδ²), donde δ es la distancia de voto y d la del mapa: 0 sería un ajuste perfecto, y como usa las mismas δ se puede comparar entre 2D y 3D. También se da r², el cuadrado de la correlación entre δ y d. Ninguno de los dos es varianza explicada, y la tercera dimensión no siempre mejora mucho la representación.</p>
        <p><b>PCA</b> (componentes principales) se aplica a la matriz de distancias; ahí sí se informa la varianza explicada acumulada de las componentes visibles.</p>
        <p><b>W-NOMINATE</b> es un modelo espacial distinto: estima puntos ideales en 2D y una frontera por votación que separa el lado predicho Sí del lado No. Se ajusta con máxima verosimilitud usando <b>solo votos Sí y No</b>. Las <b>ausencias</b> (y códigos sin posición) son datos faltantes; las <b>abstenciones</b> tampoco entran en el ajuste binario, porque tratarlas como No o como un punto intermedio sesgaría la frontera. En los gráficos de cada votación se muestran aparte, sin asignarles un lado. El ajuste se resume con el porcentaje de votos Sí/No clasificados correctamente.</p>
        <p>Por convención, la vista inicial pone a Fuerza Popular a la derecha (se invierte el eje X si hace falta). Rotar la vista 3D no cambia las coordenadas; «Restablecer vista» vuelve a esa orientación. Es el mismo método del análisis del Congreso 2021–2026 de Ushnu.</p><p><b>Uso</b>: posa el cursor sobre un punto para ver su microficha y haz clic para fijarla. Con la tarjeta abierta, «Comparar con otro parlamentario» espera a que hagas clic en otro punto del mapa y muestra su distancia de voto, su coincidencia y las últimas votaciones informativas en que coinciden o votan distinto. Más rápido: haz clic en un punto y luego <b>${TECLA_VARIOS} + clic</b> en otro; repítelo en un tercero para cambiar el segundo. Acerca con los botones, la rueda del ratón o dos dedos; ${dims === '3' ? 'arrastra para girar' : 'una vez acercado, arrastra para desplazarte; doble clic acerca en ese punto'}.</p>`, ' id="coordenadas"')}
      <p>Dos parlamentarios cercanos votaron parecido. Estar cerca no demuestra una alianza ni ubica a nadie en una posición ideológica absoluta.</p>
      ${ws.length ? `<div class="controles"><div class="botones" role="group" aria-label="Periodo">${selector}</div>
        <div class="botones" role="group" aria-label="Método">${selMet}</div>${selDim ? `<div class="botones" role="group" aria-label="Dimensiones">${selDim}</div>` : ''}
        <div class="zoom" role="group" aria-label="Acercar o alejar"><button type="button" data-cam3="mas" aria-label="Acercar" title="Acercar (también con la rueda del ratón)">+</button><button type="button" data-cam3="menos" aria-label="Alejar" title="Alejar">−</button><button type="button" data-cam3="reset" aria-label="Restablecer vista" title="Restablecer vista">↺</button></div></div>
      <p class="meta">${w.votaciones} votaciones informativas, ${w.desde === w.hasta ? 'el ' + fecha(w.desde) : `del ${fecha(w.desde)} al ${fecha(w.hasta)}`}.</p>
      ${coordenadas(d, w, met, dims)}
      ${seccionParametrosVotaciones(c, d)}

      ${titulo('h2', 'Bancadas: coincidencia y cohesión', '<p><b>Coincidencia</b> (celdas): porcentaje de las votaciones informativas del periodo en que la mayoría de una bancada votó igual que la mayoría de la otra. Más oscuro, más coincidencia.</p><p><b>Cohesión interna</b> (última columna): porcentaje de los votos de sus miembros que coincidieron con la mayoría de su bancada, en las mismas votaciones.</p><p>Las bancadas van de la más a la menos cohesionada.</p>', ' id="bancadas"')}
      <p class="meta">Cada celda: cuántas veces la mayoría de la bancada de la fila votó como la de la columna. Última columna: cuán unida votó cada bancada.</p>
      <div id="coincidencias">${co.matriz}</div>` : '<p class="meta">Todavía no hay votaciones informativas suficientes.</p>'}
      <p class="meta"><a href="#/${c}/parlamentarios">Ver la tabla de parlamentarios y bancadas</a> · <a href="#/${c}/asistencia">Asistencia</a>.</p>`;
  }

  // Metodología en una cajita (?) junto al título: popover nativo, se cierra con Escape o clic fuera.
  let nAyuda = 0;
  const ayuda = (html, titulo = 'Cómo se calcula') => { const id = 'ay-' + (++nAyuda); return { b: `<button type="button" class="ayuda" popovertarget="${id}" aria-label="${titulo}" title="${titulo}">?</button>`, c: `<div id="${id}" popover class="ayuda__caja" role="note"><p class="ayuda__tit">${titulo}</p>${html}</div>` }; };
  const titulo = (tag, texto, html, extra = '') => { const a = ayuda(html); return `<${tag}${extra}>${texto} ${a.b}</${tag}>${a.c}`; };
  document.addEventListener('toggle', (ev) => {
    const caja = ev.target;
    if (!caja.classList?.contains('ayuda__caja') || caja === cajaFrac || ev.newState !== 'open') return;
    const b = document.querySelector(`[popovertarget="${caja.id}"]`).getBoundingClientRect(), r = caja.getBoundingClientRect();
    caja.style.left = Math.max(8, Math.min(b.left, innerWidth - r.width - 8)) + 'px';
    caja.style.top = (b.bottom + 6 + r.height > innerHeight - 8 ? Math.max(8, b.top - r.height - 6) : b.bottom + 6) + 'px';
  }, true);

  // El title no existe en pantallas táctiles: tocar un porcentaje (o Intro, con el teclado) abre su numerador y denominador.
  const cajaFrac = document.body.appendChild(Object.assign(document.createElement('div'), { id: 'caja-frac', popover: 'auto', className: 'ayuda__caja caja-frac', role: 'status' }));
  let fracDesde = 0;
  function abrirFrac(el) {
    fracDesde = Date.now();
    cajaFrac.textContent = el.dataset.frac;
    cajaFrac.showPopover?.();
    const b = el.getBoundingClientRect(), r = cajaFrac.getBoundingClientRect();
    cajaFrac.style.left = Math.max(8, Math.min(b.left, innerWidth - r.width - 8)) + 'px';
    cajaFrac.style.top = (b.bottom + 6 + r.height > innerHeight - 8 ? b.top - r.height - 6 : b.bottom + 6) + 'px';
  }
  document.addEventListener('click', (ev) => { const el = ev.target.closest?.('[data-frac]'); if (el && !ev.defaultPrevented) abrirFrac(el); });
  const fracsDe = (tabla) => [...tabla.querySelectorAll('[data-frac]')];
  document.addEventListener('keydown', (ev) => {
    const el = ev.target;
    if (!el.matches?.('[data-frac]') || ev.defaultPrevented || ev.ctrlKey || ev.metaKey || ev.altKey) return;
    if (ev.key === 'Enter' || ev.key === ' ') { ev.preventDefault(); abrirFrac(el); return; }
    const [dx, dy] = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[ev.key] || [], tabla = el.closest('table');
    if (dx === undefined || !tabla) return;
    ev.preventDefault();
    // La siguiente celda con dato en esa dirección, por posición: sirve igual en una matriz que en una tabla paginada.
    const filaDe = (z) => z.closest('tr').rowIndex, colDe = (z) => z.closest('td').cellIndex;
    fracsDe(tabla).filter((z) => z.offsetParent && (dx ? filaDe(z) === filaDe(el) && (colDe(z) - colDe(el)) * dx > 0 : colDe(z) === colDe(el) && (filaDe(z) - filaDe(el)) * dy > 0))
      .sort((a, b) => (dx ? (colDe(a) - colDe(b)) * dx : (filaDe(a) - filaDe(b)) * dy))[0]?.focus();
  });
  // Con el teclado, enfocar basta para leer el dato. En una tabla los porcentajes son una sola parada del tabulador (dentro se va
  // con las flechas); al pasar por otro elemento de la tabla, un enlace por ejemplo, vuelven a estar todos en el recorrido.
  document.addEventListener('focusin', (ev) => {
    const el = ev.target, tabla = el.closest?.('table'), dato = el.matches?.('[data-frac]');
    if (tabla) for (const z of fracsDe(tabla)) z.tabIndex = dato && z !== el ? -1 : 0;
    if (dato && el.matches(':focus-visible')) abrirFrac(el);
    else if (cajaFrac.matches(':popover-open')) cajaFrac.hidePopover();
  });
  window.addEventListener('scroll', () => { if (Date.now() - fracDesde > 250 && cajaFrac.matches(':popover-open')) cajaFrac.hidePopover(); }, { passive: true });

  const noHay = () => '<h1>No encontramos esa página</h1><p><a href="#/">Volver al inicio</a></p>';

  // ---------- Buscador global ----------

  // Se cargan las dos cámaras y las listas de proyectos la primera vez que se busca.
  const busqueda = { datos: null, seq: 0 };
  async function cargarBusqueda() {
    if (busqueda.datos) return busqueda.datos;
    await Promise.all(Object.keys(CAMARAS).map(cargar));
    const Ls = {};
    await Promise.all(Object.keys(CAMARAS).map(async (c) => {
      if (!listas[c]) listas[c] = await fetch(`datos/${c}-proyectos.json`, { cache: 'no-cache' }).then((r) => r.json());
      Ls[c] = listas[c];
    }));
    await cargarSaludos().catch(() => {});  // sin ellas, la búsqueda sigue con lo demás
    return (busqueda.datos = { ds: Object.keys(CAMARAS).map((c) => cache[c]), Ls });
  }

  // Grupos de resultados: personas, votaciones, proyectos y mociones de las dos cámaras.
  function resultadosBusqueda(t) {
    const pers = [], vots = [], proys = [], mocs = [];
    busqueda.datos.ds.forEach((d) => {
      d.parlamentarios.forEach((m) => {
        if (norm(`${m.nombre} ${m.bancada} ${m.distrito} ${nombreSigla(d, m.bancada)}`).includes(t)) {
          pers.push(`<a class="bus__item" href="#/${d.c}/p/${m.id}"><span class="bus__t">${esc(m.nombre)}</span><span class="bus__m">${CAMARAS[d.c]} · ${esc(m.bancada)}${m.distrito ? ' · ' + esc(m.distrito) : ''}</span></a>`);
        }
      });
      d.votaciones.forEach((e) => {
        const extra = (e.proyectos || []).map((p) => `${p} ${proyectos[p]?.titulo || ''}`).join(' ')
          + ' ' + (e.mociones || []).map((id) => `${id} ${mociones[id]?.sumilla || ''}`).join(' ');
        if (norm(`${e.asunto || ''} ${extra}`).includes(t)) {
          vots.push(`<a class="bus__item" href="#/${d.c}/v/${e.id}"><span class="bus__t">${esc(corto(legible(e.asunto, e.presidente) || 'Votación', 120))}</span><span class="bus__m">${CAMARAS[d.c]} · ${fecha(e.fecha)}, ${e.hora}</span></a>`);
        }
      });
    });
    Object.entries(busqueda.datos.Ls).forEach(([c, L]) => {
      [...L.proyectos, ...(c === 'senado' ? L.congreso || [] : [])].forEach((p) => {
        if (norm(`${p[1]} ${p[5]} ${autorOriginal(p) || p[4]} ${p[6] || ''}`).includes(t)) {
          proys.push(`<a class="bus__item" href="${enlaceIni('pl', p[0])}"><span class="bus__t">${esc(corto(legible(p[5]), 120))}</span><span class="bus__m">${/-CR$/.test(p[0]) ? 'Congreso en conjunto' : CAMARAS[c]} · Proyecto ${p[1]}/2026 · ${esc(dondeEsta(p[10], L.etapas))}</span></a>`);
        }
      });
    });
    Object.entries(mociones).forEach(([id, m]) => {
      if (!m || !CAMARAS[m.camara]) return;
      if (!norm(`${m.numero} ${m.sumilla} ${m.tipo} ${m.estado}`).includes(t)) return;
      mocs.push(`<a class="bus__item" href="${enlaceIni('moc', id)}"><span class="bus__t">Moción ${m.numero}: ${esc(corto(m.sumilla, 110))}</span><span class="bus__m">${CAMARAS[m.camara]} · ${esc(legible(m.estado))}</span></a>`);
    });
    return [['Personas', pers], ['Votaciones', vots], ['Proyectos de ley', proys], ['Mociones', mocs]];
  }

  function montarBuscadorGlobal() {
    const campo = document.getElementById('buscar-global'), caja = document.getElementById('bus-global');
    const btn = document.getElementById('btn-buscar'), panel = document.getElementById('panel-buscar');
    if (!campo || !caja) return;
    let espera;
    const cerrar = () => { caja.hidden = true; campo.setAttribute('aria-expanded', 'false'); };
    const cerrarPanel = () => {
      cerrar();
      if (panel) panel.hidden = true;
      if (btn) btn.setAttribute('aria-expanded', 'false');
    };
    const abrir = (html) => { caja.innerHTML = html; caja.hidden = false; campo.setAttribute('aria-expanded', 'true'); };
    if (btn && panel) {
      btn.addEventListener('click', () => {
        const abierto = !panel.hidden;
        if (abierto) { cerrarPanel(); }
        else { panel.hidden = false; btn.setAttribute('aria-expanded', 'true'); campo.focus(); }
      });
    }
    campo.addEventListener('input', () => {
      clearTimeout(espera);
      const q = campo.value.trim();
      if (norm(q).length < 2) { cerrar(); return; }
      abrir('<p class="bus__vacio">Buscando…</p>');
      const seq = ++busqueda.seq;
      espera = setTimeout(async () => {
        try { await cargarBusqueda(); } catch { if (seq === busqueda.seq) abrir('<p class="bus__vacio">No se pudieron cargar los datos.</p>'); return; }
        if (seq !== busqueda.seq) return;
        const grupos = resultadosBusqueda(norm(q)).filter(([, xs]) => xs.length);
        abrir(grupos.length
          ? grupos.map(([g, xs]) => `<div class="bus__grupo"><span class="bus__etq">${g} (${xs.length})</span>${xs.slice(0, 6).join('')}${xs.length > 6 ? `<p class="bus__mas">y ${xs.length - 6} más</p>` : ''}</div>`).join('')
          : `<p class="bus__vacio">Sin resultados para «${esc(q)}».</p>`);
      }, 180);
    });
    campo.addEventListener('keydown', (ev) => {
      if (ev.key === 'Escape') { cerrarPanel(); campo.blur(); return; }
      if (ev.key === 'ArrowDown') { const a = caja.querySelector('a'); if (a) { ev.preventDefault(); a.focus(); } return; }
      if (ev.key === 'Enter') { const a = caja.querySelector('a'); if (a) { ev.preventDefault(); a.click(); } }
    });
    document.addEventListener('click', (ev) => { if (!ev.target.closest('.cab__buscar')) cerrarPanel(); });
    window.addEventListener('hashchange', () => { cerrarPanel(); campo.value = ''; });
  }

  // ---------- Navegación ----------

  function subnav(c, sec) {
    const nav = document.getElementById('sub');
    const cam = c || 'diputados';
    const chev = '<svg class="sub__chev" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="6 9 12 15 18 9"/></svg>';
    const enlace = (k, t) => `<a href="#/${cam}${k ? '/' + k : ''}"${c && k === sec ? ' class="activo" aria-current="page"' : ''}>${t}</a>`;
    const drop = (id, label, keys, items) => {
      const activo = Boolean(c) && keys.includes(sec);
      return `<div class="sub__drop">
        <button type="button" class="sub__btn${activo ? ' activo' : ''}" aria-expanded="false" aria-controls="menu-${id}">${label}${chev}</button>
        <div class="sub__menu" id="menu-${id}" hidden>${items.map(([k, t]) => enlace(k, t)).join('')}</div>
      </div>`;
    };
    nav.innerHTML = `<div><div class="sub__grupo">
      ${enlace('', 'Análisis')}
      ${drop('trabajo', 'Trabajo legislativo', ['trabajo', 'iniciativas', 'votaciones', 'asistencia'], [['iniciativas', 'Proyectos y mociones'], ['votaciones', 'Sesiones y Debates'], ['asistencia', 'Asistencia']])}
      ${drop('parl', 'Parlamentarios', ['parlamentarios', 'bancadas', 'discursos', 'visitas', 'composicion'], [['parlamentarios', 'Parlamentarios y Bancadas'], ['discursos', 'Discursos'], ['composicion', 'Composición'], ['visitas', 'Visitas']])}
      ${enlace('comisiones', 'Comisiones')}
    </div></div>`;
    nav.hidden = false;
    const cerrarMenus = () => {
      nav.querySelectorAll('.sub__menu').forEach((m) => { m.hidden = true; });
      nav.querySelectorAll('.sub__btn').forEach((b) => b.setAttribute('aria-expanded', 'false'));
    };
    nav.querySelectorAll('.sub__btn').forEach((btn) => {
      btn.addEventListener('click', (ev) => {
        ev.stopPropagation();
        const menu = document.getElementById(btn.getAttribute('aria-controls'));
        const abrir = menu.hidden;
        cerrarMenus();
        if (abrir) { menu.hidden = false; btn.setAttribute('aria-expanded', 'true'); }
      });
    });
    nav.querySelectorAll('.sub__menu a').forEach((a) => a.addEventListener('click', cerrarMenus));
    // En móvil el menú de secciones se desplaza en horizontal: deja visible la sección activa.
    const activo = nav.querySelector('a[aria-current="page"], .sub__btn.activo');
    if (activo && nav.scrollWidth > nav.clientWidth) {
      const r = activo.getBoundingClientRect(), nr = nav.getBoundingClientRect();
      if (r.left < nr.left || r.right > nr.right) nav.scrollLeft += r.left - nr.left - 16;
    }
  }
  document.addEventListener('click', (ev) => {
    if (!ev.target.closest('.sub__drop')) {
      document.querySelectorAll('.sub__menu').forEach((m) => { m.hidden = true; });
      document.querySelectorAll('.sub__btn').forEach((b) => b.setAttribute('aria-expanded', 'false'));
    }
  });

  // Al cambiar de cámara se conserva la sección; en fichas y votaciones, que son de una persona o de una sesión, se va a la cámara.
  function enlacesCamara(seccion) {
    document.querySelectorAll('[data-cam]').forEach((a) => { a.href = `#/${a.dataset.cam}${seccion ? '/' + seccion : ''}`; });
  }

  let ultimaVista = '';
  async function rutear() {
    const [c, sec = '', arg, modo, extra, extra2] = location.hash.replace(/^#\/?/, '').split('/').map(decodeURIComponent);
    document.querySelectorAll('[data-cam]').forEach((a) => a.classList.toggle('activo', a.dataset.cam === c));
    const cam = CAMARAS[c] ? c : '';
    const seccion = { sesion: 'votaciones', v: 'votaciones', p: 'parlamentarios', bancadas: 'parlamentarios', estado: 'datos', proyectos: 'iniciativas', mociones: 'iniciativas', rankings: '' }[sec] ?? sec;
    const legacyComp = ((sec === 'parlamentarios' || sec === 'bancadas') || sec === 'mapa' || sec === 'analisis') && arg === 'composicion';
    const esComp = sec === 'composicion' || legacyComp;
    const esAnalisis = !esComp && (sec === '' || sec === 'analisis' || sec === 'mapa');
    const secActiva = esComp ? 'composicion' : esAnalisis ? '' : seccion;
    subnav(cam, secActiva);
    enlacesCamara(cam && !['sesion', 'v', 'p'].includes(sec) ? (esComp ? 'composicion' : esAnalisis ? '' : seccion) : '');
    let html;
    try {
      if (!c) html = await inicio();
      else if (c === 'entre-camaras') html = await entreCamaras(sec);
      else if (!cam) html = noHay();
      else if (sec === '') html = await resumen(c);
      else if (sec === 'trabajo') html = await trabajoParlamentario(c);
      else if (sec === 'votaciones') html = await sesiones(c);
      else if (sec === 'sesion') html = await sesion(c, arg, modo, extra, extra2);
      else if (sec === 'v') html = await evento(c, arg, modo);
      else if (sec === 'asistencia') html = await asistencia(c);
      else if (esComp) html = await composicion(c, sec === 'composicion' ? arg : modo);
      else if (sec === 'discursos') html = await discursosCamara(c);
      else if (sec === 'parlamentarios' || sec === 'bancadas') html = await parlamentarios(c, arg, modo);
      else if (sec === 'p') html = await parlamentario(c, arg, modo);
      else if (sec === 'datos' || sec === 'estado') html = await datos(c);
      else if (sec === 'iniciativas') html = await iniciativas(c, arg, modo);
      else if (sec === 'proyectos') html = await iniciativas(c, 'proyectos');
      else if (sec === 'mociones') html = await iniciativas(c, 'mociones');
      else if (sec === 'comisiones') html = await comisiones(c, arg, modo, extra);
      else if (sec === 'analisis' || sec === 'mapa') html = await resumen(c, arg, modo, extra, extra2);
      else if (sec === 'visitas') html = await visitasVista(c, arg, modo);
      else if (sec === 'rankings') html = await rankingsVista(c, arg, modo);
      else html = noHay();
    } catch (err) {
      html = `<h1>No se pudieron cargar los datos</h1><p>${esc(err.message)}</p>`;
    }
    app.innerHTML = html;
    // En móvil las pestañas se desplazan en horizontal: deja visible la pestaña activa.
    app.querySelectorAll('.pestanas').forEach((nav) => {
      const act = nav.querySelector('[aria-current="page"]');
      if (!act || nav.scrollWidth <= nav.clientWidth) return;
      const r = act.getBoundingClientRect(), nr = nav.getBoundingClientRect();
      if (r.left < nr.left || r.right > nr.right) nav.scrollLeft += r.left - nr.left - 16;
    });
    app.querySelector('[data-dir-sup]')?.addEventListener('change', (ev) => {
      app.querySelectorAll('[data-dir-sup-fila]').forEach((tr) => { tr.hidden = !ev.target.checked; });
    });
    app.querySelectorAll('[data-ir]').forEach((a) => a.addEventListener('click', (ev) => {
      ev.preventDefault();
      const destino = document.getElementById(a.dataset.ir);
      if (destino) destino.scrollIntoView({ block: 'start', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
    }));
    document.title = corto((app.querySelector('h1')?.textContent || '').replace(/\s*\?\s*$/, ''), 70) + ' · Congreso bicameral · Ushnu';
    const d = cache[cam] || Object.values(cache)[0];
    if (d) document.getElementById('pie-act').textContent = `Última actualización de los datos: ${new Date(d.actualizado).toLocaleString('es-PE', { dateStyle: 'long', timeStyle: 'short', timeZone: 'America/Lima' })} (hora de Lima).`;
    while (despues.length) despues.shift()();
    app.querySelectorAll('[data-modo]').forEach((b) => b.addEventListener('click', () => { location.hash = `#/${c}/v/${arg}/${b.dataset.modo}`; }));
    const filtro = document.getElementById('filtro-p');
    if (filtro) filtro.addEventListener('input', () => {
      const q = norm(filtro.value.trim());
      document.querySelectorAll('#tabla-p tbody tr').forEach((tr) => { tr.hidden = q && !tr.dataset.q.includes(q); });
    });
    // Orden de las tablas (parlamentarios, comisiones): textos de A a Z y cifras de mayor a menor al primer clic; otro clic invierte.
    document.querySelectorAll('table.ordenable [data-orden]').forEach((b) => b.addEventListener('click', () => {
      const th = b.parentElement, k = +b.dataset.orden, tbody = th.closest('table').tBodies[0];
      const asc = th.getAttribute('aria-sort') ? th.getAttribute('aria-sort') === 'descending' : !('num' in b.dataset);
      th.parentElement.querySelectorAll('th').forEach((x) => x.removeAttribute('aria-sort'));
      th.setAttribute('aria-sort', asc ? 'ascending' : 'descending');
      const filas = [...tbody.rows].map((tr) => [JSON.parse(tr.dataset.k), tr]);
      const cmp = (x, y) => (typeof x === 'number' ? x - y : x.localeCompare(y, 'es'));
      filas.sort(([x], [y]) => ((x[k] === -1) - (y[k] === -1)) || (asc ? 1 : -1) * cmp(x[k], y[k]) || x[0].localeCompare(y[0], 'es'));
      filas.forEach(([, tr]) => tbody.appendChild(tr));
    }));
    // Cambiar de ventana, de modo o de tramo no mueve la página; cambiar de vista sí.
    const vista = (sec === 'mapa' || sec === 'analisis') && arg !== 'composicion' ? c + 'mapa'
      : sec === 'composicion' || ((sec === 'mapa' || sec === 'analisis') && arg === 'composicion') ? c + 'composicion'
      : sec === 'comisiones' && arg && modo !== 'v' ? c + sec + arg
      : sec === 'rankings' ? c + sec
      : sec === 'p' ? c + 'p' + arg : location.hash.replace(/\/(voto|bancada)$/, '');
    if (vista !== ultimaVista) { window.scrollTo(0, 0); app.focus({ preventScroll: true }); contar(); }
    ultimaVista = vista;
  }

  window.addEventListener('hashchange', rutear);
  // Visitas con GoatCounter (sin cookies ni datos personales): una por vista, no por cada cambio de filtro.
  let gcPendiente = null;
  function contar() {
    const v = { path: '/' + location.hash.replace(/^#\/?/, ''), title: document.title };
    if (window.goatcounter?.count) window.goatcounter.count(v); else gcPendiente = v;
  }
  document.getElementById('gc')?.addEventListener('load', () => { if (gcPendiente && window.goatcounter?.count) { window.goatcounter.count(gcPendiente); gcPendiente = null; } });
  montarBuscadorGlobal();
  document.getElementById('btn-comentar')?.addEventListener('click', () => import('./comentar.js?v=20261231c').then((m) => m.abrir()));
  import('./captura.js?v=20270101b').then((m) => m.montar(app)).catch((err) => console.error(err));
  rutear();
})();
