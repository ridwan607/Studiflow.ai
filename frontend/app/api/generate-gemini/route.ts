import { obtenerOCrearDeviceId } from "@/lib/device-id";
import {
  consumirIntentoExamen,
  validarCantidadPreguntas,
  LIMITE_EXAMENES_VENTANA,
} from "@/lib/rate-limit";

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
  const frases = texto
    .split(/(?<=[.!?])\s+/)
    .map((frase) =>
      frase
        .replace(/\s+/g, " ")
        .replace(/^[\d\s\-–—.)]+/, "")
        .trim()
    )
    .filter((frase) => frase.length > 70 && frase.length < 260)
    .filter((frase) => /[a-záéíóúñ]/i.test(frase));

  return Array.from(new Set(frases));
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
    "sus",
    "más",
    "sin",
    "han",
    "hay",
    "muy",
    "todo",
    "todos",
    "cada",
    "esto",
    "esa",
    "ese",
    "esas",
    "esos",
    "así",
    "solo",
    "forma",
    "parte",
    "caso",
    "tipo",
    "través",
    "mediante",
    "tener",
    "tiene",
    "debe",
    "deben",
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
    .slice(0, 20)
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

function recortarOpcion(texto: string) {
  const limpio = texto.replace(/\s+/g, " ").trim();

  if (limpio.length <= 170) {
    return limpio;
  }

  return `${limpio.slice(0, 167).trim()}...`;
}

function normalizarComparacion(texto: string) {
  return texto
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s]/gu, "")
    .replace(/\s+/g, " ")
    .trim();
}

function obtenerFrasesRelacionadas(
  frases: string[],
  keyword: string,
  fraseCorrecta: string
) {
  const keywordNormalizada = keyword.toLowerCase();

  const relacionadas = frases.filter((frase) => {
    const fraseNormalizada = frase.toLowerCase();

    return (
      frase !== fraseCorrecta &&
      fraseNormalizada.includes(keywordNormalizada)
    );
  });

  const restantes = frases.filter((frase) => frase !== fraseCorrecta);

  return [...relacionadas, ...restantes];
}

function generarOpcionesDesdeDocumento(
  frases: string[],
  fraseCorrecta: string,
  keyword: string
) {
  const respuestaCorrecta = recortarOpcion(fraseCorrecta);

  const candidatas = obtenerFrasesRelacionadas(frases, keyword, fraseCorrecta)
    .map(recortarOpcion)
    .filter((opcion) => opcion.length > 40)
    .filter(
      (opcion) =>
        normalizarComparacion(opcion) !==
        normalizarComparacion(respuestaCorrecta)
    );

  const opcionesUnicas = Array.from(new Set(candidatas));
  const distractores = opcionesUnicas.slice(0, 3);

  while (distractores.length < 3) {
    const alternativasReserva = [
      "El documento no presenta esta idea como uno de sus puntos principales.",
      "Esta afirmación no resume correctamente el contenido tratado en el documento.",
      "La afirmación mezcla conceptos, pero no representa la idea central del apartado.",
    ];

    const alternativa = alternativasReserva[distractores.length];

    if (!distractores.includes(alternativa)) {
      distractores.push(alternativa);
    } else {
      break;
    }
  }

  return mezclarArray([respuestaCorrecta, ...distractores]);
}

function generarResumen(frases: string[], palabrasClave: string[]) {
  const puntos = frases.slice(0, 7);

  return `
Resumen generado automáticamente:

El documento parece tratar principalmente sobre: ${palabrasClave
    .slice(0, 8)
    .join(", ")}.

Puntos principales:

${puntos.map((frase, index) => `${index + 1}. ${frase}`).join("\n")}
`;
}

function generarPreguntaTest(
  frases: string[],
  frase: string,
  keyword: string,
  index: number
): Pregunta {
  const respuestaCorrecta = recortarOpcion(frase);
  const opciones = generarOpcionesDesdeDocumento(frases, frase, keyword);

  const plantillas = [
    `Según el documento, ¿cuál de estas afirmaciones está más relacionada con "${keyword}"?`,
    `¿Qué afirmación resume mejor una idea del documento sobre "${keyword}"?`,
    `A partir del contenido del documento, selecciona la afirmación correcta relacionada con "${keyword}".`,
    `¿Cuál de las siguientes opciones aparece mejor apoyada por el documento?`,
    `Según el contenido del documento, ¿qué opción es la más adecuada?`,
    `¿Cuál de estas afirmaciones se corresponde mejor con el documento?`,
  ];

  return {
    tipo: "test",
    pregunta: plantillas[index % plantillas.length],
    opciones,
    respuesta: respuestaCorrecta,
    explicacion:
      "La respuesta correcta se ha extraído directamente de una frase del documento. Las otras opciones pueden parecer relacionadas, pero no son la afirmación concreta usada como base para esta pregunta.",
  };
}

function crearFraseFalsa(frase: string, keyword: string, index: number) {
  const fraseRecortada = recortarOpcion(frase);

  const falsas = [
    `El documento indica que "${keyword}" no tiene relación con el tema principal tratado.`,
    `Según el documento, el concepto "${keyword}" se utiliza únicamente como ejemplo secundario y no afecta al contenido principal.`,
    `El documento afirma que la idea siguiente es incorrecta: ${fraseRecortada}`,
    `El documento sostiene que "${keyword}" no aparece vinculado a ninguna explicación relevante.`,
  ];

  return falsas[index % falsas.length];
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
      pregunta: `Verdadero o falso: ${recortarOpcion(frase)}`,
      opciones: ["Verdadero", "Falso"],
      respuesta: "Verdadero",
      explicacion:
        "La afirmación es verdadera porque procede de una frase detectada dentro del propio documento.",
    };
  }

  return {
    tipo: "verdadero_falso",
    pregunta: `Verdadero o falso: ${crearFraseFalsa(frase, keyword, index)}`,
    opciones: ["Verdadero", "Falso"],
    respuesta: "Falso",
    explicacion:
      "La afirmación es falsa porque contradice o distorsiona la relación del concepto con el contenido del documento.",
  };
}

function ordenarFrasesParaPreguntas(frases: string[], palabrasClave: string[]) {
  const frasesConPuntuacion = frases.map((frase) => {
    const fraseLower = frase.toLowerCase();

    const puntuacion = palabrasClave.reduce((total, palabra) => {
      return fraseLower.includes(palabra.toLowerCase()) ? total + 1 : total;
    }, 0);

    return {
      frase,
      puntuacion,
    };
  });

  return frasesConPuntuacion
    .sort((a, b) => b.puntuacion - a.puntuacion)
    .map((item) => item.frase);
}

function generarPreguntas(
  frases: string[],
  palabrasClave: string[],
  cantidad: number,
  tipoPregunta: TipoPregunta
): Pregunta[] {
  const preguntas: Pregunta[] = [];
  const frasesOrdenadas = ordenarFrasesParaPreguntas(frases, palabrasClave);

  const frasesUsadas = new Set<string>();
  const preguntasUsadas = new Set<string>();

  const normalizar = (texto: string) =>
    texto
      .toLowerCase()
      .replace(/[^\p{L}\p{N}\s]/gu, "")
      .replace(/\s+/g, " ")
      .trim();

  for (let i = 0; i < frasesOrdenadas.length; i++) {
    if (preguntas.length >= cantidad) break;

    const frase = frasesOrdenadas[i];
    const fraseNormalizada = normalizar(frase);

    if (frasesUsadas.has(fraseNormalizada)) {
      continue;
    }

    const keyword =
      palabrasClave[preguntas.length % palabrasClave.length] ||
      "concepto principal";

    let nuevaPregunta: Pregunta;

    if (tipoPregunta === "test") {
      nuevaPregunta = generarPreguntaTest(
        frasesOrdenadas,
        frase,
        keyword,
        preguntas.length
      );
    } else if (tipoPregunta === "verdadero_falso") {
      nuevaPregunta = generarPreguntaVerdaderoFalso(
        frase,
        keyword,
        preguntas.length
      );
    } else {
      if (preguntas.length % 2 === 0) {
        nuevaPregunta = generarPreguntaTest(
          frasesOrdenadas,
          frase,
          keyword,
          preguntas.length
        );
      } else {
        nuevaPregunta = generarPreguntaVerdaderoFalso(
          frase,
          keyword,
          preguntas.length
        );
      }
    }

    const preguntaNormalizada = normalizar(nuevaPregunta.pregunta);

    if (preguntasUsadas.has(preguntaNormalizada)) {
      continue;
    }

    frasesUsadas.add(fraseNormalizada);
    preguntasUsadas.add(preguntaNormalizada);
    preguntas.push(nuevaPregunta);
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

    // ──────────────────────────────────────────────────────────
    // NUEVO 1/2: límite de cantidad de preguntas para plan gratuito.
    //
    // Se comprueba ANTES del rate limiting de exámenes y ANTES de leer
    // el texto/PDF, porque es un rechazo "gratis": no consume ni un
    // examen del cupo de 3 cada 3 días si el usuario simplemente pidió
    // una cantidad que no le corresponde a su plan. Así no penalizamos
    // al usuario por un intento que de todas formas se va a rechazar.
    // ──────────────────────────────────────────────────────────
    const validacionCantidad = validarCantidadPreguntas(
      cantidadValida,
      tipoPregunta
    );

    if (!validacionCantidad.permitido) {
      return Response.json(
        {
          error: `Los planes gratuitos pueden generar hasta ${validacionCantidad.limite} preguntas de este tipo. Hazte Premium para desbloquear más preguntas por examen.`,
        },
        { status: 403 }
      );
    }

    // ──────────────────────────────────────────────────────────
    // NUEVO 2/2: límite de 3 exámenes cada 3 días por dispositivo.
    //
    // Se aplica DESPUÉS de validar la cantidad (para no gastar cupo en
    // peticiones que se iban a rechazar igualmente) y ANTES de procesar
    // el texto, que es la parte más costosa en tiempo de CPU.
    // ──────────────────────────────────────────────────────────
    const { deviceId } = await obtenerOCrearDeviceId();
    const rateLimit = await consumirIntentoExamen(deviceId);

    if (!rateLimit.permitido) {
      const horas = Math.ceil(rateLimit.segundosHastaReset / 3600);
      const dias = Math.ceil(horas / 24);

      const tiempoLegible =
        horas <= 1
          ? "menos de 1 hora"
          : horas < 24
          ? `${horas} horas`
          : `${dias} ${dias === 1 ? "día" : "días"}`;

      return Response.json(
        {
          error: `Has alcanzado el límite de ${LIMITE_EXAMENES_VENTANA} exámenes gratuitos cada 3 días. Podrás generar más en aproximadamente ${tiempoLegible}.`,
        },
        { status: 429 }
      );
    }

    if (!texto || typeof texto !== "string") {
      return Response.json(
        { error: "No se ha recibido texto válido." },
        { status: 400 }
      );
    }

    const textoLimpio = limpiarTexto(texto).slice(0, MAX_TEXT_LENGTH);
    const frases = obtenerFrases(textoLimpio);
    const palabrasClave = obtenerPalabrasClave(textoLimpio);

    if (frases.length < 4) {
      return Response.json(
        {
          error:
            "No hay suficiente texto útil para generar preguntas. Prueba con un PDF más claro o con más contenido seleccionable.",
        },
        { status: 400 }
      );
    }

    const preguntasGeneradas = generarPreguntas(
      frases,
      palabrasClave,
      cantidadValida,
      tipoPregunta
    );

    return Response.json({
      resumen: generarResumen(frases, palabrasClave),
      preguntas: preguntasGeneradas,
      palabrasClave,
      aviso:
        preguntasGeneradas.length < cantidadValida
          ? `Solo se han podido generar ${preguntasGeneradas.length} preguntas distintas sin repetir contenido.`
          : null,
      // NUEVO: info de cupo restante, para que el frontend pueda
      // mostrar "te quedan X de 3 exámenes" sin otra petición.
      rateLimit: {
        restantes: rateLimit.restantes,
        limite: rateLimit.limite,
      },
    });
  } catch (error) {
    console.error(error);

    return Response.json(
      { error: "Error generando contenido." },
      { status: 500 }
    );
  }
}