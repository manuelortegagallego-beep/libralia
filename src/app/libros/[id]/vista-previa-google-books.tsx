'use client'

import { useState, useTransition } from 'react'
import { obtenerIdGoogleBooks } from '@/lib/vista-previa-actions'

export function VistaPreviaGoogleBooks({ workId }: { workId: string }) {
  const [googleBooksId, setGoogleBooksId] = useState<string | null>(null)
  const [buscado, setBuscado] = useState(false)
  const [pending, startTransition] = useTransition()

  function cargar() {
    startTransition(async () => {
      const id = await obtenerIdGoogleBooks(workId)
      setGoogleBooksId(id)
      setBuscado(true)
    })
  }

  if (!buscado) {
    return (
      <button
        type="button"
        onClick={cargar}
        disabled={pending}
        className="self-start rounded-md border border-gray-300 px-4 py-2 text-sm font-medium text-gray-700 disabled:opacity-50"
      >
        {pending ? 'Buscando…' : 'Leer fragmento'}
      </button>
    )
  }

  if (!googleBooksId) {
    return <p className="text-sm text-gray-500">No hay vista previa disponible para este libro.</p>
  }

  return (
    <iframe
      src={`https://books.google.com/books?id=${encodeURIComponent(googleBooksId)}&printsec=frontcover&output=embed`}
      width="100%"
      height="500"
      className="rounded-md border border-gray-300"
      title="Vista previa en Google Books"
    />
  )
}
