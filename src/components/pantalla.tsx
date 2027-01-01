import type { ReactNode } from "react";
import Image from "next/image";
import Link from "next/link";
import { BarraInferior } from "./barra-inferior";
import { CaraPerfil } from "./cara-perfil";
import { LogoLibro } from "./logo-libro";
import { IconoMas } from "./iconos";
import { PieLegal } from "./pagina-legal";
import { fraunces } from "@/lib/fuentes";
import { usuarioActual } from "@/lib/sesion";

export type Tab = { href: string; etiqueta: string; activa: boolean };

// Marco único de todas las pantallas internas: mismo ancho, mismo espaciado
// y misma barra inferior. La cabecera ilustrada solo se usa en las pantallas
// de baja frecuencia (Inicio, Perfil, vacíos): en una lista de libros
// empujaría el contenido fuera de pantalla.
export async function Pantalla({
  titulo,
  subtitulo,
  cabecera = false,
  marca,
  tabs,
  accion,
  children,
}: {
  // Inicio no lleva título: su saludo vive dentro de la tarjeta de
  // bienvenida, así que la fila de título no se pinta.
  titulo?: string;
  subtitulo?: string;
  cabecera?: boolean;
  // Lo que va a la derecha de la cara. Solo Inicio lo usa, para el logo y el
  // nombre: en las demás pantallas la marca ya está en la pestaña del
  // navegador y repetirla en cada lista sería ruido.
  marca?: ReactNode;
  tabs?: Tab[];
  accion?: ReactNode;
  children: ReactNode;
}) {
  // Casi todas las pantallas redirigen a /login antes de llegar aquí, así que
  // en la práctica esto solo cambia la ficha de un libro, que desde el
  // 26-12-2026 se puede abrir sin cuenta: es la página que aterriza quien
  // recibe un enlace compartido (CLAUDE.md §12).
  //
  // A ese visitante no se le pinta la barra inferior: sus cinco pestañas le
  // mandarían a /login, que es una pared, no una navegación. En su lugar ve
  // la marca arriba y, al pie, por dónde entrar.
  //
  // `usuarioActual` está memoizada por petición (src/lib/sesion.ts), y el
  // layout raíz ya la usa para la cara, así que esto NO añade un viaje.
  const haySesion = Boolean(await usuarioActual());

  return (
    <main className={`mx-auto flex min-h-dvh w-full max-w-2xl flex-col gap-[15px] px-[22px] pt-4 ${haySesion ? "pb-[calc(7rem+env(safe-area-inset-bottom))]" : "pb-[calc(2.5rem+env(safe-area-inset-bottom))]"}`}>
      {/* La cara va en todas las pantallas con navegación, porque es la
          única puerta de Perfil (ver cara-perfil.tsx). En Inicio es la
          cabecera de la pantalla y va grande, a la altura del logo; en el
          resto es cromo y va pequeña, para no comerse 44 px de alto en cada
          lista. */}
      <header className="flex items-center justify-between gap-3">
        {haySesion ? <CaraPerfil tamano={marca ? "medio" : "pequeno"} /> : <MarcaLibbook />}
        {marca}
      </header>

      {cabecera && <CabeceraIlustrada />}

      {titulo && (
        <div className="flex items-center gap-2">
          <div className="flex min-w-0 flex-1 flex-col gap-[5px]">
            <h1 className="text-[31px] font-bold leading-[39px] tracking-[-0.8px] text-[#2B2440]">
              {titulo}
            </h1>
            {subtitulo && (
              <p className="text-[13px] leading-4 text-[#6B7280]">{subtitulo}</p>
            )}
          </div>
          {accion}
        </div>
      )}

      {tabs && <Tabs tabs={tabs} />}

      {children}

      {/* Los enlaces legales van al pie de todas las pantallas internas, que
          es donde se buscan, y no en un menú: no hay menú (§12). Van después
          del contenido y antes de la barra, con margen propio para que no se
          peguen a la última tarjeta de una lista. */}
      {!haySesion && <PieSinSesion />}

      <PieLegal className="mt-2" />

      {haySesion && <BarraInferior />}
    </main>
  );
}

// Las dos piezas de abajo se exportan porque hay dos pantallas con marco
// propio que también se abren sin cuenta: la ficha de un libro (desde el
// 26-12-2026) y el perfil de alguien (desde el 31-12-2026, cuando un perfil
// público pasó a leerse sin sesión). Escribirlas otra vez allí sería el error
// que ya se pagó con el `<dialog>` de compartir, del que había dos copias y
// solo una llevaba el `m-auto` que lo centra (§12).

// La marca, arriba a la izquierda, en lugar de la cara: sin sesión no hay
// cara que enseñar, y un círculo vacío que no lleva a ninguna parte sería
// peor que nada. De paso dice dónde ha aterrizado quien abre el enlace.
export function MarcaLibbook() {
  return (
    <Link href="/" className="flex items-center gap-[7px] transition hover:opacity-70">
      <LogoLibro tam={30} />
      <span
        className={`${fraunces.className} text-[19px] font-semibold leading-[24px] text-[#2B2440]`}
      >
        Libbook
      </span>
    </Link>
  );
}

// Por dónde entrar, al pie de una pantalla abierta sin cuenta. Va DESPUÉS del
// contenido a propósito: quien llega por un enlace viene a ver un libro, no a
// registrarse, y pedírselo antes de enseñárselo es el modo más rápido de que
// cierre la pestaña.
export function PieSinSesion() {
  return (
    <section className="mt-2 flex flex-col items-center gap-[10px] rounded-[20px] border border-[#F3D9BE] bg-[#FDEFE2] px-[18px] py-[17px] text-center">
      <p className="text-[14px] font-bold leading-[18px] tracking-[-0.2px] text-[#2B2440]">
        Guarda lo que lees en Libbook
      </p>
      <p className="max-w-[280px] text-[12.5px] leading-[17px] text-[#6B5B4A]">
        Tu biblioteca, tus lecturas y lo que leen tus amigos. Tú decides qué compartes.
      </p>
      <Link
        href="/registro"
        className="inline-flex items-center justify-center rounded-full bg-[#5B3FE0] px-[18px] py-[10px] text-xs font-semibold leading-[15px] text-white transition active:scale-[0.97] hover:bg-[#4B32C4]"
      >
        Crear cuenta
      </Link>
      <Link href="/login" className="text-[11px] font-semibold leading-[14px] text-[#5B3FE0]">
        Ya tengo cuenta
      </Link>
    </section>
  );
}

function CabeceraIlustrada() {
  return (
    <div className="-mx-[22px] -mt-4 flex justify-center bg-gradient-to-b from-[#FDEFE2] to-[#FAE0C7] px-[22px] pb-5 pt-8">
      <Image
        src="/img/ilustracion-home.webp"
        alt=""
        width={800}
        height={600}
        priority
        className="w-full max-w-[13rem]"
      />
    </div>
  );
}

// Una pantalla sin contenido no se deja en blanco: la ilustración ocupa el
// hueco, el titular dice qué va a haber aquí y el texto qué hacer para
// llenarlo.
export function EstadoVacio({
  titulo,
  texto,
  accion,
}: {
  titulo?: string;
  texto: ReactNode;
  accion?: ReactNode;
}) {
  return (
    <div className="flex flex-col items-center gap-3 py-8 text-center">
      <Image
        src="/img/ilustracion-home.webp"
        alt=""
        width={800}
        height={600}
        className="w-full max-w-[13rem]"
      />
      {titulo && (
        <p className="text-[17px] font-bold leading-[22px] text-[#2B2440]">{titulo}</p>
      )}
      <p className="max-w-[260px] text-xs leading-4 text-[#6B7280]">{texto}</p>
      {accion && <div className="pt-1">{accion}</div>}
    </div>
  );
}

// Botón morado en píldora: la acción principal de los estados vacíos.
export function BotonPrincipal({
  href,
  children,
  icono = false,
}: {
  href: string;
  children: ReactNode;
  icono?: boolean;
}) {
  return (
    <Link
      href={href}
      className="inline-flex items-center justify-center gap-[5px] rounded-full bg-[#5B3FE0] px-4 py-[10px] text-xs font-semibold leading-[15px] text-white transition active:scale-[0.97] hover:bg-[#4B32C4]"
    >
      {icono && <IconoMas />}
      {children}
    </Link>
  );
}

// Exportado porque el perfil público no usa `Pantalla` (lleva su propio
// marco) y necesita las mismas pestañas.
export function Tabs({ tabs }: { tabs: Tab[] }) {
  return (
    <div className="-mx-[22px] flex gap-[7px] overflow-x-auto overscroll-x-contain px-[22px] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
      {tabs.map((tab) => (
        <Link
          key={tab.href}
          href={tab.href}
          aria-current={tab.activa ? "page" : undefined}
          className={`flex-none rounded-full px-3 py-2 text-xs font-semibold leading-[15px] transition ${
            tab.activa
              ? "bg-[#EDE7FB] text-[#5B3FE0]"
              : "border border-[#F3F4F6] text-[#6B7280] hover:bg-gray-50"
          }`}
        >
          {tab.etiqueta}
        </Link>
      ))}
    </div>
  );
}

// Las tres pantallas de Perfil son rutas distintas que comparten pestañas,
// en vez de una sola página con estado: así cada una sigue siendo enlazable.
// Contactos salió de aquí el 15-12-2026: tiene cuatro secciones propias y dos
// filas de pestañas no caben en 390 px. Se llega desde el contador
// "Contactos" de Mi perfil y desde Actividad.
export function tabsPerfil(actual: "perfil" | "cuenta" | "estadisticas"): Tab[] {
  return [
    { href: "/perfil", etiqueta: "Mi perfil", activa: actual === "perfil" },
    { href: "/cuenta", etiqueta: "Mi cuenta", activa: actual === "cuenta" },
    { href: "/estadisticas", etiqueta: "Estadísticas", activa: actual === "estadisticas" },
  ];
}
