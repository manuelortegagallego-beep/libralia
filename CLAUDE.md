# CLAUDE.md — Contexto del proyecto

> Nombre: **Libralia** (coincide con el repositorio; dominio y registro de marca SIN verificar). Idioma de la interfaz: español (España). Código y comentarios: español o inglés, pero coherente.

## 1. Qué es

Una biblioteca personal de lecturas, con una capa social ligera. Empieza como web (PWA) para validar la idea; si hay tracción, app móvil (Expo).

Propuesta de valor: registrar un libro en segundos, historial de lecturas útil (incluidas relecturas), **privacidad real** (tú decides qué compartes y con quién), catálogo cuidado para libros en español y sin presión competitiva. No es "un Goodreads más pequeño".

Contexto: proyecto personal de una sola persona, presupuesto mínimo, usuarios en España/UE (RGPD desde el día uno). Todo gratis mientras sea posible.

## 2. Stack (decidido)

- Next.js (App Router) + TypeScript estricto + Tailwind CSS
- Supabase: PostgreSQL, Auth, Storage, Row Level Security. Región UE.
- Vercel para el despliegue (el plan Hobby es solo uso no comercial; con ingresos hará falta Pro)
- Búsqueda con Postgres (`pg_trgm`). Nada de Redis, colas, microservicios ni motores de búsqueda externos.
- Más adelante: Resend (email), Sentry, Claude API (fase 4), Expo (fase 5).
- Evitar dependencias nuevas sin motivo claro. Avisar antes de añadir una.

Estructura prevista: la app Next.js en la raíz del repo y `supabase/` (migraciones, tests, seed) en la raíz. Si más adelante hay app móvil, compartir `domain/types/validation` en un paquete, no componentes.

## 3. Fuente de verdad del esquema

El esquema vive en `supabase/migrations/` (varios archivos, el inicial más los añadidos por fases), con sus pruebas en `supabase/tests/privacy.test.sql` (37 casos, permitido y denegado) y géneros en `supabase/seed.sql`. Validado con `supabase db reset` + `supabase test db` si hay Docker local; si no, `supabase db push --remote` y `supabase db query --remote -f supabase/tests/privacy.test.sql` contra Supabase Cloud. Deben seguir en verde siempre.

Resumen del modelo:
- `works` (obra, obligatoria) · `editions` (edición, opcional, con ISBN) · `persons` + `work_contributors` (autores con rol) · `genres` + `work_genres` · `external_identifiers` (varios proveedores por entidad).
- `user_books`: pertenencia de un usuario a una obra (un registro por usuario y obra). Campos: estado de lectura, propiedad (`not_owned/owned/borrowed`), formato, `visibility` (libro/lecturas) y `wishlist_visibility` (independiente, solo para wishlist/pendiente).
- `reading_sessions`: cada lectura (fechas, edición usada, valoración pública, reseña, `personal_note` siempre privada e independiente de la visibilidad, visibilidad). Permite relecturas.
- `profiles` (con `share_activity`, opt-in para el feed), `contacts` (bidireccionales: solicitud + aceptación), `blocks`, `reports` (solo INSERT por la API; se repasan en Supabase Studio).
- `feed_altas` / `feed_lecturas`: vistas `security_invoker` sobre contactos con `share_activity`, nunca copian contenido.
- Wishlist = `to_read` + `not_owned`. Pendiente = `to_read` + `owned`.
- Una obra puede fusionarse en otra (`merged_into`) sin perder las bibliotecas de los usuarios.
- La valoración y la reseña pertenecen a la **lectura**, no a la edición. La edición es dato de contexto.
- Siglo: derivado del año. País: el del autor (`persons.country`), no de la obra.

## 4. Reglas de privacidad (CRÍTICAS)

1. Toda autorización se decide en la base de datos (RLS). El frontend nunca decide quién ve qué.
2. Una única función, `private.can_view(owner, visibility)`, usada por todas las políticas: dueño > bloqueo en ambos sentidos > público > contactos > nada.
3. La visibilidad de una lectura nunca es más pública que la de su libro (lo garantizan triggers). Si el libro pasa a ser menos público, las lecturas se ajustan solas.
4. La visibilidad por defecto de los libros, listas y lecturas nuevos sale siempre del perfil (`profiles.default_visibility`), nunca del código de la interfaz. Desde el 13-12-2026 ese valor nace en `contacts`: una biblioteca nueva es visible para los contactos y quien quiera la marca privada. Las filas que ya existían **no** se tocaron. Antes era `private`; el cambio está en `supabase/migrations/20261216000000_default_visibility_contactos.sql` y lo sujetan los casos 38-40 de la suite pgTAP.
5. **Compartir actividad nace activado** (14-12-2026, `profiles.share_activity` por defecto `true`, migración `20261217000000_share_activity_por_defecto.sql`). Eso decide si se **pregunta**, no si se comparte: cada alta y cada lectura sigue pasando por la pantalla de confirmación y solo entra en el feed con un sí explícito (`shared_to_feed`). Apagado, no se pregunta nunca. Las cuentas que ya existían **no** se tocaron. Lo sujetan los casos 41-42 de la suite pgTAP, que vigilan las dos mitades.
6. **La interfaz solo ofrece dos niveles: Privado y Contactos.** `public` sigue existiendo en el enum, en `private.can_view` y en todas las políticas (y sus pruebas), pero ya no se puede elegir desde la app. Si una fila es `public` (de antes, o escrita desde la base), su control la enseña como tal para no mentir sobre quién la ve; el chip desaparece al elegir otro nivel. El control único es `src/components/toggle-visibilidad.tsx`: no se añaden desplegables ni radios de visibilidad sueltos.
7. Bloquear elimina el contacto. Un bloqueado no ve nada, ni lo público.
8. Cualquier vista o función nueva que lea `user_books`/`reading_sessions` debe usar `security_invoker = true` (o respetar `can_view`). Una vista normal se salta RLS.
9. Feed, estadísticas, contadores, búsqueda y notificaciones: calcularlos con RLS aplicada. El feed **referencia** lecturas, nunca copia contenido.
10. No cachear (SSR, ISR, CDN) respuestas dependientes del usuario. Ojo con el `fetch` cacheado de Next.js.
11. `service_role` jamás en el navegador ni en el repo. Las claves van en `.env.local` (excluido de Git) y en variables de entorno de Vercel.
12. Cada política nueva lleva su prueba pgTAP (casos permitido y denegado). No se hace el feed hasta que la matriz de permisos esté probada.

## 5. Flujo principal de usuario

1. Barra de búsqueda (título, autor o ISBN): buscar y dar de alta son el mismo flujo, no dos pantallas separadas.
2. **Hecho.** `/buscar` mira primero la base propia (`search_works`, o la edición exacta si lo escrito es un ISBN válido); si no hay resultado, consulta el catálogo externo por título (solo Google Books, hasta 8 opciones para elegir); si tampoco hay nada, ofrece el formulario manual con el título ya puesto. Desde el 14-12-2026 **se complementa**: con menos de 3 resultados propios se consulta a Google sin esperar a que lo pidan, y lo de fuera se añade **debajo** de lo propio en vez de sustituirlo (quitando los títulos que ya salen arriba, para no enseñar el mismo libro dos veces). Con 3 o más sigue haciendo falta pulsar "Buscar también en Google Books" (`?externo=1`), para no gastar cuota.
   - Elegir un resultado externo lo guarda en nuestra base (`data_source = 'catalog'`) y lo añade a la biblioteca: `src/lib/busqueda-actions.ts` + `src/lib/catalogo-alta.ts`, que es el único sitio donde se escriben altas de catálogo con `service_role`.
   - No se duplica: antes de insertar se busca la obra por ISBN-13 y, si no lo hay, por `external_identifiers` (proveedor + id del volumen).
   - `/buscar?estado=lo_quiero|pendiente|leido` fija a qué pestaña de la biblioteca va lo que se elija; sin `estado` se va a la ficha para elegir allí. Los botones "+ Añadir" de Biblioteca ya lo pasan.
3. El escaneo de ISBN con cámara (`/libros/por-isbn`) sigue siendo una entrada rápida aparte, con su propio alta por catálogo; no se fusiona con la búsqueda por título.
4. Agrupadas por obra, no por edición (una obra por fila).
5. Ficha del libro: datos, portada, autor.
6. Tres CTA: **Lo quiero** (wishlist), **Pendiente** (comprado sin leer) y **Leído**.
7. Solo con "Leído": valoración (medias estrellas) y reseña, **opcionales**, y selector de visibilidad. **La fecha de fin también es opcional** (14-12-2026): un libro se marca como leído **sin fecha** salvo que se encienda el interruptor "Sé cuándo lo terminé", que entonces propone hoy y no deja ir al futuro. Antes venía puesta a hoy, y mucha gente no recuerda cuándo terminó un libro: una fecha inventada ensucia las estadísticas por año. `finished_on` ya era nullable y Estadísticas ya contaba esas lecturas como "sin fecha". El mismo interruptor está en la ficha, así que la fecha se puede añadir o quitar después; `guardarLectura` solo la toca si la lectura está terminada (si no, el campo ni se pinta y un formulario sin campo no debe borrar nada) y rechaza una fecha anterior a `started_on` antes de que salte el `check` de la base.
8. Desde la biblioteca de un contacto se puede **añadir** un libro a la propia: entra como "lo quiero" por la misma acción que el resto de altas (`actualizarEstado`), así que también pregunta por compartirlo. El botón no sale si ya lo tienes, si es tu propio perfil o si no hay sesión.
9. **Quitar un libro de la biblioteca** (14-12-2026): al final de la ficha, plegado y con confirmación, porque borra también las lecturas de ese libro (valoración, reseña y nota personal) por el `on delete cascade` de `reading_sessions`. La política `user_books_delete` ya existía y solo deja borrar lo propio: no se tocó privacidad.
10. El estado es un ciclo, no un botón único: la ficha muestra el estado actual y permite cambiarlo. Existen también "Leyendo" y "Abandonado". Relectura = nueva `reading_session`.

## 6. Catálogo externo

- Fuentes: Open Library (sin clave) y Google Books (API key). Valorar más adelante fuentes españolas (BNE, base del ISBN) y Wikidata. Revisar licencias.
- **Open Library como reserva en la búsqueda por título: evaluado, no construido.** Su `search.json` encuentra bien los libros españoles (6/6 en la prueba, incluidos contemporáneos) y da ISBN-13 más a menudo que Google, pero agrupa por obra y mezcla los datos de todas sus ediciones: devuelve editorial equivocada (Picador para "Patria", Knopf para "El infinito en un junco") e idiomas como `spa/ita/eng`. Serviría solo para **cobertura** cuando Google no devuelve nada, mostrando título, autor, año y portada, y pidiendo después los datos buenos por ISBN con la consulta que ya existe. Pendiente de decidir si merece la pena.
- **El navegador nunca llama directamente a las APIs externas.** Todo pasa por rutas/servicios del servidor ("catalog service") que normalizan, deduplican y guardan en nuestra base lo que el usuario elige.
- Respetar límites: Open Library pide identificarse con User-Agent y tiene límites bajos por defecto; cachear siempre. Verificar los límites actuales en su documentación.
- Guardar siempre procedencia (proveedor, id externo). Las portadas: guardar `cover_provider` y `cover_url`, **no descargar en masa**.
- Un LLM NO es fuente de datos bibliográficos. Solo en fase 4: leer fotos de portada, normalizar géneros a la lista cerrada, detectar duplicados difíciles. Lo que genere un LLM se marca `data_source = 'llm'` y `verified = false`. Con límite diario por usuario.
- Antes de elegir proveedor principal: prueba con ~200 ISBN reales (50 españoles contemporáneos, 50 clásicos, 50 infantil/juvenil, 50 traducidos) midiendo título, autor, editorial, idioma y portada.
- Búsqueda por título: `buscarPorTituloEnGoogleBooks` en `src/lib/catalogo/google-books.ts`, solo Google Books (no Open Library), varias opciones para elegir. Por ISBN sigue siendo Open Library primero y Google Books de reserva. Todas las consultas van con `country=ES` y cacheadas 24 h.
- Google ordena según dónde esté el servidor: desde Vercel (París) la traducción al inglés sale por delante del original español. Se pide poco margen sobre lo que se enseña y se reordena **después de recortar**, subiendo `language === 'es'`. Pedir muchos más resultados para reordenar fue un error: metía libros sin relación por delante. El reordenado solo arregla los casos en que Google etiqueta bien el idioma; en producción se ha visto que no siempre lo hace. Pendiente de mejorar si molesta en la beta.
- Muchos volúmenes de Google Books **no traen ISBN-13** (comprobado: "La sombra del viento", "Harry Potter y la piedra filosofal"). Se guardan igual: `editions.isbn13` es nullable y la obra queda identificada por `external_identifiers`. No se descarta un resultado por no tener ISBN.
- Las portadas se muestran desde `books.google.com` con la URL guardada (no se descargan, CLAUDE.md §6). Efecto secundario a tener en cuenta: en la pantalla de resultados el navegador del usuario pide esas imágenes a Google.
- **Categorías (lo que la base llama géneros): las pone el catálogo, no el usuario** (14-12-2026). En las altas de catálogo ya no se eligen a mano: se leen de `volumeInfo.categories` de Google y se traducen a la lista cerrada de `genres` con el diccionario de `src/lib/catalogo/categorias.ts`, que es **el único sitio donde vive esa traducción** para que la misma etiqueta dé siempre el mismo resultado. Lo que no está en el diccionario se descarta: mejor sin categoría que mal categorizado. Máximo 3 por obra, ordenadas de más específica a menos (`Fiction / Science Fiction` da "Ciencia ficción", no "Novela"). No es normalización con IA: eso sigue siendo fase 4.
  - **Las materias de Open Library se descartan a propósito.** Medido sobre 15 libros españoles: Google da categoría traducible en 10 y Open Library solo en 2, y en esos 2 **se equivoca** ("Rayuela" como novela negra por sus materias "Fiction, thrillers, suspense"; "La ladrona de libros" como historia e infantil). Mezcla género, tema, idioma y formato sin distinguirlos. Como por ISBN responde Open Library primero, `buscarEnCatalogo` le pide a Google **solo las categorías** (una llamada más, cacheada 24 h).
  - La calidad es la de Google, no la nuestra: sobre las 10 obras del relleno, 9 acertadas y 1 mal ("Los asquerosos", novela para adultos, sale como infantil porque Google la etiqueta "Juvenile Fiction"). Se corrige en Supabase Studio, como `verified` y los `reports`.
  - Una obra que ya estaba en la base no pasa por el alta, así que `completarCategorias` (`src/lib/catalogo-alta.ts`) se la pone al vuelo si no tiene ninguna. Para lo que ya existía hay `scripts/rellenar-categorias.mjs` (ensayo por defecto, `--escribir` para escribir, `--todas` para las que no están en ninguna biblioteca; gasta una llamada a Google por obra). Ejecutado el 14-12-2026 sobre las 10 obras que estaban en bibliotecas; quedan ~406 sin categoría que se rellenarán solas cuando alguien las añada.
  - El único sitio donde se eligen a mano es el alta manual (`/libros/nuevo`) y la ficha de una obra `data_source = 'user'` creada por uno mismo: ahí no hay catálogo al que preguntar.
- Altas manuales (`data_source = 'user'`): nacen con `verified = false` y `search_works` no las devuelve a nadie salvo a quien las creó, hasta que se marquen `verified = true` a mano en Supabase Studio (mismo patrón que los `reports`). Las altas por catálogo (ISBN) no se ocultan aunque también nazcan sin verificar: solo se oculta `data_source = 'user'`. Si crece el volumen, valorar un panel de administración dentro de la app en vez de Supabase Studio.

## 7. Wishlist y enlaces de compra

- Los enlaces se **generan a partir del ISBN** (o búsqueda título+autor si no hay ISBN). El usuario NO pega URLs.
- Lista de tiendas en configuración de código (nombre, plantilla de URL, código de afiliado opcional). Botón "Comprar en…" con varias tiendas y una tienda preferida en el perfil. Incluir librerías independientes.
- Enlaces directos con `rel="sponsored noopener"`. Sin redirecciones propias para contar clics ni ocultar enlaces.
- Fase 1: enlaces sin afiliación. La afiliación (Amazon Afiliados u otras) solo cuando haya tráfico real; exige texto de identificación como afiliado, mención en la política de privacidad y no usar los enlaces en emails. Verificar condiciones vigentes.

## 8. Fases

0. Diseño (hecho en gran parte): modelo, matriz de privacidad, prueba de ISBN, wireframes.
1. **MVP privado (hecho)**: registro y login, perfil básico, búsqueda y alta (texto, ISBN, manual), biblioteca, estados, lecturas, valoración (pública, con visibilidad) y nota personal (siempre privada), reseña con visibilidad, géneros, exportar mis datos, borrar mi cuenta.
2. **Beta cerrada (FASE ACTUAL)**: compartir el link de registro con 10–20 conocidos. Medir retención a 1 semana y 1 mes con los campos que ya da Supabase (`created_at`, `last_sign_in_at` de `auth.users`, `created_at` de `user_books`/`reading_sessions`) — sin tabla de eventos ni panel nuevo.
   - Importar CSV de Goodreads: **aplazado**, no se construye todavía. Antes de hacerlo, preguntar a la gente de la beta si usa Goodreads y si le serviría; solo se retoma si hay demanda real.
3. **Social (hecho)**: perfiles públicos, solicitudes de contacto, ver bibliotecas de contactos, bloqueos, reportes (mínimo viable, sin email, se repasan en Supabase Studio) y feed (altas + lecturas, con opt-in `share_activity`). Comentarios de terceros en reseñas: **aplazado**, sigue sin decidirse. **"Ha cambiado su foto de perfil" como evento del feed: aplazado** (14-12-2026, decisión expresa). Pedía una tabla de eventos de perfil o una vista nueva sobre `profiles` con su matriz pgTAP, y el feed hoy solo referencia altas y lecturas; se retoma si la beta pide más movimiento en Actividad.
4. Estadísticas, escáner de ISBN con cámara, foto con IA, normalización de géneros, reto anual.
5. App móvil (Expo).
6. Crecimiento: recomendaciones, clubes, mensajería solo si la piden.

**Fuera del alcance de la Fase 1:** contactos, feed, comentarios de terceros, mensajería, IA, estadísticas avanzadas, series y relaciones entre obras (tablas futuras, no rompen nada), recomendaciones, app móvil.

## 9. RGPD y datos

Región UE, exportar y borrar datos desde el inicio, política de privacidad, consentimiento separado cuando aplique, no tratar una biblioteca como información inocua (reseñas y listas pueden revelar datos sensibles). Borrar un usuario en `auth.users` elimina perfil, libros y lecturas en cascada.

## 10. Forma de trabajar

- Pasos pequeños y verificables. Tras cada paso: qué has cambiado, cómo probarlo y qué falla.
- Antes de decisiones grandes (esquema, dependencias, estructura), proponer y esperar mi confirmación.
- Explicar cada comando que vayas a ejecutar si no es obvio. No instalar nada global sin avisarme.
- No tocar el diseño de privacidad sin avisar y sin actualizar las pruebas.
- Commits pequeños con mensajes claros. Nunca subir secretos.
- UI en español, frases en minúscula salvo la inicial, accesible (teclado, contraste, etiquetas).
- TypeScript estricto, validación de entradas en el servidor, manejo de errores visible para el usuario.
- Si algo del SQL o de este documento parece incorrecto, dilo en lugar de adaptarte en silencio.

## 11. Decisiones pendientes (no asumir)

- Dominio y registro de marca para "Libralia" (el nombre de interfaz ya está decidido; falta verificarlo legalmente).
- Comentarios: de momento solo la reseña propia de cada lectura; si otros pueden comentar, se decide más adelante (resuelto para la Fase 3: no, por ahora).
- Proveedor principal del catálogo tras la prueba de ISBN.

## 12. Identidad visual (decidida)

- Paleta: degradado melocotón/crema (`from-[#FDEFE2] via-[#FAE0C7] to-[#F6D4AE]`) solo en la bienvenida (login, registro, home sin sesión); el resto de pantallas van en blanco. Acento morado `#5B3FE0` (hover `#4B32C4`), texto principal `#2B2440`.
- Tipografía: Fraunces (serif, `next/font/google`, en `src/lib/fuentes.ts`) solo para el nombre de marca; el resto en la fuente del sistema (Geist).
- **El diseño vive en Figma**: `https://www.figma.com/design/dKmW18HHGHq9MDavqpQmEi/libralia`, una página con diez frames de 390×844 (bienvenida, login, registro, inicio, biblioteca, buscar, ficha, actividad, perfil, biblioteca vacía). Es la fuente de verdad del front; las medidas de abajo salen de ahí. Se lee con el MCP de Figma (`create_session` + `get_design_context`).
- Grises del sistema: borde y separador `#F3F4F6`, texto secundario `#6B7280`, texto de párrafo largo `#555064`, fondo de campo `#FAFAFA`. Lila de acento `#EDE7FB` (fondo) y `#DAD2F8` (contorno de botón secundario).
- Componentes: campos `rounded-xl border-[#F3F4F6] bg-[#FAFAFA] p-[10px]`; botón principal en píldora morada a lo ancho; botón secundario en píldora de contorno `#DAD2F8` con texto morado; listas en **una sola tarjeta** `rounded-2xl border-[#F3F4F6] px-[11px]` con separadores `border-t`, no una tarjeta por fila. Chips (estado, pestaña, visibilidad): `rounded-full`, lila si están activos, contorno gris si no.
- Iconos: SVG de línea inline en `src/components/iconos.tsx`, con la geometría del Figma (juego de Lucide), sin librería de iconos. Heredan `currentColor` porque el mismo icono se pinta activo o apagado.
- Valoración: medias estrellas moradas. `Estrellas` (solo lectura) y `SelectorEstrellas` (editable, `src/components/selector-estrellas.tsx`, radios ocultos accesibles con teclado). El número se enseña como "4,5 / 5".
- Toda la navegación vive en la barra inferior fija (`src/components/barra-inferior.tsx`): **Inicio / Biblioteca / Buscar / Actividad / Perfil**. No hay menú superior (`NavInterna` está borrado).
- Marco único de pantalla: `src/components/pantalla.tsx` (`<Pantalla titulo subtitulo tabs accion cabecera>`), que fija ancho (`max-w-2xl`), espaciado (`px-[22px] pb-28 pt-4`, `gap-[15px]`), título de 31 px, pestañas en píldora y la barra inferior. `EstadoVacio` pone la ilustración, un titular y un botón cuando una lista no tiene nada; `BotonPrincipal` es ese botón.
- Cabecera ilustrada (banda degradada con `ilustracion-home.png`) solo en Inicio, dentro de la tarjeta de saludo. Perfil ya no la lleva: en su lugar va la tarjeta de identidad (monograma, nombre, @usuario, botón "Editar", bio y tres cifras). En las listas la ilustración aparece únicamente en el estado vacío.
- Ficha de libro (`/libros/[id]`): vuelta atrás "‹ Mi biblioteca", portada 88×124, los cinco estados como chips, y un único formulario "Guardar cambios" sobre la **última** lectura (valoración, reseña, nota personal y visibilidad), con la acción `guardarLectura`. Como la base solo deja valorar, reseñar y anotar lecturas terminadas (`reading_sessions_check1`), mientras la lectura sigue abierta o abandonada ese formulario solo ofrece la visibilidad. Las lecturas anteriores quedan listadas debajo. La ficha tiene **un solo** mando de visibilidad a la vez: "Quién ve tu reseña" si ya hay lectura, y "Quién ve que lo quieres o lo tienes pendiente" si el libro sigue en `to_read` (ahí no hay lectura y si no se quedaría sin mando). "Visibilidad del libro" se quitó el 13-12-2026 por repetir la misma idea dos veces en la misma pantalla; `user_books.visibility` toma el valor del perfil al dar de alta y ya no se cambia desde la app (se borró también `actualizarVisibilidadLibro`). Ninguno de los dos lo dibuja el Figma: son controles de privacidad (§4).
- Visibilidad: un único componente, `ToggleVisibilidad` (`src/components/toggle-visibilidad.tsx`), con dos chips (Privado / Contactos) y su icono. Lo usan el perfil, la ficha de libro, la wishlist, el formulario de "Leído" y el de la última lectura. En la ficha guarda al elegir (`autoEnviar`, la acción redirige); dentro de un formulario mayor espera a su botón. `maximo` recorta los niveles para que una lectura nunca sea más pública que su libro (§4.3). Los radios van **sin controlar** (`defaultChecked`, no `checked`): React 19 reinicia el formulario al terminar una acción y un radio controlado volvería al valor que tenía al montarse, deshaciendo lo que el usuario acababa de elegir.
- El formulario de perfil está en `/perfil?editar=1`, no en una ruta propia: `/perfil/[username]` es dinámica y un segmento fijo dejaría sin ficha pública a quien se llamara así.
- Secciones por pestaña: **Biblioteca** → Mis lecturas (`read`/`reading`/`abandoned`) · Pendientes (`to_read`+`owned`) · Quiero (`to_read`+`not_owned`), con `?estado=`. **Perfil** → Mi perfil · Mi cuenta (incluye el email y cerrar sesión) · Contactos · Estadísticas. **Actividad** (antes `/feed`) tiene una sola pestaña por ahora; "Notificaciones" queda aplazado.
- Cada evento de Actividad muestra portada, inicial del contacto, fecha relativa, valoración y reseña (con los spoilers plegados). La tarjeta es `src/components/evento-actividad.tsx` y las consultas y los textos están en `src/lib/actividad.ts`: los comparten `/actividad` y el resumen de Inicio, que la pinta con `compacta` (sin reseña). Las vistas `feed_altas`/`feed_lecturas` **no** llevan portada: se pide aparte a `editions` con el cliente del usuario, solo de los `work_id` que RLS ya ha dejado pasar, para no tocar las vistas ni su matriz de permisos.
- Inicio, con sesión: cabecera de marca, tarjeta de saludo, y luego **Estás leyendo** (2, `reading_status = 'reading'`), **Últimos leídos** (2, de `reading_sessions` terminadas por `finished_on`, no de `user_books`, para que una relectura cuente) y **Lo último de tu círculo** (3 eventos del feed), cada una con su enlace a la pantalla completa; al final, Accesos rápidos. Las dos últimas secciones **no se pintan si están vacías**, para no dejar un titular sobre un hueco; "Estás leyendo" sí se queda, porque su texto vacío es la puerta de entrada de quien acaba de registrarse. No se llama "Seguir leyendo": no hay progreso de lectura (descartado), así que el título prometía algo que la app no hace.
- La **categoría** se enseña como chip gris: en la ficha (todas las de la obra) y en cada fila de la biblioteca (solo la primera, que el diccionario deja como la más específica). En Estadísticas es el primer apartado, "Categorías más leídas", con una nota al pie de cuántos libros se han quedado sin categoría en el catálogo; en Mi perfil, "Mis categorías favoritas". La interfaz dice **categoría** en todas partes aunque la tabla se llame `genres`.
- Biblioteca de un contacto (`/perfil/[username]`): portada, título y autor, **sin el año** —se mira de pasada, no es la ficha—, el estado como chip y un botón "+ Añadir" cuando no lo tienes. Las valoraciones y reseñas siguen debajo de cada libro.
- **Listas: retiradas** (14-12-2026). "Crear una lista para guardar un libro" complicaba la ficha sin aportar nada frente a los estados y la wishlist. Se han borrado `src/app/listas/`, `src/lib/listas-actions.ts`, el formulario "Añadir a lista" de la ficha y el bloque de listas del perfil público (una acción de servidor exportada sigue siendo un endpoint aunque nadie la llame). **Las tablas `lists` y `list_items` y su migración se quedan**: borrarlas es irreversible y no hacen daño vacías. Si se decide tirarlas, hace falta una migración nueva y repasar la matriz pgTAP. Al retirarlas solo había 4 listas, todas de cuentas de prueba.
- Ilustraciones en `public/img/`: `logo-libro.png` e `ilustracion-home.png` (reales, no generadas por nosotros, con fondo transparente) y `ilustracion-acceso.svg`, exportada del Figma para las tres pantallas sin sesión.
- Las tres pantallas sin sesión (home, `/login`, `/registro`) comparten marco, marca e ilustración en `src/components/acceso.tsx`, y las tres ofrecen Continuar con Google, Iniciar sesión y Crear cuenta. Antes la home usaba las imágenes y login/registro un SVG dibujado aparte, así que cambiaban de aspecto al navegar entre ellas. Login y registro llevan el formulario en una tarjeta blanca sobre el degradado, con botón de volver arriba a la izquierda.
- **Nombre de usuario** (14-12-2026), reglas en `src/lib/usuario.ts`, único sitio donde viven porque las comparten el registro, el perfil y `/bienvenida`: minúsculas, números o `_`, de 3 a 30. Las mayúsculas **no son un error**: se pasan a minúscula según se teclea (antes el `pattern` del `<input>` las rechazaba con un mensaje del navegador). El texto de ayuda es "Puedes usar letras, números o «_»", porque el anterior parecía exigir las tres cosas. Si el nombre ya está cogido se dice tal cual ("Ya hay un usuario con ese nombre"), no un error genérico: se comprueba **antes** del alta con el cliente admin, porque si no el fallo salta dentro del trigger que crea el perfil y Supabase solo devuelve "Database error saving new user". Los campos del registro son **controlados** (`useState`) para que un fallo no borre el email y la contraseña.
- **Quien entra con Google elige nombre antes de seguir** (14-12-2026). El trigger le pone `user_` + los diez primeros caracteres de su uuid; esa forma exacta la reconoce `usuarioAutomatico()`, así que no hace falta ninguna marca nueva en la base. `/auth/callback` le manda a `/bienvenida`, e Inicio repite la comprobación por si vuelve sin haber elegido. La invitación pendiente se cumple **allí**, no en el callback, para que su solicitud no llegue firmada con el nombre automático. `/bienvenida` no lleva barra inferior ni botón de volver: es el último paso del registro.
- **Recuperar contraseña** (14-12-2026): `/login` enlaza a `/recuperar`, que pide el email y responde **siempre lo mismo** exista o no la cuenta (no se enumera a nadie). `pedirRecuperacion` (`src/lib/auth-actions.ts`) llama a `resetPasswordForEmail` con `redirectTo = ${origen}/auth/callback` **sin parámetros**: la lista blanca de Supabase no admite comodines y `supabase config push` está prohibido (sobrescribiría el `client_id` de Google en producción). Para saber que ese callback viene de una recuperación y no de un login normal se deja la cookie `libralia_recuperando` (30 min, `src/lib/recuperacion.ts`); el callback la lee, la olvida y manda a `/cuenta/clave`. Si el correo se abre en otro aparato la cookie no está y se aterriza en Inicio con sesión: por eso Perfil → Mi cuenta tiene "Cambiar mi contraseña", que lleva a la misma pantalla y funciona con cualquier sesión. `src/app/cuenta/clave` avisa "Ese enlace ya no vale" si no hay sesión. El correo sale por el remitente compartido de Supabase (poco fiable, cae en spam); la plantilla en español está en `supabase/templates/recovery.html` + `supabase/config.jsonc`, **sin subir**.
- **Invitar a un amigo** (14-12-2026): el enlace es `/i/{usuario}`, no un código opaco — así no hace falta ni columna nueva, ni una función que se salte el RLS de `profiles`, ni su prueba pgTAP. `src/app/i/[username]/route.ts` valida el nombre con la regex de siempre y **no comprueba si existe** (evitar enumeración): con sesión manda la solicitud y va a `/perfil/{usuario}`; sin ella guarda la cookie `libralia_invita` (7 días, httpOnly) y redirige a `/registro?invita={usuario}`, que enseña "@x te ha invitado…". Al terminar el registro o el login, `cumplirInvitacionPendiente()` (`src/lib/invitacion-servidor.ts`) inserta en `contacts` con `requester_id = auth.uid()`: **la solicitud va del recién llegado al dueño del enlace**, que es lo único que permite la política `contacts_insert` sin tocar privacidad. El botón vive en Perfil → Contactos y en Actividad, y en Actividad **desaparece al llegar a 10 contactos aceptados**. El modal (`src/components/invitar-amigo.tsx`) ofrece WhatsApp (`wa.me/?text=`) y copiar, con el enlace siempre a la vista por si falla el portapapeles. Las URL se construyen con el origen real de la petición (`src/lib/origen.ts`), porque no hay dominio todavía.
- Aplicado a toda la app (biblioteca, buscar, alta, estadísticas, contactos, perfil, cuenta, home).
