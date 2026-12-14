'use client'

import { useEffect, useRef, useState } from 'react'
import { BrowserMultiFormatReader, type IScannerControls } from '@zxing/browser'
import { BarcodeFormat, DecodeHintType } from '@zxing/library'

// El código de barras de un libro es siempre un EAN-13 que empieza por 978 o
// 979. Decirlo cambia mucho: sin esta lista ZXing prueba QR, Data Matrix,
// PDF417 y todos los demás formatos en cada fotograma, y en un móvil no le da
// tiempo a leer las barras finas de la contraportada. Con TRY_HARDER además
// insiste sobre el mismo fotograma en vez de rendirse al primer intento.
const FORMATOS = new Map<DecodeHintType, unknown>([
  [
    DecodeHintType.POSSIBLE_FORMATS,
    [BarcodeFormat.EAN_13, BarcodeFormat.EAN_8, BarcodeFormat.UPC_A, BarcodeFormat.UPC_E],
  ],
  [DecodeHintType.TRY_HARDER, true],
])

// La cámara de atrás y la mayor resolución que dé el aparato: con los 640×480
// que el navegador sirve por defecto, las barras quedan tan juntas que no hay
// nada que leer.
const CAMARA: MediaStreamConstraints = {
  video: {
    facingMode: { ideal: 'environment' },
    width: { ideal: 1920 },
    height: { ideal: 1080 },
  },
}

const ISBN_EN_TEXTO = /^(97[89]\d{10}|\d{9}[\dXx])$/

// Muchos libros llevan pegado al EAN-13 un suplemento de 5 dígitos con el
// precio: el lector devuelve los 18 juntos y hay que quedarse con el ISBN.
function normalizar(texto: string): string {
  const limpio = texto.replace(/[\s-]/g, '')
  if (/^97[89]\d{15}$/.test(limpio)) return limpio.slice(0, 13)
  return limpio
}

function mensajeDeError(e: unknown): string {
  const nombre = e instanceof Error ? e.name : ''
  if (nombre === 'NotAllowedError' || nombre === 'SecurityError') {
    return 'No nos has dado permiso para usar la cámara. Puedes activarlo en los ajustes del navegador, o escribir el ISBN a mano.'
  }
  if (nombre === 'NotFoundError' || nombre === 'OverconstrainedError') {
    return 'No hemos encontrado ninguna cámara en este aparato. Escribe el ISBN a mano.'
  }
  if (nombre === 'NotReadableError') {
    return 'La cámara la está usando otra aplicación. Ciérrala y vuelve a intentarlo.'
  }
  return 'No se ha podido abrir la cámara. Escribe el ISBN a mano.'
}

export function EscanerIsbn({ onDetected }: { onDetected: (isbn: string) => void }) {
  const videoRef = useRef<HTMLVideoElement>(null)
  // onDetected llega sin memorizar desde el formulario; guardarla en una ref
  // la deja fuera de las dependencias del efecto, que si no reabriría la
  // cámara en cada render del padre.
  const alDetectar = useRef(onDetected)
  useEffect(() => {
    alDetectar.current = onDetected
  }, [onDetected])

  const [activo, setActivo] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    const video = videoRef.current
    if (!activo || !video) return

    let cancelado = false
    let controls: IScannerControls | null = null
    let stream: MediaStream | null = null
    const reader = new BrowserMultiFormatReader(FORMATOS, {
      delayBetweenScanAttempts: 100,
    })

    // El stream se pide aquí y no se le deja a ZXing a propósito. Con el
    // doble montaje de React en desarrollo, el primer lector resolvía su
    // promesa tarde y al limpiarse arrancaba del <video> el stream que ya
    // había puesto el segundo: la cámara se quedaba en negro. Teniéndolo
    // nosotros, un montaje cancelado apaga lo suyo y no toca el elemento.
    const arrancar = async () => {
      try {
        stream = await navigator.mediaDevices.getUserMedia(CAMARA)
        if (cancelado) return

        // Enfoque continuo: sin pedirlo, muchas cámaras de móvil se quedan a
        // foco fijo y el código nunca llega a verse nítido. No todas lo
        // admiten, así que se comprueba antes y se ignora si falla.
        const pista = stream.getVideoTracks()[0]
        const capacidades = pista?.getCapabilities?.() as { focusMode?: string[] } | undefined
        if (pista && capacidades?.focusMode?.includes('continuous')) {
          try {
            await pista.applyConstraints({
              advanced: [{ focusMode: 'continuous' }],
            } as unknown as MediaTrackConstraints)
          } catch {
            // El enfoque es una mejora, no un requisito.
          }
        }
        if (cancelado) return

        controls = await reader.decodeFromStream(stream, video, (result) => {
          if (cancelado || !result) return
          const texto = normalizar(result.getText())
          if (!ISBN_EN_TEXTO.test(texto)) return
          cancelado = true
          controls?.stop()
          setActivo(false)
          alDetectar.current(texto)
        })
        if (cancelado) controls.stop()
      } catch (e: unknown) {
        if (cancelado) return
        setError(mensajeDeError(e))
        setActivo(false)
      }
    }
    void arrancar()

    return () => {
      cancelado = true
      controls?.stop()
      stream?.getTracks().forEach((t) => t.stop())
    }
  }, [activo])

  if (!activo) {
    return (
      <div className="flex flex-col gap-[5px]">
        <button
          type="button"
          onClick={() => {
            setError(null)
            setActivo(true)
          }}
          className="rounded-full border border-[#DAD2F8] px-4 py-2 text-[13px] font-semibold leading-4 text-[#5B3FE0] transition hover:bg-[#EDE7FB]"
        >
          Escanear con la cámara
        </button>
        {error && (
          <p role="alert" className="text-[11px] leading-[14px] text-red-600">
            {error}
          </p>
        )}
      </div>
    )
  }

  return (
    <div className="flex flex-col gap-[7px]">
      <div className="relative overflow-hidden rounded-xl bg-black">
        <video
          ref={videoRef}
          className="aspect-[4/3] w-full object-cover"
          autoPlay
          muted
          playsInline
        />
        {/* Marco guía: ayuda a colocar el código a la distancia correcta. */}
        <div
          aria-hidden
          className="pointer-events-none absolute inset-x-[12%] top-1/2 h-[22%] -translate-y-1/2 rounded-lg border-2 border-white/80"
        />
      </div>
      <p className="text-[11px] leading-[14px] text-[#6B7280]">
        Encuadra el código de barras de la contraportada y acerca el móvil hasta
        que se vea nítido.
      </p>
      <button
        type="button"
        onClick={() => setActivo(false)}
        className="w-fit rounded-full border border-[#F3F4F6] px-4 py-2 text-[13px] font-semibold leading-4 text-[#6B7280]"
      >
        Cancelar
      </button>
    </div>
  )
}
