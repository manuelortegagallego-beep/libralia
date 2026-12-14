'use client'

import { useEffect, useRef, useState } from 'react'
import { BrowserMultiFormatReader } from '@zxing/browser'
import { BarcodeFormat, DecodeHintType } from '@zxing/library'

// Se leía el código en vivo desde la cámara (getUserMedia + ZXing sobre un
// <video>). Se ha quitado el 14-12-2026 porque no funcionaba en el móvil: en
// la práctica depende de que el aparato enfoque a la distancia a la que hay
// que ponerse para que se vean las barras finas, y muchas cámaras de móvil no
// bajan de los diez centímetros. Pasaba la prueba automática con una cámara
// falsa y fallaba con una de verdad, que es la que cuenta.
//
// Queda la foto, que sí funciona: la cámara del sistema enfoca, hace macro y
// entrega varios megapíxeles, y no depende de getUserMedia ni de su permiso.

// El código de barras de un libro es siempre un EAN-13 que empieza por 978 o
// 979. Decirlo evita que ZXing pruebe QR, Data Matrix, PDF417 y los demás
// formatos en cada intento. Con TRY_HARDER insiste más sobre la misma imagen.
const FORMATOS = new Map<DecodeHintType, unknown>([
  [
    DecodeHintType.POSSIBLE_FORMATS,
    [BarcodeFormat.EAN_13, BarcodeFormat.EAN_8, BarcodeFormat.UPC_A, BarcodeFormat.UPC_E],
  ],
  [DecodeHintType.TRY_HARDER, true],
])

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
  // onDetected llega sin memorizar desde el formulario; guardarla en una ref
  // la deja fuera de las dependencias.
  const alDetectar = useRef(onDetected)
  useEffect(() => {
    alDetectar.current = onDetected
  }, [onDetected])

  const [error, setError] = useState<string | null>(null)
  const [leyendo, setLeyendo] = useState(false)

  async function leerFoto(fichero: File) {
    setLeyendo(true)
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
      setLeyendo(false)
    }
  }

  return (
    <div className="flex flex-col gap-[5px]">
      <label
        className={`w-fit cursor-pointer rounded-full border border-[#DAD2F8] px-4 py-2 text-[13px] font-semibold leading-4 text-[#5B3FE0] transition hover:bg-[#EDE7FB] ${
          leyendo ? 'opacity-50' : ''
        }`}
      >
        {leyendo ? 'Leyendo la foto…' : 'Hacer una foto del código'}
        <input
          type="file"
          accept="image/*"
          capture="environment"
          disabled={leyendo}
          className="sr-only"
          onChange={(e) => {
            const fichero = e.target.files?.[0]
            // Se vacía para que elegir dos veces la misma foto vuelva a leer.
            e.target.value = ''
            if (fichero) void leerFoto(fichero)
          }}
        />
      </label>
      <p className="text-[11px] leading-[14px] text-[#6B7280]">
        Enfoca el código de barras de la contraportada y haz la foto de cerca.
      </p>
      {error && (
        <p role="alert" className="text-[11px] leading-[14px] text-red-600">
          {error}
        </p>
      )}
    </div>
  )
}
