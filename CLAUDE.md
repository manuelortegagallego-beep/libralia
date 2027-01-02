# CLAUDE.md — Contexto del proyecto

> Nombre: **Libbook** (desde el 20-12-2026; antes "Libralia"). Dominio: **libbook.app**, comprado ese mismo día; `www.libbook.app` redirige al apex con un 308. Registro de marca SIN verificar. Idioma de la interfaz: español (España). Código y comentarios: español o inglés, pero coherente.
>
> **El nombre cambió solo de cara al usuario, y lo demás dice "libralia" a propósito**: el repositorio de GitHub, la carpeta local (`c:\Repositorios\Libralia`), el dominio de Vercel que sigue sirviendo detrás (`libralia-five.vercel.app`), el `project_id` del Supabase local y el fichero de Figma. Renombrarlos rompería rutas absolutas, el remoto de git y la lista blanca de redirección de Auth, y no se ve en ninguna parte. Lo que **sí** cambió entero: los textos, el `<title>`, el manifest de la PWA, el correo de recuperar contraseña, el mensaje de invitación, el nombre del paquete, el User-Agent de Open Library y las tres cookies/claves (`libbook_invita`, `libbook_recuperando`, `libbook_instalar_oculto`).
>
> Dos efectos conocidos del cambio de cookies, aceptados: una invitación pulsada en los 7 días previos pierde su solicitud automática, y el banner de instalar vuelve a salir una vez a quien lo había descartado. El icono de quien ya tenga la PWA instalada **sigue diciendo "Libralia"** hasta que la reinstale: ese nombre se guardó al instalarla y no se puede reescribir desde fuera. Y el asunto y la plantilla del correo de recuperación **hay que copiarlos a mano en el panel de Supabase**, porque `supabase config push` está prohibido (§12, "Recuperar contraseña").

## 1. Qué es

Una biblioteca personal de lecturas, con una capa social ligera. Empieza como web (PWA) para validar la idea; si hay tracción, app móvil (Expo).

Propuesta de valor: registrar un libro en segundos, historial de lecturas útil (incluidas relecturas), **privacidad real** (tú decides qué compartes y con quién), catálogo cuidado para libros en español y sin presión competitiva. No es "un Goodreads más pequeño".

Contexto: proyecto personal de una sola persona, presupuesto mínimo, usuarios en España/UE (RGPD desde el día uno). Todo gratis mientras sea posible.

## 2. Stack (decidido)

- Next.js (App Router) + TypeScript estricto + Tailwind CSS
- Supabase: PostgreSQL, Auth, Storage, Row Level Security. **Región `eu-west-2`, que es Londres (Reino Unido), NO la UE** — ver §9.
- Vercel para el despliegue (el plan Hobby es solo uso no comercial; con ingresos hará falta Pro)
    - **Las funciones corren en Londres (`lhr1`), no en Washington** (28-12-2026, `vercel.json`). **Vercel pone `iad1` (Washington D.C.) por defecto a todo proyecto nuevo**, y ahí se había quedado desde el principio sin que nadie lo mirara. Con la base de datos en Londres (§9), cada pantalla hacía **dos cruces del Atlántico**: España → París (entrada) → **Washington** (la función) → **Londres** (la base) → y todo el camino de vuelta.
    - **Medido con los dos despliegues vivos a la vez**, intercalados, en caliente y desde la misma red, sobre la ficha de un libro: **mediana de 1,277 s en `iad1` contra 0,510 s en `lhr1`**. O sea **2,5× más rápido, 767 ms menos por página**. Comprobación cruzada: contra una ruta estática, el trabajo dinámico de esa ficha son ahora **~117 ms**, que es **físicamente imposible** desde Washington — solo los dos saltos del Atlántico ya son unos 155 ms antes de hacer nada.
    - **Londres y no París ni Fráncfort**, aunque los usuarios estén en España: lo que se repite es **función → base**, varias veces por pantalla, mientras que el salto del usuario a la función se paga **una vez** y además lo absorbe en parte el borde. Poner la función en la misma ciudad que Supabase es lo que minimiza el camino que más veces se recorre.
    - **Está en `vercel.json` y no solo en el panel, a propósito.** Hobby permite **una** región y se elige en Settings → Functions, pero ahí es un ajuste invisible que se pierde si el proyecto se recrea o alguien lo toca, y entonces vuelve a Washington **sin que nadie se entere** — el mismo tipo de ajuste fuera del repositorio que ya mordió con la lista de redirecciones de Supabase (§11). Aquí, al revés que con `supabase/config.jsonc`, **el fichero sí manda sobre el panel**.
    - **El push a GitHub despliega solo, y la rama decide a dónde** (29-12-2026, comprobado al subir la rama `instagram`). Un push a `master` va a **producción**; un push a cualquier otra rama genera un **Preview** con su propia URL y **no toca lo que está sirviendo**. No hace falta `npx vercel --prod` ni entrar en el panel. Este documento no lo decía en ninguna parte, que es justo por lo que hubo que comprobarlo con un push de verdad antes de fiarse.
    - **Es lo que permite construir algo grande sin arriesgar la beta**: rama aparte, preview propio, y producción intacta hasta que se mezcle. Con tres advertencias, las tres medidas:
        - **El preview NO hereda las variables de entorno de producción.** En Vercel cada variable se marca por entorno, y una que solo esté en Production no existe en Preview: la pantalla falla allí y solo allí. Se suben con `npx vercel env add <NOMBRE> preview` **y hay que redesplegar después**: una variable añadida al panel **no entra en un despliegue que ya existe**, igual que la región. Se paga caro porque el síntoma no apunta a la causa — el 30-12-2026, con las tres variables de Instagram visibles en `vercel env ls`, el botón de conectar seguía volviendo con «sin configurar». `npx vercel redeploy <url>` basta, y el alias de la rama se mueve solo.
        - **El preview nace protegido con autenticación.** Eso está bien para mirarlo uno mismo y **lo rompe todo en cuanto tiene que entrar un tercero** —el robot de WhatsApp a leer el Open Graph, Meta volviendo de un OAuth—, porque se encuentra una pantalla de login en vez de la app. Se quita en Settings → Deployment Protection, y conviene volver a ponerla al acabar la prueba.
        - **Y el preview tiene su propia URL**, así que cualquier cosa registrada fuera del repositorio con la dirección de producción —una URL de redirección de OAuth, un webhook— hay que registrarla **también** con la del preview, o la vuelta no llega. Es el mismo tipo de ajuste fuera del repositorio que ya mordió con la lista de redirecciones de Supabase (§11).
    - **Ojo al cambiarla: el ajuste solo se aplica a los despliegues NUEVOS.** Tocarlo en el panel no mueve lo que ya está sirviendo, así que hay que **redesplegar** y comprobarlo con `npx vercel inspect <url>`, que imprime la región de cada función entre corchetes. Sin ese paso parece que no ha funcionado.
- Búsqueda con Postgres (`pg_trgm`). Nada de Redis, colas, microservicios ni motores de búsqueda externos.
- Avisos push: `web-push` (y sus tipos) en el servidor, y la extensión **`pg_net`** en Postgres para que un trigger pueda llamar al endpoint. Ojo: `pg_net` crea **su propio esquema `net`** (`net.http_post`), no se instala en `extensions`. Ver §4.15.
- Más adelante: Resend (email), Sentry, Claude API (fase 4), Expo (fase 5).
- Evitar dependencias nuevas sin motivo claro. Avisar antes de añadir una.

Estructura prevista: la app Next.js en la raíz del repo y `supabase/` (migraciones, tests, seed) en la raíz. Si más adelante hay app móvil, compartir `domain/types/validation` en un paquete, no componentes.

## 3. Fuente de verdad del esquema

El esquema vive en `supabase/migrations/` (varios archivos, el inicial más los añadidos por fases), con sus pruebas en `supabase/tests/privacy.test.sql` (195 casos, permitido y denegado) y géneros en `supabase/seed.sql`. Validado con `supabase db reset` + `supabase test db` si hay Docker local; si no, `supabase db push --remote --yes` y `supabase db query --remote --yes -f supabase/tests/privacy.test.sql` contra Supabase Cloud (hace falta `--yes`, no `--read-only`: la suite abre transacción). Deben seguir en verde siempre.

> **Cuidado al leer el resultado** (15-12-2026): `supabase db query` solo devuelve **la última fila de la última sentencia**, así que una suite con veinte rojos en medio se ve exactamente igual que una entera en verde — la última línea dice `ok 78` y lo demás no se enseña. Para leerla de verdad: `sed -f supabase/tests/resumir.sed supabase/tests/privacy.test.sql > suite.sql` y lanzar ese fichero, que acumula las aserciones en una tabla temporal y acaba con un único `select` de las que fallan. Lleva escrito el número del plan: si cambia, cambiarlo también ahí.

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
2. Una única función, `private.can_view(owner, visibility)`, usada por todas las políticas: dueño > bloqueo en ambos sentidos > público > **seguidores** > nada. **Desde el 01-01-2027 ese tramo es DIRECCIONAL** (`private.me_sigue`, §4.24): antes preguntaba si dos personas eran contactos, que era simétrico. Ninguna política cambió de forma; cambió qué contesta la función.
3. La visibilidad de una lectura nunca es más pública que la de su libro (lo garantizan triggers). Si el libro pasa a ser menos público, las lecturas se ajustan solas.
4. La visibilidad por defecto de los libros, listas y lecturas nuevos sale siempre del perfil (`profiles.default_visibility`), nunca del código de la interfaz. Desde el 13-12-2026 ese valor nace en `contacts`: una biblioteca nueva es visible para los contactos y quien quiera la marca privada. Las filas que ya existían **no** se tocaron. Antes era `private`; el cambio está en `supabase/migrations/20261216000000_default_visibility_contactos.sql` y lo sujetan los casos 38-40 de la suite pgTAP.
5. **El toggle de visibilidad decide también si se comparte** (16-12-2026, `supabase/migrations/20261226000000_compartir_segun_visibilidad.sql`, casos 42 y 83-86). **Privado no entra en el feed; contactos sí**, y no se pregunta nada: la pantalla de "¿quieres compartirlo con tus contactos?" **se ha borrado**, con su ruta `/libros/[id]/compartir`, su helper `compartir-feed.ts` y las ocho llamadas que la invocaban. `profiles.share_activity` sigue mandando por encima (nace activado desde el 14-12-2026, `20261217000000_share_activity_por_defecto.sql`): apagado, las vistas no devuelven nada aunque `shared_to_feed` sea `true`.
    - **Lo escribe un trigger, no la app**: `private.compartir_segun_visibilidad` pone `shared_to_feed = (visibility <> 'private')` en `user_books` y `reading_sessions`. Va en la base porque hay siete caminos de escritura (alta manual, por ISBN, por catálogo, "Me lo apunto", "Lo he leído", el toggle de la ficha, y el recorte en cascada de `user_books_clamp_sessions`) y olvidar uno daría un comportamiento que el usuario no podría explicarse.
    - **El sufijo `zz_` de los dos triggers no es decorativo.** PostgreSQL dispara los BEFORE del mismo evento en **orden alfabético por nombre**, y estos tienen que correr *después* de los que rellenan `visibility` cuando llega nula (`user_books_before_insert`, que toma `profiles.default_visibility`, y `reading_sessions_visibility`, que hereda la del libro y la recorta). Si corrieran antes verían `NULL`, y `NULL <> 'private'` es `NULL`: la fila violaría su propio `not null`.
    - **No se tocaron las filas que ya existían ni las vistas del feed.** Quien dijo "No, gracias" durante la beta sigue sin aparecer: fue su decisión y no se revoca a su espalda. `feed_altas`/`feed_lecturas` siguen exigiendo `shared_to_feed`, siguen siendo `security_invoker` y siguen apoyadas en `can_view`, así que **ninguna política cambió** y la matriz de permisos no se movió: esto decide **difusión**, nunca permiso.
    - **El caso 42 afirmaba lo contrario y se reescribió, no se silenció.** Decía "con el interruptor encendido, un alta sigue naciendo sin compartir", que era exactamente la regla derogada; ahora dice "nace ya compartida", con una nota de qué decía antes. Lo cazó `resumir.sed` (§3): leyendo solo la última línea del CLI habría pasado por verde.
    - De punta a punta lo vigila `smoke16`, reescrito: Alice ve el libro que Bob tiene abierto a contactos y no ve el que guardó en privado, **sin que nadie confirme nada**. `smoke42` comprueba que ya no se pregunta en ningún caso, y `smoke12` que el feed sigue llegando.
    - **Efecto conocido**: lo que se guarda privado y luego se abre a contactos **sí** pasa entonces al feed, porque el trigger salta en cada `update of visibility`. Es coherente con la regla nueva, pero distinto de lo que pasaba antes.
    - **Antes de esto hubo un paso intermedio, el mismo día**: la pantalla seguía existiendo y solo se saltaba cuando lo guardado era privado. Duró unas horas; se quedó corto porque la pregunta seguía apareciendo para todo lo demás, que era justo lo que sobraba.
6. ~~**La interfaz solo ofrece dos niveles: Privado y Contactos.**~~ **DEROGADA el 01-01-2027 (§4.24): la interfaz ofrece los TRES** —Público, Seguidores y Privado— y ya no hay ninguno escondido. Se reescribe, no se silencia; lo que sigue describe lo que regía hasta ese día y lo que NO ha cambiado: el control único sigue siendo `src/components/toggle-visibilidad.tsx` y no se añaden desplegables ni radios sueltos. Lo de entonces: `public` sigue existiendo en el enum, en `private.can_view` y en todas las políticas (y sus pruebas), pero ya no se puede elegir desde la app. Si una fila es `public` (de antes, o escrita desde la base), su control la enseña como tal para no mentir sobre quién la ve; el chip desaparece al elegir otro nivel. El control único es `src/components/toggle-visibilidad.tsx`: no se añaden desplegables ni radios de visibilidad sueltos.
7. **Un bloqueado no ve nada, ni lo público.** Pero **bloquear ya no elimina el contacto** (19-12-2026, `supabase/migrations/20261230000000_bloqueo_no_borra_contacto.sql`, casos 12 y 103-106): el vínculo se queda en pie, tapado, y **al desbloquear se recupera** — salvo que el otro también te haya bloqueado.
    - **Deroga la segunda mitad de esta regla, y la primera sigue intacta.** Lo que protege es `private.can_view`, que mira el bloqueo **antes** que el contacto (§4.2): con un bloqueo vivo devuelve `false` aunque la fila de `contacts` siga ahí. Borrarla era **redundante y encima destructivo**.
    - **El problema que arregla**, visto dos veces en la beta (16 y 19-12-2026): bloquear borraba el vínculo y desbloquear no lo devolvía —no hay a qué volver—, así que quien bloqueaba "para ver cómo iba" se quedaba sin esa persona en ningún sitio: ni en contactos (borrado) ni en bloqueados (deshecho). Las dos veces hubo que mandar otra solicitud y esperar a que la aceptaran.
    - **Se comprobó una por una cada vía que usa `private.are_contacts`**, que es por donde podría colarse algo si el vínculo sobrevive: `can_view` (el bloqueo va delante), `feed_altas`/`feed_lecturas` (son `security_invoker`, así que las filas pasan antes por la RLS de `user_books`/`reading_sessions`, que es `can_view`) y `private.feed_alta_visible`/`feed_lectura_visible` (son `security definer`, la RLS no les aplica, y por eso ya llamaban a `can_view` explícitamente). No hay una cuarta. Lo demuestran los casos **13, 14, 32, 55 y 81**, que ya existían y siguen en verde con el contacto en pie.
    - **La cláusula "a menos que él también te haya bloqueado" no hay que escribirla**: `is_blocked_between` mira los dos sentidos, así que mientras quede un bloqueo de cualquiera de los dos, `can_view` sigue diciendo que no. Lo vigilan los casos 105 y 106.
    - **El caso 12 decía lo contrario y se reescribió, no se silenció**: afirmaba "Bloquear elimina el contacto", que es justo la regla derogada.
    - **Ninguna política cambia**: solo se retira el trigger `blocks_after_insert`. `contacts_insert` sigue impidiendo pedir contacto con un bloqueo de por medio.
    - **En la interfaz hay que filtrar**, y no es cosmético: si no, el bloqueado saldría a la vez en "Contactos bloqueados" y en "Tus contactos", y arriba como **"alguien"**, porque su perfil no se puede leer. `src/app/contactos/page.tsx` pide `mis_bloqueados()` **antes** de montar las listas. El texto de la confirmación al bloquear también cambió: decía "Dejará de ser contacto tuyo", que ya era mentira.
    - **No es retroactivo, y no puede serlo**: los vínculos que ya borró el trigger no se pueden reconstruir, porque no quedó registro de que existieran. Lo vigila `smoke43`.
8. Cualquier vista o función nueva que lea `user_books`/`reading_sessions` debe usar `security_invoker = true` (o respetar `can_view`). Una vista normal se salta RLS.
9. Feed, estadísticas, contadores, búsqueda y notificaciones: calcularlos con RLS aplicada. El feed **referencia** lecturas, nunca copia contenido.
10. No cachear (SSR, ISR, CDN) respuestas dependientes del usuario. Ojo con el `fetch` cacheado de Next.js.
11. `service_role` jamás en el navegador ni en el repo. Las claves van en `.env.local` (excluido de Git) y en variables de entorno de Vercel.
12. Cada política nueva lleva su prueba pgTAP (casos permitido y denegado). No se hace el feed hasta que la matriz de permisos esté probada.
13. **Reacciones al feed** (14-12-2026, `supabase/migrations/20261218000000_reacciones_feed.sql`, casos 43-51). Dos tablas, `reaction_altas` y `reaction_lecturas`, colgadas del evento con `on delete cascade`; PK `(event_id, user_id)`, así que **una reacción por persona y evento**: cambiar de tipo es un update y volver a pulsar el mismo la quita. Tipos: 👍 me gusta, ❤️ me encanta, 📖 yo también lo leí. Solo se puede reaccionar a un evento que de verdad está en tu feed, y lo **vuelve a comprobar la base** en cada escritura con `private.feed_alta_visible` / `private.feed_lectura_visible`, que repiten la condición de las vistas (comparte actividad + `shared_to_feed` + contactos + `can_view`, y nunca lo propio). No basta con que la interfaz enseñe el botón.
    - **Los nombres de quien reacciona se enseñan, decisión expresa del 14-12-2026.** Se advirtió del efecto y se aceptó: reaccionar es un acto público dentro del círculo del autor, así que quien reacciona se enseña a todos los que ven ese evento, que son los contactos del autor y pueden no ser contactos suyos. Por eso `public.reacciones_de_eventos(uuid[], uuid[])` es `security definer`: `profiles_select` solo deja leer el perfil de los contactos propios. Devuelve **solo** `username` y `display_name`, solo de eventos que quien pregunta puede ver o que son suyos, y nunca de alguien con quien hay un bloqueo. Es la única excepción a la RLS de `profiles`, y está escrita y probada en la base, no en el frontend.
    - Quien recibe una reacción no la ve en el feed (el feed solo enseña lo de los demás): la ve en la **ficha de su propio libro**, en "Reacciones de tus contactos". Notificaciones sigue aplazado.
14. **Foto de perfil** (14-12-2026, `supabase/migrations/20261219000000_avatares.sql`, casos 52-56). El bucket `avatars` es **privado**: uno público serviría cualquier foto a quien tuviera la URL, y eso es autorización por secreto, no por RLS. La ruta del objeto es `<uuid del usuario>/<azar>.webp` o `.jpg`, y esa primera carpeta es lo que miran las políticas de `storage.objects`: se escribe solo en la carpeta propia, y se lee según `private.can_view_avatar`, que aplica `private.can_view` sobre el `profile_visibility` del dueño — la misma regla que su perfil, bloqueos incluidos. `profiles.avatar_url` guarda **la ruta, no una URL**: se firma al pintarla (`firmarAvatares`, 1 h, en lote porque el feed tiene muchas caras), y si RLS no deja ver el objeto la firma no sale y queda el monograma. Tope de 300 KB y solo `image/webp` o `image/jpeg`, en el bucket y otra vez en el servidor, que **deduce el formato de los bytes** (`RIFF…WEBP` o `FF D8 FF`) y no se fía del content-type: de ahí salen el content-type con el que se sube y la extensión del objeto. El recorte al cuadrado central y la compresión a 256×256 se hacen en el navegador con un `canvas`, sin librerías: una foto de móvil pesa varios MB y subirla entera por una red mala es tiempo tirado.
    - **JPEG de reserva porque Safari no sabe escribir WebP** (15-12-2026, `supabase/migrations/20261223000000_avatar_jpeg.sql`). Fallo real de la beta: en un iPhone, usando la PWA, no se podía poner foto con **ninguna** imagen, y salía "tu navegador no ha podido convertir esa imagen". No era la imagen ni la PWA: **WebKit no tiene codificador de WebP para `canvas`, en ninguna versión de Safari, ni en el Mac ni en el iPhone**. Y `toBlob` no falla ni devuelve `null` — el estándar dice que, si no sabe el formato pedido, devuelva un PNG —, así que la comprobación del `type` que ya había (§ el párrafo de abajo) era lo único que lo cazaba, y con el bucket admitiendo solo WebP no había salida. Ahora el cliente intenta WebP y, si lo que vuelve no es WebP, lo pide en JPEG. **No se metió un codificador de WebP en WebAssembly**: son cientos de KB de dependencia nueva (§2) para no ganar nada, porque a 256×256 un JPEG pesa 15-30 KB, del mismo orden que el WebP. Antes de dibujar se rellena el lienzo de blanco, porque el JPEG no sabe de transparencia y lo transparente saldría negro. **No toca la autorización**: el bucket sigue privado y las cuatro políticas de `storage.objects` son las mismas, así que la matriz pgTAP (52-56) no cambia; lo único que cambia es qué bytes se admiten dentro. Lo vigila `smoke37`, que parchea `toBlob` para fingir Safari.
    - **Decodificar en dos intentos** (14-12-2026, tras fallos reales al subir). `createImageBitmap` se atraganta con dos cosas corrientes: no sabe de HEIC/HEIF, que es lo que suelta un iPhone cuando la foto llega sin convertir (al elegirla desde Archivos en vez de desde Fotos), y materializa la imagen entera en memoria, así que una foto de muchos megapíxeles puede tumbarlo en un móvil. Si falla se reintenta con un `<img>`, que usa el decodificador del sistema: abre HEIC y gasta menos. Y la imagen ya preparada se le pasa a la acción en un **FormData hecho a mano**, no en un input oculto rellenado con `DataTransfer`: eso último obliga al navegador a dejar escribir `input.files`, que es justo lo que falla en algunos móviles. El error ya no es uno solo para todo: se distingue "no se puede abrir la imagen" (con el consejo del iPhone) de "tu navegador no sabe convertirla a WebP", y se comprueba que `toBlob` ha devuelto WebP de verdad, porque un navegador que no sepa escribirlo devuelve PNG sin avisar y el rechazo llegaría después, desde el servidor, con un mensaje que no ayuda.
    - El monograma (`iniciales` en `src/lib/avatares.ts`) sigue siendo lo que se ve sin foto, y lo comparten perfil, perfil público y tarjetas de Actividad a través de `src/components/avatar.tsx`. En la **tarjeta mínima** de un perfil que no puedes ver no se enseña foto, igual que no se enseña su bio.
    - El evento "ha cambiado su foto" en el feed sigue **aplazado** (ver §8, fase 3).
15. **Notificaciones** (14-12-2026, `supabase/migrations/20261220000000_notificaciones.sql`, casos 57-63). Tabla `notifications` con destinatario, actor, tipo y obra. Como el feed, **no copia contenido** (§4.9): el texto se compone al pintarla leyendo con RLS, así que si hay bloqueo o el otro deja de compartir, no se puede enseñar lo que ya no se ve. **No tiene política de insert**: desde la API nadie puede crear una notificación, solo los triggers y `private.notificar`, que son `security definer`; así nadie puede inundar a nadie. Solo ves las tuyas, ni siquiera quien las provoca ve las que ha provocado. Índices únicos parciales (uno con obra y otro sin, porque dos NULL no chocan en Postgres) para que quitar y volver a poner una reacción actualice la que había en vez de apilar tres. Un bloqueo en cualquier sentido corta el aviso.
    - Avisa de: solicitud de contacto, aceptación, reacción a tu alta, reacción a tu lectura y **"se ha apuntado tu libro"**. Los cuatro primeros salen de triggers sobre `contacts`, `reaction_altas` y `reaction_lecturas`: la notificación nace con el hecho, y así no se olvida en ningún camino ni se escapa una escritura hecha desde SQL.
    - **El aviso de una reacción dice cuál fue** (15-12-2026, `supabase/migrations/20261221000000_notificacion_tipo_reaccion.sql`, casos 64-66). `notifications.reaction_kind` guarda el tipo y la fila se lee "También le gusta «X»" / "También le encanta «X»" / "También ha leído «X»" en vez de "Ha reaccionado a «X»". **La frase no repite el nombre** porque la tarjeta ya lo pinta en negrita encima: se lee "Maripaz · También le encanta «Patria»". Las notificaciones viejas no tienen tipo (`reaction_kind` nulo) y siguen diciendo "Ha reaccionado…", así que no hay que rellenar nada hacia atrás. `private.notificar` se borró y se recreó con un quinto parámetro en vez de añadirlo con `default`, que habría creado una sobrecarga ambigua.
      - **Quitar la reacción retira el aviso**, con dos triggers `after delete`: si no, quedaba un "También le gusta" de algo que ya no le gusta. Solo se borra si no queda **ninguna otra** reacción de esa persona sobre ese libro por la misma vía (alta o lectura), porque el índice único junta las dos en una sola fila. Cambiar de reacción sigue siendo un update: no se apilan avisos.
    - "Apuntado" **no puede ser un trigger**: la fila de `user_books` no dice de dónde salió la idea; eso lo sabe la pantalla, que tenía delante el evento del feed. Lo pide la app (campos ocultos `avisar_fuente`/`avisar_evento` en el botón "Me lo apunto"), pero la autorización sigue en la base: `public.avisar_apuntado` comprueba con `private.feed_alta_visible` / `feed_lectura_visible` que ese evento estaba de verdad en tu feed y, si no, no avisa y no dice por qué.
    - **Cómo se lee la pestaña** (15-12-2026, del Figma). El nombre va **dentro de la frase**, en negrita, no en una línea aparte: "A **Maripaz** también le gusta «Los renglones torcidos»." Por eso `describeNotificacion` devuelve la frase partida en `{antes, nombre, despues}` y es la tarjeta la que pone la negrita. Todas acaban en punto. Las filas van en **dos grupos con titular**, "Interacciones" y "Solicitudes de contacto", y un grupo vacío no pinta ni su titular. La reacción se enseña además como **chapa sobre la cara**, con su icono y su color, para saber de qué va el aviso antes de leerlo. El subtítulo de la pestaña es "Reacciones y solicitudes de tu círculo lector."
    - **Los comentarios también avisan** (15-12-2026): tipos `comment_alta` y `comment_lectura`, dos y no uno para que el índice único no confunda un comentario a tu alta con otro a tu lectura de la misma obra. El texto es **"Ha comentado en «X»"** para los dos destinatarios posibles, porque el aviso le llega al dueño del evento **y** a quien ya había comentado antes: decir "tu lectura" sería mentira para el segundo.
      - **Y llevan al hilo, no al libro** (15-12-2026, `supabase/migrations/20261224000000_notificacion_evento.sql`, casos 75-78). `notifications.alta_id` / `lectura_id` guardan en qué evento se comentó. Hacía falta por el segundo destinatario: al dueño del evento el aviso le servía, porque la ficha de su libro tiene "Comentarios de tus contactos", pero **quien ya había comentado en el evento de un tercero tenía la conversación en el muro de otro**, así que su aviso lo mandaba a su propia ficha, donde no hay nada de eso — y si ni siquiera tenía el libro, a una ficha que no mencionaba el aviso. La tabla nació a propósito sin referencia al evento ("una notificación huérfana apuntando a nada no serviría"); ese motivo se respeta con **`on delete set null`**: borrado el evento, el aviso sigue ahí y solo pierde el enlace. Dos columnas y no una porque el evento es un alta o una lectura y cada una vive en su tabla: sin clave ajena no hay `set null` que valga. Solo lo usan los avisos de comentario — en los de reacción quien recibe es siempre el dueño del evento, y para él la ficha ya es el sitio.
      - La pantalla es `/actividad/[fuente]/[id]`, que pinta ese evento solo con sus reacciones y sus comentarios. **No necesita autorización nueva**: pide el evento a `feed_altas`/`feed_lecturas`, que son `security_invoker`, así que uno que no está en tu feed devuelve cero filas y no se distingue de uno que no existe. Si el evento resulta ser tuyo la vista tampoco lo devuelve (el feed solo enseña lo de los demás), y entonces **redirige a `/libros/<obra>`**, que es donde lo tienes.
      - **Se responde desde el propio aviso**, sin abrir el hilo: `src/components/responder-notificacion.tsx` reusa `CajaComentario`, extraída de `comentarios.tsx` para no duplicarla. Al lado va siempre el enlace a la conversación, porque responder ahí es escribir sin verla. La fila del aviso deja entonces de ser un enlace entero: un `<button>` dentro de un `<a>` es HTML inválido y rompe el teclado, así que el enlace se queda en la parte de arriba y la caja va fuera de él.
      - **El aviso decía "Alguien" y ahora dice quién**, desde la tarjeta de presentación (§4.17). Pasaba cuando quien comentó no era contacto tuyo: el join a `profiles` lo corta `profiles_select`. Solo ocurría **en el evento de otra persona** —para comentar en algo tuyo hay que estar en tu círculo, así que en tus propios libros nunca salió "Alguien"—, pero era incoherente, porque en el hilo su nombre sí se veía (`comentarios_de_eventos` es `security definer`, §4.16): el mismo dato tapado en una pantalla y a la vista en la otra. Y sin su `@usuario` no se podía enlazar el nombre, que es a lo que se va. Las dos cosas se arreglan con la misma llamada.
      - Caso residual que sigue en pie: si quien comentó **deja de ser contacto de quien publicó** o hay un bloqueo, el aviso deja de poder enseñar lo que ya no se ve y su enlace no lleva a nada, porque el evento sale de tu feed. Es lo que se buscaba al no copiar contenido (§4.9).
    - **Y de un mensaje directo** (20-12-2026, tipo `mensaje`, §4.20). Va **sin obra**, porque no habla de ningún libro, y el índice único parcial `notifications_unica_sin_obra` agrupa por `(destinatario, remitente, tipo)`: diez mensajes seguidos de la misma persona dejan **un** aviso, actualizado y vuelto a marcar sin leer. Es lo que se quiere: el aviso dice "te ha escrito", no cuántas veces. **No hizo falta columna nueva para enlazar**: entre dos personas solo hay una conversación, así que se deduce del `actor_id`. Y como siempre, **no copia el texto** (§4.9).
    - **Sin contador de no leídas en la barra inferior**, por ahora: obligaría a una consulta de conteo en todas las pantallas, justo después de quitar viajes por rendimiento. El punto morado de cada aviso ya distingue lo nuevo. Se marcan leídas en bloque al entrar en la pestaña, después de leerlas, para que esa misma visita las siga enseñando resaltadas.
    - **Y suenan en el móvil** (21-12-2026, `supabase/migrations/20261231060000_notificaciones_push.sql`, casos 136-142). Avisos push para **tres cosas y solo tres**: un **mensaje directo**, un **comentario** en un evento tuyo (dos tipos, porque cuelga de un alta o de una lectura) y una **solicitud de contacto**. Lo demás —aceptaciones, reacciones, "se ha apuntado tu libro"— **no suena**: son cosas que uno encuentra cuando abre, no por las que merezca vibrar un bolsillo. El caso 142 lee el código de la función y salta si alguien amplía esa lista sin pensarlo.
      - **Lo dispara un trigger sobre `notifications`, no la app**, por lo mismo que §4.15 cuelga de triggers las propias notificaciones: hay varios caminos de escritura y acordarse en cada uno es acordarse de olvidarse en el siguiente. La notificación nace y el timbre suena con ella. Es `after insert` y no `before`: si la push fallara, el aviso de dentro de la aplicación ya está guardado, que es lo que importa — el timbre es lo accesorio.
      - **SOLO VIAJA EL ID** de la notificación, y el texto se compone en el servidor leyendo la fila otra vez. Es §4.9 llevada hasta el final: en el cuerpo de esa llamada no hay ni un nombre ni un título, y si la fila se borró entre medias no se manda nada. **El aviso dice quién y dónde, nunca qué**: "Maripaz te ha escrito", nunca el mensaje. Una push se lee en la pantalla de bloqueo **sin desbloquear el teléfono**, así que enseñar ahí el contenido sería publicarlo a quien tenga el móvil a la vista. Para leerlo hay que abrir Libbook, donde manda RLS. **Decisión expresa del 21-12-2026**, con la alternativa (enseñar el texto, como WhatsApp) sobre la mesa.
      - **La URL y el secreto viven en el vault de Supabase**, no en la migración, que va a Git (§4.11). Si no están puestos, la función **no hace nada y no falla**: así la migración se puede aplicar antes de configurarlos y un despliegue a medias no tumba el alta de notificaciones.
      - **`push_subscriptions` no tiene políticas de escritura**, igual que `notifications`: se escribe por `guardar_suscripcion_push` y `borrar_suscripcion_push`, `security definer` y **sin parámetro de usuario**, que es el patrón de `mis_bloqueados()` (§12). Al no recibirlo, no hay forma de apuntar un aparato a otra cuenta ni de borrarle los avisos a nadie — y el `endpoint` **no es un secreto**, así que si borrar por endpoint bastara se podría dejar sordo a cualquiera. Guardar es un upsert por `endpoint` porque el navegador renueva sus claves sin cambiar la URL y porque el mismo aparato puede pasar de una cuenta a otra.
      - **Faltaban dos grants, y uno era un fallo de verdad** (`20261231070000`, `20261231080000`). En este proyecto los privilegios de tabla son explícitos uno a uno y **no se heredan**: a `push_subscriptions` le faltaba el suyo, y a **`notifications` le faltaba el `select` para `service_role`**, que es con lo que `/api/push` lee la fila —detrás de un trigger no hay sesión, así que no hay `auth.uid()` con el que aplicar RLS—. Sin él la lectura devolvía 403, el endpoint contestaba "sin fila" y **no sonaba nada, en silencio y sin error en ninguna parte**. Lo cazó `smoke57`. Ninguna política cambia: son privilegios de tabla, no autorización de filas.
      - **Un 404 o un 410 borran la suscripción; un fallo de red NO.** Esos dos códigos significan "este navegador ya no existe" o "retiró el permiso", y guardarla solo haría fallar todos los envíos siguientes. Cualquier otro fallo la deja en pie: si un corte de red bastara, un rato sin cobertura dejaría sordo a alguien para siempre y sin avisar. `last_ok_at` se pone **solo a las que entregaron**, que es justo para lo contrario: saber cuál lleva tiempo callada.
      - **Es por navegador, no por cuenta**, y el texto lo dice: el móvil y el portátil son dos suscripciones distintas. **El permiso se pide dentro del gesto de pulsar el botón**, nunca al cargar la pantalla: pedirlo de golpe es lo que hace que la gente diga que no sin leer, y **un "no" no se puede deshacer desde la web** —hay que ir a los ajustes del navegador—, así que ese estado tiene su propio texto y **no ofrece botón**: uno que no hiciera nada parecería que la app está rota.
      - **En iPhone solo llegan con la PWA instalada** (iOS 16.4+), sin excepción y sin API alternativa. Por eso el interruptor va en Mi cuenta **debajo** de "Instalar", que es el paso que hay que dar antes. Lo de que Apple las retirase en la UE con iOS 17.4 **se comprobó y es falso**: dio marcha atrás antes de publicarlo.
      - **El service worker gana su segunda misión** y **sigue sin cachear nada** (§12, §4.10): su manejador de `fetch` continúa vacío. Las push eran, desde que se escribió, el único sitio donde podrían vivir.
      - **Dependencias nuevas, avisadas (§2)**: `web-push` (+ sus tipos) para cifrar y firmar, y la extensión **`pg_net`** para que el trigger pueda llamar al endpoint. Ojo: `pg_net` **crea su propio esquema `net`**, no se instala en `extensions`, así que la llamada es `net.http_post`.
      - **Sin contador en la barra inferior**, por lo mismo de siempre. Y sin push de prueba desde la app: para probar hay un aparato de verdad o no hay nada.
      - Lo vigila `smoke57`, y conviene saber **qué no prueba**: que suene un teléfono. Hace falta un servicio push real, y **tampoco se puede fingir uno en local porque `web-push` exige `https`** (un servidor en claro da `EPROTO`). Quedan fuera por eso el cifrado de la carga y la firma VAPID, que son de la librería. Sí prueba la puerta del endpoint, que un id inexistente no revienta, que el mensaje crea su aviso, que sin aparatos no se manda nada, que **un aparato ilocalizable no se borra**, y los dos estados de la pantalla. El permiso concedido se **finge** con `addInitScript`, igual que `smoke37` se hace pasar por Safari: Chromium bajo automatización deja `Notification.permission` en `denied` y **no hay forma de concederlo** —se probaron `grantPermissions` por origen, `permissions` en el contexto y sin nada, y las tres dan `denied`—.

16. **Comentarios en Actividad** (15-12-2026, `supabase/migrations/20261222000000_comentarios_feed.sql`, casos 67-74). Dos tablas, `comment_altas` y `comment_lecturas`, colgadas del evento con `on delete cascade`, como las reacciones. Varios por persona y evento, así que la clave es un id propio. **240 caracteres como tope, y el `check` está en la base**: la validación del formulario no es autorización (§10).
    - **Quién lee: quien ve el evento ve todos sus comentarios**, aunque quien los escribió no sea contacto suyo. Decisión expresa, la misma que ya regía los nombres de quien reacciona (§4.13): comentar es un acto público dentro del círculo del autor del evento. Por eso `public.comentarios_de_eventos(uuid[], uuid[])` es `security definer`, y está acotada igual: solo eventos que quien pregunta ve o que son suyos, solo `username` y `display_name` del autor, y nunca con un bloqueo de por medio.
    - **Quién escribe**: solo sobre un evento que de verdad está en tu feed, y lo vuelve a comprobar la base con `private.feed_alta_visible` / `feed_lectura_visible`. El dueño del evento también puede comentar el suyo, para responder.
    - **Sin moderación, decisión expresa**: no hay reportes de comentarios. El autor borra los suyos y el dueño del evento borra cualquiera del suyo, que es su muro (`private.alta_propia` / `lectura_propia` en la política de delete). Para lo demás están el bloqueo y la vida real.
    - **Sin editar**: no hay política de update. Se borra y se vuelve a escribir, así lo que leyó otro no cambia a su espalda.
    - **Casilla "Contiene spoiler"**, plegada al pintarla igual que una reseña con spoilers.
    - Se exportan en "exportar mis datos" y se van con la cuenta por el `on delete cascade` de `author_id` (§9).
    - **Se responde a un comentario, y un solo nivel** (20-12-2026, `supabase/migrations/20261231000000_respuestas_comentarios.sql`, casos 107-110). `parent_id` en las dos tablas, con `on delete cascade`: borrar un comentario se lleva sus respuestas, porque una respuesta sin su pregunta no se puede leer.
      - **NO hizo falta ningún permiso nuevo, y conviene entender por qué.** Se fue a mirar si "contestar a un desconocido" exigía abrir algo y resultó que **ya estaba permitido desde el 15-12-2026**: `comment_altas_insert` solo exige `author_id = auth.uid()` y que el evento esté en tu feed, y **nunca mira quién escribió los comentarios anteriores**. Es la regla de arriba escrita en su momento: comentar es público dentro del círculo del autor **del evento**, no del círculo de cada comentarista. Una respuesta es un comentario más sobre el mismo evento. **Ninguna política cambia y la matriz de permisos no se mueve.**
      - **El límite de un nivel lo sujeta la base**, no el formulario (§10): un trigger `before insert` rechaza colgar una respuesta de otra respuesta. A 390 px un hilo anidado se queda sin ancho al tercer nivel. En la interfaz, responder a una respuesta abre la caja **del padre** con el nombre ya citado con `@`, así que nunca se pasa de un nivel y no hay que explicarle la regla a nadie.
      - **Y el padre tiene que ser del mismo evento**, que es la mitad que sí roza la privacidad: sin comprobarlo se podría colgar una respuesta de un comentario de **otro** evento y colarla en una conversación que su autor no eligió. El mismo trigger lo rechaza.
      - **Una respuesta cuyo padre no ha llegado no se pinta**, y eso se resuelve en `src/lib/comentarios.ts`, no en SQL. `comentarios_de_eventos` filtra por bloqueo desde el 15-12, así que si tienes bloqueado al autor de un comentario ese comentario no llega — pero sus respuestas, de gente que no has bloqueado, sí. **No es autorización**: lo que el bloqueo tiene que tapar ya lo tapa la base; esto es solo no enseñar una respuesta a algo que no se ve.
      - `comentarios_de_eventos` se **borró y se recreó** para devolver `parent_id`: cambia el tipo de retorno y `create or replace` no lo admite. Mismo cuidado que con `private.notificar` el 15-12.
      - **Efecto deliberado del `cascade`**: el autor de un comentario puede así retirar, indirectamente, las respuestas que le hayan dejado — por la vía normal no podría, porque la política de delete solo le deja borrar lo suyo, pero el `cascade` corre por debajo de RLS. Se acepta porque la alternativa es peor: o quedan respuestas sin pregunta, o hay que inventar una lápida ("comentario borrado") que el resto de la app no tiene. Quien abre una conversación puede cerrarla; lo que no puede es borrar una respuesta y dejar la suya.
      - **Los avisos no se tocaron**: el trigger ya avisaba al dueño del evento **y a todos los que habían comentado antes**, así que responder a alguien ya le avisaba. Lo vigila `smoke54`.

17. **Tarjeta de presentación de un perfil** (15-12-2026, `supabase/migrations/20261225000000_tarjeta_de_perfil.sql`, casos 79-82). `public.tarjetas_de_perfil(uuid[])` devuelve `username`, `display_name`, `bio` y la **ruta** del avatar de quien sea, salvo con un bloqueo de por medio y salvo sin sesión. Es la tercera excepción acotada a la RLS de `profiles`, con el mismo patrón y los mismos límites que `reacciones_de_eventos` (§4.13) y `comentarios_de_eventos` (§4.16): `security definer`, escrita y probada en la base, nunca una excepción en el frontend.
    - **Por qué.** Los nombres enlazan a un perfil desde media app, y el de quien no es contacto tuyo llevaba a una pantalla casi vacía: sin bio no hay con qué decidir si le mandas la solicitud, que es justo a lo que se va. En notificaciones era peor: sin su `@usuario` el nombre no se podía ni enlazar, y el aviso decía "Alguien".
    - **Qué NO devuelve**: email, `profile_visibility`, `default_visibility`, `share_activity`, ni nada de su biblioteca. Su biblioteca, sus lecturas y sus listas siguen tapadas exactamente igual que antes; lo único que cambia es que ahora se le puede poner cara y una línea de presentación.
    - **Por id y en lote** porque la lista de notificaciones solo tiene el `actor_id` (el join a `profiles` es lo que RLS corta) y una consulta por fila sería N+1 en la pantalla con más filas. El caso 80 vigila que la política de `profiles` **no** se ha aflojado para conseguir esto: por la vía normal se sigue sin poder leer ese perfil.
    - **La foto sigue sin verse, decisión expresa.** La función devuelve la ruta, pero pintarla exige firmarla, y la firma la decide `private.can_view_avatar`, que aplica `can_view` sobre el `profile_visibility` del dueño (§4.14). A un desconocido se le enseña el monograma. Enseñar la foto obligaría a tocar las políticas de `storage.objects` y rehacer los casos 52-56, y eso cambia lo que ve todo el mundo en producción: se dejó fuera para que esta migración fuese puramente aditiva. La columna se devuelve igualmente para no cambiar la firma el día que se decida.

18. **El alta de un libro que entra ya leído no se publica** (18-12-2026, `supabase/migrations/20261228000000_alta_redundante.sql`, casos 93-97). Visto en la beta: añadir un libro como "leído" sacaba a los contactos **dos tarjetas seguidas de la misma obra**, con 0,3 s de diferencia — `user_books` a las `12:02:17.315` ("Añadió a su biblioteca") y `reading_sessions` a las `12:02:17.605` ("Terminó de leer"). Es un solo hecho escrito en dos tablas, y el feed tiene una vista por tabla. De los dos sobra el alta: la lectura cuenta lo mismo y además lleva la valoración y la reseña.
    - **`user_books.alta_redundante`** se fija **al insertar** (`reading_status = 'read'`) y es **inmutable**: el trigger la repone en cualquier update, así que no se puede encender ni apagar a mano. La regla de §4.5 pasa a ser `shared_to_feed = (visibility <> 'private') and not alta_redundante`, en `private.compartir_alta`. `private.compartir_segun_visibilidad` se queda igual para `reading_sessions`: se separan porque esa tabla no tiene ninguna de las dos columnas.
    - **Por qué no se filtra en la vista**, que era lo más corto: sería **retroactivo**. Un alta de hace meses que la gente ya vio, y sobre la que reaccionó y comentó, desaparecería el día que su dueño leyera el libro; esas reacciones y comentarios quedarían colgando de un evento invisible y `private.feed_alta_visible` dejaría de autorizar escrituras sobre él.
    - **Por qué una marca y no apagar `shared_to_feed` desde la app o desde otro trigger.** Esa columna tiene **un solo dueño** y así tiene que seguir (§4.5). El trigger de compartir salta en **cada** `update of visibility`, así que cualquier otro que la apagara por su cuenta vería su trabajo deshecho al siguiente toque del toggle de la ficha: la tarjeta duplicada **reaparecería** por haber cambiado quién lo ve. Lo vigila el **caso 95**, que es el que de verdad importa.
    - **La app aporta el dato, no la decisión**: `obtenerOCrearUserBook` crea la fila ya en `read` cuando va a registrar una lectura terminada (antes nacía `to_read` y pasaba a `read` por `sync_book_status`, que es un update y llega tarde). Escribe el **estado del libro**, que es dato suyo de siempre; la difusión la sigue decidiendo la base.
    - **No es retroactivo y no toca lo existente**: la columna nace `false` para todas las filas, y un libro añadido como pendiente que se lee después sigue publicando sus **dos** eventos, porque son dos hechos en dos momentos (caso 96). Las altas de "Lo quiero" y "Pendiente" se publican como siempre.
    - **Ninguna política, vista ni función de autorización cambia**: esto decide **difusión**, nunca permiso, igual que §4.5. Dos casos de la suite tuvieron que cambiar su fixture de `read` a `to_read` —el del feed y el 83— porque nacían leídos y pasaban a probar la regla nueva en vez de la suya; está anotado en el propio fichero, no silenciado.
    - De punta a punta lo vigila `smoke49`: el libro que entra leído saca **una** tarjeta y el que entra pendiente y se lee después saca **dos**.
    - **Queda un resto conocido**: el texto del evento de alta se compone al pintarlo con el estado **actual** del libro, así que el alta de un libro que entró pendiente y luego se leyó dice "Añadió a su biblioteca (ya leído)". No miente sobre quién lo ve, pero sí sobre cuándo. Arreglarlo pide guardar el estado con el que nació el alta: otra columna y otra migración.

19. **Libros de la semana** (18-12-2026, `supabase/migrations/20261229000000_libros_de_la_semana.sql`, casos 98-102). `public.libros_de_la_semana()` devuelve las **5 obras que más gente terminó la semana natural anterior**, con su recuento. Es lo primero de Libbook que no habla de ti ni de tu círculo, y el **sexto** caso del patrón de §4.13, §4.16, §4.17 y las dos de §12: `security definer`, escrita y probada en la base, nunca una excepción en el frontend.
    - **No se puede hacer con el cliente del usuario**, y por eso existe: RLS solo le deja ver lo suyo y lo de sus contactos visibles, así que un `count` suyo contaría tres de quince y el número sería mentira. Contar de verdad exige saltarse RLS, y saltársela solo se hace dentro de una función acotada.
    - **Sin parámetros**, como `mis_bloqueados()` / `mis_reportes()`. Es la defensa principal: **no se puede preguntar "¿cuántos han leído ESTE libro?"** ni sondear a una persona. Salen cinco obras y su número, y ya.
    - **Qué cuenta**: solo lecturas **terminadas**, y **por `created_at`, no por `finished_on`** — la fecha de fin es opcional desde el 14-12-2026 (§5.7) y la mayoría de las lecturas no la tienen, así que ordenar por ella dejaría fuera casi todo; `created_at` es cuándo se registró la lectura, que es lo que significa "esta semana". Una persona cuenta **una vez por obra** (`count(distinct user_id)`): una relectura es otra fila y no debe inflar el número.
    - **Lo privado no cuenta, decisión expresa.** Quien puso su biblioteca en privado no alimenta un número público, aunque sea anónimo. Es la misma vara que el feed (§4.5): `visibility <> 'private'`, aplicada sobre la lectura.
    - **Qué NO devuelve**: ni un id de usuario, ni un nombre, ni una reseña. Solo `work_id` y un entero. El título, la portada y el autor los pide la app a `works`/`editions`/`work_contributors`, que son catálogo y los lee cualquiera (`works_select` y `editions_select` son `using (true)`). Así la excepción a RLS se queda en lo mínimo: **el recuento, y nada más**. **Ninguna política cambia**: esto es un recuento, nunca un permiso.
    - **Un bloqueo no la filtra**, al revés que en §4.13/§4.16/§4.17 y por el mismo motivo que en §12 (bloqueados y reportados): si el número cambiara según quién mira, comparar dos pantallas diría quién ha bloqueado a quién. Y aquí nadie "ve" a nadie: no sale ni un nombre.
    - **La semana es natural y cerrada**: de lunes a domingo en hora de Madrid, y se enseña desde el lunes siguiente. Durante toda la semana en curso se ve la anterior, así el número no se mueve mientras lo miras. **Efecto conocido y aceptado**: la primera semana devuelve cero filas y la sección no se pinta.
    - **Aviso dado y decisión tomada**: con 10-20 personas en la beta, un "top 5" sale con recuentos de 1 o 2 — un ranking de unos. Se propuso quitar la ventana ("Lo más leído en Libbook") hasta que haya volumen y **se decidió mantener la semana tal cual**. **El 02-01-2027 se decidió lo contrario sobre el NÚMERO, no sobre la ventana (§4.25): el recuento deja de enseñarse y las obras pasan de 5 a 10.** La función no cambió —salvo el parámetro del límite—; cambió la pantalla. Cambiar la ventana más adelante sigue siendo tocar el `where` de la función y el titular, nada más.

20. **Mensajes directos** (20-12-2026, `supabase/migrations/20261231010000_mensajes_directos.sql`, casos 111-124). **Desde el 01-01-2027 exigen seguimiento MUTUO** (`private.nos_seguimos`, §4.24) en vez de contacto aceptado, que es lo que mantiene en pie las dos razones de abajo. Las cuatro reglas de comportamiento siguen intactas. Dos tablas, `conversations` y `messages`. Hasta hoy, dos personas que se habían encontrado en Libbook no tenían forma de hablarse dentro de la app: los comentarios cuelgan de un evento y se leen en el círculo entero de su autor.
    - **Solo entre contactos aceptados, decisión expresa, y por dos motivos.** El primero: **no hace falta ninguna excepción a la RLS de `profiles`**. Habría sido la séptima función `security definer` acotada del patrón de §4.13, §4.16, §4.17, §4.19 y §12; así no hay ninguna, porque `profiles_select` ya deja leer el perfil de un contacto. El segundo: **no hay moderación** (§4.16, a propósito), y abrir los mensajes a desconocidos sin una vía de reporte sería el camino corto para molestar a alguien.
    - **Esto SÍ copia contenido, y va dicho en voz alta.** El feed y las notificaciones no lo hacen nunca (§4.9): referencian, y el texto se compone al pintarlo, de modo que un bloqueo o un cambio de visibilidad dejan de enseñar lo que ya no se ve. Un mensaje no puede funcionar así, porque **el mensaje es el contenido**. Rompe esa simetría a la fuerza y **no es precedente para nada más**.
    - **Las cuatro reglas de comportamiento:**
      - **Dejar de ser contactos NO borra el historial.** Se sigue leyendo, pero no se puede escribir, y la pantalla lo dice. Son dos helpers y no uno (`private.conversacion_mia` para leer, `private.puedo_escribir_conversacion` para escribir), y es justo esa diferencia la que lo consigue. Borrarlo sería el mismo error destructivo que corrigió §4.7 el 19-12-2026.
      - **Un bloqueo tapa la conversación en los dos lados, y desbloquear la devuelve.** Exactamente el patrón de §4.7: tapado, no borrado. Y mira los dos sentidos (`is_blocked_between`), así que mientras quede un bloqueo de cualquiera de los dos sigue sin verse.
      - **No se edita, se borra.** **No hay política de update sobre `messages`**, igual que no la hay sobre los comentarios: así lo que leyó el otro no cambia a su espalda.
      - **Cada uno borra lo suyo.** Aquí no hay "dueño del muro" que modere, como sí lo hay en un evento: una conversación es de los dos.
    - **Marcar leído va por función, no por política de update**, y no es un capricho: con una política, el `with check` tendría que impedir que el destinatario tocara `body`, y **eso no se puede expresar en RLS** — una política decide qué **filas**, no qué **columnas**. `public.marcar_conversacion_leida(uuid)` es `security definer` y escribe una sola columna. Solo marca los mensajes **ajenos**: los propios nacen sin leer y así se quedan, que es lo que deja al remitente saber si los han visto.
    - **El par va ordenado** (`check (user_a < user_b)` + `unique`): una sola conversación por pareja, que se busca con una igualdad y no con un `or` en los dos sentidos, y dos pestañas abiertas no crean dos.
    - **Los nombres salen de `tarjetas_de_perfil` (§4.17), no de `profiles`**, y esto es consecuencia directa de la primera regla: en cuanto dejáis de ser contactos, `profiles_select` ya no deja leer su perfil, y la bandeja enseñaría **"alguien"** justo en la conversación que sigue abierta. Esa función ya existía, ya está acotada y ya devuelve nombre y ruta del avatar de cualquiera salvo con un bloqueo de por medio. Para resolver `@usuario → id` se usa `find_user_by_username`, que vale por lo mismo. **Ninguna función nueva.**
    - **La foto sí se ve, porque es la de un contacto**: `can_view_avatar` la firma (§4.14). La de un ex-contacto no, y queda el monograma — coherente con §4.17 y sin tocar nada.
    - **RGPD (§9)**: los `on delete cascade` sobre `profiles` se llevan conversaciones y mensajes al borrar la cuenta, y en "exportar mis datos" van **los que escribió esa persona**; los que le escribieron a él son de quien los escribió.
    - **Sin tiempo real, decisión expresa.** Se recarga al entrar y al enviar. Realtime de Supabase no sería dependencia nueva (§2), pero sí una suscripción por pantalla con su reconexión y su manejo de errores, para una beta de 10-20 personas. Se retoma si hace falta.
    - **Sin contador en la barra inferior**, por lo mismo que en §4.15: obligaría a una consulta de conteo en todas las pantallas. El punto morado de la bandeja y el aviso en Notificaciones ya distinguen lo nuevo.
    - **Ninguna política existente cambia**: no se tocaron `profiles`, `contacts`, `blocks`, `user_books`, `reading_sessions` ni las vistas del feed. Son dos tablas nuevas apoyadas en los helpers que ya había. Lo vigila `smoke53`.

## 4.21 Instagram: entrar y traerse las reseñas que ya escribiste (30-12-2026)

Rama `instagram`, en preview, **sin tocar producción**. Dos cosas que comparten
camino: **entrar en Libbook con Instagram** y **vincular la cuenta** para
importar las publicaciones. Migración `20270105000000_instagram.sql`
(`profiles.instagram_username/_user_id/_verified_at`, `instagram_connections`,
`instagram_posts`). **Ninguna política existente cambia.**

- **DE QUIÉN ES EL TOKEN LO DICE `/me/assigned_instagram_accounts`, y esto hay
  que leerlo antes de tocar nada**, porque aquí ya nos equivocamos una vez el
  mismo día. El inicio de sesión unificado de Meta devuelve un token que, a
  primera vista, no dice a qué cuenta de Instagram pertenece: se probaron
  diecisiete vías —`/me` (devuelve `{}`), `/me/accounts` (vacío sin Página de
  Facebook), `/me/assigned_pages`, `/me/assigned_business_asset_groups`,
  `/me/businesses` (#100), los tres edges del portafolio (#200), tres formas
  de `graph.instagram.com` (#190), `api.instagram.com` ("Invalid platform
  app") y `granular_scopes`, que ni siquiera trae `target_ids`— y de ahí se
  concluyó que **no se podía**. Sobre esa conclusión se construyó un rodeo
  entero: pedirle el `@usuario` a la persona, resolverlo con
  `business_discovery` usando el token de `@libbook_app`, y comprobar después
  con `puedeLeerCuenta` que su token alcanzaba esa cuenta.
    - **ERA FALSO, y lo destapó el usuario con documentación en la mano.** A
      la lista le faltaba ese edge. Medido sobre las dos cuentas reales: el
      token de `@libbook_app` devuelve `17841462440296268/libbook_app` y el de
      `@lolodecordoba` devuelve `17841400678890162/lolodecordoba`. **Sin un
      solo permiso más.**
    - **La lección, que vale para la próxima y es la parte importante**: "no lo
      he encontrado" no es "no existe". Se probaron endpoints a ojo en vez de
      leer el índice de edges del nodo User en la referencia de Meta, donde
      `assigned_instagram_accounts` figura. **Antes de construir un rodeo para
      sortear una limitación de un proveedor, hay que leer su referencia
      completa, no ir probando por tanteo.** Un rodeo cuesta código, superficie
      y permisos; comprobar la lista cuesta cinco minutos.
    - **Y el error de razonamiento que lo permitió**: `/me/accounts` salía
      vacío por no haber Página de Facebook, y de ahí se dedujo que la cuenta
      "no era alcanzable" por ninguna vía. Son cosas distintas: que una cuenta
      Creator no tenga Página no la saca del inicio de sesión unificado.
    - **El rodeo se borró entero** —`resolverCuentaPorUsuario`,
      `puedeLeerCuenta`, el campo del `@usuario` en las dos pantallas, la
      cookie `libbook_ig_usuario` y `normalizarUsuarioInstagram`—, y con él se
      fue algo que no se había visto venir: **el token de `@libbook_app` dejó
      de intervenir en conectar a nadie**. Antes, si ese token caducaba, nadie
      podía conectar su cuenta. **Es además más seguro**: no hay ningún dato
      escrito por el usuario del que fiarse, así que no hay nada que comprobar
      ni nada que falsificar.
    - **Resto conocido, deliberado**: si alguien comparte **varias** cuentas se
      coge la primera, y la pantalla lo dice con la salida a la vista
      ("desconecta y vuelve a conectar marcando solo esa"). Un selector
      obligaría a guardar el token entre dos peticiones para un caso que casi
      nadie tiene. Cero cuentas no cae al campo manual **a propósito**: sin
      asignación tampoco se podrían leer sus publicaciones, así que el
      formulario aceptaría un nombre y luego no funcionaría.

- **EL PRODUCTO SE LLAMA «UNIFIED LOGIN», NO «INSTAGRAM LOGIN», y esta ficha lo decía mal** (corregido el 02-01-2027 leyendo el overview de la plataforma de Instagram). No es una pedantería: «Instagram API with Instagram Login» es **otro producto**, el de al lado, con otro endpoint de autorización (`instagram.com/oauth/authorize`), otro App ID, otro token y otro host (`graph.instagram.com`). Lo que usamos —`facebook.com/dialog/oauth` con `config_id` y `override_default_response_type`— es **Instagram API with *Unified* Login**, que su overview marca como «recomendado para integraciones nuevas». Confundirlos lleva a buscar soluciones en la documentación equivocada.

- **EN ANDROID CON LA APP DE META INSTALADA, EL LOGIN SE VA A LA APP Y NO VUELVE** (02-01-2027, medido). Pulsar «Continuar con Instagram» desde Chrome abre la app de Meta Business Suite y ahí se queda; volver a Chrome a mano deja la pantalla en `/login` y repetir el gesto repite el ciclo. En un portátil sin esa app, funciona.
    - **La causa es el HOST, no los parámetros**: nuestra URL no se queda en `facebook.com`. Meta redirige a **`business.facebook.com/business/loginpage/`** (medido con un User-Agent de Android: `…&login_options[0]=FB&login_options[1]=IG&is_ig_oidc_with_redirect=1`), y ese dominio lo reclama la app como App Link verificado. **Android entrega la URL a la app antes de que Chrome cargue nada**, o sea antes de que la petición llegue a Meta.
    - **POR ESO NINGÚN PARÁMETRO LO ARREGLA, y queda escrito para no volver a intentarlo.** Se leyó la referencia entera —Facebook Login, Login for Business, `manual-flow`, el checklist de seguridad y la plataforma de Instagram— y el app-switch **solo está documentado para SDK NATIVOS** (Android SSO, Fast App Switch de iOS), donde además hay un `appSwitch: .disabled` que aquí no existe. Para web móvil no lo documentan en ninguna parte. `display` no tiene ningún valor con ese efecto: en la referencia del diálogo de login **ni siquiera figura en la lista de parámetros**.
    - **Lo que se ha hecho es lo único gratis**: añadir `#weblink` al final de la URL. **No está documentado por Meta**, es un apaño de terceros, y se prueba porque el fragmento no viaja al servidor y por tanto no puede romper nada. Si no sirve, se quita.
    - **La salida documentada es CAMBIAR DE ENDPOINT**, y tiene precio. `https://www.instagram.com/oauth/authorize` (Business Login for Instagram) no pasa por `facebook.com` en ningún momento — **comprobado el 02-01-2027**: con nuestro mismo `client_id` devuelve 200 y lleva a `instagram.com/accounts/login/`, con el `redirect_uri` intacto. De paso **mataría el rodeo de `/me/assigned_instagram_accounts`**, porque el canje del código ya devuelve `user_id` en su propio JSON. Pero es **otro producto**: otro App ID (el «Instagram App ID», no el de Meta), otro secreto, scope `instagram_business_basic` en vez de `instagram_basic`, host `graph.instagram.com`, y **otro App Review** — el mismo muro que ya cerró la vía del webhook.
    - **Y no está comprobado que ese endpoint se libre**: si está instalada la app de **Instagram**, podría secuestrar igualmente el salto final. La diferencia, que es la razón de intentarlo, es que la app de Instagram sí está pensada para devolver al navegador tras autorizar.
    - **A quién afecta de verdad, que decide cuánto correr**: Meta Business Suite es una app de gestores de páginas, así que esto muerde sobre todo a quien desarrolla. Queda por medir si la app de Facebook normal hace lo mismo.

- **El login NO es un proveedor de Supabase, y no puede serlo.** El plan lo
  preveía como `custom:instagram` y así quedó escrito unas horas en
  `botones-acceso.tsx`. Un proveedor OAuth propio necesita un **UserInfo URL
  que devuelva un identificador**, y con este flujo `/me` devuelve `{}`. La
  sesión la abre **nuestro propio callback** (`src/lib/instagram/sesion.ts`).
    - **La identidad es el `ig_user_id`**, que ya tenía su índice único parcial
      en `profiles`. No hizo falta ni una columna ni una tabla nuevas. El
      `user_id` del token también es estable —comprobado: el de `@libbook_app`
      sobrevivió a regenerarlo tres veces el mismo día— pero identifica el
      **portafolio de Meta**, no la cuenta de Instagram.
    - **La sesión se abre SIN ENVIAR UN SOLO CORREO**, que es condición
      innegociable (§9, el SMTP del titular): `admin.createUser` con
      `email_confirm: true` —hace falta, porque la confirmación del alta está
      encendida desde el 22-12— y `admin.generateLink`, que **fabrica el
      enlace y no lo manda** (está pensado para quien manda sus propios
      correos), canjeado ahí mismo con `verifyOtp`. Nada de
      `inviteUserByEmail`.
    - **El correo es sintético** (`ig-<igUserId>@instagram-login.libbook.app`),
      en un subdominio que **no existe y no tiene MX a propósito**: si algo
      intentara enviarlo, no llegaría a ningún buzón ajeno.
    - **COSTE ACEPTADO EXPRESAMENTE (30-12-2026), avisado**: quien entre así
      **no puede recuperar su cuenta**, porque no hay correo suyo. Si pierde el
      acceso a su Instagram, pierde el acceso a Libbook. Decisión del titular:
      "las cuentas que se creen con ig se pedirá acceso de nuevo a través de
      ig, no me preocupa". **Lo que cerraría ese agujero** es poder añadir un
      correo real después desde Mi cuenta; no está hecho.
    - **Y un segundo coste sin arreglo automático**: quien ya tenga cuenta de
      Libbook con Google o correo y entre por Instagram **se crea una cuenta
      nueva y separada**. No hay forma de cruzarlas, porque no hay correo
      común. Quien ya tenga cuenta debe entrar primero y vincular desde
      `/instagram`.
    - **`esCorreoDeInstagram` existe por la otra cara**: Mi cuenta enseñaba
      "Has iniciado sesión como ig-17841400678890162@…", y a esas cuentas
      **se les ha quitado "Cambiar mi contraseña"** — su correo no existe, así
      que una contraseña no les serviría para entrar por ningún sitio.
      Ofrecerla era prometer una puerta que no hay. **Queda un rastro
      deliberado**: "exportar mis datos" sigue incluyendo ese correo, porque es
      su identificador real en `auth.users` y §9 pide que la exportación sea
      fiel.
    - En `/bienvenida` se le propone su `@usuario` de Instagram como nombre en
      Libbook; del correo sintético saldría "ig17841400678890162".

- **"No sé" no es "no es una reseña"** (`instagram/extraer.ts`). Sin
  `ANTHROPIC_API_KEY` —o con la respuesta ilegible, o un error de red— se
  devolvía una propuesta con `esResena: false`, y el importador lo leía como
  "el modelo dice que esto no vale" y la **descartaba**. Ahora esos casos
  devuelven `null` y la publicación queda **pendiente**, para que decida la
  persona. Costó las 45 primeras publicaciones de la prueba, que entraron
  descartadas sin que nadie las mirara. **Y lo descartado no se puede
  recuperar desde la app**: sigue sin arreglar.

- **En Inicio, para quien lo tenga conectado**, va una sección arriba —antes de
  "Estás leyendo"— con las reseñas por revisar o el botón de buscarlas. **No
  añade ni un viaje**: el `@usuario` sale del `select` del perfil que ya se
  hacía y el recuento es un `head` dentro del mismo `Promise.all`. Buscar desde
  ahí **lleva a `/instagram` solo si ha encontrado algo**; con cero se queda y
  lo dice, que es lo contrario de mandar a alguien a otra pantalla para que
  descubra él solo que no había nada. A quien no lo tenga conectado **no se le
  pinta nada**: es una tarea pendiente, no un anuncio.

- **Elegir el nombre de usuario tiene que revalidar el LAYOUT, no la página**
  (`elegirUsuario`). La cara de arriba a la izquierda la pinta el layout raíz,
  que pide el perfil una vez por carga de verdad y **no se vuelve a pedir al
  navegar con un `<Link>`** (§12). Sin `revalidatePath('/', 'layout')` la cara
  se queda con el monograma del nombre automático —**"US"**, de `user_<uuid>`—
  mientras el resto de la pantalla ya enseña el nombre elegido, y solo se
  arreglaba recargando a mano. **Afecta igual a quien entra con Google**, que
  pasa por la misma pantalla: llevaba ahí desde que existe `/bienvenida`.

- **EL WEBHOOK SE BORRÓ** (30-12-2026), y esta ficha decía hasta hoy que
  "sigue bloqueado y no es el camino", con su código escrito a la espera. Se
  quedó sin las dos patas a la vez al recortar los permisos para el App Review:
  se cancelaron las suscripciones `comments` y `mentions`, y se quitó
  `instagram_manage_comments`, que era lo que permitía **leer** el comentario
  una vez llegara el aviso. Sin ninguna de las dos, `/api/instagram/webhook` no
  podía recibir nada y `comentarioMencionado` no podía leer nada: eran 149
  líneas que no podían funcionar, y **una ruta exportada sigue siendo un
  endpoint público aunque no la llame nadie** (§12, el mismo motivo por el que
  se borró `anadirDesdeCatalogo`).
    - **Lo que se pierde es la vía de las publicaciones antiguas por comentario**
      —comentar `@libbook_app` en un post viejo para que lo importara—, que
      estaba **comprobada** (el 29-12-2026 se leyó así el pie de una publicación
      de 2016) pero nunca llegó a entregar un solo evento de verdad. La vía
      principal, importar el historial, no la usaba y sigue funcionando.
    - **Recuperarla no es `git revert`**: haría falta volver a pedir
      `instagram_manage_comments`, lo que significa **otro App Review**. Queda
      dicho para que nadie lo intente creyendo que es solo código.
    - `INSTAGRAM_VERIFY_TOKEN` se queda sin uso: ya no lo lee ninguna línea de
      `src/`. Sigue en las variables de **producción** de Vercel y se puede
      quitar.

- **El caso de uso quedó en DOS permisos** (30-12-2026): `instagram_basic` y
  `public_profile`. El segundo **no se puede quitar y no hay que intentarlo**:
  Meta lo concede automáticamente a todas las aplicaciones y es el que permite
  leer los campos públicos de un usuario. Y la lección de dónde estaban: **los
  permisos vienen con el CASO DE USO de la app**, no con la configuración de
  inicio de sesión ni con el token; por eso `ads_management`, `ads_read` e
  `instagram_content_publish` salían en el token y no en la pantalla de la
  configuración, y por eso se recortan ahí. `instagram_manage_messages` **viene
  impuesto por esta API** y no se puede quitar de la configuración de login
  —se probó creando otra y salía igual—, así que se declara en el App Review
  diciendo la verdad: que la app no lee ni envía mensajes directos, y que las
  suscripciones de mensajería están canceladas.

- **Los textos legales ya lo recogen** (30-12-2026, §9): `/privacidad`,
  `/cookies` y `/terminos` cuentan el login, la conexión, lo que se guarda de
  cada publicación y la cookie `libbook_ig_estado`.

- **LOS PERMISOS QUE SOBRAN SON OCHO MENOS UNO, Y ESTÁN EN DOS SITIOS DISTINTOS
  DEL PANEL** (30-12-2026, medido con `debug_token`, no deducido). Esta ficha
  los daba por una sola lista y **eso era inexacto**:
    - **El código vivo llama a DOS endpoints y a ninguno más**:
      `/me/assigned_instagram_accounts?fields=id,username` y
      `/{ig_user_id}/media?fields=id,caption,media_url,permalink,timestamp,media_type`.
      Los dos son **lectura de perfil y de publicaciones**, que es exactamente
      lo que cubre `instagram_basic` («allows your app to read an Instagram
      account profile's info and media», en la referencia de permisos de Meta).
      **Ninguno de los `manage_*` interviene**, comprobado en esa referencia.
    - **En la configuración de inicio de sesión** (`1171562639015063`, la que
      define lo que se le pide a cada persona que conecta su cuenta) hay
      cuatro: `instagram_basic`, `instagram_manage_messages`,
      `instagram_manage_insights` e `instagram_manage_comments`. **Sobran los
      tres últimos.** Y «Cuenta publicitaria (opcional)» sobra como activo
      comercial.
    - **En el token de usuario del sistema** (`INSTAGRAM_ACCESS_TOKEN`) hay
      **ocho**: los cuatro de arriba más `ads_management`, `ads_read`,
      `instagram_content_publish` y `public_profile`. Esos tres primeros **no
      salen en la pantalla de la configuración**, que es por lo que parecía que
      ya se habían quitado. No se habían quitado: están en otro sitio.
    - **Y ese token ya no lo usa NADIE.** Era el de `@libbook_app`, y se quedó
      huérfano al borrar el rodeo del `@usuario` (arriba): ninguna línea de
      `src/` lee `INSTAGRAM_ACCESS_TOKEN` ni `INSTAGRAM_TOKEN_LOLO`. Sigue en
      `.env.local` y en las variables de Preview de Vercel, **no caduca nunca**
      (`expires_at: 0`) y lleva `ads_management`. Hay que **revocarlo y borrar
      la variable**, que importa más que la lista de permisos: un permiso de
      más se pide en una pantalla, un token eterno ya está emitido.
    - **Quitar `instagram_manage_comments` mató la vía del webhook**, y se
      aceptó a sabiendas: ese código **se borró el mismo día** (arriba). Volver
      a pedir el permiso más adelante sería otro App Review.
    - **DESENLACE, el mismo día**: el caso de uso quedó en `instagram_basic` y
      `public_profile`, y con él el token. O sea que de los ocho medidos
      sobraban **seis**, y el séptimo —`instagram_manage_messages`— no está en
      el caso de uso pero **sí en la configuración de login**, impuesto por la
      API.

## 4.22 Dar de alta un libro contándolo con tus palabras (30-12-2026)

Rama `instagram`, en preview, **sin tocar producción**. Se escribe —o se dicta—
una frase y sale una ficha: *«he leído el Quijote de Cervantes, le doy 4
estrellas, habla de cómo los tiempos cambian, lo leí en el 2024»*. Migración
`20270106000000_fichas_propuestas.sql`. **Ninguna política cambia.**

- **El problema que ataca está medido** (§8, 29-12-2026): de 20 cuentas reales,
  **10 no han escrito nunca nada** y casi todas tienen ya un contacto aceptado.
  El alta y la invitación funcionan; lo que no llega a pasar es **añadir el
  primer libro**. Instagram ataca ese cuello de botella para quien ya reseña
  allí; esto, para los demás.

- **NO HAY AUDIO EN NINGUNA PARTE, y es la razón de elegir esta vía.** El
  dictado no se construye: el teclado del móvil ya trae micrófono en iOS y en
  Android, transcribe **en el propio teléfono** y entrega texto en cualquier
  campo. Basta un `<textarea>` con una línea debajo que lo diga. Es el modelo
  de WhatsApp **al dictar**, no el de mandar una nota de voz: la app nunca ve
  el audio, no sale del aparato y no se guarda. Para Libbook es
  indistinguible de haberlo tecleado, así que `/privacidad` **no gana ningún
  tercero de voz** (§9). Descartadas por eso la Web Speech API (no existe en
  Safari) y la transcripción en servidor (coste por minuto, una dependencia y
  la voz del usuario viajando a un tercero).
    - **Lo único que se guarda es el texto**, en `texto_original`, y se guarda
      a propósito: es lo que permite ver de dónde salió una ficha cuando el
      modelo se equivoca. Va en la fila del usuario, con RLS, se borra con su
      cuenta por el `on delete cascade` y sale en «exportar mis datos».

- **Se rige por §6: un LLM no es fuente de datos bibliográficos.** Lo que sale
  es una **propuesta** que entra en la misma cola que las de Instagram, se
  revisa, se corrige y se aprueba a mano; el libro real se resuelve después
  contra el catálogo propio y Google Books, y **si se encuentra, gana el
  catálogo**. Nada llega a la biblioteca de nadie sin que esa persona lo vea.
  El **límite diario** que §6 exige son **20 al día**, contados sobre la propia
  tabla —ni contador ni tabla nuevos— y **mirados ANTES de llamar al modelo**,
  que es lo único que cuesta dinero.

- **La cola deja de ser «de Instagram»**: `instagram_posts` → **`fichas_propuestas`**,
  con sus cuatro objetos renombrados (constraint, índice, política y la función
  `instagram_descartar` → `ficha_descartar`). **Se renombró ahora porque hoy
  salía gratis**: la tabla se creó ayer, estaba vacía y vive en una rama sin
  mezclar; dentro de un mes, no. `ig_media_id` e `ig_username` pasan a
  **nullable** —un dictado no tiene ni publicación ni cuenta— y el `unique`
  sigue valiendo, porque **dos NULL no chocan en Postgres** (el mismo
  razonamiento que los índices parciales de §4.15). `origen` admite
  **`'dictado'`**, y `caption` y `texto_original` son columnas distintas a
  propósito: mezclarlas borraría de dónde vino cada cosa.
    - **Sigue sin tener políticas de escritura**, igual que `notifications` y
      `push_subscriptions`: se escribe con la clave de servicio o por funciones
      `security definer`. Si tuviera política de insert se podría colar texto
      en la cola de otro, o reescribir el propio **después** de que el modelo
      lo leyera.

- **`/revisar`: la lista de fichas por aprobar, y ya no vive en `/instagram`.**
  Quien dicte un libro sin usar Instagram no puede acabar en una pantalla
  titulada así. `/instagram` se queda con conectar, desconectar y buscar
  reseñas, y enlaza a `/revisar`. Cada ficha dice de dónde sale —«Lo contaste
  tú» / «De tu Instagram»— y ofrece **Añadir**, **Descartar** y, lo que hasta
  hoy faltaba, **Corregir estos datos**.
    - **Sin editar, un título mal extraído no tenía arreglo**: la aprobación lo
      manda a Google Books tal cual y, si no lo encuentra, te suelta en
      `/buscar` a empezar de cero.
    - **Y arregla un fallo conocido de §4.21**: lo descartado no se podía
      recuperar desde la app, y eso se llevó por delante las 45 primeras
      publicaciones de la prueba. Hay pestaña **«Descartadas»** con un botón de
      volver a pendiente.

- **Corregir va por función `security definer`, no por política de update**, y
  es el mismo razonamiento que «marcar leído» en §4.20: el `with check` tendría
  que impedir que se tocaran `caption` y `texto_original` —el texto que el
  modelo leyó, que es la prueba de dónde salió la ficha— y **eso no se puede
  expresar en RLS: una política decide qué FILAS, no qué columnas**.
  `ficha_editar` escribe únicamente sobre `extraido`, con `jsonb_build_object`,
  y como `ficha_descartar` y `ficha_recuperar` filtra por `auth.uid()`. Casos
  **161-164** de la suite, que pasa de 160 a **164** (y el número del plan, en
  `resumir.sed`, con ella).

- **La caja va dentro de `/buscar`** (§5.1: buscar y dar de alta son el mismo
  flujo). ~~Plegada tras «O cuéntamelo con tus palabras» para no competir con
  la búsqueda por título.~~ **DEROGADO el 02-01-2027 (§4.25): va siempre
  desplegada**, y el rótulo dice cuándo sirve («¿No lo encuentras?»): plegada
  no la encontraba nadie, que es justo a quien iba dirigida. **Sin `ANTHROPIC_API_KEY` no se pinta**: el extractor
  devolvería `null` y la ficha quedaría vacía — una pantalla que promete y no
  cumple es peor que no estar.

- **El año NO se convierte en fecha a escondidas.** El extractor saca `anio`
  («lo leí en el 2024»), pero `finished_on` es una fecha y un año no lo es
  (§5.7: *una fecha inventada ensucia las estadísticas por año*). Se propone el
  **31 de diciembre de ese año, con el día a la vista y el interruptor
  encendido**, para que se vea y se pueda quitar. Si el año es el corriente se
  propone hoy, porque el campo no admite el futuro y una fecha inválida no
  avisa.

- **El extractor es el mismo, movido**: `src/lib/instagram/extraer.ts` →
  **`src/lib/fichas/extraer.ts`**, porque ya no es de Instagram. Dos juegos de
  instrucciones y **un solo esquema de salida**, para que la cola y la pantalla
  no distingan: un caption trae hashtags y emojis, una frase dictada trae
  muletillas y números con letra. Sigue en `claude-haiku-5-5` con el
  razonamiento apagado: esto es extracción, no criterio.

- **Lo que NO se hace, y por qué.** Nada de cruzar el dictado con las
  publicaciones de Instagram para tomar de allí la fecha o la foto: lo que se
  reutiliza es **la maquinaria, no los datos**. Nada de varios libros en una
  frase (descartado expresamente el 30-12-2026). Y nada de guardar sin
  confirmar.

- **Los textos legales ya lo recogen** (30-12-2026, §9): `/privacidad` declara
  a Anthropic como encargado y dice qué recibe y qué no, y `/terminos` advierte
  de que la ficha es una propuesta automática que puede equivocarse. Era más
  urgente que con Instagram, porque lo dictado puede llevar lo que a uno se le
  ocurra.

## 4.23 Activación y descubrimiento social (31-12-2026)

Rama `instagram`, en preview, **sin tocar producción**. Migración
`20270107000000_descubrimiento_y_reportes.sql`. **Ninguna política existente
cambia**; lo único que se amplía es `private.can_view_avatar`, que es una
función, no una política.

- **El problema está medido y es el mismo de §4.21 y §4.22** (§8, 29-12-2026):
  de 20 cuentas reales, **10 no han escrito nunca nada** y casi todas **sí
  tienen un contacto aceptado**. El alta y la invitación funcionan; lo que no
  llega a pasar es **añadir el primer libro**. Esto ataca las dos mitades:
  que añadir el primero cueste un toque, y que haya a quién seguir.

- **Lo que NO se hace, y por qué.** Nada de **métricas ni tabla de eventos**
  (decisión del titular, 31-12-2026): se mide cuando haya algo nuevo que
  medir, y así `/cookies` puede seguir diciendo que no hay analítica, que hoy
  es verdad. Nada de **libros destacados ni géneros favoritos en el perfil de
  un desconocido**: hoy **no es posible**, porque la interfaz solo ofrece
  *Privado* y *Contactos* (§4.6) y por tanto nadie tiene libros visibles para
  quien no es contacto suyo; enseñarlos pediría un tercer nivel de
  visibilidad, con su migración y su matriz pgTAP. Queda como decisión
  pendiente, no como olvido. Y nada de **seguidores**: el vínculo sigue siendo
  mutuo.

### Buscar personas, y se sale por defecto

`public.buscar_personas(p_texto, p_pagina)` es el **séptimo** caso del patrón
de §4.13, §4.16, §4.17, §4.19 y las dos de §12: `security definer`, escrita y
probada en la base, nunca una excepción en el frontend. Devuelve `username`,
`display_name`, `bio`, la **ruta** del avatar y **el vínculo que ya tienes**
con esa persona, que es lo que permite pintar el botón correcto sin una
consulta por fila.

- **Esto DEROGA una decisión expresa de privacidad**, la de §12: *«no hay
  autocompletado de usuarios, a propósito, para no poder enumerarlos»*. Se
  hace a sabiendas y esa línea **se ha reescrito, no silenciado**.
- **`profiles.discoverable`, `default true`**, y ese default es correcto aquí
  y no inventa un hecho sobre nadie: es una **preferencia**, no el registro de
  algo ocurrido — al revés que `terms_accepted_at` (§9), que se quedó sin
  default justo por eso. **Sin trigger de inmutabilidad**, también al revés
  que `is_test` o `alta_redundante`: es suya y la cambia cuando quiera. Vive
  en Perfil → Editar, junto a los otros dos ajustes de privacidad, y no en Mi
  cuenta: los tres juntos o ninguno.
- **Los tres frenos, y qué frena cada uno.** **Mínimo 3 caracteres**: con una
  o dos letras se devuelve media base. **20 resultados por página y 3 páginas
  como tope** (60 en total): sin recorrer el abecedario no se saca el padrón.
  Y **fuera quien no quiera salir, y fuera los bloqueos en los dos sentidos**
  (`is_blocked_between`, como todas las demás).
  - **Conviene ser honesto sobre el segundo**: no es un límite de frecuencia.
    Uno de verdad necesitaría guardar estado —otra tabla, justo lo que se
    descartó— o Redis, que §2 prohíbe. Es lo que se puede hacer sin
    infraestructura nueva.
- **Qué NO devuelve**: ni correo, ni `profile_visibility`, ni
  `default_visibility`, ni `share_activity`, ni nada de su biblioteca. Lo
  mismo que `tarjetas_de_perfil` (§4.17) y por el mismo motivo.
- **El orden es determinista** (exacto → prefijo → username → id), por lo
  mismo que el desempate del buscador de libros (§5.2): con un empate el
  orden que devuelve PostgreSQL es arbitrario y una prueba no puede afirmar
  nada.
- **Sin acentos con `translate`, no con la extensión `unaccent`**: una
  dependencia nueva para esto no sale a cuenta (§2).

**La foto SÍ se ve en el directorio, y es un cambio de exposición.**
`private.can_view_avatar` aplicaba `can_view` sobre el `profile_visibility`
del dueño (§4.14), así que a un desconocido le tocaba el monograma — y una
lista de resultados en monogramas no sirve para reconocer a nadie, que es a lo
que se va. Ahora firma **además** la de quien está en el directorio.

- **Ninguna de las cuatro políticas de `storage.objects` cambia**: lo que
  cambia es la función que usan. El bucket sigue privado y la ruta sigue
  siendo `<uuid>/<azar>.webp`.
- **El caso 54 afirmaba lo contrario y se reescribió, no se silenció**: decía
  que un no-contacto no ve la foto, que es exactamente la regla derogada.
- Quien se quita del directorio **vuelve a salir con monograma sin tocar
  nada**: la firma simplemente no sale y `Avatar` cae al monograma.
- **La tarjeta mínima de `/perfil/[username]` gana esa foto**, y nada más: su
  biblioteca, sus lecturas y sus listas siguen tapadas exactamente igual.

**Dónde vive**: `/buscar` gana **dos chips, *Libros* y *Personas***, con
`?tipo=personas`. **No una sexta pestaña en la barra inferior**: cinco
destinos son los que caben a 390 px (§12). Los chips los pinta `Pantalla`, o
sea que el marco se monta antes del `<Suspense>` y lo que tarda sigue dentro
(§12).

### Solicitudes y compartir perfil

- **La pestaña de solicitudes no ofrecía NADA hasta hoy**: para aceptar había
  que entrar en el perfil del otro, y para rechazar o cancelar no había forma
  desde allí. Ahora lleva **Aceptar**, **Rechazar** y **Cancelar**.
  **Ninguna acción nueva**: `eliminarContacto` ya borraba la fila en los dos
  sentidos; lo que faltaba era ofrecerla.
  - **Sin confirmación**, al revés que eliminar un contacto ya aceptado (§12):
    una solicitud pendiente no se pierde, se puede volver a mandar.
  - `enviarSolicitud`, `aceptarSolicitud` y `eliminarContacto` ganan **a dónde
    volver**, como ya hacía el formulario de "Leído" (§5.8): desde una lista
    se quiere seguir despachándola, no acabar en el perfil del último. Es
    **obligatorio y casi siempre `null`**, no opcional, y eso no es capricho:
    con un parámetro opcional al final, `action={accion.bind(null, a, b)}`
    queda tipado como `(volverA?: string) => …` y **React no lo acepta como
    acción de formulario**, porque espera recibir el `FormData`. Lo cazó
    `tsc`. Y las tres **revalidan `/contactos`**, porque la lista vuelve sobre
    sí misma y si no seguiría enseñando la fila recién despachada.
- **Compartir mi perfil** reusa el `<dialog>` de compartir un libro (§12), que
  gana tres textos parametrizables. **No se escribió un segundo diálogo**, y
  el motivo está documentado: ya pasó con el de invitar a un amigo —dos copias
  del mismo `<dialog>` y solo una con el `m-auto` que lo centra—. El enlace lo
  compone el **servidor** con `origenPublico()`, nunca escrito a mano.

### Añadir un libro de un toque

- **Los cuatro estados se guardan de un toque** desde el modal de un libro:
  *Lo he leído*, *Lo estoy leyendo*, *Lo tengo pendiente* y *Me lo apunto*.
  Hasta hoy solo "Me lo apunto" lo era, y "Lo he leído" abría un formulario de
  seis campos — ese es el paso que la mitad de la beta no daba.
- ~~**El formulario no se ha ido**: baja a **"Añadir valoración y reseña"**.~~
  **DEROGADO el 02-01-2027 (§4.25): ese enlace se retiró del modal** —eran seis
  botones donde se decide de un toque— y su sitio lo ocupa el pie, que sobre un
  libro que ya es tuyo dice **"Reseña y valoración"**. Lo de entonces: baja a
  "Añadir valoración y reseña",
  debajo, que es donde tiene sentido — después de haber guardado el libro, y
  solo si se quiere.
- **`marcarLeidoRapido` NO es una acción nueva de verdad, y es deliberado**:
  por debajo llama a `registrarLectura` con el formulario vacío, que ya sabe
  cerrar la lectura abierta o crear una terminada sin fecha, heredar la
  visibilidad del perfil (§4.4), avisar a quien publicó el evento (§4.15) y
  volver donde estabas. Escribir aquí una copia recortada de todo eso es justo
  el error que se cometió y se deshizo con `terminarLectura` el 16-12-2026.
- **LA ÚNICA REGLA PROPIA ES LA RELECTURA**, y no se puede saltar: si el libro
  ya tiene una lectura terminada y ninguna abierta, guardar en silencio
  añadiría una relectura por sorpresa, que es **exactamente** el fallo que el
  aviso de §5.10 vino a corregir. Entonces esto **no guarda**: lleva al
  formulario, que es donde está el aviso. **La comprobación vive en la acción
  y no en la pantalla a propósito**: las seis que abren el modal no tienen ese
  dato, y pasárselo a todas serían seis consultas para una regla que es una.
- **Y si venía de "Leyendo", la fecha se pone a hoy**, que es la excepción del
  17-12-2026 a "sin fecha salvo que la enciendas" (§5.7). Hay que repetirla
  aquí porque el formulario, que es donde vivía, ya no pasa por en medio. Por
  eso "Lo he terminado" de Inicio también es de un toque desde hoy.
- **`actualizarEstado` acepta además `leyendo`**, en vez de usar
  `cambiarEstadoLectura`, que hace lo mismo: esta acción es la que sabe volver
  a la pantalla desde la que se pulsó y revalidarla; aquella redirige siempre
  a la ficha.
- **La visibilidad sigue saliendo del perfil** (§4.4): un alta de un toque no
  pregunta nada y no por eso queda menos protegida.

### La bienvenida tiene dos pasos, y es para todos

`/bienvenida` existía solo para quien entra con Google o Instagram, y solo
para elegir nombre de usuario. Ahora tiene **dos pasos**: elegir nombre (solo
si el suyo es automático, que es la comprobación que ya hacía
`usuarioAutomatico`) y **"¿por dónde empiezas?"**, con tres caminos — *buscar
un libro*, *contármelo con mis palabras* y *traer mis reseñas de Instagram*.

- **Los tres llevan a pantallas que ya existen** (`/buscar`, `/buscar#contar`,
  `/instagram`): no se duplica ningún flujo, solo se nombran las puertas que
  hasta hoy había que encontrar. El de Instagram **no se pinta sin
  configuración**, igual que la caja de contar no se pinta sin clave (§4.22).
- **Se puede saltar**, y el enlace de saltar se lee igual de bien que los
  caminos: obligar a elegir ahí sería poner una pared justo donde el embudo ya
  se estrecha.
- **Sin columna nueva**: se llega con `?nuevo=1`, que ponen el alta por correo
  (al confirmarla, en `/auth/confirm`), el callback de Google —por la vía del
  paso 1— y la propia acción de elegir nombre. Quien recargue o vuelva no
  pierde nada, porque la pantalla no guarda estado.
- **`#contar` abre la caja sola**, con `useSyncExternalStore` y **no** con un
  `setState` dentro de un `useEffect` (que el linter de React rechaza) ni
  leyendo el hash en el estado inicial (que sería un desajuste de
  hidratación): el snapshot del servidor es `false`.
- **Inicio distingue dos estados vacíos**: con la biblioteca vacía ofrece las
  **dos puertas de alta**, porque lo que falta es el primer libro; con libros
  y ninguno empezado, la frase de siempre. Sale del recuento de `user_books`
  que la portada **ya hacía** dentro de su `Promise.all`, así que no añade ni
  un viaje.
- **Y Biblioteca ofrece también las dos**: con un solo botón, quien no
  encuentra su libro por el título se queda sin salida, y contarlo con sus
  palabras es justo la puerta que se inventó para eso (§4.22). La segunda
  solo cuando el extractor está configurado, por lo mismo que la caja no se
  pinta sin clave.
- **El estado vacío de Actividad lleva al directorio**, no a `/contactos`:
  quien ve esa pantalla vacía no tiene a quién seguir, y su lista de contactos
  está igual de vacía. Lo que necesita es encontrar a alguien.
- **El caso "con libros y sin contactos" no necesitó nada nuevo**: el banner
  de invitar a un amigo (25-12-2026) ya se pinta hasta los 10 contactos y hace
  justo eso.

### Reportar un comentario

- `reports` gana `comment_alta_id`, `comment_lectura_id` (las dos con
  `on delete set null`) y `comment_text`, más un `check` que impide que un
  reporte señale a los dos a la vez — dos columnas y no una por lo mismo que
  los dos tipos de notificación de comentario (§4.15): cada tabla vive por su
  cuenta.
- **`target_user_id` sigue siendo obligatorio y es el AUTOR del comentario**,
  así que reportar un comentario es reportar a su autor señalando qué
  escribió. Por eso **no hubo que tocar el `not null`, ni el check que ya
  había, ni la política `reports_insert`**, que solo exige
  `reporter_id = auth.uid()`.
- **ESTO NO AÑADE MODERACIÓN.** §4.16 dejó los comentarios sin ella a
  propósito —el autor borra los suyos y el dueño del evento borra cualquiera
  del suyo— y eso sigue igual: esto es una vía para avisar, y se revisa en
  Studio como el resto.
- **El texto denunciado se COPIA, y es una excepción consciente a §4.9**: un
  reporte sin lo denunciado no se puede revisar, y el autor puede borrar su
  comentario justo después —de hecho es lo que hará—, con lo que el
  `on delete set null` dejaría el reporte apuntando a nada. Es el mismo
  razonamiento que en los mensajes directos (§4.20) y **no es precedente para
  nada más**.
- `reports` sigue **sin política de `select`**: lo propio se ve con
  `mis_reportes()` (§12).

### Lo que cazaron los dos scripts nuevos, que es a lo que van

`smoke59` (el directorio) y `smoke60` (añadir de un toque) encontraron **dos
fallos de verdad**, y conviene que estén escritos porque ninguno de los dos
lo veían `tsc`, `eslint` ni `npm run build`:

- **`login` mandaba a la bienvenida.** Al encadenar el segundo paso se
  sustituyó `redirect('/')` por `redirect('/bienvenida?nuevo=1')` en los
  **tres** sitios donde aparecía esa línea, y uno era entrar con correo y
  contraseña. **Entrar no es llegar por primera vez**: quien entra todos los
  días habría visto "¿por dónde empiezas?" cada vez.
- **En `/buscar`, los resultados de Google seguían con DOS botones**, y "Lo he
  leído" llevaba al formulario. Es la mitad que más importa: un libro que
  todavía no está en nuestro catálogo es el caso corriente de quien añade su
  primero. Un resultado de casa pasa por `AccionesTarjeta`, pero uno de Google
  pasa por `accionDesdeCatalogo`, que es otra rama — y se había quedado atrás.
  Ahora acepta los cuatro destinos y, tras resolver la obra, llama a las
  mismas acciones.

Y uno de intendencia que tenía **la batería entera parada sin que se notara**:
`.env.local` pasó a finales de línea **CRLF**, y los cinco scripts que lo leen
lo parseaban con `split('\n')` + `/^([A-Z0-9_]+)=(.*)$/`. En JavaScript **`.`
no casa `\r`**, que es un terminador de línea, así que el regex no casaba ni
una sola variable: `createClient` recibía `undefined` y el fallo que se veía
era *"supabaseUrl is required"*, que no apunta a la causa ni de lejos. Ahora
parten con `split(/\r?\n/)`.

### Lo más leído en Libbook (31-12-2026)

`public.libros_mas_leidos(p_limite)` (`20270108000000_mas_leidos.sql`, casos
**174-177**) devuelve las **20 obras que más gente ha terminado**, con su
recuento. Es el **octavo** caso del patrón de §4.13, §4.16, §4.17, §4.19 y
las dos de §12: `security definer`, escrita y probada en la base, nunca una
excepción en el frontend. **Ninguna política cambia**: esto es un recuento,
nunca un permiso.

- **Es hermana de `libros_de_la_semana` (§4.19)** y tiene sus mismos límites:
  no se puede hacer con el cliente del usuario —RLS solo le deja contar lo
  suyo—, no admite preguntar por una obra ni por una persona (el único
  parámetro es cuántas filas, recortado a 50), **lo privado no cuenta**, no
  devuelve ni un id de usuario ni un nombre, y **un bloqueo no la filtra**,
  por lo mismo: si el número cambiara según quién mira, comparar dos
  pantallas diría quién ha bloqueado a quién.
- **Dos diferencias, las dos a propósito.** **No tiene ventana de tiempo**:
  es el acumulado, porque una semana suelta en una beta de 20 personas da el
  «ranking de unos» del que ya se avisó el 18-12-2026, y lo que necesita
  quien acaba de llegar es una estantería que mirar. Y **descuenta las
  cuentas de prueba** (`profiles.is_test`, §9), que es justo lo que el
  29-12-2026 enseñó «Patria» como leído por 12 personas cuando 11 eran
  robots de la batería. **`libros_de_la_semana` se deja como está**: cambiar
  hoy una pantalla que lleva dos semanas en producción es otra decisión.
- **Dónde se pinta, y solo ahí.** En **Biblioteca** cuando está **entera
  vacía** —no basta con que lo esté la pestaña: con libros en otra no falta
  qué leer, falta un libro en esa lista—, y en **Inicio** para quien tiene
  **menos de 10 libros y menos de 10 contactos**. En cuanto pasa de ahí
  desaparece: su sitio lo ocupa lo suyo.
- **No añade ningún viaje a quien no la ve.** En Inicio la consulta va en el
  **segundo** `Promise.all`, el que ya se hacía, y solo si la condición se
  cumple; el recuento de contactos es un `head` dentro del primero, como ya
  lo era el de libros. En Biblioteca, el `count` de toda la biblioteca va en
  el mismo viaje que la consulta de la pestaña.
- **Carrusel en Inicio y rejilla en Biblioteca**, que es la regla de §12
  —escaparate que se mira de un vistazo → carrusel; lista que se recorre →
  rejilla—, con un solo componente (`src/components/mas-leidos.tsx`) y las
  **acciones de un toque** de §4.23 dentro del modal. No avisa a nadie:
  detrás hay un recuento de mucha gente, no el evento de una persona
  (§4.15).
- **Lo que ya salió en «Libros de la semana» no se repite debajo**: son dos
  recuentos de lo mismo y el de la semana es un subconjunto del acumulado.
- **LO QUE NO SE HACE, Y NO ES UN OLVIDO: «opiniones de lectores».** Enseñar
  reseñas de gente que no es contacto tuyo —en la ficha o en el
  descubrimiento— **hoy no es posible**, porque la interfaz solo ofrece
  *Privado* y *Contactos* (§4.6) y por tanto nadie tiene lecturas visibles
  para un desconocido. Pediría un **tercer nivel de visibilidad**, con su
  migración y su matriz pgTAP. Es la misma decisión pendiente que ya quedó
  anotada en §4.23 para los libros destacados de un perfil ajeno.
- `src/lib/semana.ts` pasa a llamarse **`src/lib/recuentos.ts`**: los dos
  recuentos públicos comparten el mismo `security definer` acotado y el mismo
  relleno con el catálogo, que estaba escrito una vez y ahora lo usan los dos
  (`ponerleCatalogo`). El tipo `LibroDeLaSemana` pasa a `LibroContado`.
- Lo vigila **`smoke63`**. Y dejó un tropiezo nuevo de la familia del de
  abajo: **`waitForLoadState('networkidle')` después de pulsar un botón de
  una acción de servidor resuelve al instante**, porque una acción no arranca
  ninguna navegación; la prueba leía la biblioteca antes de que se hubiera
  guardado nada y daba un rojo que no existía. La señal buena es
  `page.waitForResponse(...)` sobre el POST de la acción.

### Verificación

Suite pgTAP de 164 a **177 casos** (y el número del plan, en `resumir.sed`,
con ella), aplicada con `supabase db push --remote` y leída con `resumir.sed`
(§3), nunca por la última línea del CLI. `npx tsc --noEmit`,
`npx eslint src --max-warnings=0` y **`npm run build`**, que es el único que
caza `force-dynamic` con `cacheComponents` y las exportaciones no-async en un
fichero `"use server"`. Y **cinco scripts nuevos** —`smoke59` (el
directorio), `smoke60` (añadir de un toque), `smoke61` (aceptar, rechazar y
cancelar una solicitud) y `smoke62` (reportar un comentario)—, más
`smoke63` (lo más leído), los cinco en verde contra local; se lanzan de uno en uno, que es lo que se puede hacer
mientras la batería entera siga parada (§9).

- **Un tropiezo que se repitió en los tres primeros y conviene no repetir**:
  `page.waitForURL(/tab=solicitudes/)` —o `/\/buscar/`— **resuelve al
  instante** cuando ya estás en esa URL, así que la prueba seguía antes de que
  la acción hubiera guardado nada y daba rojos que no existían. La señal buena
  es la que de verdad cambia: el ancla que pone el servidor al volver
  (`#r-<workId>`) o que la fila desaparezca (`waitFor({state:'detached'})`),
  que además **es** lo que se quiere afirmar.

## 4.24 Libbook abierto: de contactos mutuos a seguir (01-01-2027)

Rama `instagram`, en preview, **sin tocar producción**. Migraciones
`20270109000000_seguidor_enum.sql`, `20270109010000_seguir.sql` y
`20270109020000_conversaciones_seguir.sql`. Suite pgTAP de 177 a **195** casos.

Libbook nació cerrado: todo vínculo era **mutuo y aprobado** (`contacts`:
solicitud + aceptación), y la interfaz solo ofrecía *Privado* y *Contactos*
(§4.6). Eso tenía dos consecuencias **medidas**, no intuidas:

- **El embudo se paraba en el primer libro** (§8, 29-12-2026): de 20 cuentas
  reales, 10 no habían escrito nunca nada, y casi todas **sí** tenían un
  contacto aceptado. Entrar y conectar funcionaba; descubrir, no.
- **No se podía enseñar nada de nadie.** Como nadie tenía contenido visible
  para un desconocido, no había «opiniones de lectores» en la ficha, ni libros
  destacados en un perfil ajeno, ni feed público. Todo lo que se construyó
  para descubrir —el directorio de personas (§4.23), «Lo más leído»— se
  quedaba en **recuentos anónimos**, porque era lo único que la matriz de
  permisos permitía. Está escrito dos veces como «hoy no es posible» en §4.23.

Decisión del titular: **Libbook nace abierto al descubrimiento, no cerrado a
los contactos que uno ya conoce.** Seguir es unilateral, el perfil es público
por defecto, y la privacidad es una opción potente pero no una barrera de
entrada.

### La idea entera cabe en una función

Toda la autorización pasa por **una** (§4.1, §4.2):
`private.can_view(owner, vis)` — dueño > bloqueo > público > … > nada. El
cambio está en su tramo del medio: `vis = 'contacts'` preguntaba
`private.are_contacts(owner, viewer)`, que es **simétrica**, y pasa a
preguntar `private.me_sigue(owner, viewer)`: *¿el que mira sigue al dueño, con
el seguimiento aceptado?* **Direccional.**

**NINGUNA POLÍTICA RLS CAMBIA DE FORMA**, porque todas llaman a `can_view`. Lo
que cambia es qué contesta. Eso es lo que hace viable el resto.

Los tres niveles vuelven a la interfaz, y **el enum NO se renombra**:

| Enum | Etiqueta | Quién ve |
|---|---|---|
| `public` | **Público** | Cualquiera, con sesión o sin ella |
| `contacts` | **Seguidores** | Quien te sigue y tú has aceptado |
| `private` | **Privado** | Solo tú |

`contacts` se queda como está en la base: renombrar un valor de enum obligaría
a tocar 46 migraciones, 195 casos pgTAP y cada comparación de la app, **para
no ganar nada que el usuario vea**. Lo que cambia es la etiqueta
(`src/lib/visibilidad.ts`) y lo que significa.

**Esto deroga §4.6**, que decía «la interfaz solo ofrece dos niveles». Se
reescribe, no se silencia: ahora ofrece los tres, y el que no se ofrece ya no
existe — antes era `public`, y ahora no hay ninguno escondido.

### `public.follows`

`(follower_id, followee_id)` como PK, `status` del enum `contact_status` que
ya existía, `check` de no seguirse a uno mismo, índice por `followee_id`.

- **El `status` lo pone un trigger, no la app.** `private.follows_status` lee
  el `profile_visibility` del seguido: **público → `accepted` directo; privado
  → `pending`**. Va en la base por lo mismo que §4.5 y §4.18: hay varios
  caminos de escritura —el botón de seguir, el enlace `/i/{usuario}`, y el que
  venga después— y acordarse en cada uno es acordarse de olvidarse en el
  siguiente. **Pisa siempre** lo que llegue, así que mandarlo desde la app no
  serviría de nada.
- **Y un segundo trigger sobre `profiles`**: al pasar de privado a público,
  los seguimientos pendientes **se aceptan solos**. Si no, quedarían colgando
  de una puerta que ya no existe. No es teórico: en la apertura retroactiva
  aceptó los 5 que había.
- **Cuatro políticas.** Leer: las filas en las que eres el que sigue o el
  seguido. Insertar: `follower_id = auth.uid()` y sin bloqueo de por medio.
  Actualizar: solo el **seguido**, y solo de `pending` a `accepted`. Borrar:
  cualquiera de los dos — dejar de seguir, y también **quitarte un seguidor**,
  que hasta hoy no existía.

### Qué pasa con `contacts`

**Los datos se migran; la tabla se queda, inerte.** Es lo mismo que se hizo
con `lists` (§12): borrarla es irreversible y no hace daño donde está.

- Cada contacto **aceptado** → **dos** seguimientos aceptados. Cada solicitud
  **pendiente** → **uno** pendiente.
- **Esto no cambió lo que nadie ve.** Antes A veía el contenido `contacts` de
  B si y solo si eran contactos aceptados; después, A lo ve si A sigue a B
  aceptado, que es exactamente lo que crea la primera línea. La migración es
  **neutra en permisos**; la que amplía es la de abajo, y va en otro bloque a
  propósito.
- **El traspaso va ANTES de crear el trigger de estado**, o ese trigger
  reescribiría el `status` de cada fila copiada según el perfil de destino y
  las pendientes se habrían aceptado solas.

### La apertura retroactiva, y el censo

Bloque aparte con su propio comentario. Los **cinco** `update` llevan
`where … = 'contacts'`, así que **lo que alguien puso en `private` a mano no
se movió**: «abrir» es mover lo que estaba en el valor por defecto que nadie
eligió, no destruir una decisión expresa de privacidad.

| | Antes | Después |
|---|---|---|
| perfiles `contacts` / `private` / `public` | 62 / 0 / — | 0 / 0 / **62** |
| libros `contacts` / `public` | 201 / — | 0 / **201** |
| lecturas `contacts` / `public` | 182 / — | 0 / **182** |
| `follows` aceptados / pendientes | — | **45 / 0** |
| `user_books` con `shared_to_feed = false` | 141 | **141** |
| `reading_sessions` con `shared_to_feed = false` | 9 | **9** |

- **45 = 40 + 5**: los 5 pendientes se aceptaron solos al abrirse los
  perfiles, que es lo que busca el trigger de arriba.
- **Los 141 y los 9 se preservaron exactamente**, con dos tablas temporales
  antes de tocar nada: quien dijo «No, gracias» al feed durante la beta sigue
  sin aparecer (§4.5). Era lo único que el `update` de visibilidad habría
  repuesto por su cuenta, porque el trigger de compartir salta en cada
  `update of visibility`.
- **El orden importa**: `profiles.profile_visibility` va el ÚLTIMO, para que
  al dispararse el trigger de aceptar pendientes los perfiles ya tengan su
  valor nuevo.
- **AVISO DADO ANTES DE APLICAR, y conviene que quede escrito: no había NI UNA
  FILA PRIVADA.** Cero perfiles, cero libros, cero lecturas. O sea que la
  salvaguarda de arriba no protegió a nadie y la apertura fue **total**: 19
  personas vieron ampliada su exposición sin haberlo pedido. Es la decisión
  del titular, se avisó, y lo que se haya visto mientras tanto, visto está.
- `personal_note` **no se toca y no puede tocarse**: es privada siempre y es
  independiente de la visibilidad (§3).
- Los **defaults de columna** de `profile_visibility` y `default_visibility`
  pasan a `'public'`.

### La migración que faltaba, y por qué la cazó la suite

`conversations_insert` llamaba a **`private.are_contacts` directamente**, no a
través de los dos helpers de mensajes que sí se repuntaron. Se quedó sin
migrar, y el efecto estaba mal **por los dos lados**: dos personas que se
siguen no podían abrir conversación, y dos que fueron contactos y ya no se
siguen sí podían.

- **Lo cazó la suite pgTAP, no el repaso a mano**, y da exactamente el
  síntoma que §3 advierte: el caso 111 devolvía `42501`, la conversación no se
  creaba, y el que reventaba era el **113**, que inserta un mensaje en ella.
  Leyendo solo la última línea del CLI no se habría visto nada.
- Después se barrió el esquema vivo entero —`pg_policies`, `pg_proc`,
  `pg_views`— buscando `are_contacts`: **esa era la única que quedaba**. El
  barrido de `pg_proc` hay que filtrarlo con `p.prokind = 'f'`, o
  `pg_get_functiondef` revienta con `42809` al llegar a un agregado.
- Va en **migración aparte** porque la anterior ya estaba aplicada a
  producción. `are_contacts` se queda en pie, sin usar, como `contacts`.

### Lo que NO cambia, y conviene decirlo

- **El bloqueo sigue tapando, no borrando** (§4.7): esconde el seguimiento en
  los dos sentidos y desbloquear lo devuelve. No se copia el «bloquear elimina
  el seguimiento» de Instagram, que es justo el error destructivo que se
  corrigió el 19-12-2026.
- **`can_view` sigue siendo la única fuente de verdad** (§4.1, §4.2) y su
  orden no se toca.
- **El feed sigue sin copiar contenido** (§4.9) y **la nota personal sigue
  siendo privada siempre** (§3).
- **Los mensajes exigen seguimiento MUTUO** (`private.nos_seguimos`), y es la
  decisión que mantiene en pie las dos razones de §4.20: no hace falta
  ninguna excepción nueva a la RLS de `profiles`, y **no hay moderación**, así
  que abrirlos a desconocidos sería el camino corto para molestar a alguien.
  Las cuatro reglas de §4.20 siguen intactas: dejar de seguiros **no borra el
  historial**, solo impide escribir.
- **Sin métricas ni tabla de eventos** (§4.23, decisión del 31-12-2026).

### La matriz pgTAP: 177 → 195

Es el trozo más grande y el que de verdad sujeta todo esto. **Ni una
referencia a `public.contacts` queda en el fichero.**

- **Los 19 títulos que afirmaban la regla derogada se reescriben, no se
  silencian**, que es la regla de la casa. Entre ellos el 12 («Bloquear
  elimina el contacto» ya reescrito una vez), el 53, el 57, el 62, el 69 y los
  103-106.
- **Casos nuevos 178-193**, con tres personajes más —Nora, pública; Omar,
  privado; Pepe, que bloquea—: el seguimiento es **direccional** (seguir a
  alguien no le deja ver lo tuyo); un perfil público acepta al insertar y uno
  privado deja pendiente; al pasar de privado a público los pendientes se
  aceptan; un bloqueo tapa en los dos sentidos y desbloquear devuelve; los
  mensajes exigen mutuo; `contadores_de_perfil` no devuelve nombres;
  `buscar_personas` da el vínculo correcto. **194-195** para `indexable`.
- **OJO CON `wishlist_visibility`, que es lo que cazaron los casos 180 y 182
  al primer intento.** `user_books_select` **no mira `visibility` cuando el
  estado es `to_read`**: mira `wishlist_visibility`, que es independiente a
  propósito (§3). Dejándola al default, esos libros nacían **públicos** —el
  default sale del perfil, y un perfil nace público— y los dos casos daban
  `1` en vez de `0` **sin probar nada de lo que dicen probar**. Se fijan las
  dos columnas en el fixture, y queda escrito allí.
- El número del plan, en `resumir.sed`, con ella.

### La interfaz

**«Contacto» desaparece de lo que lee el usuario**: Seguir · Siguiendo ·
Seguidores · Dejar de seguir. Los nombres de fichero y de ruta **no** cambian,
por lo mismo que el repositorio sigue diciendo «libralia» (cabecera de este
documento): no se ven y renombrarlos rompe enlaces.

- **`/contactos` SIGUE SIENDO LA RUTA**, y la pantalla se llama **Personas**.
  Lo que cambia es el modelo, no la dirección, y hay enlaces repartidos por
  los chats de la beta. Mismo criterio que conservó `?tab=avisos` y
  `?tab=buscar` (§12). Cinco pestañas: **Siguiendo · Seguidores · Lo que leen
  · Mensajes · Solicitudes**.
  - **«Solicitudes» solo se pinta con el perfil en privado**, que es el único
    caso en que hay algo que atender: con uno público el trigger acepta al
    insertar y la pestaña estaría siempre vacía. **No cuesta un viaje**:
    `perfilDeLaSesion` gana la columna `profile_visibility` en el `select` que
    el layout raíz ya hace una vez por carga (§12).
  - **Las que mandas tú y siguen pendientes NO se pierden**: salen en
    «Siguiendo» como **«Solicitado»**, con el botón que las cancela. Es lo que
    hace Instagram, y quita una consulta y una pestaña.
  - **Siguiendo y Seguidores son DOS listas y no una** porque el vínculo dejó
    de ser simétrico. Lo que comparten —la fila, el botón, el icono de
    mensaje— vive en `lista-personas.tsx` para que no diverjan, que es lo que
    le pasó a «Me lo apunto» (§12, 17-12-2026). El buscador va **solo** en
    «Siguiendo»: buscar a quien te sigue no es una intención que tenga nadie.
  - **UNA sola consulta** a `follows` sirve para las tres listas y para el
    vínculo de cada fila. No hace falta ninguna función `security definer`
    para **tus propias** listas: `follows_select` ya las deja ver.
    `lista_seguimientos` existe para ver las de **otra** persona.
- **El vínculo tiene SEIS estados**, no cuatro: `ninguno`, `pendiente`,
  `sigo`, `me_sigue`, `me_pide`, `mutuo` (`src/lib/seguir.ts`). Los cinco
  primeros sin `me_pide` son los que devuelve `public.buscar_personas`: allí
  quien te ha pedido seguirte sale como `ninguno`, lo cual **no miente** —tú
  no le sigues— y el botón correcto sigue siendo «Seguir»; atenderlo se hace
  en su perfil y en «Solicitudes», que es donde cabe «Aceptar» y «Rechazar».
- **`BotonSeguir` está escrito UNA VEZ** y lo pintan cinco pantallas. Contorno
  lila cuando **hace** algo («Seguir») y contorno gris cuando solo informa de
  lo que ya hay y sirve para deshacerlo («Siguiendo», «Solicitado»): en una
  lista de veinte personas, veinte píldoras lilas idénticas no dicen en cuáles
  queda algo por hacer.
- **El icono de mensaje solo sale con vínculo MUTUO**, en las tres listas que
  lo pintan. Ofrecerlo sin eso llevaría a una conversación que no deja
  escribir.
- **El perfil ajeno** gana el botón, los **dos contadores enlazados** y —lo
  importante— su biblioteca visible si es público. La «tarjeta mínima» deja de
  ser lo normal y pasa a ser lo que se ve de un perfil **privado** al que no
  sigues.
  - Los contadores van por `public.contadores_de_perfil`, `security definer`
    acotada y **noveno** caso del patrón de §4.13, §4.16, §4.17, §4.19 y las
    dos de §12: `follows_select` solo deja ver **tus** filas, así que contar
    las de otro por la vía normal daría siempre cero. Devuelve dos enteros y
    nada más: ni un id, ni un nombre.
  - **Las dos listas viven en UNA sola ruta**, `/perfil/[username]/[lista]`,
    porque son la misma pantalla con otro `p_tipo`. Quién puede verlas lo
    decide `lista_seguimientos`: solo de un perfil **público** o del tuyo —de
    uno privado su lista de seguidores es suya, el mismo criterio que su
    biblioteca— y sin bloqueos. Aquí no se comprueba nada: si no vuelve nada,
    no se enseña nada, y eso no distingue «no tiene» de «no puedes verlo».
- **ESTA PANTALLA SE ABRE AHORA SIN CUENTA**, y eso había que arreglarlo: un
  perfil público se lee sin sesión, así que aterriza gente de fuera y se
  encontraba una **barra inferior de cinco pestañas que la mandaban a
  `/login`**, que es una pared, no una navegación. Ahora hace lo mismo que
  `Pantalla` desde el 26-12-2026: la marca arriba y, al pie, por dónde entrar.
  `MarcaLibbook` y `PieSinSesion` **se exportan** en vez de copiarse, que es
  el error que ya se pagó con el `<dialog>` de compartir (§12).
- **Perfil → Editar gana el bloque «Privacidad de tu cuenta»** con los tres
  interruptores reales, juntos: **tipo de perfil**, **salir en el directorio**
  (`discoverable`) y **salir en buscadores** (`indexable`).
  - **El tipo de perfil NO SE PODÍA CAMBIAR desde la app hasta hoy**: nacía en
    `'contacts'` y ahí se quedaba. Al abrir Libbook hacía falta la puerta de
    vuelta, o la apertura no tendría marcha atrás.
  - La interfaz ofrece dos, `public` y `contacts`. `private` sigue en el enum
    y en `can_view`, y si alguien lo tiene puesto desde la base se respeta:
    sería un perfil que ni sus seguidores ven. Es **§4.6 invertido**.
  - **Con el perfil privado, «salir en buscadores» va deshabilitado y se
    guarda como `false` a la fuerza**, y no es cosmético: el navegador **no
    manda los campos deshabilitados**, así que llegaría `off` de todas formas
    — pero además es la verdad, porque un perfil privado no se puede leer sin
    sesión y ningún robot la tiene. Así el valor guardado no depende de cómo
    se pintó el formulario.
  - **NO se añade «mantener mis notas personales privadas»**, que venía en la
    propuesta: ya lo están siempre y no se puede desactivar (§3). **Un
    interruptor que no se puede apagar es mentira.** Va en texto fijo.
- **«Lo que dicen tus contactos» pasa a «Lo que dicen otros lectores»**, y
  **sin tocar una línea de autorización**: `src/lib/resenas-contactos.ts` ya
  consultaba con el cliente del usuario y ya resolvía los nombres con
  `tarjetas_de_perfil` (§4.17) justo porque una lectura pública puede ser de
  alguien que no es contacto tuyo. En cuanto hay lecturas públicas, aparecen
  solas. **Es la idea que §4.23 dejó anotada como «hoy no es posible», y sale
  gratis.**
- **El enlace `/i/{usuario}` deja de mandar una solicitud y pasa a seguir**,
  aceptado al momento si el perfil es público. Quien invita recibe «te sigue»
  en vez de una solicitud que atender.
- **El registro dice qué será público** antes del botón, junto al aviso de los
  términos, y dice a la vez que se puede cerrar: un aviso sin salida es una
  advertencia, no información (§9).
- **La pestaña de la barra inferior pasa de «Contactos» a «Personas»**, y el
  icono no cambia. **El 02-01-2027 pasa a «Comunidad» (§4.25)**, y la ruta
  sigue siendo `/contactos` por lo mismo.

### Actividad: Siguiendo y Descubrir

Tres pestañas donde había dos. **`/actividad` a secas sigue siendo
«Siguiendo»**, que es lo que había en esa URL: quien tenga la pestaña abierta
no cambia de sitio. `?tab=avisos` intacto.

- **Descubrir** es lo **público** y reciente de toda la app, de quien sea. Dos
  vistas nuevas, `descubrir_altas` / `descubrir_lecturas`, gemelas de las del
  feed con una condición cambiada: `visibility = 'public'` en vez de
  seguimiento, y fuera lo propio y lo de quien ya sigues, que está en la otra
  pestaña. **`security_invoker = true`**, como las de hoy, así que la RLS de
  `user_books`/`reading_sessions` sigue decidiendo y la matriz no se mueve
  (§4.8).
- **Reaccionar y comentar funcionan igual sobre lo que salga ahí**, y ese es
  **el único sitio de todo este cambio donde se amplía quién puede ESCRIBIR**:
  `private.feed_alta_visible` / `feed_lectura_visible` ganan la rama pública,
  con sus casos pgTAP. `can_view` sigue delante de todo, que es lo que corta
  con un bloqueo.
- **Hasta hoy una pestaña de descubrimiento habría salido vacía siempre**,
  porque no existía nada público que enseñar. Es la mitad de lo que la
  apertura hace posible.
- El estado vacío de «Siguiendo» ya no lleva al directorio sino a
  **Descubrir**: quien ve esa pantalla no tiene a quién seguir, y ahora hay
  dónde encontrarlo sin buscar por nombre.

### Buscadores

- **`profiles.indexable boolean not null default true`**, con su interruptor.
  Sin trigger de inmutabilidad: es una preferencia del dueño, el mismo
  razonamiento que `discoverable` (§4.23).
- **`src/app/robots.ts` y `src/app/sitemap.ts`, que no existían.** El sitemap
  lleva las fichas de libro (catálogo, público de siempre) y los perfiles
  **públicos e indexables**, y se consulta **con el cliente del usuario, no
  con la clave de servicio**: para un robot es `anon`, así que RLS recorta.
- **`robots: { index: false, follow: false }` por defecto en el layout raíz**,
  y opt-in explícito en las cinco pantallas que se comparten: las cuatro
  legales y la ficha de un libro. Hasta hoy **ninguna pantalla lo declaraba**,
  y eso era un descuido que este cambio vuelve peligroso.
- Las dos defensas **no se solapan**: `Disallow` impide entrar, el `noindex`
  impide indexar la URL si el robot llega por un enlace de fuera. Lo que de
  verdad protege sigue siendo RLS.
- **Y FUERA DEL DOMINIO CANÓNICO LOS DOS SE CIERRAN ENTEROS**: `robots.txt`
  devuelve `Disallow: /` y el sitemap, nada. Hacía falta y lo creó este mismo
  cambio: un preview de Vercel tiene su propia URL y **desde el 30-12-2026
  está sin protección de despliegue** (§2), porque había que dejar entrar al
  OAuth de Meta. Sin la guarda serviría `Allow: /` y un sitemap con **586
  URLs, los perfiles de gente real incluidos**, bajo un dominio que nadie ha
  elegido — y dos copias de cada ficha compitiendo con la buena en Google.
  - **Se mira el host, no `VERCEL_ENV`**, y no es indiferente: esa variable se
    queda en `production` en un despliegue de producción de **cualquier** rama,
    y lo que distingue al canónico es la dirección, que es justo lo que se
    está escribiendo ahí.
  - **Resto conocido**: las cinco pantallas con `index: true` lo siguen
    declarando también en un preview, así que un robot que llegara a una por
    un enlace externo podría indexarla. Cerrarlo del todo pide condicionar el
    `index` en seis ficheros o mover `metadataBase` al canónico; con nadie
    enlazando URLs de preview, no sale a cuenta hoy.

### Textos legales, y el banner

Un texto legal que no recoge lo que la app hace, miente (§9).

- **`/privacidad`** cuenta los tres niveles, que lo público se ve **sin
  cuenta** y puede salir en buscadores, los tres interruptores, **que las
  cuentas existentes se abrieron** y que lo `private` siguió privado, y que
  las notas personales no se publican nunca. El apartado del **art. 9 RGPD**
  —lo que uno lee revela religión, ideología, orientación o salud— pasa de
  importante a **crítico**, porque hasta hoy eso solo lo veían los contactos.
- **`/terminos`** gana un párrafo sobre qué significa publicar en abierto.
- ~~**El banner de Inicio** (`banner-apertura.tsx`) lo cuenta y enlaza a los
  ajustes.~~ **BORRADO el 02-01-2027 (§4.25), tras un día**: cuenta cómo estaba
  Libbook antes, que solo le interesa a quien estaba. Lo que decía: **no
  pregunta: informa.** Se descarta **para siempre**, al revés
  que los otros dos, que vuelven a los 30 días: un aviso de un cambio que ya
  ocurrió no tiene por qué repetirse. Cede el paso a los otros dos al revés
  que de costumbre: este va **primero**.

### Verificación

Suite pgTAP **195 casos**, aplicada con `supabase db push --remote` y leída
con `resumir.sed` (§3), nunca por la última línea del CLI. `npx tsc --noEmit`,
`npx eslint src --max-warnings=0` y **`npm run build`**.

**Los scripts, hechos el 01-01-2027.** Esta línea decía que faltaban; se
reescribe. `smoke65` es nuevo y cubre lo único que la apertura hizo posible y
nadie había probado: que «Descubrir» trae lo público de un desconocido y
«Siguiendo» no, que ahí se puede **reaccionar y comentar** —el único sitio de
todo el cambio donde se amplía quién puede ESCRIBIR—, que «Lo que dicen otros
lectores» sale en la ficha firmado con su nombre y no con «alguien», y que lo
privado no se cuela por ninguna de las dos vías. Los ocho del repaso
(`smoke12`, `16`, `43`, `44`, `53`, `54`, `59`, `61`) están portados y en
verde, con `seguir-a.js` en lugar de `pedir-contacto.js`.

### LO QUE ENCONTRARON, QUE ES A LO QUE VAN

**Dos fallos de producto**, ninguno visible en `tsc`, `eslint` ni `npm run
build`:

- **Un aviso que nadie sabía describir tumbaba la pestaña entera.**
  `KindNotificacion` no tenía `"seguidor"`, el valor que la base emite desde
  la migración del seguimiento. Y como el `switch` de `describeNotificacion`
  es exhaustivo **sobre ese tipo**, no faltaba un caso a ojos del compilador:
  faltaba en la realidad. La fila no se sabía describir y con ella se caía la
  lista, así que un aviso de mensaje que **sí estaba en la base** no se veía.
  Lo cazó `smoke53`. **La lección**: un `switch` exhaustivo sobre un tipo
  escrito a mano no protege de un valor nuevo del enum de la base; solo
  protege de lo que el tipo ya conoce.
- **Las listas de Personas no pasaban `volverA`** al botón de seguir, así que
  cancelar una solicitud desde «Siguiendo» te sacaba de la lista y te dejaba
  en el perfil del último. Es justo lo que §4.23 arregló para las solicitudes
  y aquí se había quedado sin pasar. Lo cazó `smoke61`.

**Y cuatro trampas de la batería**, que no eran del producto:

- **18 scripts tenían un `registrar` local QUE SE LLAMABA A SÍ MISMO** desde
  que se migró al alta por clave de servicio (29-12-2026): recursión infinita
  y `RangeError`. Ninguno se había lanzado desde entonces, que es justo lo que
  §9 advierte de una batería parada. Se renombra el import y las llamadas
  locales quedan intactas.
- **`button:has-text("Comentar")` casaba también el disparador del modal**,
  porque `has-text` va por **substring y sin distinguir mayúsculas** y el
  libro de `smoke54` se llama «Hilo de comentarios …»: «comentar» está dentro
  de «comentarios». El `.first()` coge el disparador —la tarjeta entera es un
  `<button>` desde el 28-12-2026—, se abre el modal del libro y el `textarea`
  no aparece nunca. **Nombre exacto con `getByRole`** donde el texto pueda ser
  prefijo de otro.
- **`button[type="submit"]` coge el PRIMERO del documento**, y hoy hay uno
  antes que no se ve, dentro de un `<dialog>` cerrado: Playwright espera
  eternamente a que sea visible. Por texto.
- **Biblioteca pasó a rejilla con modal** el 28-12-2026: la tarjeta ya no es
  un enlace con el título. Se abre el modal y se va por «Ver ficha completa».

**Y una trampa propia, al escribir `smoke65`**, que conviene no repetir: un
libro **privado no se puede fabricar desde la ficha**. La visibilidad de un
libro sale del perfil al darlo de alta y ya no se cambia desde la app (§12);
el toggle de la ficha es el de la **lectura**. Hay que bajar
`default_visibility` a privado, dar el alta, y volver a subirlo.

## 4.25 Menos números, menos pasos: el repaso del 02-01-2027

Rama `instagram`, en preview, **sin tocar producción**. Migración
`20270110000000_semana_y_sugerencias.sql`. Suite pgTAP de 195 a **201** casos.
**Ninguna política existente cambia**; lo que se añade es una función acotada
más y un parámetro a otra.

### Los recuentos públicos se retiran de la pantalla, no de la base

«Libros de la semana» (§4.19) y «Lo más leído» (§4.23) enseñaban **cuánta
gente** había terminado cada libro. Se quita.

- **El motivo es el mismo que ya se avisó el 18-12-2026 al construirlo**: con
  20 personas en la beta, un «top» sale con recuentos de 1 y 2, y un «leído
  por 1 persona» debajo de una portada dice que aquí no hay nadie. Entonces se
  decidió mantenerlo; hoy, con los números delante, se decide lo contrario.
  **Más adelante, con volumen, puede volver**: es una prop de
  `src/components/mas-leidos.tsx`, no una migración.
- **El número sigue viajando y eso es deliberado**: es lo que ordena la lista.
  Lo que se fue es `cuantosLoLeyeron`, el helper que lo convertía en texto.
- **Las dos funciones de la base no se tocan** (`libros_de_la_semana`,
  `libros_mas_leidos`): siguen devolviendo `work_id` y un entero, siguen sin
  devolver ni un id de usuario ni un nombre, y un bloqueo sigue sin filtrarlas
  (§4.19). Esto es una decisión de pantalla.

### `libros_de_la_semana(p_limite)` y diez libros en vez de cinco

Cinco portadas en un carrusel se acaban antes de empezar a mirar. Ahora son
**10**, con el mismo tope de 50 que su hermana.

- **Se borró y se recreó, no se añadió el parámetro con `default`.** Añadirlo
  habría dejado **dos funciones vivas** —la de cero argumentos y la de uno— y
  la llamada sin argumentos sería ambigua. Mismo cuidado que con
  `private.notificar` el 15-12-2026 y con `comentarios_de_eventos` el 20-12.
- El **caso 102** de la suite comprobaba la firma y pasa a
  `'public.libros_de_la_semana(int)'`: se reescribe, no se silencia.

### `public.personas_sugeridas(p_limite)`: a quién seguir

**Décimo** caso del patrón de §4.13, §4.16, §4.17, §4.19, §4.23 y las dos de
§12: `security definer`, escrita y probada en la base, nunca una excepción en
el frontend. Devuelve `username`, `display_name`, `bio`, la **ruta** del
avatar, el **vínculo** que ya tienes y `en_comun`.

- **Por qué hace falta una función y no una consulta.** El directorio de
  personas (§4.23) solo sirve a quien ya sabe a quién busca: hay que escribir
  tres letras. Quien acaba de llegar no tiene tres letras que escribir. Y
  contar libros en común exige leer la biblioteca de otros, que RLS acota: por
  la vía normal el número sería siempre el de uno mismo.
- **Los mismos límites que `buscar_personas`**: fuera uno mismo, fuera quien
  ya sigues, fuera quien se ha quitado del directorio (`discoverable`) y fuera
  los bloqueos **en los dos sentidos**. Sin parámetro de identidad: solo
  cuántas filas.
- **`en_comun` dice cuántas, nunca cuáles**, y solo cuenta obras con
  `visibility <> 'private'`. Es la misma vara que los recuentos públicos
  (§4.19): un número agregado no es una ventana a la estantería de nadie.
- **El orden es `en_comun` y luego azar estable por día**
  (`md5(id || uid || current_date)`). **`random()` no vale**: la función es
  `stable` y ahí no se puede llamar. El azar por día hace además que la lista
  no se baraje al recargar, que es lo que haría imposible volver a encontrar a
  alguien que se vio hace un minuto.
- **Qué NO devuelve**: ni correo, ni `profile_visibility`, ni
  `default_visibility`, ni `share_activity`, ni nada de su biblioteca.
- **Dónde se pinta**: en `/buscar?tipo=personas` sin texto escrito (antes ahí
  no había nada), debajo cuando la búsqueda no encuentra a nadie, y en la
  pestaña **«Siguiendo»** de Comunidad **solo con menos de 10 seguidos** — en
  cuanto hay gente, su sitio lo ocupa la lista. Una sola fila
  (`FilaPersona`) compartida por las dos pantallas, para que no diverjan, que
  es lo que le pasó a «Me lo apunto» (§12).
- Casos **196-201**: no se sugiere a uno mismo; no sale quien ya sigues; se
  respeta `discoverable` y vuelve al volver a encenderlo; un bloqueo filtra en
  los dos sentidos; `anon` no puede ejecutarla.

### El modal de un libro: cuatro estados en rejilla y una × arriba

- **Los cuatro estados van en rejilla 2×2 con su icono** (`REJILLA_ESTADOS` y
  `BOTON_ESTADO`, `src/components/botones.ts`): Lo he leído (check), Lo estoy
  leyendo (libro abierto), Lo tengo pendiente (reloj), Me lo apunto (corazón).
  Eran cuatro píldoras apiladas, y apiladas no se distinguen de un vistazo:
  hay que leerlas. `IconoCheck` es nuevo; los otros tres ya estaban.
- **Se fue «Añadir valoración y reseña»**, que era un quinto botón y llevaba a
  otra pantalla. Eran **seis** botones en un modal que existe para decidir de
  un toque (§4.23).
- **El pie dice «Reseña y valoración» cuando el libro ya es tuyo** y «Ver
  ficha completa» cuando no. Es la misma ficha y el mismo enlace: lo que
  cambia es **a qué vas**. Sobre un libro que no tienes, a mirarlo; sobre uno
  que ya tienes, a contar qué te pareció — que es justo lo que el botón
  retirado hacía, devuelto al sitio donde no estorba.
- **La × va arriba a la derecha, en los CUATRO `<dialog>` de la app**
  (`src/components/cerrar-modal.tsx`): el del libro, compartir, invitar y
  «Lleva Libbook contigo». El botón «Cerrar» del pie se retira: ocupaba una
  fila entera de la pila de acciones para no hacer nada que la × no haga.
  Escrito **una vez** y no cuatro, que es el error que ya se pagó con el
  `m-auto` (§12).
  - **No es un icono dibujado, es el carácter ×** a 19 px. Se llegó a escribir
    un `IconoCerrar` en `iconos.tsx` y se borró: dos líneas cruzadas en SVG es
    exactamente lo que ese carácter ya es.
- **El `cerrarModal` de la batería** pasa a buscar por `aria-label`
  (`getByRole('button', {name:'Cerrar'})`), que es lo que sigue siendo verdad
  con la × sin texto.

### «Cuéntamelo con tus palabras» ya no se pliega

La caja de §4.22 vivía plegada tras un enlace, y plegada no la encuentra
nadie: quien no da con su libro por el título se va sin añadirlo, que es el
cuello de botella que esa caja vino a atacar (§8).

- **Siempre desplegada**, con el rótulo «¿No lo encuentras? Cuéntamelo con tus
  palabras» — que dice **cuándo** sirve, no solo qué es. Se fue el estado
  plegado y el «Ahora no».
- **El ejemplo del `placeholder` va entero**: estaba cortado a media frase y
  un ejemplo a medias no enseña el formato. Ahora dice las cuatro cosas que el
  extractor sabe sacar: libro, autor, valoración, de qué va y cuándo se leyó.
- **El micrófono es el del teclado del móvil y el texto lo dice.** No hay
  botón de micrófono en Libbook y no lo va a haber (§4.22: el audio no sale
  del teléfono y la app nunca lo ve). Lo que faltaba era decirlo: quien no ve
  un micrófono en su teclado está en un ordenador, y ahí ese botón no existe
  — no es un fallo de la app y ahora se explica en vez de dejar buscando.

### Comunidad, no Personas

La pestaña de la barra inferior y el título de la pantalla pasan de
**«Personas»** a **«Comunidad»**. Es el tercer nombre de esa pestaña
—«Contactos» hasta el 01-01-2027, «Personas» ese día— y **la ruta sigue
siendo `/contactos`**, por lo mismo de siempre: hay enlaces repartidos por los
chats de la beta y lo pegado en un chat no se corrige solo (§4.24, §12).

### «Mis autores favoritos» en círculos

Era una lista con un botón «Buscar más títulos» al lado de cada nombre. Pasa a
**carrusel de círculos**, como las caras de las personas, con el nombre a dos
líneas y «N libros» debajo, y **la cara entera enlaza** a `/buscar?q=<autor>`
— que es lo que hacía el botón, así que el botón sobra.

- **NO hay fotos de autor y no las va a haber hoy**: `persons` guarda nombre y
  país, nada más, y §6 prohíbe descargar imágenes en masa. Queda el monograma,
  que es lo mismo que se ve de una persona sin foto. Si algún día entra una
  fuente de retratos, el componente ya está.

### Actividad: «Comentar» a la derecha

El disparador de comentar iba debajo de las reacciones, en su propia línea.
Ahora comparte fila con ellas y se va **a la derecha** (`ml-auto`), con el
bocadillo de `IconoMensaje` delante. Al abrirse, la caja se queda la fila
entera (`w-full`), que es lo que ya hacía en las notificaciones (§4.15).

- `Comentarios` gana una prop `aLaIzquierda` en la que `EventoActividad` le
  pasa las reacciones, en vez de pintarlas fuera: así las dos piezas comparten
  una sola fila y no hay que coordinar dos componentes hermanos para que no se
  pisen. En `compacta` (la portada) las reacciones siguen solas, porque ahí no
  hay caja de comentar.

### Lo demás, corto

- **El banner de la apertura se borró** (`banner-apertura.tsx`, §4.24, y sus
  dos usos). Duró un día. Explicaba cómo estaba Libbook **antes**, y eso solo
  le interesa a quien estaba; a quien llega hoy le cuenta un cambio que no ha
  vivido. Los otros dos banners recuperan su turno sin tocar nada, porque era
  este el que iba primero.
- **`/instagram` gana abajo «Libros de la semana» y «Lo más leído»**
  (`SeccionesDescubrimiento`, un solo componente que las pinta las dos y
  descuenta lo repetido). Esa pantalla se quedaba en un callejón: conectas,
  importas, y ya. Y el subtítulo pasa a decir qué hace —«Transfiere
  automáticamente a Libbook tus reseñas de libros de Instagram»— en vez de
  nombrar la integración.
- **En «Lleva Libbook contigo» se invierten los dos botones** (§12): instalar
  la app en morado de marca y «Activar notificaciones» en gris. Instalar es el
  paso que habilita al otro —en iPhone literalmente (§4.15)—, así que el
  énfasis va donde está el primer paso.
- **El banner de destino de `/buscar` dice otra cosa.** Decía «Lo que elijas
  se añadirá a X», que dejó de ser verdad el 31-12-2026, cuando los cuatro
  estados pasaron a guardarse de un toque desde el modal (§4.23): ya no hay
  una lista predeterminada. Ahora dice «Vienes de X. Al guardar un libro
  eliges en qué lista entra.»

### El logotipo de Instagram, el de verdad

El botón «Continuar con Instagram» llevaba un glifo **a trazo blanco**, y el
comentario que lo justificaba decía que el degradado «habría metido tres
colores nuevos en la paleta (§12) y convertido ese botón en lo más llamativo
de la pantalla». **Se reescribe, no se silencia**: el razonamiento era
correcto sobre la paleta y se equivocaba sobre el logotipo. Un glifo a trazo
blanco **no es la marca de Instagram**, es un dibujo parecido, y un botón de
«entrar con» se reconoce justamente por la marca. Decisión del titular.

- **Los cinco colores NO entran en la paleta**: viven dentro del degradado,
  que es de otro, igual que la G de Google lleva sus cuatro desde el principio
  y nadie los ha usado en ninguna otra parte.
- **Es un `radialGradient` con el foco fuera del cuadrado, por abajo a la
  izquierda**, que es como lo define su guía de marca. Un lineal a 45° se le
  parece y **aplana el amarillo**.
- **`IconoInstagram` (`iconos.tsx`) NO se toca y sigue a línea.** Allí es uno
  de los tres iconos de «las tres puertas para añadir un libro», hermano de
  buscar y del micrófono y los tres en morado: colorear uno de tres en una
  lista lo destaca sin que haya nada que destacar. Son dos cosas distintas —
  una representa a la marca, la otra señala una tarea.

### El repaso del modal y de la entrada por Instagram (02-01-2027, por la tarde)

- **LA «×» LLEVABA TODO EL DÍA ARRIBA A LA IZQUIERDA, EN LOS CUATRO MODALES**,
  y es el fallo más instructivo de la jornada. `CerrarModal` se escribió como
  `` `${PULSABLE} absolute right-[10px] top-[10px]` ``, y **`PULSABLE` empieza
  por `relative`**. Las dos clases fijan `position`, y **cuál gana no lo
  decide el orden en el atributo `class` sino el orden en la hoja de
  Tailwind**, donde `relative` va después de `absolute`. O sea que el botón
  nunca llegó a ser absoluto: se quedaba en el flujo, arriba a la izquierda.
    - **Ni `tsc` ni `eslint` ni `npm run build` dicen nada**, porque el string
      de clases es perfectamente válido. Leyendo el código se ve `absolute
      right-[10px]` y se da por hecho que está a la derecha — que es justo lo
      que hice antes de medirlo.
    - **Lo cazó una medida**, no una lectura: `smoke64` compara ahora el
      `boundingBox` de la «×» con el del modal (x=34 en un modal de 22 a 368).
      Es el mismo tipo de fallo que mandó el `sr-only` de `Estrellas` 118 px
      fuera de la pantalla (§12, 29-12-2026): un `position` que no es el que
      uno cree.
    - **El arreglo parte `PULSABLE` en dos**: `HUNDIDO` es el efecto solo
      (`transition active:scale-[0.97] disabled:cursor-not-allowed`) y
      `PULSABLE` sigue siendo `relative` + eso. `CerrarModal` usa `HUNDIDO`.
      Así ningún botón posicionado vuelve a heredar un `relative` que no
      pidió, y el resto de la app no cambia.

- **En «Lleva Libbook contigo», la instrucción de instalar va en LILA.** En
  escritorio sin evento, en iPhone y dentro de otra app, **instalar no se
  puede disparar por código**: lo único que cabe es decir cómo se hace a mano.
  Eso se pintaba en una `Nota` gris, así que el modal entero se leía **sin una
  sola cosa destacada** y sin saber qué había que hacer. Ahora esa nota —y los
  tres pasos de iOS— llevan el lila de acento de §12 (`#EDE7FB` con contorno
  `#DAD2F8`). **El botón de avisos sigue en el gris secundario**, que es la
  decisión del mismo día: sin la app instalada no llega ningún aviso, así que
  el realce va en el primer paso. `smoke64` comprueba que hay algo en lila.

- **Entrar con Instagram lleva a Inicio, no a `/instagram`.** Quien entra por
  ahí **no va a conectar nada**: ya está conectado, que es lo que acaba de
  pasar, así que soltarlo en la pantalla de conectar es dejarlo en una tarea
  hecha. En Inicio tiene arriba «Tus reseñas de Instagram» con el botón de
  buscarlas. **Vincular la cuenta desde dentro** —el otro camino del mismo
  callback— sigue volviendo a `/instagram`, porque de allí salió.

- **Y esa sección sube por encima de los dos banners.** Los banners son
  **ofertas** (instálatela, invita a alguien) y esto es una **tarea tuya** que
  ya está esperando. Quien acaba de entrar con Instagram aterriza justo ahí.

### Las tres trampas de la batería, que no eran del producto

- **`pulsarEnLibro` esperaba el POST de `obtenerSinopsis`.** Esa acción de
  servidor (§12, 28-12-2026) sale **de la misma URL y con el mismo método**
  que la acción que guarda el libro, así que un `waitForResponse` por URL
  casaba con la primera que pasara. El libro **sí** se guardaba; la prueba
  seguía antes. Se apuntan las peticiones en vuelo **antes** del clic y se
  descartan. Mordió en `smoke48` y en `smoke63`, y en este último además hizo
  pasar por verde un caso que no probaba nada.
- **La suite pgTAP reventaba entera por 22 perfiles `bob_*` en producción**,
  dejados por la batería: `buscar_personas('bob')` devolvía más de una fila y
  el subquery del caso fallaba con `21000`. Los casos **165-169** pasan a
  acotarse por el **id del fixture**, no por el texto. Una suite que corre
  contra una base llena no puede afirmar nada sobre «la fila que devuelve».
  Por lo mismo, el caso **199** tuvo que darle a Alice un libro de Omar: con
  20 filas de tope, el fixture tenía que subir por `en_comun` para salir.
- **`npm start` seguía sirviendo el build anterior.** Media hora buscando en
  el código un texto que sí estaba escrito. Tras `npm run build` hay que
  **matar el servidor y relanzarlo**; si no, lo que se prueba es lo de antes,
  y el síntoma —un selector que no encuentra nada— no apunta a eso ni de
  lejos.

### Verificación

`npx tsc --noEmit`, `npx eslint src --max-warnings=0` y **`npm run build`**,
los tres limpios. Migración aplicada con `npx supabase db push --remote`.
Suite pgTAP **201 casos**, leída con `resumir.sed` (§3) y **todos en verde**.
Scripts afectados y comprobados uno a uno: `smoke17`, `19`, `29`, `40`, `45`,
`47`, `48`, `55`, `56`, `57`, `60`, `62` y `63`.

## 5. Flujo principal de usuario

1. Barra de búsqueda (título, autor o ISBN): buscar y dar de alta son el mismo flujo, no dos pantallas separadas.
2. **Hecho.** `/buscar` consulta **siempre las dos fuentes y a la vez**: la base propia (`search_works`, o la edición exacta si lo escrito es un ISBN válido) y Google Books, en un `Promise.all` porque son independientes y así tarda lo que la más lenta y no la suma. Lo de fuera va **debajo** de lo propio, nunca lo sustituye, y se quitan los títulos que ya salen arriba para no enseñar el mismo libro dos veces. Si no hay nada en ninguna parte, se ofrece el formulario manual con el título ya puesto.
   - **Se busca por una PARTE del título, no solo por el título entero** (20-12-2026, `supabase/migrations/20261231030000_search_works_titulos_largos.sql`, casos 129-131). Fallo real de la beta: alguien tenía **Maldita Roma** en su biblioteca, lo buscaba y **no salía**; en su lugar salía *Maldito Karma*, y la app le ofrecía añadir un libro que ya tenía.
     - **La causa no era el chip "En tu biblioteca" ni `obrasEnMiBiblioteca`**, que es donde se miraría primero: era que `search_works` **no devolvía la obra**. Google guarda el título entero, con subtítulo y colección, así que en el catálogo esa obra se llama `Maldita Roma (Serie Julio César 2): La conquista del poder de Julio César`, y `similarity()` **normaliza por la longitud de las dos cadenas**: comparar 12 caracteres contra 74 da poco por mucho que una contenga a la otra. Medido contra producción: **0,236 para el libro exacto y 0,350 para *Maldito Karma***, con el umbral en 0,3. El bueno se quedaba fuera del `where` y el que no tenía nada que ver entraba.
     - **No era un caso raro.** De las 108 obras que había en bibliotecas, 23 tenían título de más de 40 caracteres y **6 no se encontraban** escribiendo su parte corta: *La Historia Interminable*, *Roma soy yo*, *Les Misérables*, *Misión olvido*, *Neurociencia para educadores* y la propia *Maldita Roma*. Tras el arreglo, 23 de 23.
     - **El arreglo es `strict_word_similarity` (operador `<<%`) SUMADO, no en sustitución**, y esa distinción es lo importante: mide cuánto se parece lo escrito a la **mejor porción** del título, respetando límites de palabra y sin penalizar lo que venga detrás (vale 1,0 en el caso de arriba). El `where` solo gana un `or`, así que **nada de lo que salía antes deja de salir** y la tolerancia a erratas, que es lo que aporta `similarity`, se conserva entera. El `score` pasa a ser el mayor de cuatro medidas en vez de dos: solo puede subir, y coloca delante la coincidencia exacta.
     - **El caso 130 es el candado contra cambiar un operador por el otro**: comprueba que buscando "Maldita Roma" sigue saliendo *Maldito Karma*, que entra **solo** por la rama vieja (similarity 0,35 > 0,3; strict_word_similarity 0,40 < 0,5). Si alguien sustituye en vez de sumar, salta.
     - **Mínimo de 3 caracteres** para la rama nueva: con una o dos letras, `<<%` engancharía media biblioteca. Por debajo se busca como siempre.
     - **No toca la autorización.** El filtro que esconde las altas manuales sin verificar (`20261215000000`) es un `and` aparte y se aplica a la rama nueva igual que a la vieja; lo vigila el **caso 131**, que es el 36 por la puerta nueva. `works` se lee con `works_select using (true)`: esto es catálogo, no datos de nadie. **Ninguna política cambia.**
     - **El índice sirve tal cual**: `works_original_title_trgm` y `works_title_es_trgm` son GIN con `gin_trgm_ops`, que soporta `<<%` además de `%`.
     - **Al escribir las pruebas, cuidado con el default de `works.data_source`**, que es `'user'` sin verificar: los tres fixtures nuevos van como `'catalog'` a propósito, porque si no el filtro de arriba los escondería y las tres pruebas darían cero **sin probar nada**. Pasó al primer intento.
     - **Y hubo que desempatar, el mismo día** (`20261231040000_search_works_desempate.sql`, caso 132). Al sumar `strict_word_similarity`, buscar "Patria" pasó a dar **tres resultados empatados a 1,0** —"Patria", "Patria: (basado en la novela homónima de Fernando Aramburu)" y "For la Patria: Politics and the Armed Forces"—, y con un empate el orden que devuelve PostgreSQL es **arbitrario**. Ahora el `order by` lleva, tras el score, la **longitud del título ascendente** y el id: entre dos coincidencias igual de buenas gana la más ajustada, la que no arrastra subtítulo ni colección, y de paso el orden pasa a ser **determinista**, que es lo que una prueba necesita para poder afirmar algo.
     - **Lo cazó la batería, no el repaso a mano**, y conviene saber por qué: `smoke33`, `smoke34` y `smoke39` buscaban **"Patria Aramburu"**, se quedaban con el primer resultado y después comprobaban avisos contra el texto literal `«Patria»`. Con el ranking nuevo gana el título que contiene **las dos** palabras, que es **mejor resultado, no peor**: no había nada roto, la prueba daba por supuesto qué elegiría el buscador. Se arregló donde estaba el fallo: `anadir-desde-buscar.js` expone ahora el título que ha añadido y las tres pruebas lo usan, de modo que **una prueba de notificaciones ya no depende del orden del buscador**.
     - **El "resto conocido" de la comparación por título exacto se arregló el 26-12-2026, y hubo que arreglarlo porque pasó.** Decía que la deduplicación de lo que viene de Google compara el título **exacto** (`trim` + minúsculas), así que una variante del mismo libro con otro título saldría además del de casa, y que arreglarlo pedía normalizar como `claveDeTitulo`, con el riesgo de ocultar un volumen distinto de la misma serie. **Se quedó corto por los acentos**: `loloortega` tenía `Jason` (Mark Knowles, con ISBN) y añadió `Jasón` — dos volúmenes **distintos** de Google, así que la deduplicación de `catalogo-alta.ts` (ISBN-13 y después `external_identifiers`) tampoco podía cazarlo, y `Jason ≠ Jasón` dejaba pasar al filtro de la búsqueda. Duplicado en producción, y nada avisó.
       - **El arreglo es `normalizarTitulo`, una función NUEVA, no `claveDeTitulo`**, y la distinción es justo el riesgo que estaba anotado arriba: `claveDeTitulo` corta por `": "`, así que "Harry Potter: la piedra filosofal" y "Harry Potter: la cámara secreta" dan la misma clave — con ella, el segundo **desaparecería de los resultados y no se podría añadir**. `normalizarTitulo` solo pasa a minúsculas, quita acentos y signos y aprieta espacios; `claveDeTitulo` la llama al final, así que las dos comparten la parte suave y solo la de recomendaciones corta. Efecto secundario deliberado: `"Spider-Man"` pasa de `"spiderman"` a `"spider man"`, que compara mejor.
       - **Y el chip pasa a cubrir los resultados externos**, que es lo que de verdad faltaba: "En tu biblioteca" salía de `obrasEnMiBiblioteca`, que solo mira **obras de casa**, así que un resultado de Google no podía llevarlo nunca — y son justo esos los que crean duplicados. Ahora se coteja además por título normalizado contra tu biblioteca (`misLibrosPorTitulo`, `src/lib/duplicados.ts`, tope de 500 filas, indexando `title_es` **y** `original_title`).
       - **Avisa, no impide, y es deliberado**: dos libros distintos pueden llamarse igual. El aviso nombra cuál tienes y enlaza a su ficha ("Ya tienes «Jason», de Mark Knowles. Si no es el mismo libro, puedes añadirlo igual"), y "Añadir" sigue estando. Bloquear dejaría sin poder añadir una edición legítima.
       - **No toca autorización**: los títulos de tu biblioteca se leen con **tu** cliente, que RLS ya acota a lo tuyo. **Ninguna política cambia.**
       - **Queda un resto de verdad**: esto compara **títulos**, no obras, así que no caza un duplicado que además esté traducido o titulado de otra manera. Para eso haría falta cotejar por autor o fusionar con `works.merged_into`, que existe y aquí no se usó.
   - **Una sola lista, sin decir de dónde sale cada resultado** (19-12-2026). Había dos secciones con titular, "En Libralia" y "En el catálogo de Google Books", y a quien busca eso no le dice nada: el libro es el mismo venga de donde venga. **Lo que sí hay que decir es si ya lo tienes**, y decirlo *antes* de entrar en la ficha, que era la única forma de enterarse: la fila lleva el chip lila **"En tu biblioteca"** y entonces no ofrece "Añadir". Sale de `obrasEnMiBiblioteca`, con el cliente del usuario. El orden no cambia —lo propio primero— porque de lo propio sabemos el autor, la portada y si ya es tuyo.
     - Lo de casa tampoco traía portada ni autor (`search_works` solo devuelve título y año): se piden aparte con `buscarPortadas`/`buscarAutores`, las mismas de Actividad, sobre catálogo público. Así todos los listados se leen igual (§12) y `FilaLibro` acepta ahora **href opcional**, porque un resultado de Google todavía no tiene ficha a la que enlazar.
   - **El formulario de alta se despliega en la propia fila, y al guardar se vuelve a /buscar** (19-12-2026, `src/app/buscar/resultado.tsx`). Elegir un resultado eran **dos pantallas y dos cargas**: primero la ficha, donde se elegía la lista, y después `/libros/[id]/leido`. Pero a buscar se va a guardar un libro, no a visitar su ficha. Ahora "Añadir" abre ahí mismo el formulario entero —estado, fecha opcional, valoración, reseña, nota personal y visibilidad— y al guardar se cierra y se vuelve a la lista, a la misma fila.
     - **No es un modal** (§5.8 sigue en pie): es la lista la que crece, así que no hay scroll propio ni botón atrás que interceptar.
     - **Es el mismo formulario, no una copia.** `LeidoForm` recibe ahora su `action` ya atada, y `compacto` le quita la cabecera (la fila de arriba ya pinta portada, título y autor) y baja el `<h1>`, que si no habría uno por resultado. La acción nueva, `guardarDesdeBusqueda`, solo **resuelve la obra** —la de casa por su `work_id`, o la del catálogo, que hay que crear— y a partir de ahí llama a `registrarLectura`, con sus validaciones, su recorte de visibilidad y su `volver` de siempre. **No decide nada de privacidad.**
     - **El ancla la pone el servidor, no el formulario**: un resultado de Google se guarda y entonces pasa a ser un resultado de casa, con otra fila y otro id, así que el `#r-…` que llevara el formulario ya no existiría al volver y se aterrizaría arriba del todo. `guardarDesdeBusqueda` reescribe el hash con el id definitivo.
     - **`anadirDesdeCatalogo` se borró**: una acción de servidor exportada sigue siendo un endpoint aunque ya no la llame nadie.
   - **"Ver más resultados" trae de verdad más, y te deja donde estabas** (19-12-2026). Pedía 34 a Google y, tras quitar las ediciones repetidas del mismo título, quedaban poco más que los 10 de la primera vuelta; y además devolvía al principio de la página. Ahora el tope es **60**, que son **dos consultas** (Google no da más de 40 por consulta: la segunda va con `startIndex=40`), las dos en paralelo y las dos cacheadas 24 h. Medido: de 19 resultados se pasa a 49. Y el enlace lleva el ancla de la última fila, con `IrAlAncla` dentro de la lista por lo de siempre (§12): dentro de un `<Suspense>` el `<li>` todavía no existe cuando el navegador busca el ancla.
   - **Sin sesión se redirige a `/login`**, como Biblioteca y Actividad: ahí no se puede hacer nada sin cuenta.
   - Antes solo se preguntaba a Google con menos de 3 resultados propios, y por encima había que pulsar "Buscar también en Google Books" (`?externo=1`). Se quitó el 14-12-2026: escondía detrás de un enlace justo el caso en que lo de casa no servía. Las respuestas de Google se cachean 24 h y son iguales para todo el mundo, así que buscar siempre no multiplica la cuota como parecería.
   - **10 resultados externos**, y un botón "Ver más resultados" (`?mas=1`) que pide 30, solo cuando Google ha llenado el cupo (si devolvió menos de los pedidos, no hay más que enseñar). El máximo de Google Books por consulta es 40.
   - El campo de búsqueda lleva `key={q}` y `autoComplete="off"`. Sin lo primero, React reutiliza el mismo nodo entre búsquedas y `defaultValue`, que solo se aplica al montar, deja el término anterior sobre los resultados nuevos; sin lo segundo, el navegador restaura el valor al volver atrás y pasa lo mismo al revés.
   - Elegir un resultado externo lo guarda en nuestra base (`data_source = 'catalog'`) y lo añade a la biblioteca: `src/lib/busqueda-actions.ts` + `src/lib/catalogo-alta.ts`, que es el único sitio donde se escriben altas de catálogo con `service_role`.
   - No se duplica: antes de insertar se busca la obra por ISBN-13 y, si no lo hay, por `external_identifiers` (proveedor + id del volumen).
   - `/buscar?estado=lo_quiero|pendiente|leido` fija a qué pestaña de la biblioteca va lo que se elija; sin `estado` se va a la ficha para elegir allí. Los botones "+ Añadir" de Biblioteca ya lo pasan.
3. El ISBN (`/libros/por-isbn`) sigue siendo una entrada rápida aparte, con su propio alta por catálogo; no se fusiona con la búsqueda por título. Se lee **de una foto**, con `<input type="file" accept="image/*" capture="environment">`: eso abre la cámara del sistema, que enfoca de verdad, hace macro y entrega varios megapíxeles, y no pasa por `getUserMedia`, así que tampoco depende de su permiso. La foto se decodifica en el navegador con ZXing; si el primer intento falla se reintenta con la imagen reducida a 1600 px, porque su binarizador trabaja por bloques de 8 px y con barras muy anchas pierde el contraste local.
   - **El escaneo en vivo se ha retirado** (14-12-2026). Leía el código del `<video>` con `getUserMedia` + ZXing y pasaba la prueba automática con una cámara falsa, pero no funcionaba en un móvil de verdad: depende de que el aparato enfoque a la distancia a la que hay que ponerse para que se vean las barras finas, y muchas cámaras de móvil no bajan de los diez centímetros. Se intentó arreglar (restringir formatos, pedir más resolución, `focusMode: continuous`, tocar para reenfocar) y siguió fallando. No se vuelve a intentar sin un aparato delante con el que reproducirlo: una prueba con cámara sintética no demuestra nada aquí.
4. Agrupadas por obra, no por edición (una obra por fila).
5. Ficha del libro: datos, portada, autor.
6. Tres CTA: **Lo quiero** (wishlist), **Pendiente** (comprado sin leer) y **Leído**.
7. Solo con "Leído": valoración (medias estrellas) y reseña, **opcionales**, y selector de visibilidad. **La fecha de fin también es opcional** (14-12-2026): un libro se marca como leído **sin fecha** salvo que se encienda el interruptor "Sé cuándo lo terminé", que entonces propone hoy y no deja ir al futuro. Antes venía puesta a hoy, y mucha gente no recuerda cuándo terminó un libro: una fecha inventada ensucia las estadísticas por año. `finished_on` ya era nullable y Estadísticas ya contaba esas lecturas como "sin fecha". El mismo interruptor está en la ficha, así que la fecha se puede añadir o quitar después; `guardarLectura` solo la toca si la lectura está terminada (si no, el campo ni se pinta y un formulario sin campo no debe borrar nada) y rechaza una fecha anterior a `started_on` antes de que salte el `check` de la base.
   - **La cabecera del formulario lleva portada y autor, no solo el título** (18-12-2026). Visto en la beta: se busca un libro, se elige "Leído" y se hace el alta entera **sin haber visto nunca la portada**, porque esta pantalla solo pintaba un `<h1>` con el título. Desde la búsqueda es justo donde más falta hace —no has visto el libro en ningún momento, y un título suelto no confirma que elegiste el que querías, sobre todo con los títulos larguísimos que devuelve Google ("Patria: basado en la novela homónima de…")—. Se pinta **siempre**, no solo viniendo de la búsqueda: desde Actividad o desde la estantería de un contacto sobra, pero ramificar por el origen sería más código para enseñar menos. La portada la pone `PortadaLibro`, la misma de todos los listados (§12), y el título baja de 25 a 21 px para que quepa al lado. Lo vigila `smoke17`.
     - **Que un resultado salga sin portada no es un fallo**: Google no devuelve `imageLinks` para todos los volúmenes, y nosotros no descargamos portadas (§6). Ahí queda el icono gris, que es lo que ya se veía en cualquier otra lista.
   - **Excepción desde el 17-12-2026: si el libro estaba en "Leyendo", la fecha viene marcada y puesta a hoy.** Ahí sí se sabe: acabas de decir que lo has terminado. Preguntar "¿sabes cuándo lo terminaste?" y anunciar "se guardará sin fecha" justo después de pulsar "Lo he terminado" se contradecía solo. El interruptor sigue estando, para quitarla o corregirla; lo que cambia es de qué lado empieza, y solo en ese caso. Se deduce de `reading_status`, sin parámetro nuevo en la URL.
8. Desde la biblioteca de un contacto se puede **añadir** un libro a la propia, con los mismos dos botones que Actividad (ver §12). Ninguno sale si ya lo tienes, si es tu propio perfil o si no hay sesión.
   - **Se vuelve a la pantalla de la que saliste, y a la misma fila** (17-12-2026, `src/lib/volver.ts`). Hasta hoy los cuatro caminos que llevan al formulario de "Leído" acababan en `/libros/<id>`, que solo es el sitio correcto cuando vienes de ahí: desde Actividad o desde la estantería de otro te sacaba de la lista que estabas recorriendo. Ahora cada pantalla pasa `?volver=` con el ancla de su fila (`#ev-<id>`, `#libro-<id>`), y "Cancelar" vuelve al mismo sitio que "Guardar", que si no te deja fuera por otra puerta.
   - **Hay que revalidar la ruta de destino, y no es decorativo**: al volver a la MISMA ruta de la que saliste —que es justo lo que se busca— el `redirect` con `#ancla` solo mueve el scroll, así que la lista seguía ofreciendo "Me lo apunto" sobre un libro que ya era tuyo. Sin señal de que haya pasado nada, lo natural es volver a pulsar.
   - **Limitación conocida, en "Sus lecturas" (`/contactos?tab=lecturas`)**: ahí el repintado inmediato **no** funciona y el botón se queda hasta que se recarga o se navega. El motivo es que `revalidatePath` ignora la query y el Router Cache del cliente guarda por URL completa; se probó `revalidatePath(ruta, 'layout')` y no lo arregla (y rompe otras cosas). **El dato es correcto** —el libro entra en la biblioteca— y la acción es un `upsert`, así que pulsar otra vez no hace daño. Arreglarlo bien pide convertir ese botón en cliente con `router.refresh()`, que es un cambio aparte. En Actividad y en la estantería de un contacto, donde la ruta no lleva query, sí se repinta al momento.
   - **`volver` se filtra en el servidor, porque sale de la URL.** Sin filtrarlo sería un open redirect de manual: bastaría un enlace `…/leido?volver=https://otracosa` para que la app, tras guardar, mandase fuera de Libbook a alguien con sesión. `rutaInternaSegura` solo acepta rutas internas y rechaza `//`, `/\`, esquemas y caracteres de control. Lo vigila `smoke45`, que prueba los dos casos de escape además del camino normal.
   - **Es navegación entre pantallas, no un diálogo superpuesto** (decisión del 17-12-2026). El formulario lleva estado, valoración, reseña, nota, fecha y visibilidad, y a 390 px en un modal queda comprimido con scroll propio; además la app se instala como PWA y en un modal hay que interceptar el botón atrás del sistema o cierra la pantalla entera. Los modales se reservan para acciones de un toque.
9. **Quitar un libro de la biblioteca** (14-12-2026): al final de la ficha, plegado y con confirmación, porque borra también las lecturas de ese libro (valoración, reseña y nota personal) por el `on delete cascade` de `reading_sessions`. La política `user_books_delete` ya existía y solo deja borrar lo propio: no se tocó privacidad.
10. **El formulario avisa cuando lo que vas a guardar es una relectura** (18-12-2026). `registrarLectura` cierra la lectura abierta si la hay y, si no, **abre una nueva**: así se registran las relecturas (§5.11). Pero nada lo decía, y volver a pasar por el formulario de "Leído" añadía una lectura más por sorpresa — pasó en la beta, con dos "Terminó de leer" del mismo libro con 25 segundos de diferencia en el feed de los contactos. Ahora, cuando el libro ya tiene una lectura terminada y ninguna abierta, el rótulo dice **"Añadir una relectura"**, un recuadro explica que la anterior se queda como está con su valoración y su reseña (con la fecha en que se terminó, si la hay), y el botón pasa a **"Guardar relectura"**. **No impide nada**: una relectura de verdad tiene que poder registrarse, y el chip de la ficha ya decía "Volver a leer".
11. El estado es un ciclo, no un botón único: la ficha muestra el estado actual y permite cambiarlo. Existen también "Leyendo" y "Abandonado". Relectura = nueva `reading_session`.

## 6. Catálogo externo

- Fuentes: Open Library (sin clave) y Google Books (API key). Valorar más adelante fuentes españolas (BNE, base del ISBN) y Wikidata. Revisar licencias.
- **Open Library como reserva en la búsqueda por título: evaluado, no construido.** Su `search.json` encuentra bien los libros españoles (6/6 en la prueba, incluidos contemporáneos) y da ISBN-13 más a menudo que Google, pero agrupa por obra y mezcla los datos de todas sus ediciones: devuelve editorial equivocada (Picador para "Patria", Knopf para "El infinito en un junco") e idiomas como `spa/ita/eng`. Serviría solo para **cobertura** cuando Google no devuelve nada, mostrando título, autor, año y portada, y pidiendo después los datos buenos por ISBN con la consulta que ya existe. Pendiente de decidir si merece la pena.
- **Open Library como reserva para las portadas: medido y descartado** (14-12-2026). Cuando Google no trae portada, la obra se queda con el icono de libro. Se evaluó pedirle la portada a `covers.openlibrary.org/b/isbn/<isbn>-L.jpg?default=false` y se probó contra los **6 únicos libros reales sin portada** que hay en la base (los 196 del recuento total son casi todos altas manuales de cuentas de prueba): **4 dieron 404, 1 redirige a archive.org y devuelve 0 bytes, y solo 1 dio una imagen de verdad**. Una llamada externa más por alta, con su caché y su manejo de errores, para arreglar un libro de seis: no sale a cuenta. Si algún día hay muchas obras sin portada y son de gente real, se vuelve a medir antes de construir nada.
- **Las portadas del catálogo se revisan contra el servidor** (27-12-2026, `scripts/revisar-portadas.mjs`, ensayo por defecto y `--escribir` para escribir). Hace **dos cosas a la vez**, y van juntas porque son la misma pregunta hecha al mismo servidor —"¿qué imagen hay de verdad detrás de esta URL?"—: borra las que no existen y deja guardada la versión grande donde el proveedor la sirve.
    - **Lo que destapó el problema fue el carrusel.** `editions.cover_url` guarda la URL que dio el proveedor y el alta no comprueba que sirva una imagen (§6, no descargamos portadas). **Open Library responde SIEMPRE 200 y, sin cubierta, devuelve un GIF transparente de 1×1 de 43 bytes**: la imagen "carga" (`naturalWidth === 1`) y no se ve nada. A 50×70 era un hueco que no se notaba; a 104×146 es un rectángulo blanco. Encontradas **18 de 536**.
    - **Y lo contrario: 128 px era poco.** Google devuelve `zoom=1`, que son 128 px de ancho, y una tarjeta de 104 px en un móvil a 3x necesita 312: la portada salía estirada. `zoom=2` da 300×421 por 16 KB.
    - **Pero el zoom NO se puede subir a ciegas, y esto es lo importante de la ficha.** En los volúmenes de Google **sin vista previa**, `zoom=2` devuelve su imagen gris de **"image not available"** en vez de la cubierta. Se intentó primero subirlo al pintar, desde `src/lib/portadas.ts`, y **cambiaba portadas buenas por el cartel** — se cazó al mirar una captura de "Estás leyendo", no leyendo el código. La señal para distinguirlo es limpia y está medida sobre 14 portadas: **la cubierta llega como `image/jpeg` y el cartel como `image/png`** (12 JPEG, 2 PNG, y las 2 eran justo las que no la tienen).
    - **Por eso la decisión se toma en el script y se guarda en la base**, y `portadas.ts` **ya no reescribe ningún zoom**: pinta lo que hay, que es lo comprobado. Allí solo quedan las dos correcciones que no hay que preguntarle a nadie: `http` → `https` (una imagen en claro dentro de una página `https` no la carga nadie) y `edge=curl` → `edge=none` (la esquina doblada que a 300 px se come un trozo de la cubierta).
    - **Se mide DESCARGANDO y contando los bytes, no por cabeceras**, y esto costó un susto que conviene no repetir: la primera versión usaba `HEAD` y `content-length`, y dio **379 rotas de 536**. Eran buenas casi todas. Open Library redirige a `archive.org`, que **no manda `content-length` en un HEAD**, y **`Number(null)` en JavaScript es `0`, no `NaN`**, así que portadas de 12 a 65 KB se leían como "respuesta vacía". Se cazó comprobando cuatro a mano antes de escribir nada. Misma lección que el `\r` de los ISBN de Open Library: **una tasa de fallo absurda es más probable que sea un fallo propio que un hecho sobre el proveedor**.
    - **Un fallo de red NO borra una portada**, igual que no borra una suscripción push (§4.15): esas quedan "sin comprobar" y se vuelven a pasar.
    - **Una obra nueva seguirá entrando a `zoom=1`** hasta que se vuelva a pasar el script, igual que pasa con las categorías y las páginas. **Y hay portadas que son pequeñas y no se pueden agrandar**: las de Open Library ya vienen al mayor tamaño que tienen (`-L.jpg`, unos 300-500 px, pero alguna da 128) y no entienden de `zoom`.
    - **Ninguna política cambia**: `editions_select` es `using (true)` porque es catálogo, y el `grant update ... to service_role` ya existía del 27-12-2026 (§9).
- **Las portadas las sirve Libbook, no el navegador de cada uno** (28-12-2026, `next/image` + `src/components/imagen-portada.tsx` + `src/lib/portadas.ts`). **Esto NO deroga el "no descargar portadas" de este mismo apartado**, que prohíbe bajarse el catálogo entero por lotes y guardarlo: aquí Vercel pide una portada **una vez, cuando alguien mira ese libro**, la guarda en caché y la sirve ya convertida. No hay descarga masiva, no hay copia en nuestra base y `editions.cover_url` sigue siendo la única fuente.
    - **El motivo está medido, y es que las cabeceras de los proveedores son malas y no podemos cambiarlas**: Google manda `private, max-age=86400` (24 h) y Open Library `public, max-age=10800` (3 h). Y lo peor: **ninguno de los dos manda `ETag` ni `Last-Modified`**, así que al caducar el navegador **no puede revalidar** y se baja la imagen entera otra vez. Una portada no cambia nunca.
    - **Pesa además que 397 de las 518 portadas (el 77 %) son de Open Library**, que es justo la peor: 3 h, sin ETag, 27-38 KB y **dos redirecciones** hasta `archive.org` por delante. Medido sobre Inicio: ~575 KB la primera vez y **~1,5 MB al día** para quien abra la app por la mañana, por la tarde y por la noche. Ahora: una petición al proveedor por portada, guardada **un año** (`minimumCacheTTL`), en AVIF/WebP al tamaño que de verdad se pinta (~9 KB en vez de 30).
    - **Cuidado al medirlo, que me costó dos equivocaciones el mismo día.** La primera lectura de Google dio `max-age=30` y la de Open Library `max-age=10800`: la de Google era **el cartel gris de «image not available»** (`image/png`, 9 KB) y la de Open Library era **un 503**. Las cabeceras de un error no son las de la imagen. Hay que medir sobre portadas del catálogo que de verdad devuelvan `image/jpeg`.
    - **`imageSizes` baja de ocho anchos a cuatro** (`64, 128, 256, 384`). Vercel cobra por **transformación distinta** (Hobby: 5.000/mes), así que cada ancho de más es una copia de más de cada portada. Con estos, los cuatro tamaños que pinta la app —50 en las listas, 88 en la ficha, 104 en los carruseles, 128 en el escáner— caen en 64/128/256. El 384 se queda por la ilustración de las pantallas sin sesión, que mide 312: sin él saltaría a `deviceSizes` y pediría 640 px para pintar 312.
    - **La lista de hosts vive en `portadas.ts` y `next.config.ts` la importa**, para que no haya dos. Y **`<ImagenPortada>` comprueba el host antes**, porque si llega uno que no está en `remotePatterns` **`next/image` lanza en tiempo de ejecución** y tumbaría la pantalla entera por una imagen: entonces cae a un `<img>` normal, que es como se pintaba toda la app hasta hoy.
    - **Hubo que corregir TRES páginas legales, porque afirmaban lo contrario** (§9): `/privacidad` decía «tu navegador se conecta directamente a Google», `/cookies` listaba las portadas como una de sus cuatro conexiones a dominios ajenos (ahora son tres) y `/aviso-legal` decía «Libbook no descarga ni aloja las portadas». **El cambio mejora la privacidad** —el navegador deja de conectarse a Google y a Internet Archive, que dejan de ver la IP de cada usuario—, pero un texto legal que no recoge lo que la app hace, miente.
    - **Qué NO pasa por aquí, a propósito**: las **fotos de perfil** (`avatar.tsx`, `foto-perfil.tsx`), que van firmadas y caducan en una hora —`minimumCacheTTL` de un año sobre eso sería un desastre—, y el **`og:image`** de compartir, que lo pide el robot de WhatsApp una vez y no el navegador de nadie.
    - **Resto conocido**: hay portadas de Google que solo existen pequeñas (las 55 que el script de revisión dejó en `zoom=1`), y `next/image` **no amplía**. Se sirven nítidas a su tamaño real y no más.
- **Open Library también se cachea 24 h, como Google** (28-12-2026). Era **la única llamada al catálogo sin caché**, y desde Next 15 lo que no se marca no se cachea: cada escaneo de un código de barras le pegaba una petición nueva, justo al proveedor que esta sección señala por tener límites bajos. La caché es del servidor y compartida, así que dos personas que escanean el mismo ISBN el mismo día son una sola petición.
- **El navegador nunca llama directamente a las APIs externas.** Todo pasa por rutas/servicios del servidor ("catalog service") que normalizan, deduplican y guardan en nuestra base lo que el usuario elige.
- Respetar límites: Open Library pide identificarse con User-Agent y tiene límites bajos por defecto; cachear siempre. Verificar los límites actuales en su documentación.
- Guardar siempre procedencia (proveedor, id externo). Las portadas: guardar `cover_provider` y `cover_url`, **no descargar en masa**.
- Un LLM NO es fuente de datos bibliográficos. Solo en fase 4: leer fotos de portada, normalizar géneros a la lista cerrada, detectar duplicados difíciles. Lo que genere un LLM se marca `data_source = 'llm'` y `verified = false`. Con límite diario por usuario.
- Antes de elegir proveedor principal: prueba con ~200 ISBN reales (50 españoles contemporáneos, 50 clásicos, 50 infantil/juvenil, 50 traducidos) midiendo título, autor, editorial, idioma y portada.
- Búsqueda por título: `buscarPorTituloEnGoogleBooks` en `src/lib/catalogo/google-books.ts`, solo Google Books (no Open Library), varias opciones para elegir. Por ISBN sigue siendo Open Library primero y Google Books de reserva. Todas las consultas van con `country=ES` y cacheadas 24 h.
- Google ordena según dónde esté el servidor: desde Vercel (París) la traducción al inglés sale por delante del original español. Se pide poco margen sobre lo que se enseña y se reordena **después de recortar**, subiendo `language === 'es'`. Pedir muchos más resultados para reordenar fue un error: metía libros sin relación por delante. El reordenado solo arregla los casos en que Google etiqueta bien el idioma; en producción se ha visto que no siempre lo hace. Pendiente de mejorar si molesta en la beta.
- Muchos volúmenes de Google Books **no traen ISBN-13** (comprobado: "La sombra del viento", "Harry Potter y la piedra filosofal"). Se guardan igual: `editions.isbn13` es nullable y la obra queda identificada por `external_identifiers`. No se descarta un resultado por no tener ISBN.
- Las portadas se muestran desde `books.google.com` con la URL guardada (no se descargan, CLAUDE.md §6). Efecto secundario a tener en cuenta: en la pantalla de resultados el navegador del usuario pide esas imágenes a Google.
- **Categorías (lo que la base llama géneros): las pone el catálogo, y desde el 27-12-2026 se repasan a mano.** En las altas de catálogo no se eligen: se leen de `volumeInfo.categories` de Google y se traducen a la lista cerrada de `genres` con el diccionario de `src/lib/catalogo/categorias.ts`, que es **el único sitio donde vive esa traducción** para que la misma etiqueta dé siempre el mismo resultado. Lo que no está en el diccionario se descarta: mejor sin categoría que mal categorizado. **Máximo 3 por obra, y la primera es la principal**: el orden lo da `work_genres.position` (§12), no el que devuelva la base. No es normalización con IA: eso sigue siendo fase 4.
  - **Las materias de Open Library se descartan a propósito.** Medido sobre 15 libros españoles: Google da categoría traducible en 10 y Open Library solo en 2, y en esos 2 **se equivoca** ("Rayuela" como novela negra por sus materias "Fiction, thrillers, suspense"; "La ladrona de libros" como historia e infantil). Mezcla género, tema, idioma y formato sin distinguirlos. Como por ISBN responde Open Library primero, `buscarEnCatalogo` le pide a Google **solo las categorías** (una llamada más, cacheada 24 h).
  - **La calidad de Google NO era "9 de 10", y hubo que medirlo para verlo** (27-12-2026). Esta línea decía eso, con "Los asquerosos" como el único fallo, y **se reescribió, no se silenció**: el recuento sobre producción dijo otra cosa. De las **397** filas de `work_genres`, **215 eran «Novela» (54 %)** y **75 «Infantil» (19 %)**, mientras que **«Ciencia ficción», «Terror», «Filosofía» y «Cuento» estaban a cero**, lo cual es imposible con 619 obras. Y de los **7** libros «Infantil» que alguien tenía en su biblioteca, **6 estaban mal**: «Patria», «Cometas en el cielo», «Un mundo sin fin», «Novela de ajedrez», «El prisionero del cielo» y «Los asquerosos». El único acertado lo decía en el título. Otros errores reales: «Purga» (Oksanen) como **Divulgación científica**, «El Libro de buen amor» como **Historia**, «En una tierra libre» como **Ensayo**.
    - **Las dos causas son distintas y hacían falta las dos.** La primera: **`'juvenile fiction': 'infantil'`**, una línea del diccionario. Google usa `Juvenile Fiction` como cajón BISAC para casi todo lo que no etiqueta como adulto, así que esa línea sola explica el 86 % de error, **y seguía produciéndolo en cada alta nueva**: arreglar solo los datos habría devuelto el problema en un mes. Se quitó, junto a `juvenile nonfiction` y `juvenile literature`; las **específicas** (`juvenile fiction science fiction`, `… fairy tales folklore`, `… readers chapter books`) se quedan, porque ahí Google sí dice de qué va el libro. Efecto conocido: un infantil de verdad puede quedarse sin categoría en un alta nueva, y se arregla en la siguiente tanda de revisión.
    - La segunda: **no había dónde meter la novela histórica**, que es media biblioteca de los usuarios (Falcones, Posteguillo, Asensi, Follett, Maeso de la Torre, Eslava Galán). Por eso «Novela» era el cajón de sastre. **La lista pasó de 18 a 36 categorías** (`20270101000000_categorias_revisadas.sql` y `supabase/seed.sql`), con 18 nuevas: Novela histórica, Thriller y suspense, Aventuras, Humor, Erótica, Psicología, Autoayuda, Salud, Religión, Política, Empresa, Viajes, Cocina, Arte, Deporte, Educación, Naturaleza y Tecnología. Y **el diccionario se corrigió donde mentía**: `religion` y `political science` y `business economics` iban a `ensayo`, `psychology` y `nature` y `computers` a `divulgacion`, `historical fiction` a `novela` y `thriller` a `novela-negra`.
    - **No se renombró ni se borró ninguna de las 18 anteriores**, y no es cosmético: el filtro de Biblioteca compara por `name_es` (`/biblioteca?categoria=Novela`), así que un renombrado rompería los enlaces ya repartidos.
    - **«Clásicos» se queda y convive con el género real** (decisión expresa). No es un género, es una etiqueta transversal: «El perro de los Baskerville» es a la vez policíaca y clásico y hasta hoy tenía que elegir. **Nunca es la principal**, y el script lo rechaza si alguien lo intenta.
  - **La revisión a mano, y por qué NO es la fase 4** (27-12-2026). Las categorías se repasan una por una leyendo título y autor, y el resultado vive en **`scripts/categorias-revisadas.csv`**, versionado, con el título escrito en cada línea para que el diff se pueda leer y corregir **antes** de aplicarlo. Lo aplica `scripts/aplicar-categorias.mjs` (ensayo por defecto, `--escribir` para escribir), que es **idempotente** y valida el CSV entero contra la base antes de tocar nada.
    - **No hay ninguna llamada a ningún modelo en producción ni dato bibliográfico generado**, así que no es la normalización con IA que §6 reserva a la fase 4 y no lleva `data_source = 'llm'`: es trabajo editorial volcado a un fichero versionado, como corregir en Supabase Studio pero auditable y re-ejecutable. Eso **deroga** el "se corrige en Supabase Studio" que decía esta línea: a mano, libro por libro, no escala y no deja rastro.
    - **Lo que no se reconoce con seguridad no se inventa: se descarta con «-»**, que en el CSV significa «se ha mirado y no le encaja ninguna». Fueron 4 de 132: dos libros generados que Google sirve como obras ("resúmenes no oficiales" firmados por alguien que no es el autor) y dos que no se identificaron.
      - **Se les quita la categoría que traían de Google, y es deliberado**: si una obra queda marcada como revisada **y** conserva una categoría que nadie ha verificado, la marca certifica algo que no se ha comprobado y deja de significar nada. O se verifica, o se quita. Si algún día se identifican, se cambia el «-» por su categoría y se vuelve a pasar el script.
      - Ese estado —revisada y sin ninguna categoría— es justo el que `completarCategorias` dice respetar, y **hasta el 27-12-2026 no se podía ni crear**: el script exigía al menos un slug. Era una incoherencia entre lo que el código prometía y lo que las herramientas sabían producir.
    - **Qué falta se pregunta con `scripts/pendientes-de-categorizar.mjs`** (solo lee), no releyendo el CSV. Sin él, la marca protegía los **datos** —Google no repisa lo revisado— pero no el **trabajo**: la tanda siguiente empezaría releyendo las 132 obras ya hechas para averiguar cuáles faltan. Descuenta los fixtures de la batería («Ancla libro 1 c04b0», «Cara 9zpm1»), separa lo que tiene alguna persona de lo que no, y con `--csv` escupe las líneas listas para pegar. Al cerrar la **segunda** tanda del 27-12-2026 dice **0 pendientes**, sin más: no queda ninguna obra sin revisar en todo el catálogo.
    - **Hecho el 27-12-2026: 132 obras** (128 con categoría y 4 descartadas) — las 118 que están en la biblioteca de alguna persona real, más 10 de las que solo tenían cuentas de prueba. **De las 71 obras de ese segundo grupo solo 10 eran libros**: el resto son fixtures de la batería de Playwright («Ancla libro 1 c04b0», «Cara 9zpm1»). Esos **no se tocan**, y no es dejadez: «Libro con generos» y «Libro stats uno/dos» llevan categorías puestas **a propósito** por los scripts que prueban Estadísticas, y quitárselas los rompería. Esa primera tanda dejó «las ~426 obras de catálogo que no tiene nadie, para otra tanda», y **esa otra tanda se hizo el mismo día**: ver abajo.
    - **Y el mismo 27-12-2026, las 375 restantes**, que eran las del catálogo que no tiene nadie —el número real era 375, no 426: la diferencia son los 113 fixtures, que `pendientes-de-categorizar.mjs` ya descuenta—. **Quedan 0 obras sin revisar en todo el catálogo.** De ellas, **136 estaban vacías** y **178 tenían algo mal o incompleto**; 2 se descartaron con «-» (un «cuaderno de lectura» sobre *Rayuela* y un «and El viaje: una historia de…» firmado por quien no es el autor, los dos de los que Google sirve como obras).
      - **Vuelve a salir el mismo patrón de `juvenile fiction`** que motivó quitar esa línea del diccionario, y aquí con libros que nadie confundiría: ***El Marciano*, *Macbeth* y *Neuromante* estaban como «Infantil»**, y *El Hobbit* como «Cómic». También *Versos del Capitán* (Neruda) como «Novela», *Una vendetta y otros cuentos* (Maupassant) como «Divulgación científica» y *Vieja escuela* (Jeff Kinney) como «Ensayo».
      - **El reparto después**: «Novela» baja del 54 % al **27 % como principal** (137 de 507 filas), «Novela histórica» sube a 63, y de las 28 categorías en uso **ninguna se queda a cero como principal**. Las 8 sin usar (Erótica, Salud, Religión, Cocina, Arte, Deporte, Naturaleza, Tecnología) no son un fallo: el catálogo de la beta es casi todo ficción, y existen para cuando entre lo demás.
      - **«Clásicos» sale 2 veces como principal y NO es una excepción colada**: son los fixtures «Libro con generos», que tienen sus tres categorías a `position: 0` porque nacieron antes de que la columna existiera, y a los que no se toca a propósito (arriba). El script sigue rechazando que nadie lo ponga de principal.
      - **El emparejamiento posicional título↔categoría es frágil y hay que verificarlo**, no suponerlo: en el primer bloque se coló una línea de más y descolocó 15 obras (*Perramus* se quedaba con la categoría del *Diario de Greg*). Se caza en un segundo con `paste` de las dos columnas, y por eso el CSV lleva el título escrito en cada línea.
    - **`works.categories_reviewed_at` es la marca**, y lo que hace es **frenar a Google**: ni `completarCategorias` ni `asegurarCategorias` tocan una obra que la lleve, aunque se haya quedado **sin ninguna** categoría. Sin eso, decidir que a un libro no le encaja ninguna no se podría sostener: la siguiente visita a su ficha lo repoblaría con lo que dijera Google, que es quien lo etiquetó mal. Ver §9.
  - Una obra que ya estaba en la base no pasa por el alta, así que `completarCategorias` (`src/lib/catalogo-alta.ts`) se la pone al vuelo si no tiene ninguna. Para lo que ya existía hay `scripts/rellenar-categorias.mjs` (ensayo por defecto, `--escribir` para escribir, `--todas` para las que no están en ninguna biblioteca; gasta una llamada a Google por obra). Ejecutado el 14-12-2026 sobre las 10 obras que estaban en bibliotecas. **Desde el 27-12-2026 ninguna de las dos toca una obra con `categories_reviewed_at`.**
  - El único sitio donde se eligen a mano es el alta manual (`/libros/nuevo`) y la ficha de una obra `data_source = 'user'` creada por uno mismo: ahí no hay catálogo al que preguntar.
- Altas manuales (`data_source = 'user'`): nacen con `verified = false` y `search_works` no las devuelve a nadie salvo a quien las creó, hasta que se marquen `verified = true` a mano en Supabase Studio (mismo patrón que los `reports`). Las altas por catálogo (ISBN) no se ocultan aunque también nazcan sin verificar: solo se oculta `data_source = 'user'`. Si crece el volumen, valorar un panel de administración dentro de la app en vez de Supabase Studio.

## 7. Wishlist y enlaces de compra

- Los enlaces se **generan a partir del ISBN** (o búsqueda título+autor si no hay ISBN). El usuario NO pega URLs.
- Lista de tiendas en configuración de código (nombre, plantilla de URL, código de afiliado opcional). Botón "Comprar en…" con varias tiendas y una tienda preferida en el perfil. Incluir librerías independientes.
- Enlaces directos con `rel="sponsored noopener"`. Sin redirecciones propias para contar clics ni ocultar enlaces.
- ~~Fase 1: enlaces sin afiliación~~. **Hay afiliación desde el 21-12-2026**, con la cuenta de Amazon.es `libbook-21`. Decisión del titular, adelantada al "cuando haya tráfico real" que decía esta línea.
- **El enlace se genera en un solo sitio**, `src/lib/compra.ts`, y se pinta con `src/components/boton-comprar.tsx`. La forma es `https://www.amazon.es/s?k=<isbn13>&i=stripbooks&tag=libbook-21`.
    - **Búsqueda, no ficha, y es deliberado.** Con el ISBN se podría construir `amazon.es/dp/<isbn10>`, pero eso solo vale si el ISBN empieza por 978 —los 979 no tienen ISBN-10— y si **esa** edición está en Amazon con ese ASIN. Cuando no lo está da un 404, que es la peor salida posible desde una lista de deseos. La búsqueda acierta la ficha cuando existe y enseña las ediciones cercanas cuando no.
    - **Sin ISBN se busca por título y autor**, y esa rama **no es un caso raro**: Google Books no devuelve ISBN-13 para todos los volúmenes (§6 nombra "La sombra del viento" y "Harry Potter y la piedra filosofal"). Sin ni título ni ISBN **no se pinta el botón**: antes que un enlace a una búsqueda vacía, ninguno. La primera versión de `smoke56` exigía ISBN siempre y se cayó con el fallback funcionando bien; ahora vigila las dos ramas a la vez, con un libro de cada clase en la misma lista.
    - `i=stripbooks` acota a libros: sin eso, un título corto puede sacar una camiseta.
    - **Solo `tag`, y no los tres parámetros de SiteStripe** (`linkCode=ll2`, `linkId=<hash>`, `ref_=as_li_ss_tl`), que es lo que Amazon pega cuando creas un enlace a mano en su barra. **`tag` es lo único que atribuye la comisión**; los otros tres son telemetría de SiteStripe. Y no se pueden copiar: el `linkId` lo **genera Amazon** por cada enlace creado a mano, mientras que el nuestro se construye al vuelo desde el ISBN del libro que el usuario está mirando — pegar uno fijo agruparía los clics de **todos** los libros bajo un enlace inexistente, que es peor que no ponerlo; y `linkCode`/`ref_` declararían que el enlace salió de SiteStripe, lo cual es falso. Lo único que se pierde es el desglose por enlace en el informe de tipos, no comisión.
    - **Un solo ID de seguimiento, decisión expresa del 21-12-2026.** Se propuso usar tags distintos en "Regálatelo" y "Regálaselo" —los IDs adicionales se crean en el panel de Afiliados, no en el código— para saber si la gente compra para sí misma o para regalar, y **se decidió dejar `libbook-21` para todo**. Si algún día se retoma, es cambiar la constante de `src/lib/compra.ts` por un mapa.
- **Dónde está: en el modal de un libro —siempre—, en las dos listas de deseos y en la ficha** (26-12-2026, ampliado el 28-12-2026 con el modal: §12). "Los quiero" de tu biblioteca y "Los quiere" de la estantería de un contacto, y desde hoy **también la ficha** (`/libros/[id]` y la vista previa de catálogo), siempre, tengas el libro o no.
    - **Esto deroga el "y en ninguna más" del 21-12-2026**, que decía: en "Pendientes" ya lo tienes y en "Mis lecturas" ya lo has leído, así que ahí el botón sería una invitación a comprar algo que ya es tuyo. **Ese argumento valía cuando la ficha solo la veía su dueño.** Desde que es la página que abre **alguien sin cuenta** al recibir el enlace (§12), el lector típico de esa pantalla es justo quien **no** tiene el libro — y era la única pantalla de la app a la que llega gente de fuera sin forma de comprarlo.
    - **En las listas sigue siendo exactamente igual**: no se ha tocado ni dónde se pinta ni qué hace. Lo único que cambia es que la ficha se suma.
    - **Las cuatro páginas legales no cambian**: declaran la afiliación desde el 21-12 (§7, §9). Cambia dónde sale el botón, no qué hace. `NotaAfiliado` se pinta una vez debajo, como en las listas.
- **"Regálaselo" NO depende de que tú no tengas el libro.** Los otros dos botones de esa fila sí (`puedoAnadir`), pero que tú lo tengas no quita que él lo quiera — de hecho es entonces cuando más sentido tiene. Solo exige que la pestaña sea la de deseos y que no sea tu propio perfil. Lo vigila el caso 6 de `smoke56`, con un libro que el probador ya tiene leído.
- **Va a lo ancho y debajo de la fila, no a la derecha con los demás.** En la lista de un contacto competía con "Lo he leído" y "Me lo apunto", y tres píldoras apiladas a 390 px dejaban el título en dos puntos suspensivos. Se hace igual en las **dos** listas aunque en la propia esté solo y cupiera a la derecha: si cada una lo pintara a su manera acabarían divergiendo, que es justo lo que le pasó a "Me lo apunto" (§12).
- **La declaración de afiliado vive en el pie de la app, una sola vez** (29-12-2026). Estaba bajo cada botón de compra —en las dos listas de deseos, en la ficha y, desde el 28-12, dentro del modal de cada libro— y ahí era ruido. **No se puede quitar del todo**: el Acuerdo Operativo del Programa de Afiliados de Amazon exige declararlo de forma clara y visible en el sitio. Lo que sí se puede es no repetirlo, y en `PieLegal` sale en **todas** las pantallas, junto a los cuatro enlaces legales. `NotaAfiliado` se borró.
- **La afiliación se declara, no se esconde**, y eso obligó a **corregir dos páginas legales que afirmaban lo contrario**: `/aviso-legal` y `/terminos` decían "no son de afiliación", escrito el 20-12-2026. Ahora las cuatro lo recogen: el aviso legal y los términos declaran la comisión y que el precio no cambia, `/privacidad` añade Amazon a la lista de terceros —el enlace lleva un identificador de afiliado, **no uno tuyo**—, y `/cookies` explica que la cookie la pone Amazon **en su propio dominio**, así que no entra en la tabla ni necesita permiso previo: Libbook no escribe nada en el equipo al pulsar. Además, `NotaAfiliado` se pinta **una vez al pie de cada lista**, no en cada fila: tiene que leerse antes de pulsar, pero repetida veinte veces sería ruido.
- **La comisión no decide qué se enseña ni en qué orden**, y está escrito en el aviso legal: el enlace se genera sobre el libro que el usuario ya eligió y no hay libros promocionados.
- **Sigue sin haber redirección propia** para contar clics ni para esconder a dónde va el enlace: el `tag` está a la vista en la URL. Es §7 de siempre.
- **Pendiente**: no usar estos enlaces en correos (condición del programa), y revisar las condiciones vigentes de Amazon antes de abrir el registro más allá de la beta.

## 8. Fases

0. Diseño (hecho en gran parte): modelo, matriz de privacidad, prueba de ISBN, wireframes.
1. **MVP privado (hecho)**: registro y login, perfil básico, búsqueda y alta (texto, ISBN, manual), biblioteca, estados, lecturas, valoración (pública, con visibilidad) y nota personal (siempre privada), reseña con visibilidad, géneros, exportar mis datos, borrar mi cuenta.
2. **Beta cerrada (FASE ACTUAL)**: compartir el link de registro con 10–20 conocidos. Medir retención a 1 semana y 1 mes con los campos que ya da Supabase — sin tabla de eventos ni panel nuevo.
   - **La retención se mide por la ÚLTIMA ESCRITURA, no por `last_sign_in_at`** (29-12-2026). Esta línea decía que se midiera con `created_at` de `profiles`, **`last_sign_in_at` de `auth.users`** y `created_at` de `user_books`/`reading_sessions`, y ese campo del medio **es el equivocado**: Supabase solo lo toca al **iniciar sesión**, así que quien tiene la PWA instalada y va refrescando el token se queda congelado en la fecha de su primer día. Medido sobre las 20 cuentas reales: con `last_sign_in_at`, `maripaz` parecía haber vuelto el 27-12 y `manuela` el 22-12; por su última escritura fueron el 26-12 y el 23-12. En otros casos **infla al revés** — alguien que abre la app y no hace nada cuenta como activo.
     - **La señal buena es `greatest()` del último `created_at` de `user_books`, `reading_sessions` y `messages`**, que es lo único que demuestra que alguien **usó** la app y no solo que la abrió. Los otros dos campos de la lista original siguen valiendo: `profiles.created_at` es el día 0.
     - **Acordarse de excluir `is_test`** (§9) o la medida cuenta a la batería de Playwright, que es lo que ya falseó «Libros de la semana» el 29-12-2026.
     - **Primera medición real, 29-12-2026, sobre 20 cuentas**: **5 volvieron otro día** (y una es la del titular, así que **4 personas**), **5 usaron la app solo el día del alta** y **10 no han escrito nunca nada**. Las **seis** altas del 20-12 y las **tres** del 25-12 no dejaron ninguna activa.
     - **Dónde se cae el embudo, y es un dato, no una impresión**: casi todos los que no han escrito nada **sí tienen un contacto aceptado**, o sea que se registraron y aceptaron la invitación. Lo que no llegan a hacer es **añadir el primer libro**. El alta y el enlace de invitación funcionan; el paso siguiente no.
   - Importar CSV de Goodreads: **aplazado**, no se construye todavía. Antes de hacerlo, preguntar a la gente de la beta si usa Goodreads y si le serviría; solo se retoma si hay demanda real.
3. **Social (hecho)**: perfiles públicos, solicitudes de contacto, ver bibliotecas de contactos, bloqueos, reportes (mínimo viable, sin email, se repasan en Supabase Studio) feed (altas + lecturas, con opt-in `share_activity`), reacciones a los eventos del feed (§4.13) notificaciones (§4.15) y comentarios en los eventos de Actividad (§4.16, 15-12-2026; sustituyen al "aplazado" que figuraba aquí), con **respuestas de un nivel** desde el 20-12-2026) **mensajes directos entre contactos** (§4.20, 20-12-2026; estaban en la fase 6 como "solo si la piden") y **avisos push** de mensaje, comentario y solicitud de contacto (§4.15, 21-12-2026). **Instagram** (§4.21, 30-12-2026) está en una rama aparte, en preview: entrar con Instagram e importar las reseñas ya escritas, y en esa misma rama va el **directorio de personas** (§4.23, 31-12-2026), que es lo primero que deroga la decisión de no poder buscar usuarios por coincidencia parcial. **Y el 01-01-2027 Libbook pasa a ser ABIERTO** (§4.24): seguir es unilateral, el perfil nace público, `can_view` deja de ser simétrica y Actividad gana la pestaña «Descubrir». Es lo que hace posible enseñar algo de alguien que no es contacto tuyo, que es lo que §4.23 había dejado anotado dos veces como «hoy no es posible». **"Ha cambiado su foto de perfil" como evento del feed: aplazado** (14-12-2026, decisión expresa). Pedía una tabla de eventos de perfil o una vista nueva sobre `profiles` con su matriz pgTAP, y el feed hoy solo referencia altas y lecturas; se retoma si la beta pide más movimiento en Actividad.
4. Estadísticas, escáner de ISBN con cámara, foto con IA, normalización de géneros, reto anual. **El primer trozo de esto ya está, en la rama `instagram`**: dar de alta un libro contándolo con tus palabras (§4.22, 30-12-2026), que es un LLM leyendo lo que escribe el usuario, no inventando datos bibliográficos (§6).
5. App móvil (Expo).
6. Crecimiento: recomendaciones y clubes. (La **mensajería** salió de aquí el 20-12-2026: está hecha, en fase 3, §4.20.)

**Fuera del alcance de la Fase 1:** contactos, feed, comentarios de terceros, mensajería, IA, estadísticas avanzadas, series y relaciones entre obras (tablas futuras, no rompen nada), recomendaciones, app móvil.

## 9. RGPD y datos

**Los datos están en Londres (Reino Unido), no en la UE — y desde el 28-12-2026 también se procesan allí**, porque las funciones de Vercel se movieron de Washington a `lhr1` (§2). Eso se hizo **por velocidad**, pero tiene un efecto de protección de datos que conviene anotar: hasta ese día **cada petición pasaba por Estados Unidos**, ya que la función que lee la base corría allí. Ahora el tratamiento se queda en el Reino Unido, que es donde ya estaban los datos y donde hay decisión de adecuación. **No cambia lo que dice `/privacidad`** —Vercel sigue siendo una empresa estadounidense y esa página ya lo recoge—, pero sí reduce la exposición real. Si alguna vez se detalla dónde se procesa, es ahí. El proyecto de Supabase es `eu-west-2`, y hasta el 20-12-2026 este documento decía "Región UE" en dos sitios: era inexacto. **No hay que migrar nada**: el Reino Unido tiene decisión de adecuación de la Comisión Europea, renovada en diciembre de 2025 (Decisión de Ejecución (UE) 2025/2574) por seis años, así que la transferencia no necesita cláusulas contractuales tipo. Pero **hay que decirlo en la política de privacidad**, y hay que vigilar esa renovación: si decayera, habría que firmar cláusulas tipo o mover el proyecto, y mover un proyecto de Supabase de región no es un ajuste, es una migración.

Exportar y borrar datos desde el inicio, política de privacidad, consentimiento separado cuando aplique, no tratar una biblioteca como información inocua (reseñas y listas pueden revelar datos sensibles). Borrar un usuario en `auth.users` elimina perfil, libros y lecturas en cascada.

### Textos legales (20-12-2026)

Cuatro páginas, en `/aviso-legal`, `/privacidad`, `/cookies` y `/terminos`, con marco propio en `src/components/pagina-legal.tsx`. **No usan `Pantalla`**: ese marco trae barra inferior y cara de perfil, y estas tienen que leerse **sin sesión**, que es justo cuando alguien las busca. Los enlaces van en el pie de los dos marcos (`Pantalla` y `MarcoAcceso`) y, antes del botón, en el registro.

- **Salen del inventario real del código, no de una plantilla**: las tablas y columnas de `supabase/migrations/`, las tres cookies y el `localStorage` con sus duraciones exactas, y los terceros que de verdad toca la app.
- **No hay banner de cookies, y es correcto**: las cuatro piezas de almacenamiento son técnicas, y el art. 22.2 LSSI-CE las exceptúa. **Deja de serlo en cuanto se añada analítica, Sentry o una pasarela de pago** (§2 las tiene previstas): entonces hace falta consentimiento previo y rehacer `/cookies`.
- **El art. 9 del RGPD tiene apartado propio en `/privacidad`**, y no es relleno: lo que alguien lee puede revelar religión, ideología, orientación sexual o salud. Es §9 de este documento ("no tratar una biblioteca como información inocua") escrito donde el usuario puede leerlo.
- **Dicen lo que la app hace, incluido lo que no hace**: que no hay moderación previa ni reporte de comentarios o mensajes (§4.16, §4.20), que las portadas las sirve Google y por tanto el navegador se conecta a Google, que los enlaces de compra a Amazon **son** de afiliación (§7, desde el 21-12-2026; hasta ese día decían lo contrario y hubo que corregir `/aviso-legal` y `/terminos`) y que la beta puede perder datos.
- **Los datos del titular ya están puestos** (20-12-2026): Manuel Ortega Gallego, NIF 44361039L, `info@libbook.es` (dominio distinto del de la app, `libbook.es`, que tiene MX en Strato — comprobado, recibe correo). **No queda ningún hueco en las cuatro páginas.** El componente `<Pendiente>` (corchetes resaltados en melocotón, para que un dato sin rellenar se vea en pantalla en vez de pasar desapercibido) sigue exportado en `pagina-legal.tsx` aunque ya no lo use nadie: vale para el siguiente dato que haya que dejar a medias.
    - **Se eliminaron a propósito, por decisión del titular**: el domicilio postal, los datos registrales y el delegado de protección de datos. Los dos últimos no aplican —no hay sociedad inscrita ni tratamiento que obligue a DPD (art. 37 RGPD)—, pero **el domicilio sí lo exige la LSSI-CE (art. 10.1.a)**, así que el aviso legal queda incompleto en ese punto. Se avisó. Si no se quiere publicar el domicilio particular, un apartado de correos cumple.
    - **Dos frases afirman ahora algo que no se ha verificado documentalmente**, porque al quitar su marcador se quedaron solas: que las transferencias de Supabase, Vercel, Cloudflare y Google se amparan en cláusulas tipo o en el marco UE-EE. UU. (§6 de `/privacidad`), y el plazo de conservación de bloqueos y reportes, que se fijó en **2 años desde el reporte, o mientras siga activo el bloqueo** — un plazo razonable, no una obligación legal. Conviene guardar los DPA de los cuatro proveedores.
- **Los avisos push obligaron a tocar dos de las cuatro** (21-12-2026, §4.15), por el mismo motivo que la afiliación de Amazon: un texto legal que no recoge lo que la app hace, miente. `/privacidad` añade el dato técnico que se guarda al activarlos —la dirección a la que enviarlos y las claves con las que se cifran, **de ese navegador y no de la cuenta**— y un tercero nuevo, **el servicio de avisos del propio navegador** (Google, Apple o Mozilla según cuál sea), por el que pasa cada aviso **cifrado**: lo entrega y no puede leerlo. `/cookies` suma dos filas a la tabla —el service worker y la suscripción— y pasa de tres situaciones a cuatro. **Sigue sin hacer falta banner**: el service worker no guarda copia de nada (§12) y la suscripción solo existe si el usuario la activa, que es el supuesto de "servicio solicitado expresamente" del art. 22.2 LSSI-CE.
    - `push_subscriptions` cuelga de `profiles` con `on delete cascade`, así que **se va con la cuenta** (§9). **No entra en "exportar mis datos", decisión expresa**: son claves de cifrado de un navegador, no contenido de nadie, y al usuario no le dicen nada que no sepa — si tiene los avisos activados, lo ve en Mi cuenta.
- **Instagram y la inteligencia artificial obligaron a tocar tres de las cuatro** (30-12-2026, §4.21 y §4.22), por el mismo motivo de siempre: un texto legal que no recoge lo que la app hace, miente.
    - `/privacidad` gana **dos apartados de datos y un encargado**. Dice que entrar con Instagram **no da un correo** y que por eso esa cuenta **no se puede recuperar** si se pierde el acceso a Instagram —el coste aceptado de §4.21, escrito donde el usuario puede leerlo antes de elegir—; qué se guarda de cada publicación (texto, enlace, dirección de la imagen, fecha e id) y que **la imagen no se copia**; que el texto dictado **no es audio en ningún momento**, porque lo transcribe el teclado del propio teléfono; y añade **Anthropic PBC** a la tabla de encargados, con lo que recibe (el texto y nada más) y lo que no (correo, nombre de usuario, el resto de la biblioteca). Meta entra en «terceros a los que tu navegador se conecta».
    - `/cookies` suma **una fila y una situación**: la cookie `libbook_ig_estado` (15 min, httpOnly, la del `state` de OAuth, que es técnica y por tanto entra en la excepción del art. 22.2 LSSI-CE) y el viaje a Meta. **Sigue sin hacer falta banner.** De paso se corrigió la entradilla, que decía «cuatro piezas de almacenamiento» y **llevaba desfasada desde los avisos push**: eran seis y ahora son siete.
    - `/terminos` advierte de que la ficha es una **propuesta automática que puede equivocarse** y que no se guarda nada hasta que se revisa y se aprueba. No es obligación legal; es no prometer lo que no hay.
    - **Lo que NO se afirma**: no se dice que haya DPA firmado con Anthropic ni con Meta. Sobre Anthropic se afirma lo que está en sus condiciones para desarrolladores —que no usa ese texto para entrenar y lo conserva un tiempo limitado por abuso—; **conviene guardar los DPA de los dos**, como ya decía esta sección de los otros cuatro proveedores.
- **No es asesoramiento jurídico**: antes de abrir el registro más allá de la beta conviene que lo revise alguien con competencia para ello.
- **Nada es obligatorio aceptar con una casilla, y es deliberado.** La política de privacidad **se informa, no se acepta**: la base jurídica es la ejecución del contrato (art. 6.1.b), y pedir consentimiento para algo que no se basa en el consentimiento confunde la base jurídica, cosa que la AEPD desaconseja — daría a entender que se puede retirar y dejar de tratar unos datos que el servicio necesita. Los términos sí son contrato, y se aceptan con el acto de pulsar el botón, con el aviso a la vista justo encima. Sin casilla: añadiría fricción en el alta, que es el punto más frágil del embudo, sin añadir validez.
- **En el login no se pide nada**: ya se aceptó al registrarse, y repetirlo en cada entrada sería ruido.
- **El aviso vive DENTRO de `BotonGoogle`, no en las pantallas que lo usan**, y esa es la corrección del 20-12-2026. Al principio se puso solo en el formulario de `/registro` y **cubría uno de los cuatro caminos de alta**: "Continuar con Google" sale además en `/login` y en la portada, y con Supabase el **primer acceso con Google crea la cuenta**, así que por los tres se da de alta. Puesto dentro del componente, ninguno se queda sin él y un cuarto sitio lo heredaría solo. Dice "Al continuar" y no "Al crear la cuenta" porque el mismo botón sirve para las dos cosas y no se sabe cuál será hasta que Google conteste.
- **Queda prueba de la aceptación** (`supabase/migrations/20261231020000_aceptacion_terminos.sql`, casos 125-128): `profiles.terms_accepted_at` y `terms_version`.
    - **Lo escribe un trigger, no la app**, por lo mismo que §4.5 y §4.18: el alta con Google no pasa por ningún formulario nuestro —la fila de `auth.users` la crea Supabase y el perfil nace de `private.handle_new_user`—, así que escribirlo desde la app habría dejado ese camino sin sellar, que es justo el fallo que esto cierra.
    - **Sin `default`, a propósito, y es lo importante de la migración.** Desde PostgreSQL 11 un `add column ... default` rellena también las filas existentes, y eso habría falsificado un hecho: nadie de la beta aceptó unos términos que hasta ese día no existían. Se quedan en `NULL` = "no consta aceptación". Lo vigila el **caso 128**, que comprueba que la columna no tiene default.
    - **Y es inmutable**, con el patrón de `alta_redundante` (§4.18): `profiles_update` deja al dueño escribir su perfil, así que sin el trigger que repone el valor cualquiera podría ponerse la fecha que quisiera y la prueba no probaría nada. Lo vigila el **caso 127**.
    - **Ninguna política cambia.** Son dos columnas de `profiles`, que ya tiene las suyas. Que un contacto pueda leer la fecha es inocuo —ya ve `created_at`, que es casi el mismo instante— y además RLS no podría evitarlo: una política decide qué **filas**, no qué **columnas** (§4.20).
    - **Pendiente para cuando cambien los términos**: una función `security definer` sin parámetros que registre la re-aceptación poniendo la versión vigente, al estilo de `mis_bloqueados()` (§12). Hoy no existe una segunda versión, así que escribirla ahora sería código muerto.
- Lo vigila `legal.js` en el scratchpad, que comprueba las cuatro páginas, la tabla de cookies y que el aviso sale en los **cuatro** caminos de alta.

### Limpieza de cuentas de prueba (20-12-2026)

La batería de Playwright corre **contra Supabase Cloud**, no contra una base local (no hay Docker), así que **cada ejecución deja unos cientos de cuentas de prueba en producción**. El 20-12-2026 había 1752 cuentas de las cuales **10 eran personas**; se borraron 1742.

- **Se congela la lista antes de borrar, y no se borra por regla.** La primera versión era "borra todo lo que no esté en mi lista de buenos", y mientras se preparaba **se registró alguien** (`jifcrespo`, con Google): habría caído dentro. Ahora los ids se guardan primero en una tabla temporal y el `delete` va contra ella, de modo que quien llegue después no puede verse afectado por mucho que tarde. (Aquella primera vez fue `private.purga_<fecha>`, esquema que PostgREST no expone, porque la lista había que revisarla a mano entre dos sesiones.)
- **Las obras solo se borran si quedan huérfanas**: manuales, sin verificar, sin `created_by` y sin que nadie las tenga. El catálogo (`data_source = 'catalog'`) no se toca.
- **Pendiente**: que la batería limpie detrás de sí. Hasta entonces, lanzarla obliga a repetir esta limpieza.
- **Segunda limpieza, el 29-12-2026: 218 cuentas de 237.** Y esta vez el criterio ya era `is_test`, no una lista a mano: el script se lanzó tal cual, sin tocarlo. Quedan **19 personas**, 169 libros y 163 lecturas.
    - **Lo que la destapó fue «Libros de la semana»** (§4.19), que enseñaba *«Patria: (basado en la novela homónima de Fernando Aramburu)»* **leído por 12 personas**. Las 36 filas de esa obra eran de cuentas de la batería, todas del 21-12 entre las 12:43 y las 15:28. La función no se equivocaba: cuenta a todo el mundo que no sea privado, y de las 82 lecturas de esa semana **66 eran de robots y 16 de personas**. Mientras haya cuentas de prueba en producción, cualquier recuento público es el de la batería.
    - **Por qué ese título y no el bueno**: los scripts buscan "Patria Aramburu" y se quedan con el primer resultado, y desde el desempate del buscador del 26-12 (§5.2) gana el que contiene **las dos** palabras.
    - **El chivato que de verdad protege no disparó.** El script cruza dos señales independientes —la marca y la forma del nombre— y el aviso de «marcadas con un nombre que no parece de script», que es el que señalaría a una persona marcada por error, salió **vacío**. Se cruzó además con tres comprobaciones más, las tres limpias: **ninguna** de las 216 entró con un proveedor externo (las personas de la beta sí lo hacen), **ninguna** tenía contacto con una persona real, y todas se crearon en **tres días** —21, 23 y 25 de diciembre—, que son los días en que corrió la batería.
    - **Las dos que el segundo chivato señaló se marcaron A MANO y aparte** (`prueba_p222cf`, `prueba_bjro11`): tenían nombre de prueba y no la marca. Se hizo en una sentencia suelta y no dentro del script, para que el criterio del borrado siga siendo **la marca y nunca el nombre**, que es la decisión del 21-12. El trigger de inmutabilidad no estorba porque solo repone el valor cuando hay sesión.
    - **El catálogo no se tocó**: el «Patria» de la batería es `data_source = 'catalog'` y sigue ahí, con su `patria-08ffc1`; lo que se fue son sus lectores. Se borraron **63 obras huérfanas**, que eran exactamente las altas manuales sin verificar de las cuentas de prueba — las mismas 63 que no tenían slug (§12), así que tras la limpieza **no queda ni una obra sin slug**.
    - **Y «Libros de la semana» pasó a decir la verdad**: 2, 2, 1, 1 y 1. Es el «ranking de unos» del que se avisó el 18-12-2026 al construirlo, pero real.
- **Tercera limpieza, el 02-01-2027: 730 cuentas de 752.** Quedan **22 personas**, 560 obras y 451 autores. El script se lanzó tal cual, sin tocar una línea, y **los dos chivatos salieron vacíos**: ninguna marcada tenía nombre que no parezca de script, y ninguna sin marcar lo parecía. Cero cuentas de `auth` sin perfil. Se fueron además **187 obras** manuales huérfanas y **108 autores** que se quedaron sin ninguna.
    - **Lo que la destapó esta vez fue la suite pgTAP, no una pantalla**: `buscar_personas('bob')` devolvía más de una fila —había **22 perfiles `bob_*`**— y el subquery del caso reventaba con `21000`, tumbando la suite entera. Es el mismo patrón que «Patria» el 29-12: mientras haya cuentas de prueba en producción, cualquier cosa que afirme algo sobre «la fila que sale» es mentira. Los casos **165-169** pasaron a acotarse por el **id del fixture**, y esa acotación **se queda aunque ya no haga falta**: es lo correcto con base llena o vacía.
    - **QUE LA BATERÍA LIMPIE DETRÁS DE SÍ: tres limpiezas en doce días, y sigue sin hacerse.** Se anota aquí el diseño para que al retomarlo no haya que volver a pensarlo (02-01-2027, a petición del titular).
        - **La maquinaria YA EXISTE y es la mitad del trabajo**: `pw-smoke/marcar-de-prueba.js` toma censo de `profiles` **antes** de lanzar cada script y marca las que aparecen después, y `run-todos.js` envuelve cada script en eso. O sea que ya se sabe, script por script, **qué cuentas creó cada uno**. Lo que falta es usar esa lista para borrar, no inventar una forma de identificarlas.
        - **Va en `run-todos.js` al final de todo, NO en un `afterAll` de cada script.** Un script que revienta a mitad no llega a su propio `afterAll`, y son justo esas ejecuciones las que más basura dejan. Al final del conjunto se borra lo que quedó, haya ido bien o mal.
        - **Solo se borran las cuentas de los scripts EN VERDE, y las de los rojos se dejan.** Tras un fallo lo primero que se hace es mirar en qué estado quedó la cuenta, y borrarla sería tirar la prueba del delito. Un `--limpiar-todo` para cuando ya se ha mirado.
        - **Borra por `is_test` y por el censo, nunca por el nombre**, que es la decisión del 21-12-2026 y no se toca. El censo acota *qué ejecución*; la marca sigue siendo *quién es de prueba*.
        - **El script de SQL se queda igual y sigue haciendo falta**: es la red por debajo, para lo que se escape y para cuando alguien lance un script suelto a mano (que es lo que se ha hecho todo este tiempo). Lo que cambia es que deje de ser la vía normal.
        - **Por qué importa y no es intendencia**: mientras haya cuentas de prueba en producción, **todo recuento público es el de la batería** —«Patria» leído por 12 personas el 29-12— y **la suite pgTAP no puede afirmar nada sobre «la fila que sale»** —los 22 perfiles `bob_*` que la tumbaron el 02-01—. Son dos clases de fallo distintas y las dos salieron de lo mismo.

### La cuenta de prueba se marca al crearla (21-12-2026)

**Ya no se borra por la forma del nombre.** `profiles.is_test` (`supabase/migrations/20261231050000_cuentas_de_prueba.sql`, casos 133-135) dice si una cuenta la creó la batería, y `scripts/limpiar-datos-de-prueba.sql` borra por ahí.

- **Por qué se cambió.** El criterio del nombre funcionó —protegió solo a cinco personas que se registraron mientras corría el borrado—, pero es frágil por los dos lados: basta que un script nuevo nombre a sus cuentas de otra manera para que una de prueba sobreviva, y basta que una persona elija un nombre con esa forma para que se la lleve por delante. **Para una operación irreversible no vale deducir el dato: hay que guardarlo.**
- **La marca la pone la batería, NUNCA el código de la aplicación.** Es la decisión expresa del 21-12-2026: no se toca ni una línea de `src/`. `pw-smoke/marcar-de-prueba.js` toma censo de `profiles` antes de lanzar cada script y marca con la clave de servicio las que hayan aparecido después; `run-todos.js` envuelve cada script en eso. Un primer intento marcaba desde `auth-actions.ts` y el callback de Google según una variable de entorno, y se revirtió entero: **el flujo normal no necesita saber que existen las pruebas.** Como efecto, el camino real no gana ni un viaje ni una rama.
- **Dos salvaguardas, y ninguna usa el nombre**: no se marca a quien entró con un proveedor externo distinto de `email` (una persona de la beta registrándose con Google justo mientras corre la batería), ni a quien ya tenga contactos (los scripts de contactos nacen emparejados, pero una invitación de verdad también tiene contacto desde el primer segundo). **Saltó en el primer intento**: `cristinadelacruz` se registró con Google durante la prueba y no se marcó.
- **La columna es inmutable desde la aplicación.** `profiles_update` deja al dueño escribir su perfil y RLS no sabe distinguir columnas (§4.20), así que un trigger repone el valor cuando `auth.uid()` no es nulo — el patrón de `alta_redundante` (§4.18) y de `terms_accepted_at` (§9). Sin él cualquiera podría quitarse la marca, o ponérsela a otro para que se la borrásemos, y el criterio no probaría nada. Lo vigilan los casos 134 y 135.
- **`default false` es correcto aquí**, al revés que en `terms_accepted_at`: tras la limpieza no quedaba ninguna cuenta de prueba, así que las 14 filas existentes eran personas y `false` es la verdad, no un hecho inventado.
- **El nombre no se tira: pasa a ser chivato.** El script compara las dos señales antes de borrar y avisa de las marcadas cuyo nombre no parece de script (un script cambió su forma de nombrar, o el marcador pilló a alguien) y de las que parecen de prueba y no están marcadas (se escaparon). **Los avisos salen en la fila de resultado, no por `raise notice`**: `supabase db query` solo devuelve la última fila de la última sentencia (§3), así que un `notice` no lo lee nadie y el chivato sería decorativo — el mismo motivo por el que la suite pgTAP necesita `resumir.sed`.
- **La guarda que queda aborta si no fuese a quedar ninguna cuenta.** Las dos de antes comprobaban el tamaño de la lista y los nombres reales, y eran propias de una lista hecha a mano; con la marca no hay lista que revisar.
- **Esto NO es autorización** (§4.1): `is_test` no decide quién ve qué, decide qué se borra en una limpieza manual. **Ninguna política cambia** y la matriz de permisos no se mueve. Que un contacto pueda leer la columna es inocuo, igual que `terms_accepted_at`.
- **Antes de borrar de verdad**, cambiar el `commit` final por `rollback` y mirar los números y los avisos.

### La marca de «categorías revisadas» no necesita trigger (27-12-2026)

`works.categories_reviewed_at` dice cuándo se repasaron a mano las categorías de una obra (§6). `NULL` = no consta revisión.

- **Sin `default`, por lo mismo que `terms_accepted_at`**: desde PostgreSQL 11 un `add column ... default` rellena también las filas existentes, y eso habría afirmado que las 619 obras ya se revisaron una por una. Es el razonamiento contrario al de `profiles.is_test`, donde `false` **sí** era la verdad sobre todas las filas. Lo vigila el caso **146**.
- **Y NO lleva trigger de inmutabilidad**, al revés que `alta_redundante` (§4.18), `terms_accepted_at` e `is_test`. Conviene entender por qué, porque la diferencia no es de criterio: aquellas tres cuelgan de `profiles` y `user_books`, que **sí tienen política de update**, así que sin trigger cualquiera se escribiría el valor que quisiera. `works` **no tiene ninguna política de UPDATE**, y además `authenticated` no recibió el `grant update`: las dos puertas estaban ya cerradas antes de llegar. Lo vigila el caso **145**, que comprueba las dos a la vez.
- **Hicieron falta dos grants, y solo para `service_role`**: `delete` sobre `work_genres` y `update` sobre `works`. En este proyecto los privilegios de tabla son explícitos uno a uno y no se heredan, así que sin ellos el script de revisión no podría **sustituir** una categoría mala — el mismo muro con el que se topó el borrado del duplicado «Jasón» el 26-12-2026 en `external_identifiers`. `authenticated` quedó fuera a propósito, y es lo que mantiene las categorías revisadas fuera del alcance de la aplicación (casos **143** y **144**).
- **Ninguna política cambia y la matriz de permisos no se mueve**: `genres` y `work_genres` ya se leían con `using (true)` porque son catálogo, no datos de nadie (§4.1). La suite pasó de 142 a **146** casos.

### Correo saliente: hay SMTP propio y la confirmación del alta está ENCENDIDA (22-12-2026)

**Probado de punta a punta el 22-12-2026, no deducido**: un alta real contra producción —a un alias `+alta1` de Gmail, para no chocar con la cuenta de Google del titular, que ya ocupa ese correo— llegó al buzón, con el asunto en español y el enlace apuntando a `https://libbook.app/auth/confirm?token_hash=…&type=signup`. O sea que funcionan a la vez el transporte, la plantilla pegada a mano en el panel y la ruta nueva de §12. La cuenta de prueba se borró después, comprobando antes su email y su `username` para no llevarse otra por delante.

- **El SMTP es de Strato, sobre `libbook.es`**, que es un dominio **distinto del de la app** (`libbook.app`, en Cloudflare). No es un problema de entrega —DMARC alinea con el `From`, y `libbook.es` tiene SPF, DKIM con dos selectores y `p=reject`, los tres comprobados el 21-12 contra el servidor autoritativo—, pero sí es lo que lee el destinatario: el correo viene de un dominio que no es el de la app. Es justo por eso por lo que el **enlace** sí tenía que estar en `libbook.app` (§12): un remitente y un enlace que no se parecen a nada es la firma de un phishing.
- **`enable_confirmations` está en `true`**, por decisión del titular del 22-12-2026. Sin confirmar no hay sesión, así que **si el correo dejara de salir, nadie podría crear una cuenta**. Antes un fallo de correo no bloqueaba nada; ahora sí.
- **Resend no se montó**, aunque §2 lo tenía previsto: ya había SMTP de Strato y funciona. Si algún día se monta, hay que nombrarlo en `/privacidad` (transferencia a EE. UU.).

**LO QUE ESTO ROMPE, Y SIGUE ROTO: la batería.** Los **56** scripts de Playwright pasan por `/registro` y esperan aterrizar en `/` con sesión; con la confirmación encendida no pueden, porque ninguno abre un correo. Y es peor que un fallo: **cada registro manda ahora un correo de verdad** a una dirección `@gmail.com` inventada, que rebota. Lanzar la batería entera serían cientos de rebotes por el SMTP del titular, contra su reputación de dominio y contra lo que ya le habían llamado la atención. **No se lanza la batería hasta arreglarlo.**

- El arreglo está diseñado y probado en `smoke58`: `cuenta-confirmada.js` (scratchpad, no versionado) crea la cuenta con la clave de servicio y `email_confirm: true`, que la deja lista **sin enviar nada**, y la marca `is_test`. Falta llevarlo a los 56, uno a uno, porque no todos se registran igual. Es el `registrar()` unificado que se viene pidiendo desde el 21-12.

### Por qué hizo falta SMTP propio (21-12-2026)

Comprobado en la documentación de Supabase, no deducido: **el remitente integrado solo entrega a direcciones que estén en el equipo de la organización del proyecto** (*"Supabase Auth will refuse to deliver messages to addresses that are not part of the project's team"*; el resto recibe *"Email address not authorized"*), con un tope de **2 correos por hora y por proyecto** en todos los planes, y *"is not meant for production use"*. Con SMTP propio nada de eso aplica, así que **lo de abajo es historia, no la situación actual**.

Consecuencias de entonces, ya resueltas:

- **Recuperar contraseña no le funcionaba a nadie de la beta.** Está escrito entero y bien desde el 14-12-2026, y la lista blanca de redirecciones acepta `/auth/callback` en los tres orígenes (comprobado el 21-12 sin enviar ni un correo, con el truco de `GET /auth/v1/verify` de §11). Lo único que fallaba era la entrega.
- **La confirmación del alta no se podía activar.** Encenderla entonces **habría impedido registrarse a todo el mundo menos al titular**: sin correo no hay cuenta.

**La salida era configurar SMTP propio**, y es lo que se hizo al día siguiente con Strato (arriba). Al activarlo desde el panel, el límite sube de 2 a 30 correos/hora y se puede subir más.

**El código de la app se preparó para la confirmación el 21-12-2026, un día antes de encenderla**, y mientras estuvo apagada el flujo fue idéntico al de siempre. Lo que se añadió:

- **`emailRedirectTo` en `signUp`**, apuntando a `/auth/callback`. Sin esto el enlace del correo volvería a `site_url` y se aterrizaría en la portada **sin sesión**, porque es el callback quien canjea el código.
- **`signup` distingue "no hay sesión" de "ha fallado"**: con la confirmación activa Supabase devuelve el usuario sin sesión y **sin error**. Entonces se devuelve `confirmar: <email>` y `/registro` pinta "Revisa tu correo" en lugar del formulario, que si no se quedaría igual y parecería que no ha pasado nada.
- **El email repetido deja de avisar por el error y pasa a detectarse por `identities.length === 0`**, porque en ese modo Supabase oculta `user_already_exists` a propósito para que el registro no sirva de lista de quién tiene cuenta.
- **La invitación pendiente NO se cumple en el alta, sino en el callback.** Sin sesión no se puede firmar la solicitud (`contacts_insert` exige que el solicitante sea `auth.uid()`), y el callback ya la cumplía para el camino de Google. La cookie dura 7 días, así que aguanta el viaje al correo.
- **`login` reconoce `email_not_confirmed`** y lo dice; antes caía en el mensaje genérico y nadie sabría que tiene que ir al correo.
- **El callback distingue "sin código" de "código que no se puede canjear"** y manda a `?error=enlace` en el segundo caso. Decir "Google" ahí era mentira, porque por ese camino llegan también la confirmación del alta y la recuperación.

**La plantilla del alta** está en `supabase/templates/confirmation.html`, en español y a juego con la de recuperación, con su asunto en `config.jsonc`. Como siempre, hubo que pegarla a mano en el panel (`supabase config push` está prohibido), y está pegada: lo demuestra el asunto en español del correo del 22-12.

## 10. Forma de trabajar

- Pasos pequeños y verificables. Tras cada paso: qué has cambiado, cómo probarlo y qué falla.
- Antes de decisiones grandes (esquema, dependencias, estructura), proponer y esperar mi confirmación.
- Explicar cada comando que vayas a ejecutar si no es obvio. No instalar nada global sin avisarme.
- No tocar el diseño de privacidad sin avisar y sin actualizar las pruebas.
- Commits pequeños con mensajes claros. Nunca subir secretos.
- UI en español, frases en minúscula salvo la inicial, accesible (teclado, contraste, etiquetas).
- TypeScript estricto, validación de entradas en el servidor, manejo de errores visible para el usuario.
- Si algo del SQL o de este documento parece incorrecto, dilo en lugar de adaptarte en silencio.
- **Antes de construir un rodeo para sortear una limitación de un proveedor externo, leer su referencia completa, no ir probando por tanteo.** Y no escribir "no se puede" cuando lo cierto es "no lo he encontrado": decir qué se ha probado y qué queda por probar. Nace del error del 30-12-2026 (§4.21): se dieron por cerradas diecisiete vías de la API de Meta y faltaba `/me/assigned_instagram_accounts`, que estaba en su referencia. Sobre esa conclusión falsa se construyó un rodeo entero —un campo que rellenar, dos funciones y una cookie— que hubo que borrar. **El rodeo es la señal de alarma**: cuando haga falta uno, el primer paso es leer el índice de endpoints del proveedor, no probar a ojo.

## 11. Decisiones pendientes (no asumir)

- ~~Dominio~~: **comprado el 20-12-2026, `libbook.app`**, y conectado en Vercel. `libralia-five.vercel.app` sigue respondiendo, así que los enlaces `/i/{usuario}` ya repartidos no se rompen.
    - **El panel de Supabase ya está puesto** (comprobado el 20-12-2026 contra el proyecto, no de oídas): `site_url` es `https://libbook.app` y la lista de redirecciones permitidas acepta `www.libbook.app`, `libbook.app`, `localhost:3000` y `libralia-five.vercel.app` — el dominio viejo sigue dentro, que es lo que mantiene vivas las invitaciones ya repartidas. `supabase/config.jsonc` lo refleja, pero **ese fichero no llega solo**: `supabase config push` está prohibido, así que el panel manda y el fichero solo documenta.
    - **Cómo se comprueba sin mandar un solo correo**: `GET /auth/v1/verify?token=x&type=recovery&redirect_to=<URL>` valida la redirección **antes** que el token, así que su `Location` dice si esa URL está permitida (va a ella) o no (cae al `site_url`). El endpoint `/auth/v1/authorize` **no** sirve para esto: acepta cualquier `redirect_to` y lo valida a la vuelta.
    - **El canónico es el apex, no `www`, y se eligió a propósito.** El enlace de invitación es el canal de crecimiento de la beta y se construye con el host real de la petición (`src/lib/origen.ts`), así que la gente reenvía `https://libbook.app/i/maripaz` y no la versión con `www.`. El argumento clásico a favor de `www` —que el apex no admite CNAME— **aquí no aplica**: el DNS está en Cloudflare, que hace CNAME flattening. `www` redirige al apex con un 308, así que lo repartido con `www` no se rompe. Y `site_url` ya estaba en el apex, de modo que no hubo que tocar Supabase.
    - **Cloudflare está en modo DNS-only, no proxy, y tiene que seguir así**: ni una cabecera `cf-*`, y el 308 lo firma `Server: Vercel`. Un segundo CDN por delante chocaría con §4.10, porque podría guardar respuestas que dependen de quién mira.
    - **Coste pagado al invertirlo**: las cookies de Supabase son host-only, así que quien tuviera sesión en `www` la perdió. Se hizo con el dominio recién comprado justo por eso.
    - **La consola de Google Cloud no se toca**: el `redirect_uri` de Google está vacío en `config.jsonc`, así que OAuth vuelve al callback de Supabase y no a Vercel.
- **El login con Google enseña el host de Supabase, y la vía gratis para evitarlo está CERRADA** (22-12-2026, se intentó y no sirve). Google dice *"Iniciar sesión en xqouqubkbhgdypylqbyf.supabase.co"*, y lo escribe **cuatro veces** en las dos pantallas.
    - **La causa de verdad no es la que decía este documento.** Decíamos que había que separar la marca en un proyecto de Google Cloud nuevo. Se hizo —proyecto y cliente OAuth nuevos, con los mismos dos URIs de Supabase— y **la pantalla no cambió ni un carácter**. El motivo es otro: **Google no enseña el nombre de una app hasta que verifica su marca**, y mientras no lo hace usa como nombre el **host del `redirect_uri`**. Por eso no sale ningún "Libbook" por ninguna parte: no hay nada que configurar que lo arregle.
    - **Y la verificación se cae justo por ese dominio**: para pasarla hay que demostrar en Search Console que el dominio mostrado es tuyo, y el mostrado es `supabase.co`, que es de Supabase. Hay desarrolladores con la marca rechazada por ese desajuste exacto.
    - **La única salida real sigue siendo el Custom Domain de Supabase** (~$10/mes de add-on más el plan Pro, ~$35 en total). Pondría el callback en `auth.libbook.app`, y como **Google enseña solo el dominio raíz**, la pantalla diría *"Iniciar sesión en libbook.app"* —no `auth.libbook.app`— **y** desaparecería el desajuste que bloquea la verificación. Resuelve las dos cosas de un golpe. Choca con §1 ("presupuesto mínimo").
    - **Esto NO ROMPE NADA, y de paso resuelve la duda que tenía parado el cambio**: ver abajo.
- **El `sub` de Google SÍ se mantiene entre dos clientes OAuth distintos** (22-12-2026, comprobado, no deducido). Era la incógnita que impedía tocar el cliente desde el 20-12: Google dice que el `sub` es único por cuenta y nunca reutilizado, pero no lo afirmaba para este caso, y Microsoft hace lo contrario. Se cambió el cliente en el panel de Supabase y el titular entró **a su cuenta de siempre, con sus libros**. Dos señales lo confirman: la cuenta era la suya, y salió la **pantalla de consentimiento entera** pidiendo permisos, que solo aparece la primera vez con un cliente dado — o sea que estaba ya en el nuevo y no en el viejo sin propagar.
    - **Los permisos son los tres de siempre** y no hay que marcar ninguno más: `userinfo.email`, `userinfo.profile` y `openid`. Los demás que lista la pantalla son los de las APIs de Google Cloud del proyecto (BigQuery, `cloud-platform`…): pedirlos sería absurdo y, al ser sensibles o restringidos, convertiría la verificación en una auditoría.
    - **El cliente viejo no se borra**: si hay que revertir, se genera un secreto nuevo en él (Google no vuelve a enseñar el que ya dio) y se vuelve a pegar. El `client_id` no cambia, así que el `sub` tampoco.
- **Lo que decía este documento hasta el 22-12-2026, y se reescribió en vez de silenciarlo** (20-12-2026). Decía que la pantalla salía así por el `redirect_uri` —**cierto, y sigue siéndolo**— y que separar la marca exigía un proyecto de Google Cloud nuevo porque "Información de la marca" es común al proyecto y aquí estaba compartida con otra aplicación. Eso **también es cierto y no bastaba**: se hizo y la pantalla no cambió, porque el nombre no se enseña sin verificar la marca. Y daba por arriesgado tocar el cliente, con un orden seguro para hacerlo; el orden se siguió —cliente nuevo, pegar en el panel, entrar uno mismo al momento, avisar después— y es lo que permitió comprobar el `sub` sin perder a nadie.
    - El `client_id` del cliente viejo empieza por `525352946421-oc1fah…`. Se leyó de la redirección, que es pública, para descartar que las credenciales estuvieran mal. No lo estaban.
- Registro de marca para "Libbook": pendiente. Se comprobó el 20-12-2026 que **no hay ninguna app conocida con ese nombre**, lo cual es buena señal pero **no es una búsqueda de marcas**: queda mirar OEPM (España) y EUIPO.
- ~~Comentarios de terceros~~: **decidido el 15-12-2026, sí**. Se comentan los eventos de Actividad, no las reseñas: ver §4.16. Y **se responden**, un solo nivel, desde el 20-12-2026.
- ~~Mensajería~~: **decidido el 20-12-2026, sí, y solo entre contactos aceptados**. Estaba en la fase 6 como "solo si la piden"; se adelanta a la 3. El porqué de limitarla a contactos —ninguna excepción nueva a la RLS de `profiles`, y no hay moderación— está en §4.20. Abrirla a desconocidos pediría antes una vía de reporte de mensajes.
- Proveedor principal del catálogo tras la prueba de ISBN.
- ~~Recomendaciones~~: **decidido el 18-12-2026, la versión barata primero**. "Recomendado para ti" (§12) sale de la propia base, sin IA. Las recomendaciones con Claude siguen siendo fase 4, y cuando se hagan tendrán que ser **opt-in explícito**: pedir sugerencias significa mandar el historial de lectura de alguien a un tercero, y §9 dice que una biblioteca no es información inocua. Nunca automático, nunca con la biblioteca de un contacto, y mencionado en la política de privacidad.

## 12. Identidad visual (decidida)

- Paleta: degradado melocotón/crema (`from-[#FDEFE2] via-[#FAE0C7] to-[#F6D4AE]`) solo en la bienvenida (login, registro, home sin sesión); el resto de pantallas van en blanco. Acento morado `#5B3FE0` (hover `#4B32C4`), texto principal `#2B2440`.
- Tipografía: Fraunces (serif, `next/font/google`, en `src/lib/fuentes.ts`) solo para el nombre de marca; el resto en la fuente del sistema (Geist).
- **El diseño vive en Figma**: `https://www.figma.com/design/dKmW18HHGHq9MDavqpQmEi/libralia`, una página con diez frames de 390×844 (bienvenida, login, registro, inicio, biblioteca, buscar, ficha, actividad, perfil, biblioteca vacía). Es la fuente de verdad del front; las medidas de abajo salen de ahí. Se lee con el MCP de Figma (`create_session` + `get_design_context`).
- Grises del sistema: borde y separador `#F3F4F6`, texto secundario `#6B7280`, texto de párrafo largo `#555064`, fondo de campo `#FAFAFA`. Lila de acento `#EDE7FB` (fondo) y `#DAD2F8` (contorno de botón secundario).
- Componentes: campos `rounded-xl border-[#F3F4F6] bg-[#FAFAFA] p-[10px]`; botón principal en píldora morada a lo ancho; botón secundario en píldora de contorno `#DAD2F8` con texto morado; listas en **una sola tarjeta** `rounded-2xl border-[#F3F4F6] px-[11px]` con separadores `border-t`, no una tarjeta por fila. Chips (estado, pestaña, visibilidad): `rounded-full`, lila si están activos, contorno gris si no.
- Iconos: SVG de línea inline en `src/components/iconos.tsx`, con la geometría del Figma (juego de Lucide), sin librería de iconos. Heredan `currentColor` porque el mismo icono se pinta activo o apagado.
- **La marca es la ilustración, no un icono** (14-12-2026). El libro abierto que acompaña a "Libbook" era un SVG de línea (`IconoLibroAbierto`, ya borrado) y ahora es `public/img/logo-libro.png`, a través de `src/components/logo-libro.tsx`. Lo usan las pantallas sin sesión (dentro de la caja blanca) y la cabecera de Inicio, los dos sitios a la vez para que la marca no cambie de aspecto al navegar entre ellos. El PNG **ya trae su propio margen transparente** —el libro ocupa unos dos tercios del lienzo—, así que la caja blanca va casi sin relleno (`p-[2px]`) y el logo pedido es grande: con el relleno de antes el dibujo quedaba diminuto. Las cajas siguen midiendo 58 px en la bienvenida y 43 en login/registro, como cuando era un icono. En la cabecera de Inicio va a **44 px** (15-12-2026): el dibujo actual tiene tres figuras y bocadillos, y a los 32 px de antes quedaba como una mancha. El PNG se guarda a **512×512** (175 KB): es el tamaño mayor que hace falta, el del icono grande de la PWA, y en pantalla no pasa de 54 px; el original de 1024 pesaba 1,7 MB para nada.
- Valoración: medias estrellas moradas. `Estrellas` (solo lectura) y `SelectorEstrellas` (editable, `src/components/selector-estrellas.tsx`, radios ocultos accesibles con teclado). El número se enseña como "4,5 / 5".
- **Nada puede ensanchar la página a lo ancho** (28-12-2026; la causa real, el 29). Solo en Inicio, la app salía más ancha que la pantalla, con scroll lateral, y la barra inferior se cortaba — "Contactos" quedaba fuera, a la derecha.
    - **Los dos síntomas son uno.** Un `position: fixed` como la barra se mide contra el viewport de maquetación, y en un móvil ese viewport se ensancha con el documento. De ahí que la barra además "desaparezca" al desplazarse de lado.
    - **La causa, medida: el `sr-only` de `Estrellas`.** Es `position: absolute`, y **un absoluto sin ancestro posicionado cuelga del bloque contenedor inicial**: se escapa del recorte de cualquier contenedor con `overflow` y se coloca en coordenadas del documento. En el carrusel de "Últimos leídos" se iba hasta donde cae su tarjeta fuera de la vista — a 360 px, **118 px de más**. El arreglo son dos `relative`: uno en `Estrellas`, que es donde está el fallo, y otro en el `<ul>` del carrusel, para que **cualquier** absoluto que entre en una tarjeta cuelgue de él y se recorte.
    - **Lección, y vale para la próxima**: no era de iOS ni de WebKit. Se reproduce en Chromium **con solo medir a 360 px en vez de a 390**, que es lo que no se hizo el 28 — a 390 cabía justo y el documento daba 360 limpio. Medir en un solo ancho no demuestra nada sobre los demás.
    - **Lo que decía esta ficha el 28-12-2026 era falso y se reescribe, no se silencia**: culpaba al encadenado de scroll de los carruseles en WebKit y señalaba `viewport-fit=cover` como siguiente sospechoso. El usuario no usa iOS.
    - **`overflow-x: clip` en `html, body` se queda como cinturón, sabiendo lo que no hace**: con el fallo delante **no lo impedía** —se seguían desplazando los 118 px—, porque recorta lo que desborda por contenido, no atrapa a un absoluto fugado. El `overscroll-behavior-x: contain` de los carruseles también se queda: es correcto por su cuenta, aunque no fuera esto.
- **La barra inferior tiene que estar desde el PRIMER pintado** (28-12-2026). En Inicio no se veía hasta un segundo después de abrir, y como lo normal es tocar la pantalla mientras tanto parecía que "no sale hasta que haces scroll". La causa: Inicio era la **única** pantalla que envolvía `<Pantalla>` entera —cara y barra incluidas— en un `<Suspense>`, así que mientras cargaban sus seis consultas no había marco. Biblioteca, Actividad y Contactos siempre lo han hecho al revés. Ahora `Home()` lee la sesión (memoizada, sin viaje nuevo), monta el marco y deja **solo el contenido** dentro del `<Suspense>`. **Regla**: el marco va fuera; lo que tarda, dentro.
- Toda la navegación vive en la barra inferior fija (`src/components/barra-inferior.tsx`): **Inicio / Biblioteca / Buscar / Actividad / Personas** (la quinta se llamó "Contactos" hasta el 01-01-2027, §4.24; la ruta sigue siendo `/contactos`). No hay menú superior (`NavInterna` está borrado).
  - **Contactos ocupa desde el 15-12-2026 el quinto sitio, que era de Perfil.** Su icono son tres caras (`contactos` en `TRAZOS`): la del centro es el dibujo que tenía `perfil` al 80 %, y las de los lados son cabezas casi cerradas con el hueco mirando al centro, como si las tapara la de delante — dos arcos sueltos se leían como paréntesis. Va en un solo `d` con varios subtrazos: sin relleno equivale a varios `<path>`.
- **A Perfil se entra por la cara, arriba a la izquierda, y está en todas las pantallas con navegación** (15-12-2026). `src/components/cara-perfil.tsx`: enlace a `/perfil` con `aria-label="Ir a mi perfil"` que enseña la foto si la hay y el monograma si no. La regla es "donde va la barra inferior, va la cara", así que la pintan `Pantalla` y, a mano porque llevan marco propio, `/perfil/[username]` y `/libros/nuevo`. **No** está en `/libros/[id]/leido`, que es un paso de un flujo y tampoco lleva barra inferior.
  - En Inicio va grande (44 px) y con la marca a su derecha, que `Pantalla` recibe en la prop `marca`; en el resto va pequeña (30 px), que es cromo y no debe comerse 44 px de alto en cada lista. Lo vigila `smoke38`, que la busca en las 16 pantallas y comprueba que no sale dos veces.
  - **El perfil lo arranca el layout raíz, no cada pantalla.** El layout raíz es el único segmento que comparten todas las rutas, y Next solo vuelve a pintar el segmento que cambia: al navegar por un `<Link>` **no se vuelve a pedir nada**. Medido: cuatro navegaciones por la barra inferior, cero consultas nuevas. Se pide una vez por carga de verdad — primera visita, recarga o abrir la PWA —, que es cuando de verdad puede haber cambiado. Es la alternativa a cachearlo entre peticiones, que habría chocado con §4.10 y además no vale para la firma de la foto, que caduca en una hora.
  - Lo que viaja al cliente **es la promesa, no los datos**: el layout no la espera, así que esta consulta no retrasa ni un byte de la pantalla. `ProveedorCara` la pone en un contexto y `CaraPerfil` la consume con `use()` dentro de su propio `Suspense`, enseñando mientras tanto el círculo vacío, que mide lo mismo para que nada salte de sitio. La promesa lleva `.catch(() => null)` en el layout: `use()` con una promesa rota tumbaría la pantalla entera por una cara.
  - `perfilDeLaSesion` (`src/lib/perfil-sesion.ts`) va envuelto en `cache` de React, que **no es una caché entre peticiones**: memoiza dentro de una misma petición y muere con ella, así que dos componentes de la misma pantalla no consultan dos veces. Y empieza por `await connection()`: Supabase mira el reloj para saber si el token ha caducado, y sin eso Next avisa de un `Date.now()` inestable **en todas las rutas**, porque esto lo arranca el layout raíz.
  - La firma de la foto vive una hora. Quien deje la PWA abierta más que eso navega con una firma caducada, así que `Avatar` acepta un `onError` y la cara **cae al monograma** si la imagen no carga, en vez de dejar el icono de imagen rota. Al cambiar la foto, la cara se entera sin recargar (comprobado en `smoke38`): la revalidación del formulario llega hasta el layout.
- Marco único de pantalla: `src/components/pantalla.tsx` (`<Pantalla titulo subtitulo tabs accion cabecera marca>`), que pone la cara arriba a la izquierda y fija ancho (`max-w-2xl`), espaciado (`px-[22px] pb-28 pt-4`, `gap-[15px]`), título de 31 px, pestañas en píldora y la barra inferior. `EstadoVacio` pone la ilustración, un titular y un botón cuando una lista no tiene nada; `BotonPrincipal` es ese botón.
- **La app se ve entera en un iPhone** (22-12-2026, visto en un iPhone 17 con iOS 26: la barra inferior no siempre aparecía y el botón de guardar del alta no se alcanzaba). Tres cosas, y conviene saber cuál es cuál.
    - **`100vh` era lo principal.** En Safari mide el viewport **con las barras ocultas**, que es más alto que el visible, así que los marcos de pantalla se dimensionaban contra una pantalla más grande que la real y el final del contenido quedaba fuera. Los **cinco** pasan a `min-h-dvh`.
    - **El `pb-[env(safe-area-inset-bottom)]` de la barra inferior NO HACÍA NADA** desde que se escribió: `env(safe-area-inset-*)` vale **cero** si el viewport no declara `viewport-fit=cover`, y `layout.tsx` no lo declaraba. Ahora sí.
    - **Los seis `padding-bottom` dejan de ser números fijos** y suman esa área segura (`pb-[calc(7rem+env(safe-area-inset-bottom))]`). El del formulario de "Leído" sube además de 40 a 80 px, que es donde vive el botón que no se alcanzaba.
    - **De las tres, `viewport-fit=cover` es la menos segura, y va dicho en su propio comentario**: lo publicado sobre la barra flotante de iOS 26 se contradice entre sí y **Apple no ha dado guía**. Si empeorase, se quita esa propiedad sola y el resto del arreglo sigue en pie.
    - Lo vigila `smoke58`, que mide en un iPhone emulado que ni el final del contenido ni el botón de guardar quedan bajo la barra. **Ojo con lo que NO prueba**: Chromium no tiene la barra flotante de Safari 26, así que la comprobación de verdad es un iPhone.
- Cabecera ilustrada (banda degradada con `ilustracion-home.png`) solo en Inicio, dentro de la tarjeta de saludo. Perfil ya no la lleva: en su lugar va la tarjeta de identidad (monograma, nombre, @usuario, botón "Editar", bio y tres cifras). En las listas la ilustración aparece únicamente en el estado vacío.
- **Todo listado de libros se lee igual** (18-12-2026, `src/components/fila-libro.tsx`). Había **siete** y cada uno medía su portada a ojo: 50×70 en Inicio, 45×63 en Biblioteca, Buscar y la estantería de un contacto, 41×58 en Actividad y 40×56 en "Sus lecturas" y en Perfil. El mismo libro cambiaba de tamaño al pasar de una pantalla a otra. La medida buena es la de **"Últimos leídos" de Inicio: portada 50×70** (`rounded-[6px]`), título 13 bold, autor 11 gris, y una tercera línea propia de cada lista. `FilaLibro` lo pinta y `PortadaLibro` sirve suelta para las tarjetas de Actividad, que no son filas de libro sino de evento.
    - **Desde el 27-12-2026 hay una SEGUNDA forma, y solo en la portada**: ver "Las cuatro secciones de Inicio son carruseles" más abajo. No deroga nada de lo de arriba —las listas que se recorren siguen usando `FilaLibro` y midiendo todas igual—, pero sí acota su alcance: lo que se unifica es **cómo se lee una lista**, no cómo se enseña un libro en un escaparate de cinco.
    - **Y desde el 28-12-2026, esa misma tarjeta en REJILLA DE TRES** (`RejillaLibros`, en `src/components/tarjeta-libro.tsx`): la usan **Biblioteca**, **"Sus lecturas"** de Contactos y la **estantería de un contacto**. Son las tres listas que se recorren enteras mirando portadas, y ahí un carrusel obligaría a arrastrar de lado para ver lo que ya cabe en pantalla. **Tres columnas fijas, no `auto-fill`**: a 390 px salen 104 px por tarjeta, que es la medida de la portada en el resto de la app, y mantenerla igual es lo que hace que un libro se vea del mismo tamaño en todas partes.
      - **Y también Mi perfil**, el mismo día: "Mis libros favoritos", "Recomendado para ti" y "En mi estantería" pasan a la misma rejilla. Eran las tres últimas listas de libros que se recorrían con el diseño viejo, y "En mi estantería" es **tu propia biblioteca**, o sea el mismo contenido que `/biblioteca` con otra cara. Con eso queda un solo criterio: **escaparate que se mira de un vistazo → carrusel; lista que se recorre → rejilla**.
        - `src/components/sugerencia.tsx` (`FilaSugerencia`) **se borró**: existía solo porque Inicio y Mi perfil pintaban "Recomendado para ti" de dos maneras, y ahora las dos usan `TarjetaLibro` + `AccionesTarjeta`.
        - En "En mi estantería" el **año baja a su propia línea**: iba pegado al autor con un " · " y a 104 px eso recortaba el nombre.
        - "Mis autores favoritos" **no cambia**: no es una lista de libros.
      - **Y los resultados de búsqueda** (28-12-2026 en rejilla; con el modal, el 29). Pulsar una tarjeta abre **el mismo modal que en el resto de la app**: "Lo he leído", "Me lo apunto", el botón de compra y "Ver ficha completa".
        - **Esto deroga el formulario desplegado dentro de la lista** (19-12-2026) y la rejilla con el alta a lo ancho que lo sustituyó unas horas el 28. Aquel formulario ahorraba una pantalla, pero dejaba la búsqueda como la **única** lista de la app con su propia manera de añadir un libro: en todas las demás se pulsa un libro y salen sus botones, y aquí salía un formulario de diez campos. **No se ha perdido**: "Lo he leído" lleva a `/libros/[id]/leido`, que es el de siempre.
        - **Sigue habiendo un sitio con el formulario entero**: la vista previa de un volumen de Google (`/catalogo/google/[id]`), donde ya has entrado a mirar el libro. Por eso `guardarDesdeBusqueda` **no se borró**.
        - **La diferencia entre los dos tipos de resultado está solo en los botones.** Uno de casa ya es una obra y lleva los `AccionesTarjeta` de toda la app. Uno de Google todavía no existe en nuestro catálogo: sus botones pasan por `accionDesdeCatalogo`, que **lo da de alta y a partir de ahí hace lo mismo**. Los datos viajan en campos ocultos, ya vistos en pantalla, para no volver a preguntarle a Google al guardar.
        - **`/buscar?estado=` no se rompe** (§5.2): viaja hasta `/libros/[id]/leido?estado=`, que ahora lo lee, así que un "+ Añadir" desde "Pendientes" sigue llegando con ese chip puesto.
        - La tarjeta de un libro **que ya tienes** no abre acciones: el modal dice "Ya está en tu biblioteca" y queda su ficha. El aviso de duplicado (§5.2) es una línea corta bajo la tarjeta, con enlace al libro que ya tienes.
      - **Siguen con `FilaLibro`**: Actividad (que no es una lista de libros sino de eventos, con su propia tarjeta) y la cabecera del formulario de "Leído".
      - **Lo que la rejilla NO puede llevar**: el **chip de categoría** de Biblioteca. No cabe en 104 px; el filtro `?categoria=` sigue funcionando entero.
      - **Las reseñas de un contacto SÍ se quedan, en dos sitios** (28-12-2026, el mismo día). Unas horas esta ficha dijo que se habían ido —"a 104 px no caben, y hoy no se leen en ningún otro sitio"— y **se reescribió, no se silenció**: era verdad el diagnóstico y falsa la conclusión. Debajo de la tarjeta va un **recorte de tres líneas** (`line-clamp-3`), que es lo que hace saber que la hay, y **entera se lee en la ficha del libro**, que es justo a donde lleva la tarjeta. Ver "Lo que dicen tus contactos" más abajo.
        - El recorte lo pinta `ResenaTexto`, extraída a `src/components/resenas-contactos.tsx` para no escribirla dos veces, y en la tarjeta **acorta el rótulo del pliegue de spoilers** a "Spoilers · mostrar": el de siempre ocupa tres líneas en 104 px y descuadraba la rejilla. Abierta va entera, con recorte o sin él.
        - `TarjetaLibro` gana para esto una prop **`debajo`**, entre el texto y los botones y **fuera del enlace**: un `<details>` dentro de un `<a>` no se puede abrir. Va **antes** de las acciones para que su `mt-auto` las siga pegando al fondo, de modo que los botones de una misma fila quedan a la misma altura por larga que sea la reseña.
      - La **valoración** pasa a ser el pie de la tarjeta, con `Estrellas … etiqueta={false}`: a 104 px el chip "4,5 / 5" se comía el ancho. El valor **sigue leyéndose en voz alta**, porque `Estrellas` lo deja en un `sr-only`.
      - Los botones van apilados bajo la portada con `BOTON_TARJETA` (104×26), los mismos de los carruseles, y en "Los quiere" de un contacto se les suma **"Regálaselo"** como tercero.
      - `TarjetaLibro` **ya no fija su ancho**: lo pone el contenedor. `Carrusel` lo impone con `[&>li]:w-[104px] [&>li]:flex-none`, y en la rejilla lo da la columna. La portada va entonces con `aspect-[104/146] w-full` en vez de medidas fijas.
    - **El marco NO lo pone `FilaLibro`**: lo pone cada pantalla, porque §12 manda una sola tarjeta con separadores y no una tarjeta por fila. Lo que se unifica es lo de dentro. La estantería de un contacto pasó a tarjeta única por eso; Inicio conserva las suyas sueltas, que son secciones de dos filas.
    - **Los botones van siempre a la derecha y en vertical**, uno sobre otro, de modo que la columna del medio se lee igual tenga la fila botones o no. Por eso en **Biblioteca** la categoría y el estado bajaron a la tercera línea: la derecha es ahora el sitio de los botones y ahí no hay ninguno. De paso la fila entera vuelve a ser clicable, chip incluido. (Biblioteca dejó de usar `FilaLibro` el 28-12-2026, al pasar a rejilla; lo de aquí sigue valiendo para las listas que la siguen usando.)
    - **El año no se añadió donde no estaba** (decisión expresa): sigue solo en Biblioteca, Buscar y "En mi estantería". En "Últimos leídos" la tercera línea es la fecha y la nota, y en "Sus lecturas" el recuento de contactos; en la estantería ajena se quitó a propósito el 14-12 y así se queda.
    - **Actividad enseña ahora el autor**, que las vistas del feed no traen. Se pide aparte con `buscarAutores` (`src/lib/actividad.ts`), con el cliente del usuario y solo de las obras que RLS ya ha dejado pasar — el mismo patrón que las portadas, así que **no se tocaron las vistas ni su matriz de permisos**.
    - **Las reacciones suben a la columna del texto**, debajo del título y la valoración. Antes compartían una fila al pie con "Lo he leído" y "Me lo apunto", que son otra cosa: reaccionar es un gesto hacia el otro y no toca tu biblioteca. A 390 px caben los tres iconos justos (~147 px en una columna de ~160), y los nombres de quien reaccionó siguen debajo de ellos.
    - **La estantería de un contacto enseñaba la valoración dos veces**: las estrellas moradas bajo el autor y, debajo de la fila, las mismas `★★★½` en gris de cada lectura. Se quitaron las grises; ahí queda solo la reseña. Y "Me lo apunto" perdió el `+` que le colgaba delante, que no tenía en ninguna otra pantalla.
- **La tarjeta de Actividad lleva la misma portada de 104×146** (27-12-2026; desde el 28-12-2026 sus dos botones están en el modal y las reacciones van a lo ancho, arriba), la del carrusel de Inicio, en vez de la de 50×70 de un listado. Es el sitio donde se mira lo que leen los demás, así que la portada manda igual que en la portada de Inicio.
    - **Eso obligó a mover los botones, y no es cosmético**: a la derecha del todo dejaban la columna de texto en unos 128 px, y ahí las **tres reacciones ya no caben** (piden ~147). Ahora "Lo he leído" y "Me lo apunto" van **dentro de la columna, al final y uno al lado del otro**. Las reacciones siguen separadas de ellos, que era lo que pedía la nota del 18-12-2026: reaccionar es un gesto hacia el otro y no toca tu biblioteca.
    - **Y ahora miden lo mismo los dos.** Antes cada uno medía lo que su texto, así que "Me lo apunto" salía más ancho que "Lo he leído". Se consigue con **`grid grid-cols-2`, NO con `flex-1`**, y está medido: con `flex: 1 1 0%` el `min-width: auto` de un hijo de flex impide encoger por debajo de su contenido y salían a 108 y 94 px; Tailwind genera `repeat(2, minmax(0, 1fr))` y ese `minmax(0, …)` es justo lo que ignora el ancho del texto y parte el hueco por la mitad exacta (101 y 101).
    - **El título va a tres líneas, no recortado** (29-12-2026). La portada mide 146 px de alto y a su lado el texto ocupaba unos 60: sobraba hueco, y el recorte se comía justo lo que distingue un libro de otro en los títulos largos de Google. Tres líneas y no las que hagan falta, para que dos tarjetas seguidas sigan midiendo parecido; el autor, dos.
    - **La valoración pierde el "4,5 / 5" y deja solo las estrellas**: con la columna más estrecha, ese chip se comía el ancho. `Estrellas` ya tenía la prop `etiqueta` para esto y **mantiene el valor en un `sr-only`**, así que quien usa lector de pantalla lo sigue oyendo. El resto de la app no cambia: el número sigue donde había sitio.
- **Volver de guardar te deja en la fila de la que saliste** (18-12-2026, `src/components/ir-al-ancla.tsx`). Desde el 17-12 el `volver` ya llevaba el ancla de la fila (`#ev-…`, `#libro-…`), pero en **Actividad** y en la **estantería de un contacto** seguías apareciendo arriba del todo. No era que el ancla se perdiera: las dos pantallas pintan su lista dentro de un `<Suspense>`, así que cuando el navegador intenta colocarse en el ancla ese `<li>` todavía no existe, y no hay a dónde saltar. `IrAlAncla` va **dentro de la lista**, de modo que el salto se hace cuando ya está montada. Lo vigila `smoke47`, y el diagnóstico está comprobado: quitando el componente, la prueba vuelve a dar `scrollY=0`.
- **Cada botón de acción avisa de que está trabajando** (18-12-2026, `src/components/boton-accion.tsx`). Pulsar "Me lo apunto" no cambiaba nada en pantalla hasta que contestaba el servidor: en una red lenta parecía que la app no había oído el toque, y lo natural era volver a pulsar.
    - Son **dos mecanismos y ninguna dependencia nueva**: `BotonEnvio` usa `useFormStatus` (React), que sabe si la acción de servidor del formulario que lo contiene sigue en marcha, y `EnlaceAccion` usa `useLinkStatus` (Next 16), que sabe si la navegación que arrancó un `<Link>` ha llegado. Los dos solo funcionan **dentro** del elemento al que se refieren, de ahí que el estado del enlace viva en un hijo y no en el propio `<Link>`.
    - **El texto no se sustituye por la rueda**: se queda donde está (`invisible`, no `hidden`) y la rueda se pinta encima en posición absoluta. Si se cambiara, el botón cambiaría de ancho al pulsarlo y la fila entera daría un salto.
    - El botón **se deshabilita mientras tanto**, que es lo que de verdad impide mandar la acción dos veces.
    - Aparte de la rueda, todos llevan el **hundido al pulsar** (`PULSABLE`, en `src/components/botones.ts`): es la única señal que llega *antes* de que conteste el servidor. Lo llevan también los que ya decían "Guardando…", los chips de estado de la ficha, las reacciones y los comentarios. No lo llevan las filas de una lista: una fila entera encogiéndose se deforma.
    - Lo vigila `smoke48`, que retrasa la petición a mano para poder mirar el botón mientras trabaja.
- **Los botones de "llevarme este libro" van todos iguales**, desde un único sitio: `BOTON_ACCION_LIBRO` en `src/components/botones.ts` (17-12-2026). Son "Lo he leído", "Me lo apunto" y "Lo he terminado", en Actividad, la estantería de un contacto, "Sus lecturas" e Inicio. Estaban copiados en cuatro ficheros y ya habían divergido: en la estantería ajena "Me lo apunto" había heredado el morado sólido del viejo "+ Añadir", así que la misma acción se pintaba de dos formas y la más llamativa caía donde menos importaba. Son píldora de **contorno lila** (botón secundario): el morado sólido se reserva a la acción principal de una pantalla, y en Actividad vas a leer lo de tus contactos, no a llenar tu biblioteca.
- **El enlace de un libro se puede leer: `/libros/patria`** (29-12-2026, `supabase/migrations/20270104000000_slug_obras.sql` y `…010000_slug_obras_corregido.sql`, casos 151-153). Hasta hoy la ficha vivía en `/libros/<uuid>`, y ese es el enlace que la gente reenvía por WhatsApp desde "Compartir libro": 36 caracteres al azar que no dicen qué libro es antes de abrirlo.
    - **Una columna `slug` en `works`, no un cálculo al vuelo.** Sin columna no hay índice, y resolver `/libros/patria` obligaría a normalizar los títulos de las 621 obras en cada petición.
    - **Lo escribe un trigger, no la app**, por lo mismo que §4.5 y §4.18: hay cuatro caminos de alta de `works` —catálogo por título, catálogo por ISBN, alta manual y el script de siembra— y acordarse en cada uno es acordarse de olvidarse en el siguiente.
    - **`/libros/<uuid>` SIGUE FUNCIONANDO, y redirige al bonito con un 308 permanente.** Es lo que llevan los enlaces ya repartidos por los chats de la beta, que es el único canal de crecimiento que hay; romperlos sería el mismo error que renombrar `?tab=avisos`. Lo pegado en un chat no se corrige solo, de ahí que la redirección sea permanente.
    - **Pero la redirección es la red de seguridad, no el camino normal**: los listados enlazan ya al slug (`rutaDeObra`, `src/lib/obra-url.ts`), porque si cada clic desde una lista pagara un salto de más estaríamos regalando justo los viajes por los que se movieron las funciones a `lhr1` (§2). Donde el slug viaja gratis en la consulta que ya existe —biblioteca, perfil, perfil ajeno, Inicio, sugerencias, libros de la semana— solo se añade al `select`. Donde la vista solo da `work_id` —Actividad, "Lo último de tu círculo", "Sus lecturas", la búsqueda— lo trae **`buscarSlugs`**, que se mete en el `Promise.all` que ya había y por tanto no añade espera: el mismo patrón de `buscarPortadas` y `buscarAutores`, y por el mismo motivo (no tocar las vistas del feed ni su matriz de permisos).
    - **El slug se fija al crear y NO cambia nunca**, aunque se corrija el título: cambiarlo rompería los enlaces que ya están en chats ajenos. Por eso el recálculo masivo de la segunda migración se pudo hacer sin pensárselo —la columna aún no la usaba nadie— y a partir de ahora no se puede.
    - **CORTA POR EL SUBTÍTULO ANTES DE RECORTAR POR LONGITUD**, y eso es lo que lo hace legible. Google guarda el título entero con subtítulo y colección: "Neurociencia para educadores: Todo lo que los educadores siempre han querido saber…" son 187 caracteres. Medido sobre las 558 obras de catálogo: cortando por `: `, `/`, `|`, ` - ` y ` (`, el tope de longitud **deja de importar** —40, 50 y 60 dan exactamente el mismo resultado— y la mediana queda en **19 caracteres**. El tope de 60 se queda como red de seguridad para el día que entre un título largo sin un solo signo de puntuación.
    - **El sufijo sale del uuid y no de un contador (`-2`, `-3`)**, a propósito: un contador obliga a leer cuántos hay, y dos altas simultáneas del mismo título se pelearían por el mismo número. El uuid ya está decidido cuando corre el trigger. Son **23 obras de 558** (el 4 %), y cae donde tiene que caer: el "Patria" de verdad se queda `patria` y el que metió la batería de Playwright —"Patria: (basado en la novela homónima de Fernando Aramburu)"— se lleva `patria-08ffc1`.
    - **Las 63 altas manuales sin verificar se quedan SIN slug, y no es un descuido.** `search_works` ya las esconde de todo el mundo salvo de quien las creó (`20261215000000`), así que hoy hace falta conocer su uuid para llegar a su ficha; darles un slug las volvería adivinables por el título, y **eso sí sería un cambio de exposición que nadie ha pedido**. Siguen sirviéndose por uuid. Si alguna se verifica a mano en Studio, el trigger salta también en UPDATE y entonces sí le pone el suyo.
    - **NINGUNA POLÍTICA CAMBIA.** `works_select` es `using (true)` porque esto es catálogo, no datos de nadie, y el slug sale de un título que ya era público. Y **no hace falta trigger de inmutabilidad**, al revés que con `alta_redundante` (§4.18): `works` no tiene política de UPDATE y `authenticated` no tiene el grant, así que la puerta ya estaba cerrada por dos sitios (el razonamiento de `categories_reviewed_at`, §9).
    - **`revalidatePath` va por ruta literal, y eso sí era un fallo funcional**: `guardarLectura` revalidaba `/libros/<uuid>` mientras el usuario tenía delante `/libros/patria`, así que "Cambios guardados" no habría enseñado los cambios. Ahora revalida **las dos**.
    - **Hubo que corregir la función el mismo día**, y los tres fallos salieron de mirar los datos, no el código: el recorte de "no partir palabra" corría **siempre** y se comía la última palabra de todos (`el-maravilloso-mago-de`); la **ñ** no se traducía porque hay títulos guardados en forma descompuesta (NFD), donde «ñ» son dos caracteres y `translate` no ve ninguna que traducir (`el-sen-or-de-los-anillos`, arreglado con `normalize(s, NFC)`); y las **barras sin espacio** del catálogo ("Escritos sobre la histeria/ Writings on Hysteria") no cortaban porque solo se buscaba `" / "`. Lección repetida: el slug se verificó **leyendo los 558 resultados**, y es lo único que lo cazó.
    - **Y el trigger nació SIN `security definer`, lo que impidió dar de alta cualquier libro de catálogo durante media hora** (`20270104020000_slug_trigger_definer.sql`). Síntoma: "No hemos podido guardar el libro" al añadirlo desde la búsqueda; causa: `private.works_slug()` corría con los permisos de quien insertaba —`service_role`— y ese rol **no tiene `usage` sobre el esquema `private`** (`ERROR: 42501: permission denied for schema private`). Es el **quinto** tropiezo del proyecto con el mismo muro, y la lección nueva es que **el muro no es solo de tablas, también de esquemas**. El arreglo es `security definer set search_path = ''`, que llevan todos los demás triggers de `private` desde el esquema inicial; se eligió eso y **no** `grant usage on schema private to service_role`, porque ese esquema está cerrado justo para que nadie de fuera llegue a él. Se cazó **reproduciendo el insert** con `set local role service_role` dentro de una transacción con `rollback`: el mensaje de la aplicación no decía nada y el de PostgreSQL lo decía todo.
    - **Resto conocido**: los `redirect` de las acciones de servidor (`libros-actions.ts`, `isbn-actions.ts`) siguen mandando al uuid, así que tras guardar hay un salto de más hasta el slug. Se dejó porque son diez sitios que solo tienen el `workId` y cada uno pediría una consulta más; no se ve y no rompe nada. Y `/libros/<id>/leido` sigue yendo por uuid: es un paso de un flujo, no un enlace que se comparta.
- **La ficha del libro es una página que se comparte fuera de Libbook** (26-12-2026). Hasta hoy un resultado de búsqueda solo ofrecía "Añadir": no se podía abrir el libro, ni mandárselo a nadie, ni comprarlo desde ahí.
    - **`/libros/[id]` YA funcionaba sin sesión antes de esto**, y conviene saberlo para no buscar el cambio donde no está: no hay middleware que la proteja (`src/proxy.ts` solo refresca el token) y la página tenía desde siempre su rama "Inicia sesión para añadirlo". Compartir el enlace ya *funcionaba*; lo que faltaba era la envoltura.
    - **El bloqueante real era que NO HABÍA Open Graph en toda la app.** Un enlace pegado en un chat salía pelado, sin portada ni título, y así no lo abre nadie: el botón de compartir habría sido decorativo. `generateMetadata` en la ficha y en la vista previa, con `src/lib/open-graph.ts`.
      - **La portada se pide a `zoom=3` y `edge=none`**, y los números están medidos, no supuestos: lo que guardamos son URLs de Google a `zoom=1`, que da **128×179 y 9 KB** — WhatsApp lo enseña borroso o lo descarta. `zoom=2` da 300×421 (16 KB) y `zoom=3`, 575×807 (45 KB). `zoom=0` da 1744×2449 (278 KB), que es tirar ancho de banda. `edge=curl` dibuja una esquina doblada que en una tarjeta de chat se lee como un defecto.
      - **Se reescribe la URL, no se descarga la imagen**: §6 lo prohíbe y sigue en pie.
      - **La sustitución del `zoom` se hace parseando el hostname** (`new URL(u).hostname`), no con un regex sobre la URL entera. El primer intento usaba `/(^|\.)books\.google\./`, que **no casa nunca**, porque antes de `books` va `//` y no un punto ni el principio de la cadena: fallaba **en silencio** y el `og:image` salía con `zoom=1`. Lo cacé mirando el HTML, no leyendo el código.
      - **Riesgo que solo se comprueba en un móvil de verdad**: que Google sirva la portada a los robots de WhatsApp. Si no lo hiciera, el plan B es una imagen fija de marca, nunca descargar portadas.
      - **No choca con §4.10**: título, autor y portada son catálogo público (`works_select using (true)`), iguales para todo el mundo. La metadata es cacheable; el cuerpo de la página sigue siendo dinámico.
    - **Quien llega sin sesión ve un marco distinto** (`src/components/pantalla.tsx`, que pasa a ser `async`). En lugar de la cara de perfil y la barra inferior —cinco pestañas que le mandan a `/login`— se pinta la marca arriba y, al pie, un banner melocotón con "Crear cuenta" y "Ya tengo cuenta". **Y el "‹ Mi biblioteca" desaparece**: lleva a `/biblioteca`, que redirige a `/login`, o sea una pared en la primera línea de la página que acaba de abrir.
      - Afecta a todas las pantallas que usan `Pantalla`, pero el resto ya redirige a `/login` antes de pintarla, así que en la práctica solo cambia la ficha.
      - **No hay consulta nueva**: la sesión se lee con `usuarioActual()`, memoizada con `cache` de React dentro de la petición, y `perfilDeLaSesion` pasa a usarla en vez de llamar a `getUser()` por su cuenta.
    - **"Compartir libro"** (`src/components/compartir-libro.tsx`) abre un `<dialog>` modal —que trae gratis el foco atrapado, el cierre con Esc y el fondo inerte— con cuatro salidas: la **hoja nativa** del sistema (`navigator.share()`, solo si existe), **WhatsApp** (`wa.me/?text=`), **copiar enlace** y **enviar a un contacto**.
      - **Sobre Instagram, que es lo que siempre se pregunta: NO tiene URL de compartir web**, al revés que WhatsApp. No se le puede poner un botón propio y por eso no lo hay. Aparece dentro de la hoja nativa si la app está instalada y acepta enlaces, pero eso lo deciden el sistema operativo y la propia Instagram: no se puede garantizar ni probar en automático. Lo mismo vale para Telegram, Signal o el correo.
      - **WhatsApp y copiar se pintan siempre**, incluso habiendo hoja nativa: `navigator.share` no existe en Firefox de escritorio, y en el resto del escritorio abre un panel que mucha gente no reconoce. El enlace va además **escrito y a la vista** por si el portapapeles falla, como al invitar a un amigo.
      - **Un `<dialog>` necesita `m-auto` o sale pegado arriba a la izquierda** (27-12-2026, visto en la beta). El navegador centra un modal abierto con `showModal()` combinando `inset: 0` con `margin: auto` y `width/height: fit-content`, pero **Preflight de Tailwind pone `margin: 0` a TODO** y mata ese `auto`, y con él el centrado. El modal de invitar a un amigo sí lo llevaba desde el principio, que es por lo que ese salía bien y este no: el mismo componente escrito dos veces y solo uno con la línea. Lleva además `max-h-[90dvh]` y `overflow-y-auto`, porque la lista crece (la hoja nativa y los contactos no siempre están) y un modal más alto que la pantalla no se puede cerrar en un móvil. **Los dos `<dialog>` de la app son los únicos**: si aparece un tercero, la línea va con él.
      - `navigator.share` se lee con **`useSyncExternalStore`**, no con un `setState` dentro de un `useEffect` (lo caza `eslint`): es un dato externo a React que no cambia solo, el mismo patrón de `instalar-app.tsx`.
      - El enlace lo compone el **servidor** con `src/lib/origen.ts`, igual que el de invitación: el dominio no se escribe a mano en ninguna parte.
    - **"Enviar a un contacto"** lleva a `/mensajes/<username>?libro=<workId>`, y es esa pantalla la que **compone el texto leyendo la obra** y lo deja escrito en la caja, sin enviarlo. Dos razones y ninguna cosmética: **por la URL no viaja texto, solo el id** (§4.9 aplicada — referenciar en vez de copiar; si viajara el texto habría que filtrarlo como se filtra `volver` con `rutaInternaSegura`), y **no se manda nada en nombre del usuario**. **Ninguna política ni función nueva**: los contactos se leen con el cliente del usuario, que ya puede.
    - **Y lleva el botón de Amazon**, siempre (§7, que se reescribió por esto).
- **Ver un resultado de Google antes de añadirlo** (26-12-2026, `/catalogo/google/[id]`). Pinta portada, título, autor, año, editorial y sinopsis **sin escribir nada en el catálogo**, con "Añadir" (el formulario de siempre, `guardarDesdeBusqueda`), "Compartir" y el botón de compra.
    - **Si esa obra ya está en nuestro catálogo, redirige a `/libros/<id>`**, comprobándolo por ISBN-13 y por `external_identifiers`, que es lo que ya hace `catalogo-alta.ts` para no duplicar. Sin esto habría dos URLs para el mismo libro, y una dejaría de ser la buena en cuanto alguien lo añadiera. Comprobado en local: de cinco volúmenes de "El infinito en un junco", dos redirigen y tres se pintan.
    - **La sinopsis se limpia con `replace(/<[^>]+>/g, "")`, nunca con `dangerouslySetInnerHTML`**: Google devuelve HTML en `description` y eso es contenido de un tercero.
    - `buscarVolumenGoogle(volumeId)` (`src/lib/catalogo/google-books.ts`) valida el id contra `/^[A-Za-z0-9_-]{1,40}$/` **porque va en la ruta**, no en la query, y va con `country=ES` y caché de 24 h como las demás.
    - **Que un volumen salga sin portada no es un fallo nuestro**: Google no devuelve `imageLinks` para todos (comprobado: tres de los cinco de arriba). Entonces no hay `og:image`, que es lo correcto.
    - **El formulario desplegable de "Añadir" en la búsqueda se queda como está**: sigue siendo el camino corto, y la ficha es el camino para mirar antes.
- Ficha de libro (`/libros/[id]`): vuelta atrás "‹ Mi biblioteca", portada 88×124, los cinco estados como chips, y un único formulario "Guardar cambios" sobre la **última** lectura (valoración, reseña, nota personal y visibilidad), con la acción `guardarLectura`. Como la base solo deja valorar, reseñar y anotar lecturas terminadas (`reading_sessions_check1`), mientras la lectura sigue abierta o abandonada ese formulario solo ofrece la visibilidad. Las lecturas anteriores quedan listadas debajo. La ficha tiene **un solo** mando de visibilidad a la vez: "Quién ve tu reseña" si ya hay lectura, y "Quién ve que lo quieres o lo tienes pendiente" si el libro sigue en `to_read` (ahí no hay lectura y si no se quedaría sin mando). "Visibilidad del libro" se quitó el 13-12-2026 por repetir la misma idea dos veces en la misma pantalla; `user_books.visibility` toma el valor del perfil al dar de alta y ya no se cambia desde la app (se borró también `actualizarVisibilidadLibro`). Ninguno de los dos lo dibuja el Figma: son controles de privacidad (§4).
  - **"Guardar cambios" solo aparece cuando hay algo que guardar** (17-12-2026). Un botón fijo al pie invita a pulsarlo sin haber tocado nada, y entonces no pasa nada visible: parece que la pantalla no responde. Lo detecta un `onChange` en el `<form>`, que en React es el evento `input` y **burbujea desde todos los campos** —textos, textareas, casillas y radios—, así que no hay que comparar valor a valor ni guardar una copia del estado inicial. El acuse "Cambios guardados" se retira en cuanto se vuelve a tocar algo, que si no mentía. Lo vigila `smoke46`, que comprueba además que lo despierta un control que no es de texto (las estrellas).
- Visibilidad: un único componente, `ToggleVisibilidad` (`src/components/toggle-visibilidad.tsx`), con dos chips (Privado / Contactos) y su icono. Lo usan el perfil, la ficha de libro, la wishlist, el formulario de "Leído" y el de la última lectura. En la ficha guarda al elegir (`autoEnviar`, la acción redirige); dentro de un formulario mayor espera a su botón. `maximo` recorta los niveles para que una lectura nunca sea más pública que su libro (§4.3). Los radios van **sin controlar** (`defaultChecked`, no `checked`): React 19 reinicia el formulario al terminar una acción y un radio controlado volvería al valor que tenía al montarse, deshaciendo lo que el usuario acababa de elegir.
- El formulario de perfil está en `/perfil?editar=1`, no en una ruta propia: `/perfil/[username]` es dinámica y un segmento fijo dejaría sin ficha pública a quien se llamara así.
- Secciones por pestaña: **Biblioteca** → Mis lecturas (`read`/`reading`/`abandoned`) · Pendientes (`to_read`+`owned`) · Los quiero (`to_read`+`not_owned`, se llamaba "Quiero" hasta el 14-12-2026), con `?estado=`; además **`?categoria=`** (15-12-2026) filtra por categoría dentro de la pestaña, con un chip y "Quitar filtro", y el filtro viaja al cambiar de pestaña. Se filtra **en memoria** sobre lo que ya ha vuelto, porque las categorías llegan anidadas en el mismo select. **Perfil** → Mi perfil · Mi cuenta (incluye el email y cerrar sesión) · Estadísticas.
- **Contactos es pantalla propia desde el 15-12-2026**, ya no una pestaña de Perfil: tiene cuatro secciones y dos filas de pestañas no caben en 390 px. `?tab=lecturas|mensajes|solicitudes` (sin `tab`, **"Contactos"**, que se llamó "Tus contactos" hasta el 21-12-2026: dentro de la pantalla Contactos el "Tus" no distinguía nada y robaba ancho a las otras tres pestañas). Se llega desde la **barra inferior**, desde el **contador "Contactos"** de Mi perfil, que ahora es un enlace (los tres contadores lo son), y desde el estado vacío de Actividad.
  - **La pestaña "Buscar" desapareció el 20-12-2026 y su hueco lo ocupa "Mensajes"** (§4.20). Buscar a alguien y mirar a quién ya tienes eran la misma intención partida en dos sitios, y **había que elegir pestaña antes de escribir nada**: si buscabas a alguien que ya era contacto tuyo acababas en la equivocada, y encima te ofrecía mandarle una solicitud (abajo). `?tab=buscar` **no se rompe**: cae en "Tus contactos", que es donde está ahora el buscador, igual que se conservó `?tab=avisos` en Actividad.
  - **Un solo campo que hace dos cosas** (`src/app/contactos/lista-contactos.tsx`): filtra **en memoria** los contactos que ya tienes según tecleas y, si no encaja ninguno y lo escrito es un nombre de usuario válido, ofrece **"Buscar @x en Libbook"**, que sigue siendo la búsqueda **exacta** de siempre (`find_user_by_username`).
    - **La frase "no hay autocompletado de usuarios, a propósito, para no poder enumerarlos" estaba aquí y se DEROGA el 31-12-2026, no se silencia.** Desde ese día hay un directorio de personas que busca por coincidencia parcial (§4.23). La búsqueda exacta **se queda** y no es redundante: encuentra también a quien se ha quitado del directorio, que es lo que hace que ese interruptor signifique "no salgo en las búsquedas por nombre" y no "soy inencontrable para quien ya sabe mi @usuario". Debajo, cuando lo escrito no da con ninguno de los tuyos, se ofrece además el directorio, que es lo único que sirve cuando lo escrito no es un nombre de usuario ("mari paz").
  - **Y lo que se encontró se ofrece según lo que ya tengas con esa persona** (`buscarUsuario` devuelve ahora el vínculo). Hasta hoy ofrecía **"Enviar solicitud" también a un contacto**: la solicitud no llegaba a ninguna parte —la política `contacts_insert` y el `unique` de la tabla la rechazan— y no se entendía por qué. Ahora sale "Enviar solicitud", "Solicitud enviada", "Aceptar" o, si ya es contacto, **solo el icono de mensaje**. El vínculo se lee **con el cliente del usuario**, porque RLS ya le deja ver sus propias filas de `contacts`: **ninguna función nueva**.
  - **"Tus contactos" ya no tiene estado vacío con ilustración**: su sitio lo ocupan el buscador y "Invitar a un amigo", que es lo que de verdad saca a alguien de tener cero contactos. El botón que había llevaba a `?tab=buscar`, que ya no existe.
  - **Cada fila lleva a la derecha el icono de mensaje, y solo el icono**: escribirle sin pasar por su perfil es lo más frecuente, y a 390 px es lo que cabe al lado del nombre. `IconoMensaje` es un bocadillo de línea nuevo en `src/components/iconos.tsx`, con el mismo lenguaje de trazo que el resto y sin librería. No valía ninguno de los que había: `IconoGlobo` es el mundo, de la visibilidad de una lectura.
- **La conversación (`/mensajes/[username]`) lleva marco propio**, no `Pantalla` con pestañas: es una conversación, no una lista más. Sí lleva barra inferior y cara de perfil; la vuelta atrás dice **"‹ Mensajes"** porque solo se llega desde la bandeja, desde un perfil o desde un aviso. Los mensajes propios van en lila a la derecha y los ajenos en gris a la izquierda, con la hora debajo y **"· leído" solo en los propios**. En el perfil de un contacto aceptado hay un botón **"Enviar mensaje"** con el icono, junto a los botones de vínculo y **por encima** de la sección "Contacto", donde viven las acciones serias.
  - **"Sus lecturas"** enseña los **9 libros más leídos por tus contactos** (eran 5 hasta el 28-12-2026: en rejilla de tres son tres filas justas, y cinco dejaban la última a medias) (`read` o `reading`), contando personas distintas, con portada, autor y el recuento —**"3 contactos" a secas** desde que va en tarjeta: "3 contactos lo han leído" no cabe en 104 px y se recortaría justo donde está el dato, y el titular de la sección ya dice de qué va—. El recuento se hace **con el cliente del usuario, así que RLS ya ha quitado lo que no puede ver** (§4.9); manda la visibilidad del libro, no `shared_to_feed`, que es cosa de Actividad. Lleva "Lo he leído" y "Me lo apunto", que **no avisan a nadie**: el aviso necesita un evento concreto del feed detrás (§4.15) y esto es un recuento de varias personas sin un "quién lo publicó".
  - **Debajo de "Tus contactos" van "Contactos bloqueados" y "Contactos reportados"** (17-12-2026, `supabase/migrations/20261227000000_bloqueados_y_reportados.sql`, casos 87-92). Un grupo sin nadie **no pinta ni su titular**. Las filas llevan foto (§4.14, firmada en lote) y los reportados, su motivo debajo del nombre.
    - **Arregla un callejón sin salida real**, no es un adorno: bloquear borra el contacto (§4.7) y `can_view` tapa el perfil del bloqueado, así que las tres puertas de entrada a una ficha —`profiles_select`, `find_user_by_username` y `tarjetas_de_perfil`— dejan de encontrarlo. El único botón "Desbloquear" vivía **dentro de esa ficha**, o sea dentro de la pantalla a la que ya no se podía llegar: era código inalcanzable. Pasó de verdad el 16-12-2026 con una cuenta de la beta, y hubo que deshacer el bloqueo por SQL.
    - **Dos funciones `security definer` sin parámetros**, el cuarto y quinto caso del patrón de §4.13, §4.16 y §4.17: `public.mis_bloqueados()` y `public.mis_reportes()`. Al no recibir nada, no hay forma de pedir lo que no es tuyo — devuelven lo de `auth.uid()` y nada más. Solo `username` y `display_name` (y el motivo, en los reportes). **No se tocó ninguna política**: hacía falta poner nombre a unos ids que `blocks_select` ya dejaba leer, y conseguirlo aflojando `profiles` habría sido abrir la tabla más sensible para resolver dos listas.
    - **Un bloqueo NO las tapa**, al revés que en las otras tres, y es el único sitio donde tiene que ser así: si `mis_bloqueados()` escondiera a los bloqueados devolvería siempre cero filas. No permite enumerar a nadie, porque solo sale gente a la que uno mismo bloqueó o reportó.
    - **Deroga en parte el comentario de `20261212020000_reports.sql`**, que decía que un usuario "no debe poder listar reportes, ni siquiera los suyos". Sigue valiendo para los **ajenos**, que es lo que de verdad protegía: nadie sabe quién ha reportado a quién, ni si a él lo han reportado. Lo que cambia es que uno ve **los suyos**. La tabla sigue **sin política de SELECT** (caso 92), a propósito.
    - El reporte **sigue en la lista aunque dejéis de ser contactos**: es el registro de un acto propio. Y como reportar no bloquea por sí solo, esa fila solo ofrece "Desbloquear" cuando además hay bloqueo.
    - De punta a punta lo vigila `smoke43`. Ojo al escribir pruebas aquí: hay que reportar **antes** de bloquear, porque el bloqueo borra el contacto y la ficha vuelve a ser la tarjeta mínima.
- **Las tres acciones serias de un perfil ajeno van juntas, con confirmación, y valen para cualquiera** (17-12-2026, `src/app/perfil/[username]/acciones-contacto.tsx`). Debajo de los botones de vínculo va una sección titulada **"Contacto"** (o "Este perfil" si no lo es) con **Eliminar contacto · Bloquear · Reportar**. El rótulo "Contacto" era hasta hoy un chip suelto entre los botones; ahora titula la sección.
  - **Confirmación en las tres**, porque las dos primeras se ejecutaban al primer clic y **ninguna avisa a nadie**: un clic de más no se nota hasta que buscas a esa persona y no está, que es exactamente lo que pasó el 16-12-2026 en la beta. El texto dice qué se pierde y si se puede deshacer.
  - **Reportar ofrece bloquear al terminar**, que es lo que casi siempre se quiere después. Para eso `reportarUsuario` **dejó de redirigir** y devuelve `enviado`: un `redirect` se habría llevado por delante la pregunta. Lleva `revalidatePath('/contactos')` para que la lista de reportados ya tenga la fila al llegar.
  - **Se bloquea y se reporta a CUALQUIERA, no solo a un contacto.** La base ya lo permitía —`blocks_insert` y `reports_insert` solo exigen que el actor sea `auth.uid()`—; lo que faltaba era ofrecerlo, porque estos botones solo existían en la rama del perfil visible y a un desconocido que molestara no se le podía hacer nada. **No toca autorización**: ninguna política cambia y la matriz pgTAP sigue igual. Lo vigila `smoke44`.
- **Mi perfil** (15-12-2026) tiene, por este orden: la tarjeta de identidad con los tres contadores enlazados, **Mis categorías favoritas** (3 chips, cada uno enlaza a `/biblioteca?categoria=`), **Mis libros favoritos** (los 5 mejor valorados; la nota sale de `reading_sessions`, no del libro, y de una relectura vale la más alta), **Mis autores favoritos** (los 5 con más libros **terminados** —contar lo que tienes en la estantería premiaría a un autor del que acumulas pendientes— con un botón "Buscar más títulos" que lleva a `/buscar?q=<autor>`, que ya busca solo), **Recomendado para ti** (la misma sección que Inicio, §12) y **En mi estantería** al final, que es lo único que trae portadas grandes. **Actividad** (antes `/feed`) → Actividad · Notificaciones (§4.15). La etiqueta dice "Notificaciones" desde el 14-12-2026 ("Avisos" antes); el parámetro sigue siendo `?tab=avisos` para no romper enlaces ya repartidos.
  - **"Recomendado para ti": recomendaciones sin IA y sin llamadas externas** (18-12-2026, `src/lib/sugerencias.ts`; se llamó "Quizá te interese" unas horas, hasta ponerla también en Inicio y unificar el nombre). Cinco libros sacados de **dos consultas a nuestra propia base**: los autores que has puntuado alto y de los que has terminado algo, y qué libros suyos hay en el catálogo que tú no tengas. Cero tokens, cero cuota de Google, cero dependencias.
    - **No hace falta ninguna función ni permiso nuevo**: todo lo que lee es tuyo (`user_books`, `reading_sessions`, que RLS ya acota a lo propio) o catálogo público (`works`, `work_contributors`, `persons`, `editions`). Se consulta con el cliente del usuario.
    - **Se midió antes de construirlo**: 21 candidatos para una biblioteca real de 34 libros, y entre ellos salían solos *Los pilares de la Tierra* (teniendo la precuela y la secuela), *La canción de Aquiles* y *La caída de los gigantes*. La mitad de lo que uno recomendaría a mano sale de mirar la propia estantería; un LLM aportaría los saltos de género, no esto.
    - **La deduplicación por título no es un detalle, es lo que lo hace utilizable.** El catálogo guarda la misma obra escrita de varias formas —"Un mundo sin fin" y "Un mundo sin fin / World Without End"—, y además Google cuela fragmentos promocionales ("Circe -- Free Preview -- The First 3 Chapters"). Sin cortar el título por `" / "`, `" -- "`, `": "` y `" ("`, la sección le recomienda a la gente el libro que acaba de leer, que es la peor forma posible de estrenar una recomendación. `claveDeTitulo` hace ese corte, quita acentos y signos, y la clave se usa dos veces: contra lo que ya tienes y entre las propias candidatas.
    - **Máximo 2 por autor y reparto por rondas**: cinco libros seguidos de Ken Follett no son cinco sugerencias, son una. Solo entran autores de los que has **terminado** algo: tener a alguien pendiente no dice todavía que te guste. Las altas manuales sin verificar se descartan, como en `search_works` (§6).
    - **Limitación conocida**: el corte por `": "` junta dos volúmenes de una serie que solo se distingan después de los dos puntos, y entonces se pierde una sugerencia. Se prefiere eso a recomendar un duplicado.
    - **Lo que NO hace, y es lo siguiente**: saltos de género y de autor (Yourcenar o Eco para quien lee novela histórica y policíaca clásica). Eso sí pide criterio, y es fase 4. Lo vigila `smoke52`.
- **Un nombre siempre lleva a su perfil**, lo pinte quien lo pinte: Actividad, comentarios, reacciones, contactos y, desde el 15-12-2026, también notificaciones. En una notificación llevan al perfil **la cara y el nombre**, y el destino del aviso (el libro o la conversación) baja a una línea propia con su nombre escrito — "Ver el libro", "Ver la conversación" —, junto a "Responder" cuando lo hay. La fila dejó de ser un enlace entero por eso: dos `<a>` anidados son HTML inválido y rompen el teclado. La caja de responder comparte esa línea cuando está cerrada y se la queda entera al abrirse (`has-[textarea]:basis-full`), porque si no el campo de texto se quedaba a dos tercios del ancho.
- Cada evento de Actividad muestra portada, inicial del contacto, fecha relativa, valoración y reseña (con los spoilers plegados). La tarjeta es `src/components/evento-actividad.tsx` y las consultas y los textos están en `src/lib/actividad.ts`: los comparten `/actividad` y el resumen de Inicio, que la pinta con `compacta` (sin reseña). Las vistas `feed_altas`/`feed_lecturas` **no** llevan portada: se pide aparte a `editions` con el cliente del usuario, solo de los `work_id` que RLS ya ha dejado pasar, para no tocar las vistas ni su matriz de permisos.
- Al pie de cada tarjeta de Actividad van **tres botones de reacción** con su cuenta, y debajo los **nombres** de quien ha reaccionado, enlazados a su perfil — ahí es donde se puede pedir contacto, que es a lo que van los nombres (§4.13). `src/components/reacciones.tsx` es de cliente y pinta la reacción propia **al instante**, antes de que conteste el servidor; si la base dice que no, la deshace y enseña el motivo. A su derecha, **dos botones que no son reacciones** sino altas normales en tu propia biblioteca, y ninguno sale si ya tienes el libro: **"Lo he leído"** (se llamaba "También lo leí" hasta el 17-12-2026), que es un enlace a `/libros/[id]/leido?de=<alta|lectura>&ev=<uuid>&volver=<ruta>` — el formulario de siempre, con **estado** (Leído / Pendiente / Lo quiero), valoración, reseña, nota personal, fecha opcional y visibilidad, sin duplicar nada — y **"Me lo apunto"** (`actualizarEstado`, `lo_quiero`), que sigue siendo **de un toque y sin salir de la pantalla**: es la acción más frecuente y la más barata, y convertirla en una navegación de ida y vuelta habría sido un paso atrás. Los dos avisan a quien publicó el evento por la misma vía (§4.15), el primero desde `registrarLectura` y el segundo desde `actualizarEstado`. Lo mismo en Inicio, en las tarjetas `compacta`.
  - **Las reacciones son iconos de línea, no emojis** (15-12-2026, del Figma): pulgar, corazón y libro abierto, en `src/components/iconos.tsx` con el resto. Cada tipo tiene **su color**, que vive junto a su etiqueta en `TIPOS_REACCION` (`src/lib/reacciones.ts`): pulgar azul `#3B82F6`, corazón rojo `#EF4444`, libro verde `#10B981`, cada uno con su fondo tenue. El icono se pinta **macizo y con ese fondo cuando la reacción es tuya**, y hueco cuando no, así que se distingue sin cambiar de dibujo. El emoji se quitó porque lo dibuja cada sistema a su manera. El mismo icono y el mismo color se usan en la línea de nombres y en la ficha del libro (`reacciones-recibidas.tsx`).
  - Debajo de todo eso, los **comentarios** (§4.16): la lista, y un enlace "Comentar" que abre un `textarea` con cuenta atrás de 240, casilla "Contiene spoiler" y "Publicar". `src/components/comentarios.tsx` es de cliente y pinta lo que escribes **al instante**, como las reacciones; si la base dice que no, lo deshace y enseña el motivo. Los comentarios con spoiler van plegados. La "×" de borrar solo sale en los propios (en el feed) o en todos (en la ficha del libro propio, donde el dueño modera su muro). En la portada (`compacta`) **no** se pintan: la sección solo enseña tres eventos y la caja de escribir se la comería.
  - **El modal de un libro: pulsar una tarjeta ya no navega, abre la ficha en pequeño** (28-12-2026, `src/components/modal-libro.tsx`). **Los botones de debajo de los libros SE HAN IDO DE TODAS PARTES** —rejillas, carruseles, "Estás leyendo" y las tarjetas de Actividad— y viven dentro de él: "Lo he leído", "Me lo apunto", "Regálatelo"/"Regálaselo" y "Lo he terminado". El motivo es contable: una rejilla de nueve libros con dos botones cada uno son dieciocho píldoras de 104 px en pantalla, pesadas de mirar y difíciles de acertar con el pulgar.
    - **NO sustituye a la ficha, y es decisión expresa**: abajo del todo va **"Ver ficha completa"**, que lleva a `/libros/[id]`, donde siguen el estado, tus lecturas, la nota personal, compartir y "Lo que dicen tus contactos". El modal es para decidir; la ficha, para trabajar.
    - Enseña **portada 104×146, título, autor, año y la sinopsis** (abajo), y **las acciones de biblioteca las decide cada pantalla**, no el modal: en la estantería de un contacto "Lo he leído" y "Me lo apunto"; en Actividad esos dos, que además avisan a quien publicó (§4.15); en tu propia biblioteca ninguno, porque el libro ya es tuyo.
    - **El botón de compra NO: ese lo pinta el modal, SIEMPRE y en todas las pantallas** (28-12-2026, corrección del mismo día). Nació saliendo solo en las dos listas de deseos, que es donde vivía desde el 21-12 (§7), y era un resto de cuando el botón iba suelto bajo la portada: el modal se abre también sobre libros que no son tuyos —Actividad, "Recomendado para ti", "Libros de la semana", la estantería de un contacto— y ahí comprarlo es justo el paso siguiente. Lo único que pone cada pantalla es **cómo se llama**: "Regálatelo" en tu lista de deseos, "Regálaselo" en la de un contacto, **"Cómpralo en Amazon"** en el resto.
        - **Y la nota de afiliado se fue con él, dentro del modal.** Tiene que leerse antes de pulsar (§7), y con el botón dentro ya no sirve tenerla al pie de la lista. Donde el botón se repite —la ficha, la vista previa de catálogo— sigue al pie, una vez.
        - El ISBN solo **afina** la búsqueda: sin él se busca por título y autor, que no es un caso raro (§6). Si no hay ni una cosa ni la otra, `BotonComprar` devuelve `null` y no queda hueco.
    - **El botón de compra va en MORADO SÓLIDO** (`BOTON_MODAL_COMPRA`), por decisión expresa y repetida del 28-12-2026. Primero se pidió "algo como el lila del modal de invitar amigos" y se puso `#EDE7FB`; **visto en pantalla no se distinguía del blanco** de los demás, así que pasó al morado de la marca. **Roza §7** —la comisión no decide qué se enseña ni en qué orden— y se acepta a sabiendas, avisado dos veces: en esa pila es ahora el botón más llamativo, por encima de "Lo he leído" y "Me lo apunto", que son los de la casa. Lo que **no** cambia: el enlace se genera sobre el libro que el usuario ya eligió, no hay libros promocionados, y la afiliación se declara en las cuatro páginas legales y debajo del propio botón.
    - **UN `<dialog>` ABIERTO SOBREVIVE A LA NAVEGACIÓN Y DEJA MUERTA LA PANTALLA SIGUIENTE** (29-12-2026, y es un solo fallo con dos caras). "Ver ficha completa" es un `<Link>`, o sea navegación de cliente, y al salir así **nadie cerraba el diálogo**: se iba con su `open` puesto y, lo que importa, **seguía en el top layer**. Su `::backdrop` cubre la pantalla entera, de modo que en la pantalla de destino **ningún botón responde al toque**.
      - **Las dos caras son la misma**: "desde el buscador, en la ficha del libro no funcionan los botones" y "al volver atrás se ve el modal con el z-index mal". Lo segundo es el mismo diálogo huérfano visto desde el otro lado.
      - **Medido en producción**, buscador → tarjeta → "Ver ficha completa": en `/buscar` `dialogs=1 abiertos=1 modales=1` y el botón **libre**; ya en la ficha, `dialogs=2 abiertos=1 modales=1` y el botón **tapado por `<html>`** — "Compartir libro" no respondía. Tras el arreglo: `abiertos=0 modales=0`, botón libre y responde.
      - **Lo que decía esta ficha hasta hoy ERA FALSO y se reescribe, no se silencia.** Afirmaba que la página volvía de la caché del navegador con el `<dialog>` `open` **pero sin el top layer**, y que el arreglo era **reponerlo** si `open` y no `:modal`. Las dos mitades estaban mal: el top layer **no se pierde** (medido: `modales=1` en las tres pantallas), así que esa condición **no se cumplía nunca** y el código era inalcanzable; y la causa no era la caché sino que nadie cerraba el diálogo. El aviso que llevaba escrito —"no se reprodujo en Chromium"— era la pista: se escribió un arreglo a ciegas sobre una causa supuesta, y por eso el fallo siguió vivo ocho días.
      - **El arreglo es cerrar el diálogo al salir, en DOS sitios**: el `onClick` del enlace cierra **antes** de navegar (de forma imperativa, porque `setAbierto(false)` se aplica en el render siguiente, que puede no llegar a tiempo), y un efecto de limpieza cierra **al desmontar**, que cubre cualquier otra salida — incluidos los enlaces que vengan dentro de `acciones`, que los pone cada pantalla y el modal no conoce.
      - **Va en los TRES `<dialog>` de la app** (`modal-libro`, `compartir-libro` e `invitar-amigo`), no solo en el que falló: `compartir-libro` lleva dentro "Enviar a un contacto", que enlaza a `/mensajes/<usuario>`, y en `invitar-amigo` basta el botón "atrás" del sistema con la PWA instalada.
      - **CAMBIA UN COMPORTAMIENTO, y a propósito**: al volver atrás desde la ficha **ya no se ve el modal**, se ve la lista. El 28-12-2026 se había pedido lo contrario —que reapareciera abierto—, pero eso exige persistir su estado entre navegaciones y es justo lo que nunca llegó a funcionar. Volver a la lista es además lo que hace el resto de la web.
    - **Es un `<dialog>` en modo modal**, como el de invitar a un amigo: trae gratis el foco atrapado, el Esc y el fondo inerte. **Pero aquí el centrado es nuestro, no el del navegador**: `fixed left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2` con `m-0`, en vez del `m-auto` de los otros dos. Ese `m-auto` se apoya en el `inset: 0` + `height: fit-content` del navegador, y **deja de centrar en vertical en cuanto el contenido se acerca al tope de altura**: el modal se apoya arriba y se ve descolocado — pasó, y es lo que había que arreglar. Lleva `max-h-[88dvh] overflow-y-auto` porque la pila de acciones crece. Medido en los dos ejes, a 390×844 y a 1280×800, en las seis pantallas que lo abren.
    - **El disparador es un `<button>` y por eso `PortadaGrande` pinta un `<span>`**: un `<div>` dentro de un `<button>` es HTML inválido. Por lo mismo el cuerpo de la tarjeta es todo contenido de frase.
    - **`PortadaGrande` se mudó a `src/components/portada-grande.tsx`** para romper un ciclo de imports: la tarjeta monta el modal y el modal pinta la portada. Node lo resolvía, pero un ciclo entre dos componentes es una trampa que se cobra en el primer refactor.
    - **En Actividad cambia además dónde van las reacciones**: salen de la columna de texto y pasan **a lo ancho** de la tarjeta, con la reseña. Estaban en la columna desde el 18-12-2026 para separarlas de los botones de biblioteca; sin esos botones ya no hay de qué separarlas, y a lo ancho los tres iconos dejan de ir justos de sitio.
    - **"Estás leyendo" pierde su atajo de un toque**, que pasa a costar dos. Se acepta: era el único botón suelto que quedaba en la portada, y dejarlo habría sido mantener dos lenguajes en la misma pantalla.
  - **Y se lee entera en la ficha del libro** (29-12-2026, `src/components/sinopsis-obra.tsx`). El modal la enseña recortada a ocho líneas y la ficha —que es donde uno entra a leer— no la enseñaba en absoluto. **Sin sesión no se pregunta a Google**: solo se enseña la que ya esté guardada. No es privacidad —`works` es catálogo— sino la cuota: esa ficha es la página que abre gente de fuera al recibir un enlace.
    - **La ficha NO llama a Google dentro del render, y esta línea decía lo contrario** (corregido el mismo 29-12-2026, `src/components/sinopsis-diferida.tsx`). Decía que la sinopsis iba «en su propio `<Suspense>`, porque detrás puede haber una llamada a Google la primera vez», y eso **era exactamente el fallo**: un `<Suspense>` evita que su contenido retrase el primer pintado, pero **no cierra el documento** — la respuesta HTTP sigue abierta hasta que se resuelven todos sus boundaries.
      - **El síntoma, reportado desde la beta**: al entrar en la ficha de un libro, mientras carga la sinopsis, «Compartir libro» y el botón de compra **no responden**; al recargar, con la sinopsis ya guardada, sí. Durante esa espera el navegador sigue oficialmente cargando y React no ha terminado de hidratar, y «Compartir» es cliente (`<dialog>` + `navigator.share`).
      - **Medido en producción**, Pixel 7 emulado con la CPU a un cuarto: `doc_complete` caía **siempre exactamente encima** de la sinopsis — 388 ms en un caso, 1161 ms en otro, y hasta 6 s con Google lento —, mientras que los botones estaban pintados a los 118 ms. Tras el arreglo, con Google retrasado 5 s a propósito: `doc_complete` **452 ms** y la sinopsis **2700 ms**, o sea **2,2 s después**.
      - **El arreglo es volver al patrón que ya usaba el modal**, del que la ficha se había salido: `SinopsisObra` solo **lee lo guardado** (una consulta a nuestra base, milisegundos) y, si no hay nada y hay sesión, monta un componente de cliente que pide `obtenerSinopsis` **después** de cargar la página. Es la misma acción de servidor que `modal-libro.tsx` usa desde el 28-12-2026.
      - **No se pierde nada de lo de abajo**: el relleno con el uso sigue igual, `description_fetched_at` se sigue escribiendo aunque no haya texto (comprobado: una obra de la que Google no tiene sinopsis queda marcada y no se vuelve a preguntar), y **sin sesión se sigue sin preguntar** (comprobado: tras una visita anónima a una obra fría, la columna sigue nula). **Ninguna política cambia**: `works` es catálogo.
      - **Lección, y vale para la próxima**: un `<Suspense>` reparte *cuándo se pinta* cada cosa, no *cuándo termina de cargar la página*. Un `await` lento dentro de uno sigue teniendo el documento abierto, y con él la hidratación — o sea que **toda la pantalla sigue muerta al toque**, no solo lo que está dentro del boundary. No se mete una llamada a un tercero en el render de una pantalla por el hecho de envolverla en un `<Suspense>`.
      - **No se reprodujo en automático**, y conviene saberlo: Chromium hidrata bastante más rápido que un móvil de verdad aunque se le frene la CPU, así que en las pruebas los botones sí respondían. Lo que está medido es la causa —el acoplamiento de `doc_complete` a la llamada a Google— y que ha desaparecido.
  - **La sinopsis SÍ se guarda, desde el 28-12-2026** (`supabase/migrations/20270103000000_sinopsis.sql`, casos 149-150). Hasta ese día **no se guardaba ninguna**: ni `works` ni `editions` tenían columna, y la única que la app enseñaba era la de `/catalogo/google/[id]`, pedida al vuelo y perdida en cuanto el libro entraba en el catálogo.
    - **Va en `works` y no en `editions`**, aunque Google la dé por volumen: la app agrupa por obra en todas partes (§5.4) y el modal habla de la obra. Por edición habría que elegir cuál enseñar, que es la misma pregunta con más pasos.
    - **Se rellena con el uso, no de golpe.** La primera vez que alguien abre el modal de un libro se pide a Google y se guarda; la segunda ya no se pide. `scripts/rellenar-sinopsis.mjs` hace la pasada completa y **está escrito y sin ejecutar**, por decisión del 28-12-2026.
    - **`description_fetched_at` se escribe aunque no haya texto**, y es lo que impide preguntar dos veces: con fecha puesta y `description` a NULL, el proveedor no tenía ninguna. Sin eso, una obra sin sinopsis gastaría una llamada en cada visita.
    - **Solo por id de volumen y por ISBN-13, nunca por título**, el mismo criterio que `rellenar-paginas.mjs` (§12): buscar "Patria" devuelve tres volúmenes distintos y la sinopsis podría ser la de otro libro. Una sinopsis equivocada se lee como un hecho.
    - **Se limpia de HTML al guardar, una vez** (`limpiarSinopsis`), nunca con `dangerouslySetInnerHTML`: es contenido de un tercero (§6).
    - **La pide una acción de servidor** (`obtenerSinopsis`), no la página: una lista trae nueve libros y pedir las nueve para enseñar una sería gastar nueve llamadas por cada lectura. **Exige sesión, y no por privacidad** —`works` es catálogo y se lee con `works_select using (true)`— sino porque detrás puede haber una llamada a Google y la cuota es nuestra.
    - **La escribe la clave de servicio**, como las altas de catálogo: `works` no tiene política de UPDATE y `authenticated` no tiene el grant, que es lo mismo que hace innecesario un trigger de inmutabilidad en `categories_reviewed_at` (§9). **Ninguna política cambia.**
    - **Resto conocido**: Google devuelve la sinopsis **en el idioma del volumen**, así que un libro cuyo volumen sea la edición inglesa la trae en inglés. Y a veces lo que da no es una sinopsis sino el índice. Es lo que hay en el proveedor; no se inventa nada.
  - **"Lo que dicen tus contactos": las reseñas ajenas, en la ficha del libro** (28-12-2026, `src/lib/resenas-contactos.ts` + `src/components/resenas-contactos.tsx`). Las lecturas terminadas **de otros** sobre esa obra, con su cara, su nombre enlazado a su perfil, su valoración y la reseña entera. Nació al pasar la estantería de un contacto a rejilla de tres (§12): ahí solo cabe un recorte, y hacía falta un sitio donde la reseña se lea completa. Va **antes** de "Reacciones de tus contactos" porque habla del libro y no de ti, y es lo único de esa pantalla que le sirve a quien todavía no lo tiene.
    - **NI UNA POLÍTICA NI UNA FUNCIÓN NUEVAS, y conviene ver por qué no hacen falta.** La consulta va con **el cliente del usuario**, así que `can_view` ya ha decidido qué lecturas pasan (§4.1): las de un contacto que comparte, las públicas, y ninguna con un bloqueo de por medio. El join a `user_books` es `!inner`, así que una lectura cuyo libro no se puede ver tampoco sale —en la práctica no puede pasar, porque una lectura nunca es más pública que su libro (§4.3), pero no se apoya en eso—. Las propias se quitan aquí, porque la ficha ya las pinta arriba.
    - **Los nombres salen de `tarjetas_de_perfil` (§4.17), no de `profiles`**, por lo mismo que en mensajes (§4.20): `profiles_select` solo deja leer el perfil de **tus** contactos, y una lectura **pública** puede ser de alguien que no lo es. Sin eso su reseña saldría firmada por "alguien".
    - **No copia nada** (§4.9): se lee en cada visita con RLS aplicada, así que en cuanto alguien deja de compartir o aparece un bloqueo, deja de enseñarse.
    - **Sin sesión no se enseña ninguna**, y no por una comprobación añadida: la ficha ya devuelve antes su rama de "Inicia sesión para añadirlo" (§12), así que esto queda detrás.
    - Tope de 20, que en la beta no se alcanza; el día que se alcance hará falta un "ver más" que hoy sería código muerto.
  - Los comentarios que te dejan a ti se leen y se responden en **la ficha de tu libro**, en "Comentarios de tus contactos", justo debajo de "Reacciones de tus contactos" y por el mismo motivo: el feed solo enseña lo de los demás. Ahí se juntan los del alta y los de la última lectura, ordenados por fecha; por eso cada comentario lleva de qué tabla salió, que es lo que hace falta para borrarlo.
  - Los que te dejan en el evento **de otra persona** —porque ya habías comentado ahí— se leen en `/actividad/[fuente]/[id]`, la pantalla de un evento suelto, a la que lleva el aviso (§4.15). Pinta ese evento con `EventoActividad`, igual que el feed, y no tiene lista ni paginación: es una conversación, no una pantalla más. Se llega solo desde Notificaciones; la vuelta atrás dice "‹ Notificaciones" por eso.
  - Ojo con el nombre: la reacción 📖 se llama "Yo también lo leí" y el botón se llamaba "También lo leí", casi igual, y hacen cosas distintas — la reacción es un gesto hacia el otro y no toca tu biblioteca; el botón sí. Renombrar el botón a **"Lo he leído"** (17-12-2026) los separa: en la tarjeta la reacción es solo el icono con su cuenta, pero en el `title` y el `aria-label` sí llegaban a verse casi iguales.
- **La cabecera de Inicio es tu cara a la izquierda y la marca a la derecha** (15-12-2026). El chip lila "TU ESPACIO LECTOR" se retiró: no decía nada que la pantalla no dijera ya, y su hueco es donde han ido el logo y la palabra "Libbook". Las dos piezas las pinta `Pantalla`: la cara siempre, y la marca solo cuando la pantalla se la pasa en `marca`, que únicamente hace Inicio.
- Inicio, con sesión: cabecera de marca, tarjeta de saludo, y luego **Estás leyendo** (2, `reading_status = 'reading'`), **Últimos leídos** (5, de `reading_sessions` terminadas por `finished_on`, no de `user_books`, para que una relectura cuente), **Lo último de tu círculo** (5), **Recomendado para ti** (5) y **Libros de la semana** (5, §4.19). El orden va **de lo tuyo a lo ajeno**: lo que estás leyendo, lo tuyo recién terminado, lo de tu círculo, lo que la app te propone y, al final, lo de la casa entera. Las cuatro últimas **no se pintan si están vacías**, para no dejar un titular sobre un hueco; "Estás leyendo" sí se queda, porque su texto vacío es la puerta de entrada de quien acaba de registrarse. No se llama "Seguir leyendo": no hay progreso de lectura (descartado), así que el título prometía algo que la app no hace.
  - **Las cuatro secciones de Inicio son carruseles horizontales** (27-12-2026, `src/components/tarjeta-libro.tsx`): "Últimos leídos", "Lo último de tu círculo", "Recomendado para ti" y "Libros de la semana". **"Estás leyendo" se quedó fuera unas horas y entró el mismo día**: ahí la acción principal ("Lo he terminado") se lee mejor al lado que debajo, así que no es un carrusel sino una **fila ancha con la misma portada de 104×146** (`FilaDestacada`). Es la única de la portada que no es ni fila pequeña ni tarjeta de carrusel.
    - **Rehecha el 28-12-2026, y con ella se cae el "el botón a la derecha" que decía esta línea.** Tenía `rounded-2xl border` alrededor de cada fila —la única sección de la portada con una caja por libro, lo que la hacía parecer de otra app— y el título a dos líneas. **Ahora va sin marco, el título ENTERO y el botón debajo del autor**, no al lado.
    - **El motivo es el ancho, y es medible**: con 104 px de portada más el botón a la derecha, la columna del medio se quedaba en unos 130 px, y ahí "Maldita Roma (Serie Julio César 2): La conquista del poder de Julio César" se leía "Maldita Roma (Serie Julio…". Bajando el botón, el texto se queda con el ancho entero de la fila. El autor sigue a una línea: ahí el recorte no esconde nada que no se adivine.
    - **`self-start` en el botón, NUNCA `items-start` en la columna.** Lo segundo fue el primer intento y **rompía justo lo que venía a arreglar**: con `align-items: flex-start` el enlace del texto deja de estirarse al ancho de la fila, así que el título largo **se salía por la derecha** en vez de pasar a la línea siguiente. Se cazó mirando la captura, no leyendo el código.
    - **La portada va al DOBLE, 104×146** (`rounded-[8px]`), contra los 50×70 de una fila. Es el motivo entero del cambio: estas cuatro secciones no son listas que se recorren sino escaparates de cinco libros que se miran de un vistazo, y ahí lo que identifica un libro es su portada, que a 50×70 no se veía.
    - **Título, autor y una línea propia de cada sección, TODO a una sola línea**, recortado con `truncate`. No es pereza: es lo que garantiza que todas las tarjetas de una fila midan exactamente lo mismo. Si el título pudiera ocupar dos líneas, los botones de unas tarjetas quedarían a una altura y los de otras a otra, y en horizontal eso se ve enseguida. Por lo mismo, una lectura sin fecha ni nota **no pinta el pie** en vez de dejar una línea en blanco.
    - **Los botones ya no van bajo la portada** (28-12-2026): se fueron al modal (arriba). Lo de abajo describe cómo eran mientras estuvieron ahí, y `BOTON_TARJETA` sigue existiendo para el día que vuelva a hacer falta un botón en una tarjeta sin modal.
    - **Los botones medían siempre 104×26** (`BOTON_TARJETA`, `src/components/botones.ts`), los dos y en las tres secciones que los llevaban. No es una variante decorativa de `BOTON_ACCION_LIBRO`: allí los botones van a la derecha de una fila y se ajustan a su texto; aquí van apilados bajo la portada y tienen que medir todos lo mismo. La letra baja a **10 px** porque "Me lo apunto" a 11 no cabe en 104, y antes que recortar el texto de un botón se baja un punto la letra.
    - **Quién avisa a quién NO cambia** (§4.15): desde "Lo último de tu círculo" los dos botones siguen notificando a quien publicó el evento, y desde "Recomendado para ti" y "Libros de la semana" siguen sin avisar a nadie, porque detrás no hay el evento de nadie sino tu propia estantería y un recuento de mucha gente. Los tres sitios comparten ahora `AccionesTarjeta`, que estaba escrito tres veces en `page.tsx` con diferencias solo en los campos ocultos del aviso.
    - **El sangrado hasta el borde no es cosmético**: `-mx-[22px]` contra el `px-[22px]` del marco, y el mismo padding por dentro. Si el carrusel cortara en el margen del contenido parecería que la fila se acaba ahí, y lo que tiene que parecer es que hay más a la derecha. Es el mismo recurso que ya usaban las pestañas de `Pantalla`, barra de scroll escondida incluida.
    - **La vuelta al ancla sigue funcionando, y ahora también de lado**: el `id` de la tarjeta va en su `<li>` y `IrAlAncla` sigue dentro de la lista (§12, 18-12-2026). Comprobado sobre la última tarjeta de un carrusel: vuelve con `scrollLeft` distinto de cero además del scroll vertical.
    - **En "Lo último de tu círculo", el nombre y el "hace 2 h" van en dos líneas** encima de la portada, no en una. A 104 px en una sola línea el nombre se recortaba en "anagarci…", que es justo lo que identifica el evento. El nombre sigue **fuera** del enlace a la ficha porque enlaza a su perfil (§12) y un `<a>` dentro de otro es HTML inválido.
    - **La fecha de "Últimos leídos" pasa a formato corto** ("27 dic 2026"): en largo se recortaba en "27 de dicie…", que no dice ni el mes. Y desde el **28-12-2026 el pie lleva la valoración en estrellas** sobre la fecha, en vez del "4,5 / 5" numérico que había: es la misma vara que la rejilla de tres (abajo), y a 104 px unas estrellas se leen de un vistazo y un número hay que leerlo.
    - **El hueco de portada va SIEMPRE detrás de la imagen**, al revés que en `PortadaLibro`, que elige uno u otro. El catálogo guarda `cover_url` de Open Library que devuelven un **GIF transparente de 1×1** cuando esa edición no tiene cubierta: la imagen "carga" (`naturalWidth === 1`) y no se ve nada. A 50×70 era un hueco que no se notaba; a 104×146 es un rectángulo blanco en mitad del carrusel. Así queda debajo el mismo icono que cuando no hay portada, y sin JavaScript —un `onError` obligaría a convertir la tarjeta en componente de cliente—. **Resto conocido**: esas URL falsas siguen en el catálogo y en el resto de la app siguen dejando el hueco en blanco; esto las tapa, no las corrige.
    - **Mi perfil no cambia**: sigue pintando "Recomendado para ti" en vertical con `FilaSugerencia`. El carrusel es solo de la portada.
  - **"Accesos rápidos" se retiró** (18-12-2026). Eran tres píldoras —Añadir, Pendientes, Lo quiero— al pie de la portada, y las tres llevaban a donde ya lleva la **barra inferior**, que sale en todas las pantallas y está siempre a mano. Repetirlas al final de Inicio solo alargaba el scroll. Con ellas se fue el componente `Acceso`.
  - **"Lo último de tu círculo" enseña los últimos libros del círculo, no el feed entero** (18-12-2026). Antes esta sección era `/actividad` recortada —la misma tarjeta `EventoActividad` con `compacta`—, y entonces las dos pantallas decían lo mismo con distinto tamaño. Lo que las distingue es **la tarjeta**, no la fuente.
    - **Volvió a mirar los dos tipos de evento el 19-12-2026, y es una corrección, no un capricho.** Nació siendo "solo altas" (`cargarAltas`, que pedía únicamente a `feed_altas`), y eso choca de frente con §4.18: un libro que un contacto añade **ya leído** no publica alta, solo lectura, así que la portada se saltaba justo esos. Pasó en la beta: una contacto añadió seis libros seguidos como leídos y en Inicio seguían saliendo los del día anterior, sin que nada dijera por qué. Ahora usa `cargarEventos`, la misma de `/actividad`.
    - **Y deduplica por persona y libro**, quedándose con el evento más reciente: quien apunta un libro y lo termina después publica dos eventos de la misma obra (§4.18), y en una lista de cinco eso es la misma portada dos veces. Por eso se piden el doble y se recorta después. En `/actividad` siguen estando los dos, que allí es la conversación y cada uno tiene sus reacciones.
    - La tarjeta es **la ligera**: `FilaLibro` como cualquier otro listado (§12), con una línea encima de **quién y cuándo** —el nombre enlazado a su perfil, fuera de `FilaLibro` porque su tercera línea vive dentro del enlace a la ficha— y la tercera línea diciendo qué hizo ("Quiere leer", "Lo tiene pendiente"). **Sin reacciones, sin comentarios, sin reseña y sin la foto del contacto**, que es lo que la distingue de Actividad y lo que la abarata: se fueron tres consultas de la portada (reacciones, fotos y su firma).
    - Conserva los dos botones de siempre, **"Lo he leído"** y **"Me lo apunto"**, que avisan a quien publicó el evento por la vía de §4.15, y el enlace **"Ver toda la actividad"**, que es a donde se va a tener la conversación.
    - Lo vigila `smoke51`: en Inicio salen el alta del contacto **y** el libro que añadió ya leído, no hay botones de reacción, no queda rastro de "Accesos rápidos", y en `/actividad` sigue estando todo. La portada **recorta, no esconde** — y el 19-12-2026 la prueba decía lo contrario ("la lectura NO sale") y **se reescribió, no se silenció**: afirmaba justo la regla derogada.
  - **"Recomendado para ti"** y **"Libros de la semana"** (§4.19) son las dos únicas secciones **sin enlace a una pantalla completa**, porque no hay ninguna detrás. Las dos llevan los mismos dos botones, que ahí **no avisan a nadie**: detrás no hay un evento de nadie, sino tu propia estantería en un caso y un recuento de varias personas en el otro, igual que en "Sus lecturas" de Contactos (§12).
  - **"Recomendado para ti" está en Inicio y en Mi perfil**, con el mismo nombre y la misma fila (18-12-2026). La fila vive en `src/components/sugerencia.tsx` para que no haya dos copias; el **marco** lo pone cada pantalla, igual que con `FilaLibro`: Inicio usa una tarjeta por fila y Mi perfil una sola tarjeta con separadores. Las dos consultas van dentro del `Promise.all` que ya había en cada pantalla, así que no añaden espera.
  - **El orden lo vigila `smoke51`**, y comprueba el orden, no solo que estén: mover una sección de sitio no debería pasar desapercibido.
  - **"Lo he terminado", atajo en "Estás leyendo"** (16-12-2026). Cada fila de esa sección —y solo de esa— lleva un enlace a `/libros/<id>/leido`, el formulario de siempre: valoración, reseña, nota personal, fecha opcional, visibilidad y "Guardar lectura". **No hay acción ni pantalla nueva**, a propósito. Se escribió primero un `terminarLectura` que cerraba la lectura de un toque y se borró el mismo día: `registrarLectura` ya hacía eso y más, porque desde siempre cierra la sesión abierta en vez de abrir otra (`abiertaId ? update : insert`), así que aquel atajo era una copia recortada de algo ya probado. Es además la pantalla que usa "Lo he leído" de Actividad para este mismo hecho, así que no se inventa un patrón nuevo. Se descartó un modal sobre Inicio: a 390 px ocupa casi toda la pantalla, obligaría a pedir la visibilidad de cada libro en curso para `maximo` (§4.3) —un viaje más en la portada—. El marco de la fila pasa del `<Link>` al `<li>`: un `<a>` dentro de otro `<a>` es HTML inválido y rompe el teclado. El enlace lleva `aria-label` con el título porque la sección puede traer dos libros y "Lo he terminado" dos veces no se distingue. Lo vigila `smoke41`, que comprueba sobre todo que **no se duplica la lectura**.
- **Las páginas leídas salen de la obra cuando la lectura no dice qué edición fue** (27-12-2026, `src/app/estadisticas/page.tsx`). Visto en la beta: Estadísticas decía **"0 páginas leídas"** con 39 libros terminados.
  - **La causa NO era que el catálogo no trajera páginas**, que es donde se mira primero y donde algo hay (solo 127 de 557 ediciones tienen `pages`). Era que **las 229 lecturas terminadas que había en producción tenían `edition_id` nulo — las 229, sin una sola excepción**: el formulario de "Leído" nunca ha pedido con qué edición se leyó, y el contador iba a buscar las páginas justo por ahí. No era un cero aproximado: era un cero estructural, y lo habría seguido siendo con el catálogo entero relleno.
  - El arreglo es **de lectura, no de escritura**: si la lectura no dice edición, se cae a una edición de la obra. **Arregla también lo que ya estaba escrito**, que es lo que no haría guardar `edition_id` de ahora en adelante. Medido: de 0 a **61.495 páginas** en producción, con **138 de 229 lecturas** contadas (60 %); las otras 91 son obras cuyo catálogo no trae `pageCount`, y la tarjeta **ya decía** de cuántas lo sabe.
  - **Es una estimación y por eso no se esconde**: una obra podría tener varias ediciones de distinto grosor. Hoy no pasa en ninguna —medido: **0 obras con dos ediciones con páginas distintas**—, pero si pasa se coge **la primera que las traiga, no la más gorda**, que inflaría el total.
  - **No toca autorización ni esquema**: es un campo más en el mismo select, leído con el cliente del usuario. `editions_select` es `using (true)` porque es catálogo. **Ninguna política cambia.**
- **Y el catálogo se rellenó con las páginas que le faltaban** (27-12-2026, `scripts/rellenar-paginas.mjs`), que era la otra mitad del problema de arriba: **de 620 obras, 493 no tenían páginas en ninguna edición** (80 %), porque Google no devuelve `pageCount` en todos los volúmenes y el alta guarda lo que le den. Quedó en **371 con páginas** (60 %), y en Estadísticas eso son **183 de 229 lecturas** contadas (80 %) y **81.041 páginas**.
  - **Se itera por EDICIÓN, no por obra**, al revés que `rellenar-categorias.mjs`: las páginas son de la edición, y escribir el número en la que no es sería inventarse ese dato.
  - **Y NO HAY RAMA "POR TÍTULO"**, que aquella sí tiene. Es la diferencia que justifica no copiar el script: buscar «Patria» en Google devuelve tres volúmenes distintos (§5.2), así que el `pageCount` podría ser el de otro libro. **Una categoría equivocada se ve y molesta; un número de páginas equivocado no se ve y falsea una estadística con una cifra concreta.** Solo se pregunta por id de volumen y por ISBN-13, que identifican un volumen y no una búsqueda. Con un filtro de sanidad encima (menos de 8 páginas o más de 10.000 se descartan): Google da `pageCount` 1 ó 2 para los extractos promocionales que cuela como volúmenes.
  - **Hizo falta `grant update on public.editions to service_role`** (`20270102000000_paginas_editions.sql`, casos 147-148), y el script falló **entero** sin él. Es el **cuarto** tropiezo con el mismo muro: `delete` sobre `work_genres` y `update` sobre `works` ese mismo día, `select` sobre `notifications` el 21-12, `delete` sobre `external_identifiers` el 26-12. En este proyecto los privilegios de tabla son explícitos uno a uno y **no se heredan**. `authenticated` queda fuera a propósito y **no hace falta trigger de inmutabilidad**, por lo mismo que con `works`: `editions` no tiene ninguna política de UPDATE, así que la puerta ya estaba cerrada por dos sitios. **Ninguna política cambia**: es un privilegio de tabla, no autorización (§4.1).
  - **El respiro entre llamadas tiene que ir en TODAS las vueltas, no al final del camino feliz.** Estaba al final, así que las que terminaban en `continue` —Google no trae el dato— se lo saltaban y salían disparadas: Google corta entonces por **ritmo**, no por cuota, y se perdieron **37 de 375**. Movido arriba y con un reintento a los 3 s, bajaron a 4, y una segunda pasada las recogió. Un 429 que se repite tras el reintento sí es la cuota diaria (1000) y entonces hay que parar.
  - **No puede pisar un dato bueno**: solo mira ediciones con `pages` a NULL. Es mejor garantía que un respaldo.
  - **Y Open Library SÍ se añadió como reserva, el mismo día**, a petición expresa: "algo offline, no cada vez que se busque en Libbook". Eso **deroga** lo que esta ficha decía hace unas horas —que no compensaba— y además **corrige una medición mía que estaba mal**: dije que Open Library conocía **1 de 162** de nuestros ISBN, y era falso. El fichero intermedio de ISBN se escribió desde Python en Windows con `\r\n` y el `split('\n')` dejó un `\r` pegado a cada uno, así que se pedía `ISBN:9788…\r`. El único que "se encontraba" era el último de la lista, que no llevaba `\r` detrás. **Open Library conoce la mayoría.** Lección: una cobertura de 0 sobre 40 es más probable que sea un fallo propio que un hecho sobre el proveedor — por eso se repitió con ISBN de control, y por eso el script lee de la base y no de un fichero.
    - **Sigue sin tocar el camino del usuario** (§6: el navegador nunca llama a las APIs externas, y una llamada más por búsqueda sería peor producto). Es un script puntual, como el de categorías.
    - **Dos vías, por ese orden.** Por **ISBN** (`api/books`, en lotes de 40 por llamada) identifica la edición exacta y no necesita freno. Por su **buscador** (`search.json` con title + author) agrupa por obra y da `number_of_pages_median`: ahí busca en vez de identificar, y por eso lleva freno.
    - **El freno de título sale de un fallo medido**: buscando *Charlie y la fábrica de chocolate* de Roald Dahl, Open Library devuelve **«El delicioso cuaderno de actividades», 20 páginas**. Es material derivado del mismo autor. Ahora uno de los dos títulos tiene que contener al otro tras pasar por `normalizarTitulo` —la misma del aviso de duplicados (§5.2)— y el autor tiene que compartir una palabra larga del nombre. **La comparación de autor mira cualquier palabra, no la última**: frenó en falso *El Buscón* porque el nuestro dice "Francisco Gómez de Quevedo y Villegas" y el suyo "Francisco de Quevedo", y en español el apellido de verdad no siempre va al final.
    - **Y hay un SEGUNDO freno, por género, que hace falta aunque el ISBN sea exacto.** Open Library dice que *Aristóteles y Dante descubren los secretos del universo* tiene **32 páginas** y tiene unas 360: es una ficha mal rellenada **con el título correcto**, así que el freno de arriba no la caza. Un mínimo global no serviría, porque un álbum infantil de 32 páginas sí existe. El umbral lo decide **la categoría de la obra** —que todas tienen desde esa misma mañana—: desde 8 en infantil, cómic, poesía, teatro y cuento; desde 50 en lo demás. Cazó 3.
    - **Los frenos pierden algún dato bueno y eso es lo que se busca**: *Veinte poemas de amor una canción desesperada: Pablo Neruda* se descarta porque nuestro título lleva una errata y el nombre del autor pegado. En la duda no se escribe: un número de páginas equivocado no se ve y falsea una estadística.
    - **Un fallo de Google ya no termina la vuelta**, que era un fallo de diseño: hacía `continue` y, con la cuota diaria agotada (1000 llamadas), **se perdieron 43 obras que Open Library sí tenía**. Ahora cae a la reserva y el resumen dice cuántas se quedaron sin preguntar a Google, para volver a pasarlo al día siguiente.
    - **Resultado: de 127 obras con páginas a 481 de 620 (78 %)**, y en Estadísticas **186 de 229 lecturas** y **82.908 páginas**. De las 139 que siguen sin ellas, 63 no tienen ni ISBN ni id de volumen (fixtures y altas manuales) y el resto no están en ninguna de las dos fuentes.
- La **categoría** se enseña como chip gris en la ficha (todas las de la obra). **En Biblioteca ya no**, desde el 28-12-2026: esa lista pasó a rejilla de tres y en 104 px no cabe un chip. El filtro `?categoria=` no cambia. En Estadísticas es el primer apartado, "Categorías más leídas", con una nota al pie de cuántos libros se han quedado sin categoría en el catálogo; en Mi perfil, "Mis categorías favoritas". La interfaz dice **categoría** en todas partes aunque la tabla se llame `genres`.
  - **Cuál es «la principal» lo decide `work_genres.position`** (27-12-2026, `20270101000000_categorias_revisadas.sql`). Hasta ese día esa columna **no existía**: la PK era `(work_id, genre_id)` y nada más, así que la fila de Biblioteca cogía una con `.find()` — la primera que llegara, arbitraria. Un libro podía verse etiquetado por su categoría **menos** representativa y no había forma de arreglarlo, porque no había nada que ordenar. Mismo patrón que `work_contributors.position`, que ya estaba en el esquema inicial por este motivo (el primer autor es el autor).
  - **Solo se tocaron los dos sitios donde se enseña UNA**: la fila de Biblioteca y la ficha. **Perfil y Estadísticas cuentan todas las categorías agregadas**, no eligen una, así que ordenarlas ahí no cambiaría nada en pantalla. Las filas que ya existían nacieron todas a `0`, o sea empatadas, que es exactamente lo que pasaba antes: esto no cambia nada hacia atrás.
  - Los **seis** sitios que escriben `work_genres` (altas de catálogo, por ISBN, manual y el relleno) escriben ya su `position` por el orden que devuelve el diccionario, de más específica a menos. **Resto conocido** en `anadirGeneros` (alta manual): como añade por tandas, una segunda tanda vuelve a empezar en `0` y empata con la primera. No empeora nada —antes empataba todo— y las obras manuales son minoría.
  - **Efecto conocido y pendiente de decidir**: `/libros/nuevo` pinta **todas** las categorías para elegirlas a mano, y con 36 es una lista larga a 390 px. Se dejó tal cual; agruparlas por Ficción / No ficción es un cambio de UI aparte.
- Biblioteca de un contacto (`/perfil/[username]`): portada, título y autor, **sin el año** —se mira de pasada, no es la ficha—, la **valoración** en la tercera línea (el chip de estado solo queda para "Leyendo" y "Abandonado", que la pestaña no distingue; **hasta el 21-12-2026 eso no era cierto en "Los quiere"**: el código comparaba la etiqueta con `"Lo quiere"` y `describeEstado` devuelve `"Lo quiero"` —habla desde el dueño del libro—, así que no coincidía nunca y el chip se pintaba siempre, justo en la pestaña donde su propio comentario decía que no debía salir) y "Lo he leído" y "Me lo apunto" cuando no lo tienes. **Desde el 28-12-2026 va en rejilla de tres** (arriba): la valoración baja al pie de la tarjeta y pierde el "4,5 / 5", los botones se apilan debajo de la portada, y las **reseñas quedan debajo, recortadas a tres líneas**, con el texto entero en la ficha del libro (arriba). Desde el 14-12-2026 va en **tres pestañas con los mismos criterios que tu propia biblioteca**: Sus lecturas (todo lo que no es `to_read`) · Pendientes (`to_read`+`owned`) · Los quiere (`to_read`+`not_owned`), con `?estado=lecturas|pendientes|quiere`. Reusa el componente `Tabs` de `pantalla.tsx`, que se exportó para esto porque esta pantalla lleva su propio marco y no usa `Pantalla`. El filtrado es en memoria sobre lo que RLS ya ha dejado pasar: una pestaña vacía solo significa que esa parte no se comparte, y las pestañas no se pintan si no hay nada visible.
- **Listas: retiradas** (14-12-2026). "Crear una lista para guardar un libro" complicaba la ficha sin aportar nada frente a los estados y la wishlist. Se han borrado `src/app/listas/`, `src/lib/listas-actions.ts`, el formulario "Añadir a lista" de la ficha y el bloque de listas del perfil público (una acción de servidor exportada sigue siendo un endpoint aunque nadie la llame). **Las tablas `lists` y `list_items` y su migración se quedan**: borrarlas es irreversible y no hacen daño vacías. Si se decide tirarlas, hace falta una migración nueva y repasar la matriz pgTAP. Al retirarlas solo había 4 listas, todas de cuentas de prueba.
- **Los dos banners de Inicio comparten marco** (25-12-2026, `src/components/banner-promo.tsx`): el de instalar la app y el de invitar a un amigo, que hasta hoy no existía —era un botón suelto en Contactos y en Actividad—. Fondo melocotón, ilustración apaisada de 84 px a la izquierda, título, texto, botón morado y «×».
    - **Melocotón y no lila ni blanco.** §12 reservaba el melocotón a las pantallas sin sesión, pero justo encima va la tarjeta de saludo, que es un degradado lila, y un banner lila se leía como parte de ella —el mismo motivo por el que el de instalar era blanco—. El blanco tampoco vale ya, porque con ilustración el banner tiene que pesar más que una nota al pie. El melocotón es color de marca, no uno nuevo, y es el único que se separa a la vez del lila de arriba y del blanco de la pantalla.
    - **Nunca salen los dos a la vez**: el de invitar cede el paso (`useBannerInstalarVisible`), porque la fase 2 mide retención y esa gana al crecimiento. Cada uno se descarta por su lado, 30 días en `localStorage`, y el de invitar deja además de ofrecerse a los 10 contactos, el mismo tope que ya usaba el botón de Actividad.
    - **El banner NO sustituye al modal de invitar: lo abre.** El diseño de referencia traía las dos cosas diciendo lo mismo, y un modal que solo anuncia algo se interpone sin aportar. El modal se queda porque **hace** algo —WhatsApp, copiar y el enlace a la vista por si el portapapeles falla— y se rehízo con la estética del banner: ilustración grande, título, párrafo, botón ancho y «Ahora no». El botón de WhatsApp pasa a morado, por coherencia de paleta y no por descuido.
    - **La ilustración es apaisada, no cuadrada**: son cuatro figuras y en un cuadrado de 60 px eran una mancha. Y el título va a 14 px porque a 15 «Leer es mejor en compañía» se partía en dos líneas.
    - **El componente de texto va declarado fuera del render.** Dentro sería un componente distinto en cada pintada y perdería su estado; lo caza `eslint` (`react-hooks/static-components`), no la vista.
- Ilustraciones en `public/img/`: `logo-libro.png`, `ilustracion-home.webp`, `banner-invitar.webp` y `banner-instalar.webp` (reales, no generadas por nosotros, con fondo transparente) y `ilustracion-acceso.svg`, exportada del Figma para las tres pantallas sin sesión.
    - **Cada banner declara las medidas de su ilustración**, no las hereda del marco (25-12-2026). `BannerPromo` las tenía escritas a fuego a 720×336, que es la proporción de la de invitar; la de instalar sale del recorte casi cuadrada (720×604), y con el alto ajeno `next/image` reservaría un hueco que no es el suyo y la fila daría un salto al cargar. El ancho sí es común: 84 px, y el alto el que toque.
    - **Se procesan con Playwright y un `canvas`**, como los iconos de la PWA (`pw-smoke/hacer-iconos.js`), para no añadir una librería de imagen al proyecto (§2). Hay dos scripts en el scratchpad: `optimizar-img.js` (redimensiona y pasa a WebP **sin recortar**, porque recortar cambiaría el encuadre y con él los tamaños fijos con que se pinta) y `recortar-fondo.js`.
    - **`recortar-fondo.js` no hace un «blanco → transparente» global**, que agujerearía los dientes, los cordones de una sudadera o un jersey color crema: es un relleno por difusión **desde los bordes**, así que solo desaparece el blanco que conecta con el exterior. Hizo falta porque `banner-invitar` llegó con fondo blanco sólido —el 45 % de la imagen— y sobre el melocotón habría salido un recuadro.
    - **`ilustracion-home` pesaba 1,76 MB** y pasa a 78 KB en WebP a 800 px, que es de sobra para los 208 px en que más grande se pinta. Ojo con la lectura fácil: `next/image` ya servía una versión optimizada, así que **nadie descargaba 1,76 MB**; lo que ahorra es repo, despliegue y el procesado de ese original en cada primera petición.
- Las tres pantallas sin sesión (home, `/login`, `/registro`) comparten marco, marca e ilustración en `src/components/acceso.tsx`, y las tres ofrecen Continuar con Google, Iniciar sesión y Crear cuenta. Antes la home usaba las imágenes y login/registro un SVG dibujado aparte, así que cambiaban de aspecto al navegar entre ellas. Login y registro llevan el formulario en una tarjeta blanca sobre el degradado, con botón de volver arriba a la izquierda.
- La **foto de perfil** se elige en Perfil → Editar, encima del formulario, y se guarda **al elegirla** (no espera a "Guardar cambios"), con vista previa inmediata y un "Quitar foto" debajo. Dónde se pinta y quién la ve: §4.14.
- **Nombre de usuario** (14-12-2026), reglas en `src/lib/usuario.ts`, único sitio donde viven porque las comparten el registro, el perfil y `/bienvenida`: minúsculas, números o `_`, de 3 a 30. Las mayúsculas **no son un error**: se pasan a minúscula según se teclea (antes el `pattern` del `<input>` las rechazaba con un mensaje del navegador). El texto de ayuda es "Puedes usar letras, números o «_»", porque el anterior parecía exigir las tres cosas. Si el nombre ya está cogido se dice tal cual ("Ya hay un usuario con ese nombre"), no un error genérico: se comprueba **antes** del alta con el cliente admin, porque si no el fallo salta dentro del trigger que crea el perfil y Supabase solo devuelve "Database error saving new user". Los campos del registro son **controlados** (`useState`) para que un fallo no borre el email y la contraseña.
- **Quien entra con Google elige nombre antes de seguir** (14-12-2026). El trigger le pone `user_` + los diez primeros caracteres de su uuid; esa forma exacta la reconoce `usuarioAutomatico()`, así que no hace falta ninguna marca nueva en la base. `/auth/callback` le manda a `/bienvenida`, e Inicio repite la comprobación por si vuelve sin haber elegido. La invitación pendiente se cumple **allí**, no en el callback, para que su solicitud no llegue firmada con el nombre automático. `/bienvenida` no lleva barra inferior ni botón de volver: es el último paso del registro.
- **Recuperar contraseña** (14-12-2026): `/login` enlaza a `/recuperar`, que pide el email y responde **siempre lo mismo** exista o no la cuenta (no se enumera a nadie). `pedirRecuperacion` (`src/lib/auth-actions.ts`) llama a `resetPasswordForEmail` con `redirectTo = ${origen}/auth/callback` **sin parámetros**: la lista blanca de Supabase no admite comodines y `supabase config push` está prohibido (sobrescribiría el `client_id` de Google en producción). Para saber que ese callback viene de una recuperación y no de un login normal se deja la cookie `libbook_recuperando` (30 min, `src/lib/recuperacion.ts`); el callback la lee, la olvida y manda a `/cuenta/clave`. Si el correo se abre en otro aparato la cookie no está y se aterriza en Inicio con sesión: por eso Perfil → Mi cuenta tiene "Cambiar mi contraseña", que lleva a la misma pantalla y funciona con cualquier sesión. `src/app/cuenta/clave` avisa "Ese enlace ya no vale" si no hay sesión. La plantilla en español está en `supabase/templates/recovery.html` + `supabase/config.jsonc`, **sin subir**.
    - **Ya funciona de verdad, desde el 22-12-2026**: hay SMTP propio (Strato, sobre `libbook.es`) y está comprobado con un correo real que llega al buzón. Lo de abajo es el diagnóstico del día anterior, cuando no llegaba, y se deja escrito porque explica por qué hubo que montarlo.
    - **Y hasta el 21-12-2026 esta ficha decía algo falso: que el correo "sale por el remitente compartido de Supabase (poco fiable, cae en spam)".** No era que cayese en spam: **no se enviaba**. La documentación de Supabase es literal — *"Unless you configure a custom SMTP server for your project, Supabase Auth will refuse to deliver messages to addresses that are not part of the project's team"*, y el resto falla con *"Email address not authorized"*. O sea que **recuperar contraseña no le ha funcionado nunca a nadie de la beta**: solo al titular, que sí está en el equipo de la organización. El código del flujo está entero y es correcto; lo que falta es el transporte.
    - El límite, además, es de **2 correos por hora y por proyecto** (no por usuario) en todos los planes, y la propia documentación dice que ese remitente *"is not meant for production use"*.
    - **Sin SMTP propio no se podía activar la confirmación del alta**, porque habría dejado a cualquiera que no fuese el titular sin poder crear cuenta. Con SMTP propio sí se pudo, y **está encendida desde el 22-12-2026**. Ver §9, "Correo saliente".
    - **El enlace del correo va ahora a `libbook.app`, no a `supabase.co`** (21-12-2026, `src/app/auth/confirm/route.ts`). Las plantillas usaban `{{ .ConfirmationURL }}`, que apunta a `<proyecto>.supabase.co/auth/v1/verify?...` y solo después devuelve a la app: **eso se leía en el correo**, y en uno de contraseña un dominio que el usuario no reconoce tiene la pinta exacta de un phishing (los filtros también penalizan que el remitente, `libbook.es`, y el enlace no tengan nada que ver). Ahora las dos plantillas construyen `{{ .SiteURL }}/auth/confirm?token_hash={{ .TokenHash }}&type=…` y es nuestra ruta la que canjea el token con `verifyOtp`. Es el patrón que Supabase documenta para apps con render en servidor, no un apaño.
      - **De paso arregla un fallo real: el enlace ya funciona desde otro aparato.** El camino de `/auth/callback` usa PKCE, cuyo verificador vive en una **cookie del navegador que pidió el enlace**, así que pedir la recuperación en el portátil y abrir el correo en el móvil fallaba. `verifyOtp` con el `token_hash` no necesita esa cookie. Por eso se retiró el aviso "ábrelo en este mismo dispositivo" de la pantalla de registro.
      - **`/auth/callback` NO se retira**: Google vuelve por allí con un `code`, que es otro mecanismo. Y **la cookie `libbook_recuperando` se queda**, con la rama del callback que la lee, por los correos ya enviados con la plantilla vieja y por si alguna vez se pega mal una plantilla en el panel. No estorba.
      - **El tipo se comprueba contra una lista cerrada** antes de pasárselo a `verifyOtp`: sale de la URL y es lo que abre la sesión. Un token inválido, caducado o ausente va a `/login?error=enlace`, **sin distinguir cuál de los tres**: decir "ya se ha usado" confirmaría que ese token existió.
      - **Al cambiar las plantillas hay que volver a pegarlas a mano en el panel** (`supabase config push` sigue prohibido). Mientras no se peguen, los correos siguen saliendo con el enlace viejo — que funciona, porque el callback sigue entero.
- **Invitar a un amigo** (14-12-2026): el enlace es `/i/{usuario}`, no un código opaco — así no hace falta ni columna nueva, ni una función que se salte el RLS de `profiles`, ni su prueba pgTAP. `src/app/i/[username]/route.ts` valida el nombre con la regex de siempre y **no comprueba si existe** (evitar enumeración): con sesión manda la solicitud y va a `/perfil/{usuario}`; sin ella guarda la cookie `libbook_invita` (7 días, httpOnly) y redirige a `/registro?invita={usuario}`, que enseña "@x te ha invitado…". Al terminar el registro o el login, `cumplirInvitacionPendiente()` (`src/lib/invitacion-servidor.ts`) inserta en `contacts` con `requester_id = auth.uid()`: **la solicitud va del recién llegado al dueño del enlace**, que es lo único que permite la política `contacts_insert` sin tocar privacidad. El botón vive en Perfil → Contactos y en Actividad, y en Actividad **desaparece al llegar a 10 contactos aceptados**. El modal (`src/components/invitar-amigo.tsx`) ofrece WhatsApp (`wa.me/?text=`) y copiar, con el enlace siempre a la vista por si falla el portapapeles. Las URL se construyen con el origen real de la petición (`src/lib/origen.ts`), que desde el 20-12-2026 ya puede fijarse con `NEXT_PUBLIC_SITE_URL` en Vercel ahora que hay dominio.
- **Se instala en la pantalla de inicio** (14-12-2026): `src/app/manifest.ts` (que Next sirve en `/manifest.webmanifest`), los iconos en `public/icons/` y `appleWebApp` + `themeColor` en el layout. El valor no es técnico: la fase 2 mide retención a 1 semana y a 1 mes (§8), y un enlace que llegó por WhatsApp se pierde en el historial mientras que un icono se vuelve a tocar. Fondo de arranque en el melocotón de la marca (`#FDEFE2`, el mismo de los iconos, para que el icono no se recorte sobre otro color) y barra de estado en blanco, que es el fondo de casi todas las pantallas. El icono de iOS va aparte porque **no admite transparencia**: la rellenaría de negro. El `maskable` lleva el libro dentro del 80 % central, que es lo que Android puede recortar a círculo. Los iconos se generan desde `public/img/logo-libro.png` con `pw-smoke/hacer-iconos.js`, que usa Playwright (ya instalado para las pruebas) en vez de añadir una librería de imagen al proyecto.
  - **Y ahora se ofrece, que no es lo mismo que que se pueda** (18-12-2026, `src/components/instalar-app.tsx`). El manifest estaba desde el 14-12 y la gente de la beta seguía entrando por el enlace: nadie busca "instalar" en el menú de su navegador. Hay **cinco situaciones y cada una necesita otra cosa** (cuatro hasta el 01-01-2027, cuando se separó Chrome de iPhone de Safari: ver abajo), así que no vale un botón único.
    - `prompt` — Chrome/Edge/Android han disparado `beforeinstallprompt`. Es el **único** caso en que se instala de un toque.
    - `ios` — Safari de iPhone o iPad: **no existe ninguna API**, en ninguna versión, ni la de Chrome ni otra. Lo único que se puede hacer es decir dónde está el botón de Compartir.
    - `dentro` — el navegador que va dentro de otra app (WhatsApp, Instagram…). Ahí no se puede instalar nada, y **es justo donde aterriza quien llega por una invitación** (§12, "Invitar a un amigo"), que es el caso que más importa. En vez de un botón que no haría nada se ofrece la salida: copiar el enlace y abrirlo en el navegador de verdad. Se reconoce por la UA — `; wv)` en Android; en iOS, la **ausencia** del token `Safari/`, que es lo que distingue un WKWebView incrustado de Safari.
    - `menu` — el resto. Se puede, pero desde el menú del navegador. Ahí **no sale banner**: la entrada está en Mi cuenta y no merece robarle sitio a la portada.
  - **El service worker existe por una sola razón, y sigue sin cachear nada** (`public/sw.js`). Esto **deroga en parte** el "sin service worker, a propósito" que figuraba aquí, y conviene separar las dos mitades de aquella frase: el **motivo** de entonces —§4.10, y que aquí no hay nada que cachear que no sea del usuario— **sigue intacto, y es justo por lo que su manejador de `fetch` está vacío**. Lo que ha cambiado es que hace falta uno **registrado** para que Chrome dispare `beforeinstallprompt`: su propia nota dice que quitaron ese requisito para instalar **desde el menú** (108 en móvil, 112 en escritorio) pero que "the algorithm that displays the install prompt still requires the presence of a `fetch()` handler". Sin él, en Android quedarían tres toques y una explicación en vez de un botón.
    - **No cachea nada, y es lo que lo mantiene dentro de §4.10**: una respuesta guardada ahí sobreviviría a cerrar sesión, a cambiar de cuenta y a "borrar mi cuenta" (§9), y podría seguir enseñando algo cuya visibilidad acaba de pasar a privado. Los estáticos ya los guardan el navegador y la CDN, así que tampoco hay nada que ganar. Las fotos de perfil no se podrían cachear aunque se quisiera: van firmadas y su URL cambia cada hora.
    - Las **notificaciones push**, cuando se hagan, vivirán ahí: es el único sitio donde pueden vivir. Entonces tendrá una segunda misión y seguirá sin cachear nada.
    - **Retirarlo no sería borrar el fichero**: a quien ya lo tenga registrado no le llegaría la noticia y se quedaría con la última copia para siempre. Habría que publicar ahí un `self.registration.unregister()` y esperar a que todo el mundo pase por él. Está escrito en su cabecera.
  - **El evento se escucha desde el layout raíz** (`SoporteInstalacion`, que no pinta nada), no desde el banner: puede saltar en cualquier pantalla —típicamente en `/registro`, al poco de llegar— y si solo lo escuchara Inicio se perdería por el camino y el botón de un toque no aparecería nunca. El estado vive fuera de React y se lee con `useSyncExternalStore`, no con un `setState` dentro de un `useEffect`: lo que hay que mirar (la UA, el modo de pantalla, `localStorage`) es externo y no cambia solo.
  - **No se le ofrece a quien acaba de registrarse**, aunque ese sea el momento de más disposición y sea tentador: instalaría un icono que abre una app vacía, y el alta es el punto más frágil del embudo (quien entra con Google pasa además por `/bienvenida`). El banner de Inicio espera a que haya **algo dentro** — un libro propio o movimiento del círculo.
    - Eso se mide con un **recuento de `user_books`**, no con las listas que ya pinta la portada: un libro "pendiente" no sale ni en "Estás leyendo" ni en "Últimos leídos", así que mirar esas dos daría por vacía una biblioteca que no lo está. Lo cazó `smoke50`. Va dentro del `Promise.all` que ya había y es `head: true`, así que no añade espera ni trae filas.
    - Se descarta con "Ahora no" y no vuelve en 30 días (`localStorage`). La **entrada permanente** está en Perfil → Mi cuenta y no se descarta nunca, que es donde se va a buscarla a propósito y el único sitio útil en iPhone.
    - **Justo debajo, en Mi cuenta, va el interruptor de los avisos push** (§4.15, 21-12-2026), y ese orden no es casual: en iPhone no llega ninguna push si antes no se ha instalado la app, así que ofrecer primero lo segundo sería ofrecer algo que no funcionaría. No lleva banner en ninguna pantalla: a diferencia de instalar, esto no hay que vendérselo a nadie, y una petición de permiso con la que se tropieza se contesta que no sin leer — y un "no" no se deshace desde la web.
  - Lo vigila `smoke50`, que recorre las cuatro situaciones cambiando la UA del contexto y, como Chromium bajo automatización no dispara `beforeinstallprompt`, lanza uno sintético: lo que se prueba así es nuestro oyente y nuestro botón, que es lo único nuestro que hay en ese camino.
### «Lleva Libbook contigo»: el modal de instalar y activar avisos (01-01-2027)

`src/components/modal-llevatelo.tsx` + `src/lib/llevatelo.ts`. Ofrece las dos
cosas juntas —añadir la app a la pantalla de inicio y activar los avisos— a
los ~75 segundos de **uso real**.

- **POR QUÉ UN MODAL**, cuando §12 dice que un banner se lee de paso y un modal
  se interpone. Porque lo que ofrece **son dos acciones de un toque**, que es
  justo para lo que §12 reserva los modales; y porque el banner de instalar
  lleva desde el 18-12-2026 en Inicio sin que la beta lo use: se lee de paso,
  sí, y también se ignora de paso. El de avisos ni siquiera tiene banner —vive
  en Mi cuenta y hay que ir a buscarlo a propósito (§4.15)—.
- **NO DUPLICA NADA, y eso es la mitad del trabajo.** La detección de
  plataforma y el evento de Chrome salen de `useInstalacion`, que es **el
  mismo store de módulo** que usa el banner; los avisos, de `push-cliente.ts`
  tal cual. Este fichero decide **qué** se ofrece y **cuándo**, nunca cómo se
  hace ninguna de las dos. Cero dependencias, cero endpoints y cero variables
  de entorno nuevos: el backend de push estaba entero desde el 21-12-2026.
- **EL CONTADOR ES DE INTERACCIÓN, NO DE RELOJ**, y por eso vive en
  `llevatelo.ts` y no en un `setTimeout`. Un temporizador a secas dispara
  igual en una pestaña que alguien abrió y olvidó, que es justo a quien no hay
  que interrumpir. Tres condiciones, y las tres hacen falta: que haya tocado
  algo (`pointerdown`, `keydown` o `scroll`), que la pestaña esté **visible**
  —se para al cambiar de app y sigue donde estaba al volver— y que **no haya
  ningún `<dialog open>`**. Esto último no es teórico: Libbook tiene tres, y
  uno es el de compartir un libro; un segundo modal encima del que la persona
  acaba de abrir sería exactamente «interrumpir una acción importante». Si lo
  hay, el turno **no se pierde: se retrasa**.
- **VA EN EL LAYOUT RAÍZ, Y DENTRO DE `ProveedorCara`.** En el layout porque
  Next solo repinta el segmento que cambia, así que es lo único que hace que
  el contador sobreviva a navegar por la app (§12, el mismo motivo que la
  cara). Y **dentro** del proveedor porque lee la promesa del perfil para
  saber si hay sesión: fuera, el contexto sería `null`, el modal no saldría
  nunca **y `tsc` no diría nada**. Se escribió fuera al primer intento.
- **SOLO CON SESIÓN**, y es una decisión: desde el 01-01-2027 la ficha de un
  libro y un perfil público se abren **sin cuenta** (§4.24), y ahí el modal
  competiría con «Crear cuenta», que es lo que esas pantallas quieren.
  Coherente además con que el banner de instalar espere a que haya algo
  dentro: instalar un icono que abre una app vacía no retiene a nadie.
- **SE ENCOGE A LO QUE FALTA.** Quien ya la tiene instalada no vuelve a ver
  ese bloque; quien ya tiene los avisos, tampoco el suyo; con las dos hechas
  **no sale**. Y nada de eso se persiste: el estado se relee del navegador en
  cada visita, porque es el único que no miente — una marca guardada seguiría
  diciendo «hecho» después de desinstalar la app o revocar el permiso desde
  los ajustes del sistema.
- **Catorce días al descartar** (`libbook_llevatelo_oculto`), y **una vez por
  pestaña** (`libbook_llevatelo_visto`, en `sessionStorage`, que muere con
  ella). Son **tres cadencias distintas** contando los banners —30 días el de
  instalar y el de invitar, para siempre el de la apertura— y queda dicho: un
  modal molesta más que un banner, así que vuelve antes.
- **El clic fuera NO cierra**, a propósito: un `<dialog>` nativo no lo hace
  por su cuenta y **ninguno de los tres de Libbook lo añade**. Hacerlo solo
  aquí sería que el mismo gesto hiciera cosas distintas según el modal.
  Cierran la ×, «Ahora no, gracias» y **Escape**, que el `<dialog>` entrega
  como `cancel`. Los tres cuentan como «ahora no».
- **El `m-auto` y el cierre al desmontar**, las dos trampas ya pagadas (§12):
  Preflight de Tailwind pone `margin: 0` a todo y mata el centrado del
  navegador, y un `<dialog>` que se va abierto deja la pantalla siguiente
  inerte. `smoke64` mide el centrado **en los dos ejes**, que es donde falló
  el de compartir el 27-12-2026.
- **EL TEXTO NO PROMETE LO QUE NO LLEGA.** El diseño de referencia decía
  «Recibe avisos de nuevos seguidores y actividad de tu comunidad», y eso es
  falso dos veces: las push son de **cuatro cosas y solo cuatro** (§4.15)
  —mensaje, comentario en un alta, comentario en una lectura y quien pida
  seguirte—, y desde la apertura (§4.24) seguir a alguien con perfil público
  **ni siquiera genera solicitud**, así que un seguidor nuevo es justo el caso
  que más ocurre y **no suena**. Las reacciones y «se ha apuntado tu libro»
  tampoco: se encuentran al abrir, por decisión expresa. El **caso 142** de la
  suite salta si alguien amplía esa lista. El modal dice lo que es verdad, y
  `smoke64` falla si alguien vuelve a escribir «nuevos seguidores».

### El fallo que esto destapó: Chrome de iPhone no instala nada (01-01-2027)

`situacionDelNavegador` metía Chrome, Firefox y Edge de iOS en la misma rama
que Safari (`/CriOS|FxiOS|EdgiOS/` contaba como «navegador propio»), así que
les decía **«toca Compartir y elige Añadir a pantalla de inicio»**. En esos
navegadores ese gesto crea **un marcador, no la app**: no abre a pantalla
completa y —lo que de verdad importa— **las push no llegan nunca**, porque
WebKit solo expone la Push API a una web app añadida **desde Safari**.

- Son **cinco situaciones** ahora, no cuatro: se añade **`ios-otro`**, que
  recibe «abre este mismo enlace en Safari» y el botón de copiar. El banner de
  Inicio lo hereda solo, porque comparte la función.
- **EN IOS LOS AVISOS NO SE OFRECEN HASTA TENER LA APP PUESTA**, y eso se
  comprueba **en el modal** aunque hoy sea redundante: `soportaPush()` ya
  devuelve false ahí, pero eso es depender de un detalle del navegador ajeno.
  Si Apple expusiera mañana `PushManager` fuera de standalone se ofrecería un
  botón que no puede funcionar. La regla se escribe donde se decide.
- Lo vigilan los casos 5 y 6 de `smoke64`.

### Verificación, y lo que falta para que esto funcione de verdad

`smoke64` cubre siete casos: que no sale sin tocar nada aunque pasen dos
minutos, que sale a los ~75 s, el centrado en los dos ejes, que «Ahora no»
deja la marca y no vuelve, que **espera a que se cierre otro `<dialog>`**, y
las tres plataformas de iOS. El tiempo se mueve con `page.clock`, no
esperando: son siete casos a 75 s. El permiso se **finge** a `default` con
`addInitScript`, porque Chromium bajo automatización lo deja en `denied` y no
hay forma de concederlo (§4.15); y `beforeinstallprompt` tampoco lo dispara,
así que se lanza uno sintético, como en `smoke50`.

**Y `smoke50`, que es el del banner, estaba roto desde antes y nadie lo
sabía.** Buscaba el texto «Instala Libbook», que es el del **botón**, no el
del banner: se titula **«Tenla a mano»** desde que se rehízo con `BannerPromo`
el 25-12-2026, y desde entonces la prueba no encontraba nada y nadie la lanzó.
Se corrige, no se silencia. Le faltaban además dos cosas que este cambio hace
evidentes: **dar por leído el banner de la apertura** (§4.24) antes de la
primera carga —va primero y los otros dos le ceden el paso, así que mientras
esa noticia siga sin leer no se pinta ni el de instalar ni el de invitar, y
cada caso medía ese aviso en vez del navegador—, y un **quinto caso para
Chrome de iPhone**, que es la rama nueva. Ojo al escribirlo: el texto de esa
rama **nombra** «Añadir a pantalla de inicio» para decir que ahí solo crea un
acceso directo, así que buscar esa frase no distingue nada; lo que no debe
salir son los **pasos** de Safari («En Safari, toca…»).

**Las cuatro variables de push ya están en Preview** (01-01-2027):
`NEXT_PUBLIC_VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT` y
`PUSH_SECRET` vivían **solo en Production**, que es el mismo fallo que §2
documenta y que ya mordió el 30-12-2026 con Instagram: una variable que solo
está en Production **no existe en Preview**, así que allí `soportaPush()`
devolvía false y el modal solo ofrecía instalar. Subidas con
`npx vercel env add <NOMBRE> preview` y, lo que de verdad hace falta,
**redesplegado después**: una variable añadida al panel no entra en un
despliegue que ya existe. Comprobado de dos formas: la clave pública viaja en
el bundle del preview, y `smoke64` exige «Activar notificaciones» dentro del
modal y pasa allí.

### LANZARLO CONTRA EL PREVIEW DESTAPÓ TRES FALLOS DE LA BATERÍA, Y NINGUNO ERA DEL PRODUCTO

Los tres estaban en verde en local y en rojo fuera, que es la peor clase de
prueba: la que dice que sí cuando no lo ha comprobado.

- **`registrar.js` pulsaba `button[type="submit"]` a secas**, o sea el primero
  del DOM. En el preview ese primero es el de **Instagram**, que va encima, y
  la prueba acababa en `business.facebook.com`. En local ni se pinta, porque
  ahí no está configurado. Es el helper que comparten los 56 scripts, así que
  el arreglo —acotarlo al formulario del correo con
  `form:has(#password) button[type="submit"]`— vale para todos.
- **`smoke64` tocaba la pantalla con un clic en una coordenada fija**, y esa
  coordenada cayó encima de «Cuéntamelo con tus palabras»: esa puerta solo se
  pinta con `ANTHROPIC_API_KEY` puesta (§4.22), que en Preview está y en local
  no. La prueba navegaba a `/buscar` y medía otra pantalla. Ahora el gesto es
  **una tecla**, que cuenta igual como interacción y no lleva a ninguna parte.
- **Y el de verdad: el reloj falso avanza DE GOLPE.** Si `page.clock.runFor`
  corre antes de que React haya hidratado, el intervalo del contador todavía
  no existe y esos segundos **se pierden para siempre**, porque el reloj ya no
  vuelve a moverse solo: el modal no sale nunca. En local colaba por los
  pelos; contra el preview, que tarda más, fallaba **un caso distinto en cada
  vuelta**, que es lo que delataba que no era el producto. La señal exacta es
  el propio intervalo: la prueba envuelve `setInterval` y espera a que alguien
  pida uno de `LATIDO_MS`. **Sin tocar una línea de `src/`** y sin depender de
  que la pantalla pinte tal o cual cosa. Vale para cualquier prueba que mezcle
  `page.clock` con un componente de cliente.
- De paso, `smoke50` gana el caso de Chrome de iPhone y deja de mirar un texto
  que no existía (arriba).

- Aplicado a toda la app (biblioteca, buscar, alta, estadísticas, contactos, perfil, cuenta, home).
