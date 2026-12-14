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

// Al binarizador de ZXing le va mal una foto de 12 MP: trabaja por bloques de
// 8 px y, con barras de 20 px de ancho, cada bloque queda de un solo color y
// se pierde el contraste local. Si el primer intento con la foto entera falla,
// se reintenta con esta anchura.
const ANCHO_REINTENTO = 1600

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
    return 'No nos has dado permiso para usar la cámara. Puedes activarlo en los ajustes del navegador, hacer una foto del código o escribir el ISBN a mano.'
  }
  if (nombre === 'NotFoundError' || nombre === 'OverconstrainedError') {
    return 'No hemos encontrado ninguna cámara en este aparato. Haz una foto del código o escribe el ISBN a mano.'
  }
  if (nombre === 'NotReadableError') {
    return 'La cámara la está usando otra aplicación. Ciérrala y vuelve a intentarlo.'
  }
  const detalle = e instanceof Error && e.message ? ` (${e.name}: ${e.message})` : ''
  return `No se ha podido abrir la cámara. Haz una foto del código o escribe el ISBN a mano.${detalle}`
}

// Enfoque continuo: sin pedirlo, muchas cámaras de móvil se quedan a foco
// fijo y el código nunca llega a verse nítido. No todas lo admiten, así que se
// comprueba antes y se ignora si falla. Tocar la imagen lo vuelve a pedir, que
// es lo que hace reenfocar a casi cualquier cámara.
async function enfocar(pista: MediaStreamTrack | null) {
  const capacidades = pista?.getCapabilities?.() as { focusMode?: string[] } | undefined
  if (!pista || !capacidades?.focusMode?.includes('continuous')) return
  try {
    await pista.applyConstraints({
      advanced: [{ focusMode: 'continuous' }],
    } as unknown as MediaTrackConstraints)
  } catch {
    // El enfoque es una mejora, no un requisito.
  }
}

// Reduce la foto a ANCHO_REINTENTO. En PNG a propósito: un JPEG vuelve a
// comprimir y mete artefactos justo en los bordes de las barras, que es lo
// único que el lector mira.
async function reducir(fichero: File): Promise<string | null> {
  if (typeof createImageBitmap !== 'function') return null
  let bitmap: ImageBitmap
  try {
    bitmap = await createImageBitmap(fichero)
  } catch {
    return null
  }
  if (bitmap.width <= ANCHO_REINTENTO) {
    bitmap.close()
    return null
  }
  const lienzo = document.createElement('canvas')
  lienzo.width = ANCHO_REINTENTO
  lienzo.height = Math.round((bitmap.height * ANCHO_REINTENTO) / bitmap.width)
  const pincel = lienzo.getContext('2d')
  if (!pincel) {
    bitmap.close()
    return null
  }
  pincel.drawImage(bitmap, 0, 0, lienzo.width, lienzo.height)
  bitmap.close()
  return lienzo.toDataURL('image/png')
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
  const [resolucion, setResolucion] = useState<string | null>(null)
  const [leyendoFoto, setLeyendoFoto] = useState(false)
  const pistaRef = useRef<MediaStreamTrack | null>(null)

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

        const pista = stream.getVideoTracks()[0] ?? null
        pistaRef.current = pista
        // Lo que de verdad ha dado el aparato, no lo que hemos pedido: si
        // aquí pone 640×480, el escaneo en vivo no va a leer un EAN-13 y hay
        // que tirar de la foto.
        const ajustes = pista?.getSettings?.()
        if (ajustes?.width && ajustes?.height) {
          setResolucion(`${ajustes.width}×${ajustes.height}`)
        }

        await enfocar(pista)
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
      pistaRef.current = null
      controls?.stop()
      stream?.getTracks().forEach((t) => t.stop())
    }
  }, [activo])

  // Segunda vía, y la que funciona cuando el escaneo en vivo no: la cámara
  // del sistema enfoca de verdad, hace macro y da una foto de varios megapíxeles.
  // No pasa por getUserMedia, así que tampoco depende de sus permisos.
  async function leerFoto(fichero: File) {
    setLeyendoFoto(true)
    setError(null)
    const lector = new BrowserMultiFormatReader(FORMATOS)
    const url = URL.createObjectURL(fichero)
    let reducida: string | null = null
    try {
      let texto: string | null = null
      try {
        texto = normalizar((await lector.decodeFromImageUrl(url)).getText())
      } catch {
        reducida = await reducir(fichero)
        if (reducida) {
          texto = normalizar((await lector.decodeFromImageUrl(reducida)).getText())
        }
      }
      if (texto && ISBN_EN_TEXTO.test(texto)) {
        setActivo(false)
        alDetectar.current(texto)
        return
      }
      setError(
        texto
          ? 'Eso no es el código de un libro. Busca el EAN de 13 cifras que empieza por 978 o 979.'
          : 'No hemos podido leer el código en esa foto. Que ocupe casi todo el ancho, sin sombras ni reflejos, y con el móvil paralelo a la contraportada.',
      )
    } catch {
      setError('No hemos podido abrir esa foto. Prueba otra vez o escribe el ISBN a mano.')
    } finally {
      URL.revokeObjectURL(url)
      setLeyendoFoto(false)
    }
  }

  const botonFoto = (
    <label
      className={`w-fit cursor-pointer rounded-full border border-[#DAD2F8] px-4 py-2 text-[13px] font-semibold leading-4 text-[#5B3FE0] transition hover:bg-[#EDE7FB] ${
        leyendoFoto ? 'opacity-50' : ''
      }`}
    >
      {leyendoFoto ? 'Leyendo la foto…' : 'Hacer una foto del código'}
      <input
        type="file"
        accept="image/*"
        capture="environment"
        disabled={leyendoFoto}
        className="sr-only"
        onChange={(e) => {
          const fichero = e.target.files?.[0]
          // Se vacía para que elegir dos veces la misma foto vuelva a avisar.
          e.target.value = ''
          if (fichero) void leerFoto(fichero)
        }}
      />
    </label>
  )

  if (!activo) {
    return (
      <div className="flex flex-col gap-[7px]">
        <div className="flex flex-wrap gap-[7px]">
          <button
            type="button"
            onClick={() => {
              setError(null)
              setResolucion(null)
              setActivo(true)
            }}
            className="rounded-full border border-[#DAD2F8] px-4 py-2 text-[13px] font-semibold leading-4 text-[#5B3FE0] transition hover:bg-[#EDE7FB]"
          >
            Escanear con la cámara
          </button>
          {botonFoto}
        </div>
        <p className="text-[11px] leading-[14px] text-[#6B7280]">
          Si el escaneo en vivo no lee el código, la foto suele funcionar: la
          cámara del móvil enfoca mejor.
        </p>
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
      <button
        type="button"
        onClick={() => void enfocar(pistaRef.current)}
        className="relative block w-full overflow-hidden rounded-xl bg-black"
        aria-label="Volver a enfocar"
      >
        <video
          ref={videoRef}
          className="aspect-[4/3] w-full object-cover"
          autoPlay
          muted
          playsInline
        />
        {/* Marco guía: ayuda a colocar el código a la distancia correcta. */}
        <span
          aria-hidden
          className="pointer-events-none absolute inset-x-[12%] top-1/2 h-[22%] -translate-y-1/2 rounded-lg border-2 border-white/80"
        />
      </button>
      <p className="text-[11px] leading-[14px] text-[#6B7280]">
        Encuadra el código de barras de la contraportada a unos 15 cm. Si se ve
        borroso, aleja un poco el móvil y toca la imagen para enfocar.
        {resolucion && ` Cámara: ${resolucion}.`}
      </p>
      <div className="flex flex-wrap gap-[7px]">
        {botonFoto}
        <button
          type="button"
          onClick={() => setActivo(false)}
          className="rounded-full border border-[#F3F4F6] px-4 py-2 text-[13px] font-semibold leading-4 text-[#6B7280]"
        >
          Cancelar
        </button>
      </div>
      {error && (
        <p role="alert" className="text-[11px] leading-[14px] text-red-600">
          {error}
        </p>
      )}
    </div>
  )
}
