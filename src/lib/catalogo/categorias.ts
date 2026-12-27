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
  'domestic fiction': 'novela',
  'psychological fiction': 'novela',
  novel: 'novela',
  novela: 'novela',
  novelas: 'novela',
  ficcion: 'novela',
  narrativa: 'novela',
  literatura: 'novela',

  // --- Novela histórica ---------------------------------------------------
  // Hasta el 27-12-2026 estas tres iban a 'novela', porque no existía la
  // categoría. Era la causa de que «Novela» fuese el 54 % de las filas:
  // Falcones, Posteguillo, Asensi, Follett y Maeso de la Torre caían ahí.
  'historical fiction': 'novela-historica',
  'fiction historical': 'novela-historica',
  'fiction historical general': 'novela-historica',
  'fiction historical medieval': 'novela-historica',
  'fiction historical ancient': 'novela-historica',
  'historical novel': 'novela-historica',
  'novela historica': 'novela-historica',

  // --- Aventuras ----------------------------------------------------------
  'adventure stories': 'aventuras',
  'fiction action adventure': 'aventuras',
  'action adventure': 'aventuras',
  'sea stories': 'aventuras',
  aventuras: 'aventuras',
  'novela de aventuras': 'aventuras',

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
  'fiction crime': 'novela-negra',
  'crime fiction': 'novela-negra',
  'true crime': 'novela-negra',
  'noir fiction': 'novela-negra',
  'novela negra': 'novela-negra',
  policiaca: 'novela-negra',
  'novela policiaca': 'novela-negra',
  'misterio ficcion': 'novela-negra',

  // --- Thriller y suspense ------------------------------------------------
  // Hasta el 27-12-2026 caían en 'novela-negra'. Se separan porque no son lo
  // mismo: «El silencio de los corderos» no es una novela de detectives.
  thriller: 'thriller',
  thrillers: 'thriller',
  'fiction thrillers': 'thriller',
  'fiction thrillers general': 'thriller',
  'fiction thrillers suspense': 'thriller',
  'fiction thrillers psychological': 'thriller',
  'fiction thrillers espionage': 'thriller',
  suspense: 'thriller',
  'suspense fiction': 'thriller',
  'espionage fiction': 'thriller',
  'spy stories': 'thriller',
  suspenso: 'thriller',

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
  'fiction romance historical': 'romantica',
  'love stories': 'romantica',
  'romance fiction': 'romantica',
  romantica: 'romantica',
  'novela romantica': 'romantica',

  // --- Erótica ------------------------------------------------------------
  'fiction erotica': 'erotica',
  'fiction erotica general': 'erotica',
  erotica: 'erotica',
  erotic: 'erotica',
  'literatura erotica': 'erotica',

  // --- Humor --------------------------------------------------------------
  humor: 'humor',
  'humor general': 'humor',
  'fiction humorous': 'humor',
  'fiction humorous general': 'humor',
  'humorous stories': 'humor',
  satire: 'humor',
  comedy: 'humor',

  // --- Infantil ----------------------------------------------------------
  //
  // OJO: 'juvenile fiction', 'juvenile nonfiction' y 'juvenile literature'
  // ESTABAN AQUÍ y se quitaron el 27-12-2026. Google usa «Juvenile Fiction»
  // como cajón BISAC para casi todo lo que no etiqueta como adulto, así que
  // esa línea marcaba como infantiles «Patria», «Cometas en el cielo», «Un
  // mundo sin fin», «Novela de ajedrez» y «Los asquerosos». Medido: de los 7
  // libros «Infantil» que alguien tenía en su biblioteca, 6 estaban mal.
  //
  // Es la regla de la cabecera de este fichero aplicada: mejor un libro sin
  // categoría que un libro mal categorizado. Las etiquetas específicas que
  // empiezan por "juvenile" (ver 'juvenile fiction science fiction' arriba)
  // SÍ se quedan: ahí Google aporta información de verdad.
  'children s fiction': 'infantil',
  'childrens fiction': 'infantil',
  'children s stories': 'infantil',
  'children s books': 'infantil',
  'picture books for children': 'infantil',
  'fairy tales': 'infantil',
  'fairy tales folklore': 'infantil',
  'fairy tales folklore general': 'infantil',
  // Subcategorias de "juvenile" que SI son fiables: dicen de que va el
  // libro, no solo que Google no lo etiqueto como adulto.
  'juvenile fiction fairy tales folklore': 'infantil',
  'juvenile fiction readers chapter books': 'infantil',
  'juvenile fiction readers beginner': 'infantil',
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
  mathematics: 'divulgacion',
  astronomy: 'divulgacion',
  biology: 'divulgacion',
  physics: 'divulgacion',
  ciencia: 'divulgacion',
  'divulgacion cientifica': 'divulgacion',

  // --- Filosofía ---------------------------------------------------------
  philosophy: 'filosofia',
  'philosophy general': 'filosofia',
  ethics: 'filosofia',
  filosofia: 'filosofia',
  etica: 'filosofia',

  // --- Psicología ---------------------------------------------------------
  // Iba a 'divulgacion' hasta el 27-12-2026, que no es lo mismo.
  psychology: 'psicologia',
  'psychology general': 'psicologia',
  'psychology psychotherapy': 'psicologia',
  psicologia: 'psicologia',

  // --- Autoayuda y desarrollo personal ------------------------------------
  'self help': 'autoayuda',
  'self help general': 'autoayuda',
  'self help personal growth': 'autoayuda',
  'self help motivational inspirational': 'autoayuda',
  'personal growth': 'autoayuda',
  motivational: 'autoayuda',
  autoayuda: 'autoayuda',
  'desarrollo personal': 'autoayuda',
  'crecimiento personal': 'autoayuda',

  // --- Salud y bienestar --------------------------------------------------
  medical: 'salud',
  'medical general': 'salud',
  'health fitness': 'salud',
  'health fitness general': 'salud',
  health: 'salud',
  salud: 'salud',
  nutricion: 'salud',

  // --- Religión y espiritualidad ------------------------------------------
  // Iba a 'ensayo' hasta el 27-12-2026.
  religion: 'religion',
  'religion general': 'religion',
  'body mind spirit': 'religion',
  spirituality: 'religion',
  theology: 'religion',
  bible: 'religion',
  espiritualidad: 'religion',

  // --- Política y actualidad ----------------------------------------------
  // Iba a 'ensayo' hasta el 27-12-2026.
  'political science': 'politica',
  'political science general': 'politica',
  politics: 'politica',
  'current events': 'politica',
  'journalism': 'politica',
  politica: 'politica',
  'actualidad': 'politica',

  // --- Empresa y economía -------------------------------------------------
  // Iba a 'ensayo' hasta el 27-12-2026.
  'business economics': 'empresa',
  'business economics general': 'empresa',
  business: 'empresa',
  economics: 'empresa',
  management: 'empresa',
  economia: 'empresa',
  empresa: 'empresa',

  // --- Viajes -------------------------------------------------------------
  travel: 'viajes',
  'travel general': 'viajes',
  'travel essays travelogues': 'viajes',
  'voyages and travels': 'viajes',
  'description and travel': 'viajes',
  viajes: 'viajes',
  'libros de viajes': 'viajes',

  // --- Cocina -------------------------------------------------------------
  cooking: 'cocina',
  'cooking general': 'cocina',
  'cooking regional ethnic': 'cocina',
  cookbooks: 'cocina',
  gastronomy: 'cocina',
  cocina: 'cocina',
  gastronomia: 'cocina',
  recetas: 'cocina',

  // --- Arte y fotografía --------------------------------------------------
  art: 'arte',
  'art general': 'arte',
  'art history': 'arte',
  photography: 'arte',
  architecture: 'arte',
  design: 'arte',
  arte: 'arte',
  fotografia: 'arte',
  arquitectura: 'arte',

  // --- Deporte ------------------------------------------------------------
  'sports recreation': 'deporte',
  'sports recreation general': 'deporte',
  sports: 'deporte',
  deporte: 'deporte',
  deportes: 'deporte',

  // --- Educación y pedagogía ----------------------------------------------
  education: 'educacion',
  'education general': 'educacion',
  'education teaching methods materials': 'educacion',
  teaching: 'educacion',
  pedagogy: 'educacion',
  educacion: 'educacion',
  pedagogia: 'educacion',
  'family relationships': 'educacion',

  // --- Naturaleza y medio ambiente ----------------------------------------
  // Iba a 'divulgacion' hasta el 27-12-2026.
  nature: 'naturaleza',
  'nature general': 'naturaleza',
  'nature environmental conservation protection': 'naturaleza',
  ecology: 'naturaleza',
  naturaleza: 'naturaleza',
  'medio ambiente': 'naturaleza',

  // --- Tecnología e informática -------------------------------------------
  // Iban a 'divulgacion' hasta el 27-12-2026.
  computers: 'tecnologia',
  'computers general': 'tecnologia',
  'technology engineering': 'tecnologia',
  'technology engineering general': 'tecnologia',
  programming: 'tecnologia',
  informatica: 'tecnologia',
  tecnologia: 'tecnologia',

  // --- Clásicos -----------------------------------------------------------
  // Transversal: convive con el género real y nunca debería ser la única
  // categoría de un libro (CLAUDE.md §12). Por eso va casi al final de
  // ESPECIFICIDAD, para no ganarle el puesto de principal a nadie.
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
  // Forma o formato: lo más informativo de todo
  'comic',
  'poesia',
  'teatro',
  'cuento',
  // Subgéneros de ficción
  'ciencia-ficcion',
  'fantasia',
  'terror',
  'novela-negra',
  'thriller',
  'romantica',
  'erotica',
  'aventuras',
  'novela-historica',
  'humor',
  // No ficción, de más concreta a más amplia
  'biografia',
  'historia',
  'filosofia',
  'psicologia',
  'autoayuda',
  'salud',
  'religion',
  'politica',
  'empresa',
  'viajes',
  'cocina',
  'arte',
  'deporte',
  'educacion',
  'naturaleza',
  'tecnologia',
  'divulgacion',
  'ensayo',
  // Franja de edad: dicen para quién, no de qué va
  'infantil',
  'juvenil',
  // Transversal, nunca debería ganar el puesto de principal
  'clasico',
  // El cajón de sastre, siempre el último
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
