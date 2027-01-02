import {
  AccionesTarjeta,
  Carrusel,
  RejillaLibros,
  TarjetaLibro,
} from "@/components/tarjeta-libro";
import { connection } from "next/server";
import {
  librosDeLaSemana,
  librosMasLeidos,
  type LibroContado,
} from "@/lib/recuentos";
import { createClient } from "@/lib/supabase/server";
import { usuarioActual } from "@/lib/sesion";
import { rutaDeObra } from "@/lib/obra-url";

// "Lo más leído en Libbook" (31-12-2026).
//
// POR QUÉ EXISTE: el embudo medido el 29-12-2026 (§8) dice que de 20 cuentas
// reales 10 no han escrito nunca nada. A quien acaba de llegar, Inicio y
// Biblioteca le quedan vacíos: no es solo que no sepa cómo añadir un libro,
// es que no sabe cuál. Esto es lo único de la app que se puede enseñar sin
// tener nada y sin conocer a nadie.
//
// NO ENSEÑA A NADIE NI NADA DE NADIE: el recuento sale de
// `public.libros_mas_leidos`, que devuelve solo `work_id` y un entero, y el
// título, la portada y el autor son catálogo. Las reseñas y las opiniones de
// la comunidad NO se pueden enseñar hoy, y no es un olvido: la interfaz solo
// ofrece *Privado* y *Contactos* (§4.6), así que nadie tiene lecturas
// visibles para quien no es contacto suyo. Haría falta un tercer nivel de
// visibilidad, con su migración y su matriz pgTAP.
//
// Un mismo componente en los dos sitios, con el formato que pide cada uno
// (§12): escaparate que se mira de un vistazo → carrusel; lista que se
// recorre → rejilla.
export function MasLeidos({
  libros,
  volver,
  yaTengo,
  formato,
}: {
  libros: LibroContado[];
  volver: string;
  // Las obras que ya están en la biblioteca de quien mira: sobre ésas no se
  // ofrecen los botones de añadir, igual que en el resto de la app.
  yaTengo?: Set<string>;
  formato: "carrusel" | "rejilla";
}) {
  const Lista = formato === "carrusel" ? Carrusel : RejillaLibros;
  return (
    <Lista>
      {libros.map((libro) => (
        <TarjetaLibro
          key={libro.workId}
          conModal
          enMiBiblioteca={yaTengo?.has(libro.workId) ?? false}
          workId={libro.workId}
          href={rutaDeObra({ id: libro.workId, slug: libro.slug })}
          portada={libro.portada}
          titulo={libro.titulo}
          autor={libro.autor}
          // No avisa a nadie: detrás hay un recuento de mucha gente, no el
          // evento de una persona (§4.15), igual que en "Libros de la
          // semana" y en "Sus lecturas" de Contactos.
          acciones={
            yaTengo?.has(libro.workId) ? undefined : (
              <AccionesTarjeta
                workId={libro.workId}
                titulo={libro.titulo}
                volver={volver}
              />
            )
          }
        />
      ))}
    </Lista>
  );
}


// LAS DOS SECCIONES DE DESCUBRIMIENTO, JUNTAS Y ESCRITAS UNA VEZ
// (02-01-2027). "Libros de la semana" vivía suelto en `page.tsx` y "Lo más
// leído" en el componente de arriba; desde hoy se pintan también al pie de
// /instagram, y tres copias del mismo par de carruseles acabarían
// divergiendo — que es lo que le pasó a "Me lo apunto" (§12, 17-12-2026).
//
// NI UNA CONSULTA NUEVA DE AUTORIZACIÓN: las dos salen de las funciones
// `security definer` acotadas de siempre (§4.19), que devuelven `work_id` y
// un entero y nada más, y `yaTengo` se lee con el cliente del usuario, que
// RLS ya acota a lo suyo. **Ninguna política cambia.**
export async function SeccionesDescubrimiento({ volver }: { volver: string }) {
  await connection();
  const supabase = await createClient();
  const user = await usuarioActual();

  const [semana, masLeidos, { data: mios }] = await Promise.all([
    librosDeLaSemana(supabase),
    librosMasLeidos(supabase),
    user
      ? supabase.from("user_books").select("work_id").eq("user_id", user.id)
      : Promise.resolve({ data: [] as { work_id: string }[] }),
  ]);

  const yaTengo = new Set((mios ?? []).map((m) => m.work_id));
  // Lo que ya salió arriba no se repite debajo: son dos recuentos de lo mismo
  // y el de la semana es un subconjunto del acumulado (§4.23).
  const deLaSemana = new Set(semana.map((l) => l.workId));
  const resto = masLeidos.filter((l) => !deLaSemana.has(l.workId));

  if (semana.length === 0 && resto.length === 0) return null;

  return (
    <>
      {semana.length > 0 && (
        <section className="flex flex-col gap-[11px]">
          <h2 className="text-[21px] font-bold leading-[26px] text-[#2B2440]">
            Libros de la semana
          </h2>
          <MasLeidos
            libros={semana}
            volver={volver}
            yaTengo={yaTengo}
            formato="carrusel"
          />
        </section>
      )}
      {resto.length > 0 && (
        <section className="flex flex-col gap-[11px]">
          <h2 className="text-[21px] font-bold leading-[26px] text-[#2B2440]">
            Lo más leído en Libbook
          </h2>
          <MasLeidos
            libros={resto}
            volver={volver}
            yaTengo={yaTengo}
            formato="carrusel"
          />
        </section>
      )}
    </>
  );
}
