// Sacar de un texto qué libro es (29-12-2026; deja de ser solo de Instagram
// el 30-12-2026).
//
// DOS ENTRADAS, UNA SALIDA. El texto puede ser el pie de foto de una
// publicación de Instagram o una frase que la persona escribió o DICTÓ en la
// aplicación ("he leído el quijote de cervantes, le doy 4 estrellas"). Son muy
// distintos de leer —uno trae hashtags y emojis, el otro muletillas y la
// puntuación que deje el teclado al dictar— así que cada uno tiene sus
// instrucciones, pero el esquema de salida es EL MISMO: así la cola, la
// pantalla de revisión y el formulario no tienen que distinguirlos.
//
// ESTO ABRE LA FASE 4 DE §8, y se rige por §6: un LLM NO es fuente de datos
// bibliográficos. Lo que sale de aquí es una PROPUESTA que el usuario ve y
// corrige en pantalla; el libro de verdad se busca después en el catálogo
// propio y en Google Books, y si se encuentra, GANA EL CATÁLOGO. El modelo
// solo aporta por dónde buscar.
//
// MODELO: Claude Haiku 5.5, que es el barato. Esto es extracción, no
// criterio, y lo decide el plan aprobado el 29-12-2026.
//
// SIN SDK, con `fetch` a pelo, y es deliberado: §2 pide avisar antes de
// añadir una dependencia y esto se escribió de madrugada. Una sola llamada
// con un cuerpo JSON no justifica traerse un paquete entero sin consultar.
// Si algún día hacen falta reintentos, streaming o herramientas, se propone
// `@anthropic-ai/sdk` y se cambia.
//
// SI NO HAY CLAVE, NO FALLA: devuelve propuestas vacías y la pantalla pide
// los datos a mano. Es la misma decisión que con los avisos push, donde sin
// configurar el vault la función no hace nada en vez de tumbar el alta.

const MODELO = 'claude-haiku-5-5'
const API = 'https://api.anthropic.com/v1/messages'

export type PropuestaLibro = {
  // Si el modelo cree que esa publicación habla de un libro concreto. Un
  // bookstagram tiene además fotos de cafés, sorteos y hilos sueltos.
  esResena: boolean
  titulo: string | null
  autor: string | null
  // Sobre 5, en medios puntos, como el resto de la app.
  valoracion: number | null
  // El texto limpio de la reseña: sin hashtags, sin menciones y sin la
  // llamada a seguir la cuenta.
  resena: string | null
  spoilers: boolean
  // El año de lectura, si el texto lo dice ("lo leí en el 2024"). NO se
  // convierte aquí en una fecha: `finished_on` es una fecha y un año no lo
  // es (§5.7, una fecha inventada ensucia las estadísticas por año). Quien
  // lo use propone el 31 de diciembre con el día a la vista, para que se
  // pueda quitar.
  anio: number | null
}

// NO HAY "PROPUESTA VACIA", y esa es la correccion del 30-12-2026. Antes,
// cuando no se podia extraer —sin clave, respuesta ilegible, error de red—
// se devolvia un objeto con `esResena: false`, y el importador lo leia como
// "el modelo dice que esto no es una resena" y lo DESCARTABA. Pero sin
// modelo no hay opinion: "no se" y "no es una resena" no son lo mismo.
// Ahora esos casos devuelven `null`, que el importador deja en pendiente
// para que lo decida la persona. Costo las 45 primeras publicaciones de la
// beta, que entraron descartadas sin que nadie las mirara.

const INSTRUCCIONES = `Eres un ayudante que lee publicaciones de Instagram sobre libros y extrae de cada una qué libro es.

Para CADA publicación que te den, devuelve un objeto con estos campos:
- "esResena": true solo si la publicación habla de UN libro concreto que la persona ha leído o está leyendo. false si es un sorteo, una foto sin reseña, un anuncio, una lista de varios libros sin uno principal, o cualquier cosa que no sea una reseña.
- "titulo": el título del libro, sin subtítulo ni colección. null si no se puede saber.
- "autor": nombre del autor tal como se escriba. null si no aparece.
- "valoracion": número del 0 al 5, en medios puntos (3, 3.5, 4...), si la publicación da una nota explícita (estrellas, "4/5", "le doy un 8" sobre 10 conviértelo a 4). null si no la da. NO te la inventes a partir del tono.
- "resena": el texto de la opinión, limpio: quita hashtags, menciones con @, emojis decorativos del final y las llamadas a seguir la cuenta o visitar el enlace de la bio. Conserva lo que dice del libro, con sus palabras. null si no hay opinión.
- "spoilers": true si el texto cuenta el final o un giro importante.
- "anio": el año en que dice haberlo leído ("lo leí en el 2024", "me lo acabé en verano del 22" -> 2022), como número de cuatro cifras. null si no lo dice. NO es el año de publicación del libro.

REGLAS IMPORTANTES:
- No inventes títulos ni autores. Si dudas, pon null. Un dato equivocado es peor que ninguno, porque se guardará como si fuera cierto.
- No traduzcas el título: déjalo como esté escrito.
- Responde SOLO con un array JSON, sin texto alrededor y sin bloques de código. Un objeto por publicación, en el mismo orden en que te las dan.`

const INSTRUCCIONES_DICTADO = `Una persona te cuenta con sus propias palabras un libro que ha leído. Extrae de ahí la ficha.

El texto puede venir DICTADO por voz, así que espera muletillas, frases sin terminar, puntuación rara, números escritos con letra ("cuatro estrellas", "le doy un ocho") y palabras mal transcritas. Entiéndelo igual.

Devuelve un array JSON con UN solo objeto, con estos campos:
- "esResena": true si cuenta algo de un libro concreto. false solo si el texto no habla de ningún libro.
- "titulo": el título del libro. Si lo dice de forma coloquial ("el quijote", "los pilares"), escribe el título tal como se conoce ("El Quijote", "Los pilares de la Tierra"). null si no se puede saber.
- "autor": el autor, si lo menciona. Si solo dice el apellido ("de cervantes", "de follett"), devuelve ese apellido. null si no aparece.
- "valoracion": del 0 al 5 en medios puntos. Convierte lo que diga: "cuatro estrellas" -> 4, "un ocho sobre diez" -> 4, "nueve de diez" -> 4.5, "medio punto menos de cinco" -> 4.5. null si no da ninguna nota. NO te la inventes a partir del tono.
- "resena": lo que opina del libro, con SUS palabras, quitando la parte en que dice el título, el autor, la nota y la fecha. Arregla la puntuación y las mayúsculas, porque viene de un dictado, pero NO lo reescribas ni lo mejores ni lo alargues. null si solo dice que lo ha leído.
- "spoilers": true si cuenta el final o un giro importante.
- "anio": el año en que dice haberlo leído ("lo leí en el 2024", "me lo acabé en verano del 22" -> 2022), como número de cuatro cifras. null si no lo dice. NO es el año de publicación.

REGLAS IMPORTANTES:
- No inventes títulos ni autores. Si dudas, pon null. Un dato equivocado es peor que ninguno, porque se guardará como si fuera cierto.
- No traduzcas el título.
- Responde SOLO con el array JSON, sin texto alrededor y sin bloques de código.`

function parsearRespuesta(texto: string, cuantas: number): (PropuestaLibro | null)[] {
  // El modelo puede envolver el JSON en un bloque de código aunque se le pida
  // que no. Se busca el array y se ignora lo de alrededor.
  const inicio = texto.indexOf('[')
  const fin = texto.lastIndexOf(']')
  if (inicio === -1 || fin <= inicio) return Array(cuantas).fill(null)

  try {
    const crudo = JSON.parse(texto.slice(inicio, fin + 1)) as unknown
    if (!Array.isArray(crudo)) return Array(cuantas).fill(null)

    return Array.from({ length: cuantas }, (_, i) => {
      const o = crudo[i] as Record<string, unknown> | undefined
      if (!o) return null

      const nota = typeof o.valoracion === 'number' ? o.valoracion : null
      return {
        esResena: o.esResena === true,
        titulo: typeof o.titulo === 'string' && o.titulo.trim() ? o.titulo.trim() : null,
        autor: typeof o.autor === 'string' && o.autor.trim() ? o.autor.trim() : null,
        // Se acota en el cliente además de pedirlo en el prompt: lo que
        // vuelve de un modelo es entrada sin validar como cualquier otra.
        valoracion:
          nota !== null && nota >= 0 && nota <= 5 ? Math.round(nota * 2) / 2 : null,
        resena: typeof o.resena === 'string' && o.resena.trim() ? o.resena.trim() : null,
        spoilers: o.spoilers === true,
        // Acotado aquí además de pedirlo en el prompt, como la valoración.
        // El tope de arriba es el año que viene: alguien puede estar leyendo
        // algo en Nochevieja y contarlo con el año ya cambiado.
        anio:
          typeof o.anio === 'number' && o.anio >= 1000 && o.anio <= new Date().getFullYear() + 1
            ? Math.trunc(o.anio)
            : null,
      }
    })
  } catch {
    return Array(cuantas).fill(null)
  }
}

// El trabajo común de las dos entradas: una llamada, un parseo.
async function pedirAlModelo(
  instrucciones: string,
  entrada: string,
  cuantas: number
): Promise<(PropuestaLibro | null)[]> {
  const clave = process.env.ANTHROPIC_API_KEY
  if (!clave) return Array(cuantas).fill(null)

  try {
    const respuesta = await fetch(API, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        'x-api-key': clave,
        'anthropic-version': '2023-06-01',
      },
      body: JSON.stringify({
        model: MODELO,
        max_tokens: 4096,
        system: instrucciones,
        // Extracción, no razonamiento: el esfuerzo bajo es más barato y aquí
        // no compra nada.
        thinking: { type: 'disabled' },
        output_config: { effort: 'low' },
        messages: [{ role: 'user', content: entrada }],
      }),
      cache: 'no-store',
    })

    if (!respuesta.ok) return Array(cuantas).fill(null)

    const cuerpo = (await respuesta.json()) as {
      content?: Array<{ type: string; text?: string }>
    }
    const texto = (cuerpo.content ?? [])
      .filter((b) => b.type === 'text')
      .map((b) => b.text ?? '')
      .join('')

    return parsearRespuesta(texto, cuantas)
  } catch {
    // Que el modelo no conteste no puede impedir importar: las publicaciones
    // ya están encoladas y se revisan a mano.
    return Array(cuantas).fill(null)
  }
}

// Varias publicaciones de Instagram en UNA llamada: son textos cortos y
// mandarlas de una en una multiplicaría por N el coste fijo del prompt.
export async function extraerLibros(captions: string[]): Promise<(PropuestaLibro | null)[]> {
  if (captions.length === 0) return []

  const publicaciones = captions
    .map((c, i) => `--- Publicación ${i + 1} ---\n${c.slice(0, 2000)}`)
    .join('\n\n')

  return pedirAlModelo(INSTRUCCIONES, publicaciones, captions.length)
}

// Lo que una persona cuenta de un libro con sus palabras, escrito o dictado.
//
// UNA SOLA, no un array: aquí no hay lote que agrupar, y además se decidió el
// 30-12-2026 que una frase habla de UN libro. Devuelve null cuando el modelo
// no sabe o no hay clave, igual que la otra: "no sé" no es "no es una reseña".
export async function extraerDeTexto(texto: string): Promise<PropuestaLibro | null> {
  const limpio = texto.trim()
  if (!limpio) return null

  const propuestas = await pedirAlModelo(INSTRUCCIONES_DICTADO, limpio.slice(0, 2000), 1)
  return propuestas[0] ?? null
}
