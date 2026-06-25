import { GoogleGenAI } from "@google/genai";

export const runtime = "nodejs";

type TipoPregunta = "test" | "verdadero_falso" | "mixto" | "desarrollo";

type Pregunta = {
  tipo: "test" | "verdadero_falso" | "desarrollo";
  pregunta: string;
  opciones: string[];
  respuesta: string;
  explicacion: string;
  puntosClave?: string[];
  criteriosCorreccion?: string[];
};

type RespuestaGemini = {
  resumen: string;
  preguntas: Pregunta[];
  palabrasClave: string[];
};

const MAX_TEXT_LENGTH = 120000;
const CHUNK_SIZE = 12000;
const CHUNK_OVERLAP = 600;
const MAX_OUTPUT_TOKENS = 12000;

const ai = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
});

function limpiarTexto(texto: string) {
  return texto
    .replace(/--\s*\d+\s*of\s*\d+\s*--/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

function normalizar(texto: string) {
  return texto
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s]/gu, "")
    .replace(/\s+/g, " ")
    .trim();
}

function extraerJson(texto: string) {
  const limpio = texto
    .replace(/```json/g, "")
    .replace(/```/g, "")
    .trim();

  const inicio = limpio.indexOf("{");
  const fin = limpio.lastIndexOf("}");

  if (inicio === -1 || fin === -1) {
    throw new Error("Gemini no ha devuelto un JSON válido.");
  }

  return limpio.slice(inicio, fin + 1);
}

function validarPregunta(pregunta: Pregunta) {
  if (!pregunta.pregunta || typeof pregunta.pregunta !== "string") return false;
  if (!pregunta.respuesta || typeof pregunta.respuesta !== "string") return false;
  if (!pregunta.explicacion || typeof pregunta.explicacion !== "string") return false;

  if (
    pregunta.tipo !== "test" &&
    pregunta.tipo !== "verdadero_falso" &&
    pregunta.tipo !== "desarrollo"
  ) {
    return false;
  }

  if (!Array.isArray(pregunta.opciones)) {
    pregunta.opciones = [];
  }

  if (pregunta.tipo === "test") {
    if (pregunta.opciones.length !== 4) return false;
    if (!pregunta.opciones.includes(pregunta.respuesta)) return false;
  }

  if (pregunta.tipo === "verdadero_falso") {
    const opcionesValidas =
      pregunta.opciones.length === 2 &&
      pregunta.opciones.includes("Verdadero") &&
      pregunta.opciones.includes("Falso");

    if (!opcionesValidas) return false;
    if (!pregunta.opciones.includes(pregunta.respuesta)) return false;
  }

  if (pregunta.tipo === "desarrollo") {
    pregunta.opciones = [];

    if (!Array.isArray(pregunta.puntosClave)) {
      pregunta.puntosClave = [];
    }

    if (!Array.isArray(pregunta.criteriosCorreccion)) {
      pregunta.criteriosCorreccion = [];
    }
  }

  return true;
}

function validarRespuestaGemini(data: RespuestaGemini) {
  if (!data.resumen || typeof data.resumen !== "string") {
    throw new Error("La respuesta de Gemini no contiene un resumen válido.");
  }

  if (!Array.isArray(data.preguntas)) {
    throw new Error("La respuesta de Gemini no contiene preguntas válidas.");
  }

  if (!Array.isArray(data.palabrasClave)) {
    data.palabrasClave = [];
  }

  const preguntasValidas = data.preguntas.filter(validarPregunta);

  if (preguntasValidas.length === 0) {
    throw new Error("Gemini no ha generado preguntas válidas.");
  }

  return {
    resumen: data.resumen,
    preguntas: preguntasValidas,
    palabrasClave: data.palabrasClave,
  };
}

function dividirEnChunks(texto: string) {
  const chunks: string[] = [];
  let inicio = 0;

  while (inicio < texto.length) {
    const fin = Math.min(inicio + CHUNK_SIZE, texto.length);
    const chunk = texto.slice(inicio, fin).trim();

    if (chunk.length > 800) {
      chunks.push(chunk);
    }

    if (fin >= texto.length) break;

    inicio = Math.max(fin - CHUNK_OVERLAP, inicio + 1);
  }

  return chunks;
}

function calcularMaxChunks(cantidadPreguntas: number, tipoPregunta: TipoPregunta) {
  if (tipoPregunta === "desarrollo") {
    if (cantidadPreguntas <= 3) return 2;
    if (cantidadPreguntas <= 5) return 3;
    return 4;
  }

  if (cantidadPreguntas <= 10) return 4;
  if (cantidadPreguntas <= 20) return 5;
  if (cantidadPreguntas <= 30) return 6;

  return 8;
}

function seleccionarChunksRepartidos(
  chunks: string[],
  cantidadPreguntas: number,
  tipoPregunta: TipoPregunta
) {
  const maxChunks = calcularMaxChunks(cantidadPreguntas, tipoPregunta);

  if (chunks.length <= maxChunks) {
    return chunks.map((contenido, index) => ({
      contenido,
      indiceOriginal: index,
    }));
  }

  const seleccionados: { contenido: string; indiceOriginal: number }[] = [];
  const indicesUsados = new Set<number>();

  for (let i = 0; i < maxChunks; i++) {
    const indice = Math.round((i * (chunks.length - 1)) / (maxChunks - 1));

    if (!indicesUsados.has(indice)) {
      indicesUsados.add(indice);
      seleccionados.push({
        contenido: chunks[indice],
        indiceOriginal: indice,
      });
    }
  }

  return seleccionados;
}

function distribuirPreguntas(cantidadPreguntas: number, numeroChunks: number) {
  const distribucion = Array(numeroChunks).fill(
    Math.floor(cantidadPreguntas / numeroChunks)
  ) as number[];

  let restantes = cantidadPreguntas % numeroChunks;

  for (let i = 0; i < distribucion.length && restantes > 0; i++) {
    distribucion[i] += 1;
    restantes -= 1;
  }

  return distribucion.map((cantidad) => Math.max(cantidad, 1));
}

function eliminarPreguntasDuplicadas(preguntas: Pregunta[]) {
  const vistas = new Set<string>();
  const resultado: Pregunta[] = [];

  for (const pregunta of preguntas) {
    const clave = normalizar(pregunta.pregunta);

    if (vistas.has(clave)) continue;

    vistas.add(clave);
    resultado.push(pregunta);
  }

  return resultado;
}

function combinarResumenes(resumenes: string[], chunksUsados: number) {
  const resumenesLimpios = resumenes
    .map((resumen) => resumen.replace(/\s+/g, " ").trim())
    .filter(Boolean);

  const resumenBase = resumenesLimpios.slice(0, 5).join("\n\n");

  if (!resumenBase) return "Resumen no disponible.";

  if (chunksUsados <= 1) return resumenBase;

  return `Resumen generado a partir de ${chunksUsados} bloques repartidos por el documento:\n\n${resumenBase}`;
}

function crearPromptChunk(params: {
  textoChunk: string;
  cantidadPreguntas: number;
  tipoPregunta: TipoPregunta;
  variacion: number;
  numeroParte: number;
  totalPartes: number;
}) {
  const {
    textoChunk,
    cantidadPreguntas,
    tipoPregunta,
    variacion,
    numeroParte,
    totalPartes,
  } = params;

  return `
Eres un profesor universitario experto en crear simulacros de examen a partir de apuntes.

Devuelve SOLO JSON válido.
No uses markdown.
No añadas texto antes ni después del JSON.
El idioma debe ser español.

Estás trabajando con la parte ${numeroParte} de ${totalPartes} del documento.

Tipo solicitado: ${tipoPregunta}
Número de preguntas para esta parte: ${cantidadPreguntas}
Variación: ${variacion}

Reglas generales:
- Basa todo exclusivamente en el texto recibido.
- No inventes datos.
- No preguntes por páginas, autores, pies de página, títulos decorativos o URLs.
- Prioriza conceptos importantes de examen.
- Evita preguntas triviales.
- No repitas preguntas.
- Las explicaciones deben ser claras, docentes y breves.

Reglas para test:
- tipo: "test"
- opciones: exactamente 4 opciones.
- respuesta: debe coincidir exactamente con una opción.
- Solo una opción correcta.

Reglas para verdadero/falso:
- tipo: "verdadero_falso"
- opciones: ["Verdadero", "Falso"]
- respuesta: "Verdadero" o "Falso".

Reglas para desarrollo:
- tipo: "desarrollo"
- opciones: []
- La pregunta debe pedir explicar, comparar, justificar, describir un proceso o aplicar un concepto.
- No hagas preguntas que se respondan con una palabra.
- No hagas preguntas demasiado abiertas como "habla sobre el tema".
- respuesta: respuesta ideal redactada.
- explicacion: qué se esperaba que explicara el estudiante.
- puntosClave: entre 3 y 6 puntos clave.
- criteriosCorreccion: entre 3 y 6 criterios de corrección.
- Las respuestas ideales deben ser claras, pero no excesivamente largas.

Reglas específicas según el tipo solicitado:
- Si el tipo solicitado es "test", genera SOLO preguntas tipo test.
- Si el tipo solicitado es "verdadero_falso", genera SOLO preguntas de verdadero/falso.
- Si el tipo solicitado es "desarrollo", genera SOLO preguntas de desarrollo.
- Si el tipo solicitado es "mixto", mezcla preguntas tipo test, verdadero/falso y desarrollo.
- En modo mixto, aproximadamente un 20% de preguntas deben ser de desarrollo.
- En modo mixto, no generes más de 10 preguntas de desarrollo en total.
- En modo mixto, no agrupes todas las preguntas de un tipo juntas: mézclalas.

Formato obligatorio:
{
  "resumen": "Resumen claro de esta parte.",
  "palabrasClave": ["concepto1", "concepto2", "concepto3"],
  "preguntas": [
    {
      "tipo": "test",
      "pregunta": "Texto de la pregunta",
      "opciones": ["Opción A", "Opción B", "Opción C", "Opción D"],
      "respuesta": "Opción correcta exacta",
      "explicacion": "Explicación breve.",
      "puntosClave": [],
      "criteriosCorreccion": []
    },
    {
      "tipo": "verdadero_falso",
      "pregunta": "Texto de la afirmación",
      "opciones": ["Verdadero", "Falso"],
      "respuesta": "Verdadero",
      "explicacion": "Explicación breve.",
      "puntosClave": [],
      "criteriosCorreccion": []
    },
    {
      "tipo": "desarrollo",
      "pregunta": "Pregunta de desarrollo",
      "opciones": [],
      "respuesta": "Respuesta ideal redactada.",
      "explicacion": "Qué se esperaba que explicara el estudiante.",
      "puntosClave": ["Punto clave 1", "Punto clave 2", "Punto clave 3"],
      "criteriosCorreccion": ["Criterio 1", "Criterio 2", "Criterio 3"]
    }
  ]
}

Texto:
${textoChunk}
`;
}

function crearPromptRepararJson(textoRoto: string) {
  return `
Convierte el siguiente contenido en JSON válido.

Reglas:
- Devuelve SOLO JSON válido.
- No uses markdown.
- No añadas explicaciones.
- Mantén la estructura:
{
  "resumen": "...",
  "palabrasClave": ["..."],
  "preguntas": [...]
}
- Arregla comillas, comas, corchetes y llaves.
- No inventes preguntas nuevas.
- Si un campo falta, rellénalo con un valor breve coherente.

Contenido a reparar:
${textoRoto.slice(0, 30000)}
`;
}

async function llamarGemini(prompt: string, temperature = 0.35) {
  const modelos = ["gemini-3.5-flash", "gemini-3.1-flash-lite", "gemini-2.5-flash-lite", "gemini-2.5-flash"];

  let ultimoError = "";

  for (const modelo of modelos) {
    try {
      const response = await ai.models.generateContent({
        model: modelo,
        contents: prompt,
        config: {
          temperature,
          maxOutputTokens: MAX_OUTPUT_TOKENS,
          responseMimeType: "application/json",
        },
      });

      if (response.text) {
        return response.text;
      }
    } catch (error) {
      console.error(`ERROR CON MODELO ${modelo}:`, error);

      ultimoError =
        error instanceof Error
          ? error.message
          : "Error desconocido llamando a Gemini.";
    }
  }

  throw new Error(
    ultimoError ||
      "Gemini no ha devuelto contenido. Prueba de nuevo en unos minutos."
  );
}

async function parsearRespuestaGemini(textoRespuesta: string) {
  try {
    const jsonTexto = extraerJson(textoRespuesta);
    return JSON.parse(jsonTexto) as RespuestaGemini;
  } catch (error) {
    console.error("JSON MAL FORMADO. INTENTANDO REPARAR:", error);

    const promptReparacion = crearPromptRepararJson(textoRespuesta);
    const textoReparado = await llamarGemini(promptReparacion, 0.1);
    const jsonReparado = extraerJson(textoReparado);

    return JSON.parse(jsonReparado) as RespuestaGemini;
  }
}

export async function POST(request: Request) {
  try {
    if (!process.env.GEMINI_API_KEY) {
      return Response.json(
        {
          error:
            "No se ha encontrado GEMINI_API_KEY en .env.local. Revisa el archivo y reinicia el servidor.",
        },
        { status: 500 }
      );
    }

    const body = await request.json();

    const texto = body.texto;
    const cantidadPreguntas = Number(body.cantidadPreguntas) || 10;
    const tipoPreguntaBody = body.tipoPregunta;
    const variacion =
      typeof body.variacion === "number" ? body.variacion : Date.now();

    const tipoPregunta: TipoPregunta =
      tipoPreguntaBody === "verdadero_falso" ||
      tipoPreguntaBody === "mixto" ||
      tipoPreguntaBody === "test" ||
      tipoPreguntaBody === "desarrollo"
        ? tipoPreguntaBody
        : "test";

    const cantidadesValidas =
      tipoPregunta === "desarrollo" ? [3, 5, 10] : [10, 20, 25, 30, 50];

    const cantidadValida = cantidadesValidas.includes(cantidadPreguntas)
      ? cantidadPreguntas
      : tipoPregunta === "desarrollo"
      ? 3
      : 10;

    if (!texto || typeof texto !== "string") {
      return Response.json(
        { error: "No se ha recibido texto válido." },
        { status: 400 }
      );
    }

    const textoLimpio = limpiarTexto(texto).slice(0, MAX_TEXT_LENGTH);

    if (textoLimpio.length < 500) {
      return Response.json(
        {
          error:
            "El texto extraído del PDF es demasiado corto para generar un simulacro fiable.",
        },
        { status: 400 }
      );
    }

    const chunks = dividirEnChunks(textoLimpio);
    const chunksSeleccionados = seleccionarChunksRepartidos(
      chunks,
      cantidadValida,
      tipoPregunta
    );

    const distribucion = distribuirPreguntas(
      cantidadValida,
      chunksSeleccionados.length
    );

    const todasLasPreguntas: Pregunta[] = [];
    const todosLosResumenes: string[] = [];
    const todasLasPalabrasClave: string[] = [];

    for (let i = 0; i < chunksSeleccionados.length; i++) {
      const chunk = chunksSeleccionados[i];
      const preguntasParaEsteChunk = distribucion[i];

      const prompt = crearPromptChunk({
        textoChunk: chunk.contenido,
        cantidadPreguntas: preguntasParaEsteChunk,
        tipoPregunta,
        variacion: variacion + i,
        numeroParte: chunk.indiceOriginal + 1,
        totalPartes: chunks.length,
      });

      const textoRespuesta = await llamarGemini(prompt);
      const data = await parsearRespuestaGemini(textoRespuesta);
      const respuestaValidada = validarRespuestaGemini(data);

      todosLosResumenes.push(respuestaValidada.resumen);
      todasLasPreguntas.push(...respuestaValidada.preguntas);
      todasLasPalabrasClave.push(...respuestaValidada.palabrasClave);
    }

    const preguntasSinDuplicar = eliminarPreguntasDuplicadas(todasLasPreguntas);
    const preguntasFinales = preguntasSinDuplicar.slice(0, cantidadValida);

    const palabrasClaveFinales = Array.from(
      new Set(
        todasLasPalabrasClave
          .map((palabra) => palabra.trim())
          .filter((palabra) => palabra.length > 0)
      )
    ).slice(0, 12);

    const resumenFinal = combinarResumenes(
      todosLosResumenes,
      chunksSeleccionados.length
    );

    return Response.json({
      resumen: resumenFinal,
      preguntas: preguntasFinales,
      palabrasClave: palabrasClaveFinales,
      aviso:
        chunks.length > 1
          ? `Documento largo procesado en ${chunksSeleccionados.length} bloques repartidos por el temario.`
          : preguntasFinales.length < cantidadValida
          ? `Gemini ha generado ${preguntasFinales.length} preguntas válidas.`
          : null,
      chunksTotales: chunks.length,
      chunksUsados: chunksSeleccionados.length,
      caracteresUsados: textoLimpio.length,
    });
  } catch (error) {
    console.error("ERROR GENERANDO CON GEMINI:", error);

    return Response.json(
      {
        error:
          error instanceof Error
            ? error.message
            : "Error desconocido generando contenido con Gemini.",
      },
      { status: 500 }
    );
  }
}