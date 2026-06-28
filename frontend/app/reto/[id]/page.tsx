"use client";

import { useEffect, useMemo, useState } from "react";
import { useParams } from "next/navigation";

type Pregunta = {
  tipo: "test" | "verdadero_falso" | "desarrollo";
  pregunta: string;
  opciones: string[];
  respuesta: string;
  explicacion: string;
  puntosClave?: string[];
  criteriosCorreccion?: string[];
};

type ResultadoGemini = {
  resumen: string;
  preguntas: Pregunta[];
  palabrasClave: string[];
  aviso?: string | null;
};

type Reto = {
  id: string;
  titulo: string;
  tipo: string;
  modo: string;
  resultado: ResultadoGemini;
  creadoEn: string;
};

export default function PaginaReto() {
  const params = useParams();
  const id = String(params.id ?? "");

  const [reto, setReto] = useState<Reto | null>(null);
  const [respuestas, setRespuestas] = useState<Record<number, string>>({});
  const [corregido, setCorregido] = useState(false);
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    const cargarReto = async () => {
      try {
        setCargando(true);
        setError("");

        const response = await fetch(`/api/challenges/${id}`);
        const data = await response.json();

        if (!response.ok) {
          throw new Error(data.error || "No se pudo cargar el reto.");
        }

        setReto(data.reto);
        setRespuestas({});
        setCorregido(false);
      } catch (error) {
        setError(
          error instanceof Error
            ? error.message
            : "Error desconocido cargando el reto."
        );
      } finally {
        setCargando(false);
      }
    };

    if (id) {
      cargarReto();
    }
  }, [id]);

  const preguntas = reto?.resultado.preguntas ?? [];

  const preguntasObjetivas = preguntas.filter(
    (pregunta) => pregunta.tipo !== "desarrollo"
  );

  const preguntasDesarrollo = preguntas.filter(
    (pregunta) => pregunta.tipo === "desarrollo"
  );

  const respuestasCorrectas = useMemo(() => {
    if (!corregido) return 0;

    return preguntasObjetivas.filter((pregunta) => {
      const indiceReal = preguntas.findIndex((p) => p === pregunta);
      return respuestas[indiceReal] === pregunta.respuesta;
    }).length;
  }, [corregido, preguntas, preguntasObjetivas, respuestas]);

  const preguntasDesarrolloRespondidas = useMemo(() => {
    return preguntasDesarrollo.filter((pregunta) => {
      const indiceReal = preguntas.findIndex((p) => p === pregunta);
      const respuesta = respuestas[indiceReal];

      return Boolean(respuesta && respuesta.trim().length > 0);
    }).length;
  }, [preguntas, preguntasDesarrollo, respuestas]);

  const preguntasRespondidas = useMemo(() => {
    return preguntas.filter((_, index) => {
      const respuesta = respuestas[index];

      return Boolean(respuesta && respuesta.trim().length > 0);
    }).length;
  }, [preguntas, respuestas]);

  const notaObjetiva = useMemo(() => {
    if (!corregido) return null;
    if (preguntasObjetivas.length === 0) return null;

    return Number(
      ((respuestasCorrectas / preguntasObjetivas.length) * 10).toFixed(1)
    );
  }, [corregido, respuestasCorrectas, preguntasObjetivas.length]);

  const responder = (index: number, respuesta: string) => {
    if (corregido) return;

    setRespuestas((prev) => ({
      ...prev,
      [index]: respuesta,
    }));
  };

  const corregir = () => {
    setError("");
    setCorregido(true);
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  if (cargando) {
    return (
      <main className="min-h-screen bg-[radial-gradient(circle_at_top_right,#1E3A8A_0%,#172554_35%,#071226_75%,#020617_100%)] px-4 py-10 text-white">
        <div className="mx-auto max-w-4xl rounded-3xl border border-white/10 bg-white/10 p-8 text-center shadow-2xl shadow-black/20 backdrop-blur">
          <p className="text-lg font-black">Cargando reto...</p>
        </div>
      </main>
    );
  }

  if (error && !reto) {
    return (
      <main className="min-h-screen bg-[radial-gradient(circle_at_top_right,#1E3A8A_0%,#172554_35%,#071226_75%,#020617_100%)] px-4 py-10 text-white">
        <div className="mx-auto max-w-4xl rounded-3xl border border-red-300/20 bg-red-400/10 p-8 text-center shadow-2xl shadow-black/20 backdrop-blur">
          <p className="text-lg font-black text-red-100">{error}</p>

          <a
            href="/"
            className="mt-6 inline-flex rounded-2xl bg-[#2F80FF] px-5 py-3 text-sm font-black text-white"
          >
            Volver a Apruébalo AI
          </a>
        </div>
      </main>
    );
  }

  return (
    <main className="min-h-screen bg-[radial-gradient(circle_at_top_right,#1E3A8A_0%,#172554_35%,#071226_75%,#020617_100%)] px-4 py-10 text-white">
      <div className="mx-auto max-w-5xl">
        <header className="border-b border-white/10 pb-8">
          <div className="flex flex-col gap-5 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-center gap-3">
              <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-[#2F80FF] text-2xl shadow-lg shadow-blue-500/30">
                🏆
              </div>

              <div>
                <div className="text-2xl font-black">Reto Apruébalo</div>
                <p className="text-sm text-blue-100">
                  Alguien te ha retado a hacer este examen.
                </p>
              </div>
            </div>

            <a
              href="/"
              className="rounded-full border border-white/10 bg-white/10 px-5 py-3 text-sm font-black text-white backdrop-blur transition hover:bg-white/20"
            >
              Crear mi propio examen
            </a>
          </div>

          <div className="mt-8 rounded-3xl border border-white/10 bg-white/10 p-6 shadow-2xl shadow-black/20 backdrop-blur">
            <div className="inline-flex rounded-full border border-[#21D4A2]/30 bg-[#21D4A2]/10 px-4 py-2 text-sm font-black text-emerald-100">
              Reto compartido
            </div>

            <h1 className="mt-5 text-4xl font-black tracking-tight sm:text-5xl">
              {reto?.titulo || "Examen compartido"}
            </h1>

            <p className="mt-4 text-sm leading-7 text-blue-100/80">
              {reto?.resultado.resumen}
            </p>

            <div className="mt-4 flex flex-wrap gap-3 text-sm font-bold text-blue-200/70">
              <span>Preguntas: {preguntas.length}</span>
              <span>Respondidas: {preguntasRespondidas}</span>
            </div>
          </div>
        </header>

        {corregido && (
          <section className="mt-8 rounded-3xl border border-[#21D4A2]/30 bg-[#21D4A2]/10 p-6 shadow-2xl shadow-black/20">
            <p className="text-sm font-black uppercase tracking-wide text-emerald-100">
              Resultado
            </p>

            {notaObjetiva !== null ? (
              <h2 className="mt-3 text-4xl font-black text-white">
                {notaObjetiva}/10
              </h2>
            ) : (
              <h2 className="mt-3 text-2xl font-black text-white">
                Revisión completada
              </h2>
            )}

            <p className="mt-3 text-sm leading-7 text-emerald-100/80">
              Has acertado {respuestasCorrectas} de {preguntasObjetivas.length}{" "}
              preguntas objetivas.
            </p>

            {preguntasObjetivas.length > 0 && (
              <p className="mt-2 text-sm leading-7 text-emerald-100/70">
                Las preguntas objetivas sin responder cuentan como fallo.
              </p>
            )}

            {preguntasDesarrollo.length > 0 && (
              <p className="mt-3 text-sm leading-7 text-amber-100">
                Has respondido {preguntasDesarrolloRespondidas} de{" "}
                {preguntasDesarrollo.length} preguntas redactadas. En los retos,
                las redactadas muestran una respuesta ideal para compararla con
                la tuya, pero no se corrigen con IA.
              </p>
            )}
          </section>
        )}

        {error && reto && (
          <div className="mt-8 rounded-2xl border border-red-300/20 bg-red-400/10 p-4 text-sm font-bold text-red-100">
            {error}
          </div>
        )}

        <section className="mt-8 space-y-5">
          {preguntas.map((pregunta, index) => {
            const respuestaUsuario = respuestas[index];
            const esCorrecta = respuestaUsuario === pregunta.respuesta;
            const respondida = Boolean(
              respuestaUsuario && respuestaUsuario.trim().length > 0
            );

            return (
              <article
                key={`${pregunta.pregunta}-${index}`}
                className="rounded-3xl border border-white/10 bg-white/10 p-6 shadow-2xl shadow-black/20 backdrop-blur"
              >
                <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                  <h2 className="text-lg font-black leading-7 text-white">
                    {index + 1}. {pregunta.pregunta}
                  </h2>

                  <span className="w-fit rounded-full border border-white/10 bg-[#0B1433]/80 px-3 py-1 text-xs font-black uppercase tracking-wide text-blue-100">
                    {pregunta.tipo === "verdadero_falso"
                      ? "V/F"
                      : pregunta.tipo}
                  </span>
                </div>

                {pregunta.tipo !== "desarrollo" ? (
                  <div className="mt-5 grid gap-3">
                    {pregunta.opciones.map((opcion) => {
                      const seleccionada = respuestaUsuario === opcion;

                      let clase =
                        "border-white/10 bg-[#0B1433]/80 text-blue-100 hover:border-blue-300/60 hover:bg-[#172554]/80";

                      if (seleccionada && !corregido) {
                        clase =
                          "border-blue-300 bg-blue-400/20 text-white";
                      }

                      if (corregido && opcion === pregunta.respuesta) {
                        clase =
                          "border-emerald-300/50 bg-emerald-400/15 text-emerald-100";
                      }

                      if (
                        corregido &&
                        seleccionada &&
                        opcion !== pregunta.respuesta
                      ) {
                        clase =
                          "border-red-300/50 bg-red-400/15 text-red-100";
                      }

                      return (
                        <button
                          key={opcion}
                          type="button"
                          disabled={corregido}
                          onClick={() => responder(index, opcion)}
                          className={`rounded-2xl border p-4 text-left text-sm font-bold transition disabled:cursor-not-allowed ${clase}`}
                        >
                          <span className="flex items-center gap-3">
                            <span
                              className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full border text-xs ${
                                seleccionada
                                  ? "border-blue-200 bg-blue-400 text-white"
                                  : "border-white/20 bg-white/5 text-transparent"
                              }`}
                            >
                              ✓
                            </span>

                            <span>{opcion}</span>
                          </span>
                        </button>
                      );
                    })}
                  </div>
                ) : (
                  <div className="mt-5">
                    <textarea
                      value={respuestaUsuario ?? ""}
                      onChange={(event) =>
                        responder(index, event.target.value)
                      }
                      disabled={corregido}
                      placeholder="Escribe tu respuesta..."
                      className="min-h-[170px] w-full rounded-2xl border border-white/10 bg-[#0B1433]/80 p-4 text-sm leading-7 text-white outline-none transition placeholder:text-blue-200/40 focus:border-blue-300 disabled:cursor-not-allowed disabled:opacity-70"
                    />
                  </div>
                )}

                {corregido && pregunta.tipo !== "desarrollo" && (
                  <div
                    className={`mt-5 rounded-2xl border p-4 text-sm leading-7 ${
                      !respondida
                        ? "border-amber-300/30 bg-amber-400/10 text-amber-100"
                        : esCorrecta
                        ? "border-emerald-300/30 bg-emerald-400/10 text-emerald-100"
                        : "border-red-300/30 bg-red-400/10 text-red-100"
                    }`}
                  >
                    <p className="font-black">
                      {!respondida
                        ? "Sin responder"
                        : esCorrecta
                        ? "Correcto"
                        : "Incorrecto"}
                    </p>

                    <p className="mt-2">
                      Respuesta correcta:{" "}
                      <span className="font-black">{pregunta.respuesta}</span>
                    </p>

                    <p className="mt-2">{pregunta.explicacion}</p>
                  </div>
                )}

                {corregido && pregunta.tipo === "desarrollo" && (
                  <div className="mt-5 rounded-2xl border border-blue-300/20 bg-blue-400/10 p-4 text-sm leading-7 text-blue-100">
                    <p className="font-black text-white">
                      {respondida ? "Respuesta ideal" : "Sin responder"}
                    </p>

                    {!respondida && (
                      <p className="mt-2 text-amber-100">
                        No has respondido esta pregunta. Puedes revisar la
                        respuesta ideal para estudiar.
                      </p>
                    )}

                    <p className="mt-2">{pregunta.respuesta}</p>

                    {pregunta.puntosClave &&
                      pregunta.puntosClave.length > 0 && (
                        <div className="mt-4">
                          <p className="font-black text-white">
                            Puntos clave
                          </p>
                          <ul className="mt-2 list-disc space-y-1 pl-5">
                            {pregunta.puntosClave.map((punto) => (
                              <li key={punto}>{punto}</li>
                            ))}
                          </ul>
                        </div>
                      )}
                  </div>
                )}
              </article>
            );
          })}
        </section>

        {!corregido ? (
          <button
            type="button"
            onClick={corregir}
            className="mt-8 w-full rounded-2xl bg-[#21D4A2] px-5 py-4 text-base font-black text-[#061427] shadow-lg shadow-emerald-400/20 transition hover:bg-[#34E7B4]"
          >
            Corregir reto
          </button>
        ) : (
          <div className="mt-8 grid gap-3 sm:grid-cols-2">
            <button
              type="button"
              onClick={() => {
                setRespuestas({});
                setCorregido(false);
                setError("");
                window.scrollTo({ top: 0, behavior: "smooth" });
              }}
              className="rounded-2xl border border-white/10 bg-white/10 px-5 py-4 text-base font-black text-white transition hover:bg-white/20"
            >
              Repetir reto
            </button>

            <a
              href="/"
              className="rounded-2xl bg-[#2F80FF] px-5 py-4 text-center text-base font-black text-white shadow-lg shadow-blue-500/30 transition hover:bg-[#1D6FFF]"
            >
              Crear mi propio examen
            </a>
          </div>
        )}
      </div>
    </main>
  );
}