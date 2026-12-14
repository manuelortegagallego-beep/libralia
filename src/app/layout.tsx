import type { Metadata, Viewport } from "next";
import { Geist, Geist_Mono } from "next/font/google";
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
  return (
    <html
      lang="es"
      className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}
    >
      <body className="min-h-full flex flex-col">{children}</body>
    </html>
  );
}
