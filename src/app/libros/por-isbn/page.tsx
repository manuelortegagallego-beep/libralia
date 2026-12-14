import { PorIsbnForm } from './por-isbn-form'
import { Pantalla } from '@/components/pantalla'

export const instant = false

export default function PorIsbnPage() {
  return (
    <Pantalla titulo="Buscar por ISBN">
      <p className="text-sm text-gray-600">
        Escribe el ISBN o escanea el código de barras de la contraportada.
      </p>

      {/* Ya no hace falta cargar nada del servidor: la categoría la pone el
          catálogo, no el usuario. */}
      <PorIsbnForm />
    </Pantalla>
  )
}
