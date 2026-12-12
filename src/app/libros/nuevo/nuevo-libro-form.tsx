'use client'

import { useActionState } from 'react'
import { useSearchParams } from 'next/navigation'
import Link from 'next/link'
import { crearLibro } from '@/lib/libros-actions'
import { NavInterna } from '@/components/nav-interna'

type Genero = { id: number; slug: string; name_es: string }

export function NuevoLibroForm({ generos }: { generos: Genero[] }) {
  const [state, action, pending] = useActionState(crearLibro, undefined)
  const searchParams = useSearchParams()
  const tituloInicial = searchParams.get('titulo') ?? ''
  const isbnInicial = searchParams.get('isbn') ?? ''

  return (
    <main className="mx-auto flex min-h-screen max-w-md flex-col justify-center gap-6 p-6">
      <NavInterna />

      <h1 className="text-2xl font-semibold text-gray-900">Añadir un libro a mano</h1>
      <p className="text-sm text-gray-600">
        ¿Tienes el ISBN? <Link href="/libros/por-isbn" className="underline">Búscalo en el catálogo</Link> primero.
      </p>

      <form action={action} className="flex flex-col gap-4">
        <div className="flex flex-col gap-1">
          <label htmlFor="original_title" className="text-sm font-medium text-gray-700">
            Título
          </label>
          <input
            id="original_title"
            name="original_title"
            type="text"
            required
            maxLength={500}
            defaultValue={tituloInicial}
            className="rounded-md border border-gray-300 px-3 py-2 focus:border-gray-900 focus:outline-none"
          />
        </div>

        <div className="flex flex-col gap-1">
          <label htmlFor="title_es" className="text-sm font-medium text-gray-700">
            Título en español (si es distinto)
          </label>
          <input
            id="title_es"
            name="title_es"
            type="text"
            maxLength={500}
            className="rounded-md border border-gray-300 px-3 py-2 focus:border-gray-900 focus:outline-none"
          />
        </div>

        <div className="flex flex-col gap-1">
          <label htmlFor="autor" className="text-sm font-medium text-gray-700">
            Autor
          </label>
          <input
            id="autor"
            name="autor"
            type="text"
            className="rounded-md border border-gray-300 px-3 py-2 focus:border-gray-900 focus:outline-none"
          />
        </div>

        <div className="flex flex-col gap-1">
          <label htmlFor="isbn" className="text-sm font-medium text-gray-700">
            ISBN (opcional)
          </label>
          <input
            id="isbn"
            name="isbn"
            type="text"
            inputMode="numeric"
            defaultValue={isbnInicial}
            className="rounded-md border border-gray-300 px-3 py-2 focus:border-gray-900 focus:outline-none"
          />
        </div>

        <div className="flex gap-4">
          <div className="flex flex-1 flex-col gap-1">
            <label htmlFor="first_year" className="text-sm font-medium text-gray-700">
              Año
            </label>
            <input
              id="first_year"
              name="first_year"
              type="number"
              className="rounded-md border border-gray-300 px-3 py-2 focus:border-gray-900 focus:outline-none"
            />
          </div>
          <div className="flex flex-1 flex-col gap-1">
            <label htmlFor="original_language" className="text-sm font-medium text-gray-700">
              Idioma original
            </label>
            <input
              id="original_language"
              name="original_language"
              type="text"
              placeholder="es"
              maxLength={3}
              className="rounded-md border border-gray-300 px-3 py-2 focus:border-gray-900 focus:outline-none"
            />
          </div>
        </div>

        {generos.length > 0 && (
          <fieldset className="flex flex-col gap-2">
            <legend className="text-sm font-medium text-gray-700">
              Géneros (opcional)
            </legend>
            <div className="flex flex-wrap gap-x-4 gap-y-2">
              {generos.map((genero) => (
                <label
                  key={genero.id}
                  className="flex items-center gap-2 text-sm text-gray-700"
                >
                  <input type="checkbox" name="generos" value={genero.id} />
                  {genero.name_es}
                </label>
              ))}
            </div>
          </fieldset>
        )}

        <fieldset className="flex flex-col gap-2">
          <legend className="text-sm font-medium text-gray-700">Añadir a mi biblioteca como</legend>
          <label className="flex items-center gap-2 text-sm text-gray-700">
            <input type="radio" name="estado" value="lo_quiero" defaultChecked />
            Lo quiero
          </label>
          <label className="flex items-center gap-2 text-sm text-gray-700">
            <input type="radio" name="estado" value="pendiente" />
            Pendiente (ya lo tengo, no lo he leído)
          </label>
          <label className="flex items-center gap-2 text-sm text-gray-700">
            <input type="radio" name="estado" value="leido" />
            Ya lo he leído
          </label>
        </fieldset>

        {state?.error && (
          <p role="alert" className="text-sm text-red-600">
            {state.error}
          </p>
        )}

        <button
          type="submit"
          disabled={pending}
          className="rounded-md bg-gray-900 px-4 py-2 font-medium text-white disabled:opacity-50"
        >
          {pending ? 'Guardando…' : 'Guardar'}
        </button>
      </form>
    </main>
  )
}
