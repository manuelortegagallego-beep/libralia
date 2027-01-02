'use client'

import Link from 'next/link'
import { useState } from 'react'
import type { Provider } from '@supabase/supabase-js'
import { createClient } from '@/lib/supabase/client'
import { BOTON_ACCESO } from '@/components/acceso'
import { empezarConexionInstagram } from '@/lib/instagram-actions'

/*
 * Los botones de "entrar con…" y, debajo, UNA SOLA VEZ, el aviso de términos
 * y privacidad.
 *
 * El aviso vive aquí dentro y no en cada pantalla que usa el componente, y no
 * es un detalle (§9): estos botones salen en /registro, en /login y en la
 * portada, y con Supabase el PRIMER acceso con un proveedor CREA la cuenta.
 * O sea, por los tres se da de alta. Puesto aquí, ninguno se queda sin él, y
 * un cuarto sitio lo heredaría solo.
 *
 * Hasta el 29-12-2026 el aviso vivía dentro del propio BotonGoogle, que era
 * el único proveedor. Con dos botones eso saldría DOS VECES en las tres
 * pantallas, así que el aviso sube al contenedor y el botón se queda sin él.
 * Es el motivo entero de este refactor.
 */

type Proveedor = {
  id: string
  etiqueta: string
  // El nombre que se lee en el mensaje de error. Separado de la etiqueta
  // porque esta lleva el "Continuar con…" delante.
  nombre: string
  icono: React.ReactNode
}

/*
 * Aquí solo van los proveedores integrados de Supabase, los que se abren con
 * `signInWithOAuth`. Instagram NO es uno de ellos y se pinta aparte, abajo.
 *
 * ESTO DECÍA OTRA COSA HASTA EL 30-12-2026 Y ERA FALSO, así que se reescribe
 * en vez de silenciarse: daba Instagram de alta aquí como `custom:instagram`,
 * un proveedor OAuth propio de Supabase. No puede funcionar. Un proveedor
 * propio necesita un UserInfo URL que devuelva un identificador de usuario, y
 * ese es exactamente el dato que Meta no da: se probaron diecisiete vías y
 * `/me` devuelve `{}`. La sesión la abrimos nosotros, por nuestro propio
 * callback (ver `src/lib/instagram/sesion.ts`).
 */
const PROVEEDORES: Proveedor[] = [
  { id: 'google', etiqueta: 'Continuar con Google', nombre: 'Google', icono: <GoogleG /> },
]

const INSTAGRAM = process.env.NEXT_PUBLIC_INSTAGRAM_LOGIN === '1'

export function BotonesAcceso() {
  // El estado es del grupo, no de cada botón: solo se puede estar entrando por
  // un sitio a la vez, y mientras tanto los demás tienen que estar apagados.
  const [cargando, setCargando] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)

  async function entrar(proveedor: Proveedor) {
    setError(null)
    setCargando(proveedor.id)
    const supabase = createClient()
    const { error } = await supabase.auth.signInWithOAuth({
      // Un proveedor propio de Supabase ("custom:…") no está en el union de
      // Provider, que solo lista los integrados. El cast es por el tipo, no
      // por el valor: la cadena es la que documenta Supabase.
      provider: proveedor.id as Provider,
      options: { redirectTo: `${window.location.origin}/auth/callback` },
    })
    if (error) {
      setError(`No se ha podido conectar con ${proveedor.nombre}. Inténtalo de nuevo.`)
      setCargando(null)
    }
    // Si no hay error, el navegador ya está navegando hacia el proveedor.
  }

  return (
    <div className="flex w-full flex-col gap-2">
      {PROVEEDORES.map((proveedor) => (
        <button
          key={proveedor.id}
          type="button"
          onClick={() => entrar(proveedor)}
          disabled={cargando !== null}
          className={`${BOTON_ACCESO} flex items-center justify-center gap-[9px] bg-[#201D25] text-white hover:bg-black disabled:opacity-60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#5B3FE0]`}
        >
          {proveedor.icono}
          {cargando === proveedor.id ? 'Conectando…' : proveedor.etiqueta}
        </button>
      ))}
      {INSTAGRAM && <AccesoInstagram apagado={cargando !== null} />}
      {error && (
        <p role="alert" className="text-[11px] leading-[14px] text-red-600">
          {error}
        </p>
      )}
      {/* Dice "Al continuar" y no "Al crear la cuenta" porque el mismo botón
          sirve para entrar y para registrarse, y no sabemos cuál de las dos va
          a ser hasta que conteste el proveedor. */}
      <p className="text-[11px] leading-[15px] text-[#6B7280]">
        Al continuar aceptas los{' '}
        <Link href="/terminos" className="text-[#5B3FE0] hover:underline">
          términos y condiciones
        </Link>{' '}
        y la{' '}
        <Link href="/privacidad" className="text-[#5B3FE0] hover:underline">
          política de privacidad
        </Link>
        . Debes tener al menos 14 años.
      </p>
    </div>
  )
}

/*
 * Entrar con Instagram. Es un `<form>` y no un `signInWithOAuth` porque este
 * proveedor no lo sirve Supabase: la sesión la abre nuestro propio callback
 * (ver `src/lib/instagram/sesion.ts`).
 *
 * NO PIDE NADA. Lo pidió durante unas horas el 30-12-2026 —el @usuario, para
 * saber de quién era el token— y resultó innecesario: el propio token lo
 * dice (`cuentaDelToken`). De cara al usuario, dos botones idénticos.
 */
function AccesoInstagram({ apagado }: { apagado: boolean }) {
  return (
    <form action={empezarConexionInstagram}>
      <button
        type="submit"
        disabled={apagado}
        className={`${BOTON_ACCESO} flex w-full items-center justify-center gap-[9px] bg-[#201D25] text-white hover:bg-black disabled:opacity-60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#5B3FE0]`}
      >
        <InstagramGlifo />
        Continuar con Instagram
      </button>
    </form>
  )
}

function GoogleG() {
  return (
    <svg viewBox="0 0 18 18" className="h-[18px] w-[18px] flex-none" aria-hidden="true">
      <path
        fill="#4285F4"
        d="M17.64 9.2c0-.64-.06-1.25-.16-1.84H9v3.48h4.84a4.14 4.14 0 0 1-1.8 2.72v2.26h2.9c1.7-1.57 2.7-3.88 2.7-6.62Z"
      />
      <path
        fill="#34A853"
        d="M9 18c2.43 0 4.47-.8 5.96-2.18l-2.9-2.26c-.8.54-1.84.86-3.06.86-2.35 0-4.34-1.59-5.05-3.72H.95v2.33A9 9 0 0 0 9 18Z"
      />
      <path
        fill="#FBBC05"
        d="M3.95 10.7a5.4 5.4 0 0 1 0-3.4V4.97H.95a9 9 0 0 0 0 8.06Z"
      />
      <path
        fill="#EA4335"
        d="M9 3.58c1.32 0 2.5.46 3.44 1.35l2.58-2.58C13.46.9 11.43 0 9 0A9 9 0 0 0 .95 4.97L3.95 7.3C4.66 5.17 6.65 3.58 9 3.58Z"
      />
    </svg>
  )
}

/*
 * EL LOGOTIPO DE INSTAGRAM, EL DE VERDAD: su cuadrado redondeado con el
 * degradado de marca y la cámara en blanco encima.
 *
 * ESTE COMENTARIO DECÍA LO CONTRARIO HASTA EL 02-01-2027 y se reescribe en
 * vez de silenciarse. Decía: "el glifo en blanco, no en su degradado, porque
 * el degradado habría metido tres colores nuevos en la paleta (§12) y
 * convertido ese botón en lo más llamativo de la pantalla, por encima del
 * morado que es la acción principal". El razonamiento era correcto sobre la
 * paleta y se equivocaba sobre el logotipo: un glifo a trazo blanco no es la
 * marca de Instagram, es un dibujo parecido, y un botón de "entrar con" se
 * reconoce justamente por la marca. Decisión del titular (02-01-2027).
 *
 * Los cinco colores NO entran en la paleta de Libbook: viven dentro de este
 * degradado, que es de otro, igual que la G de Google lleva sus cuatro
 * colores desde el principio y nadie los ha usado en ninguna otra parte.
 *
 * Son los de la guía de marca de Instagram, de abajo-izquierda a
 * arriba-derecha: #FEDA75 amarillo, #FA7E1E naranja, #D62976 magenta,
 * #962FBF morado y #4F5BD5 azul. El suyo es un degradado RADIAL con el foco
 * fuera del cuadrado, por la esquina de abajo a la izquierda, y así está
 * escrito: un lineal a 45° se le parece pero aplana el amarillo.
 *
 * El id del gradiente es fijo y no `useId`: este botón se pinta una vez por
 * pantalla, y si alguna vez hubiera dos, los dos <defs> serían idénticos.
 *
 * NO se toca `IconoInstagram` (`iconos.tsx`), que es otra cosa y sigue a
 * línea: allí es uno de los tres iconos de "las tres puertas para añadir un
 * libro", hermanos de buscar y del micrófono y los tres en morado. Colorear
 * uno de tres en una lista lo destaca sin que haya nada que destacar.
 */
function InstagramGlifo() {
  return (
    <svg
      viewBox="0 0 24 24"
      className="h-[18px] w-[18px] flex-none"
      aria-hidden="true"
    >
      <defs>
        <radialGradient id="ig-degradado" cx="0.28" cy="1.06" r="1.15">
          <stop offset="0" stopColor="#FEDA75" />
          <stop offset="0.26" stopColor="#FA7E1E" />
          <stop offset="0.54" stopColor="#D62976" />
          <stop offset="0.78" stopColor="#962FBF" />
          <stop offset="1" stopColor="#4F5BD5" />
        </radialGradient>
      </defs>
      <rect x="0" y="0" width="24" height="24" rx="6.5" fill="url(#ig-degradado)" />
      <g fill="none" stroke="#fff" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
        <rect x="5" y="5" width="14" height="14" rx="4.2" />
        <circle cx="12" cy="12" r="3.4" />
      </g>
      <circle cx="16.6" cy="7.4" r="1.05" fill="#fff" />
    </svg>
  )
}
