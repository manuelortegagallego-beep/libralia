// Ilustración hecha a mano en SVG (sin imagen externa): una pila de libros,
// una planta y una taza humeante, en la paleta cálida de las pantallas de
// acceso. Puramente decorativa.
export function IlustracionBiblioteca() {
  return (
    <svg
      viewBox="0 0 320 210"
      className="h-auto w-full max-w-[280px]"
      role="img"
      aria-label="Una pila de libros junto a una planta y una taza"
    >
      <defs>
        <radialGradient id="resplandor" cx="50%" cy="45%" r="60%">
          <stop offset="0%" stopColor="#F6D8AE" stopOpacity="0.9" />
          <stop offset="100%" stopColor="#F6D8AE" stopOpacity="0" />
        </radialGradient>
      </defs>

      <ellipse cx="160" cy="110" rx="150" ry="100" fill="url(#resplandor)" />
      <ellipse cx="160" cy="186" rx="108" ry="12" fill="#2B2440" opacity="0.08" />

      {/* planta */}
      <g transform="translate(44 92)">
        <path
          d="M18 10C8 2 2 -10 6 -24C16 -20 24 -8 22 4"
          fill="#3E7A54"
        />
        <path
          d="M20 8C26 -2 38 -8 50 -4C46 8 34 16 22 14"
          fill="#4F8F63"
        />
        <path d="M6 10h34l-5 46a6 6 0 0 1-6 5H17a6 6 0 0 1-6-5Z" fill="#D9784F" />
        <path d="M4 2h38l-2 10H6Z" fill="#C4683F" />
      </g>

      {/* pila de libros */}
      <g transform="translate(96 118)">
        <rect x="0" y="34" width="150" height="26" rx="6" fill="#2F6F63" />
        <rect x="6" y="36" width="138" height="5" rx="2.5" fill="#F6EDE0" opacity="0.5" />
        <rect x="14" y="10" width="128" height="26" rx="6" fill="#E2704A" transform="rotate(-2 14 10)" />
        <rect
          x="20"
          y="12.5"
          width="116"
          height="5"
          rx="2.5"
          fill="#F6EDE0"
          opacity="0.55"
          transform="rotate(-2 20 12.5)"
        />
        <rect x="8" y="-16" width="132" height="26" rx="6" fill="#5B3FE0" transform="rotate(2 8 -16)" />
        <rect
          x="16"
          y="-13.5"
          width="118"
          height="5"
          rx="2.5"
          fill="#F6EDE0"
          opacity="0.6"
          transform="rotate(2 16 -13.5)"
        />
      </g>

      {/* taza */}
      <g transform="translate(228 100)">
        <rect x="0" y="14" width="46" height="36" rx="9" fill="#2B2440" />
        <rect x="0" y="14" width="46" height="9" rx="4.5" fill="#F6EDE0" opacity="0.5" />
        <path
          d="M46 24c16-2 16 20 0 18"
          fill="none"
          stroke="#2B2440"
          strokeWidth="5.5"
          strokeLinecap="round"
        />
        <path
          d="M14 10c-5-6 5-12 0-18"
          fill="none"
          stroke="#F6D8AE"
          strokeWidth="3.5"
          strokeLinecap="round"
          opacity="0.85"
        />
        <path
          d="M28 10c-5-6 5-12 0-18"
          fill="none"
          stroke="#F6D8AE"
          strokeWidth="3.5"
          strokeLinecap="round"
          opacity="0.85"
        />
      </g>
    </svg>
  )
}
