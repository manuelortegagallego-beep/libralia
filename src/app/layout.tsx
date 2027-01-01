import type { Metadata, Viewport } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import { ProveedorCara } from "@/components/cara-perfil";
import { SoporteInstalacion } from "@/components/instalar-app";
import { ModalLlevatelo } from "@/components/modal-llevatelo";
import { perfilDeLaSesion } from "@/lib/perfil-sesion";
import "./globals.css";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "Libbook",
  description: "Tu biblioteca personal de lecturas",
  // NOINDEX POR DEFECTO, y las pocas pantallas públicas se salen a mano.
  // Es al revés de lo que parece natural, y a propósito: casi toda la app
  // está detrás de sesión, así que si el valor por defecto fuese indexar
  // bastaría olvidarse de una pantalla para publicarla. Olvidarse por el
  // otro lado solo cuesta visitas. Se salen la portada, la ficha de un
  // libro, las cuatro páginas legales y el perfil público (ese, según lo
  // que haya elegido su dueño). `robots.ts` además impide entrar; esto
  // impide indexar la URL si el robot llega por un enlace.
  robots: { index: false, follow: false },
  manifest: "/manifest.webmanifest",
  // iOS mira esto, no solo el manifest: sin `capable` el icono de la pantalla
  // de inicio abriría Safari con su barra en lugar de la app a pantalla
  // completa. `title` es el nombre que queda debajo del icono.
  appleWebApp: {
    capable: true,
    title: "Libbook",
    statusBarStyle: "default",
  },
  icons: {
    icon: [
      { url: "/icons/icon-192.png", sizes: "192x192", type: "image/png" },
      { url: "/icons/icon-512.png", sizes: "512x512", type: "image/png" },
    ],
    // El de iOS no admite transparencia: la rellenaría de negro. Por eso va
    // compuesto sobre el melocotón de la marca.
    apple: "/icons/apple-touch-icon.png",
  },
};

export const viewport: Viewport = {
  themeColor: "#FFFFFF",
  // Sin esto, `env(safe-area-inset-*)` vale CERO en todos los iPhone, y el
  // `pb-[env(safe-area-inset-bottom)]` de la barra inferior no hace nada.
  // Con `cover` la página llega a los bordes de la pantalla y somos nosotros
  // quienes dejamos sitio al indicador de inicio y a los controles de Safari,
  // sumando ese `env()` a cada padding de abajo (ver `pantalla.tsx`).
  //
  // 22-12-2026, visto en un iPhone 17 con iOS 26: la barra inferior y el
  // botón de guardar quedaban tapados. Lo principal era `100vh`, que en
  // Safari mide el viewport CON las barras ocultas y por tanto más alto que
  // el visible; eso se arregló pasando a `dvh`. Esta línea es la otra mitad,
  // y es la menos segura de las dos: la documentación de terceros sobre la
  // barra flotante de iOS 26 se contradice y Apple no ha publicado guía. Si
  // empeorase, se quita solo esta propiedad y el resto del arreglo sigue en
  // pie.
  viewportFit: "cover",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  // El perfil para la cara de la cabecera se pide AQUÍ, en el layout raíz,
  // porque es el único segmento que comparten todas las rutas: al navegar por
  // un <Link> no se vuelve a pintar, así que la cara no se vuelve a pedir.
  //
  // Y no se espera a propósito: lo que viaja al cliente es la promesa, no los
  // datos, así que esta consulta no retrasa ni un byte de la pantalla. El
  // `catch` está para que nunca llegue rechazada: quien la consume lo hace con
  // `use()`, y una promesa rota ahí tumbaría la pantalla entera por una cara.
  const perfil = perfilDeLaSesion().catch(() => null);

  return (
    <html
      lang="es"
      className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}
    >
      <body className="min-h-full flex flex-col">
        <ProveedorCara perfil={perfil}>
          {children}
          {/* "Lleva Libbook contigo" (01-01-2027). Va en el layout raíz y no
              en una pantalla porque el contador es de interacción y tiene que
              sobrevivir a navegar por la app: Next solo repinta el segmento
              que cambia, así que montarlo aquí es lo que hace que no se
              reinicie en cada <Link>.

              Y va DENTRO del proveedor, no al lado: solo se pinta con sesión,
              y eso lo decide leyendo la misma promesa del perfil que ya está
              arriba — cero viajes nuevos, pero fuera del proveedor el
              contexto sería `null` y el modal no saldría nunca, sin que `tsc`
              dijera nada. */}
          <ModalLlevatelo />
        </ProveedorCara>
        {/* No pinta nada: escucha el evento de instalación de Chrome y
            registra el service worker. Va aquí porque ese evento puede saltar
            en cualquier pantalla, y si solo lo escuchara el banner de Inicio
            se perdería por el camino. Ver `instalar-app.tsx`. */}
        <SoporteInstalacion />
      </body>
    </html>
  );
}
