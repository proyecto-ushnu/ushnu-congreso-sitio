# Congreso bicameral · Ushnu

Página y datos de **https://congreso.proyecto-ushnu.org**: asistencia y votaciones nominales del Senado y la Cámara de Diputados del Perú (periodo 2026–2031), leídas de las actas oficiales que publica cada cámara y enlazadas con los proyectos de ley del sistema SPLEY.

Este repositorio se actualiza solo, dos veces al día. No se edita a mano: lo genera el flujo de lectura de Ushnu.

**Para cambiar el diseño o el código de la página** (`app.js`, `estilo.css`, `index.html`, `img/`), abre el PR en la carpeta `sitio/` del repositorio `proyecto-ushnu/ushnu-congreso-observatorio`, no aquí: cada publicación copia esa carpeta sobre este repositorio (`rsync --delete`) y borra lo que se haya cambiado directamente en él. El rediseño de André Carrillo (PR #4 de este repositorio, cuando se llamaba `ushnu-congreso-datos`, 16 dic 2026) se trasladó allí para no perderlo.

## Datos

- `datos/senado.json` y `datos/diputados.json`: parlamentarios, bancadas y, por cada llamado de asistencia o votación, su fecha, hora, asunto, totales impresos, documento y página de origen, y una letra por parlamentario (en el orden de `parlamentarios`): `S` sí, `N` no, `A` abstención, `R` sin respuesta, `P` presidencia, `p` presente, `a` ausente, `u` suspendido, `e` `o` `l` `v` `g` `c` `m` licencias (enfermedad, oficial, personal, viaje, sin goce, sesión de comisión, Mesa Directiva), `-` sin dato. La cadena `b` da la bancada impresa en esa fila (`A` = la primera de `siglas`, `B` la segunda…).
- `datos/proyectos.json`: los proyectos de ley citados en alguna votación.
- `alianzas` (en cada cámara): coordenadas parlamentarias por periodo, calculadas por separado con MDS y PCA, en 2 y 3 dimensiones (`metodos.{mds|pca}.{2|3}.puntos` = `[índice, x, y(, z)]`), con su ajuste (MDS: estrés-1 de Kruskal y r²; PCA: varianza explicada acumulada), la bancada de cada parlamentario en la fecha de referencia y sus votos válidos.
- `datos/{camara}-ficha.json` (se carga al abrir una ficha): biografía publicada por la cámara, comisiones y cargos, proyectos de ley con el rol de cada firmante (SPLEY), personal de cada despacho por mes y el resumen de visitas.
- `datos/visitas/{camara}/{parlamentario}.json`: visitas registradas con el parlamentario o en su despacho (`[fecha, ingreso, salida, relación, visitante, entidad, motivo, anfitrión, cargo, edificio, lugar]`) y los eventos de su despacho con el número de invitados (sin nombres). No incluye números de documento.

## Fuentes

| Dato | Fuente oficial | Notas |
|---|---|---|
| Asistencia y votaciones | Actas del Pleno de cada cámara | leídas por coordenadas y cuadradas con los totales |
| Ficha, foto y biografía | `senado.congreso.gob.pe/wp-json/wp/v2/senador`, `diputados…/diputado` y la página de cada integrante | la biografía es declarada; solo 8 de 190 la tienen |
| Comisiones y cargos | `…/{senador\|diputado}/{slug}/sobre-el-integrante/cargos/` | se lee en cada actualización |
| Proyectos de ley y roles | SPLEY, `api.congreso.gob.pe/spley-portal-service` (`lista-con-filtro` con `congresistaId` y `tipoFirmanteId`) | el expediente (articulado, firmantes) exige un código que genera la página: no se usa |
| Personal de despachos | Portal de Transparencia Estándar, entidad 16, sección Personal | ingreso bruto mensual reportado; noviembre y diciembre de 2026 aún no publicados |
| Visitas | `wb2server.congreso.gob.pe/regvisitastransparencia/` | registro de ingresos; desde el 27 de julio de 2026 |

No se usa código ni diseño de otros proyectos. `unimauro/congreso-abierto-peru` (AGPL-3.0) sirvió solo como referencia de qué fuentes existen.

## Dependencias de la página

- [Three.js](https://threejs.org) 0.170.0 y su `OrbitControls` (licencia MIT, `vendor/three/LICENSE`), copiados en `vendor/three/` para la vista 3D. Se cargan solo al elegir «3D».

Mientras una sesión no tiene versión aprobada con texto, se usa la provisional. Lo que no cuadra con los totales impresos queda marcado como «por revisar».

## Licencia

Datos y página: [Creative Commons Atribución 4.0 Internacional (CC BY 4.0)](https://creativecommons.org/licenses/by/4.0/deed.es). Puedes reutilizarlos citando «Ushnu · Congreso bicameral (congreso.proyecto-ushnu.org)».

Un proyecto de [Ushnu · Pensando el Perú](https://proyecto-ushnu.org).
