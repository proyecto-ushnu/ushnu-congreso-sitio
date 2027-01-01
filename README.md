# Congreso bicameral · Ushnu

Página y datos de **https://congreso.proyecto-ushnu.org**: asistencia y votaciones nominales del Senado y la Cámara de Diputados del Perú (periodo 2026–2031), leídas de las actas oficiales que publica cada cámara y enlazadas con los proyectos de ley del sistema SPLEY y las mociones de orden del día; además, comisiones, fichas, despachos, visitas, transcripciones del Diario de los Debates y discursos.

Este repositorio se actualiza solo: lo publican los workflows del repositorio `proyecto-ushnu/ushnu-congreso-observatorio` cada vez que guardan datos nuevos (el Pleno, cada dos horas en días hábiles; las demás fuentes, una vez al día). No se edita a mano.

**Para cambiar el diseño o el código de la página** (`app.js`, `estilo.css`, `index.html`, `img/`), abre el PR en la carpeta `sitio/` del repositorio `proyecto-ushnu/ushnu-congreso-observatorio`, no aquí: cada publicación copia esa carpeta sobre este repositorio (`rsync --delete`) y borra lo que se haya cambiado directamente en él. El rediseño de André Carrillo (PR #4 de este repositorio, cuando se llamaba `ushnu-congreso-datos`, 16 dic 2026) se trasladó allí para no perderlo.

## Datos

- `datos/senado.json` y `datos/diputados.json`: parlamentarios, bancadas y, por cada llamado de asistencia o votación, su fecha, hora, asunto, totales impresos, documento y página de origen, y una letra por parlamentario (en el orden de `parlamentarios`): `S` sí, `N` no, `A` abstención, `R` sin respuesta, `P` presidencia, `p` presente, `a` ausente, `u` suspendido, `e` `o` `l` `v` `g` `c` `m` licencias (enfermedad, oficial, personal, viaje, sin goce, sesión de comisión, Mesa Directiva), `-` sin dato. La cadena `b` da la bancada impresa en esa fila (`A` = la primera de `siglas`, `B` la segunda…).
- `datos/proyectos.json`: los proyectos de ley citados en alguna votación.
- `datos/{camara}-proyectos.json`: todos los proyectos de ley de la cámara según el SPLEY (número, fecha, estado, proponente, título, autores y votaciones del Pleno que los citan).
- `datos/materias.json`: de qué trata cada proyecto, según su título. `de[proyecto]` es la lista de sus materias, `[código, expresión del título que más pesó]`, vacía si ninguna alcanza el corte; `nombres`, el de cada código. Lo escribe `publicar` con un clasificador local (vocabulario y regresión logística de scikit-learn, sin modelos de lenguaje) que aprende de `src/congreso_bicameral/materias_ejemplos.csv`; esos ejemplos los clasificó una IA. Sin el archivo, el sitio no muestra materias.
- `datos/mociones.json`: las mociones de orden del día que pueden pasar por el Pleno (todas menos las de saludo) y cualquier otra enlazada con una votación: sumilla, tipo, estado, autores y las votaciones enlazadas, con la hora que registra el portal y la marca de problemático si difiere más de 12 horas de la del acta. Cada evento de `{camara}.json` lista sus mociones en `mociones`.
- `iniciativas` (en cada cámara): todas las mociones y proyectos en filas compactas (tipo, estado, proponente y autores) para las estadísticas por tipo, estado, bancada y parlamentario proponente.
- `alianzas` (en cada cámara): coordenadas parlamentarias por periodo, calculadas por separado con MDS, PCA y W-NOMINATE (`metodos.{mds|pca}.{2|3}.puntos` = `[índice, x, y(, z)]`, `metodos.wnominate["2"].puntos` y `cortes` = `{votación: [u_x, u_y, c]}`), con su ajuste (MDS: estrés-1 de Kruskal y r²; PCA: varianza explicada acumulada; W-NOMINATE: acierto sobre votos Sí/No), la bancada de cada parlamentario en la fecha de referencia y sus votos válidos. La sección de Análisis usa los cortes W-NOMINATE para ubicar las votaciones en el plano (θ, p), sin materias.
- `datos/medios.json` (se carga al abrir la pestaña «Medios» de una ficha): menciones de prensa y entrevistas por parlamentario (`por[slug]`: `f` fecha, `t` tipo, `m` medio, `ti` título, `u` enlace original y `r` resumen corto opcional), actualizado por `medios.py` a partir del Centro de Noticias del Congreso, Canal N y otros noticieros en X (América Noticias, Panamericana, Latina, TV Perú, ATV, Exitosa y RPP), RPP, América TV y diarios y canales consultados vía Google Noticias (El Comercio, La República, Perú21, Gestión, Correo, El Peruano, Infobae, Panamericana, TV Perú, Latina, ATV y Exitosa).
- `datos/{camara}-ficha.json` (se carga al abrir una ficha): biografía publicada por la cámara, comisiones y cargos, proyectos de ley con el rol de cada firmante (SPLEY), personal de cada despacho por mes y el resumen de visitas.
- `datos/visitas/{camara}/{parlamentario}.json`: visitas registradas con el parlamentario o en su despacho (`[fecha, ingreso, salida, relación, visitante, entidad, motivo, anfitrión, cargo, edificio, lugar]`) y los eventos de su despacho con el número de invitados (sin nombres). No incluye números de documento.
- `datos/debates/indice.json`: índice de las sesiones del **Diario de los Debates** (cámara, fecha, número y turno de sesión, nombre, PDF de origen, archivo de transcripción) y el mapa `votos`, que enlaza cada votación del observatorio con su votación del Diario (`archivo`, `votacion_id`, `sesion_id`).
- `datos/debates/pleno/{camara}/{sesion_id}.json`: transcripción normalizada de una sesión del Pleno: `temas`, `participaciones` (`id`, `orador`, `orador_normalizado`, `rol`, `grupo` parlamentario, `cargo`, `tema_id`, `inicio`, `texto`, y `parlamentario` y `camara_orador`, que llevan a la ficha) y `votaciones` (asunto, resultado, totales, texto literal y, si está enlazada, `evento_id` del observatorio). Admite el campo `ambito` para otras fuentes futuras como las comisiones.
- `datos/discursos/indice.json`: índice global de las intervenciones de diputados, diputadas, senadores, senadoras y Presidencia: `camara` (la de la sesión), `camara_orador` (la de su ficha), `parlamentario`, `orador`, `rol`, `grupo`, `sesion_id`, `fecha`, `sesion`, `numero`, `turno`, `tema_id`, `tema`, `participacion_id`, `orden`, `inicio`, `palabras`, `texto`, `url_pdf` y `minimo_por_defecto` (0). La bancada es la de la etiqueta del orador o, si falta, la que tenía en las actas a la fecha de la sesión. Sin identificación segura, `parlamentario` y `camara_orador` son nulos. `rol` es el del Diario; si la etiqueta no lo dice, el de la cámara de la sesión.
- `datos/discursos/{camara}/{parlamentario}.json`: las mismas intervenciones agrupadas por parlamentario, también las que hizo en la otra cámara (`camara`, `parlamentario`, `minimo_por_defecto`, `total`, `discursos`).

## Fuentes

| Dato | Fuente oficial | Notas |
|---|---|---|
| Asistencia y votaciones | Actas del Pleno de cada cámara | leídas por coordenadas y cuadradas con los totales |
| Ficha, foto y biografía | `senado.congreso.gob.pe/wp-json/wp/v2/senador`, `diputados…/diputado` y la página de cada integrante | la biografía es declarada; solo 8 de 190 la tienen |
| Comisiones y cargos | `…/{senador\|diputado}/{slug}/sobre-el-integrante/cargos/` | se lee en cada actualización |
| Mociones de orden del día | Portal de mociones, `api.congreso.gob.pe/smociones-portal-service` (listado y expediente de cada moción) | las de saludo se listan sin expediente; los adjuntos (escaneos) se enlazan, no se leen |
| Proyectos de ley y roles | SPLEY, `api.congreso.gob.pe/spley-portal-service` (`lista-con-filtro` con `congresistaId` y `tipoFirmanteId`) | el expediente (articulado, firmantes) exige un código que genera la página: no se usa |
| Personal de despachos | Portal de Transparencia Estándar, entidad 16, sección Personal | ingreso bruto mensual reportado; noviembre y diciembre de 2026 aún no publicados |
| Visitas | `wb2server.congreso.gob.pe/regvisitastransparencia/` | registro de ingresos; desde el 27 de julio de 2026 |
| Comisiones | Páginas de cada comisión, actas y hojas de asistencia; agendas del SBSC y dictámenes del SPLEY | se validan antes de publicarse |
| Medios y entrevistas | RSS del Centro de Noticias del Congreso y de Canal N; cuenta de X `@canalN_` vía Nitter RSS y Google Noticias | solo enlaces, fecha, medio, tipo y reseña corta; sin copiar la nota |
| Diario de los Debates | PDF del Pleno de cada cámara | transcripciones estructuradas por `congreso_bicameral.debates_fuente`; los PDF se archivan en Releases del repositorio de datos y la versión compacta se genera en `ushnu-congreso-datos/debates/compacto` |

No se usa código ni diseño de otros proyectos. `unimauro/congreso-abierto-peru` (AGPL-3.0) sirvió solo como referencia de qué fuentes existen.

## Dependencias de la página

- [Three.js](https://threejs.org) 0.170.0 y su `OrbitControls` (licencia MIT, `vendor/three/LICENSE`), copiados en `vendor/three/` para la vista 3D. Se cargan solo al elegir «3D».
- modern-screenshot (licencia MIT, `vendor/modern-screenshot/LICENSE`): dibuja la captura de «Comentar» y la imagen de cada gráfico. Se carga al usarlos.

Cada gráfico lleva un icono de cámara (`captura.js`) para copiarlo o descargarlo como PNG, con fondo blanco o transparente y sin controles. Un gráfico nuevo se añade a la lista `GRAFICOS`.

Mientras una sesión no tiene versión aprobada con texto, se usa la provisional. Lo que no cuadra con los totales impresos queda marcado como «por revisar».

## Licencia

Datos y página: [Creative Commons Atribución 4.0 Internacional (CC BY 4.0)](https://creativecommons.org/licenses/by/4.0/deed.es). Puedes reutilizarlos citando «Ushnu · Congreso bicameral (congreso.proyecto-ushnu.org)».

Un proyecto de [Ushnu · Pensando el Perú](https://proyecto-ushnu.org).
