// Botón «Comentar»: el lector envía un error, una mejora o un comentario, con una captura opcional.
// Los avisos llegan como tickets al plugin «Ushnu – Observatorio» de proyecto-ushnu.org.
const DESTINO = localStorage.getItem('ushnuAvisos') || 'https://proyecto-ushnu.org/wp-json/ushnu/v1/avisos';
const CORREO = 'direccion@proyecto-ushnu.org';
const ANCHO_MAX = 1600; // px de la captura que se envía

let dlg, f, lienzo, base, marcas = [], trazo = null, lazo = null, herramienta = 'marcar', historia = [];

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

function crear() {
  dlg = document.createElement('dialog');
  dlg.className = 'com';
  dlg.setAttribute('aria-labelledby', 'com-t');
  dlg.innerHTML = `
    <form method="dialog" class="com__f" novalidate>
      <div class="com__cab">
        <h2 id="com-t">Comentar o señalar un error</h2>
        <button type="button" class="com__x" data-cerrar aria-label="Cerrar">×</button>
      </div>
      <p class="com__intro">Leemos todo lo que llega. Cada aviso queda registrado con un número para hacerle seguimiento.</p>
      <fieldset class="com__tipos">
        <legend>¿Qué quieres contarnos?</legend>
        <label><input type="radio" name="tipo" value="error" checked> Un error en los datos</label>
        <label><input type="radio" name="tipo" value="mejora"> Una propuesta de mejora</label>
        <label><input type="radio" name="tipo" value="otro"> Otro comentario</label>
      </fieldset>
      <label class="com__lab" for="com-m">Mensaje</label>
      <textarea id="com-m" name="mensaje" rows="5" maxlength="5000" required placeholder="Por ejemplo: en esta votación, Fulano figura ausente, pero el acta dice que votó a favor."></textarea>
      <div class="com__lab">Captura de pantalla <span class="com__opc">(opcional)</span></div>
      <div class="com__cap">
        <div class="com__cap-btns">
          <button type="button" class="com__b" data-capturar>Capturar esta página</button>
          <label class="com__b">Subir una imagen<input type="file" accept="image/png,image/jpeg,image/webp" data-archivo hidden></label>
        </div>
        <p class="com__ayuda">Se dibuja la parte de esta página que tienes a la vista, sin pedir permisos: nunca otras pestañas ni ventanas. También puedes pegar una imagen aquí (Ctrl+V o ⌘V).</p>
        <div class="com__vista" hidden>
          <div class="com__herr" role="radiogroup" aria-label="Qué hace el ratón sobre la captura">
            <label><input type="radio" name="herr" value="marcar" checked> Marcar un recuadro</label>
            <label><input type="radio" name="herr" value="recortar"> Recortar a mano alzada</label>
          </div>
          <canvas aria-label="Captura que se enviará. Arrastra sobre ella para marcar una zona o recortarla."></canvas>
          <p class="com__ayuda">Para enviar solo una parte, elige «Recortar a mano alzada» y rodéala: lo de fuera se borra.
            <button type="button" class="boton-texto" data-deshacer>Deshacer</button> ·
            <button type="button" class="boton-texto" data-quitar>Quitar captura</button></p>
        </div>
      </div>
      <label class="com__lab" for="com-c">Tu correo <span class="com__opc">(opcional, solo si quieres respuesta)</span></label>
      <input id="com-c" name="correo" type="email" autocomplete="email" maxlength="200">
      <label class="com__lab" for="com-n">Tu nombre <span class="com__opc">(opcional)</span></label>
      <input id="com-n" name="nombre" type="text" autocomplete="name" maxlength="120">
      <input name="website" type="text" tabindex="-1" autocomplete="off" class="com__trampa" aria-hidden="true">
      <p class="com__ayuda">Con el aviso se envía la dirección de esta página y el tipo de navegador, para poder reproducir lo que viste.</p>
      <p class="com__msg" role="status" aria-live="polite"></p>
      <div class="com__pie">
        <button type="button" class="com__b" data-cerrar>Cancelar</button>
        <button type="submit" class="com__b com__b--p">Enviar</button>
      </div>
    </form>`;
  document.body.appendChild(dlg);
  f = dlg.querySelector('form');
  lienzo = dlg.querySelector('canvas');

  dlg.addEventListener('click', (ev) => {
    if (ev.target === dlg || ev.target.closest('[data-cerrar]')) dlg.close();
    if (ev.target.closest('[data-capturar]')) capturar();
    if (ev.target.closest('[data-deshacer]')) deshacer();
    if (ev.target.closest('[data-quitar]')) quitar();
  });
  dlg.querySelector('[data-archivo]').addEventListener('change', (ev) => { const a = ev.target.files[0]; if (a) cargarArchivo(a); ev.target.value = ''; });
  dlg.addEventListener('paste', (ev) => {
    const it = [...(ev.clipboardData?.items || [])].find((i) => i.type.startsWith('image/'));
    if (it) { ev.preventDefault(); cargarArchivo(it.getAsFile()); }
  });
  f.addEventListener('submit', (ev) => { ev.preventDefault(); enviar(); });
  f.addEventListener('change', (ev) => { if (ev.target.name === 'herr') herramienta = ev.target.value; });
  marcar();
}

function aviso(txt, error) {
  const m = f.querySelector('.com__msg');
  m.innerHTML = txt;
  m.classList.toggle('es-error', !!error);
}

// La página se dibuja a sí misma (modern-screenshot): sin pedir permisos y sin poder ver otras pestañas ni ventanas.
// El diálogo no sale en el dibujo (filter) y sigue abierto, con el aviso de que se está dibujando.
async function capturar() {
  const boton = dlg.querySelector('[data-capturar]');
  boton.disabled = true;
  aviso('Dibujando la página…');
  const vacias = [];
  try {
    const { domToCanvas } = await import('./vendor/modern-screenshot/index.mjs');
    const x = scrollX, y = scrollY, cab = document.querySelector('.cab');
    // Filas y elementos de lista fuera de la vista: se dibujan vacíos con su altura real (en listas largas, copiar su
    // contenido tardaría mucho), así lo visible no se mueve. La marca va en el original y se quita al terminar.
    document.querySelectorAll('#app tr, #app li').forEach((n) => {
      if (n.parentElement.closest('[data-com-h]')) return;
      const r = n.getBoundingClientRect();
      if (r.height && (r.bottom < 0 || r.top > innerHeight)) { n.dataset.comH = r.height; vacias.push(n); }
    });
    const oculto = (n) => n.nodeType === 1 && !n.getClientRects().length && getComputedStyle(n).display === 'none';
    const c = await domToCanvas(document.body, {
      width: innerWidth, height: innerHeight, scale: Math.min(2, devicePixelRatio || 1), backgroundColor: '#f6f7fb',
      // Fuera: el diálogo, lo oculto (display: none; p. ej. tablas de otras pestañas) y el interior de las filas vacías.
      filter: (n) => n !== dlg && !oculto(n) && !n.parentElement?.parentElement?.closest('[data-com-h]'),
      onCloneEachNode: (k) => { if (k.dataset?.comH) Object.assign(k.style, { boxSizing: 'border-box', height: `${k.dataset.comH}px` }); },
      style: { transform: `translate(${-x}px, ${-y}px)`, transformOrigin: '0 0' },
      // La cabecera es fija: en la copia, se pone donde está ahora la vista.
      onCloneNode: (copia) => {
        const k = copia.querySelector('.cab');
        if (!k || !cab) return;
        Object.assign(k.style, { position: 'absolute', top: `${y}px`, left: '0', right: '0', zIndex: '5' });
        const hueco = document.createElement('div');
        hueco.style.height = `${cab.offsetHeight}px`;
        k.before(hueco);
      },
    });
    ponerBase(c);
  } catch {
    aviso('No se pudo capturar la página. Puedes subir una imagen o pegarla.', true);
  } finally {
    vacias.forEach((n) => delete n.dataset.comH);
    boton.disabled = false;
  }
}

function cargarArchivo(a) {
  if (!/^image\/(png|jpeg|webp)$/.test(a.type)) { aviso('La imagen debe ser PNG, JPG o WebP.', true); return; }
  const img = new Image();
  img.onload = () => { ponerBase(img); URL.revokeObjectURL(img.src); };
  img.onerror = () => aviso('No se pudo leer esa imagen.', true);
  img.src = URL.createObjectURL(a);
}

function ponerBase(src) {
  const w = src.width || src.naturalWidth, h = src.height || src.naturalHeight;
  const k = Math.min(1, ANCHO_MAX / w);
  base = document.createElement('canvas');
  base.width = Math.round(w * k); base.height = Math.round(h * k);
  base.getContext('2d').drawImage(src, 0, 0, base.width, base.height);
  marcas = []; historia = [];
  lienzo.width = base.width; lienzo.height = base.height;
  dlg.querySelector('.com__vista').hidden = false;
  aviso('');
  dibujar();
}

function quitar() {
  base = null; marcas = []; historia = [];
  dlg.querySelector('.com__vista').hidden = true;
}

function dibujar() {
  if (!base) return;
  const x = lienzo.getContext('2d');
  x.drawImage(base, 0, 0);
  x.lineWidth = Math.max(3, base.width / 300);
  x.strokeStyle = '#e11d48';
  [...marcas, trazo].filter(Boolean).forEach((r) => x.strokeRect(r.x, r.y, r.w, r.h));
  if (lazo?.length > 1) {
    x.save(); x.setLineDash([10, 6]); x.strokeStyle = '#b7791f';
    x.beginPath(); lazo.forEach((p, i) => (i ? x.lineTo(p.x, p.y) : x.moveTo(p.x, p.y))); x.stroke(); x.restore();
  }
}

function deshacer() {
  const h = historia.pop();
  if (!h) return;
  base = h.base; marcas = h.marcas;
  lienzo.width = base.width; lienzo.height = base.height;
  dibujar();
}

// Recorte a mano alzada: queda el contorno trazado, en su recuadro mínimo; lo de fuera se pinta de blanco.
function recortar(puntos) {
  const xs = puntos.map((p) => p.x), ys = puntos.map((p) => p.y);
  const x0 = Math.max(0, Math.floor(Math.min(...xs))), y0 = Math.max(0, Math.floor(Math.min(...ys)));
  const w = Math.min(base.width, Math.ceil(Math.max(...xs))) - x0, h = Math.min(base.height, Math.ceil(Math.max(...ys))) - y0;
  if (w < 20 || h < 20) return;
  historia.push({ base, marcas });
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  const x = c.getContext('2d');
  x.fillStyle = '#fff'; x.fillRect(0, 0, w, h);
  x.beginPath(); puntos.forEach((p, i) => (i ? x.lineTo(p.x - x0, p.y - y0) : x.moveTo(p.x - x0, p.y - y0))); x.closePath(); x.clip();
  x.drawImage(base, -x0, -y0);
  base = c; marcas = [];
  lienzo.width = w; lienzo.height = h;
}

// Rectángulos para señalar la zona del error.
function marcar() {
  const punto = (ev) => {
    const r = lienzo.getBoundingClientRect();
    return { x: (ev.clientX - r.left) * lienzo.width / r.width, y: (ev.clientY - r.top) * lienzo.height / r.height };
  };
  let ini = null;
  lienzo.addEventListener('pointerdown', (ev) => {
    ini = punto(ev); lienzo.setPointerCapture(ev.pointerId);
    if (herramienta === 'recortar') lazo = [ini];
  });
  lienzo.addEventListener('pointermove', (ev) => {
    if (!ini) return;
    const p = punto(ev);
    if (lazo) lazo.push(p);
    else trazo = { x: Math.min(ini.x, p.x), y: Math.min(ini.y, p.y), w: Math.abs(p.x - ini.x), h: Math.abs(p.y - ini.y) };
    dibujar();
  });
  lienzo.addEventListener('pointerup', () => {
    if (lazo) { if (lazo.length > 4) recortar(lazo); }
    else if (trazo && trazo.w > 6 && trazo.h > 6) { historia.push({ base, marcas: [...marcas] }); marcas.push(trazo); }
    ini = null; trazo = null; lazo = null; dibujar();
  });
}

function contexto() {
  const act = document.getElementById('pie-act')?.textContent || '';
  return [`Navegador: ${navigator.userAgent}`, `Ventana: ${innerWidth} × ${innerHeight}`, act].filter(Boolean).join('\n');
}

async function enviar() {
  const datos = new FormData(f);
  const msg = String(datos.get('mensaje') || '').trim();
  if (msg.length < 10) { aviso('Cuéntanos un poco más: el mensaje necesita al menos 10 caracteres.', true); f.mensaje.focus(); return; }
  const correo = String(datos.get('correo') || '').trim();
  if (correo && !f.correo.checkValidity()) { aviso('El correo no parece válido. Corrígelo o déjalo vacío.', true); f.correo.focus(); return; }
  datos.set('pagina', location.href);
  datos.set('titulo', (document.querySelector('#app h1')?.textContent || document.title).trim().slice(0, 200));
  datos.set('contexto', contexto());
  if (base) {
    const blob = await new Promise((r) => lienzo.toBlob(r, 'image/jpeg', 0.85));
    if (blob) datos.set('captura', blob, 'captura.jpg');
  }
  const boton = f.querySelector('[type=submit]');
  boton.disabled = true; boton.textContent = 'Enviando…';
  aviso('');
  try {
    const r = await fetch(DESTINO, { method: 'POST', body: datos });
    const j = await r.json().catch(() => ({}));
    if (!j.ok) throw new Error(j.message || 'error');
    f.innerHTML = `<div class="com__cab"><h2 id="com-t">Aviso enviado</h2><button type="button" class="com__x" data-cerrar aria-label="Cerrar">×</button></div>
      <p class="com__hecho">${esc(j.message)}</p><div class="com__pie"><button type="button" class="com__b com__b--p" data-cerrar>Cerrar</button></div>`;
    dlg.addEventListener('close', () => { dlg.remove(); dlg = null; }, { once: true });
  } catch (e) {
    const cuerpo = `${msg}\n\nPágina: ${location.href}`;
    const enlace = `mailto:${CORREO}?subject=${encodeURIComponent('Aviso sobre el observatorio del Congreso')}&body=${encodeURIComponent(cuerpo)}`;
    aviso(`${esc(e.message !== 'error' && !/fetch/i.test(e.message) ? e.message : 'No se pudo enviar el aviso.')} Puedes <a href="${enlace}">escribirnos por correo</a>${base ? ' y adjuntar la captura' : ''}.`, true);
  } finally {
    if (boton.isConnected) { boton.disabled = false; boton.textContent = 'Enviar'; }
  }
}

export function abrir() {
  if (!dlg) crear();
  if (!dlg.open) dlg.showModal();
  if (!base) f.mensaje?.focus();
}
