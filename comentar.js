// Botón «Comentar»: el lector envía un error, una mejora o un comentario, con una captura opcional.
// Los avisos llegan como tickets al plugin «Ushnu – Observatorio» de proyecto-ushnu.org.
const DESTINO = localStorage.getItem('ushnuAvisos') || 'https://proyecto-ushnu.org/wp-json/ushnu/v1/avisos';
const CORREO = 'direccion@proyecto-ushnu.org';
const ANCHO_MAX = 1600; // px de la captura que se envía

let dlg, f, lienzo, base, marcas = [], trazo = null;

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

function crear() {
  dlg = document.createElement('dialog');
  dlg.className = 'com';
  dlg.setAttribute('aria-labelledby', 'com-t');
  const capturable = !!navigator.mediaDevices?.getDisplayMedia;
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
          ${capturable ? '<button type="button" class="com__b" data-capturar>Capturar esta pantalla</button>' : ''}
          <label class="com__b">Subir una imagen<input type="file" accept="image/png,image/jpeg,image/webp" data-archivo hidden></label>
        </div>
        <p class="com__ayuda">También puedes pegar una imagen aquí (Ctrl+V o ⌘V).${capturable ? ' Al capturar, elige esta pestaña.' : ''}</p>
        <div class="com__vista" hidden>
          <canvas aria-label="Captura que se enviará. Arrastra sobre ella para marcar una zona."></canvas>
          <p class="com__ayuda">Arrastra sobre la imagen para marcar lo que quieres señalar.
            <button type="button" class="boton-texto" data-deshacer>Deshacer marca</button> ·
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
    if (ev.target.closest('[data-deshacer]')) { marcas.pop(); dibujar(); }
    if (ev.target.closest('[data-quitar]')) quitar();
  });
  dlg.querySelector('[data-archivo]').addEventListener('change', (ev) => { const a = ev.target.files[0]; if (a) cargarArchivo(a); ev.target.value = ''; });
  dlg.addEventListener('paste', (ev) => {
    const it = [...(ev.clipboardData?.items || [])].find((i) => i.type.startsWith('image/'));
    if (it) { ev.preventDefault(); cargarArchivo(it.getAsFile()); }
  });
  f.addEventListener('submit', (ev) => { ev.preventDefault(); enviar(); });
  marcar();
}

function aviso(txt, error) {
  const m = f.querySelector('.com__msg');
  m.innerHTML = txt;
  m.classList.toggle('es-error', !!error);
}

// Captura de la pestaña: el navegador pide permiso y el diálogo se esconde mientras tanto.
async function capturar() {
  dlg.close();
  let flujo;
  try {
    flujo = await navigator.mediaDevices.getDisplayMedia({ video: { displaySurface: 'browser' }, audio: false, preferCurrentTab: true, selfBrowserSurface: 'include' });
    const v = document.createElement('video');
    v.muted = true; v.srcObject = flujo;
    await v.play();
    await new Promise((r) => setTimeout(r, 450)); // que desaparezca el aviso del navegador
    const c = document.createElement('canvas');
    c.width = v.videoWidth; c.height = v.videoHeight;
    c.getContext('2d').drawImage(v, 0, 0);
    ponerBase(c);
  } catch (e) {
    abrir();
    if (e?.name !== 'NotAllowedError') aviso('No se pudo capturar la pantalla. Puedes subir una imagen o pegarla.', true);
    return;
  } finally {
    flujo?.getTracks().forEach((t) => t.stop());
  }
  abrir();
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
  marcas = [];
  lienzo.width = base.width; lienzo.height = base.height;
  dlg.querySelector('.com__vista').hidden = false;
  aviso('');
  dibujar();
}

function quitar() {
  base = null; marcas = [];
  dlg.querySelector('.com__vista').hidden = true;
}

function dibujar() {
  if (!base) return;
  const x = lienzo.getContext('2d');
  x.drawImage(base, 0, 0);
  x.lineWidth = Math.max(3, base.width / 300);
  x.strokeStyle = '#e11d48';
  [...marcas, trazo].filter(Boolean).forEach((r) => x.strokeRect(r.x, r.y, r.w, r.h));
}

// Rectángulos para señalar la zona del error.
function marcar() {
  const punto = (ev) => {
    const r = lienzo.getBoundingClientRect();
    return { x: (ev.clientX - r.left) * lienzo.width / r.width, y: (ev.clientY - r.top) * lienzo.height / r.height };
  };
  let ini = null;
  lienzo.addEventListener('pointerdown', (ev) => { ini = punto(ev); lienzo.setPointerCapture(ev.pointerId); });
  lienzo.addEventListener('pointermove', (ev) => {
    if (!ini) return;
    const p = punto(ev);
    trazo = { x: Math.min(ini.x, p.x), y: Math.min(ini.y, p.y), w: Math.abs(p.x - ini.x), h: Math.abs(p.y - ini.y) };
    dibujar();
  });
  lienzo.addEventListener('pointerup', () => {
    if (trazo && trazo.w > 6 && trazo.h > 6) marcas.push(trazo);
    ini = null; trazo = null; dibujar();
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
