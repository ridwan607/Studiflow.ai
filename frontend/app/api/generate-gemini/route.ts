import { GoogleGenAI } from "@google/genai";

export const runtime = "nodejs";

type TipoPregunta = "test" | "verdadero_falso" | "mixto";

type Pregunta = {
  tipo: "test" | "verdadero_falso";
  pregunta: string;
  opciones: string[];
  respuesta: string;
  explicacion: string;
};

type RespuestaGemini = {
  resumen: string;
  preguntas: Pregunta[];
  palabrasClave: string[];
};

const MAX_TEXT_LENGTH = 120000;
const CHUNK_SIZE = 12000;
const CHUNK_OVERLAP = 600;
const MAX_OUTPUT_TOKENS = 8000;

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
  if (!pregunta.pregunta || typeof pregunta.pregunta !== "string") {
    return false;
  }

  if (!Array.isArray(pregunta.opciones)) {
    return false;
  }

  if (!pregunta.respuesta || typeof pregunta.respuesta !== "string") {
    return false;
  }

  if (!pregunta.explicacion || typeof pregunta.explicacion !== "string") {
    return false;
  }

  if (pregunta.tipo !== "test" && pregunta.tipo !== "verdadero_falso") {
    return false;
  }

  if (pregunta.tipo === "test" && pregunta.opciones.length !== 4) {
    return false;
  }

  if (pregunta.tipo === "verdadero_falso") {
    const opcionesValidas =
      pregunta.opciones.length === 2 &&
      pregunta.opciones.includes("Verdadero") &&
      pregunta.opciones.includes("Falso");

    if (!opcionesValidas) {
      return false;
    }
  }

  if (!pregunta.opciones.includes(pregunta.respuesta)) {
    return false;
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

    if (fin >= texto.length) {
      break;
    }

    inicio = Math.max(fin - CHUNK_OVERLAP, inicio + 1);
  }

  return chunks;
}

function calcularMaxChunks(cantidadPreguntas: number) {
  if (cantidadPreguntas <= 10) return 4;
  if (cantidadPreguntas <= 20) return 5;
  if (cantidadPreguntas <= 30) return 6;
  return 8;
}

function seleccionarChunksRepartidos(chunks: string[], cantidadPreguntas: number) {
  const maxChunks = calcularMaxChunks(cantidadPreguntas);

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

    if (vistas.has(clave)) {
      continue;
    }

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

  if (!resumenBase) {
    return "Resumen no disponible.";
  }

  if (chunksUsados <= 1) {
    return resumenBase;
  }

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
Eres un profesor universitario experto en crear simulacros de examen a partir de apuntes de clase.

Tu objetivo es generar preguntas útiles para que un estudiante pueda practicar antes de un examen real.

IMPORTANTE:
Estás trabajando solo con una parte del documento completo.

PARTE ACTUAL:
${numeroParte} de ${totalPartes}

Debes basarte EXCLUSIVAMENTE en el contenido de esta parte del documento. No inventes datos, conceptos, ejemplos, definiciones, comandos ni detalles que no aparezcan en esta parte.

TIPO DE SIMULACRO SOLICITADO:
${tipoPregunta}

NÚMERO DE PREGUNTAS PARA ESTA PARTE:
${cantidadPreguntas}

VARIACIÓN DEL SIMULACRO:
${variacion}

Usa esta variación para crear preguntas distintas si se genera otro simulacro sobre el mismo documento.

REGLAS GENERALES:
- Devuelve SOLO JSON válido.
- No uses markdown.
- No añadas texto antes ni después del JSON.
- El idioma debe ser español.
- No repitas preguntas.
- No repitas la misma idea con palabras distintas.
- No hagas preguntas triviales si hay conceptos más importantes disponibles.
- No preguntes por números de página, autores, títulos decorativos, referencias, URLs o texto de pie de página.
- No preguntes por frases sin importancia.
- Prioriza conceptos que podrían aparecer en un examen universitario.
- Prioriza definiciones, diferencias entre conceptos, pasos de configuración, efectos de una acción, restricciones, excepciones, ventajas, riesgos, comandos importantes y consecuencias prácticas.
- Si el texto contiene comandos, parámetros o nombres técnicos importantes, puedes preguntar por ellos.
- Si hay listas importantes, puedes preguntar por los elementos de la lista.
- Si hay excepciones o matices, conviértelos en preguntas.
- Evita preguntas demasiado fáciles cuando puedas hacer una pregunta más útil.
- Evita formular todas las preguntas empezando por "Según el documento".
- Varía la redacción de las preguntas.
- Las preguntas deben sonar como preguntas reales de examen, no como frases generadas automáticamente.

NIVELES DE PREGUNTA:
Mezcla estos tipos cuando sea posible:
1. Memoria: recordar un concepto, comando, parámetro o elemento clave.
2. Comprensión: distinguir entre conceptos parecidos.
3. Aplicación: elegir qué opción sería correcta en una situación práctica.
4. Excepción o matiz: detectar una afirmación falsa, una limitación o una condición especial.

REGLAS PARA PREGUNTAS TIPO TEST:
- Cada pregunta tipo test debe tener exactamente 4 opciones.
- Solo una opción debe ser correcta.
- La respuesta correcta debe coincidir exactamente con una de las opciones.
- Las opciones incorrectas deben ser creíbles y relacionadas con el tema.
- No uses opciones absurdas, de broma o claramente fuera de contexto.
- No uses opciones como "Todas las anteriores" o "Ninguna de las anteriores".
- Las opciones deben tener una longitud parecida cuando sea posible.
- Evita que la opción correcta sea siempre la más larga.
- Evita repetir siempre la misma posición de la respuesta correcta.
- Si preguntas por comandos, parámetros o nombres técnicos, las opciones incorrectas deben parecer alternativas técnicas plausibles.

REGLAS PARA VERDADERO/FALSO:
- Las preguntas de verdadero/falso deben tener exactamente estas opciones: ["Verdadero", "Falso"].
- La respuesta debe ser exactamente "Verdadero" o "Falso".
- No hagas afirmaciones demasiado evidentes.
- Algunas afirmaciones falsas deben ser falsas por un detalle concreto, no por ser absurdas.
- Mezcla afirmaciones verdaderas y falsas.
- Las afirmaciones deben evaluar comprensión, excepciones o consecuencias.

REGLAS PARA SIMULACRO MIXTO:
- Si el tipo solicitado es "mixto", mezcla preguntas tipo test y verdadero/falso.
- Intenta que haya una distribución equilibrada.
- No agrupes todas las preguntas test al principio y todas las verdadero/falso al final.

REGLAS PARA EL RESUMEN:
- El resumen debe explicar las ideas principales de esta parte.
- No debe limitarse a copiar frases.
- Debe servir para repasar.
- Redáctalo como si un profesor explicara el tema a un estudiante.

REGLAS PARA LAS EXPLICACIONES:
- La explicación debe sonar como una explicación de profesor.
- No repitas siempre frases como "El documento dice", "Según el documento" o "La respuesta se extrae del documento".
- Explica por qué la respuesta es correcta.
- Si la pregunta es de verdadero/falso y la respuesta es "Falso", explica cuál es el error concreto de la afirmación.
- Si hay una confusión habitual entre conceptos, aclárala.
- Si hay una excepción, condición o matiz, destácalo.
- La explicación debe ser breve pero útil: entre 1 y 3 frases.
- No inventes información adicional.
- No des una explicación genérica.
- No digas simplemente "porque aparece en el texto".
- Usa un tono claro, docente y directo.

CALIDAD MÍNIMA:
Antes de responder, revisa mentalmente que:
- El JSON es válido.
- Hay exactamente el número de preguntas solicitado, salvo que esta parte no tenga suficiente contenido.
- Las preguntas no están repetidas.
- Cada pregunta tiene respuesta.
- Cada respuesta coincide exactamente con una opción.
- Cada explicación ayuda a entender el concepto.
- No has inventado contenido fuera del texto recibido.

FORMATO EXACTO DEL JSON:
{
  "resumen": "Resumen claro de esta parte, redactado como explicación docente.",
  "palabrasClave": ["concepto1", "concepto2", "concepto3", "concepto4", "concepto5"],
  "preguntas": [
    {
      "tipo": "test",
      "pregunta": "Texto de la pregunta",
      "opciones": ["Opción A", "Opción B", "Opción C", "Opción D"],
      "respuesta": "Opción correcta exacta",
      "explicacion": "Explicación breve, clara y docente."
    },
    {
      "tipo": "verdadero_falso",
      "pregunta": "Texto de la afirmación",
      "opciones": ["Verdadero", "Falso"],
      "respuesta": "Falso",
      "explicacion": "Explicación breve indicando el error concreto o el matiz importante."
    }
  ]
}

TEXTO DE ESTA PARTE:
${textoChunk}
`;
}

async function llamarGemini(prompt: string) {
  const modelos = ["gemini-2.5-flash", "gemini-2.5-flash-lite"];

  let ultimoError = "";

  for (const modelo of modelos) {
    try {
      const response = await ai.models.generateContent({
        model: modelo,
        contents: prompt,
        config: {
          temperature: 0.55,
          maxOutputTokens: MAX_OUTPUT_TOKENS,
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
      tipoPreguntaBody === "test"
        ? tipoPreguntaBody
        : "test";

    const cantidadValida = [10, 20, 25, 30, 50].includes(cantidadPreguntas)
      ? cantidadPreguntas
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
      cantidadValida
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
      const jsonTexto = extraerJson(textoRespuesta);
      const data = JSON.parse(jsonTexto) as RespuestaGemini;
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