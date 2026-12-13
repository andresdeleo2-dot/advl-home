import type { Metadata, Viewport } from "next";
import { Hanken_Grotesk, Cormorant_Garamond } from 'next/font/google'
import "./globals.css";
import "@/styles/epicas/hoy.css";
import "@/styles/epicas/semana.css";
import "@/styles/epicas/backlog.css";
import "@/styles/epicas/epica.css";
import "@/styles/epicas/frentes.css";
import "@/styles/epicas/ficha.css";
import "@/styles/epicas/cierres.css";
import PWARegister from '@/components/PWARegister'
import DictadoGlobal from '@/components/DictadoGlobal'

const ui = Hanken_Grotesk({
  subsets: ['latin'],
  weight: ['400', '500', '600', '700'],
  variable: '--font-ui',
  display: 'swap',
})

const serif = Cormorant_Garamond({
  subsets: ['latin'],
  weight: ['500', '600'],
  style: ['normal', 'italic'],
  variable: '--font-serif',
  display: 'swap',
})

export const metadata: Metadata = {
  title: "ADVL",
  description: "Tu día, tus épicas y tus accesos",
  manifest: "/manifest.json",
  icons: { icon: "/icon-32.png", apple: "/icon-180.png" },
  appleWebApp: { capable: true, title: "ADVL", statusBarStyle: "default" },
};

export const viewport: Viewport = {
  themeColor: "#16365f",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="es" className={`h-full ${ui.variable} ${serif.variable}`}>
      <body className="min-h-full antialiased">{children}<PWARegister /><DictadoGlobal /></body>
    </html>
  );
}
