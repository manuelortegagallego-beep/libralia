import type { Metadata, Viewport } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import { ProveedorCara } from "@/components/cara-perfil";
import { SoporteInstalacion } from "@/components/instalar-app";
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
  title: "Libralia",
  description: "Tu biblioteca personal de lecturas",
  manifest: "/manifest.webmanifest",
  // iOS mira esto, no solo el manifest: sin `capable` el icono de la pantalla
  // de inicio abriría Safari con su barra en lugar de la app a pantalla
  // completa. `title` es el nombre que queda debajo del icono.
  appleWebApp: {
    capable: true,
    title: "Libralia",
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
        <ProveedorCara perfil={perfil}>{children}</ProveedorCara>
        {/* No pinta nada: escucha el evento de instalación de Chrome y
            registra el service worker. Va aquí porque ese evento puede saltar
            en cualquier pantalla, y si solo lo escuchara el banner de Inicio
            se perdería por el camino. Ver `instalar-app.tsx`. */}
        <SoporteInstalacion />
      </body>
    </html>
  );
}
