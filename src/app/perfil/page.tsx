import { Suspense } from 'react'
import { rutaDeObra } from '@/lib/obra-url'
import Link from 'next/link'
import { connection } from 'next/server'
import { redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import { PerfilForm } from './perfil-form'
import { FotoPerfil } from '@/components/foto-perfil'
import { Avatar } from '@/components/avatar'
import { CompartirLibro } from '@/components/compartir-libro'
import { origenPublico } from '@/lib/origen'
import { firmarAvatar } from '@/lib/avatares'
import { Pantalla, tabsPerfil } from '@/components/pantalla'
import { Estrellas, IconoAtras, IconoLapiz } from '@/components/iconos'
import {
  AccionesTarjeta,
  PieTarjeta,
  RejillaLibros,
  TarjetaLibro,
} from '@/components/tarjeta-libro'
import { sugerenciasParaMi } from '@/lib/sugerencias'

export const instant = false

// El formulario vive en la misma ruta (?editar=1) y no en /perfil/editar
// porque /perfil/[username] ya es dinámica: un segmento fijo ahí dejaría sin
// ficha pública a quien se llamara "editar".
type Props = { searchParams: Promise<{ editar?: string }> }

export default async function PerfilPage({ searchParams }: Props) {
  const { editar } = await searchParams
  const editando = editar === '1'

  return (
    <Pantalla titulo="Perfil" subtitulo="Tu rincón en Libbook." tabs={tabsPerfil('perfil')}>
      <Suspense fallback={<p className="text-xs text-[#6B7280]">Cargando…</p>}>
        <Contenido editando={editando} />
      </Suspense>
    </Pantalla>
  )
}

type Contribuidor = {
  role: string
  position: number
  persons: { name: string } | null
}

type FilaLibro = {
  id: string
  works: {
    id: string
    original_title: string
    title_es: string | null
    first_year: number | null
    editions: { cover_url: string | null }[]
    work_contributors: Contribuidor[]
  } | null
}

type FilaGenero = { genre_id: number; genres: { name_es: string } | null }

type FilaPuntuada = {
  rating: number | null
  finished_on: string | null
  user_books: {
    works: {
      id: string
      slug: string | null
      original_title: string
      title_es: string | null
      editions: { cover_url: string | null }[]
      work_contributors: Contribuidor[]
    } | null
  } | null
}

type LibroFavorito = {
  workId: string
  slug: string | null
  titulo: string
  autor: string | null
  nota: number
  portada: string | null
}

type FilaAutor = { works: { work_contributors: Contribuidor[] } | null }

async function Contenido({ editando }: { editando: boolean }) {
  // Depende de la sesión del usuario que la ve: nunca es estática.
  await connection()
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()

  if (!user) {
    redirect('/login')
  }

  const { data: profile } = await supabase
    .from('profiles')
    .select('username, display_name, bio, default_visibility, profile_visibility, share_activity, discoverable, indexable, avatar_url')
    .eq('id', user.id)
    .single()

  if (!profile) {
    redirect('/login')
  }

  // El bucket es privado: la ruta guardada no sirve de nada en el navegador
  // hasta que se firma aquí, con el cliente del usuario (CLAUDE.md §4.14).
  const miFoto = await firmarAvatar(supabase, profile.avatar_url)

  if (editando) {
    return (
      <>
        <Link
          href="/perfil"
          className="flex w-fit items-center gap-[5px] text-xs font-semibold leading-[15px] text-[#5B3FE0]"
        >
          <IconoAtras />
          Mi perfil
        </Link>
        <FotoPerfil
          url={miFoto}
          displayName={profile.display_name}
          username={profile.username}
        />
        <PerfilForm profile={profile} />
      </>
    )
  }

  const [enBiblioteca, leidos, contadores] = await Promise.all([
    supabase
      .from('user_books')
      .select('id', { count: 'exact', head: true })
      .eq('user_id', user.id),
    supabase
      .from('user_books')
      .select('id', { count: 'exact', head: true })
      .eq('user_id', user.id)
      .eq('reading_status', 'read'),
    // Seguidores y seguidos, en una sola llamada. Por `contadores_de_perfil`
    // y no por dos `count` sobre `follows`: es la misma función que usa el
    // perfil ajeno, así que las dos pantallas cuentan igual y no pueden
    // divergir. Devuelve dos enteros y nada más (§4.24).
    supabase.rpc('contadores_de_perfil', { p_ids: [user.id] }),
  ])

  const cuentas = (contadores.data as unknown as
    | { seguidores: number; siguiendo: number }[]
    | null)?.[0]

  const { data: ultimos } = await supabase
    .from('user_books')
    .select(
      'id, works ( id, slug, original_title, title_es, first_year, editions ( cover_url ), work_contributors ( role, position, persons ( name ) ) )'
    )
    .eq('user_id', user.id)
    .order('created_at', { ascending: false })
    .limit(4)
    .returns<FilaLibro[]>()

  // "Géneros favoritos" no es un campo del perfil: se deduce contando los
  // géneros de los libros que el usuario tiene en su biblioteca.
  const { data: misWorks } = await supabase
    .from('user_books')
    .select('work_id')
    .eq('user_id', user.id)

  const workIds = (misWorks ?? []).map((l) => l.work_id)
  const { data: generosDeMisLibros } = workIds.length
    ? await supabase
        .from('work_genres')
        .select('genre_id, genres ( name_es )')
        .in('work_id', workIds)
        .returns<FilaGenero[]>()
    : { data: [] as FilaGenero[] }

  const cuenta = new Map<string, number>()
  for (const fila of generosDeMisLibros ?? []) {
    const nombre = fila.genres?.name_es
    if (nombre) cuenta.set(nombre, (cuenta.get(nombre) ?? 0) + 1)
  }
  const favoritos = [...cuenta.entries()]
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], 'es'))
    .slice(0, 3)
    .map(([nombre]) => nombre)

  // "Mis libros favoritos": los mejor valorados por ti. La valoración está en
  // la lectura, no en el libro (CLAUDE.md §3), así que se lee de
  // reading_sessions; si has releído algo y lo has puntuado dos veces, vale
  // la nota más alta. Solo lo tuyo: RLS ya lo garantiza, y el filtro por
  // user_id ahorra el viaje.
  const { data: puntuadas } = await supabase
    .from('reading_sessions')
    .select(
      'rating, finished_on, user_books!inner ( works ( id, slug, original_title, title_es, editions ( cover_url ), work_contributors ( role, position, persons ( name ) ) ) )'
    )
    .eq('user_id', user.id)
    .not('rating', 'is', null)
    .returns<FilaPuntuada[]>()

  const mejorPorObra = new Map<string, LibroFavorito>()
  for (const s of puntuadas ?? []) {
    const obra = s.user_books?.works
    if (!obra || s.rating === null) continue
    const previo = mejorPorObra.get(obra.id)
    if (!previo || s.rating > previo.nota) {
      mejorPorObra.set(obra.id, {
        workId: obra.id,
        slug: obra.slug,
        titulo: obra.title_es || obra.original_title,
        autor:
          (obra.work_contributors ?? [])
            .filter((c) => c.role === 'author')
            .sort((a, b) => a.position - b.position)[0]?.persons?.name ?? null,
        nota: s.rating,
        portada: obra.editions?.find((e) => e.cover_url)?.cover_url ?? null,
      })
    }
  }
  const librosFavoritos = [...mejorPorObra.values()]
    .sort((a, b) => b.nota - a.nota || a.titulo.localeCompare(b.titulo, 'es'))
    .slice(0, 5)

  // "Mis autores favoritos": los que más has TERMINADO (decisión del
  // 15-12-2026). Contar los que tienes en la estantería premiaría a un autor
  // del que acumulas pendientes sin haber leído ninguno.
  const { data: terminados } = await supabase
    .from('user_books')
    .select('works ( work_contributors ( role, position, persons ( name ) ) )')
    .eq('user_id', user.id)
    .eq('reading_status', 'read')
    .returns<FilaAutor[]>()

  const porAutor = new Map<string, number>()
  for (const fila of terminados ?? []) {
    const autor = (fila.works?.work_contributors ?? [])
      .filter((c) => c.role === 'author')
      .sort((a, b) => a.position - b.position)[0]?.persons?.name
    if (autor) porAutor.set(autor, (porAutor.get(autor) ?? 0) + 1)
  }
  // "Quizá te interese": sugerencias a partir de tu propia biblioteca, sin
  // IA y sin llamadas externas (ver sugerencias.ts). Va después del resto
  // porque necesita saber qué autores has leído.
  const sugerencias = await sugerenciasParaMi(supabase, user.id)

  const autoresFavoritos = [...porAutor.entries()]
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], 'es'))
    .slice(0, 5)
    .map(([nombre, cuantos]) => ({ nombre, cuantos }))

  const nombre = profile.display_name || `@${profile.username}`

  // Compartir mi perfil: el enlace lo compone el SERVIDOR con el origen real
  // de la petición (§12), nunca escrito a mano. Reusa el <dialog> de
  // compartir un libro cambiándole los textos; no hace falta ninguna ruta
  // nueva, porque /perfil/<usuario> ya decide qué enseña según quién mire.
  const origen = await origenPublico()
  const enlacePerfil = `${origen}/perfil/${profile.username}`

  return (
    <>
      <section className="flex flex-col gap-3 rounded-2xl border border-[#F3F4F6] p-[17px]">
        <div className="flex items-center gap-3">
          <Avatar
            url={miFoto}
            displayName={profile.display_name}
            username={profile.username}
            tamano="grande"
          />
          <div className="flex min-w-0 flex-1 flex-col gap-1">
            <p className="truncate text-[17px] font-bold leading-[21px] text-[#2B2440]">
              {nombre}
            </p>
            <p className="truncate text-xs font-medium leading-[15px] text-[#6B7280]">
              @{profile.username}
            </p>
          </div>
          <Link
            href="/perfil?editar=1"
            className="flex flex-none items-center gap-[5px] rounded-full border border-[#DAD2F8] px-[10px] py-[7px] text-[11px] font-semibold leading-[14px] text-[#5B3FE0] transition hover:bg-[#EDE7FB]"
          >
            <IconoLapiz />
            Editar
          </Link>
        </div>

        <CompartirLibro
          titulo={nombre}
          enlace={enlacePerfil}
          mensaje={`Estoy en Libbook como @${profile.username}. Mira lo que estoy leyendo: ${enlacePerfil}`}
          etiqueta="Compartir mi perfil"
          encabezado="Compartir mi perfil"
          explicacion="Quien reciba el enlace verá tu perfil. Tus libros y tus lecturas se siguen compartiendo solo con quien tú decidas."
        />

        {profile.bio && (
          <p className="whitespace-pre-wrap text-[13px] leading-4 text-[#555064]">
            {profile.bio}
          </p>
        )}

        <div className="h-px w-full bg-[#F3F4F6]" />

        <dl className="flex gap-2">
          <Dato valor={enBiblioteca.count ?? 0} etiqueta="En biblioteca" href="/biblioteca" />
          <Dato
            valor={leidos.count ?? 0}
            etiqueta="Leído"
            href="/biblioteca?estado=lecturas"
          />
          {/* Personas dejó de ser pestaña de Perfil: estos contadores son la
              puerta de entrada a su pantalla. Son DOS desde el 31-12-2026
              porque el vínculo dejó de ser simétrico: a quien sigues y quien
              te sigue ya no son la misma gente. */}
          <Dato
            valor={cuentas?.seguidores ?? 0}
            etiqueta="Seguidores"
            href="/contactos?tab=seguidores"
          />
          <Dato valor={cuentas?.siguiendo ?? 0} etiqueta="Siguiendo" href="/contactos" />
        </dl>
      </section>

      {favoritos.length > 0 && (
        <section className="flex flex-col gap-[10px]">
          <h2 className="text-[17px] font-bold leading-[21px] text-[#2B2440]">
            Mis categorías favoritas
          </h2>
          <div className="flex flex-wrap gap-[6px]">
            {/* Cada chip filtra tu biblioteca por esa categoría. */}
            {favoritos.map((g) => (
              <Link
                key={g}
                href={`/biblioteca?categoria=${encodeURIComponent(g)}`}
                className="rounded-full bg-[#EDE7FB] px-[10px] py-[6px] text-[11px] font-semibold leading-[14px] text-[#5B3FE0] transition hover:bg-[#DAD2F8]"
              >
                {g}
              </Link>
            ))}
          </div>
        </section>
      )}

      {librosFavoritos.length > 0 && (
        <section className="flex flex-col gap-[10px]">
          <h2 className="text-[17px] font-bold leading-[21px] text-[#2B2440]">
            Mis libros favoritos
          </h2>
          <RejillaLibros>
            {librosFavoritos.map((libro) => (
              <TarjetaLibro
                key={libro.workId}
                conModal
                enMiBiblioteca
                workId={libro.workId}
                href={rutaDeObra({ id: libro.workId, slug: libro.slug })}
                portada={libro.portada}
                titulo={libro.titulo}
                autor={libro.autor}
                // Sin el "4,5 / 5": a 104 px ese chip se come el ancho. El
                // valor sigue en el sr-only de <Estrellas>.
                pie={<Estrellas valor={libro.nota} tam={11} etiqueta={false} />}
              />
            ))}
          </RejillaLibros>
        </section>
      )}

      {autoresFavoritos.length > 0 && (
        <section className="flex flex-col gap-[10px]">
          <h2 className="text-[17px] font-bold leading-[21px] text-[#2B2440]">
            Mis autores favoritos
          </h2>
          {/* EN CÍRCULO Y EN CARRUSEL (02-01-2027), como las caras del resto
              de la app: una lista de cinco filas con un botón cada una se
              leía como una tabla de datos, y lo que hay detrás son personas.
              La cara entera es el enlace, así que no hace falta el botón
              "Buscar más títulos" que iba a la derecha: al pulsar se va al
              buscador con su nombre puesto, que es lo que hacía aquél.

              NO HAY FOTOS DE AUTOR, y no es un descuido: `persons` guarda
              nombre y país, ninguna de las dos fuentes del catálogo devuelve
              un retrato, y §6 prohíbe descargar imágenes en masa. Queda el
              monograma, que es exactamente lo que se enseña de una persona
              sin foto en el resto de Libbook. El día que haya de dónde
              sacarlas, lo único que cambia aquí es la `url`. */}
          <ul className="-mx-[22px] flex snap-x gap-[14px] overflow-x-auto px-[22px] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
            {autoresFavoritos.map((autor) => (
              <li key={autor.nombre} className="w-[84px] flex-none snap-start">
                <Link
                  href={`/buscar?q=${encodeURIComponent(autor.nombre)}`}
                  className="flex flex-col items-center gap-[6px] text-center transition hover:opacity-80"
                >
                  <Avatar
                    url={null}
                    displayName={autor.nombre}
                    username={autor.nombre}
                    tamano="grande"
                  />
                  <span className="line-clamp-2 text-[11px] font-bold leading-[14px] text-[#2B2440]">
                    {autor.nombre}
                  </span>
                  <span className="text-[10px] leading-[13px] text-[#6B7280]">
                    {autor.cuantos === 1 ? '1 libro' : `${autor.cuantos} libros`}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}

      {/* Sale de tu biblioteca y del catálogo que ya tenemos: cero llamadas
          externas y cero IA (CLAUDE.md §6 y §11). El motivo va escrito en
          cada fila, porque una recomendación sin motivo no se cree. La misma
          sección está en Inicio, con el mismo nombre. */}
      {sugerencias.length > 0 && (
        <section className="flex flex-col gap-[10px]">
          <h2 className="text-[17px] font-bold leading-[21px] text-[#2B2440]">
            Recomendado para ti
          </h2>
          <RejillaLibros>
            {sugerencias.map((libro) => (
              <TarjetaLibro
                key={libro.workId}
                conModal
                enMiBiblioteca
                workId={libro.workId}
                href={rutaDeObra({ id: libro.workId, slug: libro.slug })}
                portada={libro.portada}
                titulo={libro.titulo}
                autor={libro.autor}
                pie={<PieTarjeta>{libro.motivo}</PieTarjeta>}
                // No avisan a nadie: detrás no hay el evento de nadie, solo
                // tu propia estantería (CLAUDE.md §4.15).
                acciones={
                  <AccionesTarjeta
                    workId={libro.workId}
                    titulo={libro.titulo}
                    volver="/perfil"
                  />
                }
              />
            ))}
          </RejillaLibros>
        </section>
      )}

      <section className="flex flex-col gap-[10px]">
        <h2 className="text-[17px] font-bold leading-[21px] text-[#2B2440]">
          En mi estantería
        </h2>
        {ultimos && ultimos.length > 0 ? (
          <RejillaLibros>
            {ultimos.map((libro) => {
              const autor = (libro.works?.work_contributors ?? [])
                .filter((c) => c.role === 'author')
                .sort((a, b) => a.position - b.position)[0]?.persons?.name
              const portada = libro.works?.editions?.find((e) => e.cover_url)?.cover_url

              return (
                <TarjetaLibro
                  key={libro.id}
                  conModal
                  enMiBiblioteca
                  workId={libro.works?.id}
                  anio={libro.works?.first_year}
                  href={rutaDeObra(libro.works)}
                  portada={portada}
                  titulo={libro.works?.title_es || libro.works?.original_title || ''}
                  autor={autor}
                  // El año en su propia línea: en la fila iba pegado al autor
                  // con un "·", y a 104 px eso recortaba el nombre.
                  pie={
                    libro.works?.first_year ? (
                      <PieTarjeta>{libro.works.first_year}</PieTarjeta>
                    ) : undefined
                  }
                />
              )
            })}
          </RejillaLibros>
        ) : (
          <p className="text-xs leading-4 text-[#6B7280]">
            Todavía no has añadido ningún libro.{' '}
            <Link href="/buscar" className="font-semibold text-[#5B3FE0]">
              Busca el primero
            </Link>
            .
          </p>
        )}
      </section>
    </>
  )
}

function Dato({ valor, etiqueta, href }: { valor: number; etiqueta: string; href: string }) {
  return (
    <div className="flex flex-1 flex-col items-center gap-[2px]">
      <dt className="sr-only">{etiqueta}</dt>
      <dd>
        <Link
          href={href}
          className="flex flex-col items-center gap-[2px] rounded-xl px-2 py-1 transition hover:bg-[#FAFAFA]"
        >
          <span className="text-[21px] font-bold leading-[26px] text-[#5B3FE0]">{valor}</span>
          <span className="text-[10px] font-medium leading-[13px] text-[#6B7280]">
            {etiqueta}
          </span>
        </Link>
      </dd>
    </div>
  )
}

// El monograma vive ahora en src/lib/avatares.ts, junto a la foto: lo
// comparten el perfil, el perfil público y las tarjetas de Actividad.
