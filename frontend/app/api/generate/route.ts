type TipoPregunta = "test" | "verdadero_falso" | "mixto";

type Pregunta = {
  tipo: Exclude<TipoPregunta, "mixto">;
  pregunta: string;
  opciones: string[];
  respuesta: string;
  explicacion: string;
};

const MAX_TEXT_LENGTH = 20000;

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
`;
}

function generarPreguntaTest(frase: string, keyword: string): Pregunta {
  const respuestaCorrecta = frase.slice(0, 150);

  const opciones = mezclarArray([
    respuestaCorrecta,
    "Es un concepto que no aparece relacionado con el contenido del documento",
    "Se utiliza únicamente para diseño gráfico y edición multimedia",
    "Hace referencia exclusivamente a redes sociales y marketing digital",
  ]);

  return {
    tipo: "test",
    pregunta: `Según el documento, ¿qué afirmación relacionada con "${keyword}" es correcta?`,
    opciones,
    respuesta: respuestaCorrecta,
    explicacion:
      "Esta pregunta se basa en una frase extraída del documento. La respuesta correcta es la opción que recoge la afirmación más relacionada con el contenido original.",
  };
}

function generarPreguntaVerdaderoFalso(
  frase: string,
  keyword: string,
  index: number
): Pregunta {
  const esVerdadera = index % 2 === 0;

  if (esVerdadera) {
    return {
      tipo: "verdadero_falso",
      pregunta: `Verdadero o falso: ${frase.slice(0, 180)}.`,
      opciones: ["Verdadero", "Falso"],
      respuesta: "Verdadero",
      explicacion:
        "La afirmación se ha construido a partir de una frase del documento, por eso se considera verdadera.",
    };
  }

  return {
    tipo: "verdadero_falso",
    pregunta: `Verdadero o falso: El concepto "${keyword}" no está relacionado con el contenido principal del documento.`,
    opciones: ["Verdadero", "Falso"],
    respuesta: "Falso",
    explicacion:
      "La afirmación es falsa porque el concepto aparece entre los elementos relevantes detectados en el documento.",
  };
}

function generarPreguntas(
  frases: string[],
  palabrasClave: string[],
  cantidad: number,
  tipoPregunta: TipoPregunta
): Pregunta[] {
  const preguntas: Pregunta[] = [];

  for (let i = 0; i < cantidad; i++) {
    const frase = frases[i % frases.length];
    const keyword =
      palabrasClave[i % palabrasClave.length] || "concepto principal";

    if (tipoPregunta === "test") {
      preguntas.push(generarPreguntaTest(frase, keyword));
      continue;
    }

    if (tipoPregunta === "verdadero_falso") {
      preguntas.push(generarPreguntaVerdaderoFalso(frase, keyword, i));
      continue;
    }

    if (tipoPregunta === "mixto") {
      if (i % 2 === 0) {
        preguntas.push(generarPreguntaTest(frase, keyword));
      } else {
        preguntas.push(generarPreguntaVerdaderoFalso(frase, keyword, i));
      }
    }
  }

  return preguntas;
}

export async function POST(request: Request) {
  try {
    const body = await request.json();

    const texto = body.texto;
    const cantidadPreguntas = Number(body.cantidadPreguntas) || 10;
    const tipoPreguntaBody = body.tipoPregunta;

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
      preguntas: generarPreguntas(
        frases,
        palabrasClave,
        cantidadValida,
        tipoPregunta
      ),
      palabrasClave,
    });
  } catch (error) {
    console.error(error);

    return Response.json(
      { error: "Error generando contenido." },
      { status: 500 }
    );
  }
}