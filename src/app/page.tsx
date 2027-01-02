import type { Metadata } from "next";
import { Suspense } from "react";
import Image from "next/image";
import Link from "next/link";
import { connection } from "next/server";
import { redirect } from "next/navigation";
import { usuarioAutomatico } from "@/lib/usuario";
import { createClient } from "@/lib/supabase/server";
import { usuarioActual } from "@/lib/sesion";
import { fraunces } from "@/lib/fuentes";
import { Pantalla } from "@/components/pantalla";
import { BOTON_MODAL, PULSABLE } from "@/components/botones";
import { BotonEnvio, EnlaceAccion } from "@/components/boton-accion";
import { CaminosDeAlta } from "@/components/caminos-alta";
import { marcarLeidoRapido } from "@/lib/libros-actions";
import {
  AccionesTarjeta,
  Carrusel,
  FilaDestacada,
  PieTarjeta,
  TarjetaLibro,
} from "@/components/tarjeta-libro";
import { InstalarApp } from "@/components/instalar-app";
import { BotonInvitar } from "@/components/boton-invitar";
import { BotonSincronizar } from "@/app/instagram/botones";
import { IrAlAncla } from "@/components/ir-al-ancla";
import { Estrellas } from "@/components/iconos";
import { LogoLibro } from "@/components/logo-libro";
import { BotonesAcceso } from "@/components/botones-acceso";
import {
  buscarAutores,
  buscarPortadas,
  buscarSlugs,
  cargarEventos,
  describir,
  hace,
} from "@/lib/actividad";
import { obrasEnMiBiblioteca } from "@/lib/reacciones";
import { librosDeLaSemana, librosMasLeidos } from "@/lib/recuentos";
import { MasLeidos } from "@/components/mas-leidos";
import { sugerenciasParaMi } from "@/lib/sugerencias";
import { rutaDeObra } from "@/lib/obra-url";
import {
  BOTON_ACCESO,
  IlustracionAcceso,
  Marca,
  MarcoAcceso,
} from "@/components/acceso";

// Esta portada depende siempre de la sesión del usuario: nunca puede ser una
// navegación "instantánea" ni estática. Ver guía de Cache Components de Next.js.
export const instant = false;

// Se sale del noindex por defecto del layout raíz. La misma ruta sirve dos
// cosas —la bienvenida sin sesión y el inicio con ella—, y lo que ve un
// robot, que nunca tiene sesión, es siempre la bienvenida.
export const metadata: Metadata = {
  robots: { index: true, follow: true },
};

export default async function Home() {
  // Supabase comprueba la caducidad del token con el reloj: hay que forzar
  // que esto se ejecute en cada petición, nunca durante el prerenderizado.
  await connection();
  // Memoizada por petición (src/lib/sesion.ts), y el layout raíz ya la usa
  // para la cara: esto NO añade un viaje.
  const hayUsuario = Boolean(await usuarioActual());

  if (!hayUsuario) return <Bienvenida />;

  // EL MARCO VA FUERA DEL <Suspense>, y no es un detalle de estilo
  // (28-12-2026). Inicio era la ÚNICA pantalla que envolvía <Pantalla> entera
  // —cara y barra inferior incluidas— en un Suspense, así que mientras
  // cargaban las seis consultas de la portada NO HABÍA MENÚ: aparecía de
  // golpe al llegar el contenido, y por eso parecía que "no se ve hasta que
  // haces scroll". Biblioteca, Actividad y Contactos siempre lo han hecho al
  // revés, con el marco fuera y solo la lista dentro.
  return (
    <Pantalla
      marca={
        <div className="flex items-center gap-[7px]">
          <LogoLibro tam={44} />
          <p className={`${fraunces.className} text-[25px] font-semibold leading-[31px] text-[#2B2440]`}>
            Libbook
          </p>
        </div>
      }
    >
      <Suspense fallback={<p className="text-gray-500">Cargando…</p>}>
        <Contenido />
      </Suspense>
    </Pantalla>
  );
}

type Obra = {
  id: string;
  original_title: string;
  title_es: string | null;
  editions: { cover_url: string | null }[];
  work_contributors: { role: string; position: number; persons: { name: string } | null }[];
};

type EnCurso = {
  id: string;
  works: Obra | null;
};

type Terminada = {
  id: string;
  finished_on: string | null;
  rating: number | null;
  user_books: { works: Obra | null } | null;
};

// Cuántos libros caben en la portada sin convertirla en una lista larga: para
// eso ya están las pantallas enteras, a un toque desde cada titular.
const EN_CURSO = 2;
const TERMINADOS = 5;
const CIRCULO = 5;
// Lo más leído se enseña entero: es una estantería para mirar, no un resumen.
const MAS_LEIDOS = 20;

async function Contenido() {
  // Supabase comprueba la caducidad del token con el reloj: hay que forzar
  // que esto se ejecute en cada petición, nunca durante el prerenderizado.
  await connection();
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  // La portada sin sesión la decide Home(), antes del marco. Aquí no puede
  // llegarse sin usuario; si la sesión caducara entre una cosa y otra, se
  // sale sin pintar nada en vez de reventar.
  if (!user) return null;

  const OBRA =
    "id, slug, original_title, title_es, editions ( cover_url ), work_contributors ( role, position, persons ( name ) )";

  const [
    { data: profile },
    { count: misLibros },
    { data: enCurso },
    { data: terminadas },
    todos,
    semana,
    sugerencias,
    { count: porRevisar },
    { count: misContactos },
  ] = await Promise.all([
      supabase
        .from("profiles")
        .select("username, display_name, instagram_username")
        .eq("id", user.id)
        .single(),
      // Solo el recuento (`head`), que es lo que decide si se invita a
      // instalar la app: un libro "pendiente" no sale ni en "Estás leyendo"
      // ni en "Últimos leídos", así que mirar esas dos listas daría por vacía
      // una biblioteca que no lo está. Va dentro del mismo Promise.all, así
      // que no añade espera.
      supabase
        .from("user_books")
        .select("id", { count: "exact", head: true })
        .eq("user_id", user.id),
      supabase
        .from("user_books")
        .select(`id, updated_at, works ( ${OBRA} )`)
        .eq("user_id", user.id)
        .eq("reading_status", "reading")
        .order("updated_at", { ascending: false })
        .limit(EN_CURSO)
        .returns<EnCurso[]>(),
      // Las últimas lecturas salen de reading_sessions, no de user_books: así
      // una relectura cuenta como lectura reciente, que es lo que es.
      supabase
        .from("reading_sessions")
        .select(`id, finished_on, rating, user_books!inner ( works ( ${OBRA} ) )`)
        .eq("user_id", user.id)
        .eq("outcome", "finished")
        .order("finished_on", { ascending: false, nullsFirst: false })
        .limit(TERMINADOS)
        .returns<Terminada[]>(),
      // Se piden más de los que caben porque abajo se quita el libro
      // repetido del mismo contacto (alta + lectura de la misma obra).
      cargarEventos(supabase, CIRCULO * 2),
      // No depende de nada de lo anterior y es la misma para todo el mundo:
      // va aquí para que no añada un viaje propio.
      librosDeLaSemana(supabase),
      // Dos consultas más, pero dentro del mismo viaje: no retrasan nada.
      sugerenciasParaMi(supabase, user.id),
      // Cuántas publicaciones de Instagram esperan revisión. Solo el
      // recuento (`head`), dentro del mismo Promise.all, así que no añade
      // espera. RLS ya acota `fichas_propuestas` a las propias; el filtro va
      // igualmente, porque `user_id` es nullable y lo que no tiene dueño no
      // es de nadie.
      supabase
        .from("fichas_propuestas")
        .select("id", { count: "exact", head: true })
        .eq("user_id", user.id)
        .eq("estado", "pendiente"),
      // A cuánta gente sigue, para saber si esto es la portada de alguien que
      // acaba de llegar. Solo el recuento (`head`) y dentro del mismo viaje,
      // como el de los libros: no añade espera. RLS ya acota `follows` a las
      // filas propias; el filtro las separa de las de quien te sigue a ti.
      //
      // SE CUENTA A QUIÉN SIGUES, no quién te sigue, y es lo correcto: lo que
      // decide si esta portada tiene algo que enseñar es tu Actividad, y esa
      // se llena con lo de la gente a la que sigues.
      supabase
        .from("follows")
        .select("followee_id", { count: "exact", head: true })
        .eq("follower_id", user.id)
        .eq("status", "accepted"),
    ]);

  // Quien entró con Google y todavía no ha elegido nombre de usuario no pasa
  // de aquí: el callback ya le manda a /bienvenida, y esta segunda puerta
  // cubre el caso de que vuelva a Inicio sin haberlo elegido.
  if (profile && usuarioAutomatico(user.id, profile.username)) {
    redirect("/bienvenida");
  }

  const nombre = profile?.display_name || profile?.username;
  const libros = enCurso ?? [];
  const leidos = terminadas ?? [];
  // La invitación a instalar no se le enseña a quien acaba de llegar: un
  // icono que abre una app vacía no invita a volver, y el alta es el momento
  // más frágil del embudo. Espera a que haya algo dentro —un libro propio o
  // movimiento del círculo—, que es cuando volver tiene premio. Sale de lo que
  // ya se ha consultado para la portada: ni una consulta más.
  // Un contacto que apunta un libro y lo termina después publica dos
  // eventos del mismo libro (§4.18), y en una lista de cinco eso es la
  // misma portada dos veces. En la portada se deja el más reciente de cada
  // libro y persona; en /actividad siguen estando los dos, que allí es la
  // conversación y cada uno tiene sus reacciones.
  const vistos = new Set<string>();
  const circulo = todos
    .filter((ev) => {
      const clave = `${ev.actor_username}|${ev.work_id}`;
      if (vistos.has(clave)) return false;
      vistos.add(clave);
      return true;
    })
    .slice(0, CIRCULO);

  const tieneAlgo = (misLibros ?? 0) > 0 || circulo.length > 0;

  // RECIÉN LLEGADO (31-12-2026): menos de 10 libros y menos de 10 contactos.
  // A quien está así, la portada se le queda vacía —no hay lecturas suyas,
  // ni círculo, ni recomendaciones, porque todas salen de lo que ya tiene— y
  // "Lo más leído en Libbook" es lo único que se le puede enseñar. En cuanto
  // pasa de ahí, deja de pintarse: su sitio lo ocupa lo suyo.
  //
  // LA CONSULTA VA AQUÍ Y NO EN EL PRIMER `Promise.all` a propósito: así solo
  // la paga quien la va a ver. Va dentro del viaje que ya se hacía, de modo
  // que para él tampoco añade espera.
  const recienLlegado = (misLibros ?? 0) < 10 && (misContactos ?? 0) < 10;
  const workIdsFeed = circulo.map((ev) => ev.work_id);
  const [portadasFeed, autoresFeed, slugsFeed, yaTengo, masLeidos] = await Promise.all([
    buscarPortadas(supabase, workIdsFeed),
    buscarAutores(supabase, workIdsFeed),
    buscarSlugs(supabase, workIdsFeed),
    // Las dos secciones de abajo preguntan lo mismo, así que se pregunta una
    // vez con los dos juegos de obras.
    obrasEnMiBiblioteca(
      supabase,
      [...workIdsFeed, ...semana.map((l) => l.workId)],
      user.id
    ),
    recienLlegado ? librosMasLeidos(supabase, MAS_LEIDOS) : Promise.resolve([]),
  ]);

  // Lo que ya salió en "Libros de la semana" no se repite abajo: son dos
  // recuentos de lo mismo y el de la semana es un subconjunto del acumulado.
  const descubrir = masLeidos.filter(
    (l) => !semana.some((s) => s.workId === l.workId)
  );
  // Y de esas obras hay que saber cuáles ya son suyas, que el `obrasEnMiBiblioteca`
  // de arriba no podía saber todavía. Solo si tiene algún libro: con la
  // biblioteca vacía no hay nada que preguntar.
  const yaTengoDescubrir =
    descubrir.length > 0 && (misLibros ?? 0) > 0
      ? await obrasEnMiBiblioteca(
          supabase,
          descubrir.map((l) => l.workId),
          user.id
        )
      : new Set<string>();

  return (
    // La cara y la marca las pinta el marco, que monta Home() FUERA del
    // <Suspense> para que el menú esté desde el primer pintado.
    //
    // Inicio usa su propio ritmo vertical (22 px), más amplio que el del
    // resto de pantallas, así que va todo en un único hijo del marco.
    <>
      <div className="flex flex-col gap-[22px]">
        <section className="flex items-center gap-[7px] overflow-hidden rounded-[20px] bg-[linear-gradient(117.5deg,#F6F0FF_0%,#E3D6FA_93.458%)] py-5 pl-[17px]">
          <div className="flex min-w-0 flex-1 flex-col gap-[7px]">
            <p className="text-[26px] font-bold leading-8 text-[#2B2440]">Hola, {nombre}</p>
            <p className="text-[13px] font-medium leading-4 text-[#554369]">Un capítulo más.</p>
          </div>
          <Image
            src="/img/ilustracion-home.webp"
            alt=""
            width={800}
            height={600}
            priority
            className="h-[120px] w-[174px] flex-none object-contain"
          />
        </section>

        {/* Dos banners, y nunca sale más de uno: el de instalar manda y el
            de invitar le cede el paso. Cada uno se descarta por separado,
            durante 30 días.

            ERAN TRES hasta el 02-01-2027. El primero era el aviso de que
            Libbook había pasado a ser abierto, y se retira por decisión del
            titular: contaba cómo estaban las cosas ANTES, y a quien llega hoy
            eso no le dice nada. Lo que la apertura significa se lee donde
            tiene que leerse —en /privacidad, en /terminos y en los tres
            interruptores de Perfil → Editar—, no en un cartel de la portada.

            El de invitar deja de ofrecerse al llegar a 10 contactos, el mismo
            tope que ya usaba el botón de Actividad. */}
        {/* VA ANTES DE LOS DOS BANNERS (02-01-2027), y es un cambio de
            orden con motivo: los banners son OFERTAS —instálatela, invita a
            alguien— y esto es una TAREA TUYA que ya está esperando. Quien
            acaba de entrar con Instagram aterriza aquí (lo manda el callback
            desde ese mismo día) y lo primero que tiene que ver es el botón de
            traerse sus reseñas, no una invitación a instalar la app. */}
        {/* Fichas por revisar (30-12-2026).
            VA AQUÍ ARRIBA Y NO AL FINAL a propósito: si hay fichas tuyas
            esperando, eso es lo primero que quieres ver al abrir, por delante
            de lo que estás leyendo.

            SE PINTA SI HAY ALGO QUE REVISAR, VENGA DE DONDE VENGA, y si no
            hay nada solo a quien tenga Instagram conectado, que es a quien
            le sirve el botón de buscar. A quien no tenga ni una cosa ni la
            otra no se le enseña nada: es una tarea pendiente, no un anuncio,
            y ofrecer el alta por texto ya lo hace Buscar. */}
        {(porRevisar || profile?.instagram_username) && (
          <section className="flex flex-col gap-[9px] rounded-2xl bg-[#EDE7FB] px-[17px] py-[15px]">
            <h2 className="text-[15px] font-semibold text-[#2B2440]">
              {porRevisar ? "Fichas por revisar" : "Tus reseñas de Instagram"}
            </h2>
            {porRevisar ? (
              <p className="text-[13px] leading-[19px] text-[#555064]">
                Tienes {porRevisar} ficha{porRevisar === 1 ? "" : "s"} esperando a
                que decidas si entra{porRevisar === 1 ? "" : "n"} en tu biblioteca.
              </p>
            ) : (
              <p className="text-[13px] leading-[19px] text-[#555064]">
                Trae a Libbook lo que ya escribiste en{" "}
                <strong className="font-semibold text-[#2B2440]">
                  @{profile!.instagram_username}
                </strong>
                . Nada entra en tu biblioteca sin que lo confirmes.
              </p>
            )}
            {/* LAS DOS COSAS A LA VEZ, no una u otra (31-12-2026). Estaban en
                ramas excluyentes, así que en cuanto quedaba una ficha sin
                revisar DESAPARECÍA el botón de buscar reseñas nuevas, y la
                única forma de recuperarlo era vaciar la cola. Son dos tareas
                distintas: revisar lo que ya está y traerse lo que falta. */}
            <div className="flex flex-wrap items-center gap-2">
              {porRevisar ? (
                <EnlaceAccion
                  href="/revisar"
                  className={`${PULSABLE} rounded-full bg-[#5B3FE0] px-5 py-2 text-[13px] font-semibold text-white hover:bg-[#4B32C4]`}
                >
                  Revisarlas
                </EnlaceAccion>
              ) : null}
              {/* Si encuentra algo, lleva a revisarlo; si no, se queda y lo
                  dice aquí mismo. Solo a quien lo tenga conectado: sin cuenta
                  no hay dónde buscar. */}
              {profile?.instagram_username && (
                <BotonSincronizar irA="/revisar" secundario={Boolean(porRevisar)} />
              )}
            </div>
          </section>
        )}

        {tieneAlgo && <InstalarApp modo="banner" />}
        {tieneAlgo && (
          <Suspense fallback={null}>
            <BotonInvitar variante="banner" maximoContactos={10} />
          </Suspense>
        )}

        {/* CON LA BIBLIOTECA VACÍA, "Estás leyendo" deja su sitio a las tres
            puertas de alta (31-12-2026). Es la misma lista que ve quien acaba
            de registrarse en /bienvenida, y con el mismo componente: hasta hoy
            estaban escritas dos veces y distintas —tres filas allí, dos
            píldoras aquí—, así que al llegar a Inicio la app cambiaba de
            discurso. Un titular sobre un hueco no es un estado vacío: es una
            tarea sin decir cuál. */}
        {(misLibros ?? 0) === 0 ? (
          <section className="flex flex-col gap-[11px]">
            <Titulo texto="Añade tu primer libro" />
            <p className="text-[13px] leading-[18px] text-[#6B7280]">
              Se tarda menos de lo que parece, y puedes hacerlo de tres formas.
            </p>
            <CaminosDeAlta
              instagram={process.env.NEXT_PUBLIC_INSTAGRAM_LOGIN === "1"}
              dictado={Boolean(process.env.ANTHROPIC_API_KEY)}
            />
          </section>
        ) : (
        <section className="flex flex-col gap-[11px]">
          <Titulo texto="Estás leyendo" href="/biblioteca" enlace="Ver biblioteca" />
          {libros.length === 0 ? (
            <p className="text-[13px] leading-[18px] text-[#6B7280]">
              No tienes ningún libro empezado.{" "}
              <Link
                href="/buscar"
                className="font-semibold text-[#5B3FE0] hover:underline"
              >
                Busca uno para empezar
              </Link>
              .
            </p>
          ) : (
            <ul className="flex flex-col gap-[10px]">
              {libros.map((libro) => (
                <FilaDestacada
                  key={libro.id}
                  workId={libro.works?.id ?? ""}
                  href={rutaDeObra(libro.works)}
                  portada={portadaDe(libro.works)}
                  titulo={tituloDe(libro.works)}
                  autor={autorDe(libro.works)}
                  accion={
                    libro.works?.id ? (
                      // De un toque desde el 31-12-2026, como los cuatro
                      // estados del modal: cierra la lectura abierta con la
                      // fecha de hoy, que es la que sí se sabe (§5.7). La
                      // valoración y la reseña se añaden después, desde la
                      // ficha, si se quieren.
                      <form action={marcarLeidoRapido.bind(null, libro.works.id)}>
                        <input type="hidden" name="estado" value="leido" />
                        <input type="hidden" name="volver" value="/" />
                        <BotonEnvio
                          // La sección puede traer dos libros: sin el título,
                          // quien navega por enlaces oye "Lo he terminado" dos
                          // veces y no sabe cuál es.
                          aria-label={`He terminado «${tituloDe(libro.works)}»`}
                          className={BOTON_MODAL}
                        >
                          Lo he terminado
                        </BotonEnvio>
                      </form>
                    ) : undefined
                  }
                />
              ))}
            </ul>
          )}
        </section>
        )}

        {/* Las cuatro secciones de abajo son CARRUSELES horizontales
            (27-12-2026), no listas verticales: la portada es un escaparate de
            cinco libros que se mira de un vistazo, no una lista que se
            recorre. La portada va al doble (104x146) porque es lo que
            identifica un libro, y debajo caben título, autor y una línea
            propia de cada sección, todo a una sola línea para que las
            tarjetas midan lo mismo. "Estás leyendo" se queda en vertical: son
            dos libros con su acción principal al lado, no un escaparate. */}
        {leidos.length > 0 && (
          <section className="flex flex-col gap-[11px]">
            <Titulo
              texto="Últimos leídos"
              href="/biblioteca?estado=lecturas"
              enlace="Ver mis lecturas"
            />
            <Carrusel>
              {leidos.map((sesion) => {
                const obra = sesion.user_books?.works ?? null;
                const fecha = fechaDeLectura(sesion);
                return (
                  <TarjetaLibro
                    key={sesion.id}
                    conModal
                    enMiBiblioteca
                    workId={obra?.id}
                    href={rutaDeObra(obra)}
                    portada={portadaDe(obra)}
                    titulo={tituloDe(obra)}
                    autor={autorDe(obra)}
                    pie={
                      sesion.rating || fecha ? (
                        <>
                          {sesion.rating ? (
                            <Estrellas valor={sesion.rating} tam={11} etiqueta={false} />
                          ) : null}
                          {fecha ? <PieTarjeta>{fecha}</PieTarjeta> : null}
                        </>
                      ) : undefined
                    }
                  />
                );
              })}
            </Carrusel>
          </section>
        )}

        {/* Los últimos libros de tu círculo. No es Actividad en pequeño:
            aquí no hay reacciones, ni comentarios, ni reseñas, porque la
            portada es un vistazo y la conversación vive en /actividad, a un
            toque de aquí. Pero sí son los dos tipos de evento: una sección
            de solo altas se saltaba los libros que un contacto añade ya
            leídos, que no publican alta (§4.18) y solo existen como lectura
            — y esos eran justo los más recientes. Si no hay nada, la sección
            entera no se pinta, para no dejar un titular sobre un hueco. */}
        {circulo.length > 0 && (
          <section className="flex flex-col gap-[11px]">
            <Titulo
              texto="Lo último de tu círculo"
              href="/actividad"
              enlace="Ver toda la actividad"
            />
            <Carrusel>
              {/* Dentro de la lista: la portada entera va en un <Suspense>, así
                  que fuera de aquí el ancla todavía no existe. */}
              <IrAlAncla />
              {circulo.map((ev) => {
                const ancla = `ev-${ev.event_id}`;
                return (
                  <TarjetaLibro
                    key={ev.event_id}
                    id={ancla}
                    conModal
                    enMiBiblioteca={yaTengo.has(ev.work_id)}
                    workId={ev.work_id}
                    href={rutaDeObra({ id: ev.work_id, slug: slugsFeed.get(ev.work_id) ?? null })}
                    portada={portadasFeed.get(ev.work_id) ?? null}
                    titulo={ev.titulo}
                    autor={autoresFeed.get(ev.work_id) ?? null}
                    pie={<PieTarjeta>{describir(ev)}</PieTarjeta>}
                    // El nombre va FUERA del enlace a la ficha porque enlaza a
                    // su perfil (§12), y un <a> dentro de otro es inválido.
                    encima={
                      <div className="flex flex-col gap-[2px]">
                        <Link
                          href={`/perfil/${ev.actor_username}`}
                          className="truncate text-[10px] font-semibold leading-[13px] text-[#2B2440] hover:underline"
                        >
                          {ev.actor_display_name || `@${ev.actor_username}`}
                        </Link>
                        <time
                          dateTime={ev.event_at}
                          className="text-[10px] leading-[12px] text-[#6B7280]"
                        >
                          {hace(ev.event_at)}
                        </time>
                      </div>
                    }
                    acciones={
                      yaTengo.has(ev.work_id) ? undefined : (
                        <AccionesTarjeta
                          workId={ev.work_id}
                          titulo={ev.titulo}
                          volver={`/#${ancla}`}
                          aviso={{ fuente: ev.kind, evento: ev.event_id }}
                        />
                      )
                    }
                  />
                );
              })}
            </Carrusel>
          </section>
        )}

        {/* Recomendado para ti: sale de tu propia biblioteca y del catálogo
            que ya tenemos, sin IA y sin llamadas externas. No tiene enlace a
            ninguna pantalla porque no hay ninguna detrás. Mi perfil pinta
            la misma lista con la misma tarjeta, pero en rejilla de tres: el
            carrusel es solo de la portada (CLAUDE.md §12). */}
        {sugerencias.length > 0 && (
          <section className="flex flex-col gap-[11px]">
            <h2 className="text-[21px] font-bold leading-[26px] text-[#2B2440]">
              Recomendado para ti
            </h2>
            <Carrusel>
              {sugerencias.map((libro) => (
                <TarjetaLibro
                  key={libro.workId}
                  conModal
                  workId={libro.workId}
                  href={rutaDeObra({ id: libro.workId, slug: libro.slug })}
                  portada={libro.portada}
                  titulo={libro.titulo}
                  autor={libro.autor}
                  pie={<PieTarjeta>{libro.motivo}</PieTarjeta>}
                  // No avisan a nadie: detrás no hay el evento de nadie, solo
                  // tu propia estantería (§4.15).
                  acciones={
                    <AccionesTarjeta
                      workId={libro.workId}
                      titulo={libro.titulo}
                      volver="/"
                    />
                  }
                />
              ))}
            </Carrusel>
          </section>
        )}

        {/* Lo único de la portada que no habla de ti ni de tu círculo: lo que
            más se terminó en Libbook la semana pasada. La semana es natural
            y cerrada, así que el número no se mueve mientras lo miras; la
            cuenta la hace la base, porque con el cliente del usuario RLS solo
            dejaría contar lo suyo (§4.1). La primera semana de vida no
            devuelve nada y la sección no se pinta. Tampoco avisa a nadie:
            detrás hay un recuento de mucha gente, no el evento de alguien. */}
        {semana.length > 0 && (
          <section className="flex flex-col gap-[11px]">
            <h2 className="text-[21px] font-bold leading-[26px] text-[#2B2440]">
              Libros de la semana
            </h2>
            {/* El mismo componente que "Lo más leído", que pinta la misma
                tarjeta con las mismas acciones (02-01-2027): estaban escritos
                dos veces y ya divergían en el pie. La regla de CUÁNDO se
                pinta cada sección sigue siendo de esta pantalla, que es lo
                único que de verdad las distingue. */}
            <MasLeidos
              libros={semana}
              volver="/"
              yaTengo={yaTengo}
              formato="carrusel"
            />
          </section>
        )}

        {/* LO MÁS LEÍDO EN LIBBOOK (31-12-2026), solo para quien acaba de
            llegar: menos de 10 libros y menos de 10 contactos. Es lo único
            de la portada que no necesita que tengas nada ni conozcas a
            nadie, y por eso es lo que llena una portada vacía.

            Va AL FINAL, que es donde manda el orden de Inicio —de lo tuyo a
            lo ajeno (§12)—, y en la práctica queda justo debajo de las
            puertas de alta, porque a quien acaba de llegar las secciones de
            en medio no le salen: están todas vacías. */}
        {recienLlegado && descubrir.length > 0 && (
          <section className="flex flex-col gap-[11px]">
            <h2 className="text-[21px] font-bold leading-[26px] text-[#2B2440]">
              Lo más leído en Libbook
            </h2>
            <p className="text-[13px] leading-[18px] text-[#6B7280]">
              Lo que más gente ha terminado por aquí. Si te suena alguno,
              puedes guardarlo de un toque.
            </p>
            <MasLeidos
              libros={descubrir}
              volver="/"
              yaTengo={yaTengoDescubrir}
              formato="carrusel"
            />
          </section>
        )}
      </div>
    </>
  );
}

// El enlace es opcional: hay secciones que no llevan a ninguna pantalla
// completa porque no hay ninguna detrás ("Recomendado para ti", "Libros de la
// semana") y, desde el 31-12-2026, tampoco la de añadir el primer libro —
// mandar a una biblioteca vacía no es llevar a ninguna parte.
function Titulo({
  texto,
  href,
  enlace,
}: {
  texto: string;
  href?: string;
  enlace?: string;
}) {
  return (
    <div className="flex items-center justify-between gap-2">
      <h2 className="text-[21px] font-bold leading-[26px] text-[#2B2440]">{texto}</h2>
      {href && enlace && (
        <Link
          href={href}
          className="flex-none text-xs font-semibold leading-[15px] text-[#5B3FE0] hover:underline"
        >
          {enlace}
        </Link>
      )}
    </div>
  );
}

// Desmenuzar una obra del catálogo. Lo necesitan la fila de "Estás leyendo" y
// las tarjetas de "Últimos leídos", que leen la misma forma anidada.
function autorDe(obra: Obra | null): string | undefined {
  return (obra?.work_contributors ?? [])
    .filter((c) => c.role === "author")
    .sort((a, b) => a.position - b.position)[0]?.persons?.name;
}

function portadaDe(obra: Obra | null): string | null | undefined {
  return obra?.editions?.find((e) => e.cover_url)?.cover_url;
}

function tituloDe(obra: Obra | null): string {
  return obra?.title_es || obra?.original_title || "Sin título";
}

// Pie de "Últimos leídos": cuándo se terminó y, si la hay, la valoración.
// No se usa el componente de estrellas porque la tarjeta mide 104 px.
//
// La fecha va en formato CORTO ("27 dic 2026") desde que esto es una tarjeta y
// no una fila: en largo ocupaba tres veces el ancho disponible y se recortaba
// en "27 de dicie…", que no dice ni el mes. Una lectura sin fecha ni nota
// devuelve cadena vacía, y entonces la tarjeta no pinta el pie en vez de
// dejar una línea en blanco que descuadraría la fila.
// Solo la FECHA. La valoración salía aquí como texto ("4,5 / 5") y desde el
// 28-12-2026 se pinta con estrellas, como en el resto de la app: el número
// suelto obligaba a traducirlo mentalmente y además competía con la fecha por
// los 104 px de la tarjeta. El valor exacto no se pierde: <Estrellas> lo
// sigue diciendo en un `sr-only` para quien use lector de pantalla.
function fechaDeLectura(sesion: Terminada): string | null {
  if (!sesion.finished_on) return null;
  return new Date(`${sesion.finished_on}T00:00:00`).toLocaleDateString("es-ES", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

function Bienvenida() {
  return (
    <MarcoAcceso>
      <div className="flex flex-1 flex-col items-center justify-center gap-[22px] pt-7">
        <Marca grande />
        <IlustracionAcceso />

        <div className="flex w-full flex-col gap-[10px] pt-[10px]">
          <BotonesAcceso />

          <Link
            href="/login"
            className={`${BOTON_ACCESO} bg-[#5B3FE0] text-white hover:bg-[#4B32C4]`}
          >
            Iniciar sesión
          </Link>
          <Link
            href="/registro"
            className={`${BOTON_ACCESO} border border-[#5B3FE0] text-[#5B3FE0] hover:bg-white/60`}
          >
            Crear cuenta
          </Link>
        </div>

        <p className="text-xs font-medium leading-[15px] text-[#604861]">
          Un lugar para todas tus lecturas.
        </p>
      </div>
    </MarcoAcceso>
  );
}
