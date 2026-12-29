// Firmas conjuntas: qué bancadas firman juntas las mociones. app.js lo carga aparte y le pasa, en `u`, los datos y sus funciones.
// Cuenta mociones, no personas: una moción entra una sola vez en cada pareja de bancadas, firmen dos o treinta de cada una.
// Solo autores y coautores; los adherentes van aparte. Las de saludo no entran: de ellas no se leen las firmas.

// Mociones de la cámara que no son de saludo, de la más reciente a la más antigua, con las bancadas que las firman.
// `clase`: «varias», «una» o «sin» (no se sabe la bancada de alguien y con las conocidas no hay dos).
export function reunir(mociones, c) {
  return Object.entries(mociones).filter(([, m]) => m.camara === c && !/saludo/i.test(m.tipo)).map(([id, m]) => {
    const n = {};
    for (const [, , , b] of m.firmantes) n[b || ''] = (n[b || ''] || 0) + 1;
    const bs = Object.keys(n).filter(Boolean).sort();
    return { id, m, n, bs, clase: bs.length > 1 ? 'varias' : bs.length && !n[''] ? 'una' : 'sin', otras: Object.keys(m.adh || {}).filter((b) => b && !bs.includes(b)) };
  }).sort((a, b) => b.m.fecha.localeCompare(a.m.fecha) || b.m.numero - a.m.numero);
}
// Mociones que firman las dos bancadas; con la misma dos veces, las que firma ella sola.
export const deLaPareja = (xs, a, b) => xs.filter((x) => (a === b ? x.clase === 'una' && x.bs[0] === a : x.bs.includes(a) && x.bs.includes(b)));
export function porTipo(xs) {
  const t = new Map();
  for (const x of xs) { if (!t.has(x.m.tipo)) t.set(x.m.tipo, { una: [], varias: [], sin: [] }); t.get(x.m.tipo)[x.clase].push(x); }
  return [...t.entries()].sort((a, b) => a[0].localeCompare(b[0], 'es'));
}

const AYUDA = `<p><b>Qué se cuenta</b>: mociones, no personas. Una moción cuenta una vez por cada pareja de bancadas que la firma, aunque firmen varias personas de cada una. La que firman tres bancadas está en tres parejas: por eso las casillas no suman el total.</p>
  <p><b>Quién firma</b>: autores y coautores, según el expediente. Los adherentes se suman después y van aparte. De las mociones de saludo no se leen las firmas, así que no entran.</p>
  <p><b>Bancada</b>: la que da el portal en el expediente. En las firmas leídas hasta el 29 de diciembre de 2026 coincide con la que imprimen las actas del Pleno en la fecha de la moción.</p>
  <p><b>Qué no dice</b>: firmar juntas no prueba una alianza ni que vayan a votar igual. Puede ser la costumbre o la condición para presentar ese tipo de moción, y una bancada grande o que presenta mucho aparece más.</p>`;

export function montar(caja, u) {
  const { d, esc } = u, xs = reunir(u.mociones, u.c), num = (n) => n.toLocaleString(u.NUM);
  if (!xs.length) { caja.innerHTML = '<p class="meta">Todavía no hay mociones con firmas leídas en esta cámara.</p>'; return; }
  const cuantas = (n) => `${num(n)} ${n === 1 ? 'moción' : 'mociones'}`, y = (l) => l.join(', ').replace(/, ([^,]*)$/, ' y $1');
  const punto = (s) => `<span class="punto" style="background:${esc(d.color[s] || '#999')}"></span>`;
  const orden = [...d.siglas.map((s) => s.sigla), ...new Set(xs.flatMap((x) => x.bs))].filter((s, k, l) => l.indexOf(s) === k);
  const firman = orden.filter((s) => xs.some((x) => x.bs.includes(s))), nunca = orden.filter((s) => !firman.includes(s));
  const de = (k) => xs.filter((x) => x.clase === k), tipos = porTipo(xs), sin = de('sin'), adh = xs.filter((x) => x.m.adherentes), adhOtra = xs.filter((x) => x.otras.length);
  let tipo = '', desde = null;
  const listas = [];  // lo que abre cada botón: { es, que }
  const boton = (es, que) => (es.length ? `<button type="button" class="boton-texto" data-l="${listas.push({ es, que }) - 1}" aria-label="${esc(que)}: ${es.length}. Ver la lista">${num(es.length)}</button>` : '0');
  const enTipo = (t) => esc(u.legible(t));
  const ay = u.ayuda(AYUDA, 'Cómo se cuentan las firmas conjuntas');
  caja.innerHTML = `<p><b>${num(de('varias').length)}</b> de las ${cuantas(xs.length)} llevan firmas de varias bancadas y <b>${num(de('una').length)}</b>, de una sola.${sin.length ? ` De ${boton(sin, 'Mociones sin la bancada de algún firmante')} falta la bancada de algún firmante.` : ''} No se cuentan las de saludo. ${ay.b}</p>${ay.c}
    <div class="tabla"><table class="terceras"><thead><tr><th>Tipo de moción</th><th class="n">De una bancada</th><th class="n">De varias</th>${sin.length ? '<th class="n">Falta el dato</th>' : ''}</tr></thead><tbody>${tipos.map(([t, g]) => `<tr><th scope="row">${enTipo(t)}</th>
      <td class="n">${boton(g.una, `${u.legible(t)}, de una bancada`)}</td><td class="n">${boton(g.varias, `${u.legible(t)}, de varias bancadas`)}</td>${sin.length ? `<td class="n">${boton(g.sin, `${u.legible(t)}, falta la bancada de algún firmante`)}</td>` : ''}</tr>`).join('')}</tbody></table></div>
    <h4>Qué bancadas firman juntas</h4>
    <p>Cada casilla dice cuántas mociones firman las dos bancadas; la diagonal, cuántas firma cada una sola. Elige una para ver la lista.<span class="con-teclado"> Con el teclado: flechas para moverte e Intro para abrirla.</span></p>
    <div class="filtros"><label>Tipo <select data-tipo><option value="">Todos (${num(xs.length)})</option>${tipos.map(([t, g]) => `<option value="${esc(t)}">${enTipo(t)} (${num(g.una.length + g.varias.length + g.sin.length)})</option>`).join('')}</select></label></div>
    <div data-pares></div>
    ${nunca.length ? `<p class="meta">Sin firmas en estas mociones: ${y(nunca.map((s) => esc(u.nombreSigla(d, s))))}.</p>` : ''}
    ${adh.length ? `<p>Aparte, ${boton(adh, 'Mociones con adherentes')} ${adh.length === 1 ? 'moción tiene' : 'mociones tienen'} adherentes. En ${boton(adhOtra, 'Con adherentes de una bancada que no es autora ni coautora')}, alguno es de una bancada que no la firma como autora ni coautora.</p>` : ''}
    <section class="par" aria-labelledby="firmas-titulo" hidden></section>`;
  const zona = caja.querySelector('[data-pares]'), sec = caja.querySelector('.par');

  const usadas = () => (tipo ? xs.filter((x) => x.m.tipo === tipo) : xs);
  const quePareja = (a, b) => `${a === b ? `Solo ${a}` : `${a} y ${b}`}${tipo ? ` · ${u.legible(tipo)}` : ''}`;
  function pintarPares() {
    const ys = usadas(), suyas = (s) => ys.filter((x) => x.bs.includes(s)).length;
    const n = firman.map((a) => firman.map((b) => deLaPareja(ys, a, b).length));
    const tope = Math.max(1, ...n.flatMap((f, i) => f.filter((_, j) => j !== i)));
    const celda = (a, b, k) => {
      if (a === b) return `<td class="n celda sola"${k ? u.detalle(`${a} firma sola ${cuantas(k)} de las ${num(suyas(a))} que firma`) : ''}>${num(k)}<small>sola</small></td>`;
      if (!k) return '<td class="n celda">0</td>';
      const t = k / tope;
      return `<td class="n celda" style="background:rgba(31,42,104,${(0.08 + 0.92 * t).toFixed(2)});color:${t > 0.55 ? '#fff' : 'var(--tinta)'}"${u.detalle(`${a} y ${b} firman juntas ${cuantas(k)}. ${a} firma ${num(suyas(a))} y ${b}, ${num(suyas(b))}`)}>${num(k)}</td>`;
    };
    zona.innerHTML = `<div class="tabla"><table class="matriz"><thead><tr><th></th>${firman.map((s) => `<th class="n" title="${esc(u.nombreSigla(d, s))}">${esc(s)}</th>`).join('')}<th class="n">Firma en total</th></tr></thead><tbody>${firman.map((a, i) => `<tr><th title="${esc(u.nombreSigla(d, a))}">${punto(a)} ${esc(a)}</th>${firman.map((b, j) => celda(a, b, n[i][j])).join('')}<td class="n">${num(suyas(a))}</td></tr>`).join('')}</tbody></table></div>`;
  }

  const fila = ({ id, m, n, bs }) => {
    const firma = (o, l) => y(l.map((s) => `${punto(s)}${s ? esc(s) : 'sin bancada en la fuente'} (${num(o[s])})`)), ad = Object.keys(m.adh || {}).sort();
    return `<li><a href="${u.enlace(id)}">Moción ${m.numero}</a>: ${esc(u.corto(u.legible(m.sumilla), 220))}<br><span class="meta">${u.dia(m.fecha)} · ${enTipo(m.tipo)} · ${esc(u.legible(m.estado))}</span><br>
      <span class="meta">Firman: ${firma(n, [...bs, ...(n[''] ? [''] : [])]) || 'no consta'}${ad.length ? `. Se adhieren: ${firma(m.adh, ad)}` : ''}</span></li>`;
  };
  function abrir({ es, que }, el) {
    zona.querySelector('td[aria-current]')?.removeAttribute('aria-current');
    desde = el;
    if (el.tagName === 'TD') el.setAttribute('aria-current', 'true');
    sec.innerHTML = `<div class="par__cab"><h3 id="firmas-titulo" tabindex="-1">${esc(que)} <span class="meta">(${num(es.length)})</span></h3><button type="button" class="boton-texto" data-cerrar>Cerrar</button></div>
      <p class="meta">Entre paréntesis, cuántas personas firman de cada bancada.</p>
      <ul class="lista">${es.map(fila).join('')}</ul><nav class="paginas" aria-label="Páginas de mociones de esta lista"></nav>`;
    sec.hidden = false;
    u.paginador(sec.querySelector('.paginas'), 5).aplicar([...sec.querySelectorAll('.lista > li')], true);
    const h = sec.querySelector('h3');
    h.focus({ preventScroll: true });
    h.scrollIntoView({ block: 'start', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
  }
  function cerrar(enfocar = true) {
    zona.querySelector('td[aria-current]')?.removeAttribute('aria-current');
    sec.hidden = true; sec.innerHTML = '';
    if (enfocar && desde?.isConnected) desde.focus();
  }

  const elegida = (ev) => {
    const td = ev.target.closest('td.celda[data-frac]');
    if (!td) return;
    const a = firman[td.parentElement.rowIndex - 1], b = firman[td.cellIndex - 1];
    ev.preventDefault();
    abrir({ es: deLaPareja(usadas(), a, b), que: quePareja(a, b) }, td);
  };
  zona.addEventListener('click', elegida);
  zona.addEventListener('keydown', (ev) => { if (ev.key === 'Enter' && !ev.ctrlKey && !ev.metaKey && !ev.altKey) elegida(ev); });
  caja.addEventListener('click', (ev) => {
    const b = ev.target.closest('[data-l]');
    if (b) abrir(listas[+b.dataset.l], b);
    else if (ev.target.closest('[data-cerrar]')) cerrar();
  });
  sec.addEventListener('keydown', (ev) => { if (ev.key === 'Escape') cerrar(); });
  caja.querySelector('[data-tipo]').addEventListener('change', (ev) => { tipo = ev.target.value; cerrar(false); pintarPares(); });
  pintarPares();
}
