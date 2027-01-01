import type { Metadata } from "next";
import Link from "next/link";
import { Lista, PaginaLegal, Seccion } from "@/components/pagina-legal";

export const metadata: Metadata = {
  title: "Términos y condiciones · Libbook",
  description:
    "Condiciones de uso de Libbook: cuenta, contenido, conducta y bajas.",  // Pública y pensada para leerse sin cuenta: se sale del noindex
  // por defecto del layout raíz.
  robots: { index: true, follow: true },
};

export default function TerminosPage() {
  return (
    <PaginaLegal
      titulo="Términos y condiciones"
      entradilla="Las reglas de uso de Libbook. Describen lo que la aplicación hace de verdad hoy, incluido lo que no hace."
    >
      <Seccion titulo="1. Aceptación">
        <p>
          Al crear una cuenta en Libbook aceptas estos términos, el{" "}
          <Link href="/aviso-legal" className="text-[#5B3FE0] hover:underline">
            aviso legal
          </Link>{" "}
          y la{" "}
          <Link href="/privacidad" className="text-[#5B3FE0] hover:underline">
            política de privacidad
          </Link>
          . Si no estás de acuerdo con alguno de ellos, no uses el servicio.
        </p>
        <p>
          El titular del servicio es Manuel Ortega Gallego, cuyos datos
          completos figuran en el aviso legal.
        </p>
      </Seccion>

      <Seccion titulo="2. El servicio, y en qué estado está">
        <p>
          Libbook permite registrar los libros que lees, llevar un historial de
          lecturas y compartir parte de esa actividad con las personas que
          elijas.
        </p>
        <p>
          El servicio está en <strong>beta cerrada</strong>. Esto significa, sin
          rodeos, que puede contener errores, que sus funciones pueden cambiar o
          desaparecer y que podría interrumpirse. Se ofrece{" "}
          <strong>gratuitamente y &laquo;tal cual&raquo;</strong>, sin garantía
          de disponibilidad ni de que los datos no puedan perderse. Te
          recomendamos usar &laquo;Exportar mis datos&raquo; de vez en cuando si
          lo que registras te importa.
        </p>
      </Seccion>

      <Seccion titulo="3. Tu cuenta">
        <Lista>
          <li>
            Debes tener al menos <strong>14 años</strong>. Si eres menor,
            necesitas el permiso de tu madre, padre o tutor.
          </li>
          <li>
            Los datos que facilites deben ser veraces, y eres responsable de
            mantener tu contraseña a salvo y de lo que ocurra con tu cuenta.
          </li>
          <li>
            Una persona, una cuenta. No puedes suplantar a nadie ni usar un
            nombre de usuario que induzca a confusión sobre tu identidad.
          </li>
          <li>
            Puedes cerrar tu cuenta cuando quieras desde{" "}
            <strong>Perfil → Mi cuenta → Borrar mi cuenta</strong>. El borrado
            es inmediato e irreversible.
          </li>
        </Lista>
      </Seccion>

      <Seccion titulo="4. Tu contenido">
        <p>
          Las reseñas, notas, comentarios, mensajes y fotos que subes{" "}
          <strong>siguen siendo tuyos</strong>. No adquirimos su propiedad ni
          los usamos para otra cosa.
        </p>
        <p>
          Al publicarlos nos concedes únicamente la licencia necesaria para
          alojarlos y mostrarlos{" "}
          <strong>a las personas que tú decidas</strong> mediante los controles
          de visibilidad, durante el tiempo que los mantengas publicados. Esa
          licencia es gratuita, no exclusiva y termina cuando borras el
          contenido o la cuenta.
        </p>
        <p>
          <strong>
            Conviene saber qué significa publicar algo en abierto.
          </strong>{" "}
          Desde el 31 de diciembre de 2026 tu perfil y lo que registras nacen{" "}
          <strong>públicos</strong>: una reseña pública la puede leer
          cualquiera, también quien no tiene cuenta en Libbook, puede aparecer
          en buscadores y puede ser copiada o citada fuera de aquí, cosa que
          nosotros no podemos impedir. Si la cambias a{" "}
          <strong>Seguidores</strong> o a <strong>Privado</strong>, o la
          borras, deja de mostrarse desde ese momento, pero no podemos
          deshacer lo que alguien ya haya visto o guardado. Lo que no se
          publica nunca, en ningún caso, son tus{" "}
          <strong>notas personales</strong>.
        </p>
        <p>
          Eres responsable de lo que publicas. Garantizas que tienes derecho a
          hacerlo y que no infringe derechos de terceros.
        </p>
      </Seccion>

      <Seccion titulo="5. Conducta: lo que no se puede hacer">
        <Lista>
          <li>
            Publicar contenido ilícito, difamatorio, que incite al odio o a la
            violencia, o que acose a alguien.
          </li>
          <li>Suplantar a otra persona o fingir una relación que no existe.</li>
          <li>
            Publicar datos personales de terceros sin su consentimiento.
          </li>
          <li>
            Extraer datos de forma automatizada, enumerar usuarios o intentar
            acceder a contenido que no te han compartido.
          </li>
          <li>
            Interferir en el funcionamiento del servicio o sortear sus medidas
            de seguridad.
          </li>
          <li>
            Usar los mensajes directos para enviar publicidad no solicitada.
          </li>
        </Lista>
      </Seccion>

      <Seccion titulo="6. Moderación: qué hay y qué no">
        <p>
          Conviene ser claro, porque afecta a lo que puedes esperar:{" "}
          <strong>
            no hay moderación previa ni revisión sistemática del contenido
          </strong>
          . Nadie lee los comentarios ni los mensajes antes de que se publiquen,
          y no existe un sistema de reporte de comentarios o de mensajes
          concretos.
        </p>
        <p>Las herramientas con las que cuentas son estas:</p>
        <Lista>
          <li>
            <strong>Bloquear</strong> a una persona, que deja de ver todo lo
            tuyo, incluido lo público, y en ambos sentidos.
          </li>
          <li>
            <strong>Reportar</strong> a un usuario desde su perfil, indicando el
            motivo. Los reportes los revisa el titular manualmente.
          </li>
          <li>
            <strong>Borrar</strong> tus propios comentarios y mensajes, y
            cualquier comentario que te hayan dejado en tu propia actividad.
          </li>
        </Lista>
        <p>
          El titular puede retirar contenido o suspender una cuenta que incumpla
          estos términos o la ley, con aviso previo cuando sea razonablemente
          posible, y sin él cuando el incumplimiento sea grave o manifiestamente
          ilícito. Si crees que una retirada ha sido un error, escribe a{" "}
          <a href="mailto:info@libbook.es" className="text-[#5B3FE0] hover:underline">info@libbook.es</a>.
        </p>
      </Seccion>

      <Seccion titulo="7. Catálogo de libros y enlaces de compra">
        <p>
          Los datos bibliográficos y las portadas proceden de catálogos
          externos, principalmente Google Books y Open Library. Pueden contener
          errores, estar incompletos o atribuir mal una obra; no garantizamos su
          exactitud.
        </p>
        <p>
          Cuando cuentas una lectura con tus palabras, o traes tus reseñas de
          Instagram, la aplicación <strong>propone</strong> una ficha leyendo
          ese texto con una herramienta automática. Es una propuesta y{" "}
          <strong>puede equivocarse</strong>: por eso no se guarda nada hasta
          que la revisas, la corriges si hace falta y la apruebas. Lo que
          apruebas pasa a ser tuyo y se rige por el apartado 4.
        </p>
        <p>
          Los enlaces para comprar un libro llevan a tiendas de terceros, ajenas
          al titular. Los de Amazon{" "}
          <strong>son enlaces de afiliación</strong> y generan una comisión
          para el titular, sin coste adicional para quien compra. La compra se
          rige por las condiciones de esa tienda, no por estos términos.
        </p>
      </Seccion>

      <Seccion titulo="8. Responsabilidad">
        <p>
          El servicio se presta sin garantías de disponibilidad, ausencia de
          errores o conservación de los datos. El titular no responde de los
          daños derivados del uso del servicio, de su interrupción, de la
          pérdida de datos ni del contenido publicado por otros usuarios, salvo
          en los casos en que la ley no permita excluir esa responsabilidad.
        </p>
        <p>
          Nada en estos términos limita los derechos que te correspondan como
          consumidor conforme a la normativa española y de la Unión Europea.
        </p>
      </Seccion>

      <Seccion titulo="9. Cambios y finalización">
        <p>
          Estos términos pueden modificarse. Si el cambio es sustancial, se
          avisará dentro de la aplicación antes de que surta efecto; si sigues
          usando el servicio después, se entenderá que lo aceptas.
        </p>
        <p>
          El titular puede suspender o cerrar el servicio, total o parcialmente,
          avisando con una antelación razonable y dándote la oportunidad de
          exportar tus datos.
        </p>
      </Seccion>

      <Seccion titulo="10. Ley aplicable y resolución de conflictos">
        <p>
          Estos términos se rigen por la legislación española. Si eres
          consumidor, podrás acudir a los tribunales de tu domicilio y recurrir
          a la plataforma de resolución de litigios en línea de la Comisión
          Europea. En los demás casos, las partes se someten a los juzgados del
          domicilio del titular.
        </p>
      </Seccion>
    </PaginaLegal>
  );
}
