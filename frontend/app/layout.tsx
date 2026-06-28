import type { Metadata } from "next";
import { Analytics } from "@vercel/analytics/next";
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
  metadataBase: new URL("https://apruebalo-ai.vercel.app"),
  title: "Apruébalo AI - Simulacros de examen con IA",
  description:
    "Apruébalo AI convierte tus apuntes en PDF o cualquier tema en simulacros de examen generados con IA.",
  keywords: [
    "Apruébalo AI",
    "Apruebalo AI",
    "simulacros de examen con IA",
    "generar test desde PDF",
    "preguntas de examen con IA",
    "estudiar con apuntes",
    "test automático",
    "preguntas tipo test",
    "corregir respuestas redactadas",
    "IA para estudiar",
  ],
  openGraph: {
    title: "Apruébalo AI",
    description:
      "Convierte tus apuntes o cualquier tema en simulacros de examen corregidos con IA.",
    url: "https://apruebalo-ai.vercel.app/",
    siteName: "Apruébalo AI",
    type: "website",
    locale: "es_ES",
  },
  twitter: {
    card: "summary_large_image",
    title: "Apruébalo AI",
    description:
      "Genera simulacros de examen con IA desde tus apuntes o desde un tema.",
  },
  alternates: {
    canonical: "https://apruebalo-ai.vercel.app/",
  },
  robots: {
    index: true,
    follow: true,
  },
  verification: {
    google: "ryUWajNGTydXsq2tHPZh_QXUqxD1Co3pyyIvaOHmdLE",
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="es"
      className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}
    >
      <body className="min-h-full flex flex-col">
        {children}
        <Analytics />
      </body>
    </html>
  );
}