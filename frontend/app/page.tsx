"use client";

import { useEffect, useMemo, useRef, useState } from "react";

type TipoPregunta = "test" | "verdadero_falso" | "mixto" | "desarrollo";
type ModoCreacion = "pdf" | "tema";
type NivelTema = "basico" | "medio" | "avanzado";
type PlanActual = "free" | "developer";
type ModoPractica = "examen" | "estudio";

const MAX_FILE_SIZE_MB = 50;
const MAX_FILE_SIZE_BYTES = MAX_FILE_SIZE_MB * 1024 * 1024;
const MAX_TEXT_LENGTH = 120000;
const HISTORIAL_STORAGE_KEY = "historial";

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

type EntradaHistorial = {
  id: string;
  fecha: string;
  tema: string;
  tipo: TipoPregunta;
  cantidad: number;
  resultado: ResultadoGemini;
  modo: ModoCreacion;
  nivel?: NivelTema;
  respuestas: Record<number, string>;
  correccionesDesarrollo: Record<number, CorreccionDesarrollo>;
  corregido: boolean;
  nota: number | null;
  preguntasAcertadas: number;
  preguntasTotales: number;
};



export default function Home() {
  const [modoCreacion, setModoCreacion] = useState<ModoCreacion>("pdf");
  const [temaLibre, setTemaLibre] = useState("");
  const [instruccionesTema, setInstruccionesTema] = useState("");
  const [nivelTema, setNivelTema] = useState<NivelTema>("medio");

  const [archivo, setArchivo] = useState<File | null>(null);
  const [infoPDF, setInfoPDF] = useState<InfoPDF | null>(null);

  const [cantidadPreguntas, setCantidadPreguntas] = useState(10);
  const [tipoPregunta, setTipoPregunta] = useState<TipoPregunta>("test");
  const [modoPractica, setModoPractica] = useState<ModoPractica>("examen");

  const [resultado, setResultado] = useState<ResultadoGemini | null>(null);
  const [compartiendoReto, setCompartiendoReto] = useState(false);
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

  const [opinionUsuario, setOpinionUsuario] = useState("");
  const [enviandoOpinion, setEnviandoOpinion] = useState(false);
  const [mensajeOpinion, setMensajeOpinion] = useState("");
  const [errorOpinion, setErrorOpinion] = useState("");

  const [planActual, setPlanActual] = useState<PlanActual>("free");
  const [modalPlus, setModalPlus] = useState<{
    abierto: boolean;
    titulo: string;
    mensaje: string;
    detalle?: string;
  }>({
    abierto: false,
    titulo: "",
    mensaje: "",
  });

  const [historial, setHistorial] = useState<EntradaHistorial[]>([]);
  const [historialActivoId, setHistorialActivoId] = useState<string | null>(
    null
  );

  const resultadoRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    try {
      const guardado = localStorage.getItem(HISTORIAL_STORAGE_KEY);

      if (!guardado) return;

      const historialParseado = JSON.parse(guardado) as Partial<EntradaHistorial>[];

      const historialNormalizado: EntradaHistorial[] = historialParseado
        .filter((entrada) => entrada.resultado)
        .map((entrada, index) => ({
          id: entrada.id ?? `${entrada.fecha ?? Date.now()}-${index}`,
          fecha: entrada.fecha ?? new Date().toISOString(),
          tema: entrada.tema ?? "Examen guardado",
          tipo: entrada.tipo ?? "test",
          cantidad: entrada.cantidad ?? entrada.resultado?.preguntas?.length ?? 0,
          resultado: entrada.resultado as ResultadoGemini,
          modo: entrada.modo ?? "tema",
          nivel: entrada.nivel,
          respuestas: entrada.respuestas ?? {},
          correccionesDesarrollo: entrada.correccionesDesarrollo ?? {},
          corregido: entrada.corregido ?? false,
          nota: entrada.nota ?? null,
          preguntasAcertadas: entrada.preguntasAcertadas ?? 0,
          preguntasTotales:
            entrada.preguntasTotales ?? entrada.resultado?.preguntas?.length ?? 0,
        }));

      setHistorial(historialNormalizado);
      localStorage.setItem(
        HISTORIAL_STORAGE_KEY,
        JSON.stringify(historialNormalizado)
      );
    } catch (error) {
      console.error("No se pudo cargar el historial:", error);
      localStorage.removeItem(HISTORIAL_STORAGE_KEY);
    }
  }, []);

  useEffect(() => {
    const cargarPlan = async () => {
      try {
        const response = await fetch("/api/plan-status");

        if (!response.ok) return;

        const data = await response.json();

        setPlanActual(data.plan === "developer" ? "developer" : "free");
      } catch (error) {
        console.error("No se pudo cargar el plan:", error);
        setPlanActual("free");
      }
    };

    cargarPlan();
  }, []);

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
        return correccion ? correccion.nota < 5 : true;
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
    const numeroDesarrollo = preguntasDesarrollo.length;
    const correcciones = Object.values(correccionesDesarrollo);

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
    preguntasDesarrollo.length,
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

  const crearIdHistorial = () => {
    if (typeof crypto !== "undefined" && "randomUUID" in crypto) {
      return crypto.randomUUID();
    }

    return `${Date.now()}-${Math.random().toString(16).slice(2)}`;
  };

  const calcularDatosHistorial = (
    preguntasExamen: Pregunta[],
    respuestasExamen: Record<number, string>,
    correccionesExamen: Record<number, CorreccionDesarrollo>,
    examenCorregido: boolean
  ) => {
    const objetivas = preguntasExamen
      .map((pregunta, index) => ({ pregunta, index }))
      .filter(({ pregunta }) => pregunta.tipo !== "desarrollo");

    const desarrollo = preguntasExamen
      .map((pregunta, index) => ({ pregunta, index }))
      .filter(({ pregunta }) => pregunta.tipo === "desarrollo");

    const aciertosObjetivas = objetivas.filter(
      ({ pregunta, index }) => respuestasExamen[index] === pregunta.respuesta
    ).length;

    const aciertosDesarrollo = desarrollo.filter(({ index }) => {
      const correccion = correccionesExamen[index];
      return correccion ? correccion.nota >= 5 : false;
    }).length;

    const puntosObjetivas = aciertosObjetivas;
    const puntosMaximosObjetivas = objetivas.length;

    const puntosDesarrollo = Object.values(correccionesExamen).reduce(
      (total, correccion) => total + (correccion.nota / 10) * 2,
      0
    );
    const puntosMaximosDesarrollo = desarrollo.length * 2;
    const puntosMaximos = puntosMaximosObjetivas + puntosMaximosDesarrollo;
    const nota =
      examenCorregido && puntosMaximos > 0
        ? Number(
            (((puntosObjetivas + puntosDesarrollo) / puntosMaximos) * 10).toFixed(
              1
            )
          )
        : null;

    return {
      nota,
      preguntasAcertadas: aciertosObjetivas + aciertosDesarrollo,
      preguntasTotales: preguntasExamen.length,
    };
  };

  const guardarHistorial = (historialActualizado: EntradaHistorial[]) => {
    const historialLimitado = historialActualizado.slice(0, 10);
    localStorage.setItem(HISTORIAL_STORAGE_KEY, JSON.stringify(historialLimitado));
    setHistorial(historialLimitado);
  };

  const actualizarEntradaHistorial = ({
    id,
    resultadoExamen,
    respuestasExamen,
    correccionesExamen,
    examenCorregido,
  }: {
    id: string;
    resultadoExamen: ResultadoGemini;
    respuestasExamen: Record<number, string>;
    correccionesExamen: Record<number, CorreccionDesarrollo>;
    examenCorregido: boolean;
  }) => {
    const datos = calcularDatosHistorial(
      resultadoExamen.preguntas,
      respuestasExamen,
      correccionesExamen,
      examenCorregido
    );

    setHistorial((historialActual) => {
      const historialActualizado = historialActual.map((entrada) => {
        if (entrada.id !== id) return entrada;

        return {
          ...entrada,
          resultado: resultadoExamen,
          respuestas: respuestasExamen,
          correccionesDesarrollo: correccionesExamen,
          corregido: examenCorregido,
          nota: datos.nota,
          preguntasAcertadas: datos.preguntasAcertadas,
          preguntasTotales: datos.preguntasTotales,
        };
      });

      localStorage.setItem(
        HISTORIAL_STORAGE_KEY,
        JSON.stringify(historialActualizado)
      );

      return historialActualizado;
    });
  };

  const subirAResultado = () => {
    window.setTimeout(() => {
      resultadoRef.current?.scrollIntoView({
        behavior: "smooth",
        block: "start",
      });
    }, 100);
  };

  const limpiarSimulacroActual = () => {
    setResultado(null);
    setRespuestas({});
    setCorreccionesDesarrollo({});
    setCorregido(false);
    setHistorialActivoId(null);
    setError("");
    setMensaje("");
  };

  const cerrarExamen = () => {
    limpiarSimulacroActual();
    setMensaje("Examen cerrado. Puedes crear o cargar otro simulacro.");
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const eliminarExamenHistorial = (id: string) => {
    setHistorial((historialActual) => {
      const historialActualizado = historialActual.filter(
        (entrada) => entrada.id !== id
      );

      localStorage.setItem(
        HISTORIAL_STORAGE_KEY,
        JSON.stringify(historialActualizado)
      );

      return historialActualizado;
    });

    if (historialActivoId === id) {
      limpiarSimulacroActual();
      setMensaje("Examen eliminado del historial.");
    }
  };

  const cargarExamenHistorial = (entrada: EntradaHistorial) => {
    setResultado(entrada.resultado);
    setRespuestas(entrada.respuestas ?? {});
    setCorreccionesDesarrollo(entrada.correccionesDesarrollo ?? {});
    setCorregido(entrada.corregido ?? false);
    setTipoPregunta(entrada.tipo);
    setCantidadPreguntas(entrada.cantidad);
    setModoCreacion(entrada.modo);
    setHistorialActivoId(entrada.id);

    if (entrada.modo === "tema") {
      setTemaLibre(entrada.tema);
      setNivelTema(entrada.nivel ?? "medio");
    }

    setError("");
    setMensaje(
      entrada.corregido
        ? "Examen corregido cargado del historial."
        : "Simulacro cargado del historial."
    );

    window.setTimeout(() => {
      resultadoRef.current?.scrollIntoView({
        behavior: "smooth",
        block: "start",
      });
    }, 100);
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

  const descartarPDF = () => {
  setArchivo(null);
  setInfoPDF(null);
  setResultado(null);
  setRespuestas({});
  setCorreccionesDesarrollo({});
  setCorregido(false);
  setHistorialActivoId(null);
  setError("");
  setMensaje("PDF descartado. Puedes subir otro archivo.");
};


  const esDeveloper = planActual === "developer";

  const abrirModalPlus = ({
    titulo,
    mensaje,
    detalle,
  }: {
    titulo: string;
    mensaje: string;
    detalle?: string;
  }) => {
    setModalPlus({
      abierto: true,
      titulo,
      mensaje,
      detalle,
    });
  };

  const cerrarModalPlus = () => {
    setModalPlus({
      abierto: false,
      titulo: "",
      mensaje: "",
    });
  };

  const irAPlanes = () => {
    window.location.href = "/planes";
  };

  const cantidadEsPlus = (tipo: TipoPregunta, cantidad: number) => {
    if (tipo === "desarrollo") {
      return cantidad > 5;
    }

    return cantidad >= 25;
  };

  const cantidadRequierePlus = (tipo: TipoPregunta, cantidad: number) => {
    if (esDeveloper) return false;

    return cantidadEsPlus(tipo, cantidad);
  };

  const cambiarCantidadPreguntas = (cantidad: number) => {
    if (cantidadRequierePlus(tipoPregunta, cantidad)) {
      abrirModalPlus({
        titulo: "Límite del plan gratuito",
        mensaje:
          tipoPregunta === "desarrollo"
            ? "El plan gratuito permite hasta 5 preguntas redactadas."
            : "El plan gratuito permite hasta 20 preguntas por simulacro.",
        detalle:
          tipoPregunta === "desarrollo"
            ? "Adquiere Apruébalo Plus para generar exámenes de desarrollo más largos."
            : "Adquiere Apruébalo Plus para generar simulacros de 25, 30 o 50 preguntas.",
      });

      return;
    }

    setCantidadPreguntas(cantidad);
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
        if (
          data.codigo === "PLAN_PLUS_REQUERIDO" ||
          data.codigo === "PLAN_PLUS_EXAMENES"
        ) {
          abrirModalPlus({
            titulo:
              data.codigo === "PLAN_PLUS_EXAMENES"
                ? "Has alcanzado el límite gratuito"
                : "Función incluida en Apruébalo Plus",
            mensaje:
              data.error || "Adquiere Apruébalo Plus para aumentar tus límites.",
            detalle:
              data.codigo === "PLAN_PLUS_EXAMENES"
                ? "El plan gratuito permite 3 exámenes cada 3 días."
                : "Con Apruébalo Plus podrás generar simulacros más largos.",
          });

          setMensaje("");
          setError("");
          return;
        }

        throw new Error(data.error || "Error generando el simulacro.");
      }

      setResultado(data);

      const idHistorial = crearIdHistorial();

      const nuevaEntrada: EntradaHistorial = {
        id: idHistorial,
        fecha: new Date().toISOString(),
        tema: modoCreacion === "tema" ? temaLibre : archivo?.name ?? "PDF",
        tipo: tipoPregunta,
        cantidad: data.preguntas.length,
        resultado: data,
        modo: modoCreacion,
        nivel: modoCreacion === "tema" ? nivelTema : undefined,
        respuestas: {},
        correccionesDesarrollo: {},
        corregido: false,
        nota: null,
        preguntasAcertadas: 0,
        preguntasTotales: data.preguntas.length,
      };

      const historialActualizado = [nuevaEntrada, ...historial].slice(0, 10);
      guardarHistorial(historialActualizado);
      setHistorialActivoId(idHistorial);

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
    setRespuestas((prev) => {
      const nuevasRespuestas = {
        ...prev,
        [indice]: respuesta,
      };

      if (resultado && historialActivoId) {
        actualizarEntradaHistorial({
          id: historialActivoId,
          resultadoExamen: resultado,
          respuestasExamen: nuevasRespuestas,
          correccionesExamen: correccionesDesarrollo,
          examenCorregido: corregido,
        });
      }

      return nuevasRespuestas;
    });
  };

  const corregirSimulacro = async () => {
    setError("");

    const preguntasDesarrolloConIndice = preguntas
      .map((pregunta, index) => ({ pregunta, index }))
      .filter(({ pregunta, index }) => {
        if (pregunta.tipo !== "desarrollo") return false;

        const respuesta = respuestas[index];

        return Boolean(respuesta && respuesta.trim().length > 0);
      });

    if (preguntasDesarrolloConIndice.length === 0) {
      setCorregido(true);

      if (resultado && historialActivoId) {
        actualizarEntradaHistorial({
          id: historialActivoId,
          resultadoExamen: resultado,
          respuestasExamen: respuestas,
          correccionesExamen: {},
          examenCorregido: true,
        });
      }

      setMensaje("Simulacro corregido.");
      subirAResultado();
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
        if (
          data.codigo === "PLAN_PLUS_REQUERIDO" ||
          data.codigo === "PLAN_PLUS_EXAMENES"
        ) {
          abrirModalPlus({
            titulo: "Función incluida en Apruébalo Plus",
            mensaje:
              data.error || "Adquiere Apruébalo Plus para aumentar tus límites.",
            detalle:
              "Con Apruébalo Plus podrás corregir exámenes redactados más largos.",
          });

          setMensaje("");
          setError("");
          return;
        }

        throw new Error(data.error || "Error corrigiendo respuestas.");
      }

      const correcciones: Record<number, CorreccionDesarrollo> = {};

      for (const correccion of data.correcciones as CorreccionDesarrollo[]) {
        correcciones[correccion.indice] = correccion;
      }

      setCorreccionesDesarrollo(correcciones);
      setCorregido(true);

      if (resultado && historialActivoId) {
        actualizarEntradaHistorial({
          id: historialActivoId,
          resultadoExamen: resultado,
          respuestasExamen: respuestas,
          correccionesExamen: correcciones,
          examenCorregido: true,
        });
      }

      setMensaje("Simulacro corregido.");
      subirAResultado();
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
    setHistorialActivoId(null);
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
      "APRÚEBALO AI - SIMULACRO",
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
    enlace.download = "simulacro-apruebalo.txt";
    enlace.click();

    URL.revokeObjectURL(url);
  };

  const retarAmigo = async () => {
  if (!resultado) return;

  try {
    setCompartiendoReto(true);
    setError("");
    setMensaje("Creando enlace del reto...");

    const response = await fetch("/api/challenges", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        resultado,
        tipo: tipoPregunta,
        modo: modoCreacion,
        titulo:
          modoCreacion === "tema"
            ? temaLibre || "Reto Apruébalo"
            : archivo?.name || "Reto Apruébalo",
      }),
    });

    const data = await response.json();

    if (!response.ok) {
      throw new Error(data.error || "No se pudo crear el reto.");
    }

    await navigator.clipboard.writeText(data.url);

    setMensaje(
      "Enlace del reto copiado. Ahora puedes enviárselo a un amigo."
    );
  } catch (error) {
    console.error(error);

    setError(
      error instanceof Error
        ? error.message
        : "Error desconocido creando el reto."
    );
  } finally {
    setCompartiendoReto(false);
  }
};

  const enviarOpinion = async () => {
    if (opinionUsuario.trim().length < 3) {
      setErrorOpinion("Escribe una opinión un poco más completa.");
      return;
    }

    try {
      setEnviandoOpinion(true);
      setErrorOpinion("");
      setMensajeOpinion("");

      const response = await fetch("/api/feedback", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          opinion: opinionUsuario.trim(),
          pagina: window.location.href,
        }),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error || "No se pudo enviar la opinión.");
      }

      setOpinionUsuario("");
      setMensajeOpinion("Gracias. Tu opinión se ha enviado correctamente.");
    } catch (error) {
      console.error(error);

      setErrorOpinion(
        error instanceof Error
          ? error.message
          : "Error desconocido enviando la opinión."
      );
    } finally {
      setEnviandoOpinion(false);
    }
  };

  const descargarSoluciones = () => {
    if (!resultado) return;

    const contenido = [
      "APRÚEBALO AI - SOLUCIONES",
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
    enlace.download = "soluciones-apruebalo.txt";
    enlace.click();

    URL.revokeObjectURL(url);
  };

    const themes = {
    white: {
      main: "min-h-screen bg-slate-50 text-slate-950",
      headerBorder: "border-slate-200",
      brandBadge: "inline-flex rounded-full border border-blue-200 bg-blue-50 px-4 py-2 text-sm font-black text-blue-700",
      heroTitle: "text-slate-950",
      heroText: "text-slate-700",
      pill: "rounded-full border border-slate-200 bg-white px-4 py-2 text-slate-700 shadow-sm",
      privacyCard: "rounded-3xl border border-blue-100 bg-blue-50 p-5 text-sm leading-6 text-blue-900 shadow-sm lg:max-w-sm",
      card: "rounded-3xl border border-slate-200 bg-white p-5 shadow-sm",
      panel: "min-h-[650px] rounded-3xl border border-slate-200 bg-white p-5 shadow-sm sm:p-7",
      inner: "rounded-2xl border border-slate-200 bg-slate-50 p-5",
      cardTitle: "text-slate-950",
      mutedText: "text-slate-600",
      softText: "text-slate-500",
      uploadBox: "mt-5 flex cursor-pointer flex-col items-center justify-center rounded-3xl border border-dashed border-blue-300 bg-blue-50 px-5 py-10 text-center transition hover:border-blue-500 hover:bg-blue-100",
      primaryButton: "rounded-2xl bg-blue-600 px-6 py-4 text-base font-black text-white shadow-lg shadow-blue-600/20",
      generateButton: "mt-6 w-full rounded-2xl bg-blue-600 px-5 py-4 text-base font-black text-white shadow-lg shadow-blue-600/20 transition hover:bg-blue-500 disabled:cursor-not-allowed disabled:bg-slate-300 disabled:text-slate-500",
      correctButton: "mt-6 w-full rounded-2xl bg-emerald-600 px-5 py-4 text-base font-black text-white shadow-lg shadow-emerald-600/20 transition hover:bg-emerald-500 disabled:cursor-not-allowed disabled:bg-slate-300 disabled:text-slate-500",
      optionActive: "border-blue-500 bg-blue-50 text-blue-900",
      optionInactive: "border-slate-200 bg-white text-slate-700 hover:border-blue-300 hover:bg-blue-50",
      questionCard: "rounded-2xl border border-slate-200 bg-white p-5 shadow-sm",
      answerDefault: "border-slate-200 bg-white text-slate-700 hover:border-blue-300 hover:bg-blue-50",
      answerCorrect: "border-emerald-300 bg-emerald-50 text-emerald-900",
      answerWrong: "border-red-300 bg-red-50 text-red-900",
      textarea: "min-h-[170px] w-full rounded-2xl border border-slate-200 bg-white p-4 text-sm leading-7 text-slate-900 outline-none transition placeholder:text-slate-400 focus:border-purple-400 disabled:opacity-70",
      infoBox: "mt-4 rounded-2xl border border-purple-200 bg-purple-50 p-3 text-sm leading-6 text-purple-900",
      loadedPdfBox: "mt-5 rounded-2xl border border-emerald-200 bg-emerald-50 p-4",
      loadedPdfTitle: "break-words font-black text-emerald-900",
      loadedPdfText: "mt-2 text-sm text-emerald-800",
      emptyBadge: "rounded-full border border-blue-200 bg-blue-50 px-4 py-2 text-sm font-black text-blue-700",
      messageInfo: "border-blue-100 bg-blue-50 text-blue-900",
      messageError: "border-red-200 bg-red-50 text-red-900",
    },

    blackDark: {
      main: "min-h-screen bg-black text-white",
      headerBorder: "border-white/10",
      brandBadge: "inline-flex rounded-full border border-white/10 bg-white px-4 py-2 text-sm font-black text-black",
      heroTitle: "text-white",
      heroText: "text-slate-300",
      pill: "rounded-full border border-white/10 bg-white/5 px-4 py-2 text-slate-200",
      privacyCard: "rounded-3xl border border-white/10 bg-zinc-950 p-5 text-sm leading-6 text-slate-300 shadow-2xl shadow-black/30 lg:max-w-sm",
      card: "rounded-3xl border border-white/10 bg-zinc-950 p-5 shadow-2xl shadow-black/30",
      panel: "min-h-[650px] rounded-3xl border border-white/10 bg-zinc-950 p-5 shadow-2xl shadow-black/30 sm:p-7",
      inner: "rounded-2xl border border-white/10 bg-black p-5",
      cardTitle: "text-white",
      mutedText: "text-slate-300",
      softText: "text-slate-500",
      uploadBox: "mt-5 flex cursor-pointer flex-col items-center justify-center rounded-3xl border border-dashed border-white/20 bg-black px-5 py-10 text-center transition hover:border-white/60 hover:bg-white/5",
      primaryButton: "rounded-2xl bg-white px-6 py-4 text-base font-black text-black shadow-lg shadow-white/10",
      generateButton: "mt-6 w-full rounded-2xl bg-white px-5 py-4 text-base font-black text-black shadow-lg shadow-white/10 transition hover:bg-slate-200 disabled:cursor-not-allowed disabled:bg-zinc-800 disabled:text-zinc-500",
      correctButton: "mt-6 w-full rounded-2xl bg-emerald-500 px-5 py-4 text-base font-black text-white shadow-lg shadow-emerald-500/20 transition hover:bg-emerald-400 disabled:cursor-not-allowed disabled:bg-zinc-800 disabled:text-zinc-500",
      optionActive: "border-white bg-white text-black",
      optionInactive: "border-white/10 bg-black text-slate-300 hover:border-white/50 hover:bg-white/5",
      questionCard: "rounded-2xl border border-white/10 bg-black p-5",
      answerDefault: "border-white/10 bg-black text-slate-300 hover:border-white/50 hover:bg-white/5",
      answerCorrect: "border-emerald-400 bg-emerald-500/10 text-emerald-100",
      answerWrong: "border-red-400 bg-red-500/10 text-red-100",
      textarea: "min-h-[170px] w-full rounded-2xl border border-white/10 bg-black p-4 text-sm leading-7 text-white outline-none transition placeholder:text-slate-600 focus:border-white disabled:opacity-70",
      infoBox: "mt-4 rounded-2xl border border-purple-400/20 bg-purple-400/10 p-3 text-sm leading-6 text-purple-100",
      loadedPdfBox: "mt-5 rounded-2xl border border-emerald-400/20 bg-emerald-400/10 p-4",
      loadedPdfTitle: "break-words font-black text-emerald-100",
      loadedPdfText: "mt-2 text-sm text-emerald-100/80",
      emptyBadge: "rounded-full border border-white/10 bg-white/5 px-4 py-2 text-sm font-black text-slate-200",
      messageInfo: "border-blue-400/20 bg-blue-400/10 text-blue-100",
      messageError: "border-red-400/20 bg-red-400/10 text-red-100",
    },

    blackSoft: {
      main: "min-h-screen bg-zinc-950 text-white",
      headerBorder: "border-zinc-800",
      brandBadge: "inline-flex rounded-full border border-zinc-700 bg-zinc-900 px-4 py-2 text-sm font-black text-zinc-100",
      heroTitle: "text-white",
      heroText: "text-zinc-300",
      pill: "rounded-full border border-zinc-800 bg-zinc-900 px-4 py-2 text-zinc-200",
      privacyCard: "rounded-3xl border border-zinc-800 bg-zinc-900 p-5 text-sm leading-6 text-zinc-300 shadow-xl shadow-black/30 lg:max-w-sm",
      card: "rounded-3xl border border-zinc-800 bg-zinc-900 p-5 shadow-xl shadow-black/30",
      panel: "min-h-[650px] rounded-3xl border border-zinc-800 bg-zinc-900 p-5 shadow-xl shadow-black/30 sm:p-7",
      inner: "rounded-2xl border border-zinc-800 bg-zinc-950 p-5",
      cardTitle: "text-white",
      mutedText: "text-zinc-300",
      softText: "text-zinc-500",
      uploadBox: "mt-5 flex cursor-pointer flex-col items-center justify-center rounded-3xl border border-dashed border-zinc-700 bg-zinc-950 px-5 py-10 text-center transition hover:border-zinc-400 hover:bg-zinc-800",
      primaryButton: "rounded-2xl bg-zinc-100 px-6 py-4 text-base font-black text-zinc-950 shadow-lg shadow-white/10",
      generateButton: "mt-6 w-full rounded-2xl bg-zinc-100 px-5 py-4 text-base font-black text-zinc-950 shadow-lg shadow-white/10 transition hover:bg-white disabled:cursor-not-allowed disabled:bg-zinc-800 disabled:text-zinc-500",
      correctButton: "mt-6 w-full rounded-2xl bg-emerald-500 px-5 py-4 text-base font-black text-white shadow-lg shadow-emerald-500/20 transition hover:bg-emerald-400 disabled:cursor-not-allowed disabled:bg-zinc-800 disabled:text-zinc-500",
      optionActive: "border-zinc-100 bg-zinc-100 text-zinc-950",
      optionInactive: "border-zinc-800 bg-zinc-950 text-zinc-300 hover:border-zinc-500",
      questionCard: "rounded-2xl border border-zinc-800 bg-zinc-950 p-5",
      answerDefault: "border-zinc-800 bg-zinc-950 text-zinc-300 hover:border-zinc-500",
      answerCorrect: "border-emerald-400 bg-emerald-500/10 text-emerald-100",
      answerWrong: "border-red-400 bg-red-500/10 text-red-100",
      textarea: "min-h-[170px] w-full rounded-2xl border border-zinc-800 bg-zinc-950 p-4 text-sm leading-7 text-white outline-none transition placeholder:text-zinc-600 focus:border-zinc-300 disabled:opacity-70",
      infoBox: "mt-4 rounded-2xl border border-violet-400/20 bg-violet-400/10 p-3 text-sm leading-6 text-violet-100",
      loadedPdfBox: "mt-5 rounded-2xl border border-emerald-400/20 bg-emerald-400/10 p-4",
      loadedPdfTitle: "break-words font-black text-emerald-100",
      loadedPdfText: "mt-2 text-sm text-emerald-100/80",
      emptyBadge: "rounded-full border border-zinc-800 bg-zinc-950 px-4 py-2 text-sm font-black text-zinc-300",
      messageInfo: "border-blue-400/20 bg-blue-400/10 text-blue-100",
      messageError: "border-red-400/20 bg-red-400/10 text-red-100",
    },

    blueDark: {
      main: "min-h-screen bg-blue-950 text-white",
      headerBorder: "border-blue-300/20",
      brandBadge: "inline-flex rounded-full border border-cyan-300/30 bg-cyan-300/10 px-4 py-2 text-sm font-black text-cyan-100",
      heroTitle: "text-white",
      heroText: "text-blue-100/80",
      pill: "rounded-full border border-blue-300/20 bg-blue-300/10 px-4 py-2 text-blue-100",
      privacyCard: "rounded-3xl border border-blue-300/20 bg-blue-900/50 p-5 text-sm leading-6 text-blue-100 shadow-2xl shadow-blue-950/30 lg:max-w-sm",
      card: "rounded-3xl border border-blue-300/20 bg-blue-900/40 p-5 shadow-2xl shadow-blue-950/30",
      panel: "min-h-[650px] rounded-3xl border border-blue-300/20 bg-blue-900/40 p-5 shadow-2xl shadow-blue-950/30 sm:p-7",
      inner: "rounded-2xl border border-blue-300/20 bg-blue-950/60 p-5",
      cardTitle: "text-white",
      mutedText: "text-blue-100/75",
      softText: "text-blue-200/50",
      uploadBox: "mt-5 flex cursor-pointer flex-col items-center justify-center rounded-3xl border border-dashed border-cyan-300/40 bg-blue-950/70 px-5 py-10 text-center transition hover:border-cyan-200 hover:bg-blue-800/40",
      primaryButton: "rounded-2xl bg-cyan-400 px-6 py-4 text-base font-black text-blue-950 shadow-lg shadow-cyan-400/20",
      generateButton: "mt-6 w-full rounded-2xl bg-cyan-400 px-5 py-4 text-base font-black text-blue-950 shadow-lg shadow-cyan-400/20 transition hover:bg-cyan-300 disabled:cursor-not-allowed disabled:bg-blue-800 disabled:text-blue-400",
      correctButton: "mt-6 w-full rounded-2xl bg-emerald-400 px-5 py-4 text-base font-black text-blue-950 shadow-lg shadow-emerald-400/20 transition hover:bg-emerald-300 disabled:cursor-not-allowed disabled:bg-blue-800 disabled:text-blue-400",
      optionActive: "border-cyan-300 bg-cyan-400/20 text-cyan-100",
      optionInactive: "border-blue-300/20 bg-blue-950/60 text-blue-100 hover:border-cyan-300/60",
      questionCard: "rounded-2xl border border-blue-300/20 bg-blue-950/60 p-5",
      answerDefault: "border-blue-300/20 bg-blue-950/60 text-blue-100 hover:border-cyan-300/60",
      answerCorrect: "border-emerald-300 bg-emerald-400/10 text-emerald-100",
      answerWrong: "border-red-300 bg-red-400/10 text-red-100",
      textarea: "min-h-[170px] w-full rounded-2xl border border-blue-300/20 bg-blue-950/60 p-4 text-sm leading-7 text-white outline-none transition placeholder:text-blue-300/40 focus:border-cyan-300 disabled:opacity-70",
      infoBox: "mt-4 rounded-2xl border border-cyan-300/20 bg-cyan-300/10 p-3 text-sm leading-6 text-cyan-100",
      loadedPdfBox: "mt-5 rounded-2xl border border-emerald-300/20 bg-emerald-300/10 p-4",
      loadedPdfTitle: "break-words font-black text-emerald-100",
      loadedPdfText: "mt-2 text-sm text-emerald-100/80",
      emptyBadge: "rounded-full border border-cyan-300/20 bg-cyan-300/10 px-4 py-2 text-sm font-black text-cyan-100",
      messageInfo: "border-cyan-300/20 bg-cyan-300/10 text-cyan-100",
      messageError: "border-red-300/20 bg-red-300/10 text-red-100",
    },

    blueLight: {
      main: "min-h-screen bg-blue-50 text-blue-950",
      headerBorder: "border-blue-200",
      brandBadge: "inline-flex rounded-full border border-blue-200 bg-white px-4 py-2 text-sm font-black text-blue-700 shadow-sm",
      heroTitle: "text-blue-950",
      heroText: "text-blue-900/80",
      pill: "rounded-full border border-blue-200 bg-white px-4 py-2 text-blue-900 shadow-sm",
      privacyCard: "rounded-3xl border border-blue-200 bg-white p-5 text-sm leading-6 text-blue-900 shadow-sm lg:max-w-sm",
      card: "rounded-3xl border border-blue-200 bg-white p-5 shadow-sm",
      panel: "min-h-[650px] rounded-3xl border border-blue-200 bg-white p-5 shadow-sm sm:p-7",
      inner: "rounded-2xl border border-blue-200 bg-blue-50 p-5",
      cardTitle: "text-blue-950",
      mutedText: "text-blue-900/70",
      softText: "text-blue-700/60",
      uploadBox: "mt-5 flex cursor-pointer flex-col items-center justify-center rounded-3xl border border-dashed border-blue-300 bg-blue-100 px-5 py-10 text-center transition hover:border-blue-500 hover:bg-blue-200",
      primaryButton: "rounded-2xl bg-blue-600 px-6 py-4 text-base font-black text-white shadow-lg shadow-blue-600/20",
      generateButton: "mt-6 w-full rounded-2xl bg-blue-600 px-5 py-4 text-base font-black text-white shadow-lg shadow-blue-600/20 transition hover:bg-blue-500 disabled:cursor-not-allowed disabled:bg-blue-200 disabled:text-blue-500",
      correctButton: "mt-6 w-full rounded-2xl bg-emerald-600 px-5 py-4 text-base font-black text-white shadow-lg shadow-emerald-600/20 transition hover:bg-emerald-500 disabled:cursor-not-allowed disabled:bg-blue-200 disabled:text-blue-500",
      optionActive: "border-blue-500 bg-blue-100 text-blue-950",
      optionInactive: "border-blue-200 bg-white text-blue-900 hover:border-blue-300 hover:bg-blue-50",
      questionCard: "rounded-2xl border border-blue-200 bg-white p-5 shadow-sm",
      answerDefault: "border-blue-200 bg-white text-blue-900 hover:border-blue-300 hover:bg-blue-50",
      answerCorrect: "border-emerald-300 bg-emerald-50 text-emerald-900",
      answerWrong: "border-red-300 bg-red-50 text-red-900",
      textarea: "min-h-[170px] w-full rounded-2xl border border-blue-200 bg-white p-4 text-sm leading-7 text-blue-950 outline-none transition placeholder:text-blue-300 focus:border-blue-500 disabled:opacity-70",
      infoBox: "mt-4 rounded-2xl border border-indigo-200 bg-indigo-50 p-3 text-sm leading-6 text-indigo-900",
      loadedPdfBox: "mt-5 rounded-2xl border border-emerald-200 bg-emerald-50 p-4",
      loadedPdfTitle: "break-words font-black text-emerald-900",
      loadedPdfText: "mt-2 text-sm text-emerald-800",
      emptyBadge: "rounded-full border border-blue-200 bg-blue-50 px-4 py-2 text-sm font-black text-blue-700",
      messageInfo: "border-blue-200 bg-blue-50 text-blue-900",
      messageError: "border-red-200 bg-red-50 text-red-900",
    },

    greenDark: {
      main: "min-h-screen bg-emerald-950 text-white",
      headerBorder: "border-emerald-300/20",
      brandBadge: "inline-flex rounded-full border border-lime-300/30 bg-lime-300/10 px-4 py-2 text-sm font-black text-lime-100",
      heroTitle: "text-white",
      heroText: "text-emerald-100/80",
      pill: "rounded-full border border-emerald-300/20 bg-emerald-300/10 px-4 py-2 text-emerald-100",
      privacyCard: "rounded-3xl border border-emerald-300/20 bg-emerald-900/50 p-5 text-sm leading-6 text-emerald-100 shadow-2xl shadow-emerald-950/30 lg:max-w-sm",
      card: "rounded-3xl border border-emerald-300/20 bg-emerald-900/40 p-5 shadow-2xl shadow-emerald-950/30",
      panel: "min-h-[650px] rounded-3xl border border-emerald-300/20 bg-emerald-900/40 p-5 shadow-2xl shadow-emerald-950/30 sm:p-7",
      inner: "rounded-2xl border border-emerald-300/20 bg-emerald-950/60 p-5",
      cardTitle: "text-white",
      mutedText: "text-emerald-100/75",
      softText: "text-emerald-200/50",
      uploadBox: "mt-5 flex cursor-pointer flex-col items-center justify-center rounded-3xl border border-dashed border-lime-300/40 bg-emerald-950/70 px-5 py-10 text-center transition hover:border-lime-200 hover:bg-emerald-800/40",
      primaryButton: "rounded-2xl bg-lime-400 px-6 py-4 text-base font-black text-emerald-950 shadow-lg shadow-lime-400/20",
      generateButton: "mt-6 w-full rounded-2xl bg-lime-400 px-5 py-4 text-base font-black text-emerald-950 shadow-lg shadow-lime-400/20 transition hover:bg-lime-300 disabled:cursor-not-allowed disabled:bg-emerald-800 disabled:text-emerald-400",
      correctButton: "mt-6 w-full rounded-2xl bg-emerald-400 px-5 py-4 text-base font-black text-emerald-950 shadow-lg shadow-emerald-400/20 transition hover:bg-emerald-300 disabled:cursor-not-allowed disabled:bg-emerald-800 disabled:text-emerald-400",
      optionActive: "border-lime-300 bg-lime-400/20 text-lime-100",
      optionInactive: "border-emerald-300/20 bg-emerald-950/60 text-emerald-100 hover:border-lime-300/60",
      questionCard: "rounded-2xl border border-emerald-300/20 bg-emerald-950/60 p-5",
      answerDefault: "border-emerald-300/20 bg-emerald-950/60 text-emerald-100 hover:border-lime-300/60",
      answerCorrect: "border-lime-300 bg-lime-400/10 text-lime-100",
      answerWrong: "border-red-300 bg-red-400/10 text-red-100",
      textarea: "min-h-[170px] w-full rounded-2xl border border-emerald-300/20 bg-emerald-950/60 p-4 text-sm leading-7 text-white outline-none transition placeholder:text-emerald-300/40 focus:border-lime-300 disabled:opacity-70",
      infoBox: "mt-4 rounded-2xl border border-lime-300/20 bg-lime-300/10 p-3 text-sm leading-6 text-lime-100",
      loadedPdfBox: "mt-5 rounded-2xl border border-lime-300/20 bg-lime-300/10 p-4",
      loadedPdfTitle: "break-words font-black text-lime-100",
      loadedPdfText: "mt-2 text-sm text-lime-100/80",
      emptyBadge: "rounded-full border border-lime-300/20 bg-lime-300/10 px-4 py-2 text-sm font-black text-lime-100",
      messageInfo: "border-lime-300/20 bg-lime-300/10 text-lime-100",
      messageError: "border-red-300/20 bg-red-300/10 text-red-100",
    },

    greenLight: {
      main: "min-h-screen bg-emerald-50 text-emerald-950",
      headerBorder: "border-emerald-200",
      brandBadge: "inline-flex rounded-full border border-emerald-200 bg-white px-4 py-2 text-sm font-black text-emerald-700 shadow-sm",
      heroTitle: "text-emerald-950",
      heroText: "text-emerald-900/80",
      pill: "rounded-full border border-emerald-200 bg-white px-4 py-2 text-emerald-900 shadow-sm",
      privacyCard: "rounded-3xl border border-emerald-200 bg-white p-5 text-sm leading-6 text-emerald-900 shadow-sm lg:max-w-sm",
      card: "rounded-3xl border border-emerald-200 bg-white p-5 shadow-sm",
      panel: "min-h-[650px] rounded-3xl border border-emerald-200 bg-white p-5 shadow-sm sm:p-7",
      inner: "rounded-2xl border border-emerald-200 bg-emerald-50 p-5",
      cardTitle: "text-emerald-950",
      mutedText: "text-emerald-900/70",
      softText: "text-emerald-700/60",
      uploadBox: "mt-5 flex cursor-pointer flex-col items-center justify-center rounded-3xl border border-dashed border-emerald-300 bg-emerald-100 px-5 py-10 text-center transition hover:border-emerald-500 hover:bg-emerald-200",
      primaryButton: "rounded-2xl bg-emerald-600 px-6 py-4 text-base font-black text-white shadow-lg shadow-emerald-600/20",
      generateButton: "mt-6 w-full rounded-2xl bg-emerald-600 px-5 py-4 text-base font-black text-white shadow-lg shadow-emerald-600/20 transition hover:bg-emerald-500 disabled:cursor-not-allowed disabled:bg-emerald-200 disabled:text-emerald-500",
      correctButton: "mt-6 w-full rounded-2xl bg-lime-600 px-5 py-4 text-base font-black text-white shadow-lg shadow-lime-600/20 transition hover:bg-lime-500 disabled:cursor-not-allowed disabled:bg-emerald-200 disabled:text-emerald-500",
      optionActive: "border-emerald-500 bg-emerald-100 text-emerald-950",
      optionInactive: "border-emerald-200 bg-white text-emerald-900 hover:border-emerald-300 hover:bg-emerald-50",
      questionCard: "rounded-2xl border border-emerald-200 bg-white p-5 shadow-sm",
      answerDefault: "border-emerald-200 bg-white text-emerald-900 hover:border-emerald-300 hover:bg-emerald-50",
      answerCorrect: "border-lime-300 bg-lime-50 text-lime-900",
      answerWrong: "border-red-300 bg-red-50 text-red-900",
      textarea: "min-h-[170px] w-full rounded-2xl border border-emerald-200 bg-white p-4 text-sm leading-7 text-emerald-950 outline-none transition placeholder:text-emerald-300 focus:border-emerald-500 disabled:opacity-70",
      infoBox: "mt-4 rounded-2xl border border-teal-200 bg-teal-50 p-3 text-sm leading-6 text-teal-900",
      loadedPdfBox: "mt-5 rounded-2xl border border-lime-200 bg-lime-50 p-4",
      loadedPdfTitle: "break-words font-black text-lime-900",
      loadedPdfText: "mt-2 text-sm text-lime-800",
      emptyBadge: "rounded-full border border-emerald-200 bg-emerald-50 px-4 py-2 text-sm font-black text-emerald-700",
      messageInfo: "border-emerald-200 bg-emerald-50 text-emerald-900",
      messageError: "border-red-200 bg-red-50 text-red-900",
    },

    redDark: {
      main: "min-h-screen bg-red-950 text-white",
      headerBorder: "border-red-300/20",
      brandBadge: "inline-flex rounded-full border border-rose-300/30 bg-rose-300/10 px-4 py-2 text-sm font-black text-rose-100",
      heroTitle: "text-white",
      heroText: "text-red-100/80",
      pill: "rounded-full border border-red-300/20 bg-red-300/10 px-4 py-2 text-red-100",
      privacyCard: "rounded-3xl border border-red-300/20 bg-red-900/50 p-5 text-sm leading-6 text-red-100 shadow-2xl shadow-red-950/30 lg:max-w-sm",
      card: "rounded-3xl border border-red-300/20 bg-red-900/40 p-5 shadow-2xl shadow-red-950/30",
      panel: "min-h-[650px] rounded-3xl border border-red-300/20 bg-red-900/40 p-5 shadow-2xl shadow-red-950/30 sm:p-7",
      inner: "rounded-2xl border border-red-300/20 bg-red-950/60 p-5",
      cardTitle: "text-white",
      mutedText: "text-red-100/75",
      softText: "text-red-200/50",
      uploadBox: "mt-5 flex cursor-pointer flex-col items-center justify-center rounded-3xl border border-dashed border-rose-300/40 bg-red-950/70 px-5 py-10 text-center transition hover:border-rose-200 hover:bg-red-800/40",
      primaryButton: "rounded-2xl bg-rose-400 px-6 py-4 text-base font-black text-red-950 shadow-lg shadow-rose-400/20",
      generateButton: "mt-6 w-full rounded-2xl bg-rose-400 px-5 py-4 text-base font-black text-red-950 shadow-lg shadow-rose-400/20 transition hover:bg-rose-300 disabled:cursor-not-allowed disabled:bg-red-800 disabled:text-red-400",
      correctButton: "mt-6 w-full rounded-2xl bg-orange-400 px-5 py-4 text-base font-black text-red-950 shadow-lg shadow-orange-400/20 transition hover:bg-orange-300 disabled:cursor-not-allowed disabled:bg-red-800 disabled:text-red-400",
      optionActive: "border-rose-300 bg-rose-400/20 text-rose-100",
      optionInactive: "border-red-300/20 bg-red-950/60 text-red-100 hover:border-rose-300/60",
      questionCard: "rounded-2xl border border-red-300/20 bg-red-950/60 p-5",
      answerDefault: "border-red-300/20 bg-red-950/60 text-red-100 hover:border-rose-300/60",
      answerCorrect: "border-emerald-300 bg-emerald-400/10 text-emerald-100",
      answerWrong: "border-red-300 bg-red-400/20 text-red-100",
      textarea: "min-h-[170px] w-full rounded-2xl border border-red-300/20 bg-red-950/60 p-4 text-sm leading-7 text-white outline-none transition placeholder:text-red-300/40 focus:border-rose-300 disabled:opacity-70",
      infoBox: "mt-4 rounded-2xl border border-orange-300/20 bg-orange-300/10 p-3 text-sm leading-6 text-orange-100",
      loadedPdfBox: "mt-5 rounded-2xl border border-orange-300/20 bg-orange-300/10 p-4",
      loadedPdfTitle: "break-words font-black text-orange-100",
      loadedPdfText: "mt-2 text-sm text-orange-100/80",
      emptyBadge: "rounded-full border border-rose-300/20 bg-rose-300/10 px-4 py-2 text-sm font-black text-rose-100",
      messageInfo: "border-orange-300/20 bg-orange-300/10 text-orange-100",
      messageError: "border-red-300/20 bg-red-300/10 text-red-100",
    },

    redLight: {
      main: "min-h-screen bg-red-50 text-red-950",
      headerBorder: "border-red-200",
      brandBadge: "inline-flex rounded-full border border-red-200 bg-white px-4 py-2 text-sm font-black text-red-700 shadow-sm",
      heroTitle: "text-red-950",
      heroText: "text-red-900/80",
      pill: "rounded-full border border-red-200 bg-white px-4 py-2 text-red-900 shadow-sm",
      privacyCard: "rounded-3xl border border-red-200 bg-white p-5 text-sm leading-6 text-red-900 shadow-sm lg:max-w-sm",
      card: "rounded-3xl border border-red-200 bg-white p-5 shadow-sm",
      panel: "min-h-[650px] rounded-3xl border border-red-200 bg-white p-5 shadow-sm sm:p-7",
      inner: "rounded-2xl border border-red-200 bg-red-50 p-5",
      cardTitle: "text-red-950",
      mutedText: "text-red-900/70",
      softText: "text-red-700/60",
      uploadBox: "mt-5 flex cursor-pointer flex-col items-center justify-center rounded-3xl border border-dashed border-red-300 bg-red-100 px-5 py-10 text-center transition hover:border-red-500 hover:bg-red-200",
      primaryButton: "rounded-2xl bg-red-600 px-6 py-4 text-base font-black text-white shadow-lg shadow-red-600/20",
      generateButton: "mt-6 w-full rounded-2xl bg-red-600 px-5 py-4 text-base font-black text-white shadow-lg shadow-red-600/20 transition hover:bg-red-500 disabled:cursor-not-allowed disabled:bg-red-200 disabled:text-red-500",
      correctButton: "mt-6 w-full rounded-2xl bg-orange-600 px-5 py-4 text-base font-black text-white shadow-lg shadow-orange-600/20 transition hover:bg-orange-500 disabled:cursor-not-allowed disabled:bg-red-200 disabled:text-red-500",
      optionActive: "border-red-500 bg-red-100 text-red-950",
      optionInactive: "border-red-200 bg-white text-red-900 hover:border-red-300 hover:bg-red-50",
      questionCard: "rounded-2xl border border-red-200 bg-white p-5 shadow-sm",
      answerDefault: "border-red-200 bg-white text-red-900 hover:border-red-300 hover:bg-red-50",
      answerCorrect: "border-emerald-300 bg-emerald-50 text-emerald-900",
      answerWrong: "border-red-300 bg-red-50 text-red-900",
      textarea: "min-h-[170px] w-full rounded-2xl border border-red-200 bg-white p-4 text-sm leading-7 text-red-950 outline-none transition placeholder:text-red-300 focus:border-red-500 disabled:opacity-70",
      infoBox: "mt-4 rounded-2xl border border-orange-200 bg-orange-50 p-3 text-sm leading-6 text-orange-900",
      loadedPdfBox: "mt-5 rounded-2xl border border-orange-200 bg-orange-50 p-4",
      loadedPdfTitle: "break-words font-black text-orange-900",
      loadedPdfText: "mt-2 text-sm text-orange-800",
      emptyBadge: "rounded-full border border-red-200 bg-red-50 px-4 py-2 text-sm font-black text-red-700",
      messageInfo: "border-orange-200 bg-orange-50 text-orange-900",
      messageError: "border-red-200 bg-red-50 text-red-900",
    },

    orangeDark: {
      main: "min-h-screen bg-orange-950 text-white",
      headerBorder: "border-orange-300/20",
      brandBadge: "inline-flex rounded-full border border-amber-300/30 bg-amber-300/10 px-4 py-2 text-sm font-black text-amber-100",
      heroTitle: "text-white",
      heroText: "text-orange-100/80",
      pill: "rounded-full border border-orange-300/20 bg-orange-300/10 px-4 py-2 text-orange-100",
      privacyCard: "rounded-3xl border border-orange-300/20 bg-orange-900/50 p-5 text-sm leading-6 text-orange-100 shadow-2xl shadow-orange-950/30 lg:max-w-sm",
      card: "rounded-3xl border border-orange-300/20 bg-orange-900/40 p-5 shadow-2xl shadow-orange-950/30",
      panel: "min-h-[650px] rounded-3xl border border-orange-300/20 bg-orange-900/40 p-5 shadow-2xl shadow-orange-950/30 sm:p-7",
      inner: "rounded-2xl border border-orange-300/20 bg-orange-950/60 p-5",
      cardTitle: "text-white",
      mutedText: "text-orange-100/75",
      softText: "text-orange-200/50",
      uploadBox: "mt-5 flex cursor-pointer flex-col items-center justify-center rounded-3xl border border-dashed border-amber-300/40 bg-orange-950/70 px-5 py-10 text-center transition hover:border-amber-200 hover:bg-orange-800/40",
      primaryButton: "rounded-2xl bg-amber-400 px-6 py-4 text-base font-black text-orange-950 shadow-lg shadow-amber-400/20",
      generateButton: "mt-6 w-full rounded-2xl bg-amber-400 px-5 py-4 text-base font-black text-orange-950 shadow-lg shadow-amber-400/20 transition hover:bg-amber-300 disabled:cursor-not-allowed disabled:bg-orange-800 disabled:text-orange-400",
      correctButton: "mt-6 w-full rounded-2xl bg-emerald-400 px-5 py-4 text-base font-black text-orange-950 shadow-lg shadow-emerald-400/20 transition hover:bg-emerald-300 disabled:cursor-not-allowed disabled:bg-orange-800 disabled:text-orange-400",
      optionActive: "border-amber-300 bg-amber-400/20 text-amber-100",
      optionInactive: "border-orange-300/20 bg-orange-950/60 text-orange-100 hover:border-amber-300/60",
      questionCard: "rounded-2xl border border-orange-300/20 bg-orange-950/60 p-5",
      answerDefault: "border-orange-300/20 bg-orange-950/60 text-orange-100 hover:border-amber-300/60",
      answerCorrect: "border-emerald-300 bg-emerald-400/10 text-emerald-100",
      answerWrong: "border-red-300 bg-red-400/10 text-red-100",
      textarea: "min-h-[170px] w-full rounded-2xl border border-orange-300/20 bg-orange-950/60 p-4 text-sm leading-7 text-white outline-none transition placeholder:text-orange-300/40 focus:border-amber-300 disabled:opacity-70",
      infoBox: "mt-4 rounded-2xl border border-amber-300/20 bg-amber-300/10 p-3 text-sm leading-6 text-amber-100",
      loadedPdfBox: "mt-5 rounded-2xl border border-emerald-300/20 bg-emerald-300/10 p-4",
      loadedPdfTitle: "break-words font-black text-emerald-100",
      loadedPdfText: "mt-2 text-sm text-emerald-100/80",
      emptyBadge: "rounded-full border border-amber-300/20 bg-amber-300/10 px-4 py-2 text-sm font-black text-amber-100",
      messageInfo: "border-amber-300/20 bg-amber-300/10 text-amber-100",
      messageError: "border-red-300/20 bg-red-300/10 text-red-100",
    },

    orangeLight: {
      main: "min-h-screen bg-orange-50 text-orange-950",
      headerBorder: "border-orange-200",
      brandBadge: "inline-flex rounded-full border border-orange-200 bg-white px-4 py-2 text-sm font-black text-orange-700 shadow-sm",
      heroTitle: "text-orange-950",
      heroText: "text-orange-900/80",
      pill: "rounded-full border border-orange-200 bg-white px-4 py-2 text-orange-900 shadow-sm",
      privacyCard: "rounded-3xl border border-orange-200 bg-white p-5 text-sm leading-6 text-orange-900 shadow-sm lg:max-w-sm",
      card: "rounded-3xl border border-orange-200 bg-white p-5 shadow-sm",
      panel: "min-h-[650px] rounded-3xl border border-orange-200 bg-white p-5 shadow-sm sm:p-7",
      inner: "rounded-2xl border border-orange-200 bg-orange-50 p-5",
      cardTitle: "text-orange-950",
      mutedText: "text-orange-900/70",
      softText: "text-orange-700/60",
      uploadBox: "mt-5 flex cursor-pointer flex-col items-center justify-center rounded-3xl border border-dashed border-orange-300 bg-orange-100 px-5 py-10 text-center transition hover:border-orange-500 hover:bg-orange-200",
      primaryButton: "rounded-2xl bg-orange-500 px-6 py-4 text-base font-black text-white shadow-lg shadow-orange-500/20",
      generateButton: "mt-6 w-full rounded-2xl bg-orange-500 px-5 py-4 text-base font-black text-white shadow-lg shadow-orange-500/20 transition hover:bg-orange-400 disabled:cursor-not-allowed disabled:bg-orange-200 disabled:text-orange-500",
      correctButton: "mt-6 w-full rounded-2xl bg-emerald-600 px-5 py-4 text-base font-black text-white shadow-lg shadow-emerald-600/20 transition hover:bg-emerald-500 disabled:cursor-not-allowed disabled:bg-orange-200 disabled:text-orange-500",
      optionActive: "border-orange-500 bg-orange-100 text-orange-950",
      optionInactive: "border-orange-200 bg-white text-orange-900 hover:border-orange-300 hover:bg-orange-50",
      questionCard: "rounded-2xl border border-orange-200 bg-white p-5 shadow-sm",
      answerDefault: "border-orange-200 bg-white text-orange-900 hover:border-orange-300 hover:bg-orange-50",
      answerCorrect: "border-emerald-300 bg-emerald-50 text-emerald-900",
      answerWrong: "border-red-300 bg-red-50 text-red-900",
      textarea: "min-h-[170px] w-full rounded-2xl border border-orange-200 bg-white p-4 text-sm leading-7 text-orange-950 outline-none transition placeholder:text-orange-300 focus:border-orange-500 disabled:opacity-70",
      infoBox: "mt-4 rounded-2xl border border-amber-200 bg-amber-50 p-3 text-sm leading-6 text-amber-900",
      loadedPdfBox: "mt-5 rounded-2xl border border-emerald-200 bg-emerald-50 p-4",
      loadedPdfTitle: "break-words font-black text-emerald-900",
      loadedPdfText: "mt-2 text-sm text-emerald-800",
      emptyBadge: "rounded-full border border-orange-200 bg-orange-50 px-4 py-2 text-sm font-black text-orange-700",
      messageInfo: "border-amber-200 bg-amber-50 text-amber-900",
      messageError: "border-red-200 bg-red-50 text-red-900",
    },

    pink: {
      main: "min-h-screen bg-pink-50 text-pink-950",
      headerBorder: "border-pink-200",
      brandBadge: "inline-flex rounded-full border border-pink-200 bg-white px-4 py-2 text-sm font-black text-pink-700 shadow-sm",
      heroTitle: "text-pink-950",
      heroText: "text-pink-900/80",
      pill: "rounded-full border border-pink-200 bg-white px-4 py-2 text-pink-900 shadow-sm",
      privacyCard: "rounded-3xl border border-pink-200 bg-white p-5 text-sm leading-6 text-pink-900 shadow-sm lg:max-w-sm",
      card: "rounded-3xl border border-pink-200 bg-white p-5 shadow-sm",
      panel: "min-h-[650px] rounded-3xl border border-pink-200 bg-white p-5 shadow-sm sm:p-7",
      inner: "rounded-2xl border border-pink-200 bg-pink-50 p-5",
      cardTitle: "text-pink-950",
      mutedText: "text-pink-900/70",
      softText: "text-pink-700/60",
      uploadBox: "mt-5 flex cursor-pointer flex-col items-center justify-center rounded-3xl border border-dashed border-pink-300 bg-pink-100 px-5 py-10 text-center transition hover:border-pink-500 hover:bg-pink-200",
      primaryButton: "rounded-2xl bg-pink-600 px-6 py-4 text-base font-black text-white shadow-lg shadow-pink-600/20",
      generateButton: "mt-6 w-full rounded-2xl bg-pink-600 px-5 py-4 text-base font-black text-white shadow-lg shadow-pink-600/20 transition hover:bg-pink-500 disabled:cursor-not-allowed disabled:bg-pink-200 disabled:text-pink-500",
      correctButton: "mt-6 w-full rounded-2xl bg-emerald-600 px-5 py-4 text-base font-black text-white shadow-lg shadow-emerald-600/20 transition hover:bg-emerald-500 disabled:cursor-not-allowed disabled:bg-pink-200 disabled:text-pink-500",
      optionActive: "border-pink-500 bg-pink-100 text-pink-950",
      optionInactive: "border-pink-200 bg-white text-pink-900 hover:border-pink-300 hover:bg-pink-50",
      questionCard: "rounded-2xl border border-pink-200 bg-white p-5 shadow-sm",
      answerDefault: "border-pink-200 bg-white text-pink-900 hover:border-pink-300 hover:bg-pink-50",
      answerCorrect: "border-emerald-300 bg-emerald-50 text-emerald-900",
      answerWrong: "border-red-300 bg-red-50 text-red-900",
      textarea: "min-h-[170px] w-full rounded-2xl border border-pink-200 bg-white p-4 text-sm leading-7 text-pink-950 outline-none transition placeholder:text-pink-300 focus:border-pink-500 disabled:opacity-70",
      infoBox: "mt-4 rounded-2xl border border-fuchsia-200 bg-fuchsia-50 p-3 text-sm leading-6 text-fuchsia-900",
      loadedPdfBox: "mt-5 rounded-2xl border border-emerald-200 bg-emerald-50 p-4",
      loadedPdfTitle: "break-words font-black text-emerald-900",
      loadedPdfText: "mt-2 text-sm text-emerald-800",
      emptyBadge: "rounded-full border border-pink-200 bg-pink-50 px-4 py-2 text-sm font-black text-pink-700",
      messageInfo: "border-pink-200 bg-pink-50 text-pink-900",
      messageError: "border-red-200 bg-red-50 text-red-900",
    },

    lilac: {
      main: "min-h-screen bg-violet-50 text-violet-950",
      headerBorder: "border-violet-200",
      brandBadge: "inline-flex rounded-full border border-violet-200 bg-white px-4 py-2 text-sm font-black text-violet-700 shadow-sm",
      heroTitle: "text-violet-950",
      heroText: "text-violet-900/80",
      pill: "rounded-full border border-violet-200 bg-white px-4 py-2 text-violet-900 shadow-sm",
      privacyCard: "rounded-3xl border border-violet-200 bg-white p-5 text-sm leading-6 text-violet-900 shadow-sm lg:max-w-sm",
      card: "rounded-3xl border border-violet-200 bg-white p-5 shadow-sm",
      panel: "min-h-[650px] rounded-3xl border border-violet-200 bg-white p-5 shadow-sm sm:p-7",
      inner: "rounded-2xl border border-violet-200 bg-violet-50 p-5",
      cardTitle: "text-violet-950",
      mutedText: "text-violet-900/70",
      softText: "text-violet-700/60",
      uploadBox: "mt-5 flex cursor-pointer flex-col items-center justify-center rounded-3xl border border-dashed border-violet-300 bg-violet-100 px-5 py-10 text-center transition hover:border-violet-500 hover:bg-violet-200",
      primaryButton: "rounded-2xl bg-violet-600 px-6 py-4 text-base font-black text-white shadow-lg shadow-violet-600/20",
      generateButton: "mt-6 w-full rounded-2xl bg-violet-600 px-5 py-4 text-base font-black text-white shadow-lg shadow-violet-600/20 transition hover:bg-violet-500 disabled:cursor-not-allowed disabled:bg-violet-200 disabled:text-violet-500",
      correctButton: "mt-6 w-full rounded-2xl bg-emerald-600 px-5 py-4 text-base font-black text-white shadow-lg shadow-emerald-600/20 transition hover:bg-emerald-500 disabled:cursor-not-allowed disabled:bg-violet-200 disabled:text-violet-500",
      optionActive: "border-violet-500 bg-violet-100 text-violet-950",
      optionInactive: "border-violet-200 bg-white text-violet-900 hover:border-violet-300 hover:bg-violet-50",
      questionCard: "rounded-2xl border border-violet-200 bg-white p-5 shadow-sm",
      answerDefault: "border-violet-200 bg-white text-violet-900 hover:border-violet-300 hover:bg-violet-50",
      answerCorrect: "border-emerald-300 bg-emerald-50 text-emerald-900",
      answerWrong: "border-red-300 bg-red-50 text-red-900",
      textarea: "min-h-[170px] w-full rounded-2xl border border-violet-200 bg-white p-4 text-sm leading-7 text-violet-950 outline-none transition placeholder:text-violet-300 focus:border-violet-500 disabled:opacity-70",
      infoBox: "mt-4 rounded-2xl border border-fuchsia-200 bg-fuchsia-50 p-3 text-sm leading-6 text-fuchsia-900",
      loadedPdfBox: "mt-5 rounded-2xl border border-emerald-200 bg-emerald-50 p-4",
      loadedPdfTitle: "break-words font-black text-emerald-900",
      loadedPdfText: "mt-2 text-sm text-emerald-800",
      emptyBadge: "rounded-full border border-violet-200 bg-violet-50 px-4 py-2 text-sm font-black text-violet-700",
      messageInfo: "border-violet-200 bg-violet-50 text-violet-900",
      messageError: "border-red-200 bg-red-50 text-red-900",
    },

    grayDark: {
      main: "min-h-screen bg-slate-900 text-white",
      headerBorder: "border-slate-700",
      brandBadge: "inline-flex rounded-full border border-slate-700 bg-slate-800 px-4 py-2 text-sm font-black text-slate-100",
      heroTitle: "text-white",
      heroText: "text-slate-300",
      pill: "rounded-full border border-slate-700 bg-slate-800 px-4 py-2 text-slate-200",
      privacyCard: "rounded-3xl border border-slate-700 bg-slate-800 p-5 text-sm leading-6 text-slate-300 shadow-xl shadow-black/20 lg:max-w-sm",
      card: "rounded-3xl border border-slate-700 bg-slate-800 p-5 shadow-xl shadow-black/20",
      panel: "min-h-[650px] rounded-3xl border border-slate-700 bg-slate-800 p-5 shadow-xl shadow-black/20 sm:p-7",
      inner: "rounded-2xl border border-slate-700 bg-slate-900 p-5",
      cardTitle: "text-white",
      mutedText: "text-slate-300",
      softText: "text-slate-500",
      uploadBox: "mt-5 flex cursor-pointer flex-col items-center justify-center rounded-3xl border border-dashed border-slate-600 bg-slate-900 px-5 py-10 text-center transition hover:border-slate-300 hover:bg-slate-700",
      primaryButton: "rounded-2xl bg-slate-100 px-6 py-4 text-base font-black text-slate-950 shadow-lg shadow-white/10",
      generateButton: "mt-6 w-full rounded-2xl bg-slate-100 px-5 py-4 text-base font-black text-slate-950 shadow-lg shadow-white/10 transition hover:bg-white disabled:cursor-not-allowed disabled:bg-slate-700 disabled:text-slate-500",
      correctButton: "mt-6 w-full rounded-2xl bg-emerald-500 px-5 py-4 text-base font-black text-white shadow-lg shadow-emerald-500/20 transition hover:bg-emerald-400 disabled:cursor-not-allowed disabled:bg-slate-700 disabled:text-slate-500",
      optionActive: "border-slate-100 bg-slate-100 text-slate-950",
      optionInactive: "border-slate-700 bg-slate-900 text-slate-300 hover:border-slate-400",
      questionCard: "rounded-2xl border border-slate-700 bg-slate-900 p-5",
      answerDefault: "border-slate-700 bg-slate-900 text-slate-300 hover:border-slate-400",
      answerCorrect: "border-emerald-400 bg-emerald-500/10 text-emerald-100",
      answerWrong: "border-red-400 bg-red-500/10 text-red-100",
      textarea: "min-h-[170px] w-full rounded-2xl border border-slate-700 bg-slate-900 p-4 text-sm leading-7 text-white outline-none transition placeholder:text-slate-500 focus:border-slate-300 disabled:opacity-70",
      infoBox: "mt-4 rounded-2xl border border-slate-600 bg-slate-900 p-3 text-sm leading-6 text-slate-200",
      loadedPdfBox: "mt-5 rounded-2xl border border-emerald-400/20 bg-emerald-400/10 p-4",
      loadedPdfTitle: "break-words font-black text-emerald-100",
      loadedPdfText: "mt-2 text-sm text-emerald-100/80",
      emptyBadge: "rounded-full border border-slate-700 bg-slate-900 px-4 py-2 text-sm font-black text-slate-300",
      messageInfo: "border-blue-400/20 bg-blue-400/10 text-blue-100",
      messageError: "border-red-400/20 bg-red-400/10 text-red-100",
    },
    grayLight: {
      main: "min-h-screen bg-gray-100 text-gray-950",
      headerBorder: "border-gray-300",
      brandBadge: "inline-flex rounded-full border border-gray-300 bg-white px-4 py-2 text-sm font-black text-gray-700 shadow-sm",
      heroTitle: "text-gray-950",
      heroText: "text-gray-700",
      pill: "rounded-full border border-gray-300 bg-white px-4 py-2 text-gray-700 shadow-sm",
      privacyCard: "rounded-3xl border border-gray-300 bg-white p-5 text-sm leading-6 text-gray-700 shadow-sm lg:max-w-sm",
      card: "rounded-3xl border border-gray-300 bg-white p-5 shadow-sm",
      panel: "min-h-[650px] rounded-3xl border border-gray-300 bg-white p-5 shadow-sm sm:p-7",
      inner: "rounded-2xl border border-gray-300 bg-gray-50 p-5",
      cardTitle: "text-gray-950",
      mutedText: "text-gray-600",
      softText: "text-gray-500",
      uploadBox: "mt-5 flex cursor-pointer flex-col items-center justify-center rounded-3xl border border-dashed border-gray-400 bg-gray-50 px-5 py-10 text-center transition hover:border-gray-600 hover:bg-gray-100",
      primaryButton: "rounded-2xl bg-gray-900 px-6 py-4 text-base font-black text-white shadow-lg shadow-gray-900/20",
      generateButton: "mt-6 w-full rounded-2xl bg-gray-900 px-5 py-4 text-base font-black text-white shadow-lg shadow-gray-900/20 transition hover:bg-gray-800 disabled:cursor-not-allowed disabled:bg-gray-300 disabled:text-gray-500",
      correctButton: "mt-6 w-full rounded-2xl bg-emerald-600 px-5 py-4 text-base font-black text-white shadow-lg shadow-emerald-600/20 transition hover:bg-emerald-500 disabled:cursor-not-allowed disabled:bg-gray-300 disabled:text-gray-500",
      optionActive: "border-gray-900 bg-gray-900 text-white",
      optionInactive: "border-gray-300 bg-white text-gray-700 hover:border-gray-500 hover:bg-gray-50",
      questionCard: "rounded-2xl border border-gray-300 bg-white p-5 shadow-sm",
      answerDefault: "border-gray-300 bg-white text-gray-700 hover:border-gray-500 hover:bg-gray-50",
      answerCorrect: "border-emerald-300 bg-emerald-50 text-emerald-900",
      answerWrong: "border-red-300 bg-red-50 text-red-900",
      textarea: "min-h-[170px] w-full rounded-2xl border border-gray-300 bg-white p-4 text-sm leading-7 text-gray-950 outline-none transition placeholder:text-gray-400 focus:border-gray-700 disabled:opacity-70",
      infoBox: "mt-4 rounded-2xl border border-gray-300 bg-gray-50 p-3 text-sm leading-6 text-gray-700",
      loadedPdfBox: "mt-5 rounded-2xl border border-emerald-200 bg-emerald-50 p-4",
      loadedPdfTitle: "break-words font-black text-emerald-900",
      loadedPdfText: "mt-2 text-sm text-emerald-800",
      emptyBadge: "rounded-full border border-gray-300 bg-white px-4 py-2 text-sm font-black text-gray-700",
      messageInfo: "border-blue-200 bg-blue-50 text-blue-900",
      messageError: "border-red-200 bg-red-50 text-red-900",
    },

    cyan: {
      main: "min-h-screen bg-cyan-50 text-cyan-950",
      headerBorder: "border-cyan-200",
      brandBadge: "inline-flex rounded-full border border-cyan-200 bg-white px-4 py-2 text-sm font-black text-cyan-700 shadow-sm",
      heroTitle: "text-cyan-950",
      heroText: "text-cyan-900/80",
      pill: "rounded-full border border-cyan-200 bg-white px-4 py-2 text-cyan-900 shadow-sm",
      privacyCard: "rounded-3xl border border-cyan-200 bg-white p-5 text-sm leading-6 text-cyan-900 shadow-sm lg:max-w-sm",
      card: "rounded-3xl border border-cyan-200 bg-white p-5 shadow-sm",
      panel: "min-h-[650px] rounded-3xl border border-cyan-200 bg-white p-5 shadow-sm sm:p-7",
      inner: "rounded-2xl border border-cyan-200 bg-cyan-50 p-5",
      cardTitle: "text-cyan-950",
      mutedText: "text-cyan-900/70",
      softText: "text-cyan-700/60",
      uploadBox: "mt-5 flex cursor-pointer flex-col items-center justify-center rounded-3xl border border-dashed border-cyan-300 bg-cyan-100 px-5 py-10 text-center transition hover:border-cyan-500 hover:bg-cyan-200",
      primaryButton: "rounded-2xl bg-cyan-600 px-6 py-4 text-base font-black text-white shadow-lg shadow-cyan-600/20",
      generateButton: "mt-6 w-full rounded-2xl bg-cyan-600 px-5 py-4 text-base font-black text-white shadow-lg shadow-cyan-600/20 transition hover:bg-cyan-500 disabled:cursor-not-allowed disabled:bg-cyan-200 disabled:text-cyan-500",
      correctButton: "mt-6 w-full rounded-2xl bg-emerald-600 px-5 py-4 text-base font-black text-white shadow-lg shadow-emerald-600/20 transition hover:bg-emerald-500 disabled:cursor-not-allowed disabled:bg-cyan-200 disabled:text-cyan-500",
      optionActive: "border-cyan-500 bg-cyan-100 text-cyan-950",
      optionInactive: "border-cyan-200 bg-white text-cyan-900 hover:border-cyan-300 hover:bg-cyan-50",
      questionCard: "rounded-2xl border border-cyan-200 bg-white p-5 shadow-sm",
      answerDefault: "border-cyan-200 bg-white text-cyan-900 hover:border-cyan-300 hover:bg-cyan-50",
      answerCorrect: "border-emerald-300 bg-emerald-50 text-emerald-900",
      answerWrong: "border-red-300 bg-red-50 text-red-900",
      textarea: "min-h-[170px] w-full rounded-2xl border border-cyan-200 bg-white p-4 text-sm leading-7 text-cyan-950 outline-none transition placeholder:text-cyan-300 focus:border-cyan-500 disabled:opacity-70",
      infoBox: "mt-4 rounded-2xl border border-sky-200 bg-sky-50 p-3 text-sm leading-6 text-sky-900",
      loadedPdfBox: "mt-5 rounded-2xl border border-emerald-200 bg-emerald-50 p-4",
      loadedPdfTitle: "break-words font-black text-emerald-900",
      loadedPdfText: "mt-2 text-sm text-emerald-800",
      emptyBadge: "rounded-full border border-cyan-200 bg-cyan-50 px-4 py-2 text-sm font-black text-cyan-700",
      messageInfo: "border-cyan-200 bg-cyan-50 text-cyan-900",
      messageError: "border-red-200 bg-red-50 text-red-900",
    },

    amber: {
      main: "min-h-screen bg-amber-50 text-amber-950",
      headerBorder: "border-amber-200",
      brandBadge: "inline-flex rounded-full border border-amber-200 bg-white px-4 py-2 text-sm font-black text-amber-700 shadow-sm",
      heroTitle: "text-amber-950",
      heroText: "text-amber-900/80",
      pill: "rounded-full border border-amber-200 bg-white px-4 py-2 text-amber-900 shadow-sm",
      privacyCard: "rounded-3xl border border-amber-200 bg-white p-5 text-sm leading-6 text-amber-900 shadow-sm lg:max-w-sm",
      card: "rounded-3xl border border-amber-200 bg-white p-5 shadow-sm",
      panel: "min-h-[650px] rounded-3xl border border-amber-200 bg-white p-5 shadow-sm sm:p-7",
      inner: "rounded-2xl border border-amber-200 bg-amber-50 p-5",
      cardTitle: "text-amber-950",
      mutedText: "text-amber-900/70",
      softText: "text-amber-700/60",
      uploadBox: "mt-5 flex cursor-pointer flex-col items-center justify-center rounded-3xl border border-dashed border-amber-300 bg-amber-100 px-5 py-10 text-center transition hover:border-amber-500 hover:bg-amber-200",
      primaryButton: "rounded-2xl bg-amber-500 px-6 py-4 text-base font-black text-white shadow-lg shadow-amber-500/20",
      generateButton: "mt-6 w-full rounded-2xl bg-amber-500 px-5 py-4 text-base font-black text-white shadow-lg shadow-amber-500/20 transition hover:bg-amber-400 disabled:cursor-not-allowed disabled:bg-amber-200 disabled:text-amber-500",
      correctButton: "mt-6 w-full rounded-2xl bg-emerald-600 px-5 py-4 text-base font-black text-white shadow-lg shadow-emerald-600/20 transition hover:bg-emerald-500 disabled:cursor-not-allowed disabled:bg-amber-200 disabled:text-amber-500",
      optionActive: "border-amber-500 bg-amber-100 text-amber-950",
      optionInactive: "border-amber-200 bg-white text-amber-900 hover:border-amber-300 hover:bg-amber-50",
      questionCard: "rounded-2xl border border-amber-200 bg-white p-5 shadow-sm",
      answerDefault: "border-amber-200 bg-white text-amber-900 hover:border-amber-300 hover:bg-amber-50",
      answerCorrect: "border-emerald-300 bg-emerald-50 text-emerald-900",
      answerWrong: "border-red-300 bg-red-50 text-red-900",
      textarea: "min-h-[170px] w-full rounded-2xl border border-amber-200 bg-white p-4 text-sm leading-7 text-amber-950 outline-none transition placeholder:text-amber-300 focus:border-amber-500 disabled:opacity-70",
      infoBox: "mt-4 rounded-2xl border border-yellow-200 bg-yellow-50 p-3 text-sm leading-6 text-yellow-900",
      loadedPdfBox: "mt-5 rounded-2xl border border-emerald-200 bg-emerald-50 p-4",
      loadedPdfTitle: "break-words font-black text-emerald-900",
      loadedPdfText: "mt-2 text-sm text-emerald-800",
      emptyBadge: "rounded-full border border-amber-200 bg-amber-50 px-4 py-2 text-sm font-black text-amber-700",
      messageInfo: "border-amber-200 bg-amber-50 text-amber-900",
      messageError: "border-red-200 bg-red-50 text-red-900",
    },

    input:
      "w-full rounded-2xl border border-white/10 bg-[#0B1433]/80 p-4 text-sm leading-7 text-white outline-none transition placeholder:text-blue-200/40 focus:border-blue-300 disabled:opacity-70",

    warningBox:
      "mt-4 rounded-2xl border border-amber-300/30 bg-amber-300/10 p-3 text-sm leading-6 text-amber-100",
    apruebaloClean: {
      main: "min-h-screen bg-[#F8FAFC] text-[#020617]",

      headerBorder: "border-[#DDE7F3]",

      brandBadge:
        "inline-flex rounded-full border border-[#BFDBFE] bg-[#EFF6FF] px-4 py-2 text-sm font-black text-[#2563EB]",

      heroTitle: "text-[#020617]",

      heroText: "text-[#0F274A]",

      pill:
        "rounded-full border border-[#D7E3F2] bg-white px-4 py-2 text-[#0F274A] shadow-sm",

      privacyCard:
        "rounded-3xl border border-[#BFDBFE] bg-[#EFF6FF] p-5 text-sm leading-6 text-[#1E3A5F] shadow-sm lg:max-w-sm",

      card:
        "rounded-3xl border border-[#DDE7F3] bg-white p-5 shadow-sm",

      panel:
        "min-h-[650px] rounded-3xl border border-[#DDE7F3] bg-white p-5 shadow-sm sm:p-7",

      inner:
        "rounded-2xl border border-[#DDE7F3] bg-[#F8FAFC] p-5",

      cardTitle: "text-[#020617]",

      mutedText: "text-[#64748B]",

      softText: "text-[#94A3B8]",

      uploadBox:
        "mt-5 flex cursor-pointer flex-col items-center justify-center rounded-3xl border border-dashed border-[#93C5FD] bg-[#EFF6FF] px-5 py-10 text-center transition hover:border-[#2563EB] hover:bg-[#DBEAFE]",

      primaryButton:
        "rounded-2xl bg-[#2563EB] px-6 py-4 text-base font-black text-white shadow-lg shadow-blue-600/20 transition hover:bg-[#1D4ED8]",

      generateButton:
        "mt-6 w-full rounded-2xl bg-[#2563EB] px-5 py-4 text-base font-black text-white shadow-lg shadow-blue-600/20 transition hover:bg-[#1D4ED8] disabled:cursor-not-allowed disabled:bg-slate-300 disabled:text-slate-500",

      correctButton:
        "mt-6 w-full rounded-2xl bg-[#059669] px-5 py-4 text-base font-black text-white shadow-lg shadow-emerald-600/20 transition hover:bg-[#047857] disabled:cursor-not-allowed disabled:bg-slate-300 disabled:text-slate-500",

      optionActive:
        "border-[#2563EB] bg-[#EFF6FF] text-[#1E3A8A]",

      optionInactive:
        "border-[#DDE7F3] bg-white text-[#334155] hover:border-[#93C5FD] hover:bg-[#EFF6FF]",

      questionCard:
        "rounded-2xl border border-[#DDE7F3] bg-white p-5 shadow-sm",

      answerDefault:
        "border-[#DDE7F3] bg-white text-[#334155] hover:border-[#93C5FD] hover:bg-[#EFF6FF]",

      answerCorrect:
        "border-[#86EFAC] bg-[#F0FDF4] text-[#166534]",

      answerWrong:
        "border-[#FCA5A5] bg-[#FEF2F2] text-[#991B1B]",

      textarea:
        "min-h-[170px] w-full rounded-2xl border border-[#DDE7F3] bg-white p-4 text-sm leading-7 text-[#020617] outline-none transition placeholder:text-slate-400 focus:border-[#2563EB] disabled:opacity-70",

      infoBox:
        "mt-4 rounded-2xl border border-[#DDD6FE] bg-[#F5F3FF] p-3 text-sm leading-6 text-[#4C1D95]",

      loadedPdfBox:
        "mt-5 rounded-2xl border border-[#BBF7D0] bg-[#F0FDF4] p-4",

      loadedPdfTitle:
        "break-words font-black text-[#166534]",

      loadedPdfText:
        "mt-2 text-sm text-[#15803D]",

      emptyBadge:
        "rounded-full border border-[#BFDBFE] bg-[#EFF6FF] px-4 py-2 text-sm font-black text-[#2563EB]",

      messageInfo:
        "border-[#BFDBFE] bg-[#EFF6FF] text-[#1E3A8A]",

      messageError:
        "border-[#FCA5A5] bg-[#FEF2F2] text-[#991B1B]",
    },
    apruebaloPremiumDark: {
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

  inner:
    "rounded-2xl border border-white/10 bg-[#111A3A]/70 p-5",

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

  optionActive:
    "border-[#2F80FF] bg-[#2F80FF]/20 text-white shadow-sm",

  optionInactive:
    "border-white/10 bg-[#111A3A]/70 text-blue-100 hover:border-blue-300/60 hover:bg-[#172554]/80",

  questionCard:
    "rounded-2xl border border-white/10 bg-[#111A3A]/75 p-5 shadow-xl shadow-black/10",

  answerDefault:
    "border-white/10 bg-[#0B1433]/80 text-blue-100 hover:border-blue-300/60 hover:bg-[#172554]/80",

  answerCorrect:
    "border-emerald-300/50 bg-emerald-400/15 text-emerald-100",

  answerWrong:
    "border-red-300/50 bg-red-400/15 text-red-100",

  textarea:
    "min-h-[170px] w-full rounded-2xl border border-white/10 bg-[#0B1433]/80 p-4 text-sm leading-7 text-white outline-none transition placeholder:text-blue-200/40 focus:border-blue-300 disabled:opacity-70",

  infoBox:
    "mt-4 rounded-2xl border border-[#21D4A2]/30 bg-[#21D4A2]/10 p-3 text-sm leading-6 text-emerald-100",

  loadedPdfBox:
    "mt-5 rounded-2xl border border-[#21D4A2]/30 bg-[#21D4A2]/10 p-4",

  loadedPdfTitle:
    "break-words font-black text-emerald-100",

  loadedPdfText:
    "mt-2 text-sm text-emerald-100/80",

  emptyBadge:
    "rounded-full border border-[#21D4A2]/30 bg-[#21D4A2]/10 px-4 py-2 text-sm font-black text-emerald-100",

  messageInfo:
    "border-blue-300/20 bg-blue-400/10 text-blue-100",

  messageError:
    "border-red-300/20 bg-red-400/10 text-red-100",
},
  };

  const ACTIVE_THEME = "apruebaloPremiumDark"; // Change this to the desired theme key
  const theme = themes[ACTIVE_THEME];

  return (
    <main className={theme.main}>
      {modalPlus.abierto && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/75 p-4 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-lg rounded-3xl border border-white/10 bg-[#081226] p-6 text-white shadow-2xl shadow-black/40">
            <div className="flex items-start justify-between gap-4">
              <div>
                <div className="inline-flex rounded-full border border-blue-300/20 bg-blue-400/10 px-3 py-1 text-xs font-black uppercase tracking-wide text-blue-100">
                  Apruébalo Plus
                </div>

                <h2 className="mt-4 text-2xl font-black">
                  {modalPlus.titulo}
                </h2>
              </div>

              <button
                type="button"
                onClick={cerrarModalPlus}
                className="rounded-full border border-white/10 bg-white/10 px-3 py-1 text-sm font-black text-white transition hover:bg-white/20"
              >
                ✕
              </button>
            </div>

            <p className="mt-4 text-sm leading-7 text-blue-100/90">
              {modalPlus.mensaje}
            </p>

            {modalPlus.detalle && (
              <p className="mt-3 text-sm leading-7 text-blue-200/70">
                {modalPlus.detalle}
              </p>
            )}

            <div className="mt-6 flex flex-col gap-3 sm:flex-row">
              <button
                type="button"
                onClick={irAPlanes}
                className="rounded-2xl bg-[#2F80FF] px-5 py-3 text-sm font-black text-white shadow-lg shadow-blue-500/30 transition hover:bg-[#1D6FFF]"
              >
                Ver planes
              </button>

              <button
                type="button"
                onClick={cerrarModalPlus}
                className="rounded-2xl border border-white/10 bg-white/10 px-5 py-3 text-sm font-black text-white transition hover:bg-white/20"
              >
                Cerrar
              </button>
            </div>
          </div>
        </div>
      )}

      <section className="mx-auto flex min-h-screen w-full max-w-7xl flex-col px-5 py-8 sm:px-8 lg:px-10">
        <header
  className={`flex flex-col gap-8 border-b ${theme.headerBorder} pb-8`}
>
  <div className="flex flex-col items-center gap-5 lg:grid lg:grid-cols-3 lg:items-center lg:gap-4">
    <div className="flex w-full justify-center lg:justify-start">
      <div className="flex items-center gap-3">
        <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-[#2F80FF] text-2xl shadow-lg shadow-blue-500/30">
          🧪
        </div>

        <div>
          <div className="text-2xl font-black text-white">
            Apruébalo AI
          </div>
          <p className="text-sm text-blue-100">
            Simulador inteligente de exámenes
          </p>
        </div>
      </div>
    </div>

    <div className="flex w-full justify-center">
      <a
        href="/planes"
        className="rounded-full border border-white/10 bg-white/10 px-5 py-3 text-sm font-black text-white shadow-sm backdrop-blur transition hover:bg-white/20"
      >
        Ver planes
      </a>
    </div>

    <div className="hidden lg:block" />
  </div>

  <div>
    <div className="mt-6 inline-flex rounded-full border border-[#21D4A2]/30 bg-[#21D4A2]/10 px-5 py-3 text-sm font-black text-emerald-100">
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
                    Usa tus apuntes para crear el examen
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
                    Introduce un tema y creamos un examen sobre este sin necesidad de apuntes
                  </span>
                </button>
              </div>

              {modoCreacion === "pdf" && (
                <>
                  <p className={`mt-5 text-sm leading-6 ${theme.mutedText}`}>
                    Elige un tema, capítulo o bloque de apuntes. Funciona mejor
                    con PDFs donde el texto se puede seleccionar.
                  </p>

                  {archivo && infoPDF ? (
  <div className={theme.uploadBox}>
    <div className="flex h-14 w-14 items-center justify-center rounded-2xl border border-[#21D4A2]/30 bg-[#21D4A2]/10 text-2xl">
      ✅
    </div>

    <p className={`mt-4 text-lg font-black ${theme.cardTitle}`}>
      PDF leído correctamente. Configura debajo las características del examen
    </p>

    <p className={`mt-3 max-w-full break-words text-center text-sm font-black ${theme.mutedText}`}>
      {archivo.name}
    </p>

    <p className={`mt-2 text-xs ${theme.softText}`}>
      {infoPDF.paginas} páginas ·{" "}
      {infoPDF.caracteresUsados.toLocaleString("es-ES")} caracteres usados
    </p>

    {infoPDF.textoRecortado && (
      <p className="mt-3 max-w-xs text-center text-xs leading-5 text-yellow-300">
        El documento es largo. Se ha usado una parte del texto para mantener el
        simulacro estable.
      </p>
    )}

    <button
      type="button"
      onClick={descartarPDF}
      disabled={cargandoPDF || generando || corrigiendoDesarrollo}
      className="mt-5 rounded-2xl border border-white/10 bg-white/10 px-5 py-3 text-sm font-black text-white transition hover:bg-white/20 disabled:cursor-not-allowed disabled:opacity-60"
    >
      Descartar y subir nuevo PDF
    </button>
  </div>
) : (
    <label className={theme.uploadBox}>
      <span className={theme.primaryButton}>
        {cargandoPDF ? "Leyendo PDF..." : "Subir PDF"}
      </span>

      <span className={`mt-4 text-sm font-semibold ${theme.mutedText}`}>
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
        disabled={cargandoPDF || generando || corrigiendoDesarrollo}
      />
    </label>
  )}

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
                    Escribe el tema y Apruébalo AI generará un examen con
                    conocimiento general.
                  </p>

                  <div className="mt-4 rounded-2xl border border-amber-300/30 bg-amber-300/10 p-3 text-sm leading-6 text-amber-100">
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
                      placeholder="Ej: Seguridad en Red, álgebra lineal..."
                      className={`mt-3 ${themes.input}`}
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
                      placeholder="Ej: céntrate en roles, privilegios, ecuaciones racionales, verbos irregulares..."
                      className={`mt-3 min-h-[110px] ${themes.input}`}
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
                  {opcionesCantidad.map((cantidad) => {
                    const esCantidadPlus = cantidadEsPlus(
                      tipoPregunta,
                      cantidad
                    );

                    return (
                      <button
                        key={cantidad}
                        type="button"
                        onClick={() => cambiarCantidadPreguntas(cantidad)}
                        className={`relative rounded-xl border px-3 py-3 text-sm font-black transition ${
                          cantidadPreguntas === cantidad
                            ? theme.optionActive
                            : theme.optionInactive
                        }`}
                        aria-label={
                          esCantidadPlus
                            ? `${cantidad} preguntas, opción Plus`
                            : `${cantidad} preguntas`
                        }
                      >
                        {esCantidadPlus && (
                          <span className="absolute -right-1.5 -top-1.5 flex h-5 w-5 items-center justify-center rounded-full border border-amber-200/70 bg-amber-300 text-[10px] shadow-lg shadow-amber-400/20">
                            👑
                          </span>
                        )}

                        {cantidad}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="mt-5">
                <label className={`text-sm font-black ${theme.mutedText}`}>
                  Modo de práctica
                </label>

                <div className="mt-3 grid gap-2 sm:grid-cols-2">
                  {[
                    {
                      id: "examen",
                      titulo: "Modo examen",
                      descripcion: "Responde y corrige al final.",
                    },
                    {
                      id: "estudio",
                      titulo: "Modo estudio",
                      descripcion: "Ves la corrección y la explicación de cada pregunta al responder.",
                    },
                  ].map((modo) => (
                    <button
                      key={modo.id}
                      type="button"
                      onClick={() => {
                        setModoPractica(modo.id as ModoPractica);
                        setCorregido(false);
                        setCorreccionesDesarrollo({});
                        setError("");
                      }}
                      className={`rounded-2xl border p-3 text-left transition ${
                        modoPractica === modo.id
                          ? theme.optionActive
                          : theme.optionInactive
                      }`}
                    >
                      <span className="block text-sm font-black">
                        {modo.titulo}
                      </span>
                      <span className="mt-1 block text-xs opacity-70">
                        {modo.descripcion}
                      </span>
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

            {historial.length > 0 && (
              <section className={theme.card}>
                <div className="flex items-center justify-between gap-3">
                  <h2 className={`text-xl font-black ${theme.cardTitle}`}>
                    Historial
                  </h2>
                  <span className={`text-xs font-semibold ${theme.softText}`}>
                    {historial.length}/10 guardados
                  </span>
                </div>

                <ul className="mt-4 space-y-2">
                  {historial.map((entrada) => (
                    <li
                      key={entrada.id}
                      className={`flex items-stretch gap-2 rounded-2xl border p-2 transition ${theme.optionInactive}`}
                    >
                      <button
                        type="button"
                        onClick={() => cargarExamenHistorial(entrada)}
                        className="min-w-0 flex-1 text-left"
                      >
                        <span className="block truncate text-sm font-black">
                          {entrada.tema}
                        </span>

                        <span className={`mt-1 block text-xs ${theme.softText}`}>
                          {entrada.cantidad} preguntas · {entrada.tipo} ·{" "}
                          {new Date(entrada.fecha).toLocaleDateString("es-ES")}
                        </span>

                        <span className={`mt-2 block text-xs font-black ${theme.mutedText}`}>
                          {entrada.corregido && entrada.nota !== null
                            ? `Nota: ${entrada.nota}/10 · Aciertos: ${entrada.preguntasAcertadas}/${entrada.preguntasTotales}`
                            : `Sin corregir · Aciertos: ${entrada.preguntasAcertadas}/${entrada.preguntasTotales}`}
                        </span>
                      </button>

                      <button
                        type="button"
                        aria-label="Eliminar examen del historial"
                        title="Eliminar examen"
                        onClick={() => eliminarExamenHistorial(entrada.id)}
                        className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-red-300/30 bg-red-500/10 text-lg text-red-100 transition hover:bg-red-500/20"
                      >
                        🗑️
                      </button>
                    </li>
                  ))}
                </ul>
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
                      onClick={retarAmigo}
                      disabled={!resultado || compartiendoReto}
                      className="rounded-2xl border border-white/10 bg-white/10 px-5 py-3 text-sm font-black text-white transition hover:bg-white/20 disabled:cursor-not-allowed disabled:opacity-60"
                    >
                      {compartiendoReto ? "Creando reto..." : (
                        <>
                          <span>🏆 Reta a un amigo</span>
                          <span className="block text-xs font-normal opacity-75">Pulsa para copiar el enlace del reto y compártelo</span>
                        </>
                      )}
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
                  <section
                    ref={resultadoRef}
                    className="mt-6 rounded-2xl border border-emerald-300 bg-emerald-50 p-5 text-emerald-950"
                  >
                    <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
                      <div>
                        <p className="text-lg font-black">Resultado</p>

                        <div className="mt-2 flex flex-col gap-3 sm:flex-row sm:items-center">
                          <p className="text-4xl font-black">
                            {notaFinal !== null ? `${notaFinal}/10` : "Corregido"}
                          </p>

                          <button
                            type="button"
                            onClick={cerrarExamen}
                            className="w-fit rounded-xl border border-emerald-200 bg-white px-4 py-2 text-sm font-black text-emerald-900 transition hover:bg-emerald-100"
                          >
                            Cerrar examen
                          </button>
                        </div>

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
                    const tieneRespuesta = Boolean(
                      respuestaUsuario && respuestaUsuario.trim().length > 0
                    );
                    const mostrarCorreccion =
                      corregido || (modoPractica === "estudio" && tieneRespuesta);
                    const bloquearRespuesta =
                      corregido ||
                      corrigiendoDesarrollo ||
                      (modoPractica === "estudio" &&
                        pregunta.tipo !== "desarrollo" &&
                        tieneRespuesta);

                    const esCorrecta =
                      pregunta.tipo !== "desarrollo" &&
                      mostrarCorreccion &&
                      respuestaUsuario === pregunta.respuesta;

                    const esIncorrecta =
                      pregunta.tipo !== "desarrollo" &&
                      mostrarCorreccion &&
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

                            {!mostrarCorreccion && (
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

                              if (mostrarCorreccion && correcta) {
                                clase = theme.answerCorrect;
                              }

                              if (mostrarCorreccion && seleccionada && !correcta) {
                                clase = theme.answerWrong;
                              }

                              if (!mostrarCorreccion && seleccionada) {
                                clase = theme.optionActive;
                              }

                              return (
                                <button
                                  key={opcion}
                                  type="button"
                                  onClick={() =>
                                    responderPregunta(index, opcion)
                                  }
                                  disabled={bloquearRespuesta}
                                  className={`rounded-2xl border px-4 py-3 text-left text-sm font-semibold transition ${clase}`}
                                >
                                  {opcion}
                                </button>
                              );
                            })}
                          </div>
                        )}

                        {mostrarCorreccion && pregunta.tipo !== "desarrollo" && (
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

                        {mostrarCorreccion &&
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

                        {mostrarCorreccion &&
                          pregunta.tipo === "desarrollo" &&
                          !correccionDesarrollo && (
                            <div className="mt-5 rounded-2xl border border-blue-300/20 bg-blue-400/10 p-4 text-blue-100">
                              <p className="text-lg font-black text-white">
                                Respuesta ideal
                              </p>

                              <p className="mt-3 whitespace-pre-line text-sm leading-7">
                                {pregunta.respuesta}
                              </p>

                              {pregunta.puntosClave &&
                                pregunta.puntosClave.length > 0 && (
                                  <div className="mt-4">
                                    <p className="font-bold text-white">
                                      Puntos clave
                                    </p>

                                    <ul className="mt-2 list-disc space-y-1 pl-5 text-sm leading-6">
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

                {!corregido && (
                  <button
                    type="button"
                    onClick={corregirSimulacro}
                    disabled={corrigiendoDesarrollo}
                    className={theme.correctButton}
                  >
                    {corrigiendoDesarrollo
                      ? "Corrigiendo respuestas..."
                      : modoPractica === "estudio"
                      ? "Finalizar y ver nota"
                      : "Corregir simulacro"}
                  </button>
                )}
              </div>
            )}
          </section>
        </div>


      </section>

      <section className="mx-auto mt-16 w-full max-w-5xl px-4 pb-12">
  <div className="rounded-3xl border border-white/10 bg-white/10 p-6 shadow-2xl shadow-black/20 backdrop-blur">
    <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-[#2F80FF] text-2xl shadow-lg shadow-blue-500/30">
      💬
    </div>

    <h2 className="mt-5 text-center text-2xl font-black text-white">
      Envíanos tu opinión sobre Apruébalo AI
    </h2>

    <p className="mx-auto mt-3 max-w-2xl text-center text-sm leading-7 text-blue-100/80">
      ¿Qué mejorarías de la app? ¿Te han servido las preguntas? ¿Has encontrado
      algún fallo? Escríbelo aquí de forma anónima.
    </p>

    <div className="mt-6 grid gap-4">
      <textarea
        value={opinionUsuario}
        onChange={(event) => setOpinionUsuario(event.target.value)}
        placeholder="Escribe aquí tu opinión, idea o problema..."
        className="min-h-[150px] w-full rounded-2xl border border-white/10 bg-[#0B1433]/80 p-4 text-sm leading-7 text-white outline-none transition placeholder:text-blue-200/40 focus:border-blue-300 disabled:opacity-70"
        disabled={enviandoOpinion}
      />

      {mensajeOpinion && (
        <div className="rounded-2xl border border-emerald-300/20 bg-emerald-400/10 p-4 text-sm font-bold text-emerald-100">
          {mensajeOpinion}
        </div>
      )}

      {errorOpinion && (
        <div className="rounded-2xl border border-red-300/20 bg-red-400/10 p-4 text-sm font-bold text-red-100">
          {errorOpinion}
        </div>
      )}

      <button
        type="button"
        onClick={enviarOpinion}
        disabled={enviandoOpinion}
        className="rounded-2xl bg-[#21D4A2] px-6 py-4 text-sm font-black text-[#061427] shadow-lg shadow-emerald-400/20 transition hover:bg-[#34E7B4] disabled:cursor-not-allowed disabled:opacity-60"
      >
        {enviandoOpinion ? "Enviando opinión..." : "Enviar opinión"}
      </button>
    </div>

    <p className="mt-4 text-center text-xs text-blue-200/50">
      Feedback anónimo. Solo se guarda el mensaje y la página desde la que se envió.
    </p>
  </div>
</section>
    </main>
  );
}