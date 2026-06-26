import { GoogleGenAI } from "@google/genai";

export const runtime = "nodejs";

type PreguntaDesarrolloParaCorregir = {
  indice: number;
  pregunta: string;
  respuestaIdeal: string;
  explicacion: string;
  puntosClave: string[];
  criteriosCorreccion: string[];
  respuestaUsuario: string;
};

type CorreccionDesarrollo = {
  indice: number;
  nota: number;
  feedback: string;
  puntosAcertados: string[];
  puntosFaltantes: string[];
  respuestaIdeal: string;
};

type RespuestaCorreccion = {
  correcciones: CorreccionDesarrollo[];
};

const ai = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
});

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

function validarCorreccion(correccion: CorreccionDesarrollo) {
  if (typeof correccion.indice !== "number") return false;
  if (typeof correccion.nota !== "number") return false;
  if (correccion.nota < 0 || correccion.nota > 10) return false;

  if (!correccion.feedback || typeof correccion.feedback !== "string") {
    return false;
  }

  if (!Array.isArray(correccion.puntosAcertados)) {
    correccion.puntosAcertados = [];
  }

  if (!Array.isArray(correccion.puntosFaltantes)) {
    correccion.puntosFaltantes = [];
  }

  if (
    !correccion.respuestaIdeal ||
    typeof correccion.respuestaIdeal !== "string"
  ) {
    return false;
  }

  correccion.nota = Number(correccion.nota.toFixed(1));

  return true;
}

function crearPrompt(preguntas: PreguntaDesarrolloParaCorregir[]) {
  return `
Eres un profesor universitario corrigiendo respuestas de desarrollo.

Devuelve SOLO JSON válido.
No uses markdown.
No añadas texto antes ni después del JSON.
El idioma debe ser español.

Tarea:
- Corrige cada respuesta del estudiante.
- Pon una nota de 0 a 10.
- Sé justo: no exijas palabras exactas si el concepto está bien explicado.
- Si la respuesta está vacía, nota 0.
- Si la respuesta es vaga, nota baja.
- Si está bien pero faltan detalles, nota media o alta según el caso.
- Da feedback claro y útil.
- Indica puntos acertados y puntos faltantes.
- Usa la respuesta ideal y los puntos clave como referencia.

Formato obligatorio:
{
  "correcciones": [
    {
      "indice": 0,
      "nota": 7.5,
      "feedback": "Feedback breve y útil.",
      "puntosAcertados": ["Punto acertado 1", "Punto acertado 2"],
      "puntosFaltantes": ["Punto faltante 1", "Punto faltante 2"],
      "respuestaIdeal": "Respuesta ideal clara y completa."
    }
  ]
}

Preguntas a corregir:
${JSON.stringify(preguntas, null, 2)}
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
  "correcciones": [...]
}
- Arregla comillas, comas, corchetes y llaves.
- No inventes correcciones nuevas.

Contenido a reparar:
${textoRoto.slice(0, 30000)}
`;
}

async function llamarGemini(prompt: string, temperature = 0.2) {
  const modelos = ["gemini-3.5-flash", "gemini-3.1-flash-lite", "gemini-2.5-flash-lite", "gemini-2.5-flash"];

  let ultimoError = "";

  for (const modelo of modelos) {
    try {
      const response = await ai.models.generateContent({
        model: modelo,
        contents: prompt,
        config: {
          temperature,
          maxOutputTokens: 10000,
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
      "Gemini no ha devuelto contenido corrigiendo las respuestas."
  );
}

async function parsearCorreccionGemini(textoRespuesta: string) {
  try {
    const jsonTexto = extraerJson(textoRespuesta);
    return JSON.parse(jsonTexto) as RespuestaCorreccion;
  } catch (error) {
    console.error("JSON DE CORRECCIÓN MAL FORMADO. INTENTANDO REPARAR:", error);

    const promptReparacion = crearPromptRepararJson(textoRespuesta);
    const textoReparado = await llamarGemini(promptReparacion, 0.1);
    const jsonReparado = extraerJson(textoReparado);

    return JSON.parse(jsonReparado) as RespuestaCorreccion;
  }
}

export async function POST(request: Request) {
  try {
    const origin = request.headers.get("origin") ?? "";
    const allowed = ["https://studiflow-ai.vercel.app", "http://localhost:3000"];

    if (!allowed.includes(origin)) {
      return Response.json({ error: "No autorizado." }, { status: 403 });
    }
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
    const preguntas = body.preguntas as PreguntaDesarrolloParaCorregir[];

    if (!Array.isArray(preguntas) || preguntas.length === 0) {
      return Response.json(
        { error: "No se han recibido preguntas de desarrollo para corregir." },
        { status: 400 }
      );
    }

    if (preguntas.length > 10) {
      return Response.json(
        { error: "No se pueden corregir más de 10 preguntas de desarrollo." },
        { status: 400 }
      );
    }

    const preguntasValidas = preguntas.filter((pregunta) => {
      return (
        typeof pregunta.indice === "number" &&
        typeof pregunta.pregunta === "string" &&
        typeof pregunta.respuestaIdeal === "string" &&
        typeof pregunta.respuestaUsuario === "string"
      );
    });

    if (preguntasValidas.length === 0) {
      return Response.json(
        { error: "Las preguntas recibidas no tienen un formato válido." },
        { status: 400 }
      );
    }

    const prompt = crearPrompt(preguntasValidas);
    const textoRespuesta = await llamarGemini(prompt);
    const data = await parsearCorreccionGemini(textoRespuesta);

    if (!Array.isArray(data.correcciones)) {
      throw new Error("Gemini no ha devuelto correcciones válidas.");
    }

    const correccionesValidas = data.correcciones.filter(validarCorreccion);

    if (correccionesValidas.length === 0) {
      throw new Error("Gemini no ha generado ninguna corrección válida.");
    }

    return Response.json({
      correcciones: correccionesValidas,
    });
  } catch (error) {
    console.error("ERROR CORRIGIENDO DESARROLLO:", error);

    return Response.json(
      {
        error:
          error instanceof Error
            ? error.message
            : "Error desconocido corrigiendo respuestas de desarrollo.",
      },
      { status: 500 }
    );
  }
}