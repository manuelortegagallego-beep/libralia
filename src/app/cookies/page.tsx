import type { Metadata } from "next";
import Link from "next/link";
import { Lista, PaginaLegal, Seccion, Tabla } from "@/components/pagina-legal";

export const metadata: Metadata = {
  title: "Política de cookies · Libbook",
  description:
    "Qué cookies y almacenamiento local usa Libbook. Todas son técnicas: no hay analítica ni publicidad.",
};

export default function CookiesPage() {
  return (
    <PaginaLegal
      titulo="Política de cookies"
      entradilla="Libbook usa cuatro piezas de almacenamiento y todas son estrictamente necesarias. No hay analítica, ni publicidad, ni seguimiento."
    >
      <Seccion titulo="1. Por qué no te pedimos permiso">
        <p>
          El artículo 22.2 de la LSSI-CE exige el consentimiento del usuario
          para almacenar información en su equipo,{" "}
          <strong>salvo cuando sea estrictamente necesaria</strong> para prestar
          un servicio que el usuario ha solicitado expresamente.
        </p>
        <p>
          Todo lo que Libbook guarda en tu navegador entra en esa excepción:
          sirve para mantener tu sesión abierta, para no perder una invitación
          mientras te registras y para recordar que has dicho que no quieres
          instalar la aplicación. Los avisos en el móvil también guardan algo en
          tu navegador, pero solo si los activas tú: ahí el servicio es
          justamente el que has solicitado. Por eso{" "}
          <strong>no verás un banner de cookies</strong>: no habría nada que
          consentir ni nada que rechazar.
        </p>
        <p>
          Si en el futuro se añadiera analítica, publicidad o cualquier medición
          no necesaria, pediríamos tu consentimiento antes de activarla y
          actualizaríamos esta página.
        </p>
      </Seccion>

      <Seccion titulo="2. Tabla de cookies y almacenamiento">
        <Tabla
          cabeceras={[
            "Nombre",
            "Tipo",
            "Titular",
            "Finalidad",
            "Duración",
          ]}
          filas={[
            [
              <code key="a" className="text-[12px]">
                sb-&lt;identificador&gt;-auth-token
              </code>,
              "Cookie técnica",
              "Propia (gestionada con Supabase)",
              "Mantiene tu sesión iniciada. Sin ella habría que escribir la contraseña en cada página.",
              "Hasta que cierras sesión; el testigo se renueva periódicamente",
            ],
            [
              <code key="b" className="text-[12px]">
                libbook_invita
              </code>,
              "Cookie técnica",
              "Propia",
              "Recuerda quién te invitó cuando llegas por un enlace de invitación y todavía no te has registrado, para enviarle la solicitud de contacto al terminar.",
              "7 días",
            ],
            [
              <code key="c" className="text-[12px]">
                libbook_recuperando
              </code>,
              "Cookie técnica",
              "Propia",
              "Permite distinguir que vuelves del correo de restablecer la contraseña y llevarte a la pantalla correcta.",
              "30 minutos",
            ],
            [
              <code key="d" className="text-[12px]">
                libbook_instalar_oculto
              </code>,
              "Almacenamiento local (localStorage)",
              "Propia",
              "Recuerda que has descartado el aviso para instalar la aplicación, y así no vuelve a aparecer.",
              "30 días (se guarda en tu dispositivo, no se envía al servidor)",
            ],
            [
              <code key="e" className="text-[12px]">
                sw.js
              </code>,
              "Service worker",
              "Propia",
              "Permite instalar Libbook en la pantalla de inicio y recibir los avisos. No guarda copia de ninguna página ni de ningún dato: no almacena nada que pudiera seguir viéndose después de cerrar sesión.",
              "Hasta que desinstalas la aplicación o borras los datos del sitio",
            ],
            [
              "Suscripción a los avisos",
              "Almacenamiento del navegador (Push API)",
              "Propia, a través del servicio de avisos de tu navegador",
              "Solo si activas los avisos en Mi cuenta. Guarda la dirección a la que enviarlos y las claves con las que se cifran, para este navegador.",
              "Hasta que los desactivas o retiras el permiso en el navegador",
            ],
          ]}
        />
        <p>
          Las tres cookies son <code className="text-[12px]">httpOnly</code>{" "}
          —no se pueden leer desde JavaScript—,{" "}
          <code className="text-[12px]">sameSite=lax</code> y se envían solo por
          HTTPS. No usamos <code className="text-[12px]">sessionStorage</code>.
        </p>
      </Seccion>

      <Seccion titulo="3. Cookies de terceros">
        <p>
          Libbook no instala cookies de terceros. Hay cuatro situaciones en las
          que tu navegador se conecta a un dominio ajeno y conviene que las
          sepas:
        </p>
        <Lista>
          <li>
            <strong>Portadas de libros.</strong> Se muestran desde los
            servidores de Google en lugar de descargarlas, así que al ver una
            lista de resultados tu navegador pide esas imágenes a Google. Google
            recibe tu dirección IP y puede leer las cookies que ya tuviera
            guardadas en tu equipo, sobre las que Libbook no tiene control. No
            le enviamos quién eres dentro de Libbook.
          </li>
          <li>
            <strong>Inicio de sesión con Google.</strong> Solo si pulsas
            &laquo;Continuar con Google&raquo;. En ese momento te atiende Google
            con sus propias cookies y su propia política de privacidad.
          </li>
          <li>
            <strong>Enlaces de compra en Amazon.</strong> Solo si pulsas uno.
            Son enlaces de afiliación: Amazon guarda entonces una cookie{" "}
            <em>en su propio dominio</em> para saber que llegaste desde aquí.
            Libbook no escribe nada en tu equipo al pulsarlo, y por eso esa
            cookie no entra en la tabla de arriba ni necesita tu permiso
            previo: la pone Amazon, ya dentro de Amazon, bajo su política.
          </li>
          <li>
            <strong>Avisos en el móvil.</strong> Solo si los activas. Tu
            navegador se conecta a su propio servicio de avisos —Google en
            Chrome y Android, Apple en iPhone y iPad, Mozilla en Firefox— y por
            ahí pasa cada aviso que te enviamos, cifrado: ese intermediario lo
            entrega pero no puede leerlo. Se desactivan desde Mi cuenta.
          </li>
        </Lista>
      </Seccion>

      <Seccion titulo="4. Cómo gestionarlas o eliminarlas">
        <p>
          Puedes borrar o bloquear estas cookies desde la configuración de tu
          navegador. Ten en cuenta que{" "}
          <strong>si bloqueas la cookie de sesión no podrás iniciar sesión</strong>
          , porque es la que mantiene tu cuenta abierta.
        </p>
        <Lista>
          <li>
            Chrome: Configuración → Privacidad y seguridad → Cookies y otros
            datos de sitios.
          </li>
          <li>
            Firefox: Ajustes → Privacidad &amp; Seguridad → Cookies y datos del
            sitio.
          </li>
          <li>
            Safari: Preferencias → Privacidad → Gestionar datos de sitios web.
          </li>
          <li>Edge: Configuración → Cookies y permisos del sitio.</li>
        </Lista>
        <p>
          Cerrar sesión desde <strong>Perfil → Mi cuenta</strong> elimina la
          cookie de sesión sin tener que tocar el navegador.
        </p>
      </Seccion>

      <Seccion titulo="5. Actualizaciones">
        <p>
          Esta tabla se revisa cuando cambia el funcionamiento de la aplicación.
          Si se añadiera cualquier cookie no necesaria, se publicaría aquí y se
          pediría consentimiento previo.
        </p>
        <p>
          Más información en la{" "}
          <Link href="/privacidad" className="text-[#5B3FE0] hover:underline">
            política de privacidad
          </Link>
          .
        </p>
      </Seccion>
    </PaginaLegal>
  );
}
