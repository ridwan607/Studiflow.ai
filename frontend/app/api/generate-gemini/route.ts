import { GoogleGenAI } from "@google/genai";
import { obtenerContextoDispositivo } from "@/lib/device-id";
import {
  devolverIntentoExamen,
  obtenerIpCliente,
  reservarIntentoExamen,
  validarCantidadPreguntas,
  type TipoPregunta,
} from "@/lib/rate-limit";

export const runtime = "nodejs";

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

type BloqueGeneracion = {
  cantidad: number;
  tipo: TipoPregunta;
};

const MAX_TEXT_LENGTH = 120000;
const CHUNK_SIZE = 12000;
const CHUNK_OVERLAP = 600;
const MAX_OUTPUT_TOKENS = 12000;

const modelos = ["gemini-2.5-flash-lite", "gemini-2.5-flash"];

const ai = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
});

function validarOrigen(request: Request) {
  const origin = request.headers.get("origin");

  if (!origin) return true;

  const allowed = [
    "https://studiflow-ai.vercel.app",
    "http://localhost:3000",
  ];

  if (allowed.includes(origin)) return true;

  try {
    const url = new URL(origin);
    return url.hostname.endsWith(".vercel.app");
  } catch {
    return false;
  }
}

function limpiarTexto(texto: string) {
  return texto.replace(/\s+/g, " ").trim().slice(0, MAX_TEXT_LENGTH);
}

function crearChunks(texto: string) {
  const textoLimpio = limpiarTexto(texto);
  const chunks: string[] = [];

  let inicio = 0;

  while (inicio < textoLimpio.length) {
    const fin = Math.min(inicio + CHUNK_SIZE, textoLimpio.length);
    chunks.push(textoLimpio.slice(inicio, fin));

    if (fin >= textoLimpio.length) break;

    inicio = Math.max(0, fin - CHUNK_OVERLAP);
  }

  return chunks;
}

function extraerJson(texto: string) {
  return texto
    .replace(/^```json/i, "")
    .replace(/^```/i, "")
    .replace(/```$/i, "")
    .trim();
}

async function repararJsonConGemini(textoRoto: string) {
  const prompt = `
Tienes que reparar este JSON para que sea JSON válido.

Reglas:
- Devuelve SOLO JSON válido.
- No añadas explicaciones.
- Mantén esta estructura:
{
  "resumen": "string",
  "palabrasClave": ["string"],
  "aviso": "string o null",
  "preguntas": [
    {
      "tipo": "test | verdadero_falso | desarrollo",
      "pregunta": "string",
      "opciones": ["string"],
      "respuesta": "string",
      "explicacion": "string",
      "puntosClave": ["string"],
      "criteriosCorreccion": ["string"]
    }
  ]
}

JSON roto:
${textoRoto}
`;

  for (const modelo of modelos) {
    const response = await ai.models.generateContent({
      model: modelo,
      contents: prompt,
      config: {
        responseMimeType: "application/json",
        temperature: 0,
        maxOutputTokens: MAX_OUTPUT_TOKENS,
      },
    });

    const texto = response.text ?? "";

    if (texto.trim()) {
      return texto;
    }
  }

  throw new Error("No se pudo reparar el JSON devuelto por la IA.");
}

async function parsearRespuestaGemini(texto: string): Promise<ResultadoGemini> {
  const limpio = extraerJson(texto);

  try {
    return JSON.parse(limpio);
  } catch {
    const reparado = await repararJsonConGemini(limpio);
    return JSON.parse(extraerJson(reparado));
  }
}

function normalizarRespuesta(valor: unknown) {
  if (typeof valor !== "string") return "";
  return valor.trim();
}

function validarPregunta(pregunta: Pregunta): Pregunta | null {
  if (!pregunta || typeof pregunta !== "object") return null;

  const tipo = pregunta.tipo;
  const textoPregunta = normalizarRespuesta(pregunta.pregunta);
  const respuesta = normalizarRespuesta(pregunta.respuesta);
  const explicacion = normalizarRespuesta(pregunta.explicacion);

  if (!textoPregunta || !respuesta || !explicacion) return null;

  if (tipo === "test") {
    const opciones = Array.isArray(pregunta.opciones)
      ? pregunta.opciones.map(normalizarRespuesta).filter(Boolean)
      : [];

    const opcionesUnicas = Array.from(new Set(opciones)).slice(0, 4);

    if (opcionesUnicas.length !== 4) return null;
    if (!opcionesUnicas.includes(respuesta)) return null;

    return {
      tipo: "test",
      pregunta: textoPregunta,
      opciones: opcionesUnicas,
      respuesta,
      explicacion,
      puntosClave: [],
      criteriosCorreccion: [],
    };
  }

  if (tipo === "verdadero_falso") {
    const respuestaNormalizada = respuesta.toLowerCase();

    let respuestaFinal = "";

    if (respuestaNormalizada.includes("verdadero")) {
      respuestaFinal = "Verdadero";
    }

    if (respuestaNormalizada.includes("falso")) {
      respuestaFinal = "Falso";
    }

    if (!respuestaFinal) return null;

    return {
      tipo: "verdadero_falso",
      pregunta: textoPregunta,
      opciones: ["Verdadero", "Falso"],
      respuesta: respuestaFinal,
      explicacion,
      puntosClave: [],
      criteriosCorreccion: [],
    };
  }

  if (tipo === "desarrollo") {
    const puntosClave = Array.isArray(pregunta.puntosClave)
      ? pregunta.puntosClave.map(normalizarRespuesta).filter(Boolean)
      : [];

    const criteriosCorreccion = Array.isArray(pregunta.criteriosCorreccion)
      ? pregunta.criteriosCorreccion.map(normalizarRespuesta).filter(Boolean)
      : [];

    return {
      tipo: "desarrollo",
      pregunta: textoPregunta,
      opciones: [],
      respuesta,
      explicacion,
      puntosClave:
        puntosClave.length > 0
          ? puntosClave
          : ["Define el concepto principal", "Explica los puntos clave"],
      criteriosCorreccion:
        criteriosCorreccion.length > 0
          ? criteriosCorreccion
          : [
              "Exactitud conceptual",
              "Claridad de la explicación",
              "Uso de términos adecuados",
            ],
    };
  }

  return null;
}

function validarResultado(
  resultado: ResultadoGemini,
  cantidadPreguntas: number,
  tipoPregunta: TipoPregunta
): ResultadoGemini {
  const preguntasEntrada = Array.isArray(resultado.preguntas)
    ? resultado.preguntas
    : [];

  let preguntas = preguntasEntrada
    .map(validarPregunta)
    .filter((pregunta): pregunta is Pregunta => Boolean(pregunta));

  if (tipoPregunta === "test") {
    preguntas = preguntas.filter((pregunta) => pregunta.tipo === "test");
  }

  if (tipoPregunta === "verdadero_falso") {
    preguntas = preguntas.filter(
      (pregunta) => pregunta.tipo === "verdadero_falso"
    );
  }

  if (tipoPregunta === "desarrollo") {
    preguntas = preguntas.filter((pregunta) => pregunta.tipo === "desarrollo");
  }

  if (tipoPregunta === "mixto") {
    preguntas = preguntas.filter((pregunta) =>
      ["test", "verdadero_falso", "desarrollo"].includes(pregunta.tipo)
    );
  }

  preguntas = preguntas.slice(0, cantidadPreguntas);

  if (preguntas.length === 0) {
    throw new Error(
      "La IA no ha generado preguntas válidas. Inténtalo de nuevo."
    );
  }

  const palabrasClave = Array.isArray(resultado.palabrasClave)
    ? resultado.palabrasClave
        .map(normalizarRespuesta)
        .filter(Boolean)
        .slice(0, 12)
    : [];

  return {
    resumen:
      normalizarRespuesta(resultado.resumen) ||
      "Resumen generado automáticamente a partir del contenido indicado.",
    palabrasClave,
    aviso: resultado.aviso ?? null,
    preguntas,
    chunksTotales: resultado.chunksTotales,
    chunksUsados: resultado.chunksUsados,
    caracteresUsados: resultado.caracteresUsados,
  };
}

function obtenerInstruccionesNivel(nivel: NivelTema) {
  if (nivel === "basico") {
    return `
Nivel BÁSICO:
- Preguntas centradas en definiciones, conceptos esenciales y comprensión directa.
- Evita casos demasiado complejos.
- Usa lenguaje claro.
- Las preguntas deben servir para comprobar si el estudiante entiende lo principal.
`;
  }

  if (nivel === "avanzado") {
    return `
Nivel AVANZADO:
- Preguntas más exigentes, con casos prácticos, matices y comparaciones.
- Incluye distractores realistas en tipo test.
- Las preguntas deben requerir análisis, no solo memoria.
- En desarrollo, pide justificar y relacionar conceptos.
`;
  }

  return `
Nivel MEDIO:
- Preguntas equilibradas entre teoría y aplicación.
- Incluye definiciones, relaciones entre conceptos y pequeños casos.
- Dificultad similar a un examen universitario estándar.
`;
}

function instruccionesTipoPregunta(
  tipoPregunta: TipoPregunta,
  cantidadPreguntas: number
) {
  if (tipoPregunta === "test") {
    return `
Genera exactamente ${cantidadPreguntas} preguntas tipo test.
Cada pregunta debe tener:
- tipo: "test"
- 4 opciones
- 1 respuesta correcta exactamente igual a una de las opciones
- explicación breve
`;
  }

  if (tipoPregunta === "verdadero_falso") {
    return `
Genera exactamente ${cantidadPreguntas} preguntas de verdadero/falso.
Cada pregunta debe tener:
- tipo: "verdadero_falso"
- opciones: ["Verdadero", "Falso"]
- respuesta: "Verdadero" o "Falso"
- explicación breve
`;
  }

  if (tipoPregunta === "desarrollo") {
    return `
Genera exactamente ${cantidadPreguntas} preguntas de desarrollo.
Cada pregunta debe tener:
- tipo: "desarrollo"
- opciones: []
- respuesta ideal amplia y clara
- explicación breve
- puntosClave
- criteriosCorreccion
`;
  }

  const testCantidad = Math.round(cantidadPreguntas * 0.5);
  const vfCantidad = Math.round(cantidadPreguntas * 0.3);
  const desarrolloCantidad = cantidadPreguntas - testCantidad - vfCantidad;

  return `
Genera exactamente ${cantidadPreguntas} preguntas mixtas con esta distribución EXACTA, sin excepciones:
- Exactamente ${testCantidad} preguntas de tipo "test" con 4 opciones
- Exactamente ${vfCantidad} preguntas de tipo "verdadero_falso"
- Exactamente ${desarrolloCantidad} preguntas de tipo "desarrollo"

IMPORTANTE:
- No pongas todas del mismo tipo. Intercala los tipos a lo largo del array.
- Las de test deben tener 4 opciones y respuesta igual a una de ellas.
- Las de verdadero/falso deben tener opciones ["Verdadero", "Falso"].
- Las de desarrollo deben tener opciones [] y respuesta ideal amplia.
- Si no cumples la distribución exacta, el resultado será inválido.
`;
}

function instruccionesBloque({
  bloqueActual,
  bloquesTotales,
  intento,
  preguntasPrevias,
}: {
  bloqueActual: number;
  bloquesTotales: number;
  intento: number;
  preguntasPrevias: string[];
}) {
  if (bloquesTotales <= 1 && preguntasPrevias.length === 0) return "";

  return `
Información de generación por bloques:
- Este es el bloque ${bloqueActual} de ${bloquesTotales}.
- Intento interno: ${intento}.
- Genera preguntas NUEVAS para este bloque.
- No repitas preguntas ni enfoques ya usados.
- Aunque sea un bloque, devuelve el JSON completo con resumen, palabrasClave, aviso y preguntas.

Preguntas ya generadas anteriormente:
${
  preguntasPrevias.length > 0
    ? preguntasPrevias.map((pregunta, index) => `${index + 1}. ${pregunta}`).join("\n")
    : "Ninguna."
}
`;
}

function crearPromptPDF({
  texto,
  cantidadPreguntas,
  tipoPregunta,
  bloqueActual,
  bloquesTotales,
  intento,
  preguntasPrevias,
}: {
  texto: string;
  cantidadPreguntas: number;
  tipoPregunta: TipoPregunta;
  bloqueActual: number;
  bloquesTotales: number;
  intento: number;
  preguntasPrevias: string[];
}) {
  return `
Eres StudyFlow AI, un generador de simulacros de examen para estudiantes.

Tienes que generar un simulacro basándote EXCLUSIVAMENTE en el contenido del PDF proporcionado.

Contenido del PDF:
"""
${texto}
"""

${instruccionesBloque({
  bloqueActual,
  bloquesTotales,
  intento,
  preguntasPrevias,
})}

${instruccionesTipoPregunta(tipoPregunta, cantidadPreguntas)}

Devuelve SOLO JSON válido con esta estructura exacta:

{
  "resumen": "Resumen claro del contenido usado para generar el examen.",
  "palabrasClave": ["palabra 1", "palabra 2", "palabra 3"],
  "aviso": null,
  "preguntas": [
    {
      "tipo": "test",
      "pregunta": "Pregunta aquí",
      "opciones": ["A", "B", "C", "D"],
      "respuesta": "A",
      "explicacion": "Explicación breve",
      "puntosClave": [],
      "criteriosCorreccion": []
    }
  ]
}

Reglas:
- No inventes datos que no estén en el PDF.
- No menciones que eres una IA.
- No metas markdown.
- No devuelvas texto fuera del JSON.
`;
}

function crearPromptTema({
  tema,
  nivel,
  instruccionesTema,
  cantidadPreguntas,
  tipoPregunta,
  bloqueActual,
  bloquesTotales,
  intento,
  preguntasPrevias,
}: {
  tema: string;
  nivel: NivelTema;
  instruccionesTema: string;
  cantidadPreguntas: number;
  tipoPregunta: TipoPregunta;
  bloqueActual: number;
  bloquesTotales: number;
  intento: number;
  preguntasPrevias: string[];
}) {
  return `
Eres StudyFlow AI, un generador de simulacros de examen para estudiantes.

El usuario NO ha subido PDF. Por tanto, debes generar el examen usando conocimiento general fiable sobre el tema.

Tema:
"""
${tema}
"""

Nivel elegido:
${nivel.toUpperCase()}

${obtenerInstruccionesNivel(nivel)}

Instrucciones opcionales del usuario:
"""
${instruccionesTema || "Sin instrucciones adicionales."}
"""

${instruccionesBloque({
  bloqueActual,
  bloquesTotales,
  intento,
  preguntasPrevias,
})}

${instruccionesTipoPregunta(tipoPregunta, cantidadPreguntas)}

Devuelve SOLO JSON válido con esta estructura exacta:

{
  "resumen": "Resumen claro del tema y del enfoque del examen.",
  "palabrasClave": ["palabra 1", "palabra 2", "palabra 3"],
  "aviso": "Este examen se ha generado con conocimiento general porque no se ha subido un PDF. Puede no coincidir exactamente con tu temario.",
  "preguntas": [
    {
      "tipo": "test",
      "pregunta": "Pregunta aquí",
      "opciones": ["A", "B", "C", "D"],
      "respuesta": "A",
      "explicacion": "Explicación breve",
      "puntosClave": [],
      "criteriosCorreccion": []
    }
  ]
}

Reglas:
- No digas que no tienes PDF salvo en el campo aviso.
- No inventes referencias bibliográficas.
- Genera preguntas útiles para estudiar.
- Ajusta la dificultad al nivel elegido.
- No metas markdown.
- No devuelvas texto fuera del JSON.
`;
}

async function generarConGemini(prompt: string) {
  let ultimoError: unknown = null;

  for (const modelo of modelos) {
    try {
      const response = await ai.models.generateContent({
        model: modelo,
        contents: prompt,
        config: {
          responseMimeType: "application/json",
          temperature: 0.7,
          maxOutputTokens: MAX_OUTPUT_TOKENS,
        },
      });

      const texto = response.text ?? "";

      if (!texto.trim()) {
        throw new Error("Gemini ha devuelto una respuesta vacía.");
      }

      return texto;
    } catch (error) {
      ultimoError = error;
      console.error(`Error con modelo ${modelo}:`, error);
    }
  }

  throw ultimoError instanceof Error
    ? ultimoError
    : new Error("No se pudo generar el simulacro con Gemini.");
}

function cantidadPermitidaEnUI(tipoPregunta: TipoPregunta, cantidad: number) {
  const cantidadesValidas =
    tipoPregunta === "desarrollo" ? [3, 5, 10] : [10, 20, 25, 30, 50];

  if (cantidadesValidas.includes(cantidad)) return cantidad;

  return tipoPregunta === "desarrollo" ? 3 : 10;
}

function repartirPreguntasMixtas(cantidadPreguntas: number) {
  const desarrollo = Math.max(1, Math.round(cantidadPreguntas * 0.2));
  const verdaderoFalso = Math.max(1, Math.round(cantidadPreguntas * 0.2));
  const test = cantidadPreguntas - desarrollo - verdaderoFalso;

  return {
    test,
    verdaderoFalso,
    desarrollo,
  };
}

function crearBloquesPreguntas(
  cantidadPreguntas: number,
  tipoPregunta: TipoPregunta
): BloqueGeneracion[] {
  if (tipoPregunta === "mixto") {
    const reparto = repartirPreguntasMixtas(cantidadPreguntas);
    const bloques: BloqueGeneracion[] = [];

    let testRestantes = reparto.test;

    while (testRestantes > 0) {
      const cantidad = Math.min(10, testRestantes);
      bloques.push({ cantidad, tipo: "test" });
      testRestantes -= cantidad;
    }

    let vfRestantes = reparto.verdaderoFalso;

    while (vfRestantes > 0) {
      const cantidad = Math.min(10, vfRestantes);
      bloques.push({ cantidad, tipo: "verdadero_falso" });
      vfRestantes -= cantidad;
    }

    let desarrolloRestantes = reparto.desarrollo;

    while (desarrolloRestantes > 0) {
      const cantidad = Math.min(3, desarrolloRestantes);
      bloques.push({ cantidad, tipo: "desarrollo" });
      desarrolloRestantes -= cantidad;
    }

    return bloques;
  }

  const maximoPorBloque = tipoPregunta === "desarrollo" ? 3 : 10;
  const bloques: BloqueGeneracion[] = [];

  let restantes = cantidadPreguntas;

  while (restantes > 0) {
    const cantidad = Math.min(maximoPorBloque, restantes);

    bloques.push({
      cantidad,
      tipo: tipoPregunta,
    });

    restantes -= cantidad;
  }

  return bloques;
}

function unirResultados({
  resultados,
  preguntas,
  cantidadPreguntas,
  chunksTotales,
  chunksUsados,
  caracteresUsados,
  modo,
}: {
  resultados: ResultadoGemini[];
  preguntas: Pregunta[];
  cantidadPreguntas: number;
  chunksTotales: number;
  chunksUsados: number;
  caracteresUsados: number;
  modo: ModoCreacion;
}): ResultadoGemini {
  const palabrasClave = Array.from(
    new Set(
      resultados.flatMap((resultado) =>
        Array.isArray(resultado.palabrasClave) ? resultado.palabrasClave : []
      )
    )
  )
    .map(normalizarRespuesta)
    .filter(Boolean)
    .slice(0, 12);

  const resumenBase =
    resultados.find((resultado) => normalizarRespuesta(resultado.resumen))
      ?.resumen ||
    "Resumen generado automáticamente a partir del contenido indicado.";

  const aviso =
    modo === "tema"
      ? "Este examen se ha generado con conocimiento general porque no se ha subido un PDF. Puede no coincidir exactamente con tu temario."
      : null;

  const preguntasFinales = preguntas.slice(0, cantidadPreguntas);

  if (preguntasFinales.length < cantidadPreguntas) {
    throw new Error(
      `Solo se han podido generar ${preguntasFinales.length} preguntas válidas de ${cantidadPreguntas}. Inténtalo de nuevo.`
    );
  }

  return {
    resumen: resumenBase,
    palabrasClave,
    aviso,
    preguntas: preguntasFinales,
    chunksTotales,
    chunksUsados,
    caracteresUsados,
  };
}

async function generarResultadoFinal({
  modo,
  textoUsado,
  tema,
  nivel,
  instruccionesTema,
  cantidadPreguntas,
  tipoPregunta,
  chunksTotales,
  chunksUsados,
  caracteresUsados,
}: {
  modo: ModoCreacion;
  textoUsado: string;
  tema: string;
  nivel: NivelTema;
  instruccionesTema: string;
  cantidadPreguntas: number;
  tipoPregunta: TipoPregunta;
  chunksTotales: number;
  chunksUsados: number;
  caracteresUsados: number;
}) {
  const bloques = crearBloquesPreguntas(cantidadPreguntas, tipoPregunta);
  const resultadosBloque: ResultadoGemini[] = [];
  const preguntasAcumuladas: Pregunta[] = [];

  const generarBloque = async ({
  cantidadBloque,
  tipoBloque,
  bloqueActual,
  bloquesTotales,
  intento,
}: {
  cantidadBloque: number;
  tipoBloque: TipoPregunta;
  bloqueActual: number;
  bloquesTotales: number;
  intento: number;
}) => {
    const preguntasPrevias = preguntasAcumuladas
      .slice(-20)
      .map((pregunta) => pregunta.pregunta);

    const prompt =
      modo === "pdf"
        ? crearPromptPDF({
            texto: textoUsado,
            cantidadPreguntas: cantidadBloque,
            tipoPregunta: tipoBloque,
            bloqueActual,
            bloquesTotales,
            intento,
            preguntasPrevias,
          })
        : crearPromptTema({
            tema,
            nivel,
            instruccionesTema,
            cantidadPreguntas: cantidadBloque,
            tipoPregunta: tipoBloque,
            bloqueActual,
            bloquesTotales,
            intento,
            preguntasPrevias,
          });

    const textoRespuesta = await generarConGemini(prompt);
    const resultadoParseado = await parsearRespuestaGemini(textoRespuesta);

    const resultadoValidado = validarResultado(
      resultadoParseado,
      cantidadBloque,
      tipoBloque
    );

    resultadosBloque.push(resultadoValidado);
    preguntasAcumuladas.push(...resultadoValidado.preguntas);
  };

  for (let index = 0; index < bloques.length; index++) {
    const bloque = bloques[index];
    const cantidadBloque = bloque.cantidad;
    const tipoBloque = bloque.tipo;
    let generado = false;
    let ultimoError: unknown = null;

    for (let intento = 1; intento <= 3; intento++) {
      try {
        await generarBloque({
  cantidadBloque,
  tipoBloque,
  bloqueActual: index + 1,
  bloquesTotales: bloques.length,
  intento,
});

        generado = true;
        break;
      } catch (error) {
        ultimoError = error;
        console.error(
          `Error generando bloque ${index + 1}/${bloques.length}, intento ${intento}:`,
          error
        );
      }
    }

    if (!generado) {
      throw ultimoError instanceof Error
        ? ultimoError
        : new Error("No se pudo generar uno de los bloques del simulacro.");
    }
  }

  let intentosExtra = 0;

  while (
    preguntasAcumuladas.length < cantidadPreguntas &&
    intentosExtra < 4
  ) {
    intentosExtra++;

    const restantes = cantidadPreguntas - preguntasAcumuladas.length;
    const cantidadExtra =
      tipoPregunta === "desarrollo"
        ? Math.min(3, restantes)
        : Math.min(10, restantes);

    try {
      await generarBloque({
        cantidadBloque: cantidadExtra,
        tipoBloque: tipoPregunta === "mixto" ? "test" : tipoPregunta,
        bloqueActual: bloques.length + intentosExtra,
        bloquesTotales: bloques.length + 4,
        intento: intentosExtra,
});
    } catch (error) {
      console.error("Error generando bloque extra:", error);
    }
  }

  return unirResultados({
    resultados: resultadosBloque,
    preguntas: preguntasAcumuladas,
    cantidadPreguntas,
    chunksTotales,
    chunksUsados,
    caracteresUsados,
    modo,
  });
}

export async function POST(request: Request) {
  try {
    if (!validarOrigen(request)) {
      return Response.json({ error: "No autorizado." }, { status: 403 });
    }

    if (!process.env.GEMINI_API_KEY) {
      return Response.json(
        {
          error:
            "No se ha encontrado GEMINI_API_KEY en las variables de entorno. Revisa Vercel o .env.local y reinicia el servidor.",
        },
        { status: 500 }
      );
    }

    const body = await request.json();

    const modo: ModoCreacion = body.modo === "tema" ? "tema" : "pdf";

    const tipoPregunta: TipoPregunta = [
      "test",
      "verdadero_falso",
      "mixto",
      "desarrollo",
    ].includes(body.tipoPregunta)
      ? body.tipoPregunta
      : "test";

    const cantidadPreguntas = cantidadPermitidaEnUI(
      tipoPregunta,
      Number(body.cantidadPreguntas)
    );

    const contexto = await obtenerContextoDispositivo();

    const validacionCantidad = validarCantidadPreguntas(
      cantidadPreguntas,
      tipoPregunta,
      contexto.plan
    );

    if (!validacionCantidad.permitido) {
      return Response.json(
        {
          error: validacionCantidad.mensaje,
          codigo: validacionCantidad.codigo,
          limite: validacionCantidad.limite,
          plan: contexto.plan,
        },
        { status: 402 }
      );
    }

    let textoUsado = "";
    let tema = "";
    let instruccionesTema = "";
    let nivel: NivelTema = "medio";

    let chunksTotales = 1;
    let chunksUsados = 1;
    let caracteresUsados = 0;

    if (modo === "pdf") {
      const texto = typeof body.texto === "string" ? body.texto : "";
      const textoLimpio = limpiarTexto(texto);

      if (textoLimpio.length < 500) {
        return Response.json(
          {
            error:
              "El texto extraído del PDF es demasiado corto para generar un simulacro.",
          },
          { status: 400 }
        );
      }

      const chunks = crearChunks(textoLimpio);
      textoUsado = chunks.join("\n\n--- CAMBIO DE FRAGMENTO ---\n\n");

      chunksTotales = chunks.length;
      chunksUsados = chunks.length;
      caracteresUsados = textoUsado.length;
    }

    if (modo === "tema") {
      tema = typeof body.tema === "string" ? body.tema.trim() : "";

      instruccionesTema =
        typeof body.instruccionesTema === "string"
          ? body.instruccionesTema.trim()
          : "";

      nivel = ["basico", "medio", "avanzado"].includes(body.nivel)
        ? body.nivel
        : "medio";

      if (tema.length < 3) {
        return Response.json(
          {
            error: "Escribe un tema válido para generar el examen.",
          },
          { status: 400 }
        );
      }

      caracteresUsados = tema.length + instruccionesTema.length;
    }

    // El intento se reserva ANTES de llamar a Gemini (atómico en Redis), así que
    // varias peticiones simultáneas no pueden saltarse el límite.
    const ip = obtenerIpCliente(request);

    const rateLimit = await reservarIntentoExamen(
      contexto.deviceId,
      ip,
      contexto.plan
    );

    if (!rateLimit.permitido) {
      return Response.json(
        {
          error: rateLimit.mensaje,
          codigo: rateLimit.codigo,
          usados: rateLimit.usados,
          limite: rateLimit.limite,
          restantes: rateLimit.restantes,
          segundosHastaReset: rateLimit.segundosHastaReset,
          plan: contexto.plan,
        },
        { status: 429 }
      );
    }

    let resultadoValidado: Awaited<ReturnType<typeof generarResultadoFinal>>;

    try {
      resultadoValidado = await generarResultadoFinal({
        modo,
        textoUsado,
        tema,
        nivel,
        instruccionesTema,
        cantidadPreguntas,
        tipoPregunta,
        chunksTotales,
        chunksUsados,
        caracteresUsados,
      });
    } catch (error) {
      // Si la generación falla, no cuenta como intento.
      await devolverIntentoExamen(contexto.deviceId, ip, contexto.plan).catch(
        (errorDevolucion) =>
          console.error("Error devolviendo intento:", errorDevolucion)
      );
      throw error;
    }

    return Response.json({
      ...resultadoValidado,
      rateLimit: {
        plan: contexto.plan,
        usados: rateLimit.usados,
        limite: rateLimit.limite,
        restantes: rateLimit.restantes,
        segundosHastaReset: rateLimit.segundosHastaReset,
      },
    });
  } catch (error) {
    console.error(error);

    return Response.json(
      {
        error:
          error instanceof Error
            ? error.message
            : "Error desconocido generando el simulacro.",
      },
      { status: 500 }
    );
  }
}