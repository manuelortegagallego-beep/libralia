import Link from "next/link";
import { Marca, MarcoAcceso, TarjetaAcceso } from "@/components/acceso";
import { CaminosDeAlta } from "@/components/caminos-alta";

// El SEGUNDO paso de la bienvenida (31-12-2026): ¿por dónde empiezas?
//
// POR QUÉ EXISTE, y es un dato, no una intuición (§8, medido el 29-12-2026):
// de 20 cuentas reales, 10 no habían escrito nunca nada, y casi todas tenían
// ya un contacto aceptado. O sea que el alta y la invitación funcionan; lo
// que no llega a pasar es AÑADIR EL PRIMER LIBRO. Esta pantalla es el único
// momento en que se tiene a alguien recién llegado mirando.
//
// LOS TRES CAMINOS LLEVAN A PANTALLAS QUE YA EXISTEN: no se duplica ningún
// flujo, solo se nombran las puertas que hasta hoy había que encontrar.
//
// SE PUEDE SALTAR, y el enlace de saltar se lee igual de bien que los
// caminos: obligar a elegir aquí sería poner una pared justo donde el embudo
// ya se estrecha.
export function PrimerosPasos({
  instagram,
  dictado,
}: {
  instagram: boolean;
  dictado: boolean;
}) {
  return (
    <MarcoAcceso>
      <div className="flex flex-col pb-5 pt-1">
        <Marca />
      </div>

      <TarjetaAcceso
        titulo="¿Por dónde empiezas?"
        subtitulo="Añade tu primer libro. Se tarda menos de lo que parece."
      >
        <div className="flex w-full flex-col gap-[12px]">
          <CaminosDeAlta instagram={instagram} dictado={dictado} />

          <Link
            href="/"
            className="self-center py-1 text-xs font-semibold text-[#6B7280] transition hover:text-[#2B2440]"
          >
            Ahora no, llévame a Libbook
          </Link>
        </div>
      </TarjetaAcceso>
    </MarcoAcceso>
  );
}
