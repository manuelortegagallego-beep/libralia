import { Suspense } from 'react'
import Link from 'next/link'
import { connection } from 'next/server'
import { redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import { PerfilForm } from './perfil-form'
import { Pantalla, tabsPerfil } from '@/components/pantalla'
import { IconoAtras, IconoChevron, IconoLapiz, IconoLibro } from '@/components/iconos'

export const instant = false

// El formulario vive en la misma ruta (?editar=1) y no en /perfil/editar
// porque /perfil/[username] ya es dinámica: un segmento fijo ahí dejaría sin
// ficha pública a quien se llamara "editar".
type Props = { searchParams: Promise<{ editar?: string }> }

export default async function PerfilPage({ searchParams }: Props) {
  const { editar } = await searchParams
  const editando = editar === '1'

  return (
    <Pantalla titulo="Perfil" subtitulo="Tu rincón en Libralia." tabs={tabsPerfil('perfil')}>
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
    .select('username, display_name, bio, default_visibility, share_activity')
    .eq('id', user.id)
    .single()

  if (!profile) {
    redirect('/login')
  }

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
        <PerfilForm profile={profile} />
      </>
    )
  }

  const [enBiblioteca, leidos, contactos] = await Promise.all([
    supabase
      .from('user_books')
      .select('id', { count: 'exact', head: true })
      .eq('user_id', user.id),
    supabase
      .from('user_books')
      .select('id', { count: 'exact', head: true })
      .eq('user_id', user.id)
      .eq('reading_status', 'read'),
    supabase
      .from('contacts')
      .select('requester_id', { count: 'exact', head: true })
      .eq('status', 'accepted')
      .or(`requester_id.eq.${user.id},addressee_id.eq.${user.id}`),
  ])

  const { data: ultimos } = await supabase
    .from('user_books')
    .select(
      'id, works ( id, original_title, title_es, first_year, editions ( cover_url ), work_contributors ( role, position, persons ( name ) ) )'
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

  const nombre = profile.display_name || `@${profile.username}`

  return (
    <>
      <section className="flex flex-col gap-3 rounded-2xl border border-[#F3F4F6] p-[17px]">
        <div className="flex items-center gap-3">
          <span className="flex h-[54px] w-[54px] flex-none items-center justify-center rounded-full bg-[#EDE7FB] text-[17px] font-bold leading-[21px] text-[#5B3FE0]">
            {iniciales(profile.display_name, profile.username)}
          </span>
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

        {profile.bio && (
          <p className="whitespace-pre-wrap text-[13px] leading-4 text-[#555064]">
            {profile.bio}
          </p>
        )}

        <div className="h-px w-full bg-[#F3F4F6]" />

        <dl className="flex gap-2">
          <Dato valor={enBiblioteca.count ?? 0} etiqueta="En biblioteca" />
          <Dato valor={leidos.count ?? 0} etiqueta="Leído" />
          <Dato valor={contactos.count ?? 0} etiqueta="Contactos" />
        </dl>
      </section>

      {favoritos.length > 0 && (
        <section className="flex flex-col gap-[10px]">
          <h2 className="text-[17px] font-bold leading-[21px] text-[#2B2440]">
            Mis categorías favoritas
          </h2>
          <div className="flex flex-wrap gap-[6px]">
            {favoritos.map((g) => (
              <span
                key={g}
                className="rounded-full bg-[#EDE7FB] px-[10px] py-[6px] text-[11px] font-semibold leading-[14px] text-[#5B3FE0]"
              >
                {g}
              </span>
            ))}
          </div>
        </section>
      )}

      <section className="flex flex-col gap-[10px]">
        <h2 className="text-[17px] font-bold leading-[21px] text-[#2B2440]">
          En mi estantería
        </h2>
        {ultimos && ultimos.length > 0 ? (
          <ul className="flex flex-col rounded-2xl border border-[#F3F4F6] px-[11px]">
            {ultimos.map((libro, indice) => {
              const autor = (libro.works?.work_contributors ?? [])
                .filter((c) => c.role === 'author')
                .sort((a, b) => a.position - b.position)[0]?.persons?.name
              const portada = libro.works?.editions?.find((e) => e.cover_url)?.cover_url

              return (
                <li
                  key={libro.id}
                  className={indice > 0 ? 'border-t border-[#F3F4F6]' : undefined}
                >
                  <Link
                    href={`/libros/${libro.works?.id}`}
                    className="flex items-center gap-[10px] py-[9px] transition hover:opacity-80"
                  >
                    {portada ? (
                      // eslint-disable-next-line @next/next/no-img-element -- portada externa, no descargada: ver CLAUDE.md §6.
                      <img
                        src={portada}
                        alt=""
                        className="h-[56px] w-[40px] flex-none rounded-[5px] object-cover"
                      />
                    ) : (
                      <div className="flex h-[56px] w-[40px] flex-none items-center justify-center rounded-[5px] bg-[#EDE7FB] text-[#5B3FE0]">
                        <IconoLibro className="h-4 w-4" />
                      </div>
                    )}
                    <div className="flex min-w-0 flex-1 flex-col gap-1">
                      <p className="truncate text-[13px] font-bold leading-4 text-[#2B2440]">
                        {libro.works?.title_es || libro.works?.original_title}
                      </p>
                      <p className="truncate text-[11px] leading-[14px] text-[#6B7280]">
                        {autor || 'Autor desconocido'}
                        {libro.works?.first_year ? ` · ${libro.works.first_year}` : ''}
                      </p>
                    </div>
                    <IconoChevron className="h-[15px] w-[15px] flex-none text-[#6B7280]" />
                  </Link>
                </li>
              )
            })}
          </ul>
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

function Dato({ valor, etiqueta }: { valor: number; etiqueta: string }) {
  return (
    <div className="flex flex-1 flex-col items-center gap-[2px]">
      <dt className="sr-only">{etiqueta}</dt>
      <dd className="flex flex-col items-center gap-[2px]">
        <span className="text-[21px] font-bold leading-[26px] text-[#5B3FE0]">{valor}</span>
        <span className="text-[10px] font-medium leading-[13px] text-[#6B7280]">
          {etiqueta}
        </span>
      </dd>
    </div>
  )
}

// Monograma: dos iniciales del nombre mostrado, o la del usuario si no lo hay.
function iniciales(displayName: string, username: string): string {
  const partes = displayName.trim().split(/\s+/).filter(Boolean)
  if (partes.length >= 2) {
    return (partes[0][0] + partes[1][0]).toUpperCase()
  }
  if (partes.length === 1) {
    return partes[0].slice(0, 2).toUpperCase()
  }
  return username.slice(0, 2).toUpperCase()
}
