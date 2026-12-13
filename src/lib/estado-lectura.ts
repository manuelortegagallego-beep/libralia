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

const CHIP = 'w-fit flex-none rounded-full px-2 py-[5px] text-[10px] font-semibold leading-[13px]'

// Clases completas (tamaño y color) de la etiqueta de estado. El diseño
// reduce los cinco estados a dos tratamientos: lila para lo que sigue
// vivo —lo quieres, lo tienes, lo estás leyendo— y contorno gris para lo
// que ya has cerrado. Antes había un color por estado; eran cinco parejas
// de color que no decían nada que no dijera ya el texto de la etiqueta.
export function clasesEstado(estado: string): string {
  switch (estado) {
    case 'Leyendo':
    case 'Pendiente':
    case 'Lo quiero':
      return `${CHIP} bg-[#EDE7FB] text-[#5B3FE0]`
    default:
      return `${CHIP} border border-[#F3F4F6] text-[#6B7280]`
  }
}
