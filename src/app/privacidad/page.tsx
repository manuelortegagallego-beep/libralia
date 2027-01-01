import type { Metadata } from "next";
import Link from "next/link";
import {
  Lista,
  PaginaLegal,
  Seccion,
  Tabla,
} from "@/components/pagina-legal";

export const metadata: Metadata = {
  title: "Política de privacidad · Libbook",
  description:
    "Qué datos trata Libbook, con qué base jurídica, quién los recibe y cómo ejercer tus derechos.",  // Pública y pensada para leerse sin cuenta: se sale del noindex
  // por defecto del layout raíz.
  robots: { index: true, follow: true },
};

export default function PrivacidadPage() {
  return (
    <PaginaLegal
      titulo="Política de privacidad"
      entradilla="Qué datos recogemos, para qué, quién los recibe y cómo controlarlos. Una biblioteca de lecturas no es información inocua, y esta política lo trata como lo que es."
    >
      <Seccion titulo="1. Responsable del tratamiento">
        <Lista>
          <li>Responsable: Manuel Ortega Gallego</li>
          <li>NIF: 44361039L</li>
          <li>Contacto para protección de datos: <a href="mailto:info@libbook.es" className="text-[#5B3FE0] hover:underline">info@libbook.es</a></li>
        </Lista>
        <p>
          Se aplican el Reglamento (UE) 2016/679 (RGPD), la Ley Orgánica 3/2018
          (LOPDGDD) y la Ley 34/2002 (LSSI-CE).
        </p>
      </Seccion>

      <Seccion titulo="2. Qué datos tratamos">
        <p>
          Esta lista sale del propio funcionamiento de la aplicación, no de una
          plantilla. Todo lo que aparece aquí se guarda porque alguna función lo
          necesita.
        </p>

        <p className="pt-1 font-medium text-[#2B2440]">Datos de la cuenta</p>
        <Lista>
          <li>
            Dirección de correo electrónico y contraseña (guardada siempre
            cifrada; el responsable no puede leerla).
          </li>
          <li>
            Si entras con Google: el identificador de tu cuenta de Google y tu
            correo, que nos facilita Google tras tu autorización.
          </li>
          <li>
            Si entras con Instagram: el identificador de tu cuenta de Instagram
            y tu nombre de usuario, que nos facilita Meta tras tu autorización.{" "}
            <strong>Instagram no nos da tu correo electrónico</strong>, así que
            la cuenta se crea con una dirección técnica interna del tipo{" "}
            <code className="text-[12px]">ig-…@instagram-login.libbook.app</code>
            , que no existe como buzón y a la que nunca se envía nada. Tiene una
            consecuencia que conviene conocer antes de elegir esa vía:{" "}
            <strong>
              si pierdes el acceso a tu Instagram, pierdes el acceso a Libbook
            </strong>
            , porque no hay ningún correo tuyo al que mandar un enlace de
            recuperación.
          </li>
          <li>
            Fecha de alta y fecha del último inicio de sesión, que usamos para
            medir si la aplicación resulta útil durante la beta.
          </li>
        </Lista>

        <p className="pt-1 font-medium text-[#2B2440]">Datos del perfil</p>
        <Lista>
          <li>Nombre de usuario, nombre visible y biografía (opcional).</li>
          <li>Fotografía de perfil, si subes una.</li>
          <li>
            Tus preferencias de visibilidad: quién ve tu perfil, qué visibilidad
            tienen por defecto los libros nuevos y si compartes actividad.
          </li>
        </Lista>

        <p className="pt-1 font-medium text-[#2B2440]">
          Tu biblioteca y tus lecturas
        </p>
        <Lista>
          <li>
            Qué libros añades, en qué estado están (leído, leyendo, pendiente,
            lo quiero, abandonado), si los tienes en propiedad y en qué formato.
          </li>
          <li>
            Cada lectura: fechas de inicio y fin, valoración, reseña, si
            contiene spoilers y qué edición usaste.
          </li>
          <li>
            Tus <strong>notas personales</strong>, que son siempre privadas y no
            se comparten con nadie en ningún caso.
          </li>
        </Lista>

        <p className="pt-1 font-medium text-[#2B2440]">Relaciones y contenido social</p>
        <Lista>
          <li>
            A quién sigues y quién te sigue, y las solicitudes de seguimiento
            enviadas y recibidas si tu perfil es privado.
          </li>
          <li>
            A quién has bloqueado, y los reportes que envías, incluido el motivo
            que escribes.
          </li>
          <li>Comentarios y reacciones en la actividad de otras personas.</li>
          <li>
            Mensajes directos: su texto, cuándo se enviaron y cuándo se leyeron.
          </li>
          <li>Notificaciones que recibes y cuándo las has leído.</li>
        </Lista>

        <p className="pt-1 font-medium text-[#2B2440]">
          Si conectas tu cuenta de Instagram
        </p>
        <p>
          Conectarla es <strong>voluntario</strong> y sirve para una sola cosa:
          traerte a Libbook las reseñas que ya escribiste allí, para no tener
          que copiarlas a mano. Mientras esté conectada guardamos:
        </p>
        <Lista>
          <li>
            El identificador y el nombre de usuario de tu cuenta de Instagram, y
            la autorización que nos das para leerla, con su fecha de caducidad.
            Esa autorización solo permite <strong>leer</strong> tus
            publicaciones: no podemos publicar, ni comentar, ni escribir
            mensajes en tu nombre.
          </li>
          <li>
            De cada publicación que traemos: su texto, el enlace a la
            publicación original, la dirección de su imagen, la fecha y un
            identificador. <strong>No copiamos la imagen</strong>: se muestra
            desde Instagram.
          </li>
          <li>
            La ficha que se propone a partir de ese texto —título, autor,
            valoración, reseña y año— mientras esté pendiente de que la revises.
          </li>
        </Lista>
        <p>
          Nada de eso entra en tu biblioteca hasta que tú lo apruebas, y puedes{" "}
          <strong>desconectar la cuenta cuando quieras</strong> desde la
          pantalla de Instagram: al hacerlo se borran la autorización y la
          conexión. Las fichas que ya hubieras aprobado se quedan, porque a esas
          alturas son libros tuyos.
        </p>

        <p className="pt-1 font-medium text-[#2B2440]">
          Si cuentas una lectura con tus palabras
        </p>
        <p>
          Puedes dar de alta un libro escribiendo una frase —o dictándola con el
          micrófono de tu teclado— y la aplicación propone la ficha. Guardamos{" "}
          <strong>el texto que escribiste</strong>, para que se pueda ver de
          dónde salió una ficha si la propuesta se equivoca, y la propuesta
          misma hasta que la revisas.
        </p>
        <p>
          <strong>No se graba ni se guarda audio en ningún momento.</strong> Si
          dictas, es el teclado de tu propio teléfono el que transcribe, dentro
          del aparato; a Libbook llega texto, igual que si lo hubieras tecleado.
          Ese texto se envía a un proveedor de inteligencia artificial para
          extraer de él el título, el autor y la valoración (ver el apartado 5).
          Como con todo lo demás, el libro no entra en tu biblioteca hasta que
          tú lo apruebas.
        </p>

        <p className="pt-1 font-medium text-[#2B2440]">Datos técnicos</p>
        <Lista>
          <li>
            Dirección IP y datos de la petición (navegador, idioma), tratados
            por los proveedores de alojamiento para servir la página y prevenir
            abusos.
          </li>
          <li>
            Si activas los avisos en el móvil: la dirección que tu navegador nos
            da para hacértelos llegar y las claves con las que se cifran. No
            identifican tu dispositivo más allá de eso, son de ese navegador y
            no de tu cuenta, y se borran cuando los desactivas. El aviso que
            enviamos dice quién y dónde, nunca lo que te han escrito.
          </li>
          <li>
            No usamos herramientas de analítica, de perfilado ni de publicidad.
            No hay cookies de seguimiento. No tomamos decisiones automatizadas
            con efectos jurídicos sobre ti ni elaboramos perfiles con fines
            publicitarios.
          </li>
        </Lista>
      </Seccion>

      <Seccion titulo="3. Datos que pueden revelar información sensible">
        <p>
          Esto merece un apartado propio y conviene leerlo, y desde el{" "}
          <strong>31 de diciembre de 2026</strong> más que antes: hasta esa
          fecha lo que compartías lo veían únicamente tus contactos aceptados,
          y desde entonces un perfil nace <strong>público</strong>, de modo que
          lo que publiques puede leerlo cualquiera —también quien no tiene
          cuenta— y aparecer en buscadores.
        </p>
        <p>
          Lo que lees, lo que
          puntúas y lo que escribes en una reseña{" "}
          <strong>puede revelar datos de categorías especiales</strong> del
          artículo 9 del RGPD: convicciones religiosas o filosóficas, opiniones
          políticas, orientación sexual, afiliación sindical o información sobre
          tu salud.
        </p>
        <p>
          Libbook no te pide esos datos ni los deduce, pero sí los trataría si
          tú los publicas al registrar un libro o escribir una reseña. La base
          jurídica en ese caso es tu <strong>consentimiento explícito</strong>{" "}
          (artículo 9.2.a del RGPD), que das al decidir publicar ese contenido y
          al elegir con quién lo compartes.
        </p>
        <p>
          Por eso la aplicación está construida para que la decisión sea tuya:
          cada libro y cada lectura tienen su propio control de visibilidad,
          existe el nivel &laquo;Privado&raquo;, y las notas personales no se
          comparten nunca. Si no quieres que algo pueda deducirse de tu
          biblioteca, guárdalo como privado o no lo registres. Y si prefieres
          que nada de lo tuyo sea público, puedes marcar tu perfil como
          privado en <strong>Perfil &rarr; Editar</strong>: ahí se explica cómo
          en el apartado 5.
        </p>
      </Seccion>

      <Seccion titulo="4. Para qué y con qué base jurídica">
        <Tabla
          cabeceras={["Finalidad", "Base jurídica", "Conservación"]}
          filas={[
            [
              "Crear y mantener tu cuenta y prestarte el servicio",
              "Ejecución del contrato (art. 6.1.b RGPD)",
              "Mientras tengas la cuenta activa",
            ],
            [
              "Guardar tu biblioteca, tus lecturas y tus notas",
              "Ejecución del contrato (art. 6.1.b)",
              "Mientras tengas la cuenta activa",
            ],
            [
              "Mostrar tu perfil, tu biblioteca y tu actividad a quien tú decidas: a cualquiera, a tus seguidores o a nadie",
              "Tu consentimiento, expresado con los controles de visibilidad (art. 6.1.a)",
              "Hasta que cambies la visibilidad o borres el contenido",
            ],
            [
              "Seguimientos, comentarios, reacciones y mensajes directos",
              "Ejecución del contrato (art. 6.1.b)",
              "Hasta que borres el contenido o la cuenta",
            ],
            [
              "Bloqueos y reportes, para que puedas protegerte y para revisar abusos",
              "Interés legítimo en la seguridad del servicio (art. 6.1.f)",
              "2 años desde el reporte, o mientras siga activo el bloqueo",
            ],
            [
              "Conectar tu cuenta de Instagram y traer tus publicaciones para proponerte fichas",
              "Tu consentimiento, que das al conectarla (art. 6.1.a)",
              "Hasta que desconectes la cuenta; la autorización se borra entonces",
            ],
            [
              "Proponerte una ficha a partir de lo que cuentas con tus palabras",
              "Ejecución del contrato (art. 6.1.b), porque es una forma de dar de alta un libro",
              "El texto y la propuesta, mientras la ficha esté pendiente o hasta que la borres",
            ],
            [
              "Enviarte el correo para restablecer la contraseña",
              "Ejecución del contrato (art. 6.1.b)",
              "El enlace caduca en minutos; no guardamos el correo enviado",
            ],
            [
              "Medir si la aplicación se usa (altas y fechas de acceso) durante la beta",
              "Interés legítimo en mejorar el servicio (art. 6.1.f)",
              "Mientras dure la fase de beta",
            ],
            [
              "Cumplir obligaciones legales y atender requerimientos",
              "Obligación legal (art. 6.1.c)",
              "El plazo que exija cada norma",
            ],
          ]}
        />
        <p>
          Cuando borras tu cuenta se eliminan en cascada tu perfil, tu
          biblioteca, tus lecturas, tus notas, tus comentarios, tus reacciones y
          los mensajes que escribiste. Los mensajes que otras personas te
          escribieron pertenecen a quien
          los escribió y permanecen en su conversación.
        </p>
      </Seccion>

      <Seccion titulo="5. Quién más ve tus datos">
        <p className="font-medium text-[#2B2440]">Otras personas usuarias</p>
        <p>
          Lo que ven depende exclusivamente de la visibilidad que tú elijas. La
          aplicación decide los permisos en la base de datos, no en la pantalla:
          nadie puede ver un libro o una lectura marcados como privados, y una
          persona bloqueada no ve nada tuyo, ni siquiera lo que esté marcado
          como público.
        </p>
        <p>
          <strong>
            Desde el 31 de diciembre de 2026 Libbook es una red abierta.
          </strong>{" "}
          Seguir a alguien es unilateral y no necesita su aprobación, y tanto tu
          perfil como los libros y lecturas que registras nacen{" "}
          <strong>públicos</strong>. Cada cosa tiene tres niveles y los eliges
          tú:
        </p>
        <Lista>
          <li>
            <strong>Público</strong>: lo ve cualquiera, también quien no tiene
            cuenta en Libbook, y puede aparecer en buscadores.
          </li>
          <li>
            <strong>Seguidores</strong>: solo quienes te siguen.
          </li>
          <li>
            <strong>Privado</strong>: solo tú.
          </li>
        </Lista>
        <p>
          Si prefieres lo contrario, en <strong>Perfil &rarr; Editar</strong>{" "}
          tienes tres ajustes independientes que puedes cambiar cuando quieras:
          marcar tu perfil como <strong>privado</strong> —y entonces seguirte
          pasa a necesitar tu aprobación—, <strong>no aparecer</strong> en el
          directorio de personas de Libbook y{" "}
          <strong>no aparecer en buscadores</strong>. También puedes cambiar la
          visibilidad de cada libro y de cada lectura por separado, y la que se
          aplicará a los nuevos. Lo que cambies rige desde ese momento: lo que
          alguien ya haya visto, visto está.
        </p>
        <p>
          <strong>Las cuentas que existían antes de esa fecha se abrieron con
          el cambio</strong>: lo que estaba compartido con los contactos pasó a
          ser público, porque ese era el valor por defecto que nadie había
          elegido. Lo que estuviera marcado como <strong>privado</strong> siguió
          siendo privado, y las notas personales no se tocaron.
        </p>
        <p>
          <strong>Tus notas personales no se publican nunca</strong>, ni con el
          perfil público ni en un libro público: no tienen control de
          visibilidad porque son siempre privadas.
        </p>
        <p>
          Dos efectos que conviene conocer: quien reacciona o comenta en la
          actividad de alguien{" "}
          <strong>se muestra a todo el que vea esa publicación</strong>, que si
          es pública puede ser cualquiera; y los recuentos agregados (como
          &laquo;lo más leído&raquo;) se calculan sin mostrar ningún nombre y
          excluyen lo que está marcado como privado.
        </p>

        <p className="pt-1 font-medium text-[#2B2440]">Proveedores (encargados del tratamiento)</p>
        <Tabla
          cabeceras={["Proveedor", "Para qué", "Dónde se tratan los datos"]}
          filas={[
            [
              "Supabase Inc. (EE. UU.)",
              "Base de datos, autenticación, almacenamiento de las fotos y envío del correo de recuperación",
              "Servidores en Londres (Reino Unido)",
            ],
            [
              "Vercel Inc. (EE. UU.)",
              "Alojamiento y entrega de la aplicación web",
              "Red de distribución con presencia en la UE (París)",
            ],
            [
              "Cloudflare, Inc. (EE. UU.)",
              "Únicamente resolución de DNS del dominio",
              "No recibe el contenido de las peticiones",
            ],
            [
              "Anthropic PBC (EE. UU.)",
              "Leer el texto que tú escribes, dictas o tienes publicado en Instagram, para proponer el título, el autor y la valoración de un libro. Solo recibe ese texto: nunca tu correo, tu nombre de usuario ni el resto de tu biblioteca",
              "Estados Unidos",
            ],
          ]}
        />
        <p>
          Sobre el proveedor de inteligencia artificial conviene el detalle,
          porque es el único que trata texto escrito por ti:{" "}
          <strong>solo interviene si usas una de esas dos funciones</strong>{" "}
          —contar una lectura con tus palabras o importar tus publicaciones de
          Instagram—. Lo que recibe es el texto y nada más; conforme a sus
          condiciones para desarrolladores{" "}
          <strong>no lo utiliza para entrenar sus modelos</strong> y lo conserva
          solo durante un periodo limitado para prevenir abusos. Si no usas esas
          funciones, ningún texto tuyo sale de Libbook.
        </p>

        <p className="pt-1 font-medium text-[#2B2440]">Terceros a los que tu navegador se conecta</p>
        <Lista>
          <li>
            <strong>Google</strong> (Google Books) y{" "}
            <strong>Open Library</strong> (Internet Archive): cuando buscas un
            libro o escaneas un ISBN, <strong>nuestro servidor</strong> consulta
            sus catálogos. Las portadas también salen de ellos, pero desde el
            28 de diciembre de 2026{" "}
            <strong>las sirve Libbook desde su propio servidor</strong>: tu
            navegador ya no se conecta a Google ni a Internet Archive para
            verlas, así que no reciben tu dirección IP ni pueden leer cookies
            que tuvieras en tu equipo. Nunca les decimos quién eres.
          </li>
          <li>
            <strong>Google</strong> (inicio de sesión): solo si eliges
            &laquo;Continuar con Google&raquo;.
          </li>
          <li>
            <strong>Open Library / Internet Archive</strong>: consultas por ISBN
            hechas desde nuestro servidor, no desde tu navegador.
          </li>
          <li>
            <strong>Meta</strong> (inicio de sesión y conexión con Instagram):
            solo si pulsas &laquo;Continuar con Instagram&raquo; o conectas tu
            cuenta. Tu navegador va entonces a Instagram para que autorices, y
            Meta sabe que lo has hecho desde Libbook. Nosotros no le enviamos
            nada tuyo de Libbook.
          </li>
          <li>
            <strong>Amazon</strong> (enlaces de compra): solo si pulsas uno. Son{" "}
            <strong>enlaces de afiliación</strong>, de los que el titular
            obtiene una comisión sin coste adicional para ti. El enlace lleva un
            identificador de afiliado, no un identificador tuyo: no le decimos
            quién eres en Libbook ni qué libros tienes. A partir de ahí te
            atiende Amazon con sus propias cookies y su propia política de
            privacidad.
          </li>
          <li>
            <strong>El servicio de avisos de tu navegador</strong> (Google en
            Chrome y Android, Apple en iPhone y iPad, Mozilla en Firefox): solo
            si activas los avisos en el móvil. Es tu navegador quien nos da la
            dirección a la que enviarlos, y por ahí pasa cada aviso. El
            contenido va <strong>cifrado de extremo a extremo</strong>: ese
            intermediario entrega el paquete pero no puede leerlo. Y lo que
            viaja dentro es solo quién te ha escrito y a dónde ir, nunca el
            texto. Puedes desactivarlos cuando quieras desde Mi cuenta, o
            retirar el permiso en los ajustes de tu navegador.
          </li>
        </Lista>
        <p>
          No vendemos ni cedemos datos personales a terceros con fines
          comerciales.
        </p>
      </Seccion>

      <Seccion titulo="6. Transferencias internacionales">
        <p>
          Los datos se alojan en <strong>Londres (Reino Unido)</strong>. El
          Reino Unido cuenta con una decisión de adecuación de la Comisión
          Europea, renovada en diciembre de 2025, de modo que la transferencia
          no requiere garantías adicionales.
        </p>
        <p>
          Supabase, Vercel, Cloudflare, Google, Meta y Anthropic son empresas
          estadounidenses que, en determinados supuestos (soporte técnico,
          administración de sistemas), pueden acceder a datos desde fuera del
          Espacio Económico Europeo. Esas transferencias se amparan en las
          cláusulas contractuales tipo de la Comisión Europea o en el marco de
          privacidad de datos UE-EE. UU. según el proveedor.
        </p>
        <p>
          Dos de ellas son distintas de las demás y conviene señalarlas: el
          texto que se manda al proveedor de inteligencia artificial{" "}
          <strong>se trata en Estados Unidos</strong>, y lo que autorizas en
          Instagram se trata donde lo trate Meta, conforme a su propia política.
          Las dos ocurren <strong>solo si usas esas funciones</strong>.
        </p>
      </Seccion>

      <Seccion titulo="7. Tus derechos">
        <p>
          Puedes ejercer en cualquier momento los derechos de acceso,
          rectificación, supresión, oposición, limitación del tratamiento y
          portabilidad, así como retirar tu consentimiento sin que ello afecte a
          la licitud del tratamiento previo.
        </p>
        <p>
          Dos de ellos los puedes ejercer tú directamente y al momento, desde{" "}
          <strong>Perfil → Mi cuenta</strong>:
        </p>
        <Lista>
          <li>
            <strong>Exportar mis datos</strong>, que descarga en un fichero todo
            lo que has creado (portabilidad y acceso).
          </li>
          <li>
            <strong>Borrar mi cuenta</strong>, que elimina tus datos de forma
            irreversible (supresión).
          </li>
        </Lista>
        <p>
          Para el resto, o si prefieres solicitarlo por escrito, escribe a{" "}
          <a href="mailto:info@libbook.es" className="text-[#5B3FE0] hover:underline">info@libbook.es</a>. Responderemos en el plazo de
          un mes, ampliable a dos si la solicitud es compleja. Podemos pedirte
          que acredites tu identidad.
        </p>
        <p>
          Si consideras que no hemos atendido correctamente tu solicitud, puedes
          reclamar ante la Agencia Española de Protección de Datos (
          <a
            href="https://www.aepd.es"
            target="_blank"
            rel="noopener noreferrer"
            className="text-[#5B3FE0] hover:underline"
          >
            aepd.es
          </a>
          ), C/ Jorge Juan 6, 28001 Madrid.
        </p>
      </Seccion>

      <Seccion titulo="8. Seguridad">
        <p>
          Las contraseñas se guardan cifradas, la conexión va siempre por HTTPS
          y el acceso a cada dato se decide en la propia base de datos mediante
          reglas de seguridad por fila, de modo que una petición no autorizada
          no devuelve el dato aunque la pantalla se equivoque. Las fotos de
          perfil se guardan en un almacén privado y se sirven con enlaces
          temporales.
        </p>
        <p>
          Ningún sistema es infalible. Si se produjera una brecha de seguridad
          que suponga un riesgo para tus derechos, te lo comunicaríamos y lo
          notificaríamos a la autoridad de control conforme a los artículos 33 y
          34 del RGPD.
        </p>
      </Seccion>

      <Seccion titulo="9. Menores de edad">
        <p>
          Para registrarte debes tener al menos <strong>14 años</strong>, de
          acuerdo con el artículo 7 de la LOPDGDD. Si tienes menos, necesitas el
          consentimiento de quien ejerza tu patria potestad o tutela. Si
          detectamos una cuenta de un menor de 14 años sin ese consentimiento,
          la eliminaremos.
        </p>
      </Seccion>

      <Seccion titulo="10. Cambios en esta política">
        <p>
          Si esta política cambia de forma sustancial, lo avisaremos dentro de
          la aplicación antes de que el cambio surta efecto. La fecha de la
          última actualización aparece al principio de esta página.
        </p>
        <p>
          Consulta también el{" "}
          <Link href="/aviso-legal" className="text-[#5B3FE0] hover:underline">
            aviso legal
          </Link>
          , la{" "}
          <Link href="/cookies" className="text-[#5B3FE0] hover:underline">
            política de cookies
          </Link>{" "}
          y los{" "}
          <Link href="/terminos" className="text-[#5B3FE0] hover:underline">
            términos y condiciones
          </Link>
          .
        </p>
      </Seccion>
    </PaginaLegal>
  );
}
