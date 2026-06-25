import type { Metadata } from "next";
import { Analytics } from "@vercel/analytics/next";
import { SpeedInsights } from "@vercel/speed-insights/next"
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
  metadataBase: new URL("https://studiflow-ai.vercel.app"),
  title: "StudyFlow AI - Simulacros de examen con tus apuntes",
  description:
    "Sube tus apuntes en PDF y genera simulacros de examen con preguntas tipo test, verdadero/falso, mixtas y redactadas corregidas con IA.",
  keywords: [
    "simulacros de examen",
    "generar test desde PDF",
    "preguntas de examen con IA",
    "estudiar con apuntes",
    "test automático",
    "preguntas tipo test",
    "corregir respuestas redactadas",
    "IA para estudiar",
    "exámenes para estudiar",
    "repasar exámenes",
    "test para repasar",
    "test para estudiar",
    "preguntas de desarrollo",
    "preguntas abiertas",
    "respuestas redactadas",
    "corregir respuestas con IA",
  ],
  openGraph: {
    title: "StudyFlow AI - Simulacros de examen con tus apuntes",
    description:
      "Convierte tus apuntes en PDF en simulacros de examen corregidos con IA.",
    url: "https://studiflow-ai.vercel.app/",
    siteName: "StudyFlow AI",
    type: "website",
    locale: "es_ES",
    images: [
      {
        url: "/og.png",
        width: 1200,
        height: 630,
        alt: "StudyFlow AI - Simulacros de examen con IA",
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title: "StudyFlow AI - Simulacros de examen con tus apuntes",
    description:
      "Sube un PDF y practica con preguntas tipo test, V/F, mixtas y redactadas.",
    images: ["/og.png"],
  },
  alternates: {
    canonical: "https://studiflow-ai.vercel.app/",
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
    <html lang="es">
      <body className={`${geistSans.variable} ${geistMono.variable}`}>
        {children}
        <Analytics />
        <SpeedInsights />
      </body>
    </html>
  );
}