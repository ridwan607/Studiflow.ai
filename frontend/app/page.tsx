"use client";

import { useMemo, useState } from "react";

type TipoPregunta = "test" | "verdadero_falso" | "mixto" | "desarrollo";
type ModoCreacion = "pdf" | "tema";
type NivelTema = "basico" | "medio" | "avanzado";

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
  chunksTotales?: number;
  chunksUsados?: number;
  caracteresUsados?: number;
};

type InfoPDF = {
  paginas: number;
  caracteres: number;
  caracteresUsados: number;
  texto: string;
  textoRecortado: boolean;
};

type CorreccionDesarrollo = {
  indice: number;
  nota: number;
  feedback: string;
  puntosAcertados: string[];
  puntosFaltantes: string[];
  respuestaIdeal: string;
};

const MAX_FILE_SIZE_MB = 50;
const MAX_FILE_SIZE_BYTES = MAX_FILE_SIZE_MB * 1024 * 1024;
const MAX_TEXT_LENGTH = 120000;

export default function Home() {
  const [modoCreacion, setModoCreacion] = useState<ModoCreacion>("pdf");
  const [temaLibre, setTemaLibre] = useState("");
  const [instruccionesTema, setInstruccionesTema] = useState("");
  const [nivelTema, setNivelTema] = useState<NivelTema>("medio");

  const [archivo, setArchivo] = useState<File | null>(null);
  const [infoPDF, setInfoPDF] = useState<InfoPDF | null>(null);

  const [cantidadPreguntas, setCantidadPreguntas] = useState(10);
  const [tipoPregunta, setTipoPregunta] = useState<TipoPregunta>("test");

  const [resultado, setResultado] = useState<ResultadoGemini | null>(null);
  const [respuestas, setRespuestas] = useState<Record<number, string>>({});
  const [correccionesDesarrollo, setCorreccionesDesarrollo] = useState<
    Record<number, CorreccionDesarrollo>
  >({});

  const [cargandoPDF, setCargandoPDF] = useState(false);
  const [generando, setGenerando] = useState(false);
  const [corrigiendoDesarrollo, setCorrigiendoDesarrollo] = useState(false);

  const [corregido, setCorregido] = useState(false);
  const [error, setError] = useState("");
  const [mensaje, setMensaje] = useState("");

  const preguntas = resultado?.preguntas ?? [];
  const palabrasClave = resultado?.palabrasClave ?? [];

  const opcionesCantidad =
    tipoPregunta === "desarrollo" ? [3, 5, 10] : [10, 20, 25, 30, 50];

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

  const preguntasFalladas = useMemo(() => {
    if (!corregido) return [];

    return preguntas.filter((pregunta, index) => {
      if (pregunta.tipo === "desarrollo") {
        const correccion = correccionesDesarrollo[index];
        return correccion ? correccion.nota < 5 : false;
      }

      return respuestas[index] !== pregunta.respuesta;
    });
  }, [corregido, preguntas, respuestas, correccionesDesarrollo]);

  const notaDesarrolloMedia = useMemo(() => {
    const correcciones = Object.values(correccionesDesarrollo);

    if (correcciones.length === 0) return null;

    const suma = correcciones.reduce(
      (total, correccion) => total + correccion.nota,
      0
    );

    return Number((suma / correcciones.length).toFixed(1));
  }, [correccionesDesarrollo]);

  const notaFinal = useMemo(() => {
    if (!corregido) return null;

    const numeroObjetivas = preguntasObjetivas.length;
    const correcciones = Object.values(correccionesDesarrollo);
    const numeroDesarrollo = correcciones.length;

    const puntosObjetivas = respuestasCorrectas;
    const puntosMaximosObjetivas = numeroObjetivas;

    const puntosDesarrollo = correcciones.reduce(
      (total, correccion) => total + (correccion.nota / 10) * 2,
      0
    );

    const puntosMaximosDesarrollo = numeroDesarrollo * 2;

    const puntosTotales = puntosObjetivas + puntosDesarrollo;
    const puntosMaximos = puntosMaximosObjetivas + puntosMaximosDesarrollo;

    if (puntosMaximos === 0) return null;

    return Number(((puntosTotales / puntosMaximos) * 10).toFixed(1));
  }, [
    corregido,
    preguntasObjetivas.length,
    respuestasCorrectas,
    correccionesDesarrollo,
  ]);

  const puntosExamenMixto = useMemo(() => {
    const numeroObjetivas = preguntasObjetivas.length;
    const numeroDesarrollo = preguntasDesarrollo.length;

    const puntosMaximosObjetivas = numeroObjetivas;
    const puntosMaximosDesarrollo = numeroDesarrollo * 2;
    const puntosMaximosTotales = puntosMaximosObjetivas + puntosMaximosDesarrollo;

    return {
      numeroObjetivas,
      numeroDesarrollo,
      puntosMaximosObjetivas,
      puntosMaximosDesarrollo,
      puntosMaximosTotales,
    };
  }, [preguntasObjetivas.length, preguntasDesarrollo.length]);

  const porcentajeObjetivo =
    preguntasObjetivas.length > 0
      ? Math.round((respuestasCorrectas / preguntasObjetivas.length) * 100)
      : null;

  const normalizarTexto = (valor: string) =>
    valor
      .toLowerCase()
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .replace(/[^\p{L}\p{N}\s]/gu, "")
      .replace(/\s+/g, " ")
      .trim();

  const temasDebiles =
    preguntasFalladas.length === 0
      ? []
      : Array.from(
          new Set(
            preguntasFalladas.flatMap((pregunta) => {
              const textoPregunta = normalizarTexto(
                `${pregunta.pregunta} ${pregunta.respuesta} ${pregunta.explicacion}`
              );

              const clavesRelacionadas = palabrasClave
                .filter((palabra) =>
                  textoPregunta.includes(normalizarTexto(palabra))
                )
                .slice(0, 2);

              if (clavesRelacionadas.length > 0) {
                return clavesRelacionadas;
              }

              return pregunta.pregunta
                .replace(/[¿?.,:;()"]/g, "")
                .split(/\s+/)
                .filter((palabra) => palabra.length > 6)
                .slice(0, 2);
            })
          )
        )
          .filter(Boolean)
          .slice(0, 6);

  const nivelResultado = useMemo(() => {
    if (notaFinal === null) return "";

    if (notaFinal >= 9) return "Nivel excelente";
    if (notaFinal >= 7) return "Buen nivel";
    if (notaFinal >= 5) return "Aprobado, pero toca repasar";
    return "Necesitas reforzar el tema";
  }, [notaFinal]);

  const descripcionResultado = useMemo(() => {
    if (notaFinal === null) return "";

    if (notaFinal >= 9) {
      return "Dominas muy bien este bloque. Puedes subir la dificultad o generar otro simulacro.";
    }

    if (notaFinal >= 7) {
      return "Vas bien, pero todavía puedes mejorar algunos conceptos concretos.";
    }

    if (notaFinal >= 5) {
      return "Tienes una base, pero hay partes que deberías repasar antes del examen.";
    }

    return "Conviene volver al resumen, repasar los puntos débiles y repetir las preguntas falladas.";
  }, [notaFinal]);

  const limpiarSimulacroActual = () => {
    setResultado(null);
    setRespuestas({});
    setCorreccionesDesarrollo({});
    setCorregido(false);
    setError("");
    setMensaje("");
  };

  const extraerTextoPDFEnCliente = async (archivoPDF: File) => {
    const pdfjs = await import("pdfjs-dist");

    pdfjs.GlobalWorkerOptions.workerSrc = `https://unpkg.com/pdfjs-dist@${pdfjs.version}/build/pdf.worker.min.mjs`;

    const buffer = await archivoPDF.arrayBuffer();

    const pdf = await pdfjs.getDocument({
      data: new Uint8Array(buffer),
      useSystemFonts: true,
    } as any).promise;

    const paginas = pdf.numPages;
    const textosPorPagina: string[] = [];

    for (let numeroPagina = 1; numeroPagina <= paginas; numeroPagina++) {
      const pagina = await pdf.getPage(numeroPagina);
      const contenido = await pagina.getTextContent();

      const textoPagina = contenido.items
        .map((item: any) => {
          if ("str" in item && typeof item.str === "string") {
            return item.str;
          }

          return "";
        })
        .join(" ");

      textosPorPagina.push(textoPagina);
      pagina.cleanup();
    }

    const textoLimpio = textosPorPagina
      .join(" ")
      .replace(/--\s*\d+\s*of\s*\d+\s*--/g, "")
      .replace(/\s+/g, " ")
      .trim();

    const textoRecortado = textoLimpio.slice(0, MAX_TEXT_LENGTH);

    await (pdf as any).destroy?.();

    return {
      paginas,
      caracteres: textoLimpio.length,
      caracteresUsados: textoRecortado.length,
      texto: textoRecortado,
      textoRecortado: textoLimpio.length > MAX_TEXT_LENGTH,
    };
  };

  const seleccionarPDF = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const archivoSeleccionado = event.target.files?.[0];

    setError("");
    setMensaje("");
    setResultado(null);
    setRespuestas({});
    setCorreccionesDesarrollo({});
    setCorregido(false);
    setArchivo(null);
    setInfoPDF(null);

    if (!archivoSeleccionado) return;

    if (archivoSeleccionado.type !== "application/pdf") {
      setError("Selecciona un archivo PDF válido.");
      return;
    }

    if (archivoSeleccionado.size > MAX_FILE_SIZE_BYTES) {
      setError(`El PDF no puede superar los ${MAX_FILE_SIZE_MB} MB.`);
      return;
    }

    try {
      setCargandoPDF(true);
      setMensaje("Extrayendo texto del PDF en tu navegador...");

      const info = await extraerTextoPDFEnCliente(archivoSeleccionado);

      if (info.texto.length < 500) {
        setError(
          "El PDF tiene muy poco texto extraíble. Puede que sea un PDF escaneado o una imagen."
        );
        return;
      }

      setArchivo(archivoSeleccionado);
      setInfoPDF(info);

      setMensaje(
        info.textoRecortado
          ? `PDF cargado. Se usarán ${info.caracteresUsados.toLocaleString(
              "es-ES"
            )} caracteres de ${info.caracteres.toLocaleString(
              "es-ES"
            )} extraídos.`
          : `PDF cargado. Se han extraído ${info.caracteres.toLocaleString(
              "es-ES"
            )} caracteres.`
      );
    } catch (error) {
      console.error(error);
      setError(
        "No se ha podido leer el PDF. Prueba con otro archivo o con un PDF donde el texto se pueda seleccionar."
      );
    } finally {
      setCargandoPDF(false);
    }
  };

  const generarSimulacro = async () => {
    if (modoCreacion === "pdf" && !infoPDF?.texto) {
      setError("Primero sube un PDF válido.");
      return;
    }

    if (modoCreacion === "tema" && temaLibre.trim().length < 3) {
      setError("Escribe un tema para generar el examen.");
      return;
    }

    try {
      setGenerando(true);
      setError("");
      setMensaje(
        modoCreacion === "pdf"
          ? "Generando simulacro con IA..."
          : "Generando examen desde tema con IA..."
      );
      setResultado(null);
      setRespuestas({});
      setCorreccionesDesarrollo({});
      setCorregido(false);

      const response = await fetch("/api/generate-gemini", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          modo: modoCreacion,
          texto: modoCreacion === "pdf" ? infoPDF?.texto : undefined,
          tema: modoCreacion === "tema" ? temaLibre.trim() : undefined,
          nivel: modoCreacion === "tema" ? nivelTema : undefined,
          instruccionesTema:
            modoCreacion === "tema" ? instruccionesTema.trim() : undefined,
          cantidadPreguntas,
          tipoPregunta,
          variacion: Date.now(),
        }),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error || "Error generando el simulacro.");
      }

      setResultado(data);
      setMensaje("Simulacro generado correctamente.");
    } catch (error) {
      console.error(error);
      setError(
        error instanceof Error
          ? error.message
          : "Error desconocido generando el simulacro."
      );
    } finally {
      setGenerando(false);
    }
  };

  const responderPregunta = (indice: number, respuesta: string) => {
    setRespuestas((prev) => ({
      ...prev,
      [indice]: respuesta,
    }));
  };

  const corregirSimulacro = async () => {
    setError("");

    const preguntasSinResponder = preguntas.filter((pregunta, index) => {
      const respuesta = respuestas[index];

      return !respuesta || respuesta.trim().length === 0;
    });

    if (preguntasSinResponder.length > 0) {
      setError("Responde todas las preguntas antes de corregir.");
      return;
    }

    const preguntasDesarrolloConIndice = preguntas
      .map((pregunta, index) => ({ pregunta, index }))
      .filter(({ pregunta }) => pregunta.tipo === "desarrollo");

    if (preguntasDesarrolloConIndice.length === 0) {
      setCorregido(true);
      setMensaje("Simulacro corregido.");
      return;
    }

    try {
      setCorrigiendoDesarrollo(true);
      setMensaje("Corrigiendo respuestas redactadas con IA...");

      const response = await fetch("/api/correct-desarrollo", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          preguntas: preguntasDesarrolloConIndice.map(({ pregunta, index }) => ({
            indice: index,
            pregunta: pregunta.pregunta,
            respuestaIdeal: pregunta.respuesta,
            explicacion: pregunta.explicacion,
            puntosClave: pregunta.puntosClave ?? [],
            criteriosCorreccion: pregunta.criteriosCorreccion ?? [],
            respuestaUsuario: respuestas[index],
          })),
        }),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error || "Error corrigiendo respuestas.");
      }

      const correcciones: Record<number, CorreccionDesarrollo> = {};

      for (const correccion of data.correcciones as CorreccionDesarrollo[]) {
        correcciones[correccion.indice] = correccion;
      }

      setCorreccionesDesarrollo(correcciones);
      setCorregido(true);
      setMensaje("Simulacro corregido.");
    } catch (error) {
      console.error(error);
      setError(
        error instanceof Error
          ? error.message
          : "Error desconocido corrigiendo respuestas de desarrollo."
      );
    } finally {
      setCorrigiendoDesarrollo(false);
    }
  };

  const repetirFalladas = () => {
    if (preguntasFalladas.length === 0 || !resultado) return;

    setResultado({
      ...resultado,
      preguntas: preguntasFalladas,
    });

    setRespuestas({});
    setCorreccionesDesarrollo({});
    setCorregido(false);
    setMensaje("Modo repaso: solo preguntas falladas.");
  };

  const repetirMismasPreguntas = () => {
    setRespuestas({});
    setCorreccionesDesarrollo({});
    setCorregido(false);
    setMensaje("Puedes repetir el simulacro con las mismas preguntas.");
  };

  const nuevoSimulacro = async () => {
    await generarSimulacro();
  };

  const descargarExamen = () => {
    if (!resultado) return;

    const contenido = [
      "STUDYFLOW AI - SIMULACRO",
      "",
      modoCreacion === "pdf"
        ? `Archivo: ${archivo?.name ?? "PDF"}`
        : `Tema: ${temaLibre}`,
      modoCreacion === "tema" ? `Nivel: ${nivelTema}` : "",
      `Tipo: ${tipoPregunta}`,
      `Preguntas: ${preguntas.length}`,
      "",
      "RESUMEN",
      resultado.resumen,
      "",
      "PREGUNTAS",
      ...preguntas.flatMap((pregunta, index) => {
        if (pregunta.tipo === "desarrollo") {
          return [
            "",
            `${index + 1}. ${pregunta.pregunta}`,
            "Respuesta:",
            "",
            "__________________________________________________",
            "__________________________________________________",
            "__________________________________________________",
          ];
        }

        return [
          "",
          `${index + 1}. ${pregunta.pregunta}`,
          ...pregunta.opciones.map((opcion) => `- ${opcion}`),
        ];
      }),
    ]
      .filter(Boolean)
      .join("\n");

    const blob = new Blob([contenido], { type: "text/plain;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const enlace = document.createElement("a");

    enlace.href = url;
    enlace.download = "simulacro-studyflow.txt";
    enlace.click();

    URL.revokeObjectURL(url);
  };

  const descargarSoluciones = () => {
    if (!resultado) return;

    const contenido = [
      "STUDYFLOW AI - SOLUCIONES",
      "",
      modoCreacion === "pdf"
        ? `Archivo: ${archivo?.name ?? "PDF"}`
        : `Tema: ${temaLibre}`,
      modoCreacion === "tema" ? `Nivel: ${nivelTema}` : "",
      "",
      ...preguntas.flatMap((pregunta, index) => {
        const correccion = correccionesDesarrollo[index];

        if (pregunta.tipo === "desarrollo") {
          return [
            "",
            `${index + 1}. ${pregunta.pregunta}`,
            `Respuesta ideal: ${pregunta.respuesta}`,
            pregunta.puntosClave?.length
              ? `Puntos clave: ${pregunta.puntosClave.join(", ")}`
              : "",
            correccion
              ? `Corrección del usuario: ${correccion.nota}/10 - ${correccion.feedback}`
              : "",
          ].filter(Boolean);
        }

        return [
          "",
          `${index + 1}. ${pregunta.pregunta}`,
          `Respuesta correcta: ${pregunta.respuesta}`,
          `Explicación: ${pregunta.explicacion}`,
        ];
      }),
    ]
      .filter(Boolean)
      .join("\n");

    const blob = new Blob([contenido], { type: "text/plain;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const enlace = document.createElement("a");

    enlace.href = url;
    enlace.download = "soluciones-studyflow.txt";
    enlace.click();

    URL.revokeObjectURL(url);
  };

  const theme = {
    main:
      "min-h-screen bg-[radial-gradient(circle_at_top_right,#1E3A8A_0%,#172554_35%,#071226_75%,#020617_100%)] text-white",
    headerBorder: "border-white/0",
    brandBadge:
      "inline-flex rounded-full border border-white/10 bg-white/10 px-4 py-2 text-sm font-black text-white shadow-sm backdrop-blur",
    heroTitle: "text-white",
    heroText: "text-blue-100/90",
    pill:
      "rounded-full border border-white/20 bg-white/10 px-4 py-2 text-blue-50 shadow-sm backdrop-blur",
    privacyCard:
      "rounded-full border border-white/20 bg-white/10 px-5 py-3 text-sm font-bold leading-6 text-blue-50 shadow-sm backdrop-blur lg:max-w-sm",
    card:
      "rounded-3xl border border-white/10 bg-white/10 p-5 shadow-2xl shadow-black/20 backdrop-blur",
    panel:
      "min-h-[650px] rounded-3xl border border-white/10 bg-white/10 p-5 shadow-2xl shadow-black/20 backdrop-blur sm:p-7",
    inner: "rounded-2xl border border-white/10 bg-[#111A3A]/70 p-5",
    cardTitle: "text-white",
    mutedText: "text-blue-100/75",
    softText: "text-blue-200/50",
    uploadBox:
      "mt-5 flex cursor-pointer flex-col items-center justify-center rounded-3xl border border-dashed border-white/15 bg-[#111A3A]/80 px-5 py-10 text-center transition hover:border-blue-300/70 hover:bg-[#172554]/80",
    primaryButton:
      "rounded-2xl bg-[#2F80FF] px-6 py-4 text-base font-black text-white shadow-lg shadow-blue-500/30 transition hover:bg-[#1D6FFF]",
    generateButton:
      "mt-6 w-full rounded-2xl bg-[#2F80FF] px-5 py-4 text-base font-black text-white shadow-lg shadow-blue-500/30 transition hover:bg-[#1D6FFF] disabled:cursor-not-allowed disabled:bg-white/10 disabled:text-blue-200/40",
    correctButton:
      "mt-6 w-full rounded-2xl bg-[#21D4A2] px-5 py-4 text-base font-black text-[#061427] shadow-lg shadow-emerald-400/20 transition hover:bg-[#34E7B4] disabled:cursor-not-allowed disabled:bg-white/10 disabled:text-blue-200/40",
    optionActive: "border-[#2F80FF] bg-[#2F80FF]/20 text-white shadow-sm",
    optionInactive:
      "border-white/10 bg-[#111A3A]/70 text-blue-100 hover:border-blue-300/60 hover:bg-[#172554]/80",
    questionCard:
      "rounded-2xl border border-white/10 bg-[#111A3A]/75 p-5 shadow-xl shadow-black/10",
    answerDefault:
      "border-white/10 bg-[#0B1433]/80 text-blue-100 hover:border-blue-300/60 hover:bg-[#172554]/80",
    answerCorrect: "border-emerald-300/50 bg-emerald-400/15 text-emerald-100",
    answerWrong: "border-red-300/50 bg-red-400/15 text-red-100",
    textarea:
      "min-h-[170px] w-full rounded-2xl border border-white/10 bg-[#0B1433]/80 p-4 text-sm leading-7 text-white outline-none transition placeholder:text-blue-200/40 focus:border-blue-300 disabled:opacity-70",
    input:
      "w-full rounded-2xl border border-white/10 bg-[#0B1433]/80 p-4 text-sm leading-7 text-white outline-none transition placeholder:text-blue-200/40 focus:border-blue-300 disabled:opacity-70",
    infoBox:
      "mt-4 rounded-2xl border border-[#21D4A2]/30 bg-[#21D4A2]/10 p-3 text-sm leading-6 text-emerald-100",
    loadedPdfBox:
      "mt-5 rounded-2xl border border-[#21D4A2]/30 bg-[#21D4A2]/10 p-4",
    loadedPdfTitle: "break-words font-black text-emerald-100",
    loadedPdfText: "mt-2 text-sm text-emerald-100/80",
    emptyBadge:
      "rounded-full border border-[#21D4A2]/30 bg-[#21D4A2]/10 px-4 py-2 text-sm font-black text-emerald-100",
    messageInfo: "border-blue-300/20 bg-blue-400/10 text-blue-100",
    messageError: "border-red-300/20 bg-red-400/10 text-red-100",
    warningBox:
      "mt-4 rounded-2xl border border-amber-300/30 bg-amber-300/10 p-3 text-sm leading-6 text-amber-100",
  };

  return (
    <main className={theme.main}>
      <section className="mx-auto flex min-h-screen w-full max-w-7xl flex-col px-5 py-8 sm:px-8 lg:px-10">
        <header
          className={`flex flex-col gap-8 border-b ${theme.headerBorder} pb-8 lg:flex-row lg:items-center lg:justify-between`}
        >
          <div>
            <div className="flex items-center gap-3">
              <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-[#2F80FF] text-2xl shadow-lg shadow-blue-500/30">
                🧪
              </div>

              <div>
                <div className="text-2xl font-black text-white">
                  StudyFlow AI
                </div>
                <p className="text-sm text-blue-100">
                  Simulador inteligente de exámenes
                </p>
              </div>
            </div>

            <div className="mt-14 inline-flex rounded-full border border-[#21D4A2]/30 bg-[#21D4A2]/10 px-5 py-3 text-sm font-black text-emerald-100">
              Entrena antes del examen
            </div>

            <h1
              className={`mt-8 max-w-4xl text-5xl font-black tracking-tight ${theme.heroTitle} sm:text-7xl`}
            >
              Convierte tus apuntes en un simulacro de examen.
            </h1>

            <p
              className={`mt-8 max-w-3xl text-base leading-8 ${theme.heroText} sm:text-xl`}
            >
              Sube un PDF o escribe un tema, genera preguntas tipo test,
              verdadero/falso, mixtas o redactadas. Corrige tus respuestas,
              revisa tus fallos y repite las preguntas que necesitas reforzar.
            </p>

            <div className="mt-8 flex flex-wrap gap-3 text-sm font-bold">
              <span className={theme.pill}>PDF o tema libre</span>
              <span className={theme.pill}>Test automático</span>
              <span className={theme.pill}>Corrección IA</span>
              <span className={theme.pill}>Preguntas redactadas</span>
            </div>
          </div>

          <div className={theme.privacyCard}>
            Preparación con tus propios apuntes
          </div>
        </header>

        <div className="grid flex-1 gap-6 py-8 lg:grid-cols-[390px_1fr]">
          <aside className="space-y-6">
            <section className={theme.card}>
              <h2 className={`text-xl font-black ${theme.cardTitle}`}>
                1. Elige cómo crear el examen
              </h2>

              <div className="mt-5 grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setModoCreacion("pdf");
                    limpiarSimulacroActual();
                  }}
                  className={`rounded-2xl border p-3 text-left transition ${
                    modoCreacion === "pdf"
                      ? theme.optionActive
                      : theme.optionInactive
                  }`}
                >
                  <span className="block text-sm font-black">Desde PDF</span>
                  <span className="mt-1 block text-xs opacity-70">
                    Usa tus apuntes
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setModoCreacion("tema");
                    limpiarSimulacroActual();
                  }}
                  className={`rounded-2xl border p-3 text-left transition ${
                    modoCreacion === "tema"
                      ? theme.optionActive
                      : theme.optionInactive
                  }`}
                >
                  <span className="block text-sm font-black">Desde tema</span>
                  <span className="mt-1 block text-xs opacity-70">
                    Sin archivo
                  </span>
                </button>
              </div>

              {modoCreacion === "pdf" && (
                <>
                  <p className={`mt-5 text-sm leading-6 ${theme.mutedText}`}>
                    Elige un tema, capítulo o bloque de apuntes. Funciona mejor
                    con PDFs donde el texto se puede seleccionar.
                  </p>

                  <label className={theme.uploadBox}>
                    <span className={theme.primaryButton}>
                      {cargandoPDF ? "Leyendo PDF..." : "Subir PDF"}
                    </span>

                    <span
                      className={`mt-4 text-sm font-semibold ${theme.mutedText}`}
                    >
                      Arrastra o selecciona un archivo
                    </span>

                    <span className={`mt-2 text-xs ${theme.softText}`}>
                      Máximo {MAX_FILE_SIZE_MB} MB
                    </span>

                    <input
                      type="file"
                      accept="application/pdf"
                      className="hidden"
                      onChange={seleccionarPDF}
                      disabled={
                        cargandoPDF || generando || corrigiendoDesarrollo
                      }
                    />
                  </label>

                  {archivo && infoPDF && (
                    <div className={theme.loadedPdfBox}>
                      <p className={theme.loadedPdfTitle}>{archivo.name}</p>

                      <p className={theme.loadedPdfText}>
                        {infoPDF.paginas} páginas ·{" "}
                        {infoPDF.caracteresUsados.toLocaleString("es-ES")}{" "}
                        caracteres usados
                      </p>

                      {infoPDF.textoRecortado && (
                        <p className="mt-2 text-xs leading-5 text-yellow-300">
                          El documento es largo. Se ha usado una parte del texto
                          para mantener el simulacro estable.
                        </p>
                      )}
                    </div>
                  )}
                </>
              )}

              {modoCreacion === "tema" && (
                <>
                  <p className={`mt-5 text-sm leading-6 ${theme.mutedText}`}>
                    Escribe el tema y StudyFlow AI generará un examen con
                    conocimiento general.
                  </p>

                  <div className={theme.warningBox}>
                    Aviso: al no subir apuntes, el examen no se ajustará a tu
                    temario exacto. Para máxima precisión usa el modo PDF.
                  </div>

                  <div className="mt-5">
                    <label className={`text-sm font-black ${theme.mutedText}`}>
                      Tema del examen
                    </label>

                    <input
                      value={temaLibre}
                      onChange={(event) => setTemaLibre(event.target.value)}
                      placeholder="Ej: Seguridad en Oracle, redes TCP/IP, álgebra lineal..."
                      className={`mt-3 ${theme.input}`}
                      disabled={generando || corrigiendoDesarrollo}
                    />
                  </div>

                  <div className="mt-5">
                    <label className={`text-sm font-black ${theme.mutedText}`}>
                      Nivel
                    </label>

                    <div className="mt-3 grid grid-cols-3 gap-2">
                      {[
                        {
                          label: "Básico",
                          value: "basico",
                          description: "Conceptos",
                        },
                        {
                          label: "Medio",
                          value: "medio",
                          description: "Aplicación",
                        },
                        {
                          label: "Avanzado",
                          value: "avanzado",
                          description: "Casos difíciles",
                        },
                      ].map((nivel) => (
                        <button
                          key={nivel.value}
                          type="button"
                          onClick={() => setNivelTema(nivel.value as NivelTema)}
                          className={`rounded-2xl border p-3 text-left transition ${
                            nivelTema === nivel.value
                              ? theme.optionActive
                              : theme.optionInactive
                          }`}
                        >
                          <span className="block text-sm font-black">
                            {nivel.label}
                          </span>
                          <span className="mt-1 block text-xs opacity-70">
                            {nivel.description}
                          </span>
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="mt-5">
                    <label className={`text-sm font-black ${theme.mutedText}`}>
                      Instrucciones opcionales
                    </label>

                    <textarea
                      value={instruccionesTema}
                      onChange={(event) =>
                        setInstruccionesTema(event.target.value)
                      }
                      placeholder="Ej: céntrate en roles, privilegios, auditoría y perfiles..."
                      className={`mt-3 min-h-[110px] ${theme.input}`}
                      disabled={generando || corrigiendoDesarrollo}
                    />
                  </div>
                </>
              )}
            </section>

            <section className={theme.card}>
              <h2 className={`text-xl font-black ${theme.cardTitle}`}>
                2. Configura el simulacro
              </h2>

              <div className="mt-5">
                <label className={`text-sm font-black ${theme.mutedText}`}>
                  Tipo de preguntas
                </label>

                <div className="mt-3 grid grid-cols-2 gap-2">
                  {[
                    {
                      label: "Test",
                      value: "test",
                      description: "4 opciones",
                    },
                    {
                      label: "V/F",
                      value: "verdadero_falso",
                      description: "Verdadero/Falso",
                    },
                    {
                      label: "Mixto",
                      value: "mixto",
                      description: "Test + V/F + redactar",
                    },
                    {
                      label: "Redactar",
                      value: "desarrollo",
                      description: "Respuesta larga",
                    },
                  ].map((opcion) => (
                    <button
                      key={opcion.value}
                      type="button"
                      onClick={() => {
                        const nuevoTipo = opcion.value as TipoPregunta;
                        setTipoPregunta(nuevoTipo);
                        setCantidadPreguntas(
                          nuevoTipo === "desarrollo" ? 3 : 10
                        );
                      }}
                      className={`rounded-2xl border p-3 text-left transition ${
                        tipoPregunta === opcion.value
                          ? theme.optionActive
                          : theme.optionInactive
                      }`}
                    >
                      <span className="block text-sm font-black">
                        {opcion.label}
                      </span>
                      <span className="mt-1 block text-xs opacity-70">
                        {opcion.description}
                      </span>
                    </button>
                  ))}
                </div>
              </div>

              <div className="mt-5">
                <label className={`text-sm font-black ${theme.mutedText}`}>
                  Número de preguntas
                </label>

                <div className="mt-3 grid grid-cols-5 gap-2">
                  {opcionesCantidad.map((cantidad) => (
                    <button
                      key={cantidad}
                      type="button"
                      onClick={() => setCantidadPreguntas(cantidad)}
                      className={`rounded-xl border px-3 py-3 text-sm font-black transition ${
                        cantidadPreguntas === cantidad
                          ? theme.optionActive
                          : theme.optionInactive
                      }`}
                    >
                      {cantidad}
                    </button>
                  ))}
                </div>
              </div>

              <button
                type="button"
                onClick={generarSimulacro}
                disabled={
                  generando ||
                  cargandoPDF ||
                  (modoCreacion === "pdf" && !infoPDF) ||
                  (modoCreacion === "tema" && temaLibre.trim().length < 3)
                }
                className={theme.generateButton}
              >
                {generando ? "Generando..." : "Generar simulacro"}
              </button>

              {tipoPregunta === "mixto" && (
                <p className={theme.infoBox}>
                  El modo mixto combina preguntas tipo test, verdadero/falso y
                  algunas preguntas redactadas.
                </p>
              )}

              {tipoPregunta === "desarrollo" && (
                <p className={theme.infoBox}>
                  En modo redactar, la IA corregirá tus respuestas con nota,
                  puntos acertados, puntos faltantes y respuesta ideal.
                </p>
              )}
            </section>

            {(mensaje || error) && (
              <section
                className={`rounded-3xl border p-5 text-sm leading-6 ${
                  error ? theme.messageError : theme.messageInfo
                }`}
              >
                {error || mensaje}
              </section>
            )}
          </aside>

          <section className={theme.panel}>
            {!resultado && (
              <div className="flex h-full min-h-[550px] flex-col items-center justify-center text-center">
                {error && (
                  <div className="mb-6 w-full max-w-lg rounded-2xl border border-red-300/30 bg-red-400/10 p-5 text-sm leading-6 text-red-100">
                    {error}
                  </div>
                )}
                <div className={theme.emptyBadge}>
                  {modoCreacion === "pdf"
                    ? "Listo para practicar con PDF"
                    : "Listo para practicar desde tema"}
                </div>

                <h2
                  className={`mt-6 max-w-xl text-3xl font-black ${theme.cardTitle} sm:text-4xl`}
                >
                  {modoCreacion === "pdf"
                    ? "Sube un PDF y genera tu primer examen"
                    : "Escribe un tema y genera tu primer examen"}
                </h2>

                <p
                  className={`mt-4 max-w-lg text-sm leading-7 ${theme.mutedText} sm:text-base`}
                >
                  Aquí aparecerá el resumen, las preguntas, las respuestas y la
                  corrección del simulacro.
                </p>
              </div>
            )}

            {resultado && (
              <div>
                <div
                  className={`flex flex-col gap-4 border-b ${theme.headerBorder} pb-6 md:flex-row md:items-start md:justify-between`}
                >
                  <div>
                    <p
                      className={`text-sm font-black uppercase tracking-[0.25em] ${theme.mutedText}`}
                    >
                      Simulacro generado
                    </p>

                    <h2
                      className={`mt-3 text-3xl font-black ${theme.cardTitle}`}
                    >
                      {preguntas.length} preguntas
                    </h2>

                    <p className={`mt-2 text-sm ${theme.mutedText}`}>
                      {modoCreacion === "pdf"
                        ? archivo?.name
                        : `Tema: ${temaLibre} · Nivel ${nivelTema}`}
                    </p>

                    {resultado.aviso && (
                      <p className="mt-2 text-sm text-yellow-300">
                        {resultado.aviso}
                      </p>
                    )}
                  </div>

                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={descargarExamen}
                      className={`rounded-xl border px-4 py-2 text-sm font-black transition ${theme.optionInactive}`}
                    >
                      Descargar examen
                    </button>

                    <button
                      type="button"
                      onClick={descargarSoluciones}
                      className={`rounded-xl border px-4 py-2 text-sm font-black transition ${theme.optionInactive}`}
                    >
                      Descargar soluciones
                    </button>
                  </div>
                </div>

                <section className={`mt-6 ${theme.inner}`}>
                  <h3 className={`text-lg font-black ${theme.cardTitle}`}>
                    Resumen del tema
                  </h3>
                  <p
                    className={`mt-3 whitespace-pre-line text-sm leading-7 ${theme.mutedText}`}
                  >
                    {resultado.resumen}
                  </p>

                  {palabrasClave.length > 0 && (
                    <div className="mt-5 flex flex-wrap gap-2">
                      {palabrasClave.map((palabra) => (
                        <span key={palabra} className={theme.pill}>
                          {palabra}
                        </span>
                      ))}
                    </div>
                  )}
                </section>

                {corregido && (
                  <section className="mt-6 rounded-2xl border border-emerald-300 bg-emerald-50 p-5 text-emerald-950">
                    <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
                      <div>
                        <p className="text-lg font-black">Resultado</p>

                        <p className="mt-2 text-4xl font-black">
                          {notaFinal !== null ? `${notaFinal}/10` : "Corregido"}
                        </p>

                        {tipoPregunta === "mixto" && (
                          <div className="mt-4 rounded-2xl border border-emerald-200 bg-white p-4 text-sm leading-6 text-emerald-900">
                            <p className="font-black text-slate-950">
                              Rúbrica del modo mixto
                            </p>

                            <p className="mt-2">
                              Las preguntas tipo test y verdadero/falso valen{" "}
                              <span className="font-black">1 punto bruto</span>{" "}
                              cada una.
                            </p>

                            <p>
                              Las preguntas redactadas valen{" "}
                              <span className="font-black">
                                2 puntos brutos
                              </span>{" "}
                              cada una porque requieren explicar la respuesta.
                            </p>

                            <p className="mt-2">
                              En este simulacro hay{" "}
                              <span className="font-black">
                                {puntosExamenMixto.numeroObjetivas}
                              </span>{" "}
                              preguntas objetivas y{" "}
                              <span className="font-black">
                                {puntosExamenMixto.numeroDesarrollo}
                              </span>{" "}
                              redactadas. Total:{" "}
                              <span className="font-black">
                                {puntosExamenMixto.puntosMaximosTotales}
                              </span>{" "}
                              puntos brutos, convertidos a nota sobre 10.
                            </p>
                          </div>
                        )}

                        {porcentajeObjetivo !== null && (
                          <p className="mt-3 text-sm text-emerald-800">
                            Objetivas: {respuestasCorrectas}/
                            {preguntasObjetivas.length} correctas ·{" "}
                            {porcentajeObjetivo}% acierto
                          </p>
                        )}

                        {notaDesarrolloMedia !== null && (
                          <p className="mt-2 text-sm text-emerald-800">
                            Redactadas: nota media {notaDesarrolloMedia}/10
                          </p>
                        )}
                      </div>

                      <div className="rounded-2xl border border-emerald-200 bg-white p-4">
                        <p className="font-black">{nivelResultado}</p>

                        <p className="mt-2 max-w-md text-sm leading-6 text-emerald-800">
                          {descripcionResultado}
                        </p>
                      </div>
                    </div>

                    {temasDebiles.length > 0 && (
                      <div className="mt-5 rounded-2xl border border-yellow-200 bg-yellow-50 p-4">
                        <p className="text-lg font-black text-yellow-900">
                          Puntos débiles detectados
                        </p>

                        <p className="mt-2 text-sm leading-6 text-yellow-800">
                          Estos son los conceptos que más te conviene repasar:
                        </p>

                        <div className="mt-4 flex flex-wrap gap-2">
                          {temasDebiles.map((tema) => (
                            <span
                              key={tema}
                              className="rounded-full border border-yellow-200 bg-white px-3 py-1 text-sm font-semibold text-yellow-900"
                            >
                              {tema}
                            </span>
                          ))}
                        </div>
                      </div>
                    )}

                    <div className="mt-5 flex flex-wrap gap-3">
                      {preguntasFalladas.length > 0 && (
                        <button
                          type="button"
                          onClick={repetirFalladas}
                          className="rounded-xl bg-yellow-400 px-4 py-3 text-sm font-black text-slate-950 hover:bg-yellow-300"
                        >
                          Repetir falladas
                        </button>
                      )}

                      <button
                        type="button"
                        onClick={repetirMismasPreguntas}
                        className="rounded-xl border border-emerald-200 bg-white px-4 py-3 text-sm font-black text-emerald-900 hover:bg-emerald-50"
                      >
                        Repetir mismas
                      </button>

                      <button
                        type="button"
                        onClick={nuevoSimulacro}
                        disabled={generando}
                        className="rounded-xl bg-blue-600 px-4 py-3 text-sm font-black text-white hover:bg-blue-500 disabled:bg-slate-300 disabled:text-slate-500"
                      >
                        Nuevo simulacro
                      </button>
                    </div>
                  </section>
                )}

                <section className="mt-6 space-y-5">
                  {preguntas.map((pregunta, index) => {
                    const respuestaUsuario = respuestas[index];

                    const esCorrecta =
                      pregunta.tipo !== "desarrollo" &&
                      corregido &&
                      respuestaUsuario === pregunta.respuesta;

                    const esIncorrecta =
                      pregunta.tipo !== "desarrollo" &&
                      corregido &&
                      respuestaUsuario !== pregunta.respuesta;

                    const correccionDesarrollo = correccionesDesarrollo[index];

                    return (
                      <article
                        key={`${pregunta.pregunta}-${index}`}
                        className={theme.questionCard}
                      >
                        <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                          <h3
                            className={`text-lg font-black leading-7 ${theme.cardTitle}`}
                          >
                            {index + 1}. {pregunta.pregunta}
                          </h3>

                          <span
                            className={`w-fit rounded-full px-3 py-1 text-xs font-black uppercase tracking-wide ${
                              pregunta.tipo === "desarrollo"
                                ? "bg-purple-100 text-purple-800"
                                : pregunta.tipo === "test"
                                ? "bg-blue-100 text-blue-800"
                                : "bg-emerald-100 text-emerald-800"
                            }`}
                          >
                            {pregunta.tipo === "desarrollo"
                              ? "Redactar"
                              : pregunta.tipo === "test"
                              ? "Test"
                              : "Verdadero/Falso"}
                          </span>
                        </div>

                        {pregunta.tipo === "desarrollo" ? (
                          <div className="mt-5">
                            <textarea
                              value={respuestaUsuario ?? ""}
                              onChange={(event) =>
                                responderPregunta(index, event.target.value)
                              }
                              disabled={corregido || corrigiendoDesarrollo}
                              placeholder="Escribe aquí tu respuesta..."
                              className={theme.textarea}
                            />

                            {!corregido && (
                              <p className={`mt-2 text-xs ${theme.softText}`}>
                                Responde como en un examen real: define,
                                explica y menciona los puntos clave.
                              </p>
                            )}
                          </div>
                        ) : (
                          <div className="mt-5 grid gap-3">
                            {pregunta.opciones.map((opcion) => {
                              const seleccionada = respuestaUsuario === opcion;
                              const correcta = pregunta.respuesta === opcion;

                              let clase = theme.answerDefault;

                              if (corregido && correcta) {
                                clase = theme.answerCorrect;
                              }

                              if (corregido && seleccionada && !correcta) {
                                clase = theme.answerWrong;
                              }

                              if (!corregido && seleccionada) {
                                clase = theme.optionActive;
                              }

                              return (
                                <button
                                  key={opcion}
                                  type="button"
                                  onClick={() =>
                                    responderPregunta(index, opcion)
                                  }
                                  disabled={corregido}
                                  className={`rounded-2xl border px-4 py-3 text-left text-sm font-semibold transition ${clase}`}
                                >
                                  {opcion}
                                </button>
                              );
                            })}
                          </div>
                        )}

                        {corregido && pregunta.tipo !== "desarrollo" && (
                          <div
                            className={`mt-5 rounded-2xl border p-4 ${
                              esCorrecta
                                ? "border-emerald-300 bg-emerald-50 text-emerald-900"
                                : esIncorrecta
                                ? "border-red-300 bg-red-50 text-red-900"
                                : "border-slate-200 bg-slate-50 text-slate-900"
                            }`}
                          >
                            <p className="font-black">
                              {esCorrecta ? "Correcta" : "Incorrecta"}
                            </p>

                            <p className="mt-2 text-sm leading-6">
                              Respuesta correcta:{" "}
                              <span className="font-bold">
                                {pregunta.respuesta}
                              </span>
                            </p>

                            <p className="mt-2 text-sm leading-6">
                              {pregunta.explicacion}
                            </p>
                          </div>
                        )}

                        {corregido &&
                          pregunta.tipo === "desarrollo" &&
                          correccionDesarrollo && (
                            <div className="mt-5 rounded-2xl border border-purple-200 bg-purple-50 p-4 text-purple-900">
                              <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                                <p className="text-lg font-black">
                                  Corrección IA
                                </p>

                                <p className="rounded-full bg-purple-600 px-4 py-2 text-sm font-black text-white">
                                  {correccionDesarrollo.nota}/10
                                </p>
                              </div>

                              <p className="mt-4 text-sm leading-7">
                                {correccionDesarrollo.feedback}
                              </p>

                              {correccionDesarrollo.puntosAcertados.length >
                                0 && (
                                <div className="mt-4">
                                  <p className="font-bold text-emerald-900">
                                    Has acertado:
                                  </p>

                                  <ul className="mt-2 list-disc space-y-1 pl-5 text-sm leading-6 text-emerald-800">
                                    {correccionDesarrollo.puntosAcertados.map(
                                      (punto) => (
                                        <li key={punto}>{punto}</li>
                                      )
                                    )}
                                  </ul>
                                </div>
                              )}

                              {correccionDesarrollo.puntosFaltantes.length >
                                0 && (
                                <div className="mt-4">
                                  <p className="font-bold text-yellow-900">
                                    Te ha faltado:
                                  </p>

                                  <ul className="mt-2 list-disc space-y-1 pl-5 text-sm leading-6 text-yellow-800">
                                    {correccionDesarrollo.puntosFaltantes.map(
                                      (punto) => (
                                        <li key={punto}>{punto}</li>
                                      )
                                    )}
                                  </ul>
                                </div>
                              )}

                              <div className="mt-4 rounded-2xl border border-purple-200 bg-white p-4">
                                <p className="font-bold text-slate-950">
                                  Respuesta ideal
                                </p>

                                <p className="mt-2 whitespace-pre-line text-sm leading-7 text-slate-700">
                                  {correccionDesarrollo.respuestaIdeal ||
                                    pregunta.respuesta}
                                </p>
                              </div>
                            </div>
                          )}
                      </article>
                    );
                  })}
                </section>

                {!corregido && (
                  <button
                    type="button"
                    onClick={corregirSimulacro}
                    disabled={corrigiendoDesarrollo}
                    className={theme.correctButton}
                  >
                    {corrigiendoDesarrollo
                      ? "Corrigiendo respuestas..."
                      : "Corregir simulacro"}
                  </button>
                )}
              </div>
            )}
          </section>
        </div>
      </section>
    </main>
  );
}