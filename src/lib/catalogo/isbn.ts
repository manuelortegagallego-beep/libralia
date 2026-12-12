// Normaliza y valida un ISBN (10 o 13 dígitos, con o sin guiones/espacios) a
// su forma ISBN-13 sin separadores. Devuelve null si no es válido.
export function normalizarIsbn(valor: string): string | null {
  const limpio = valor.replace(/[\s-]/g, '').toUpperCase()

  if (/^\d{13}$/.test(limpio)) {
    return esIsbn13Valido(limpio) ? limpio : null
  }

  if (/^\d{9}[\dX]$/.test(limpio)) {
    return isbn10A13(limpio)
  }

  return null
}

function esIsbn13Valido(isbn13: string): boolean {
  let suma = 0
  for (let i = 0; i < 12; i++) {
    suma += Number(isbn13[i]) * (i % 2 === 0 ? 1 : 3)
  }
  const digitoControl = (10 - (suma % 10)) % 10
  return digitoControl === Number(isbn13[12])
}

function isbn10A13(isbn10: string): string | null {
  // Valida el dígito de control del ISBN-10 original antes de convertir.
  let suma = 0
  for (let i = 0; i < 9; i++) {
    suma += Number(isbn10[i]) * (10 - i)
  }
  const resto = suma % 11
  const digitoEsperado = resto === 0 ? '0' : resto === 1 ? 'X' : String(11 - resto)
  if (digitoEsperado !== isbn10[9]) {
    return null
  }

  const base12 = '978' + isbn10.slice(0, 9)
  let sumaNueva = 0
  for (let i = 0; i < 12; i++) {
    sumaNueva += Number(base12[i]) * (i % 2 === 0 ? 1 : 3)
  }
  const digitoControl = (10 - (sumaNueva % 10)) % 10
  return base12 + digitoControl
}
