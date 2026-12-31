'use server'

import { redirect } from 'next/navigation'
import { revalidatePath } from 'next/cache'
import { VOLVER_POR_DEFECTO, volverA } from '@/lib/volver'
import { createClient } from '@/lib/supabase/server'
import { normalizarIsbn } from '@/lib/catalogo'
// Ya no hay pantalla de "¿quieres compartirlo?": desde el 16-12-2026 lo
// decide el toggle de visibilidad, y lo escribe un trigger en la base
// (20261226000000_compartir_segun_visibilidad.sql). Ver CLAUDE.md §4.5.
import { avisarApuntado } from '@/lib/notificaciones-actions'

export type LibroState = { error?: string; ok?: boolean } | undefined

const IDIOMA_RE = /^[a-z]{2,3}$/
const VISIBILIDADES = ['private', 'contacts', 'public'] as const
type Visibilidad = (typeof VISIBILIDADES)[number]

function esVisibilidad(valor: string): valor is Visibilidad {
  return (VISIBILIDADES as readonly string[]).includes(valor)
}

function hoyISO(): string {
  return new Date().toISOString().slice(0, 10)
}

// --- Alta manual de una obra -------------------------------------------------

type EstadoInicial = 'lo_quiero' | 'pendiente' | 'leido'

function esEstadoInicial(valor: string): valor is EstadoInicial {
  return valor === 'lo_quiero' || valor === 'pendiente' || valor === 'leido'
}

export async function crearLibro(
  _prevState: LibroState,
  formData: FormData
): Promise<LibroState> {
  const originalTitle = String(formData.get('original_title') ?? '').trim()
  const titleEs = String(formData.get('title_es') ?? '').trim()
  const autor = String(formData.get('autor') ?? '').trim()
  const yearRaw = String(formData.get('first_year') ?? '').trim()
  const idioma = String(formData.get('original_language') ?? '')
    .trim()
    .toLowerCase()
  const estado = String(formData.get('estado') ?? '')
  const isbnRaw = String(formData.get('isbn') ?? '').trim()

  let isbn13: string | null = null
  if (isbnRaw) {
    isbn13 = normalizarIsbn(isbnRaw)
    if (!isbn13) {
      return { error: 'Ese ISBN no es válido (comprueba los dígitos).' }
    }
  }

  if (originalTitle.length < 1 || originalTitle.length > 500) {
    return { error: 'El título es obligatorio (máximo 500 caracteres).' }
  }
  if (titleEs.length > 500) {
    return { error: 'El título en español es demasiado largo.' }
  }
  if (idioma && !IDIOMA_RE.test(idioma)) {
    return {
      error:
        'El idioma original debe ser un código de 2 o 3 letras minúsculas (ej. "es", "eng").',
    }
  }
  let firstYear: number | null = null
  if (yearRaw) {
    const n = Number(yearRaw)
    if (!Number.isInteger(n) || n < -3000 || n > 2200) {
      return { error: 'El año no es válido.' }
    }
    firstYear = n
  }
  if (!esEstadoInicial(estado)) {
    return { error: 'Elige un estado inicial.' }
  }

  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) {
    redirect('/login')
  }

  const { data: work, error: workError } = await supabase
    .from('works')
    .insert({
      original_title: originalTitle,
      title_es: titleEs || null,
      first_year: firstYear,
      original_language: idioma || null,
      created_by: user.id,
    })
    .select('id')
    .single()

  if (workError || !work) {
    return { error: 'No se ha podido guardar el libro. Inténtalo de nuevo.' }
  }

  if (autor) {
    const { data: person } = await supabase
      .from('persons')
      .insert({ name: autor, created_by: user.id })
      .select('id')
      .single()

    if (person) {
      await supabase
        .from('work_contributors')
        .insert({ work_id: work.id, person_id: person.id, role: 'author' })
    }
  }

  const generoIds = formData
    .getAll('generos')
    .map((v) => Number(v))
    .filter((n) => Number.isInteger(n) && n > 0)
  if (generoIds.length > 0) {
    await supabase
      .from('work_genres')
      .insert(generoIds.map((genre_id, position) => ({ work_id: work.id, genre_id, position })))
  }

  if (isbn13) {
    await supabase
      .from('editions')
      .insert({ work_id: work.id, isbn13, created_by: user.id })
  }

  if (estado === 'leido') {
    // La valoración y la reseña se capturan en su propio formulario.
    redirect(`/libros/${work.id}/leido`)
  }

  // El libro es nuevo: esta alta es siempre la primera para este usuario.
  await aplicarEstadoBiblioteca(work.id, user.id, estado)
  redirect(`/libros/${work.id}`)
}

// --- Lo quiero / Pendiente (sin lectura asociada) ---------------------------

type EstadoBiblioteca = 'lo_quiero' | 'pendiente'

function esEstadoBiblioteca(valor: string): valor is EstadoBiblioteca {
  return valor === 'lo_quiero' || valor === 'pendiente'
}

// Devuelve si esta alta es la primera vez que el libro entra en la
// biblioteca del usuario (elegible para compartir) o solo un cambio de
// estado entre "lo quiero" y "pendiente" de un libro que ya tenía (no se
// vuelve a preguntar).
async function aplicarEstadoBiblioteca(
  workId: string,
  userId: string,
  estado: EstadoBiblioteca
): Promise<boolean> {
  const supabase = await createClient()

  const { data: existente } = await supabase
    .from('user_books')
    .select('id')
    .eq('user_id', userId)
    .eq('work_id', workId)
    .maybeSingle()

  const ownership = estado === 'pendiente' ? 'owned' : 'not_owned'
  await supabase.from('user_books').upsert(
    {
      user_id: userId,
      work_id: workId,
      reading_status: 'to_read',
      ownership,
    },
    { onConflict: 'user_id,work_id' }
  )

  return !existente
}

export async function actualizarEstado(workId: string, formData: FormData) {
  const estado = String(formData.get('estado') ?? '')
  // 'leyendo' entró el 31-12-2026, con los cuatro estados de un toque en el
  // modal de un libro. Va por aquí y no por `cambiarEstadoLectura` —que hace
  // lo mismo— porque esta acción es la que sabe volver a la pantalla desde la
  // que se pulsó y revalidarla; aquella redirige siempre a la ficha.
  if (!esEstadoBiblioteca(estado) && estado !== 'leyendo') {
    return
  }
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) {
    redirect('/login')
  }
  if (estado === 'leyendo') {
    const userBook = await obtenerOCrearUserBook(workId, user.id)
    // Si ya hay una lectura abierta no se abre otra: estar leyendo dos veces
    // el mismo libro a la vez no significa nada, y la relectura se registra
    // al terminarla, no al empezarla.
    if (userBook && !(await sesionAbierta(userBook.id))) {
      await supabase.from('reading_sessions').insert({
        user_book_id: userBook.id,
        user_id: user.id,
        outcome: 'reading',
        started_on: hoyISO(),
      })
    }
  } else {
    await aplicarEstadoBiblioteca(workId, user.id, estado)
  }

  // "Me lo apunto" desde una tarjeta del feed: avisa a quien lo publicó. La
  // fila de user_books no dice de dónde ha salido la idea, así que el evento
  // lo trae la pantalla; que ese evento estuviera de verdad en tu feed lo
  // comprueba la base (avisar_apuntado), no esto.
  const avisarFuente = String(formData.get('avisar_fuente') ?? '')
  const avisarEvento = String(formData.get('avisar_evento') ?? '')
  if (avisarFuente && avisarEvento) {
    await avisarApuntado(avisarFuente, avisarEvento)
  }

  // A dónde volver lo trae el formulario desde la pantalla que lo abrió, y
  // se filtra porque en origen sale de la URL (ver volver.ts). Sin `volver`,
  // la ficha del libro, que es lo que se hacía siempre.
  const destino = volverA(String(formData.get('volver') ?? ''), VOLVER_POR_DEFECTO(workId))
  // Hay que revalidar, y no es decorativo: cuando se vuelve a la MISMA ruta
  // de la que se salió —que es justo lo que se buscaba— un `redirect` con
  // `#ancla` solo mueve el scroll, así que la lista seguía pintando "Me lo
  // apunto" sobre un libro que ya era tuyo. Sin señal de que haya pasado
  // nada, lo natural es volver a pulsarlo. Se recorta el hash porque
  // `revalidatePath` espera una ruta, no una URL con fragmento.
  revalidatePath(destino.split('#')[0].split('?')[0])
  redirect(destino)
}

// Se ha quitado `actualizarVisibilidadLibro` (13-12-2026): la ficha ya no
// enseña "Visibilidad del libro", así que la acción quedaba sin usar y una
// acción de servidor exportada sigue siendo un endpoint aunque nadie la
// llame. El libro nace con `profiles.default_visibility` y la privacidad de
// lo que escribes la manda el selector de la lectura.

// Visibilidad de la wishlist/pendiente: independiente de la del libro (ver
// CLAUDE.md §11, resuelto). Solo se aplica mientras reading_status = 'to_read'.
export async function actualizarVisibilidadWishlist(workId: string, formData: FormData) {
  const visibilidad = String(formData.get('wishlist_visibility') ?? '')
  if (!esVisibilidad(visibilidad)) {
    return
  }
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) {
    redirect('/login')
  }
  await supabase
    .from('user_books')
    .update({ wishlist_visibility: visibilidad })
    .eq('work_id', workId)
    .eq('user_id', user.id)
  redirect(`/libros/${workId}`)
}

// --- Leyendo / Abandonado (gestionan reading_sessions directamente) --------

// `estadoInicial` solo lo usa quien va a registrar una lectura TERMINADA a
// continuación: así la fila nace ya en 'read' y el trigger de la base puede
// ver, en el insert, que el alta y la lectura son el mismo hecho y marcar esa
// alta como redundante para no publicarla dos veces (CLAUDE.md §4.18). Sin
// esto la fila nacía en 'to_read' y pasaba a 'read' por `sync_book_status`,
// que es un update y llega tarde. Quien NO escribe la columna de difusión es
// la app: eso lo sigue decidiendo la base, en un solo sitio.
async function obtenerOCrearUserBook(
  workId: string,
  userId: string,
  estadoInicial?: 'read'
) {
  const supabase = await createClient()
  const { data } = await supabase
    .from('user_books')
    .upsert(
      {
        user_id: userId,
        work_id: workId,
        ...(estadoInicial ? { reading_status: estadoInicial } : {}),
      },
      { onConflict: 'user_id,work_id' }
    )
    .select('id, visibility')
    .single()
  return data
}

async function sesionAbierta(userBookId: string) {
  const supabase = await createClient()
  const { data } = await supabase
    .from('reading_sessions')
    .select('id')
    .eq('user_book_id', userBookId)
    .eq('outcome', 'reading')
    .order('created_at', { ascending: false })
    .limit(1)
    .maybeSingle()
  return data?.id ?? null
}

export async function cambiarEstadoLectura(
  workId: string,
  estado: 'leyendo' | 'abandonado'
) {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) {
    redirect('/login')
  }

  const userBook = await obtenerOCrearUserBook(workId, user.id)
  if (!userBook) {
    redirect(`/libros/${workId}`)
  }

  const abiertaId = await sesionAbierta(userBook.id)

  if (estado === 'leyendo') {
    if (abiertaId) {
      // Ya estaba leyendo: no hay nada nuevo que compartir.
      redirect(`/libros/${workId}`)
    }
    await supabase
      .from('reading_sessions')
      .insert({
        user_book_id: userBook.id,
        user_id: user.id,
        outcome: 'reading',
        started_on: hoyISO(),
      })
    redirect(`/libros/${workId}`)
  } else {
    if (abiertaId) {
      await supabase
        .from('reading_sessions')
        .update({ outcome: 'abandoned', finished_on: hoyISO() })
        .eq('id', abiertaId)
    } else {
      await supabase.from('reading_sessions').insert({
        user_book_id: userBook.id,
        user_id: user.id,
        outcome: 'abandoned',
        finished_on: hoyISO(),
      })
    }
    redirect(`/libros/${workId}`)
  }
}

// --- Leído: fecha, valoración, reseña y visibilidad -------------------------

export async function registrarLectura(
  workId: string,
  _prevState: LibroState,
  formData: FormData
): Promise<LibroState> {
  // El formulario deja elegir el estado (17-12-2026): se llega a él por "Lo
  // he leído", así que viene en 'leido', pero desde la estantería de otro a
  // veces lo que quieres es apuntarlo como pendiente. Si no es 'leido' no
  // hay lectura que registrar y esto es un alta normal: la visibilidad del
  // libro sigue saliendo del perfil (§4.4), no de aquí.
  const estado = String(formData.get('estado') ?? 'leido').trim()
  if (estado !== 'leido') {
    if (!esEstadoBiblioteca(estado)) {
      return { error: 'Ese estado no es válido.' }
    }
    const supabaseEstado = await createClient()
    const {
      data: { user: usuarioEstado },
    } = await supabaseEstado.auth.getUser()
    if (!usuarioEstado) {
      redirect('/login')
    }
    await aplicarEstadoBiblioteca(workId, usuarioEstado.id, estado)
    const avisarF = String(formData.get('avisar_fuente') ?? '')
    const avisarE = String(formData.get('avisar_evento') ?? '')
    if (avisarF && avisarE) {
      await avisarApuntado(avisarF, avisarE)
    }
    // Hay que revalidar por lo mismo que al guardar una lectura: al volver a
    // la MISMA ruta de la que se salió, el `redirect` con `#ancla` solo mueve
    // el scroll, así que /buscar seguiría ofreciendo "Añadir" sobre un libro
    // que ya es tuyo. Sin señal de que haya pasado nada, lo natural es volver
    // a pulsarlo.
    const aDonde = volverA(String(formData.get('volver') ?? ''), VOLVER_POR_DEFECTO(workId))
    revalidatePath(aDonde.split('#')[0].split('?')[0])
    redirect(aDonde)
  }

  const finishedOnRaw = String(formData.get('finished_on') ?? '').trim()
  const ratingRaw = String(formData.get('rating') ?? '').trim()
  const review = String(formData.get('review') ?? '').trim()
  const personalNote = String(formData.get('personal_note') ?? '').trim()
  const visibilidadRaw = String(formData.get('visibility') ?? '').trim()
  const spoilers = formData.get('contains_spoilers') === 'on'

  // Sin fecha se guarda null, no "hoy": mucha gente no recuerda cuándo
  // terminó un libro y poner la fecha del alta ensuciaría las estadísticas
  // con un dato inventado. La columna finished_on ya era nullable.
  const finishedOn = finishedOnRaw || null
  if (finishedOn !== null && !/^\d{4}-\d{2}-\d{2}$/.test(finishedOn)) {
    return { error: 'La fecha no es válida.' }
  }

  let rating: number | null = null
  if (ratingRaw) {
    const n = Number(ratingRaw)
    if (!Number.isFinite(n) || n < 0.5 || n > 5 || Math.round(n * 2) !== n * 2) {
      return { error: 'La valoración debe ser de entre 0,5 y 5 estrellas.' }
    }
    rating = n
  }

  if (review.length > 10000) {
    return { error: 'La reseña es demasiado larga (máximo 10 000 caracteres).' }
  }
  if (personalNote.length > 2000) {
    return { error: 'La nota personal es demasiado larga (máximo 2000 caracteres).' }
  }

  let visibilidad: Visibilidad | null = null
  if (visibilidadRaw) {
    if (!esVisibilidad(visibilidadRaw)) {
      return { error: 'Visibilidad no válida.' }
    }
    visibilidad = visibilidadRaw
  }

  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) {
    redirect('/login')
  }

  const userBook = await obtenerOCrearUserBook(workId, user.id, 'read')
  if (!userBook) {
    return { error: 'No se ha podido guardar la lectura. Inténtalo de nuevo.' }
  }

  const abiertaId = await sesionAbierta(userBook.id)

  const payload = {
    outcome: 'finished' as const,
    finished_on: finishedOn,
    rating,
    review: review || null,
    personal_note: personalNote || null,
    contains_spoilers: spoilers,
    visibility: visibilidad,
  }

  const { error } = abiertaId
    ? await supabase.from('reading_sessions').update(payload).eq('id', abiertaId)
    : await supabase.from('reading_sessions').insert({
        user_book_id: userBook.id,
        user_id: user.id,
        ...payload,
      })

  if (error) {
    if (error.code === '23514') {
      return {
        error:
          'Esa visibilidad no es posible: no puede ser más pública que la del libro.',
      }
    }
    return { error: 'No se ha podido guardar la lectura. Inténtalo de nuevo.' }
  }

  // "También lo leí" desde una tarjeta de Actividad: el mismo aviso que "Me
  // lo apunto", porque es el mismo hecho (he añadido tu libro por ti). Que el
  // evento estuviera de verdad en tu feed lo revalida la base.
  const avisarFuente = String(formData.get('avisar_fuente') ?? '')
  const avisarEvento = String(formData.get('avisar_evento') ?? '')
  if (avisarFuente && avisarEvento) {
    await avisarApuntado(avisarFuente, avisarEvento)
  }

  // A dónde volver lo trae el formulario desde la pantalla que lo abrió, y
  // se filtra porque en origen sale de la URL (ver volver.ts). Sin `volver`,
  // la ficha del libro, que es lo que se hacía siempre.
  const destino = volverA(String(formData.get('volver') ?? ''), VOLVER_POR_DEFECTO(workId))
  // Hay que revalidar, y no es decorativo: cuando se vuelve a la MISMA ruta
  // de la que se salió —que es justo lo que se buscaba— un `redirect` con
  // `#ancla` solo mueve el scroll, así que la lista seguía pintando "Me lo
  // apunto" sobre un libro que ya era tuyo. Sin señal de que haya pasado
  // nada, lo natural es volver a pulsarlo. Se recorta el hash porque
  // `revalidatePath` espera una ruta, no una URL con fragmento.
  revalidatePath(destino.split('#')[0].split('?')[0])
  redirect(destino)
}

// Marcar un libro como leído DE UN TOQUE (31-12-2026), desde el modal de un
// libro. Es el paso que la mitad de la beta no daba: "Me lo apunto" costaba
// un toque y "Lo he leído" abría un formulario de seis campos (§8, el embudo
// medido el 29-12-2026).
//
// NO ES UNA ACCIÓN NUEVA DE VERDAD, y eso es deliberado: por debajo llama a
// `registrarLectura` con el formulario vacío, que ya sabe cerrar la lectura
// abierta o crear una terminada sin fecha, heredar la visibilidad del perfil,
// avisar a quien publicó el evento y volver donde estabas. Escribir aquí una
// copia recortada de todo eso es justo el error que se cometió y se deshizo
// con `terminarLectura` el 16-12-2026 (§12).
//
// LA ÚNICA REGLA PROPIA ES LA RELECTURA, y es la que no se puede saltar: si
// el libro ya tiene una lectura terminada y ninguna abierta, guardar en
// silencio añadiría una relectura por sorpresa, que es exactamente el fallo
// que el aviso de §5.10 vino a corregir. Entonces esto NO guarda: lleva al
// formulario, que es donde está el aviso. La comprobación vive aquí y no en
// la pantalla a propósito: las seis que abren el modal no tienen ese dato, y
// pasárselo a todas sería seis consultas para una regla que es una.
export async function marcarLeidoRapido(workId: string, formData: FormData) {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) {
    redirect('/login')
  }

  const volver = String(formData.get('volver') ?? '')
  const avisarFuente = String(formData.get('avisar_fuente') ?? '')
  const avisarEvento = String(formData.get('avisar_evento') ?? '')
  const alFormulario = () => {
    const query = new URLSearchParams()
    if (avisarFuente && avisarEvento) {
      query.set('de', avisarFuente)
      query.set('ev', avisarEvento)
    }
    if (volver) query.set('volver', volver)
    redirect(`/libros/${workId}/leido?${query}`)
  }

  const { data: userBook } = await supabase
    .from('user_books')
    .select('id')
    .eq('user_id', user.id)
    .eq('work_id', workId)
    .maybeSingle()

  if (userBook) {
    const [{ count: terminadas }, abiertaId] = await Promise.all([
      supabase
        .from('reading_sessions')
        .select('id', { count: 'exact', head: true })
        .eq('user_book_id', userBook.id)
        .eq('outcome', 'finished'),
      sesionAbierta(userBook.id),
    ])
    if ((terminadas ?? 0) > 0 && !abiertaId) {
      alFormulario()
    }
    // Si venía de "Leyendo", la fecha SÍ se sabe: acabas de decir que lo has
    // terminado. Es la excepción del 17-12-2026 a "sin fecha salvo que la
    // enciendas" (§5.7), y hay que repetirla aquí porque el formulario, que
    // es donde vivía, ya no pasa por en medio.
    if (abiertaId) {
      formData.set('finished_on', hoyISO())
    }
  }

  const r = await registrarLectura(workId, undefined, formData)
  // `registrarLectura` termina en `redirect`, así que solo se llega aquí si
  // ha devuelto un error. Sin formulario delante no hay dónde pintarlo: se
  // lleva al usuario al de siempre, que sí sabe enseñarlo.
  if (r?.error) alFormulario()
}

// --- Editar la última lectura desde la ficha ---------------------------------
// La ficha enseña valoración, reseña, nota personal y visibilidad de la lectura
// más reciente y las deja cambiar de una vez ("Guardar cambios"). No crea
// lecturas ni toca el estado: para eso están los botones de estado y /leido.
// Las validaciones son las mismas que en registrarLectura; la fecha no se toca.

const MENSAJE_SOLO_TERMINADA =
  'Solo se puede valorar, reseñar y anotar una lectura terminada: márcalo antes como leído.'

export async function guardarLectura(
  workId: string,
  _prevState: LibroState,
  formData: FormData
): Promise<LibroState> {
  const ratingRaw = String(formData.get('rating') ?? '').trim()
  const review = String(formData.get('review') ?? '').trim()
  const personalNote = String(formData.get('personal_note') ?? '').trim()
  const visibilidadRaw = String(formData.get('visibility') ?? '').trim()
  const spoilers = formData.get('contains_spoilers') === 'on'
  // Vacío o ausente significa "sin fecha", no "no la toques": el formulario de
  // la ficha enseña el campo solo si el usuario marca que sabe cuándo lo
  // terminó, así que desmarcarlo tiene que poder borrar la fecha.
  const finishedOnRaw = String(formData.get('finished_on') ?? '').trim()
  if (finishedOnRaw && !/^\d{4}-\d{2}-\d{2}$/.test(finishedOnRaw)) {
    return { error: 'La fecha no es válida.' }
  }
  const finishedOn = finishedOnRaw || null

  let rating: number | null = null
  if (ratingRaw) {
    const n = Number(ratingRaw)
    if (!Number.isFinite(n) || n < 0.5 || n > 5 || Math.round(n * 2) !== n * 2) {
      return { error: 'La valoración debe ser de entre 0,5 y 5 estrellas.' }
    }
    rating = n
  }

  if (review.length > 10000) {
    return { error: 'La reseña es demasiado larga (máximo 10 000 caracteres).' }
  }
  if (personalNote.length > 2000) {
    return { error: 'La nota personal es demasiado larga (máximo 2000 caracteres).' }
  }

  let visibilidad: Visibilidad | null = null
  if (visibilidadRaw) {
    if (!esVisibilidad(visibilidadRaw)) {
      return { error: 'Visibilidad no válida.' }
    }
    visibilidad = visibilidadRaw
  }

  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) {
    redirect('/login')
  }

  const { data: userBook } = await supabase
    .from('user_books')
    .select('id')
    .eq('work_id', workId)
    .eq('user_id', user.id)
    .maybeSingle()

  if (!userBook) {
    return { error: 'Añade antes el libro a tu biblioteca.' }
  }

  const { data: ultima } = await supabase
    .from('reading_sessions')
    .select('id, outcome, started_on')
    .eq('user_book_id', userBook.id)
    .order('created_at', { ascending: false })
    .limit(1)
    .maybeSingle()

  if (!ultima) {
    return {
      error:
        'Marca antes en qué punto estás (Leyendo, Leído o Abandonado) para poder valorarlo.',
    }
  }

  // La base solo deja valorar, reseñar y anotar lecturas terminadas
  // (reading_sessions_check1: rating, review y personal_note han de ser nulos
  // salvo que outcome = 'finished'). Lo único que se puede cambiar mientras la
  // lectura sigue abierta o abandonada es la visibilidad.
  if (ultima.outcome !== 'finished' && (rating !== null || review || personalNote)) {
    return { error: MENSAJE_SOLO_TERMINADA }
  }

  // La fecha solo se toca en una lectura terminada: mientras sigue abierta o
  // abandonada el formulario no enseña el campo, y un FormData sin campo no
  // puede borrar lo que ya hubiera.
  const terminada = ultima.outcome === 'finished'
  if (terminada && finishedOn && ultima.started_on && finishedOn < ultima.started_on) {
    return { error: 'La fecha de fin no puede ser anterior a la de inicio.' }
  }

  const { error } = await supabase
    .from('reading_sessions')
    .update({
      rating,
      review: review || null,
      personal_note: personalNote || null,
      contains_spoilers: spoilers,
      visibility: visibilidad,
      ...(terminada ? { finished_on: finishedOn } : {}),
    })
    .eq('id', ultima.id)

  if (error) {
    // 23514 lo lanzan dos cosas distintas: el trigger de visibilidad (con su
    // propio mensaje) y el check de "solo se valora lo terminado".
    if (error.code === '23514') {
      return {
        error: /visibilidad/i.test(error.message)
          ? 'Esa visibilidad no es posible: no puede ser más pública que la del libro.'
          : MENSAJE_SOLO_TERMINADA,
      }
    }
    return { error: 'No se han podido guardar los cambios. Inténtalo de nuevo.' }
  }

  // LAS DOS RUTAS, y no es por gusto: desde el 29-12-2026 la ficha vive en
  // `/libros/<slug>` (§12) y responde además por uuid. `revalidatePath` va por
  // ruta literal, así que revalidar solo el uuid dejaría intacta la página que
  // el usuario tiene delante y "Cambios guardados" no enseñaría los cambios.
  revalidatePath(`/libros/${workId}`)
  const { data: obra } = await supabase.from('works').select('slug').eq('id', workId).maybeSingle()
  if (obra?.slug) revalidatePath(`/libros/${obra.slug}`)
  return { ok: true }
}

// --- Quitar un libro de mi biblioteca ---------------------------------------
// Borra solo MI fila de user_books. La obra sigue en el catálogo para los
// demás, pero se lleva por delante mis lecturas de ese libro (valoración,
// reseña y nota personal), porque reading_sessions cuelga de user_books con
// "on delete cascade". Por eso la ficha lo pide dos veces antes de hacerlo.
// La política user_books_delete ya existía y solo deja borrar lo propio: no
// hace falta tocar privacidad.
export async function eliminarDeBiblioteca(workId: string) {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) {
    redirect('/login')
  }

  await supabase.from('user_books').delete().eq('user_id', user.id).eq('work_id', workId)

  // Sin revalidatePath: la biblioteca y el inicio son dinámicos (instant =
  // false + connection()), así que ya se rehacen en cada petición. Pedir la
  // revalidación de más hacía que Next intentara volver a prerenderizar la
  // parte estática de la ficha y avisara de valores inestables.
  redirect('/biblioteca?borrado=1')
}

// --- Géneros -----------------------------------------------------------------
// Solo se pueden añadir, nunca quitar: la base de datos no tiene política de
// borrado para work_genres (los géneros son metadatos de la obra, no de cada
// usuario). Si esto cambia de opinión más adelante, habrá que avisar y añadir
// esa política con su prueba pgTAP.

export async function anadirGeneros(workId: string, formData: FormData) {
  const generoIds = formData
    .getAll('generos')
    .map((v) => Number(v))
    .filter((n) => Number.isInteger(n) && n > 0)

  if (generoIds.length > 0) {
    const supabase = await createClient()
    await supabase
      .from('work_genres')
      .upsert(
        generoIds.map((genre_id, position) => ({ work_id: workId, genre_id, position })),
        { onConflict: 'work_id,genre_id', ignoreDuplicates: true }
      )
  }

  redirect(`/libros/${workId}`)
}
