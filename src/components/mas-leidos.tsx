import {
  AccionesTarjeta,
  Carrusel,
  PieTarjeta,
  RejillaLibros,
  TarjetaLibro,
} from "@/components/tarjeta-libro";
import { cuantosLoLeyeron, type LibroContado } from "@/lib/recuentos";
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
          workId={libro.workId}
          href={rutaDeObra({ id: libro.workId, slug: libro.slug })}
          portada={libro.portada}
          titulo={libro.titulo}
          autor={libro.autor}
          pie={<PieTarjeta>{cuantosLoLeyeron(libro.lecturas)}</PieTarjeta>}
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
