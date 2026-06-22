export async function POST(request: Request) {
  try {
    const body = await request.json();

    const texto = body.texto;

    if (!texto || typeof texto !== "string") {
      return Response.json(
        { error: "No se ha recibido texto" },
        { status: 400 }
      );
    }

    const primerasLineas = texto
      .split("\n")
      .filter((linea) => linea.trim().length > 20)
      .slice(0, 5);

    const resumen = `
Este es un resumen de prueba generado a partir del PDF.

El documento trata principalmente sobre:

${primerasLineas.map((linea, index) => `${index + 1}. ${linea}`).join("\n")}

Más adelante sustituiremos esta respuesta por una IA real.
`;

    const preguntas = [
      {
        pregunta: "¿Cuál es el tema principal del documento?",
        opciones: [
          "La seguridad en bases de datos",
          "El diseño de videojuegos",
          "La edición de vídeo",
          "La historia del arte",
        ],
        respuesta: "La seguridad en bases de datos",
      },
      {
        pregunta: "¿Qué tipo de contenido parece contener el PDF?",
        opciones: [
          "Apuntes académicos",
          "Una factura",
          "Una novela",
          "Un contrato laboral",
        ],
        respuesta: "Apuntes académicos",
      },
      {
        pregunta: "¿Para qué podría servir este material?",
        opciones: [
          "Para preparar un examen",
          "Para comprar un coche",
          "Para editar imágenes",
          "Para jugar online",
        ],
        respuesta: "Para preparar un examen",
      },
    ];

    return Response.json({
      resumen,
      preguntas,
    });
  } catch (error) {
    console.error(error);

    return Response.json(
      { error: "Error generando contenido" },
      { status: 500 }
    );
  }
}