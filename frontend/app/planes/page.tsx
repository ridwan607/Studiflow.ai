"use client";

import Link from "next/link";
import { useState } from "react";

type PlanLanding = {
  id: "free" | "plus";
  nombre: string;
  descripcion: string;
  precio: string;
  destacado?: boolean;
  limites: {
    examenes: string;
    preguntasObjetivas: string;
    preguntasDesarrollo: string;
    historial: string;
  };
  ventajas: string[];
  botonTexto: string;
};

const planes: PlanLanding[] = [
  {
    id: "free",
    nombre: "Free",
    descripcion: "Para probar Apruébalo AI y estudiar de forma básica.",
    precio: "0 €",
    limites: {
      examenes: "3 simulacros cada 3 días",
      preguntasObjetivas: "Hasta 20 preguntas por simulacro",
      preguntasDesarrollo: "Hasta 5 preguntas redactadas",
      historial: "Historial local en este navegador",
    },
    ventajas: [
      "Generar simulacros desde PDF",
      "Generar exámenes desde tema libre",
      "Preguntas tipo test, verdadero/falso, mixtas y redactadas",
      "Corrección automática de respuestas redactadas",
      "Repetir preguntas falladas",
    ],
    botonTexto: "Plan gratuito",
  },
  {
    id: "plus",
    nombre: "Plus",
    descripcion:
      "Para estudiantes que quieren practicar más y con simulacros largos.",
    precio: "Próximamente",
    destacado: true,
    limites: {
      examenes: "Más simulacros por periodo",
      preguntasObjetivas: "Simulacros de 25, 30 y 50 preguntas",
      preguntasDesarrollo: "Más preguntas redactadas",
      historial: "Historial avanzado próximamente",
    },
    ventajas: [
      "Más simulacros para estudiar sin quedarte corto",
      "Simulacros largos de 25, 30 y 50 preguntas",
      "Más correcciones de desarrollo",
      "Funciones avanzadas de repaso",
      "Prioridad para nuevas funciones",
    ],
    botonTexto: "Ver Plus",
  },
];

export default function PlanesPage() {
  const [modalPlusAbierto, setModalPlusAbierto] = useState(false);

  return (
    <main className="min-h-screen bg-[radial-gradient(circle_at_top_right,#1E3A8A_0%,#172554_35%,#071226_75%,#020617_100%)] px-4 py-8 text-white sm:px-6 lg:px-8">
      {modalPlusAbierto && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/75 p-4 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-lg rounded-3xl border border-white/10 bg-[#081226] p-6 text-white shadow-2xl shadow-black/40">
            <div className="inline-flex rounded-full border border-blue-300/20 bg-blue-400/10 px-3 py-1 text-xs font-black uppercase tracking-wide text-blue-100">
              Apruébalo Plus
            </div>

            <h2 className="mt-4 text-2xl font-black">Próximamente</h2>

            <p className="mt-4 text-sm leading-7 text-blue-100/90">
              Apruébalo Plus todavía no está disponible. Estamos preparando más
              simulacros, preguntas más largas, más correcciones redactadas y
              nuevas funciones de repaso.
            </p>

            <p className="mt-3 text-sm leading-7 text-blue-200/70">
              De momento puedes seguir usando el plan gratuito y probar la app
              con tus apuntes o temas de estudio.
            </p>

            <button
              type="button"
              onClick={() => setModalPlusAbierto(false)}
              className="mt-6 w-full rounded-2xl border border-white/10 bg-white/10 px-5 py-3 text-sm font-black text-white transition hover:bg-white/20"
            >
              Volver
            </button>
          </div>
        </div>
      )}

      <section className="mx-auto w-full max-w-6xl">
        <Link
          href="/"
          className="inline-flex items-center gap-2 rounded-full border border-white/10 bg-white/10 px-4 py-2 text-sm font-black text-blue-100 shadow-sm backdrop-blur transition hover:bg-white/20"
        >
          <span aria-hidden="true">←</span>
          Volver al inicio
        </Link>

        <div className="mt-12 text-center">
          <div className="inline-flex rounded-full border border-white/10 bg-white/10 px-4 py-2 text-sm font-black text-blue-100 shadow-sm backdrop-blur">
            Planes
          </div>

          <h1 className="mt-5 text-4xl font-black tracking-tight text-white sm:text-5xl">
            Elige cómo quieres estudiar
          </h1>

          <p className="mx-auto mt-5 max-w-2xl text-sm leading-7 text-blue-100/75 sm:text-base">
            Apruébalo AI empieza con un plan gratuito para probar la app.
            Apruébalo Plus llegará más adelante con más simulacros, preguntas
            largas y funciones avanzadas para repasar mejor.
          </p>
        </div>

        <div className="mx-auto mt-12 grid max-w-5xl gap-6 md:grid-cols-2">
          {planes.map((plan) => (
            <article
              key={plan.id}
              className={`relative rounded-3xl border p-6 shadow-2xl shadow-black/20 backdrop-blur sm:p-7 ${
                plan.destacado
                  ? "border-blue-300/40 bg-blue-400/15"
                  : "border-white/10 bg-white/10"
              }`}
            >
              {plan.destacado && (
                <div className="absolute -top-4 left-1/2 -translate-x-1/2 rounded-full bg-[#2F80FF] px-4 py-2 text-xs font-black uppercase tracking-wide text-white shadow-lg shadow-blue-500/30">
                  Próximamente
                </div>
              )}

              <div className="flex items-start justify-between gap-4">
                <div>
                  <h2 className="text-2xl font-black text-white">
                    {plan.nombre}
                  </h2>

                  <p className="mt-2 text-sm leading-6 text-blue-100/70">
                    {plan.descripcion}
                  </p>
                </div>

                {plan.id === "free" && (
                  <span className="rounded-full border border-emerald-300/30 bg-emerald-400/10 px-3 py-1 text-xs font-black text-emerald-100">
                    Actual
                  </span>
                )}
              </div>

              <div className="mt-6">
                <p className="text-3xl font-black text-white">{plan.precio}</p>
                <p className="mt-1 text-xs font-bold uppercase tracking-wide text-blue-200/50">
                  {plan.id === "plus" ? "Lanzamiento futuro" : "Acceso disponible"}
                </p>
              </div>

              <div className="mt-6 rounded-2xl border border-white/10 bg-[#0B1433]/60 p-4">
                <p className="text-sm font-black text-white">Límites</p>

                <div className="mt-3 space-y-3 text-sm leading-6 text-blue-100/80">
                  <p>📘 {plan.limites.examenes}</p>
                  <p>✅ {plan.limites.preguntasObjetivas}</p>
                  <p>✍️ {plan.limites.preguntasDesarrollo}</p>
                  <p>🗂️ {plan.limites.historial}</p>
                </div>
              </div>

              <ul className="mt-6 space-y-3 text-sm leading-6 text-blue-100/80">
                {plan.ventajas.map((ventaja) => (
                  <li key={ventaja} className="flex gap-3">
                    <span className="mt-0.5 text-emerald-300">✓</span>
                    <span>{ventaja}</span>
                  </li>
                ))}
              </ul>

              {plan.id === "plus" ? (
                <button
                  type="button"
                  onClick={() => setModalPlusAbierto(true)}
                  className="mt-7 w-full rounded-2xl bg-[#2F80FF] px-5 py-4 text-sm font-black text-white shadow-lg shadow-blue-500/30 transition hover:bg-[#1D6FFF]"
                >
                  {plan.botonTexto}
                </button>
              ) : (
                <button
                  type="button"
                  disabled
                  className="mt-7 w-full cursor-not-allowed rounded-2xl border border-white/10 bg-white/10 px-5 py-4 text-sm font-black text-white opacity-60"
                >
                  {plan.botonTexto}
                </button>
              )}
            </article>
          ))}
        </div>
      </section>
    </main>
  );
}
