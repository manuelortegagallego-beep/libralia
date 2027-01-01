'use client'

import Link from 'next/link'
import { Suspense, useActionState, useState } from 'react'
import { useSearchParams } from 'next/navigation'
import { signup } from '@/lib/auth-actions'
import { AYUDA_USUARIO, normalizarUsuario } from '@/lib/usuario'
import { BotonesAcceso } from '@/components/botones-acceso'
import {
  BOTON_ACCESO,
  BotonVolver,
  CAMPO_ACCESO,
  ETIQUETA_ACCESO,
  Marca,
  MarcoAcceso,
  SeparadorAcceso,
  TarjetaAcceso,
} from '@/components/acceso'

const AYUDA = 'text-[11px] leading-[14px] text-[#6B7280]'

export default function RegistroPage() {
  const [state, action, pending] = useActionState(signup, undefined)
  // Campos controlados a propósito: React 19 reinicia el formulario al
  // terminar una acción, y si el alta falla (p. ej. nombre de usuario ya
  // cogido) el email y la contraseña se perderían y habría que escribirlo
  // todo otra vez.
  const [usuario, setUsuario] = useState('')
  const [email, setEmail] = useState('')
  const [clave, setClave] = useState('')

  // Con la confirmación por correo activada, el alta no termina al pulsar el
  // botón: falta abrir el enlace. Esta pantalla sustituye al formulario, que
  // si no se quedaría igual que estaba y parecería que no ha pasado nada.
  // Sin botón de volver, como /bienvenida: es el último paso del registro.
  if (state?.confirmar) {
    return (
      <MarcoAcceso>
        <div className="flex flex-col pb-5 pt-1">
          <Marca />
        </div>

        <TarjetaAcceso titulo="Revisa tu correo" subtitulo="Ya casi está.">
          <p className="w-full text-[13px] leading-[19px] text-[#555064]">
            Hemos enviado un enlace a{' '}
            <span className="font-bold text-[#2B2440]">{state.confirmar}</span>.
            Ábrelo para confirmar que esa dirección es tuya y entrar en Libbook.
          </p>
          <p className="w-full text-[12px] leading-[17px] text-[#6B7280]">
            Si no te llega en unos minutos, mira en la carpeta de spam. El
            enlace caduca en una hora y puedes abrirlo en el móvil aunque te
            hayas registrado en el ordenador.
          </p>
        </TarjetaAcceso>

        <p className="flex justify-center gap-[5px] pt-[17px] text-[13px] leading-4">
          <span className="font-medium text-[#2B2440]">¿Ya lo has confirmado?</span>
          <Link href="/login" className="font-bold text-[#5B3FE0] hover:underline">
            Iniciar sesión
          </Link>
        </p>
      </MarcoAcceso>
    )
  }

  return (
    <MarcoAcceso>
      <BotonVolver />

      <div className="flex flex-col pb-5 pt-1">
        <Marca />
      </div>

      <TarjetaAcceso titulo="Crear cuenta" subtitulo="Empieza a guardar lo que lees.">
        <Suspense fallback={null}>
          <AvisoInvitacion />
        </Suspense>

        <BotonesAcceso />

        <SeparadorAcceso>Crea tu cuenta con tu email</SeparadorAcceso>

        <form action={action} className="flex w-full flex-col gap-[10px]">
          <div className="flex flex-col gap-[6px]">
            <label htmlFor="username" className={ETIQUETA_ACCESO}>
              Nombre de usuario
            </label>
            <input
              id="username"
              name="username"
              type="text"
              autoComplete="username"
              minLength={3}
              maxLength={30}
              placeholder="martalee"
              required
              value={usuario}
              // Se pasa a minúscula según se escribe, para que el usuario vea
              // el nombre que va a quedar guardado. Sin "pattern": con él, el
              // navegador daba un error en vez de arreglarlo solo.
              onChange={(e) => setUsuario(normalizarUsuario(e.target.value))}
              className={CAMPO_ACCESO}
            />
            <p className={AYUDA}>{AYUDA_USUARIO}</p>
          </div>

          <div className="flex flex-col gap-[6px]">
            <label htmlFor="email" className={ETIQUETA_ACCESO}>
              Email
            </label>
            <input
              id="email"
              name="email"
              type="email"
              autoComplete="email"
              placeholder="marta@ejemplo.com"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className={CAMPO_ACCESO}
            />
          </div>

          <div className="flex flex-col gap-[6px]">
            <label htmlFor="password" className={ETIQUETA_ACCESO}>
              Contraseña
            </label>
            <input
              id="password"
              name="password"
              type="password"
              autoComplete="new-password"
              minLength={6}
              placeholder="Tu contraseña"
              required
              value={clave}
              onChange={(e) => setClave(e.target.value)}
              className={CAMPO_ACCESO}
            />
            <p className={AYUDA}>Al menos 6 caracteres.</p>
          </div>

          {state?.error && (
            <p role="alert" className="text-[11px] leading-[14px] text-red-600">
              {state.error}
            </p>
          )}

          {/* QUÉ SERÁ PÚBLICO, dicho antes de crear la cuenta (31-12-2026).
              Desde que Libbook es abierto, un perfil nace público y se puede
              ver sin tener cuenta: eso hay que decirlo donde se decide, no
              solo en la política de privacidad. Y hay que decir a la vez que
              se puede cerrar, o el aviso es una advertencia sin salida. */}
          <p className="text-[11px] leading-[15px] text-[#6B7280]">
            Tu perfil nace público: cualquiera podrá verlo y seguirte. Lo que
            comparte cada libro y cada lectura lo decides tú, y puedes hacer tu
            perfil privado cuando quieras desde Perfil → Editar.
          </p>

          {/* Los dos avisos van ANTES del botón, no debajo: tienen que leerse
              antes de pulsar, no después. Los términos no son una casilla
              obligatoria a propósito — aceptarlos es parte del contrato, no un
              consentimiento del RGPD, y una casilla más aquí solo añade
              fricción sin añadir validez. */}
          <p className="text-[11px] leading-[15px] text-[#6B7280]">
            Al crear la cuenta aceptas los{' '}
            <Link href="/terminos" className="text-[#5B3FE0] hover:underline">
              términos y condiciones
            </Link>{' '}
            y la{' '}
            <Link href="/privacidad" className="text-[#5B3FE0] hover:underline">
              política de privacidad
            </Link>
            . Debes tener al menos 14 años.
          </p>

          <button
            type="submit"
            disabled={pending}
            className={`${BOTON_ACCESO} bg-[#5B3FE0] text-white hover:bg-[#4B32C4] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#5B3FE0]`}
          >
            {pending ? 'Creando cuenta…' : 'Crear cuenta'}
          </button>
        </form>
      </TarjetaAcceso>

      <p className="flex justify-center gap-[5px] pt-[17px] text-[13px] leading-4">
        <span className="font-medium text-[#2B2440]">¿Ya tienes cuenta?</span>
        <Link href="/login" className="font-bold text-[#5B3FE0] hover:underline">
          Iniciar sesión
        </Link>
      </p>
    </MarcoAcceso>
  )
}

// Quién te ha invitado. Sale del propio enlace, no de la base: esta pantalla
// la ve gente sin sesión, y confirmar aquí si un usuario existe serviría para
// ir probando nombres hasta dar con quién está registrado. Si no existe, la
// solicitud de contacto simplemente no se crea al terminar.
function AvisoInvitacion() {
  const invita = useSearchParams().get('invita')
  if (!invita || !/^[a-z0-9_]{3,30}$/.test(invita)) return null

  return (
    <p className="w-full rounded-xl bg-[#EDE7FB] px-[11px] py-[9px] text-[12px] leading-4 text-[#5B3FE0]">
      <span className="font-bold">@{invita}</span> te ha invitado a Libbook. En
      cuanto crees tu cuenta empezarás a seguirle.
    </p>
  )
}
