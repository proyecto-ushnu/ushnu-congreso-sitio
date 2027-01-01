/* Coordenadas parlamentarias en 3D (Three.js, MIT; ver vendor/three/LICENSE).
   Solo dibuja: las coordenadas llegan calculadas y la cámara nunca las modifica. */
import * as THREE from 'three';
import { OrbitControls } from './vendor/three/OrbitControls.js';

// Vista inicial: X a la derecha (FP a la derecha), Y hacia arriba, Z hacia quien mira.
const INICIO = new THREE.Vector3(0, 0, 3.4);

export function montar(caja, puntos, { color, alPosar, alSalir, alClic }) {
  const ancho = () => caja.clientWidth, alto = () => Math.max(320, Math.min(560, caja.clientWidth * 0.66));
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true }); // preserveDrawingBuffer: para que «Comentar» pueda capturarlo
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.setSize(ancho(), alto());
  renderer.domElement.setAttribute('tabindex', '0');
  renderer.domElement.setAttribute('aria-label', 'Vista 3D: arrastra para rotar, rueda o pellizco para acercar; con el teclado, flechas para rotar y + / − para acercar');
  caja.appendChild(renderer.domElement);

  const escena = new THREE.Scene();
  const camara = new THREE.PerspectiveCamera(40, ancho() / alto(), 0.1, 50);
  camara.position.copy(INICIO);
  escena.add(new THREE.AmbientLight(0xffffff, 1.6));
  const luz = new THREE.DirectionalLight(0xffffff, 1.4);
  luz.position.set(2, 3, 4);
  escena.add(luz);
  const ejes = new THREE.Group();
  const linea = (a, b) => {
    const g = new THREE.BufferGeometry().setFromPoints([a, b]);
    ejes.add(new THREE.Line(g, new THREE.LineBasicMaterial({ color: 0xd5d5dc })));
  };
  linea(new THREE.Vector3(-1.1, 0, 0), new THREE.Vector3(1.1, 0, 0));
  linea(new THREE.Vector3(0, -1.1, 0), new THREE.Vector3(0, 1.1, 0));
  linea(new THREE.Vector3(0, 0, -1.1), new THREE.Vector3(0, 0, 1.1));
  escena.add(ejes);

  const movil = caja.clientWidth > 0 && caja.clientWidth < 520;
  const geo = new THREE.SphereGeometry(movil ? 0.045 : 0.035, 16, 12);
  // Un lugar compartido por varios parlamentarios (p.n > 1) es un disco que siempre mira a la cámara, con un gajo
  // por bancada y el número de parlamentarios; así ninguno tapa al otro.
  const disco = (p) => {
    const lz = document.createElement('canvas');
    lz.width = lz.height = 256;
    const g = lz.getContext('2d'), R = 50, c = 58;
    g.scale(2, 2);
    let a = -Math.PI / 2;
    p.gajos.forEach(([col, n]) => {
      const a1 = a + (2 * Math.PI * n) / p.n;
      g.fillStyle = col; g.beginPath(); g.moveTo(c, c + 6); g.arc(c, c + 6, R, a, a1); g.closePath(); g.fill();
      a = a1;
    });
    g.strokeStyle = '#fff'; g.lineWidth = 5; g.beginPath(); g.arc(c, c + 6, R, 0, 2 * Math.PI); g.stroke();
    g.fillStyle = '#1c1c1c'; g.beginPath(); g.arc(100, 26, 24, 0, 2 * Math.PI); g.fill(); g.stroke();
    g.fillStyle = '#fff'; g.font = 'bold 28px system-ui, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText(String(p.n), 100, 27);
    const tex = new THREE.CanvasTexture(lz);
    tex.colorSpace = THREE.SRGBColorSpace;
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, alphaTest: 0.5 }));
    s.scale.set(movil ? 0.14 : 0.11, movil ? 0.14 : 0.11, 1);
    return s;
  };
  const mallas = puntos.map((p) => {
    const m = p.n > 1 ? disco(p) : new THREE.Mesh(geo, new THREE.MeshLambertMaterial({ color: color(p.i) }));
    m.position.set(p.x, p.y, p.z);
    m.userData.i = p.i;
    m.userData.escala = m.scale.x;
    escena.add(m);
    return m;
  });
  // Esferas invisibles más grandes que los puntos visibles: facilitan tocar un punto en el celular.
  const geoToque = new THREE.SphereGeometry(0.09, 8, 6);
  const matToque = new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false });
  const objetivos = puntos.map((p) => {
    const h = new THREE.Mesh(geoToque, matToque);
    h.position.set(p.x, p.y, p.z);
    h.userData.i = p.i;
    escena.add(h);
    return h;
  });
  // Selección: un círculo plano negro que siempre mira a la cámara (sprite), visible aunque otro punto lo tape.
  const lienzoAnillo = document.createElement('canvas');
  lienzoAnillo.width = lienzoAnillo.height = 256;
  const g2 = lienzoAnillo.getContext('2d');
  g2.scale(2, 2);
  g2.strokeStyle = '#1c1c1c'; g2.lineWidth = 9; g2.beginPath(); g2.arc(64, 64, 56, 0, 2 * Math.PI); g2.stroke();
  const anillo = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(lienzoAnillo), depthTest: false, transparent: true }));
  anillo.scale.set(0.12, 0.12, 1);
  anillo.renderOrder = 10;
  anillo.visible = false;
  escena.add(anillo);
  const anillo2 = anillo.clone();  // el otro punto de una comparación
  escena.add(anillo2);

  const controles = new OrbitControls(camara, renderer.domElement);
  controles.enableDamping = true;
  controles.enablePan = false;
  controles.minDistance = 1.2;
  controles.maxDistance = 8;
  controles.listenToKeyEvents(renderer.domElement);
  controles.keys = { LEFT: 'ArrowLeft', UP: 'ArrowUp', RIGHT: 'ArrowRight', BOTTOM: 'ArrowDown' };

  // Las flechas rotan (OrbitControls las usa para desplazar; aquí se cambia a rotación).
  renderer.domElement.addEventListener('keydown', (ev) => {
    const paso = 0.12;
    const giro = { ArrowLeft: [paso, 0], ArrowRight: [-paso, 0], ArrowUp: [0, paso], ArrowDown: [0, -paso] }[ev.key];
    if (giro) {
      ev.preventDefault(); ev.stopImmediatePropagation();
      const esf = new THREE.Spherical().setFromVector3(camara.position);
      esf.theta += giro[0];
      esf.phi = Math.min(Math.PI - 0.05, Math.max(0.05, esf.phi - giro[1]));
      camara.position.setFromSpherical(esf);
      camara.lookAt(0, 0, 0);
    } else if (ev.key === '+' || ev.key === '=') { ev.preventDefault(); acercar(0.85); }
    else if (ev.key === '-') { ev.preventDefault(); acercar(1 / 0.85); }
  }, true);

  function acercar(f) {
    const d = Math.min(controles.maxDistance, Math.max(controles.minDistance, camara.position.length() * f));
    camara.position.setLength(d);
  }

  const rayo = new THREE.Raycaster(), raton = new THREE.Vector2();
  function bajo(ev) {
    const r = renderer.domElement.getBoundingClientRect();
    raton.set(((ev.clientX - r.left) / r.width) * 2 - 1, -((ev.clientY - r.top) / r.height) * 2 + 1);
    rayo.setFromCamera(raton, camara);
    const hit = rayo.intersectObjects(objetivos)[0];
    return hit ? hit.object.userData.i : null;
  }
  // Un arrastre (más de 6 px) nunca cuenta como clic: así rotar no abre fichas.
  let inicio = null, arrastre = false, actual = null;
  renderer.domElement.addEventListener('mousedown', (ev) => { if (ev.shiftKey) ev.preventDefault(); });  // Shift + clic no selecciona texto
  renderer.domElement.addEventListener('pointerdown', (ev) => { inicio = [ev.clientX, ev.clientY]; arrastre = false; });
  renderer.domElement.addEventListener('pointermove', (ev) => {
    if (inicio && Math.hypot(ev.clientX - inicio[0], ev.clientY - inicio[1]) > 6) arrastre = true;
    if (ev.buttons) { if (actual !== null) { actual = null; alSalir(); } return; }
    const i = bajo(ev);
    if (i !== actual) { actual = i; if (i === null) alSalir(); else alPosar(i, ev.clientX, ev.clientY); }
  });
  renderer.domElement.addEventListener('pointerleave', () => { actual = null; alSalir(); });
  renderer.domElement.addEventListener('pointerup', (ev) => {
    if (!arrastre) alClic(bajo(ev), ev.clientX, ev.clientY, ev.shiftKey || ev.metaKey || ev.ctrlKey);
    inicio = null;
  });

  function marcar(i, j = null) {
    const ms = [i, j === i ? null : j].map((k) => mallas.find((x) => x.userData.i === k));
    // La marcada, un poco mayor, queda por fuera de las vecinas que la rozan.
    mallas.forEach((x) => { const e = x.userData.escala * (ms.includes(x) ? 1.15 : 1); x.scale.set(e, e, x.isMesh ? e : 1); });
    [anillo, anillo2].forEach((a, k) => {
      const m = ms[k];
      a.visible = !!m;
      if (m) { const t = m.isSprite ? 0.16 : 0.12; a.position.copy(m.position); a.scale.set(t, t, 1); }
    });
  }
  function pantalla(i) {
    const m = mallas.find((x) => x.userData.i === i);
    if (!m) return null;
    const v = m.position.clone().project(camara), r = renderer.domElement.getBoundingClientRect();
    return [r.left + ((v.x + 1) / 2) * r.width, r.top + ((1 - v.y) / 2) * r.height];
  }

  let vivo = true;
  (function bucle() {
    if (!vivo) return;
    controles.update();
    renderer.render(escena, camara);
    requestAnimationFrame(bucle);
  })();
  const alCambiar = () => { renderer.setSize(ancho(), alto()); camara.aspect = ancho() / alto(); camara.updateProjectionMatrix(); };
  window.addEventListener('resize', alCambiar);
  // Para «Copiar o descargar» (captura.js): la misma vista, dibujada de nuevo a `px` de ancho (sin `fondo`, transparente). Va por
  // cuadros, al doble de tamaño y reducidos: bordes lisos sin pedir de golpe una superficie enorme a la tarjeta gráfica.
  renderer.domElement.captura = (px, fondo) => {
    const a = ancho(), h = alto(), antes = renderer.getPixelRatio(), lado = 1024;
    const W = Math.round(Math.min(px, Math.sqrt((12e6 * a) / h))), H = Math.round((W * h) / a); // 12 Mpx: el límite de Safari es 16
    const c = document.createElement('canvas'), x = c.getContext('2d');
    c.width = W; c.height = H;
    if (fondo) { x.fillStyle = fondo; x.fillRect(0, 0, W, H); }
    // Esferas con más caras, y ejes con grosor: WebGL dibuja las líneas de 1 px y a este tamaño no se verían.
    const fina = new THREE.SphereGeometry(geo.parameters.radius, 96, 64), esferas = mallas.filter((m) => m.isMesh);
    const grosor = 0.0008 * camara.position.length() * (560 / h);
    const barra = new THREE.CylinderGeometry(grosor / 2, grosor / 2, 2.2, 12), tinta = new THREE.MeshBasicMaterial({ color: 0xd5d5dc });
    const barras = [[0, 0, Math.PI / 2], [0, 0, 0], [Math.PI / 2, 0, 0]].map((giro) => { const b = new THREE.Mesh(barra, tinta); b.rotation.set(...giro); return b; });
    esferas.forEach((m) => { m.geometry = fina; });
    ejes.visible = false; escena.add(...barras);
    try {
      renderer.setPixelRatio(2);
      for (let y0 = 0; y0 < H; y0 += lado) {
        for (let x0 = 0; x0 < W; x0 += lado) {
          const w = Math.min(lado, W - x0), al = Math.min(lado, H - y0);
          renderer.setSize(w, al, false);
          camara.setViewOffset(W, H, x0, y0, w, al);
          renderer.render(escena, camara);
          x.drawImage(renderer.domElement, x0, y0, w, al);
        }
      }
    } finally {
      esferas.forEach((m) => { m.geometry = geo; });
      ejes.visible = true; escena.remove(...barras);
      fina.dispose(); barra.dispose(); tinta.dispose();
      camara.clearViewOffset();
      renderer.setPixelRatio(antes); renderer.setSize(a, h);
      renderer.render(escena, camara);
    }
    return c;
  };

  return {
    restablecer() { camara.position.copy(INICIO); camara.up.set(0, 1, 0); controles.target.set(0, 0, 0); camara.lookAt(0, 0, 0); controles.update(); },
    acercar, marcar, pantalla,
    destruir() {
      vivo = false; window.removeEventListener('resize', alCambiar); controles.dispose();
      geo.dispose(); geoToque.dispose(); matToque.dispose(); mallas.forEach((m) => { m.material.map?.dispose(); m.material.dispose(); }); renderer.dispose(); renderer.domElement.remove();
    },
  };
}
