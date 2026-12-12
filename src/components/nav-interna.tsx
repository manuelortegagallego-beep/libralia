import Link from 'next/link'

const ENLACES = [
  { href: '/biblioteca', label: 'Mi biblioteca' },
  { href: '/listas', label: 'Mis listas' },
  { href: '/estadisticas', label: 'Estadísticas' },
  { href: '/feed', label: 'Feed' },
  { href: '/buscar', label: 'Buscar' },
  { href: '/libros/nuevo', label: 'Añadir libro' },
  { href: '/contactos', label: 'Contactos' },
  { href: '/perfil', label: 'Mi perfil' },
  { href: '/cuenta', label: 'Mi cuenta' },
] as const

// Enlaces estáticos (no dependen de la sesión): cada página de destino ya
// redirige a /login si hace falta, así que esta barra no necesita leer la
// sesión ni vivir dentro de un bloque dinámico.
export function NavInterna() {
  return (
    <nav aria-label="Navegación principal" className="flex flex-wrap gap-x-4 gap-y-1 text-sm">
      {ENLACES.map((enlace) => (
        <Link
          key={enlace.href}
          href={enlace.href}
          className="text-gray-500 hover:text-gray-900 hover:underline"
        >
          {enlace.label}
        </Link>
      ))}
    </nav>
  )
}
