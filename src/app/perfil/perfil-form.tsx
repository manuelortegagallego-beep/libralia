'use client'

import { useActionState } from 'react'
import { actualizarPerfil } from '@/lib/perfil-actions'
import { ToggleVisibilidad } from '@/components/toggle-visibilidad'

type Profile = {
  username: string
  display_name: string
  bio: string | null
  default_visibility: 'private' | 'contacts' | 'public'
  share_activity: boolean
}

const ETIQUETA = 'text-[13px] font-bold leading-4 text-[#2B2440]'
const CAMPO =
  'w-full rounded-xl border border-[#F3F4F6] bg-[#FAFAFA] px-[10px] py-[9px] text-xs leading-[15px] text-[#555064] placeholder:text-[#9CA3AF] focus:border-[#C9BDEB] focus:outline-none'
const AYUDA = 'text-[11px] leading-[14px] text-[#6B7280]'

export function PerfilForm({ profile }: { profile: Profile }) {
  const [state, action, pending] = useActionState(actualizarPerfil, undefined)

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
          pattern="[a-z0-9_]{3,30}"
          title="Minúsculas, números o guion bajo (3 a 30 caracteres)"
          defaultValue={profile.username}
          required
          className={CAMPO}
        />
        <p className={AYUDA}>
          Minúsculas, números o &quot;_&quot;. Entre 3 y 30 caracteres. Es tu enlace público:
          /perfil/{profile.username}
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
        className="w-full rounded-full bg-[#5B3FE0] px-3 py-[10px] text-[13px] font-semibold leading-4 text-white transition hover:bg-[#4B32C4] disabled:opacity-50"
      >
        {pending ? 'Guardando…' : 'Guardar cambios'}
      </button>
    </form>
  )
}
