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
  const panelDocumentoRef = useRef<HTMLDivElement | null>(null);
  const resultadosRef = useRef<HTMLElement | null>(null);
  const notaRef = useRef<HTMLDivElement | null>(null);

  const [nombrePDF, setNombrePDF] = useState("");
  const [mensaje, setMensaje] = useState("");
  const [paginas, setPaginas] = useState(0);
  const [caracteres, setCaracteres] = useState(0);
  const [texto, setTexto] = useState("");

  const [resumen, setResumen] = useState("");
  const [resumenAbierto, setResumenAbierto] = useState(false);
  const [preguntas, setPreguntas] = useState<Pregunta[]>([]);
  const [palabrasClave, setPalabrasClave] = useState<string[]>([]);

  const [procesandoPDF, setProcesandoPDF] = useState(false);
  const [generando, setGenerando] = useState(false);
  const [cantidadPreguntas, setCantidadPreguntas] = useState(10);

  const [modo, setModo] = useState<Modo>("examen");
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
    setResumenAbierto(false);
    setPreguntas([]);
    setPalabrasClave([]);
    setCantidadPreguntas(10);
    setModo("examen");
    setRespuestasUsuario([]);
    setExamenCorregido(false);
    setCopiado(false);

    if (fileInputRef.current) {
      fileInputRef.current.value = "";
    }
  };

  const bajarAlPanelDocumento = () => {
    setTimeout(() => {
      panelDocumentoRef.current?.scrollIntoView({
        behavior: "smooth",
        block: "start",
      });
    }, 100);
  };

  const bajarAResultados = () => {
    setTimeout(() => {
      resultadosRef.current?.scrollIntoView({
        behavior: "smooth",
        block: "start",
      });
    }, 100);
  };

  const subirANota = () => {
    setTimeout(() => {
      notaRef.current?.scrollIntoView({
        behavior: "smooth",
        block: "center",
      });
    }, 100);
  };

  const seleccionarPDF = async (
    event: React.ChangeEvent<HTMLInputElement>
  ) => {
    const archivo = event.target.files?.[0];

    if (!archivo) return;

    resetear();

    setNombrePDF(archivo.name);
    setProcesandoPDF(true);

    bajarAlPanelDocumento();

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

      bajarAlPanelDocumento();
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
    setResumenAbierto(false);
    setPreguntas([]);
    setPalabrasClave([]);
    setRespuestasUsuario([]);
    setExamenCorregido(false);
    setCopiado(false);
    setModo("examen");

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

      bajarAResultados();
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
    const faltan = preguntas.length - respuestasContestadas;

    if (faltan > 0) {
      const confirmar = window.confirm(
        `Te faltan ${faltan} pregunta${
          faltan === 1 ? "" : "s"
        } por responder. ¿Quieres corregir igualmente?`
      );

      if (!confirmar) return;
    }

    setExamenCorregido(true);
    subirANota();
  };

  const repetirSimulacroCompleto = () => {
    setRespuestasUsuario(Array(preguntas.length).fill(""));
    setExamenCorregido(false);
    setModo("examen");

    bajarAResultados();
  };

  const repetirFalladas = () => {
    const preguntasFalladas = preguntas.filter(
      (pregunta, index) => respuestasUsuario[index] !== pregunta.respuesta
    );

    if (preguntasFalladas.length === 0) {
      setMensaje("Perfecto. No tienes preguntas falladas.");
      return;
    }

    setPreguntas(preguntasFalladas);
    setRespuestasUsuario(Array(preguntasFalladas.length).fill(""));
    setExamenCorregido(false);
    setModo("examen");

    bajarAResultados();
  };

  const obtenerContenidoExamen = (conSoluciones: boolean) => {
    return `
StudyFlow AI - Simulacro de examen

Archivo: ${nombrePDF}

========================
RESUMEN
========================

${resumen}

========================
SIMULACRO TIPO TEST
========================

${preguntas
  .map((pregunta, index) => {
    const opciones = pregunta.opciones
      .map((opcion, i) => `${String.fromCharCode(65 + i)}. ${opcion}`)
      .join("\n");

    const solucion = conSoluciones
      ? `\nRespuesta correcta: ${pregunta.respuesta}\n`
      : "";

    return `
${index + 1}. ${pregunta.pregunta}

${opciones}
${solucion}`;
  })
  .join("\n")}

${
  conSoluciones
    ? "Documento generado con soluciones."
    : "Documento generado sin soluciones."
}
`;
  };

  const descargarArchivoTexto = (contenido: string, nombre: string) => {
    const blob = new Blob([contenido], {
      type: "text/plain;charset=utf-8",
    });

    const url = URL.createObjectURL(blob);

    const enlace = document.createElement("a");
    enlace.href = url;
    enlace.download = nombre;

    document.body.appendChild(enlace);
    enlace.click();

    document.body.removeChild(enlace);
    URL.revokeObjectURL(url);
  };

  const descargarExamenSinSoluciones = () => {
    descargarArchivoTexto(
      obtenerContenidoExamen(false),
      `studyflow-examen-${nombrePDF || "simulacro"}.txt`
    );
  };

  const descargarExamenConSoluciones = () => {
    descargarArchivoTexto(
      obtenerContenidoExamen(true),
      `studyflow-soluciones-${nombrePDF || "simulacro"}.txt`
    );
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

  const preguntasFalladas = preguntas
    .map((pregunta, index) => ({
      pregunta,
      index,
      respuestaUsuario: respuestasUsuario[index],
    }))
    .filter((item) => item.respuestaUsuario !== item.pregunta.respuesta);

  const respuestasContestadas = respuestasUsuario.filter(Boolean).length;
  const pdfValido = caracteres > 500;
  const hayResultados = resumen || preguntas.length > 0;

  const porcentajeProgreso =
    preguntas.length > 0
      ? Math.round((respuestasContestadas / preguntas.length) * 100)
      : 0;

  const porcentajeNota =
    preguntas.length > 0
      ? Math.round((respuestasCorrectas / preguntas.length) * 100)
      : 0;

  const nivelResultado =
    porcentajeNota >= 90
      ? "Excelente"
      : porcentajeNota >= 70
      ? "Buen nivel"
      : porcentajeNota >= 50
      ? "Vas bien, pero necesitas practicar más"
      : "Necesitas repasar el contenido";

  const descripcionResultado =
    porcentajeNota >= 90
      ? "Dominas muy bien este contenido. Revisa los pequeños fallos antes del examen."
      : porcentajeNota >= 70
      ? "Tienes una buena base. Repite las preguntas falladas para reforzar los puntos débiles."
      : porcentajeNota >= 50
      ? "Has entendido parte del contenido, pero conviene repasar y repetir el simulacro."
      : "Todavía hay bastante margen de mejora. Empieza revisando el resumen y repite las preguntas falladas.";

  return (
    <main className="min-h-screen bg-gradient-to-br from-slate-950 via-blue-950 to-slate-900 text-white">
      <section className="mx-auto flex min-h-screen w-full max-w-6xl flex-col px-6 py-10">
        <nav className="mb-12 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-blue-500 text-2xl shadow-lg shadow-blue-500/30">
              🧪
            </div>

            <div>
              <p className="text-lg font-bold">StudyFlow AI</p>
              <p className="text-xs text-blue-200">
                Simulador inteligente de exámenes
              </p>
            </div>
          </div>

          <span className="rounded-full border border-blue-400/30 bg-white/10 px-4 py-2 text-sm text-blue-100 backdrop-blur">
            Preparación con tus propios apuntes
          </span>
        </nav>

        <div className="grid flex-1 items-center gap-10 lg:grid-cols-2">
          <div>
            <div className="mb-5 inline-flex rounded-full border border-emerald-400/30 bg-emerald-400/10 px-4 py-2 text-sm text-emerald-200">
              Entrena antes del examen
            </div>

            <h1 className="mb-6 text-5xl font-black leading-tight tracking-tight md:text-6xl">
              Convierte tus apuntes en un simulacro de examen.
            </h1>

            <p className="mb-8 max-w-xl text-lg leading-8 text-slate-300">
              Sube un PDF, genera preguntas tipo test y practica con una
              experiencia de examen real. Corrige tus respuestas, revisa tus
              fallos y repite las preguntas que necesitas reforzar.
            </p>

            <div className="flex flex-col gap-4 sm:flex-row">
              <label className="group cursor-pointer rounded-2xl bg-blue-500 px-7 py-4 text-center font-bold text-white shadow-xl shadow-blue-500/30 transition hover:-translate-y-1 hover:bg-blue-400">
                {procesandoPDF ? "Procesando documento..." : "Subir PDF"}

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
                  Nuevo simulacro
                </button>
              )}
            </div>

            <div className="mt-8 grid gap-3 text-sm text-slate-300 sm:grid-cols-3">
              <div className="rounded-2xl border border-white/10 bg-white/5 p-4">
                <p className="text-2xl">01</p>
                <p className="mt-2 font-semibold text-white">
                  Sube tus apuntes
                </p>
                <p className="mt-1">Usa un PDF con texto seleccionable.</p>
              </div>

              <div className="rounded-2xl border border-white/10 bg-white/5 p-4">
                <p className="text-2xl">02</p>
                <p className="mt-2 font-semibold text-white">
                  Genera preguntas
                </p>
                <p className="mt-1">Crea un test adaptado al documento.</p>
              </div>

              <div className="rounded-2xl border border-white/10 bg-white/5 p-4">
                <p className="text-2xl">03</p>
                <p className="mt-2 font-semibold text-white">
                  Practica y mejora
                </p>
                <p className="mt-1">Corrige y repite tus fallos.</p>
              </div>
            </div>
          </div>

          <div
            ref={panelDocumentoRef}
            className="scroll-mt-8 rounded-3xl border border-white/10 bg-white/10 p-6 shadow-2xl backdrop-blur"
          >
            <div className="mb-5 flex items-center justify-between">
              <h2 className="text-xl font-bold">Crear simulacro</h2>
              <span className="rounded-full bg-blue-500/20 px-3 py-1 text-xs text-blue-100">
                PDF
              </span>
            </div>

            {!nombrePDF && !procesandoPDF && (
              <div className="flex min-h-80 flex-col items-center justify-center rounded-2xl border border-dashed border-white/20 bg-slate-950/40 p-8 text-center">
                <p className="text-6xl">📄</p>
                <p className="mt-4 text-xl font-bold">Sube tu documento</p>
                <p className="mt-2 text-slate-400">
                  Selecciona un PDF para generar un simulacro tipo test.
                </p>
              </div>
            )}

            {procesandoPDF && (
              <div className="flex min-h-80 flex-col items-center justify-center rounded-2xl border border-white/10 bg-slate-950/40 p-8 text-center">
                <div className="mb-5 h-12 w-12 animate-spin rounded-full border-4 border-blue-300 border-t-transparent" />
                <p className="text-xl font-bold">Analizando documento...</p>
                <p className="mt-2 text-slate-400">
                  Estamos preparando el contenido para crear tu simulacro.
                </p>
              </div>
            )}

            {nombrePDF && !procesandoPDF && (
              <div className="space-y-5">
                <div className="rounded-2xl border border-white/10 bg-slate-950/40 p-5">
                  <p className="text-sm text-slate-400">Documento</p>
                  <p className="mt-2 break-words font-bold">{nombrePDF}</p>

                  {paginas > 0 && (
                    <p className="mt-3 text-sm text-slate-300">
                      {paginas} páginas detectadas
                    </p>
                  )}
                </div>

                {mensaje && (
                  <div
                    className={`rounded-2xl border p-4 ${
                      pdfValido
                        ? "border-emerald-400/30 bg-emerald-400/10 text-emerald-100"
                        : "border-yellow-400/30 bg-yellow-400/10 text-yellow-100"
                    }`}
                  >
                    {pdfValido ? "Documento listo." : "Revisión necesaria."}{" "}
                    {mensaje}
                  </div>
                )}

                {pdfValido && (
                  <div className="space-y-4">
                    <div>
                      <p className="mb-3 text-sm font-semibold text-slate-300">
                        Número de preguntas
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
                        ? "Creando simulacro..."
                        : `Crear simulacro de ${cantidadPreguntas} preguntas`}
                    </button>
                  </div>
                )}

                {!pdfValido && paginas > 0 && (
                  <div className="rounded-2xl border border-yellow-400/20 bg-yellow-400/10 p-4 text-sm text-yellow-100">
                    No se ha detectado suficiente texto útil. Prueba con un PDF
                    donde el texto se pueda seleccionar.
                  </div>
                )}
              </div>
            )}
          </div>
        </div>

        {generando && (
          <section className="mt-10 rounded-3xl border border-white/10 bg-white/10 p-8 text-center backdrop-blur">
            <div className="mx-auto mb-4 h-10 w-10 animate-spin rounded-full border-4 border-emerald-300 border-t-transparent" />
            <p className="text-xl font-bold">Creando tu simulacro...</p>
            <p className="mt-2 text-slate-300">
              Generando resumen y preguntas tipo test.
            </p>
          </section>
        )}

        {hayResultados && (
          <section ref={resultadosRef} className="scroll-mt-8">
            {resumen && (
              <section className="mt-10 rounded-3xl border border-white/10 bg-white/10 p-8 backdrop-blur">
                <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
                  <div>
                    <h2 className="text-2xl font-black">
                      Resumen del documento
                    </h2>
                    <p className="mt-1 text-sm text-slate-300">
                      Puedes abrirlo para repasar antes o después del simulacro.
                    </p>
                  </div>

                  <div className="flex flex-col gap-2 sm:flex-row">
                    <button
                      onClick={() => setResumenAbierto(!resumenAbierto)}
                      className="rounded-2xl bg-blue-500 px-4 py-2 text-sm font-bold text-white transition hover:bg-blue-400"
                    >
                      {resumenAbierto ? "Ocultar resumen" : "Ver resumen"}
                    </button>

                    <button
                      onClick={copiarResumen}
                      className="rounded-2xl border border-white/20 bg-white/10 px-4 py-2 text-sm font-bold text-white transition hover:bg-white/20"
                    >
                      {copiado ? "Copiado" : "Copiar resumen"}
                    </button>
                  </div>
                </div>

                {resumenAbierto && (
                  <p className="mt-6 whitespace-pre-wrap leading-8 text-slate-200">
                    {resumen}
                  </p>
                )}
              </section>
            )}

            {preguntas.length > 0 && (
              <section className="mb-16 mt-8 rounded-3xl border border-white/10 bg-white/10 p-8 backdrop-blur">
                <div className="mb-6 flex flex-col justify-between gap-4 md:flex-row md:items-center">
                  <div>
                    <h2 className="text-2xl font-black">Simulacro tipo test</h2>
                    <p className="mt-1 text-sm text-slate-300">
                      Responde las preguntas, corrige el examen y revisa tus
                      fallos para reforzar el aprendizaje.
                    </p>
                  </div>

                  <div className="flex flex-col gap-2 sm:flex-row">
                    <button
                      onClick={descargarExamenSinSoluciones}
                      className="rounded-2xl border border-white/20 bg-white/10 px-4 py-2 text-sm font-bold text-white transition hover:bg-white/20"
                    >
                      Descargar examen
                    </button>

                    <button
                      onClick={descargarExamenConSoluciones}
                      className="rounded-2xl border border-white/20 bg-white/10 px-4 py-2 text-sm font-bold text-white transition hover:bg-white/20"
                    >
                      Descargar soluciones
                    </button>

                    <div className="flex gap-2 rounded-2xl bg-slate-950/40 p-2">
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
                        Ver respuestas
                      </button>
                    </div>
                  </div>
                </div>

                {modo === "examen" && (
                  <div className="mb-6 rounded-2xl border border-emerald-400/20 bg-emerald-400/10 p-5">
                    <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
                      <div>
                        <p className="font-bold text-emerald-100">
                          Modo examen activado
                        </p>

                        <p className="mt-2 text-sm text-emerald-100/80">
                          Contestadas: {respuestasContestadas}/
                          {preguntas.length}. Cuando termines, pulsa “Corregir
                          examen”.
                        </p>
                      </div>

                      <p className="text-sm font-bold text-emerald-100">
                        {porcentajeProgreso}% completado
                      </p>
                    </div>

                    <div className="mt-4 h-3 overflow-hidden rounded-full bg-slate-950/50">
                      <div
                        className="h-full rounded-full bg-emerald-400 transition-all"
                        style={{ width: `${porcentajeProgreso}%` }}
                      />
                    </div>

                    {examenCorregido && (
                      <div
                        ref={notaRef}
                        className="mt-5 scroll-mt-8 rounded-2xl border border-white/10 bg-slate-950/50 p-5"
                      >
                        <p className="text-sm font-semibold uppercase tracking-wide text-slate-400">
                          Resultado del simulacro
                        </p>

                        <div className="mt-3 grid gap-4 sm:grid-cols-3">
                          <div className="rounded-2xl bg-white/10 p-4">
                            <p className="text-sm text-slate-300">Nota</p>
                            <p className="mt-1 text-3xl font-black">
                              {respuestasCorrectas}/{preguntas.length}
                            </p>
                          </div>

                          <div className="rounded-2xl bg-white/10 p-4">
                            <p className="text-sm text-slate-300">Acierto</p>
                            <p className="mt-1 text-3xl font-black">
                              {porcentajeNota}%
                            </p>
                          </div>

                          <div className="rounded-2xl bg-white/10 p-4">
                            <p className="text-sm text-slate-300">Falladas</p>
                            <p className="mt-1 text-3xl font-black">
                              {preguntas.length - respuestasCorrectas}
                            </p>
                          </div>
                        </div>

                        <div className="mt-5 rounded-2xl border border-emerald-400/20 bg-emerald-400/10 p-4">
                          <p className="text-lg font-black text-emerald-100">
                            {nivelResultado}
                          </p>
                          <p className="mt-2 text-sm leading-6 text-emerald-100/80">
                            {descripcionResultado}
                          </p>
                        </div>

                        {preguntasFalladas.length > 0 && (
                          <div className="mt-5 rounded-2xl border border-red-400/20 bg-red-400/10 p-5">
                            <div className="mb-4 flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
                              <div>
                                <p className="text-lg font-black text-red-100">
                                  Revisión de fallos
                                </p>
                                <p className="mt-1 text-sm text-red-100/80">
                                  Estas son las preguntas que conviene repasar.
                                </p>
                              </div>

                              <button
                                onClick={repetirFalladas}
                                className="rounded-xl bg-red-500 px-4 py-3 text-sm font-bold text-white transition hover:bg-red-400"
                              >
                                Repetir falladas
                              </button>
                            </div>

                            <div className="space-y-4">
                              {preguntasFalladas.map((item) => (
                                <div
                                  key={item.index}
                                  className="rounded-xl border border-white/10 bg-slate-950/40 p-4"
                                >
                                  <p className="font-bold text-white">
                                    Pregunta {item.index + 1}:{" "}
                                    {item.pregunta.pregunta}
                                  </p>

                                  <p className="mt-3 text-sm text-red-100">
                                    Tu respuesta:{" "}
                                    {item.respuestaUsuario ||
                                      "Sin responder"}
                                  </p>

                                  <p className="mt-2 text-sm text-emerald-100">
                                    Respuesta correcta:{" "}
                                    {item.pregunta.respuesta}
                                  </p>
                                </div>
                              ))}
                            </div>
                          </div>
                        )}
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

                          if (
                            modo === "examen" &&
                            examenCorregido &&
                            esCorrecta
                          ) {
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

                          if (modo === "estudio" && esCorrecta) {
                            estilos =
                              "border-emerald-400/40 bg-emerald-500/20 text-emerald-100";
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

                      {modo === "examen" && examenCorregido && (
                        <p className="mt-4 rounded-xl bg-emerald-400/10 px-4 py-3 text-sm font-semibold text-emerald-200">
                          Respuesta correcta: {pregunta.respuesta}
                        </p>
                      )}

                      {modo === "estudio" && (
                        <p className="mt-4 rounded-xl bg-emerald-400/10 px-4 py-3 text-sm font-semibold text-emerald-200">
                          Respuesta correcta: {pregunta.respuesta}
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
                      onClick={repetirSimulacroCompleto}
                      className="flex-1 rounded-2xl border border-white/20 bg-white/10 px-6 py-4 font-black text-white transition hover:bg-white/20"
                    >
                      Repetir simulacro completo
                    </button>
                  </div>
                )}
              </section>
            )}
          </section>
        )}
      </section>
    </main>
  );
}