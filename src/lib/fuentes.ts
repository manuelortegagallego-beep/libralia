import { Fraunces } from 'next/font/google'

// Solo para la marca y los títulos de las pantallas de acceso: un serif
// cálido que encaja con "libros", distinto del sans del resto de la app.
export const fraunces = Fraunces({
  subsets: ['latin'],
  weight: ['500', '600'],
  style: ['normal', 'italic'],
})
