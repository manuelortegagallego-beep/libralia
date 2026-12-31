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
  share_activity: boolean
  discoverable: boolean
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

      <div className="flex flex-col gap-[5px]">
        <label className="flex items-center gap-2 text-xs text-[#555064]">
          <input
            type="checkbox"
            name="share_activity"
            defaultChecked={profile.share_activity}
            className="accent-[#5B3FE0]"
          />
          Compartir mi actividad en el feed de mis contactos
        </label>
        <p className={AYUDA}>
          Si lo activas, tus contactos verán en su feed lo que añades y terminas
          de leer (respetando siempre la visibilidad de cada libro y lectura).
        </p>
      </div>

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
          tu @usuario exacto podrá seguir encontrándote, y tus libros se
          comparten solo con quien tú decidas.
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
