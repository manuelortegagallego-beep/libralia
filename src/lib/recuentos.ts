import type { SupabaseClient } from "@supabase/supabase-js";
import { buscarAutores, buscarPortadas } from "./actividad";

// Los DOS recuentos públicos de Libbook viven aquí juntos a propósito: los
// dos salen de una función `security definer` acotada en la base, los dos
// devuelven solo `work_id` y un entero, y los dos piden después el título, la
// portada y el autor al catálogo. El fichero se llamaba `semana.ts` y se
// renombró el 31-12-2026, al entrar el segundo.

// Libros de la semana (18-12-2026): las obras que más gente terminó la
// semana natural anterior, con su recuento. Diez desde el 02-01-2027.
//
// El número lo da `public.libros_de_la_semana()`, que es security definer
// porque con el cliente del usuario NO SE PUEDE contar: RLS solo le deja ver
// lo suyo y lo de sus contactos (CLAUDE.md §4.1). La función no devuelve
// identidades, solo `work_id` y un entero; el título, la portada y el autor
// se piden aquí a `works`/`editions`/`work_contributors`, que son catálogo y
// los lee cualquiera. Así la excepción a RLS se queda en lo mínimo: el
// recuento, y nada más.

export type LibroContado = {
  workId: string;
  slug: string | null;
  titulo: string;
  autor: string | null;
  portada: string | null;
  lecturas: number;
};

type Fila = { work_id: string; lecturas: number };

// Lo más leído en Libbook (31-12-2026): el acumulado, sin ventana de tiempo.
//
// POR QUÉ NO VALE "Libros de la semana" para esto: con una beta de 20
// personas, una semana suelta da recuentos de uno o dos, y lo que necesita
// quien acaba de llegar —y no tiene ni libros ni contactos— es una estantería
// que mirar. Además `libros_mas_leidos` descuenta las cuentas de prueba
// (§9), que es lo que el 29-12-2026 enseñó «Patria» como leído por doce
// personas cuando once eran robots de la batería.
export async function librosMasLeidos(
  supabase: SupabaseClient,
  limite = 20
): Promise<LibroContado[]> {
  const { data } = await supabase.rpc("libros_mas_leidos", { p_limite: limite });
  return ponerleCatalogo(supabase, (data ?? []) as Fila[]);
}

// DIEZ Y NO CINCO desde el 02-01-2027 (decisión del titular). Cinco portadas
// en un carrusel se acaban antes de que la sección parezca una estantería, y
// con el recuento ya fuera de la tarjeta lo único que aporta es cuánto hay
// que mirar. El tope lo recorta la propia función en la base.
export async function librosDeLaSemana(
  supabase: SupabaseClient,
  limite = 10
): Promise<LibroContado[]> {
  // `rpc` no está tipado contra el esquema, así que el tipo lo pone aquí
  // quien sabe lo que devuelve la función.
  const { data } = await supabase.rpc("libros_de_la_semana", { p_limite: limite });
  return ponerleCatalogo(supabase, (data ?? []) as Fila[]);
}

// La función de la base no devuelve ni un título: solo el id de la obra y el
// recuento. El resto se pide aquí a `works`/`editions`/`work_contributors`,
// que son catálogo y los lee cualquiera, así que la excepción a RLS se queda
// en lo mínimo. Lo comparten los dos recuentos.
async function ponerleCatalogo(
  supabase: SupabaseClient,
  filas: Fila[]
): Promise<LibroContado[]> {
  if (filas.length === 0) return [];

  const ids = filas.map((f) => f.work_id);
  const [{ data: obras }, portadas, autores] = await Promise.all([
    supabase
      .from("works")
      .select("id, slug, original_title, title_es")
      .in("id", ids)
      .returns<{ id: string; slug: string | null; original_title: string; title_es: string | null }[]>(),
    buscarPortadas(supabase, ids),
    buscarAutores(supabase, ids),
  ]);

  const titulos = new Map(
    (obras ?? []).map((o) => [o.id, o.title_es || o.original_title])
  );
  const slugs = new Map((obras ?? []).map((o) => [o.id, o.slug]));

  // Se respeta el orden que puso la función (más leídos primero) y se cae
  // una obra solo si el catálogo no la encuentra, que no debería pasar.
  return filas
    .filter((f) => titulos.has(f.work_id))
    .map((f) => ({
      workId: f.work_id,
      slug: slugs.get(f.work_id) ?? null,
      titulo: titulos.get(f.work_id) as string,
      autor: autores.get(f.work_id) ?? null,
      portada: portadas.get(f.work_id) ?? null,
      lecturas: f.lecturas,
    }));
}

// EL RECUENTO YA NO SE ENSEÑA (02-01-2027, decisión del titular). Vivía en
// el pie de cada tarjeta de "Libros de la semana" y de "Lo más leído", y con
// 19 cuentas reales decía "2 personas lo terminaron": un número tan pequeño
// resta en vez de sumar, porque lo que transmite es que aquí no hay nadie.
// El orden —que es lo que de verdad aporta la función de la base— se sigue
// respetando entero; lo único que se deja de pintar es la cifra.
//
// `lecturas` SIGUE VIAJANDO en `LibroContado` a propósito: es lo que ordena
// la lista, y el día que haya volumen basta con volver a pintarlo. Borrarlo
// del tipo obligaría a tocar también las dos funciones de la base.
