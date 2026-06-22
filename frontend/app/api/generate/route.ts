type Pregunta = {
  pregunta: string;
  opciones: string[];
  respuesta: string;
};

function limpiarTexto(texto: string) {
  return texto
    .replace(/--\s*\d+\s*of\s*\d+\s*--/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

function obtenerFrases(texto: string) {
  return texto
    .split(/[.!?]/)
    .map((frase) => frase.trim())
    .filter((frase) => frase.length > 80 && frase.length < 260);
}

function obtenerPalabrasClave(texto: string) {
  const palabrasProhibidas = new Set([
    "para",
    "como",
    "este",
    "esta",
    "estos",
    "estas",
    "desde",
    "donde",
    "cuando",
    "porque",
    "sobre",
    "entre",
    "también",
    "puede",
    "pueden",
    "ser",
    "son",
    "una",
    "uno",
    "unos",
    "unas",
    "los",
    "las",
    "del",
    "con",
    "por",
    "que",
    "se",
    "en",
    "la",
    "el",
    "de",
    "y",
    "o",
    "un",
  ]);

  const palabras = texto
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s]/gu, "")
    .split(/\s+/)
    .filter(
      (palabra) => palabra.length > 4 && !palabrasProhibidas.has(palabra)
    );

  const conteo = new Map<string, number>();

  for (const palabra of palabras) {
    conteo.set(palabra, (conteo.get(palabra) || 0) + 1);
  }

  return Array.from(conteo.entries())
    .sort((a, b) => b[1] - a[1])
    .slice(0, 12)
    .map(([palabra]) => palabra);
}

function mezclarArray<T>(array: T[]): T[] {
  const copia = [...array];

  for (let i = copia.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copia[i], copia[j]] = [copia[j], copia[i]];
  }

  return copia;
}

function generarResumen(frases: string[], palabrasClave: string[]) {
  const puntos = frases.slice(0, 7);

  return `
Resumen generado automáticamente:

El documento parece tratar principalmente sobre: ${palabrasClave
    .slice(0, 6)
    .join(", ")}.

Puntos principales:

${puntos.map((frase, index) => `${index + 1}. ${frase}.`).join("\n")}

Nota: este resumen está generado con una versión local sin IA de pago. Más adelante se sustituirá por OpenAI/Gemini para obtener resultados más precisos.
`;
}

function generarPreguntas(
  frases: string[],
  palabrasClave: string[],
  cantidad: number
): Pregunta[] {
  const preguntas: Pregunta[] = [];

  for (let i = 0; i < cantidad; i++) {
    const frase = frases[i % frases.length];
    const keyword =
      palabrasClave[i % palabrasClave.length] || "concepto principal";

    const respuestaCorrecta = frase.slice(0, 150);

    const opciones = mezclarArray([
      respuestaCorrecta,
      "Es un concepto que no aparece relacionado con el contenido del documento",
      "Se utiliza únicamente para diseño gráfico y edición multimedia",
      "Hace referencia exclusivamente a redes sociales y marketing digital",
    ]);

    preguntas.push({
      pregunta: `Según el documento, ¿qué afirmación relacionada con "${keyword}" es correcta?`,
      opciones,
      respuesta: respuestaCorrecta,
    });
  }

  return preguntas;
}

export async function POST(request: Request) {
  try {
    const body = await request.json();

    const texto = body.texto;
    const cantidadPreguntas = Number(body.cantidadPreguntas) || 10;

    const cantidadValida = [10, 20, 25, 30, 50].includes(cantidadPreguntas)
      ? cantidadPreguntas
      : 10;

    if (!texto || typeof texto !== "string") {
      return Response.json(
        { error: "No se ha recibido texto" },
        { status: 400 }
      );
    }

    const textoLimpio = limpiarTexto(texto);
    const frases = obtenerFrases(textoLimpio);
    const palabrasClave = obtenerPalabrasClave(textoLimpio);

    if (frases.length < 3) {
      return Response.json(
        { error: "No hay suficiente texto útil para generar contenido." },
        { status: 400 }
      );
    }

    return Response.json({
      resumen: generarResumen(frases, palabrasClave),
      preguntas: generarPreguntas(frases, palabrasClave, cantidadValida),
      palabrasClave,
    });
  } catch (error) {
    console.error(error);

    return Response.json(
      { error: "Error generando contenido" },
      { status: 500 }
    );
  }
}