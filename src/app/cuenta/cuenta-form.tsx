'use client'

import Link from 'next/link'
import { useActionState } from 'react'
import { borrarCuenta } from '@/lib/cuenta-actions'
import { logout } from '@/lib/auth-actions'
import { InstalarApp } from '@/components/instalar-app'
import { AvisosPush } from '@/components/avisos-push'

export function CuentaForm({
  username,
  email,
  instagram,
}: {
  username: string
  email: string
  // El @usuario de Instagram, SOLO cuando se entró por ahí y por tanto el
  // correo es sintético. Quien tenga Instagram vinculado a una cuenta normal
  // sigue viendo su correo, que es con lo que entra.
  instagram?: string | null
}) {
  const [state, action, pending] = useActionState(borrarCuenta, undefined)

  return (
    <div className="flex flex-col gap-8">
      <section className="flex flex-col gap-2">
        <h2 className="text-lg font-medium text-[#2B2440]">Sesión</h2>
        <p className="text-sm text-gray-600">
          {instagram ? (
            <>
              Has iniciado sesión con tu cuenta de Instagram{' '}
              <strong className="font-medium text-[#2B2440]">@{instagram}</strong>.
            </>
          ) : (
            <>
              Has iniciado sesión como{' '}
              <strong className="font-medium text-[#2B2440]">{email}</strong>.
            </>
          )}
        </p>
        <form action={logout}>
          <button
            type="submit"
            className="self-start rounded-full border border-gray-200 px-4 py-2 font-medium text-[#2B2440] hover:bg-gray-50"
          >
            Cerrar sesión
          </button>
        </form>
      </section>

      {/* NO SE LE OFRECE A QUIEN ENTRÓ CON INSTAGRAM, y no es cosmético:
          su correo es inventado, así que una contraseña no le serviría para
          entrar por ningún sitio. Ofrecérsela sería prometer una forma de
          acceso que no existe. */}
      {!instagram && (
      <section className="flex flex-col gap-2 border-t border-gray-100 pt-6">
        <h2 className="text-lg font-medium text-[#2B2440]">Contraseña</h2>
        <p className="text-sm text-gray-600">
          Puedes cambiarla cuando quieras sin salir de la sesión.
        </p>
        <Link
          href="/cuenta/clave"
          className="self-start rounded-full border border-gray-200 px-4 py-2 font-medium text-[#2B2440] hover:bg-gray-50"
        >
          Cambiar mi contraseña
        </Link>
      </section>
      )}

      {/* Entrada permanente: el banner de Inicio se puede descartar, y en
          iPhone no hay botón que valga, así que tiene que haber un sitio fijo
          donde buscarlo. */}
      <InstalarApp modo="ajustes" />

      {/* Debajo de "instalar" a proposito: en iPhone los avisos SOLO llegan
          si antes se ha anadido Libbook a la pantalla de inicio, asi que el
          orden de la pantalla es el orden en que hay que hacer las cosas. */}
      <AvisosPush />

      {/* Debajo de los avisos y antes de exportar: es lo que trae datos a la
          cuenta, no un ajuste de la cuenta. La pantalla explica lo que hace
          antes de pedir nada; aquí solo se entra. */}
      <section className="flex flex-col gap-2 border-t border-gray-100 pt-6">
        <h2 className="text-lg font-medium text-[#2B2440]">Instagram</h2>
        <p className="text-sm text-gray-600">
          Si reseñas libros en Instagram, conecta tu cuenta y Libbook te propondrá
          las fichas a partir de lo que ya escribiste. Tú decides cuáles guardas.
        </p>
        <Link
          href="/instagram"
          className="self-start rounded-full border border-gray-200 px-4 py-2 font-medium text-[#2B2440] hover:bg-gray-50"
        >
          Conectar Instagram
        </Link>
      </section>

      <section className="flex flex-col gap-2 border-t border-gray-100 pt-6">
        <h2 className="text-lg font-medium text-[#2B2440]">Exportar mis datos</h2>
        <p className="text-sm text-gray-600">
          Descarga en un archivo todo lo que hemos guardado de ti: tu perfil, tu
          biblioteca y tus lecturas (valoraciones y reseñas incluidas).
        </p>
        <a
          href="/cuenta/exportar"
          download
          className="self-start rounded-full border border-gray-200 px-4 py-2 font-medium text-[#2B2440] hover:bg-gray-50"
        >
          Descargar mis datos
        </a>
      </section>

      <section className="flex flex-col gap-2 border-t border-gray-100 pt-6">
        <h2 className="text-lg font-medium text-red-700">Borrar mi cuenta</h2>
        <p className="text-sm text-gray-600">
          Se borrará tu perfil, tu biblioteca y todas tus lecturas. Esta acción no
          se puede deshacer.
        </p>

        <form action={action} className="flex flex-col gap-3">
          <div className="flex flex-col gap-1">
            <label htmlFor="confirmacion" className="text-sm font-medium text-gray-700">
              Escribe <strong>{username}</strong> para confirmar
            </label>
            <input
              id="confirmacion"
              name="confirmacion"
              type="text"
              autoComplete="off"
              required
              className="rounded-xl border border-gray-200 bg-[#FAFAFA] px-3 py-2 focus:border-[#5B3FE0] focus:outline-none"
            />
          </div>

          {state?.error && (
            <p role="alert" className="text-sm text-red-600">
              {state.error}
            </p>
          )}

          <button
            type="submit"
            disabled={pending}
            className="self-start rounded-full bg-red-700 px-4 py-2 font-medium text-white transition active:scale-[0.97] hover:bg-red-800 disabled:opacity-50"
          >
            {pending ? 'Borrando…' : 'Borrar mi cuenta definitivamente'}
          </button>
        </form>
      </section>
    </div>
  )
}
