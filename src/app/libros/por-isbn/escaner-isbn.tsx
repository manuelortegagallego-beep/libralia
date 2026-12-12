'use client'

import { useEffect, useRef, useState } from 'react'
import { BrowserMultiFormatReader, type IScannerControls } from '@zxing/browser'

const ISBN_EN_TEXTO = /^(97[89]\d{10}|\d{9}[\dXx])$/

export function EscanerIsbn({ onDetected }: { onDetected: (isbn: string) => void }) {
  const videoRef = useRef<HTMLVideoElement>(null)
  const controlsRef = useRef<IScannerControls | null>(null)
  const [activo, setActivo] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (!activo || !videoRef.current) return

    let cancelado = false
    const reader = new BrowserMultiFormatReader()

    reader
      .decodeFromVideoDevice(undefined, videoRef.current, (result, _err, controls) => {
        controlsRef.current = controls
        if (cancelado || !result) return
        const texto = result.getText().replace(/[\s-]/g, '')
        if (ISBN_EN_TEXTO.test(texto)) {
          onDetected(texto)
          controls.stop()
          setActivo(false)
        }
      })
      .catch(() => {
        if (!cancelado) setError('No se ha podido acceder a la cámara.')
      })

    return () => {
      cancelado = true
      controlsRef.current?.stop()
    }
  }, [activo, onDetected])

  if (!activo) {
    return (
      <button
        type="button"
        onClick={() => {
          setError(null)
          setActivo(true)
        }}
        className="rounded-md border border-gray-300 px-4 py-2 text-sm font-medium text-gray-700"
      >
        Escanear con la cámara
      </button>
    )
  }

  return (
    <div className="flex flex-col gap-2">
      <video ref={videoRef} className="w-full rounded-md bg-black" muted playsInline />
      {error && <p className="text-sm text-red-600">{error}</p>}
      <button
        type="button"
        onClick={() => setActivo(false)}
        className="rounded-md border border-gray-300 px-4 py-2 text-sm font-medium text-gray-700"
      >
        Cancelar
      </button>
    </div>
  )
}
