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
        className="w-fit rounded-full border border-[#DAD2F8] px-3 py-[10px] text-xs font-semibold text-[#5B3FE0] transition hover:bg-[#EDE7FB] disabled:opacity-50"
      >
        {pending ? 'Buscando…' : 'Leer fragmento'}
      </button>
    )
  }

  if (!googleBooksId) {
    return (
      <p className="text-xs leading-4 text-[#6B7280]">
        No hay vista previa disponible para este libro.
      </p>
    )
  }

  return (
    <iframe
      src={`https://books.google.com/books?id=${encodeURIComponent(googleBooksId)}&printsec=frontcover&output=embed`}
      width="100%"
      height="500"
      className="rounded-2xl border border-[#F3F4F6]"
      title="Vista previa en Google Books"
    />
  )
}
