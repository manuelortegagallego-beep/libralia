'use client'

import { useActionState, useState } from 'react'
import { actualizarPerfil } from '@/lib/perfil-actions'
import { ToggleVisibilidad } from '@/components/toggle-visibilidad'
import { AYUDA_USUARIO, normalizarUsuario } from '@/lib/usuario'

type Profile = {
  username: string
  display_name: string
  bio: string | null
  default_visibility: 'private' | 'contacts' | 'public'
  profile_visibility: 'private' | 'contacts' | 'public'
  share_activity: boolean
  discoverable: boolean
  indexable: boolean
}

const ETIQUETA = 'text-[13px] font-bold leading-4 text-[#2B2440]'
const CAMPO =
  'w-full rounded-xl border border-[#F3F4F6] bg-[#FAFAFA] px-[10px] py-[9px] text-xs leading-[15px] text-[#555064] placeholder:text-[#9CA3AF] focus:border-[#C9BDEB] focus:outline-none'
const AYUDA = 'text-[11px] leading-[14px] text-[#6B7280]'

export function PerfilForm({ profile }: { profile: Profile }) {
  const [state, action, pending] = useActionState(actualizarPerfil, undefined)
  // Controlado para poder pasar a minúsculas según se teclea, como en el
  // registro: escribir en mayúsculas no es un error que haya que avisar.
  const [usuario, setUsuario] = useState(profile.username)
  // El tipo de perfil va controlado porque dos textos de ayuda y el
  // interruptor de buscadores dependen de él: con el perfil privado, salir en
  // Google no es posible, y un interruptor que no hace nada engaña.
  const [tipo, setTipo] = useState<'public' | 'contacts'>(
    profile.profile_visibility === 'public' ? 'public' : 'contacts'
  )

  return (
    <form action={action} className="flex flex-col gap-[13px]">
      <div className="flex flex-col gap-[5px]">
        <label htmlFor="username" className={ETIQUETA}>
          Nombre de usuario
        </label>
        <input
          id="username"
          name="username"
          type="text"
          autoComplete="username"
          minLength={3}
          maxLength={30}
          value={usuario}
          onChange={(e) => setUsuario(normalizarUsuario(e.target.value))}
          required
          className={CAMPO}
        />
        <p className={AYUDA}>
          {AYUDA_USUARIO} Es tu enlace público: /perfil/{usuario || profile.username}
        </p>
      </div>

      <div className="flex flex-col gap-[5px]">
        <label htmlFor="display_name" className={ETIQUETA}>
          Nombre mostrado
        </label>
        <input
          id="display_name"
          name="display_name"
          type="text"
          maxLength={80}
          defaultValue={profile.display_name}
          className={CAMPO}
        />
      </div>

      <div className="flex flex-col gap-[5px]">
        <label htmlFor="bio" className={ETIQUETA}>
          Biografía
        </label>
        <textarea
          id="bio"
          name="bio"
          rows={4}
          maxLength={500}
          defaultValue={profile.bio ?? ''}
          placeholder="Cómo lees (opcional)"
          className={CAMPO}
        />
      </div>

      <fieldset className="flex flex-col gap-[5px]">
        <legend className={ETIQUETA}>Quién ve tus libros nuevos</legend>
        <ToggleVisibilidad
          name="default_visibility"
          valor={profile.default_visibility}
        />
        <p className={AYUDA}>
          Se aplica a cada libro y lista que añadas a partir de ahora; los que
          ya tienes no cambian.
        </p>
      </fieldset>

      {/* PRIVACIDAD DE TU CUENTA (31-12-2026): los tres interruptores reales,
          juntos. Antes estaban sueltos entre los campos del perfil y el tipo
          de perfil NO SE PODÍA CAMBIAR desde la app — nacía en "contacts" y
          ahí se quedaba—, así que al abrir Libbook hacía falta una puerta de
          vuelta o la apertura no tendría marcha atrás.

          NO HAY INTERRUPTOR DE "MANTENER MIS NOTAS PRIVADAS", y es deliberado:
          ya lo están siempre y no se puede desactivar (§3). Un interruptor que
          no se puede apagar es mentira, así que va en texto fijo. */}
      <section className="flex flex-col gap-[13px] rounded-2xl border border-[#F3F4F6] p-[13px]">
        <h2 className="text-[13px] font-bold leading-4 text-[#2B2440]">
          Privacidad de tu cuenta
        </h2>

        <fieldset className="flex flex-col gap-[7px]">
          <legend className={ETIQUETA}>Tipo de perfil</legend>
          <div className="flex gap-2">
            {(
              [
                ['public', 'Público', 'Cualquiera puede verte y seguirte.'],
                ['contacts', 'Privado', 'Tienes que aceptar a cada seguidor.'],
              ] as const
            ).map(([valor, etiqueta]) => (
              <label
                key={valor}
                className={`flex cursor-pointer items-center gap-2 rounded-full border px-[11px] py-[6px] text-[11px] font-semibold leading-[14px] ${
                  tipo === valor
                    ? 'border-[#DAD2F8] bg-[#EDE7FB] text-[#5B3FE0]'
                    : 'border-[#F3F4F6] text-[#6B7280]'
                }`}
              >
                <input
                  type="radio"
                  name="profile_visibility"
                  value={valor}
                  checked={tipo === valor}
                  onChange={() => setTipo(valor)}
                  className="sr-only"
                />
                {etiqueta}
              </label>
            ))}
          </div>
          <p className={AYUDA}>
            {tipo === 'public'
              ? 'Tu perfil se puede ver sin tener cuenta, y quien quiera seguirte empieza a hacerlo al momento. Lo que comparten tus libros y tus lecturas lo sigue decidiendo la visibilidad de cada uno.'
              : 'Tu perfil solo lo ven tus seguidores, y cada persona que quiera seguirte tiene que esperar a que la aceptes. Quien ya te sigue se queda.'}
          </p>
        </fieldset>

        <div className="flex flex-col gap-[5px]">
          <label className="flex items-center gap-2 text-xs text-[#555064]">
            <input
              type="checkbox"
              name="discoverable"
              defaultChecked={profile.discoverable}
              className="accent-[#5B3FE0]"
            />
            Que otros lectores puedan encontrarme al buscar
          </label>
          <p className={AYUDA}>
            Si lo desactivas no saldrás en la búsqueda de personas. Quien conozca
            tu @usuario exacto podrá seguir encontrándote.
          </p>
        </div>

        <div className="flex flex-col gap-[5px]">
          <label className="flex items-center gap-2 text-xs text-[#555064]">
            <input
              type="checkbox"
              name="indexable"
              defaultChecked={profile.indexable}
              disabled={tipo !== 'public'}
              className="accent-[#5B3FE0] disabled:opacity-40"
            />
            Que mi perfil pueda salir en buscadores
          </label>
          <p className={AYUDA}>
            {tipo === 'public'
              ? 'Google y los demás buscadores podrán enseñar tu perfil. Si lo desactivas, se les pide que no lo hagan.'
              : 'Con el perfil privado no sale en buscadores en ningún caso: no se puede leer sin haber iniciado sesión.'}
          </p>
        </div>

        <p className={AYUDA}>
          Tus notas personales no se publican nunca, con ningún ajuste.
        </p>
      </section>

      <div className="flex flex-col gap-[5px]">
        <label className="flex items-center gap-2 text-xs text-[#555064]">
          <input
            type="checkbox"
            name="share_activity"
            defaultChecked={profile.share_activity}
            className="accent-[#5B3FE0]"
          />
          Compartir mi actividad con quien me sigue
        </label>
        <p className={AYUDA}>
          Si lo activas, quien te sigue verá en su Actividad lo que añades y
          terminas de leer (respetando siempre la visibilidad de cada libro y
          lectura).
        </p>
      </div>

      {state?.error && (
        <p role="alert" className="text-[11px] leading-[14px] text-red-600">
          {state.error}
        </p>
      )}
      {state?.ok && (
        <p role="status" className="text-[11px] leading-[14px] text-[#5B3FE0]">
          Perfil guardado.
        </p>
      )}

      <button
        type="submit"
        disabled={pending}
        className="w-full rounded-full bg-[#5B3FE0] px-3 py-[10px] text-[13px] font-semibold leading-4 text-white transition active:scale-[0.97] hover:bg-[#4B32C4] disabled:opacity-50"
      >
        {pending ? 'Guardando…' : 'Guardar cambios'}
      </button>
    </form>
  )
}
