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
