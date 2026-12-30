"use client";

import { useActionState, useState, type ReactNode } from "react";
import Link from "next/link";
import type { LibroState } from "@/lib/libros-actions";
import { SelectorEstrellas } from "@/components/selector-estrellas";
import { ToggleVisibilidad } from "@/components/toggle-visibilidad";
import { type Visibilidad } from "@/lib/visibilidad";
import { PortadaLibro } from "@/components/fila-libro";

const ETIQUETA = "text-[13px] font-bold leading-4 text-[#2B2440]";

// Los mismos tres de la biblioteca. "Leído" primero porque es a lo que se
// viene: el botón que trae aquí se llama "Lo he leído".
type Estado = "leido" | "pendiente" | "lo_quiero";
const ESTADOS: { valor: Estado; etiqueta: string }[] = [
  { valor: "leido", etiqueta: "Leído" },
  { valor: "pendiente", etiqueta: "Pendiente" },
  { valor: "lo_quiero", etiqueta: "Lo quiero" },
];
const CAMPO =
  "w-full rounded-xl border border-[#F3F4F6] bg-[#FAFAFA] px-[10px] py-[9px] text-xs leading-[15px] text-[#555064] placeholder:text-[#9CA3AF] focus:border-[#C9BDEB] focus:outline-none";

export function LeidoForm({
  action,
  titulo,
  portada,
  autor,
  maxVisibilidad,
  hoy,
  avisarFuente,
  avisarEvento,
  volver,
  conFechaPorDefecto = false,
  esRelectura = false,
  relecturaDesde = null,
  compacto = false,
  camposOcultos,
  alCancelar,
  estadoInicial = "leido",
  fechaInicial = null,
  // Prellenado desde una resena de Instagram (29-12-2026). Son propuestas de
  // un modelo, asi que llegan como valor INICIAL de un campo editable y
  // nunca como dato guardado: §6 dice que un LLM no es fuente de datos
  // bibliograficos, y aqui quien decide sigue siendo quien lo lee.
  valoracionInicial = 0,
  resenaInicial = "",
}: {
  // La acción ya viene atada a su obra. Se recibe de fuera porque este mismo
  // formulario lo usan dos sitios: la pantalla /libros/[id]/leido, donde el
  // libro ya existe, y la lista de /buscar, donde puede haber que crearlo
  // antes a partir de un resultado del catálogo (18-12-2026).
  action: (prev: LibroState, formData: FormData) => Promise<LibroState>;
  titulo: string;
  // Desde la búsqueda se llega aquí sin haber visto el libro: la portada y
  // el autor son lo que confirma que es el que se quería.
  portada: string | null;
  autor: string | null;
  maxVisibilidad: Visibilidad;
  // La fecha de hoy la calcula el servidor: un `new Date()` dentro del
  // componente es un valor inestable y Next avisa al prerenderizar.
  hoy: string;
  // De qué evento de Actividad viene, cuando se ha llegado por "También lo
  // leí". Sirve para avisar a quien lo publicó; que ese evento estuviera de
  // verdad en tu feed lo comprueba la base, no esto.
  avisarFuente?: string;
  avisarEvento?: string;
  // Ruta a la que volver al guardar o cancelar, ya validada en el servidor.
  volver: string;
  // Desde "Lo he terminado" (Inicio) la fecha viene marcada y puesta a hoy:
  // ahí lo acabas de terminar, así que la fecha se sabe. Desde los demás
  // sitios se sigue guardando sin fecha salvo que se diga lo contrario.
  conFechaPorDefecto?: boolean;
  // Una fecha propuesta, cuando se llega desde una ficha en la que la persona
  // dijo el año ("lo leí en el 2024"). NO se guarda a escondidas: llega con
  // el interruptor encendido y el día A LA VISTA, porque el día es inventado
  // —un año no es una fecha (§5.7)— y tiene que poder corregirse o quitarse.
  fechaInicial?: string | null;
  // Este libro ya tiene una lectura terminada, así que lo que se guarde aquí
  // será una lectura MÁS, no una corrección de la anterior. Hay que decirlo:
  // el formulario es el mismo y no se distinguía de marcar el libro por
  // primera vez.
  esRelectura?: boolean;
  // Cuándo terminó la anterior, ya en texto. Null si se guardó sin fecha.
  relecturaDesde?: string | null;
  // Desplegado dentro de una lista: la fila de arriba ya pinta la portada,
  // el título y el autor, así que la cabecera sobra y el título no puede ser
  // un <h1> (habría uno por resultado).
  compacto?: boolean;
  // Lo que hace falta para crear la obra antes de guardar, cuando el libro
  // viene del catálogo externo y todavía no está en nuestra base.
  camposOcultos?: ReactNode;
  // Cerrar sin navegar, cuando el formulario está desplegado en una lista.
  alCancelar?: () => void;
  // De qué estado parte. "Leído" salvo que la búsqueda viniera con destino
  // (`/buscar?estado=pendiente`), que es lo que eligió el usuario antes.
  estadoInicial?: Estado;
  valoracionInicial?: number;
  resenaInicial?: string;
}) {
  const [state, formAction, pending] = useActionState(action, undefined);
  // Un libro se guarda SIN fecha de fin: mucha gente no se acuerda de cuándo
  // lo terminó y obligarles a poner una fecha falsa ensucia las estadísticas.
  // Quien la sepa, la añade con este interruptor.
  const [conFecha, setConFecha] = useState(conFechaPorDefecto);
  // Se llega aquí por "Lo he leído", así que ese es el estado de partida;
  // pero desde la estantería de otro a veces lo que quieres es apuntarlo
  // como pendiente, y obligar a guardar y volver a cambiarlo era absurdo.
  const [estado, setEstado] = useState<Estado>(estadoInicial);
  const esLeido = estado === "leido";

  return (
    <form action={formAction} className="flex flex-col gap-[13px]">
      {compacto ? (
        <p className="text-[13px] font-bold leading-4 text-[#2B2440]">
          {!esLeido
            ? "Guardar en tu biblioteca"
            : esRelectura
              ? "Añadir una relectura"
              : "Marcar como leído"}
        </p>
      ) : (
        <div className="flex items-center gap-3">
          <PortadaLibro url={portada} />
          <div className="flex min-w-0 flex-1 flex-col gap-[5px]">
            <p className="text-[13px] leading-4 text-[#6B7280]">
              {!esLeido
                ? "Guardar en tu biblioteca"
                : esRelectura
                  ? "Añadir una relectura"
                  : "Marcar como leído"}
            </p>
            <h1 className="text-[21px] font-bold leading-[26px] text-[#2B2440]">{titulo}</h1>
            <p className="truncate text-[11px] leading-[13px] text-[#6B7280]">
              {autor || "Autor desconocido"}
            </p>
          </div>
        </div>
      )}

      {esLeido && esRelectura && (
        <p className="rounded-xl bg-[#F6F0FF] px-[11px] py-[9px] text-[11px] leading-[15px] text-[#554369]">
          Ya habías leído este libro
          {relecturaDesde ? ` y lo terminaste el ${relecturaDesde}` : ""}. Esto se
          guardará como una lectura nueva: la anterior se queda como está, con su
          valoración y su reseña.
        </p>
      )}

      {camposOcultos}
      <input type="hidden" name="volver" value={volver} />
      {avisarFuente && avisarEvento && (
        <>
          <input type="hidden" name="avisar_fuente" value={avisarFuente} />
          <input type="hidden" name="avisar_evento" value={avisarEvento} />
        </>
      )}

      <fieldset className="flex flex-col gap-[7px]">
        <legend className={ETIQUETA}>En tu biblioteca</legend>
        <div className="flex flex-wrap gap-[6px]">
          {ESTADOS.map((e) => (
            <label
              key={e.valor}
              className={`cursor-pointer rounded-full border px-[11px] py-[6px] text-[11px] font-semibold leading-[14px] transition ${
                estado === e.valor
                  ? "border-[#DAD2F8] bg-[#EDE7FB] text-[#5B3FE0]"
                  : "border-[#F3F4F6] text-[#6B7280] hover:bg-[#FAFAFA]"
              }`}
            >
              <input
                type="radio"
                name="estado"
                value={e.valor}
                checked={estado === e.valor}
                onChange={() => setEstado(e.valor)}
                className="sr-only"
              />
              {e.etiqueta}
            </label>
          ))}
        </div>
      </fieldset>

      {/* Valoración, reseña, nota y fecha son de una LECTURA: no existen
          para un libro que aún no has leído. La base tampoco los admitiría
          (reading_sessions_check1 solo deja valorar lo terminado). */}
      {!esLeido && (
        <p className="text-[11px] leading-[14px] text-[#6B7280]">
          Se guardará en tu biblioteca. Podrás valorarlo y reseñarlo cuando lo
          termines.
        </p>
      )}

      {esLeido && (
      <>
      <div className="flex flex-col gap-[7px]">
        <label className="flex items-center gap-2 text-[13px] leading-4 text-[#555064]">
          <input
            type="checkbox"
            checked={conFecha}
            onChange={(e) => setConFecha(e.target.checked)}
            className="accent-[#5B3FE0]"
          />
          Sé cuándo lo terminé
        </label>
        {conFecha ? (
          <div className="flex flex-col gap-[5px]">
            <label htmlFor="finished_on" className={ETIQUETA}>
              Fecha de fin
            </label>
            <input
              id="finished_on"
              name="finished_on"
              type="date"
              max={hoy}
              defaultValue={fechaInicial ?? hoy}
              className={CAMPO}
            />
          </div>
        ) : (
          <p className="text-[11px] leading-[14px] text-[#6B7280]">
            Se guardará sin fecha. Puedes añadirla luego desde la ficha.
          </p>
        )}
      </div>

      <fieldset className="flex flex-col gap-[5px]">
        <legend className="text-[15px] font-bold leading-[19px] text-[#2B2440]">
          Tu valoración
        </legend>
        <SelectorEstrellas name="rating" valorInicial={valoracionInicial} />
      </fieldset>

      <div className="flex flex-col gap-[5px]">
        <label htmlFor="review" className={ETIQUETA}>
          Reseña
        </label>
        <textarea
          id="review"
          name="review"
          rows={5}
          maxLength={10000}
          placeholder="Qué te ha parecido (opcional)"
          className={CAMPO}
          defaultValue={resenaInicial}
        />
        <label className="flex items-center gap-2 text-[11px] text-[#6B7280]">
          <input type="checkbox" name="contains_spoilers" />
          Contiene spoilers
        </label>
      </div>

      <div className="flex flex-col gap-[5px]">
        <label htmlFor="personal_note" className={ETIQUETA}>
          Nota personal
        </label>
        <textarea
          id="personal_note"
          name="personal_note"
          rows={3}
          maxLength={2000}
          placeholder="Solo para ti (opcional)"
          className={CAMPO}
        />
        <p className="text-[11px] leading-[14px] text-[#6B7280]">
          Nunca se enseña a nadie más, pase lo que pase con la visibilidad de la
          lectura.
        </p>
      </div>

      <fieldset className="flex flex-col gap-[5px]">
        <legend className={ETIQUETA}>Quién ve esta lectura</legend>
        <ToggleVisibilidad
          name="visibility"
          valor={maxVisibilidad}
          maximo={maxVisibilidad}
        />
        <p className="text-[11px] leading-[14px] text-[#6B7280]">
          Nunca puede ser más pública que la visibilidad del libro.
        </p>
      </fieldset>
      </>
      )}

      {state?.error && (
        <p role="alert" className="text-[11px] leading-[14px] text-red-600">
          {state.error}
        </p>
      )}

      <div className="flex items-center gap-3">
        <button
          type="submit"
          disabled={pending}
          className="flex-1 rounded-full bg-[#5B3FE0] px-3 py-[10px] text-[13px] font-semibold leading-4 text-white transition active:scale-[0.97] hover:bg-[#4B32C4] disabled:opacity-50"
        >
          {pending
            ? "Guardando…"
            : !esLeido
              ? "Guardar en mi biblioteca"
              : esRelectura
                ? "Guardar relectura"
                : "Guardar lectura"}
        </button>
        {/* Cancelar devuelve al mismo sitio que guardar: si te ha traído
            Actividad, salir por la ficha del libro te deja perdido. En una
            lista no hay a dónde ir: se cierra y ya. */}
        {alCancelar ? (
          <button
            type="button"
            onClick={alCancelar}
            className="rounded-full border border-[#DAD2F8] px-4 py-[10px] text-xs font-semibold text-[#5B3FE0] transition active:scale-[0.97] hover:bg-[#EDE7FB]"
          >
            Cancelar
          </button>
        ) : (
          <Link
            href={volver}
            className="rounded-full border border-[#DAD2F8] px-4 py-[10px] text-xs font-semibold text-[#5B3FE0] transition active:scale-[0.97] hover:bg-[#EDE7FB]"
          >
            Cancelar
          </Link>
        )}
      </div>
    </form>
  );
}
