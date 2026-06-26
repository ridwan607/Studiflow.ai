import { GoogleGenAI } from "@google/genai";
import { obtenerContextoDispositivo } from "@/lib/device-id";
import {
  tieneExamenEnVentanaActual,
  validarCantidadPreguntas,
} from "@/lib/rate-limit";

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

function normalizarTexto(valor: unknown) {
  if (typeof valor !== "string") return "";
  return valor.trim();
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

  correccion.feedback = correccion.feedback.trim();
  correccion.respuestaIdeal = correccion.respuestaIdeal.trim();

  correccion.puntosAcertados = correccion.puntosAcertados
    .map(normalizarTexto)
    .filter(Boolean);

  correccion.puntosFaltantes = correccion.puntosFaltantes
    .map(normalizarTexto)
    .filter(Boolean);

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
- La respuesta ideal devuelta debe ser clara y completa.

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

      if (response.text?.trim()) {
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

function validarPreguntaRecibida(pregunta: PreguntaDesarrolloParaCorregir) {
  return (
    typeof pregunta.indice === "number" &&
    typeof pregunta.pregunta === "string" &&
    pregunta.pregunta.trim().length > 0 &&
    typeof pregunta.respuestaIdeal === "string" &&
    pregunta.respuestaIdeal.trim().length > 0 &&
    typeof pregunta.respuestaUsuario === "string"
  );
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

    const preguntasValidas = preguntas.filter(validarPreguntaRecibida);

    if (preguntasValidas.length === 0) {
      return Response.json(
        { error: "Las preguntas recibidas no tienen un formato válido." },
        { status: 400 }
      );
    }

    const contexto = await obtenerContextoDispositivo();

    const validacionCantidad = validarCantidadPreguntas(
      preguntasValidas.length,
      "desarrollo",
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

    const puedeCorregir = await tieneExamenEnVentanaActual(
      contexto.deviceId,
      contexto.plan
    );

    if (!puedeCorregir) {
      return Response.json(
        {
          error:
            "Primero genera un examen antes de corregir respuestas redactadas.",
        },
        { status: 403 }
      );
    }

    const preguntasPreparadas = preguntasValidas.map((pregunta) => ({
      indice: pregunta.indice,
      pregunta: pregunta.pregunta.trim(),
      respuestaIdeal: pregunta.respuestaIdeal.trim(),
      explicacion:
        typeof pregunta.explicacion === "string"
          ? pregunta.explicacion.trim()
          : "",
      puntosClave: Array.isArray(pregunta.puntosClave)
        ? pregunta.puntosClave.map(normalizarTexto).filter(Boolean)
        : [],
      criteriosCorreccion: Array.isArray(pregunta.criteriosCorreccion)
        ? pregunta.criteriosCorreccion.map(normalizarTexto).filter(Boolean)
        : [],
      respuestaUsuario: pregunta.respuestaUsuario.trim(),
    }));

    const prompt = crearPrompt(preguntasPreparadas);
    const textoRespuesta = await llamarGemini(prompt);
    const data = await parsearCorreccionGemini(textoRespuesta);

    if (!Array.isArray(data.correcciones)) {
      throw new Error("Gemini no ha devuelto correcciones válidas.");
    }

    const indicesPermitidos = new Set(
      preguntasPreparadas.map((pregunta) => pregunta.indice)
    );

    const correccionesValidas = data.correcciones
      .filter((correccion) => indicesPermitidos.has(correccion.indice))
      .filter(validarCorreccion);

    if (correccionesValidas.length === 0) {
      throw new Error("Gemini no ha generado ninguna corrección válida.");
    }

    return Response.json({
      correcciones: correccionesValidas,
      rateLimit: {
        plan: contexto.plan,
      },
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