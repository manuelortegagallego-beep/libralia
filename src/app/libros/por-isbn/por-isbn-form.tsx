'use client'

import { useActionState, useRef } from 'react'
import Link from 'next/link'
import { buscarPorIsbn, crearLibroDesdeCatalogo } from '@/lib/isbn-actions'
import type { LibroCatalogo } from '@/lib/catalogo'
import { EscanerIsbn } from './escaner-isbn'

type Genero = { id: number; slug: string; name_es: string }

export function PorIsbnForm({ generos }: { generos: Genero[] }) {
  const [state, action, pending] = useActionState(buscarPorIsbn, undefined)
  const inputRef = useRef<HTMLInputElement>(null)

  if (state && 'existente' in state) {
    return (
      <div className="flex flex-col gap-4">
        <p className="text-gray-700">Ese libro ya está en nuestro catálogo.</p>
        <Link
          href={`/libros/${state.existente.workId}`}
          className="rounded-full bg-[#5B3FE0] px-4 py-2 text-center font-medium text-white transition hover:bg-[#4B32C4]"
        >
          Ver la ficha
        </Link>
      </div>
    )
  }

  if (state && 'catalogo' in state) {
    return <ConfirmarForm libro={state.catalogo} generos={generos} />
  }

  if (state && 'sinResultado' in state) {
    return (
      <div className="flex flex-col gap-4">
        <p className="text-gray-700">
          No hemos encontrado el ISBN {state.sinResultado.isbn13} en ningún catálogo.
        </p>
        <Link
          href={`/libros/nuevo?isbn=${state.sinResultado.isbn13}`}
          className="rounded-full bg-[#5B3FE0] px-4 py-2 text-center font-medium text-white transition hover:bg-[#4B32C4]"
        >
          Añadirlo a mano
        </Link>
      </div>
    )
  }

  return (
    <form action={action} className="flex flex-col gap-4">
      <div className="flex flex-col gap-1">
        <label htmlFor="isbn" className="text-sm font-medium text-gray-700">
          ISBN
        </label>
        <input
          ref={inputRef}
          id="isbn"
          name="isbn"
          type="text"
          inputMode="numeric"
          placeholder="978…"
          required
          className="rounded-md border border-gray-300 px-3 py-2 focus:border-gray-900 focus:outline-none"
        />
      </div>

      <EscanerIsbn
        onDetected={(isbn) => {
          if (inputRef.current) inputRef.current.value = isbn
        }}
      />

      {state && 'error' in state && (
        <p role="alert" className="text-sm text-red-600">
          {state.error}
        </p>
      )}

      <button
        type="submit"
        disabled={pending}
        className="rounded-full bg-[#5B3FE0] px-4 py-2 font-medium text-white transition hover:bg-[#4B32C4] disabled:opacity-50"
      >
        {pending ? 'Buscando…' : 'Buscar'}
      </button>
    </form>
  )
}

function ConfirmarForm({ libro, generos }: { libro: LibroCatalogo; generos: Genero[] }) {
  const [state, action, pending] = useActionState(crearLibroDesdeCatalogo, undefined)

  return (
    <form action={action} className="flex flex-col gap-4">
      <p className="text-sm text-gray-600">
        Lo hemos encontrado. Revisa los datos antes de guardarlo.
      </p>

      {libro.coverUrl && (
        // eslint-disable-next-line @next/next/no-img-element -- portada externa, no descargada: ver CLAUDE.md §6.
        <img
          src={libro.coverUrl}
          alt=""
          className="h-48 w-32 self-start rounded-md object-cover"
        />
      )}

      <input type="hidden" name="isbn13" value={libro.isbn13 ?? ''} />
      <input type="hidden" name="provider" value={libro.provider} />
      <input type="hidden" name="external_id" value={libro.externalId} />
      <input type="hidden" name="cover_url" value={libro.coverUrl ?? ''} />

      <div className="flex flex-col gap-1">
        <label htmlFor="title" className="text-sm font-medium text-gray-700">
          Título
        </label>
        <input
          id="title"
          name="title"
          type="text"
          required
          maxLength={500}
          defaultValue={libro.title}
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
        <label htmlFor="autores" className="text-sm font-medium text-gray-700">
          Autores (separados por coma)
        </label>
        <input
          id="autores"
          name="autores"
          type="text"
          defaultValue={libro.authors.join(', ')}
          className="rounded-md border border-gray-300 px-3 py-2 focus:border-gray-900 focus:outline-none"
        />
      </div>

      <div className="flex gap-4">
        <div className="flex flex-1 flex-col gap-1">
          <label htmlFor="year" className="text-sm font-medium text-gray-700">
            Año
          </label>
          <input
            id="year"
            name="year"
            type="number"
            defaultValue={libro.year ?? ''}
            className="rounded-md border border-gray-300 px-3 py-2 focus:border-gray-900 focus:outline-none"
          />
        </div>
        <div className="flex flex-1 flex-col gap-1">
          <label htmlFor="language" className="text-sm font-medium text-gray-700">
            Idioma
          </label>
          <input
            id="language"
            name="language"
            type="text"
            placeholder="es"
            maxLength={3}
            defaultValue={libro.language ?? ''}
            className="rounded-md border border-gray-300 px-3 py-2 focus:border-gray-900 focus:outline-none"
          />
        </div>
      </div>

      <div className="flex gap-4">
        <div className="flex flex-1 flex-col gap-1">
          <label htmlFor="publisher" className="text-sm font-medium text-gray-700">
            Editorial
          </label>
          <input
            id="publisher"
            name="publisher"
            type="text"
            defaultValue={libro.publisher ?? ''}
            className="rounded-md border border-gray-300 px-3 py-2 focus:border-gray-900 focus:outline-none"
          />
        </div>
        <div className="flex flex-1 flex-col gap-1">
          <label htmlFor="pages" className="text-sm font-medium text-gray-700">
            Páginas
          </label>
          <input
            id="pages"
            name="pages"
            type="number"
            defaultValue={libro.pages ?? ''}
            className="rounded-md border border-gray-300 px-3 py-2 focus:border-gray-900 focus:outline-none"
          />
        </div>
      </div>

      {generos.length > 0 && (
        <fieldset className="flex flex-col gap-2">
          <legend className="text-sm font-medium text-gray-700">Géneros (opcional)</legend>
          <div className="flex flex-wrap gap-x-4 gap-y-2">
            {generos.map((genero) => (
              <label key={genero.id} className="flex items-center gap-2 text-sm text-gray-700">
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
        className="rounded-full bg-[#5B3FE0] px-4 py-2 font-medium text-white transition hover:bg-[#4B32C4] disabled:opacity-50"
      >
        {pending ? 'Guardando…' : 'Guardar'}
      </button>
    </form>
  )
}
