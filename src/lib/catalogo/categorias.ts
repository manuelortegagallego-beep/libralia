// Traducción de las categorías que vienen del catálogo externo a nuestra lista
// cerrada de géneros (supabase/seed.sql).
//
// Google Books y Open Library devuelven etiquetas en inglés, con vocabularios
// distintos y bastante ruido: Google usa BISAC con barras ("Fiction / Science
// Fiction / General") y Open Library mezcla género, tema, idioma y formato
// ("Accessible book", "Translations into English", "nyt:bestseller").
//
// Este diccionario es el único sitio donde vive esa traducción, para que la
// misma etiqueta dé siempre el mismo género. Lo que no esté aquí se descarta:
// preferimos un libro sin categoría a un libro mal categorizado. Si falta
// alguna etiqueta frecuente, se añade aquí y a partir de ese momento vale para
// todas las altas nuevas.
//
// NO es una normalización con IA: eso sigue siendo fase 4 (CLAUDE.md §6). Esto
// es una tabla fija y predecible.

// Las claves están normalizadas: minúsculas, sin acentos y con cualquier signo
// convertido en un espacio. Así "Biography & Autobiography" se busca como
// "biography autobiography" y "Comic books, strips, etc." como
// "comic books strips etc".
const TRADUCCIONES: Record<string, string> = {
  // --- Narrativa general -------------------------------------------------
  fiction: 'novela',
  'fiction general': 'novela',
  'general fiction': 'novela',
  'fiction literary': 'novela',
  'literary fiction': 'novela',
  literary: 'novela',
  'spanish fiction': 'novela',
  'fiction in spanish': 'novela',
  'latin american fiction': 'novela',
  'historical fiction': 'novela',
  'fiction historical': 'novela',
  'domestic fiction': 'novela',
  'psychological fiction': 'novela',
  'adventure stories': 'novela',
  'fiction action adventure': 'novela',
  novel: 'novela',
  novela: 'novela',
  novelas: 'novela',
  ficcion: 'novela',
  narrativa: 'novela',
  literatura: 'novela',

  // --- Cuento y relato ---------------------------------------------------
  'short stories': 'cuento',
  'fiction short stories': 'cuento',
  'fiction short stories single author': 'cuento',
  'short story': 'cuento',
  'spanish short stories': 'cuento',
  tales: 'cuento',
  cuento: 'cuento',
  cuentos: 'cuento',
  relato: 'cuento',
  relatos: 'cuento',

  // --- Poesía ------------------------------------------------------------
  poetry: 'poesia',
  'poetry general': 'poesia',
  'spanish poetry': 'poesia',
  poems: 'poesia',
  verse: 'poesia',
  poesia: 'poesia',
  poemas: 'poesia',

  // --- Teatro ------------------------------------------------------------
  drama: 'teatro',
  'drama general': 'teatro',
  'spanish drama': 'teatro',
  plays: 'teatro',
  theater: 'teatro',
  'performing arts theater': 'teatro',
  teatro: 'teatro',
  'obras de teatro': 'teatro',

  // --- Ensayo y no ficción de prosa --------------------------------------
  essays: 'ensayo',
  // Es lo que Google devuelve para ensayo y antología ("El infinito en un
  // junco" sale así).
  'literary collections': 'ensayo',
  'literary collections essays': 'ensayo',
  'literary criticism': 'ensayo',
  'literary criticism general': 'ensayo',
  'social science': 'ensayo',
  'political science': 'ensayo',
  'business economics': 'ensayo',
  religion: 'ensayo',
  'language arts disciplines': 'ensayo',
  ensayo: 'ensayo',
  ensayos: 'ensayo',
  'critica literaria': 'ensayo',

  // --- Biografía y memorias ----------------------------------------------
  biography: 'biografia',
  'biography autobiography': 'biografia',
  'biography autobiography general': 'biografia',
  'biography autobiography personal memoirs': 'biografia',
  'personal memoirs': 'biografia',
  autobiography: 'biografia',
  memoirs: 'biografia',
  memoir: 'biografia',
  diaries: 'biografia',
  biografia: 'biografia',
  biografias: 'biografia',
  memorias: 'biografia',

  // --- Historia ----------------------------------------------------------
  history: 'historia',
  'history general': 'historia',
  'world history': 'historia',
  'military history': 'historia',
  'history europe': 'historia',
  'history europe spain portugal': 'historia',
  'spain history': 'historia',
  historia: 'historia',
  'historia de espana': 'historia',

  // --- Ciencia ficción ---------------------------------------------------
  'science fiction': 'ciencia-ficcion',
  'fiction science fiction': 'ciencia-ficcion',
  'fiction science fiction general': 'ciencia-ficcion',
  'science fiction fantasy': 'ciencia-ficcion',
  'science fiction and fantasy': 'ciencia-ficcion',
  'juvenile fiction science fiction': 'ciencia-ficcion',
  'space opera': 'ciencia-ficcion',
  dystopian: 'ciencia-ficcion',
  dystopias: 'ciencia-ficcion',
  'ciencia ficcion': 'ciencia-ficcion',
  distopia: 'ciencia-ficcion',

  // --- Fantasía ----------------------------------------------------------
  fantasy: 'fantasia',
  'fantasy fiction': 'fantasia',
  'fiction fantasy': 'fantasia',
  'fiction fantasy general': 'fantasia',
  'fiction fantasy epic': 'fantasia',
  'fantasy and magic': 'fantasia',
  'fantasy magic': 'fantasia',
  'epic fantasy': 'fantasia',
  'magic fiction': 'fantasia',
  wizards: 'fantasia',
  fantasia: 'fantasia',

  // --- Novela negra y policíaca ------------------------------------------
  'mystery detective': 'novela-negra',
  'fiction mystery detective': 'novela-negra',
  'fiction mystery detective general': 'novela-negra',
  'detective and mystery stories': 'novela-negra',
  mystery: 'novela-negra',
  'mystery fiction': 'novela-negra',
  thriller: 'novela-negra',
  thrillers: 'novela-negra',
  'fiction thrillers': 'novela-negra',
  'fiction thrillers suspense': 'novela-negra',
  suspense: 'novela-negra',
  'fiction crime': 'novela-negra',
  'crime fiction': 'novela-negra',
  'true crime': 'novela-negra',
  'noir fiction': 'novela-negra',
  'novela negra': 'novela-negra',
  policiaca: 'novela-negra',
  'novela policiaca': 'novela-negra',
  'misterio ficcion': 'novela-negra',

  // --- Terror ------------------------------------------------------------
  horror: 'terror',
  'horror tales': 'terror',
  'fiction horror': 'terror',
  'horror fiction': 'terror',
  'ghost stories': 'terror',
  terror: 'terror',
  'novela de terror': 'terror',

  // --- Novela romántica --------------------------------------------------
  romance: 'romantica',
  'fiction romance': 'romantica',
  'fiction romance general': 'romantica',
  'love stories': 'romantica',
  'romance fiction': 'romantica',
  romantica: 'romantica',
  'novela romantica': 'romantica',

  // --- Infantil ----------------------------------------------------------
  'juvenile fiction': 'infantil',
  'juvenile nonfiction': 'infantil',
  'juvenile literature': 'infantil',
  'children s fiction': 'infantil',
  'childrens fiction': 'infantil',
  'children s stories': 'infantil',
  'children s books': 'infantil',
  'picture books for children': 'infantil',
  'fairy tales': 'infantil',
  infantil: 'infantil',
  'literatura infantil': 'infantil',
  'cuentos infantiles': 'infantil',
  'cuentos de hadas': 'infantil',

  // --- Juvenil -----------------------------------------------------------
  'young adult fiction': 'juvenil',
  'young adult nonfiction': 'juvenil',
  'young adult literature': 'juvenil',
  'young adult': 'juvenil',
  'teenage fiction': 'juvenil',
  juvenil: 'juvenil',
  'literatura juvenil': 'juvenil',

  // --- Cómic y novela gráfica --------------------------------------------
  'comics graphic novels': 'comic',
  'comics graphic novels general': 'comic',
  'comic books strips etc': 'comic',
  'graphic novels': 'comic',
  comics: 'comic',
  comic: 'comic',
  manga: 'comic',
  'novela grafica': 'comic',
  historieta: 'comic',
  tebeo: 'comic',

  // --- Divulgación científica --------------------------------------------
  science: 'divulgacion',
  'science general': 'divulgacion',
  'popular science': 'divulgacion',
  nature: 'divulgacion',
  mathematics: 'divulgacion',
  'technology engineering': 'divulgacion',
  medical: 'divulgacion',
  psychology: 'divulgacion',
  astronomy: 'divulgacion',
  biology: 'divulgacion',
  physics: 'divulgacion',
  computers: 'divulgacion',
  ciencia: 'divulgacion',
  'divulgacion cientifica': 'divulgacion',

  // --- Filosofía ---------------------------------------------------------
  philosophy: 'filosofia',
  'philosophy general': 'filosofia',
  ethics: 'filosofia',
  filosofia: 'filosofia',
  etica: 'filosofia',

  // --- Clásicos ----------------------------------------------------------
  classics: 'clasico',
  'fiction classics': 'clasico',
  'classic literature': 'clasico',
  'classical literature': 'clasico',
  clasicos: 'clasico',
  'literatura clasica': 'clasico',
}

// Cuando una etiqueta da varios géneros nos quedamos con los más informativos:
// "Fiction / Science Fiction" vale más como "Ciencia ficción" que como
// "Novela". Esta lista es ese orden; lo que no esté, va al final.
const ESPECIFICIDAD = [
  'ciencia-ficcion',
  'fantasia',
  'novela-negra',
  'terror',
  'romantica',
  'comic',
  'poesia',
  'teatro',
  'cuento',
  'biografia',
  'historia',
  'filosofia',
  'divulgacion',
  'ensayo',
  'infantil',
  'juvenil',
  'clasico',
  'novela',
]

// Tres como mucho: una ficha con diez chips no dice nada, y las etiquetas con
// barras ("Fiction / Fantasy / Epic") dan varias cada una.
const MAXIMO = 3

export function normalizarEtiqueta(texto: string): string {
  return texto
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()
}

// Traduce las etiquetas del proveedor a slugs de nuestra lista cerrada.
// Devuelve como mucho MAXIMO, de más específico a menos.
export function generosDesdeCategorias(etiquetas: string[]): string[] {
  const encontrados = new Set<string>()

  for (const etiqueta of etiquetas) {
    if (typeof etiqueta !== 'string') continue

    // Google las manda como "Fiction / Science Fiction / General": se prueba
    // la etiqueta entera y además cada tramo, porque la buena suele ser el
    // tramo del medio.
    const trozos = [etiqueta, ...etiqueta.split('/')]

    for (const trozo of trozos) {
      const clave = normalizarEtiqueta(trozo)
      if (!clave) continue
      const slug = TRADUCCIONES[clave]
      if (slug) encontrados.add(slug)
    }
  }

  return [...encontrados]
    .sort((a, b) => indiceEspecificidad(a) - indiceEspecificidad(b))
    .slice(0, MAXIMO)
}

function indiceEspecificidad(slug: string): number {
  const i = ESPECIFICIDAD.indexOf(slug)
  return i === -1 ? ESPECIFICIDAD.length : i
}
