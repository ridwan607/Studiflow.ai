"use client";

import { useRef, useState } from "react";

type Pregunta = {
  pregunta: string;
  opciones: string[];
  respuesta: string;
};

type Modo = "estudio" | "examen";

export default function Home() {
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [nombrePDF, setNombrePDF] = useState("");
  const [mensaje, setMensaje] = useState("");
  const [paginas, setPaginas] = useState(0);
  const [caracteres, setCaracteres] = useState(0);
  const [texto, setTexto] = useState("");

  const [resumen, setResumen] = useState("");
  const [preguntas, setPreguntas] = useState<Pregunta[]>([]);
  const [palabrasClave, setPalabrasClave] = useState<string[]>([]);

  const [procesandoPDF, setProcesandoPDF] = useState(false);
  const [generando, setGenerando] = useState(false);
  const [cantidadPreguntas, setCantidadPreguntas] = useState(10);

  const [modo, setModo] = useState<Modo>("estudio");
  const [respuestasUsuario, setRespuestasUsuario] = useState<string[]>([]);
  const [examenCorregido, setExamenCorregido] = useState(false);

  const [copiado, setCopiado] = useState(false);

  const resetear = () => {
    setNombrePDF("");
    setMensaje("");
    setPaginas(0);
    setCaracteres(0);
    setTexto("");
    setResumen("");
    setPreguntas([]);
    setPalabrasClave([]);
    setCantidadPreguntas(10);
    setModo("estudio");
    setRespuestasUsuario([]);
    setExamenCorregido(false);
    setCopiado(false);

    if (fileInputRef.current) {
      fileInputRef.current.value = "";
    }
  };

  const seleccionarPDF = async (
    event: React.ChangeEvent<HTMLInputElement>
  ) => {
    const archivo = event.target.files?.[0];

    if (!archivo) return;

    resetear();

    setNombrePDF(archivo.name);
    setProcesandoPDF(true);

    const formData = new FormData();
    formData.append("pdf", archivo);

    try {
      const respuesta = await fetch("/api/extract", {
        method: "POST",
        body: formData,
      });

      const datos = await respuesta.json();

      if (!respuesta.ok) {
        setMensaje(datos.error || "Error procesando PDF");
        return;
      }

      setMensaje(datos.mensaje);
      setPaginas(datos.paginas);
      setCaracteres(datos.caracteres);
      setTexto(datos.texto);
    } catch (error) {
      console.error(error);
      setMensaje("Ha ocurrido un error procesando el PDF.");
    } finally {
      setProcesandoPDF(false);
    }
  };

  const generarContenido = async () => {
    if (!texto) return;

    setGenerando(true);
    setResumen("");
    setPreguntas([]);
    setPalabrasClave([]);
    setRespuestasUsuario([]);
    setExamenCorregido(false);
    setCopiado(false);

    try {
      const respuesta = await fetch("/api/generate", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          texto,
          cantidadPreguntas,
        }),
      });

      const datos = await respuesta.json();

      if (!respuesta.ok) {
        setMensaje(datos.error || "Error generando contenido");
        return;
      }

      setResumen(datos.resumen);
      setPreguntas(datos.preguntas);
      setPalabrasClave(datos.palabrasClave || []);
      setRespuestasUsuario(Array(datos.preguntas.length).fill(""));
    } catch (error) {
      console.error(error);
      setMensaje("Ha ocurrido un error generando el contenido.");
    } finally {
      setGenerando(false);
    }
  };

  const seleccionarRespuesta = (indicePregunta: number, opcion: string) => {
    if (examenCorregido) return;

    const nuevasRespuestas = [...respuestasUsuario];
    nuevasRespuestas[indicePregunta] = opcion;
    setRespuestasUsuario(nuevasRespuestas);
  };

  const corregirExamen = () => {
    setExamenCorregido(true);
  };

  const reiniciarExamen = () => {
    setRespuestasUsuario(Array(preguntas.length).fill(""));
    setExamenCorregido(false);
  };

  const descargarResultados = () => {
    const contenido = `
StudyFlow AI - Material de estudio

Archivo: ${nombrePDF}

========================
PALABRAS CLAVE
========================

${palabrasClave.join(", ")}

========================
RESUMEN
========================

${resumen}

========================
PREGUNTAS TIPO TEST
========================

${preguntas
  .map((pregunta, index) => {
    const opciones = pregunta.opciones
      .map((opcion, i) => `${String.fromCharCode(65 + i)}. ${opcion}`)
      .join("\n");

    return `
${index + 1}. ${pregunta.pregunta}

${opciones}

Respuesta correcta: ${pregunta.respuesta}
`;
  })
  .join("\n")}
`;

    const blob = new Blob([contenido], {
      type: "text/plain;charset=utf-8",
    });

    const url = URL.createObjectURL(blob);

    const enlace = document.createElement("a");
    enlace.href = url;
    enlace.download = `studyflow-${nombrePDF || "resultados"}.txt`;

    document.body.appendChild(enlace);
    enlace.click();

    document.body.removeChild(enlace);
    URL.revokeObjectURL(url);
  };

  const copiarResumen = async () => {
    if (!resumen) return;

    try {
      await navigator.clipboard.writeText(resumen);
      setCopiado(true);

      setTimeout(() => {
        setCopiado(false);
      }, 2000);
    } catch (error) {
      console.error(error);
      setMensaje("No se ha podido copiar el resumen.");
    }
  };

  const respuestasCorrectas = preguntas.filter(
    (pregunta, index) => respuestasUsuario[index] === pregunta.respuesta
  ).length;

  const pdfValido = caracteres > 500;
  const hayResultados =
    resumen || preguntas.length > 0 || palabrasClave.length > 0;

  return (
    <main className="min-h-screen bg-gradient-to-br from-slate-950 via-blue-950 to-slate-900 text-white">
      <section className="mx-auto flex min-h-screen w-full max-w-6xl flex-col px-6 py-10">
        <nav className="mb-12 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-blue-500 text-2xl shadow-lg shadow-blue-500/30">
              📚
            </div>

            <div>
              <p className="text-lg font-bold">StudyFlow AI</p>
              <p className="text-xs text-blue-200">MVP universitario</p>
            </div>
          </div>

          <span className="rounded-full border border-blue-400/30 bg-white/10 px-4 py-2 text-sm text-blue-100 backdrop-blur">
            Sin IA de pago todavía
          </span>
        </nav>

        <div className="grid flex-1 items-center gap-10 lg:grid-cols-2">
          <div>
            <div className="mb-5 inline-flex rounded-full border border-emerald-400/30 bg-emerald-400/10 px-4 py-2 text-sm text-emerald-200">
              🚀 Convierte apuntes en material de estudio
            </div>

            <h1 className="mb-6 text-5xl font-black leading-tight tracking-tight md:text-6xl">
              Sube tus apuntes y crea un examen en segundos.
            </h1>

            <p className="mb-8 max-w-xl text-lg leading-8 text-slate-300">
              Extrae el texto de tus PDFs, detecta palabras clave y genera un
              resumen con preguntas tipo test para estudiar más rápido.
            </p>

            <div className="flex flex-col gap-4 sm:flex-row">
              <label className="group cursor-pointer rounded-2xl bg-blue-500 px-7 py-4 text-center font-bold text-white shadow-xl shadow-blue-500/30 transition hover:-translate-y-1 hover:bg-blue-400">
                {procesandoPDF ? "Procesando PDF..." : "📄 Seleccionar PDF"}

                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".pdf"
                  className="hidden"
                  onChange={seleccionarPDF}
                  disabled={procesandoPDF}
                />
              </label>

              {(nombrePDF || hayResultados) && (
                <button
                  onClick={resetear}
                  className="rounded-2xl border border-white/20 bg-white/10 px-7 py-4 font-bold text-white backdrop-blur transition hover:bg-white/20"
                >
                  Limpiar
                </button>
              )}
            </div>

            <div className="mt-8 grid gap-3 text-sm text-slate-300 sm:grid-cols-3">
              <div className="rounded-2xl border border-white/10 bg-white/5 p-4">
                <p className="text-2xl">1️⃣</p>
                <p className="mt-2 font-semibold text-white">Sube PDF</p>
                <p className="mt-1">Apuntes con texto seleccionable.</p>
              </div>

              <div className="rounded-2xl border border-white/10 bg-white/5 p-4">
                <p className="text-2xl">2️⃣</p>
                <p className="mt-2 font-semibold text-white">Analiza</p>
                <p className="mt-1">Extraemos texto y palabras clave.</p>
              </div>

              <div className="rounded-2xl border border-white/10 bg-white/5 p-4">
                <p className="text-2xl">3️⃣</p>
                <p className="mt-2 font-semibold text-white">Practica</p>
                <p className="mt-1">Modo estudio o modo examen.</p>
              </div>
            </div>
          </div>

          <div className="rounded-3xl border border-white/10 bg-white/10 p-6 shadow-2xl backdrop-blur">
            <div className="mb-5 flex items-center justify-between">
              <h2 className="text-xl font-bold">Panel del documento</h2>
              <span className="rounded-full bg-blue-500/20 px-3 py-1 text-xs text-blue-100">
                Vista previa
              </span>
            </div>

            {!nombrePDF && !procesandoPDF && (
              <div className="flex min-h-80 flex-col items-center justify-center rounded-2xl border border-dashed border-white/20 bg-slate-950/40 p-8 text-center">
                <p className="text-6xl">📄</p>
                <p className="mt-4 text-xl font-bold">Todavía no hay PDF</p>
                <p className="mt-2 text-slate-400">
                  Selecciona un archivo para empezar.
                </p>
              </div>
            )}

            {procesandoPDF && (
              <div className="flex min-h-80 flex-col items-center justify-center rounded-2xl border border-white/10 bg-slate-950/40 p-8 text-center">
                <div className="mb-5 h-12 w-12 animate-spin rounded-full border-4 border-blue-300 border-t-transparent" />
                <p className="text-xl font-bold">Procesando PDF...</p>
                <p className="mt-2 text-slate-400">
                  Estamos extrayendo el texto del documento.
                </p>
              </div>
            )}

            {nombrePDF && !procesandoPDF && (
              <div className="space-y-5">
                <div className="rounded-2xl border border-white/10 bg-slate-950/40 p-5">
                  <p className="text-sm text-slate-400">Archivo seleccionado</p>
                  <p className="mt-2 break-words font-bold">{nombrePDF}</p>
                </div>

                {mensaje && (
                  <div
                    className={`rounded-2xl border p-4 ${
                      pdfValido
                        ? "border-emerald-400/30 bg-emerald-400/10 text-emerald-100"
                        : "border-yellow-400/30 bg-yellow-400/10 text-yellow-100"
                    }`}
                  >
                    {pdfValido ? "✅" : "⚠️"} {mensaje}
                  </div>
                )}

                {paginas > 0 && (
                  <div className="grid gap-4 sm:grid-cols-2">
                    <div className="rounded-2xl bg-white/10 p-5">
                      <p className="text-sm text-slate-400">Páginas</p>
                      <p className="mt-2 text-3xl font-black">{paginas}</p>
                    </div>

                    <div className="rounded-2xl bg-white/10 p-5">
                      <p className="text-sm text-slate-400">Caracteres</p>
                      <p className="mt-2 text-3xl font-black">{caracteres}</p>
                    </div>
                  </div>
                )}

                {texto && (
                  <div className="rounded-2xl border border-white/10 bg-slate-950/40 p-5">
                    <h3 className="mb-3 font-bold">Primeros caracteres</h3>
                    <p className="max-h-52 overflow-y-auto whitespace-pre-wrap text-sm leading-6 text-slate-300">
                      {texto.slice(0, 1000)}
                    </p>
                  </div>
                )}

                {pdfValido && (
                  <div className="space-y-4">
                    <div>
                      <p className="mb-3 text-sm font-semibold text-slate-300">
                        ¿Cuántas preguntas tipo test quieres?
                      </p>

                      <div className="grid grid-cols-5 gap-2">
                        {[10, 20, 25, 30, 50].map((numero) => (
                          <button
                            key={numero}
                            onClick={() => setCantidadPreguntas(numero)}
                            className={`rounded-xl px-3 py-3 text-sm font-bold transition ${
                              cantidadPreguntas === numero
                                ? "bg-emerald-500 text-white shadow-lg shadow-emerald-500/20"
                                : "bg-white/10 text-slate-200 hover:bg-white/20"
                            }`}
                          >
                            {numero}
                          </button>
                        ))}
                      </div>
                    </div>

                    <button
                      onClick={generarContenido}
                      disabled={generando}
                      className="w-full rounded-2xl bg-emerald-500 px-6 py-4 font-black text-white shadow-xl shadow-emerald-500/20 transition hover:-translate-y-1 hover:bg-emerald-400 disabled:cursor-not-allowed disabled:bg-gray-500"
                    >
                      {generando
                        ? "Generando material..."
                        : `✨ Generar resumen y ${cantidadPreguntas} preguntas`}
                    </button>
                  </div>
                )}

                {!pdfValido && paginas > 0 && (
                  <div className="rounded-2xl border border-yellow-400/20 bg-yellow-400/10 p-4 text-sm text-yellow-100">
                    Este PDF parece tener poco texto extraíble. En la versión 1
                    trabajaremos con PDFs donde el texto se pueda seleccionar.
                  </div>
                )}
              </div>
            )}
          </div>
        </div>

        {generando && (
          <section className="mt-10 rounded-3xl border border-white/10 bg-white/10 p-8 text-center backdrop-blur">
            <div className="mx-auto mb-4 h-10 w-10 animate-spin rounded-full border-4 border-emerald-300 border-t-transparent" />
            <p className="text-xl font-bold">
              Preparando tu material de estudio...
            </p>
            <p className="mt-2 text-slate-300">
              Buscando palabras clave, resumen y preguntas.
            </p>
          </section>
        )}

        {palabrasClave.length > 0 && (
          <section className="mt-10 rounded-3xl border border-white/10 bg-white/10 p-8 backdrop-blur">
            <h2 className="mb-5 text-2xl font-black">🔑 Palabras clave</h2>

            <div className="flex flex-wrap gap-3">
              {palabrasClave.map((palabra, index) => (
                <span
                  key={index}
                  className="rounded-full bg-blue-500/20 px-4 py-2 text-sm font-semibold text-blue-100"
                >
                  {palabra}
                </span>
              ))}
            </div>
          </section>
        )}

        {resumen && (
          <section className="mt-8 rounded-3xl border border-white/10 bg-white/10 p-8 backdrop-blur">
            <div className="mb-5 flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
              <div>
                <h2 className="text-2xl font-black">📝 Resumen</h2>
                <p className="mt-1 text-sm text-slate-300">
                  Puedes copiarlo y pegarlo en Word, Notion o tus apuntes.
                </p>
              </div>

              <button
                onClick={copiarResumen}
                className="rounded-2xl border border-white/20 bg-white/10 px-4 py-2 text-sm font-bold text-white transition hover:bg-white/20"
              >
                {copiado ? "✅ Copiado" : "📋 Copiar resumen"}
              </button>
            </div>

            <p className="whitespace-pre-wrap leading-8 text-slate-200">
              {resumen}
            </p>
          </section>
        )}

        {preguntas.length > 0 && (
          <section className="mb-16 mt-8 rounded-3xl border border-white/10 bg-white/10 p-8 backdrop-blur">
            <div className="mb-6 flex flex-col justify-between gap-4 md:flex-row md:items-center">
              <div>
                <h2 className="text-2xl font-black">❓ Preguntas tipo test</h2>
                <p className="mt-1 text-sm text-slate-300">
                  Practica en modo estudio o ponte a prueba en modo examen.
                </p>
              </div>

              <div className="flex flex-col gap-2 sm:flex-row">
                <button
                  onClick={descargarResultados}
                  className="rounded-2xl border border-white/20 bg-white/10 px-4 py-2 text-sm font-bold text-white transition hover:bg-white/20"
                >
                  ⬇️ Descargar TXT
                </button>

                <div className="flex gap-2 rounded-2xl bg-slate-950/40 p-2">
                  <button
                    onClick={() => {
                      setModo("estudio");
                      setExamenCorregido(false);
                    }}
                    className={`rounded-xl px-4 py-2 text-sm font-bold transition ${
                      modo === "estudio"
                        ? "bg-blue-500 text-white"
                        : "text-slate-300 hover:bg-white/10"
                    }`}
                  >
                    Modo estudio
                  </button>

                  <button
                    onClick={() => {
                      setModo("examen");
                      setExamenCorregido(false);
                      setRespuestasUsuario(Array(preguntas.length).fill(""));
                    }}
                    className={`rounded-xl px-4 py-2 text-sm font-bold transition ${
                      modo === "examen"
                        ? "bg-emerald-500 text-white"
                        : "text-slate-300 hover:bg-white/10"
                    }`}
                  >
                    Modo examen
                  </button>
                </div>
              </div>
            </div>

            {modo === "examen" && (
              <div className="mb-6 rounded-2xl border border-emerald-400/20 bg-emerald-400/10 p-5">
                <p className="font-bold text-emerald-100">
                  🧪 Modo examen activado
                </p>

                <p className="mt-2 text-sm text-emerald-100/80">
                  Elige una respuesta por pregunta. Cuando termines, pulsa
                  “Corregir examen”.
                </p>

                {examenCorregido && (
                  <div className="mt-4 rounded-xl bg-slate-950/40 p-4">
                    <p className="text-xl font-black">
                      Nota: {respuestasCorrectas}/{preguntas.length}
                    </p>

                    <p className="mt-1 text-sm">
                      Porcentaje:{" "}
                      {Math.round(
                        (respuestasCorrectas / preguntas.length) * 100
                      )}
                      %
                    </p>
                  </div>
                )}
              </div>
            )}

            <div className="space-y-5">
              {preguntas.map((pregunta, index) => (
                <div
                  key={index}
                  className="rounded-2xl border border-white/10 bg-slate-950/40 p-5"
                >
                  <h3 className="mb-4 font-bold">
                    {index + 1}. {pregunta.pregunta}
                  </h3>

                  <ul className="space-y-2">
                    {pregunta.opciones.map((opcion, i) => {
                      const seleccionada =
                        respuestasUsuario[index] === opcion;
                      const esCorrecta = opcion === pregunta.respuesta;

                      let estilos =
                        "border-white/10 bg-white/5 text-slate-200 hover:bg-white/10";

                      if (modo === "examen" && seleccionada) {
                        estilos =
                          "border-blue-400/40 bg-blue-500/20 text-blue-100";
                      }

                      if (modo === "examen" && examenCorregido && esCorrecta) {
                        estilos =
                          "border-emerald-400/40 bg-emerald-500/20 text-emerald-100";
                      }

                      if (
                        modo === "examen" &&
                        examenCorregido &&
                        seleccionada &&
                        !esCorrecta
                      ) {
                        estilos =
                          "border-red-400/40 bg-red-500/20 text-red-100";
                      }

                      return (
                        <li key={i}>
                          <button
                            onClick={() =>
                              seleccionarRespuesta(index, opcion)
                            }
                            disabled={modo === "estudio" || examenCorregido}
                            className={`w-full rounded-xl border px-4 py-3 text-left text-sm transition ${estilos}`}
                          >
                            {String.fromCharCode(65 + i)}. {opcion}
                          </button>
                        </li>
                      );
                    })}
                  </ul>

                  {modo === "estudio" && (
                    <p className="mt-4 rounded-xl bg-emerald-400/10 px-4 py-3 text-sm font-semibold text-emerald-200">
                      ✅ Respuesta correcta: {pregunta.respuesta}
                    </p>
                  )}

                  {modo === "examen" && examenCorregido && (
                    <p className="mt-4 rounded-xl bg-emerald-400/10 px-4 py-3 text-sm font-semibold text-emerald-200">
                      ✅ Respuesta correcta: {pregunta.respuesta}
                    </p>
                  )}
                </div>
              ))}
            </div>

            {modo === "examen" && (
              <div className="mt-8 flex flex-col gap-3 sm:flex-row">
                <button
                  onClick={corregirExamen}
                  disabled={examenCorregido}
                  className="flex-1 rounded-2xl bg-emerald-500 px-6 py-4 font-black text-white transition hover:bg-emerald-400 disabled:bg-gray-500"
                >
                  Corregir examen
                </button>

                <button
                  onClick={reiniciarExamen}
                  className="flex-1 rounded-2xl border border-white/20 bg-white/10 px-6 py-4 font-black text-white transition hover:bg-white/20"
                >
                  Reiniciar respuestas
                </button>
              </div>
            )}
          </section>
        )}
      </section>
    </main>
  );
}