import type { SupabaseClient } from "@supabase/supabase-js";

// "Quizá te interese" (18-12-2026): sugerencias a partir de tu biblioteca.
//
// VERSIÓN BARATA, A PROPÓSITO. Ni IA ni llamadas externas: dos consultas a
// nuestra propia base. Se midió antes de construirlo —21 candidatos para una
// biblioteca de 34 libros— y la mitad de lo que uno recomendaría a mano sale
// de mirar qué autores puntúas alto y qué libros suyos te faltan. Un LLM
// (fase 4) aportaría los saltos de género, no esto; y además mandar el
// historial de lectura de alguien a un tercero exige opt-in explícito (§9).
//
// NO HACE FALTA NINGUNA FUNCIÓN NI PERMISO NUEVO: todo lo que lee es tuyo
// (`user_books`, `reading_sessions`, que RLS ya acota a lo propio) o es
// catálogo público (`works`, `work_contributors`, `persons`, `editions`).
// Se consulta siempre con el cliente del usuario.

export type Sugerencia = {
  workId: string;
  // Para el enlace legible de la ficha (§12). Null en las altas manuales
  // sin verificar, que no lo tienen.
  slug: string | null;
  titulo: string;
  autor: string;
  portada: string | null;
  // Por qué se sugiere. Una recomendación sin motivo no se cree.
  motivo: string;
};

// Cuántas se enseñan, y cuántas como mucho del mismo autor: cinco libros
// seguidos de Ken Follett no son cinco sugerencias, son una.
const CUANTAS = 5;
const POR_AUTOR = 2;

// Dónde se corta un título para compararlo. El catálogo tiene la misma obra
// escrita de varias formas ("Un mundo sin fin" y "Un mundo sin fin / World
// Without End"), y sin esto se recomienda a la gente un libro que ya ha
// leído. También quita los fragmentos promocionales de Google Books
// ("Circe -- Free Preview -- The First 3 Chapters").
const CORTES = [" / ", " -- ", ": ", " ("];

/**
 * Normalización SUAVE: minúsculas, sin acentos, sin signos y espacios
 * colapsados. NO corta el título por ninguna parte.
 *
 * Separada de `claveDeTitulo` el 26-12-2026 para poder usarla en la
 * búsqueda, donde los cortes de abajo serían un error grave: "Harry Potter:
 * la piedra filosofal" y "Harry Potter: la cámara secreta" dan la MISMA clave
 * agresiva, así que al deduplicar resultados se perdería el segundo libro y
 * no habría forma de añadirlo. Aquí dan claves distintas, y "Jason" y
 * "Jasón" —que es el duplicado real que provocó todo esto— dan la misma.
 */
export function normalizarTitulo(titulo: string): string {
  return titulo
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9 ]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/**
 * Normalización AGRESIVA: la suave más el corte por los separadores de
 * arriba. Para recomendar, donde perder una sugerencia por juntar dos
 * volúmenes de una serie es un coste asumido (ver la nota de CORTES).
 */
export function claveDeTitulo(titulo: string): string {
  let t = titulo
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "");
  // Varias pasadas: un título puede traer dos cortes ("Circe -- Free
  // Preview -- ...").
  for (const corte of CORTES) {
    const i = t.indexOf(corte);
    if (i > 0) t = t.slice(0, i);
  }
  return normalizarTitulo(t);
}

type MiLibro = {
  id: string;
  work_id: string;
  reading_status: string;
  works: {
    original_title: string;
    title_es: string | null;
    work_contributors: { role: string; position: number; person_id: string }[];
  } | null;
};

type Candidata = {
  person_id: string;
  persons: { name: string } | null;
  works: {
    id: string;
    slug: string | null;
    original_title: string;
    title_es: string | null;
    data_source: string;
    verified: boolean;
    editions: { cover_url: string | null }[];
  } | null;
};

export async function sugerenciasParaMi(
  supabase: SupabaseClient,
  userId: string
): Promise<Sugerencia[]> {
  const [{ data: mios }, { data: notas }] = await Promise.all([
    supabase
      .from("user_books")
      .select(
        "id, work_id, reading_status, works ( original_title, title_es, work_contributors ( role, position, person_id ) )"
      )
      .eq("user_id", userId)
      .returns<MiLibro[]>(),
    supabase
      .from("reading_sessions")
      .select("user_book_id, rating")
      .eq("user_id", userId)
      .eq("outcome", "finished")
      .not("rating", "is", null)
      .returns<{ user_book_id: string; rating: number }[]>(),
  ]);

  const libros = mios ?? [];
  if (libros.length === 0) return [];

  // La mejor nota de cada libro: de una relectura vale la más alta, como en
  // "Mis libros favoritos" (§12).
  const mejorNota = new Map<string, number>();
  for (const n of notas ?? []) {
    const previa = mejorNota.get(n.user_book_id);
    if (previa === undefined || n.rating > previa) mejorNota.set(n.user_book_id, n.rating);
  }

  const tengo = new Set(libros.map((l) => l.work_id));
  const titulosMios = new Set<string>();
  // Por autor: su mejor nota y cuántos libros suyos has terminado.
  const porAutor = new Map<string, { nota: number; leidos: number }>();

  for (const libro of libros) {
    const obra = libro.works;
    if (!obra) continue;
    titulosMios.add(claveDeTitulo(obra.title_es || obra.original_title));

    const autor = (obra.work_contributors ?? [])
      .filter((c) => c.role === "author")
      .sort((a, b) => a.position - b.position)[0];
    if (!autor) continue;

    const actual = porAutor.get(autor.person_id) ?? { nota: 0, leidos: 0 };
    const nota = mejorNota.get(libro.id) ?? 0;
    porAutor.set(autor.person_id, {
      nota: Math.max(actual.nota, nota),
      leidos: actual.leidos + (libro.reading_status === "read" ? 1 : 0),
    });
  }

  // Solo autores que de verdad has leído: tener a alguien pendiente no dice
  // todavía que te guste.
  const ranking = [...porAutor.entries()]
    .filter(([, v]) => v.leidos > 0)
    .sort((a, b) => b[1].nota - a[1].nota || b[1].leidos - a[1].leidos)
    .map(([personId]) => personId);
  if (ranking.length === 0) return [];

  const { data: candidatas } = await supabase
    .from("work_contributors")
    .select(
      "person_id, persons ( name ), works ( id, slug, original_title, title_es, data_source, verified, editions ( cover_url ) )"
    )
    .eq("role", "author")
    .in("person_id", ranking)
    .returns<Candidata[]>();

  // Agrupadas por autor, en el orden del ranking.
  const porPersona = new Map<string, Sugerencia[]>();
  const vistas = new Set(titulosMios);

  for (const c of candidatas ?? []) {
    const obra = c.works;
    const autor = c.persons?.name;
    if (!obra || !autor) continue;
    // Un alta manual sin verificar no se le enseña a nadie más (§6).
    if (obra.data_source === "user" && !obra.verified) continue;
    if (tengo.has(obra.id)) continue;

    const titulo = obra.title_es || obra.original_title;
    const clave = claveDeTitulo(titulo);
    // Ya lo tienes con otro nombre, o ya está en la lista: el catálogo
    // repite obras y no se puede sugerir lo mismo dos veces.
    if (!clave || vistas.has(clave)) continue;
    vistas.add(clave);

    const lista = porPersona.get(c.person_id) ?? [];
    if (lista.length >= POR_AUTOR) continue;
    lista.push({
      workId: obra.id,
      slug: obra.slug,
      titulo,
      autor,
      portada: obra.editions?.find((e) => e.cover_url)?.cover_url ?? null,
      motivo: `Más de ${autor}`,
    });
    porPersona.set(c.person_id, lista);
  }

  // Una de cada autor por ronda, en orden de preferencia: así las cinco no
  // salen todas del mismo.
  const salida: Sugerencia[] = [];
  for (let vuelta = 0; vuelta < POR_AUTOR && salida.length < CUANTAS; vuelta++) {
    for (const personId of ranking) {
      const lista = porPersona.get(personId);
      if (!lista || lista.length <= vuelta) continue;
      salida.push(lista[vuelta]);
      if (salida.length >= CUANTAS) break;
    }
  }
  return salida;
}
