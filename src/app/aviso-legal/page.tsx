import type { Metadata } from "next";
import Link from "next/link";
import { Lista, PaginaLegal, Seccion } from "@/components/pagina-legal";

export const metadata: Metadata = {
  title: "Aviso legal · Libbook",
  description: "Información del titular de Libbook, conforme a la LSSI-CE.",  // Pública y pensada para leerse sin cuenta: se sale del noindex
  // por defecto del layout raíz.
  robots: { index: true, follow: true },
};

export default function AvisoLegalPage() {
  return (
    <PaginaLegal
      titulo="Aviso legal"
      entradilla="Quién está detrás de Libbook y en qué condiciones se ofrece este sitio."
    >
      <Seccion titulo="1. Titular del sitio">
        <p>
          En cumplimiento del artículo 10 de la Ley 34/2002, de servicios de la
          sociedad de la información y de comercio electrónico (LSSI-CE), se
          informa de los datos del titular:
        </p>
        <Lista>
          <li>Titular: Manuel Ortega Gallego</li>
          <li>NIF: 44361039L</li>
          <li>Correo de contacto: <a href="mailto:info@libbook.es" className="text-[#5B3FE0] hover:underline">info@libbook.es</a></li>
          <li>Sitio web: libbook.app</li>
        </Lista>
      </Seccion>

      <Seccion titulo="2. Qué es Libbook">
        <p>
          Libbook es una biblioteca personal de lecturas con una capa social
          ligera: permite registrar los libros que lees, llevar un historial de
          lecturas y compartir lo que quieras con las personas que elijas.
        </p>
        <p>
          El servicio se encuentra en fase de <strong>beta cerrada</strong>. Se
          ofrece tal cual, puede contener errores y sus funciones pueden
          cambiar, suspenderse o retirarse sin previo aviso. Las condiciones de
          uso están en los{" "}
          <Link href="/terminos" className="text-[#5B3FE0] hover:underline">
            términos y condiciones
          </Link>
          .
        </p>
        <p>
          Libbook es un proyecto personal y actualmente{" "}
          <strong>no cobra por sus servicios</strong> ni muestra publicidad.
        </p>
      </Seccion>

      <Seccion titulo="3. Condiciones de acceso">
        <p>
          El acceso al sitio es gratuito, salvo el coste de la conexión a
          internet. Para usar la mayoría de las funciones hace falta crear una
          cuenta.
        </p>
        <p>
          Quien accede al sitio se compromete a hacerlo conforme a la ley, a
          este aviso legal y a los términos de uso, y a no emplearlo con fines
          ilícitos o que puedan dañar los derechos de terceros o el
          funcionamiento del servicio.
        </p>
      </Seccion>

      <Seccion titulo="4. Propiedad intelectual e industrial">
        <p>
          El código, el diseño, los textos, la marca &laquo;Libbook&raquo; y las
          ilustraciones del sitio pertenecen al titular o se usan con la
          autorización correspondiente, salvo que se indique otra cosa.
        </p>
        <p>
          Los <strong>datos bibliográficos</strong> (títulos, autores,
          editoriales, años) y las <strong>imágenes de portada</strong> proceden
          de catálogos de terceros, principalmente Google Books y Open Library,
          y pertenecen a sus respectivos titulares. Libbook no mantiene una
          colección propia de portadas: guarda la dirección de cada una en su
          catálogo de origen y, cuando hace falta enseñarla, la sirve a través
          de su servidor con una copia temporal en memoria caché, para que tu
          navegador no tenga que conectarse a terceros. Si eres titular
          de derechos sobre algún contenido y quieres que se retire, escribe a{" "}
          <a href="mailto:info@libbook.es" className="text-[#5B3FE0] hover:underline">info@libbook.es</a>.
        </p>
        <p>
          El contenido que escribes tú —reseñas, notas, comentarios y
          mensajes— sigue siendo tuyo. Lo que ocurre con él está explicado en
          los{" "}
          <Link href="/terminos" className="text-[#5B3FE0] hover:underline">
            términos y condiciones
          </Link>
          .
        </p>
      </Seccion>

      <Seccion titulo="5. Enlaces a sitios de terceros">
        <p>
          Libbook puede mostrar enlaces para comprar un libro en librerías o
          tiendas externas. Esos enlaces se generan automáticamente a partir del
          ISBN o del título y el autor; el titular no controla esos sitios ni
          responde de su contenido, sus precios ni sus condiciones.
        </p>
        <p>
          Los enlaces a Amazon <strong>son enlaces de afiliación</strong>: el
          titular participa en el Programa de Afiliados de Amazon EU y obtiene
          una comisión por las compras que se hagan a través de ellos. El
          precio que paga quien compra es el mismo. Esto se indica también
          junto a los propios enlaces, dentro de la aplicación.
        </p>
        <p>
          Esa comisión no influye en qué libros se muestran ni en qué orden: el
          enlace se genera a partir del ISBN o del título y el autor del libro
          que el usuario ya ha elegido, y no hay ningún libro promocionado.
        </p>
      </Seccion>

      <Seccion titulo="6. Responsabilidad">
        <p>
          El titular no garantiza la disponibilidad continua del sitio ni la
          ausencia de errores, y no responde de los daños derivados de
          interrupciones, fallos técnicos o del uso que los usuarios hagan del
          servicio.
        </p>
        <p>
          Tampoco responde del contenido que publiquen los usuarios. Si
          encuentras contenido ilícito o que incumpla los términos, puedes
          reportar al usuario desde su perfil o escribir a{" "}
          <a href="mailto:info@libbook.es" className="text-[#5B3FE0] hover:underline">info@libbook.es</a>.
        </p>
      </Seccion>

      <Seccion titulo="7. Protección de datos">
        <p>
          El tratamiento de los datos personales se explica en la{" "}
          <Link href="/privacidad" className="text-[#5B3FE0] hover:underline">
            política de privacidad
          </Link>
          , y el uso de cookies y almacenamiento local en la{" "}
          <Link href="/cookies" className="text-[#5B3FE0] hover:underline">
            política de cookies
          </Link>
          .
        </p>
      </Seccion>

      <Seccion titulo="8. Ley aplicable y jurisdicción">
        <p>
          Este aviso legal se rige por la legislación española. Para cualquier
          controversia, las partes se someten a los juzgados y tribunales del
          domicilio del titular, salvo que la normativa de consumidores
          establezca otro fuero, en cuyo caso prevalecerá el que corresponda al
          domicilio del usuario.
        </p>
      </Seccion>
    </PaginaLegal>
  );
}
