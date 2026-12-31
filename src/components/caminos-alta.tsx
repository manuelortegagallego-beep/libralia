import Link from "next/link";
import { IconoBuscar, IconoInstagram, IconoMicrofono } from "@/components/iconos";

// LAS TRES PUERTAS PARA AÑADIR UN LIBRO, en un solo sitio (31-12-2026).
//
// POR QUÉ EXISTE: estaban escritas dos veces y distintas —en el segundo paso
// de la bienvenida como tres botones, y en Inicio como dos píldoras sueltas—,
// así que quien acababa de registrarse veía una cosa y, al llegar a Inicio,
// otra. Es el mismo problema que ya tuvo "Me lo apunto" cuando vivía copiado
// en cuatro ficheros (§12): dos copias divergen, siempre.
//
// NO ES UN ESTADO VACÍO NI UN ANUNCIO: es una lista de tareas, así que cada
// fila dice qué hace y a dónde lleva, y las tres llevan a pantallas que YA
// EXISTEN. No se duplica ningún flujo.
//
// La de Instagram solo si la conexión está configurada, y la de contarlo solo
// si hay clave del extractor: una puerta que no puede funcionar es peor que
// no ofrecerla (§4.22).
export function CaminosDeAlta({
  instagram,
  dictado,
}: {
  instagram: boolean;
  dictado: boolean;
}) {
  return (
    <ul className="flex flex-col gap-[9px]">
      <Camino
        href="/buscar"
        icono={<IconoBuscar className="h-[18px] w-[18px]" />}
        titulo="Busca tus libros"
        texto="Encuentra un libro y añádelo a tu biblioteca."
      />
      {instagram && (
        <Camino
          href="/instagram"
          icono={<IconoInstagram className="h-[18px] w-[18px]" />}
          titulo="Importa tus reseñas de Instagram"
          texto="Recupera las publicaciones literarias que ya has compartido."
        />
      )}
      {dictado && (
        <Camino
          href="/buscar#contar"
          icono={<IconoMicrofono className="h-[18px] w-[18px]" />}
          titulo="Cuéntanos qué has leído"
          texto="Escribe o dicta tus lecturas con tus propias palabras."
        />
      )}
    </ul>
  );
}

function Camino({
  href,
  icono,
  titulo,
  texto,
}: {
  href: string;
  icono: React.ReactNode;
  titulo: string;
  texto: string;
}) {
  return (
    <li>
      <Link
        href={href}
        className="flex items-start gap-[11px] rounded-2xl border border-[#F3F4F6] p-[13px] transition hover:bg-[#FAFAFA]"
      >
        <span className="mt-[1px] flex-none text-[#5B3FE0]">{icono}</span>
        <span className="flex min-w-0 flex-col gap-[3px]">
          <span className="text-[13px] font-bold leading-4 text-[#2B2440]">{titulo}</span>
          <span className="text-[11px] leading-[15px] text-[#6B7280]">{texto}</span>
        </span>
      </Link>
    </li>
  );
}
