'use client'

import { useActionState } from 'react'
import { actualizarPerfil } from '@/lib/perfil-actions'

type Profile = {
  username: string
  display_name: string
  bio: string | null
  default_visibility: 'private' | 'contacts' | 'public'
  share_activity: boolean
}

export function PerfilForm({ profile }: { profile: Profile }) {
  const [state, action, pending] = useActionState(actualizarPerfil, undefined)

  return (
    <form action={action} className="flex flex-col gap-4">
      <div className="flex flex-col gap-1">
        <label htmlFor="username" className="text-sm font-medium text-gray-700">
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
          className="rounded-xl border border-gray-200 bg-[#FAFAFA] px-3 py-2 focus:border-[#5B3FE0] focus:outline-none"
        />
        <p className="text-xs text-gray-500">
          Minúsculas, números o &quot;_&quot;. Entre 3 y 30 caracteres. Es tu enlace público:
          /perfil/{profile.username}
        </p>
      </div>

      <div className="flex flex-col gap-1">
        <label htmlFor="display_name" className="text-sm font-medium text-gray-700">
          Nombre mostrado
        </label>
        <input
          id="display_name"
          name="display_name"
          type="text"
          maxLength={80}
          defaultValue={profile.display_name}
          className="rounded-xl border border-gray-200 bg-[#FAFAFA] px-3 py-2 focus:border-[#5B3FE0] focus:outline-none"
        />
      </div>

      <div className="flex flex-col gap-1">
        <label htmlFor="bio" className="text-sm font-medium text-gray-700">
          Biografía (opcional)
        </label>
        <textarea
          id="bio"
          name="bio"
          rows={4}
          maxLength={500}
          defaultValue={profile.bio ?? ''}
          className="rounded-xl border border-gray-200 bg-[#FAFAFA] px-3 py-2 focus:border-[#5B3FE0] focus:outline-none"
        />
      </div>

      <div className="flex flex-col gap-1">
        <label htmlFor="default_visibility" className="text-sm font-medium text-gray-700">
          Visibilidad por defecto de los libros nuevos
        </label>
        <select
          id="default_visibility"
          name="default_visibility"
          defaultValue={profile.default_visibility}
          className="rounded-xl border border-gray-200 bg-[#FAFAFA] px-3 py-2 focus:border-[#5B3FE0] focus:outline-none"
        >
          <option value="private">Privada</option>
          <option value="contacts">Solo contactos</option>
          <option value="public">Pública</option>
        </select>
        <p className="text-xs text-gray-500">
          Se aplica a cada libro que añadas a partir de ahora; los que ya tienes
          no cambian.
        </p>
      </div>

      <label className="flex items-center gap-2 text-sm text-gray-700">
        <input
          type="checkbox"
          name="share_activity"
          defaultChecked={profile.share_activity}
          className="accent-[#5B3FE0]"
        />
        Compartir mi actividad en el feed de mis contactos
      </label>
      <p className="-mt-3 text-xs text-gray-500">
        Si lo activas, tus contactos verán en su feed lo que añades y terminas
        de leer (respetando siempre la visibilidad de cada libro y lectura).
      </p>

      {state?.error && (
        <p role="alert" className="text-sm text-red-600">
          {state.error}
        </p>
      )}
      {state?.ok && (
        <p role="status" className="text-sm text-green-700">
          Perfil guardado.
        </p>
      )}

      <button
        type="submit"
        disabled={pending}
        className="self-start rounded-full bg-[#5B3FE0] px-4 py-2 font-medium text-white transition hover:bg-[#4B32C4] disabled:opacity-50"
      >
        {pending ? 'Guardando…' : 'Guardar cambios'}
      </button>
    </form>
  )
}
