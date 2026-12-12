export type UserBookEstado =
  | {
      reading_status: 'to_read' | 'reading' | 'read' | 'abandoned'
      ownership: 'not_owned' | 'owned' | 'borrowed'
    }
  | null
  | undefined

export function describeEstado(userBook: UserBookEstado): string {
  if (!userBook) return 'Sin clasificar'
  if (userBook.reading_status === 'to_read') {
    return userBook.ownership === 'owned' ? 'Pendiente' : 'Lo quiero'
  }
  if (userBook.reading_status === 'reading') return 'Leyendo'
  if (userBook.reading_status === 'read') return 'Leído'
  return 'Abandonado'
}

// Clases de Tailwind para la etiqueta de estado, a juego con la paleta de
// las pantallas de acceso (ver marca.tsx / ilustracion-biblioteca.tsx).
export function clasesEstado(estado: string): string {
  switch (estado) {
    case 'Leído':
      return 'bg-[#EDE7FB] text-[#5B3FE0]'
    case 'Pendiente':
      return 'bg-[#FBE3D8] text-[#C25B35]'
    case 'Lo quiero':
      return 'bg-[#E1F0EC] text-[#2F6F63]'
    case 'Leyendo':
      return 'bg-[#FFF3D6] text-[#92650A]'
    case 'Abandonado':
      return 'bg-[#F1F1F1] text-[#6B7280]'
    default:
      return 'bg-[#F1F1F1] text-[#6B7280]'
  }
}
