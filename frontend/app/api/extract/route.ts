import { PDFParse } from "pdf-parse";

export const runtime = "nodejs";

const MAX_FILE_SIZE_MB = 25;
const MAX_FILE_SIZE_BYTES = MAX_FILE_SIZE_MB * 1024 * 1024;

// Antes eran 20.000. Lo subimos para permitir PDFs largos.
const MAX_TEXT_LENGTH = 120000;

export async function POST(request: Request) {
  let parser: PDFParse | null = null;

  try {
    const formData = await request.formData();
    const archivo = formData.get("pdf");

    if (!(archivo instanceof File)) {
      return Response.json(
        { error: "No se ha recibido ningún archivo válido." },
        { status: 400 }
      );
    }

    if (archivo.type !== "application/pdf") {
      return Response.json(
        { error: "El archivo debe ser un PDF." },
        { status: 400 }
      );
    }

    if (!archivo.name.toLowerCase().endsWith(".pdf")) {
      return Response.json(
        { error: "El archivo debe tener extensión .pdf." },
        { status: 400 }
      );
    }

    if (archivo.size > MAX_FILE_SIZE_BYTES) {
      return Response.json(
        {
          error: `El PDF es demasiado grande. El tamaño máximo permitido es ${MAX_FILE_SIZE_MB} MB.`,
        },
        { status: 400 }
      );
    }

    const buffer = Buffer.from(await archivo.arrayBuffer());

    parser = new PDFParse({
      data: buffer,
    });

    const resultado = await parser.getText();

    const textoLimpio = resultado.text
      .replace(/--\s*\d+\s*of\s*\d+\s*--/g, "")
      .replace(/\s+/g, " ")
      .trim();

    if (textoLimpio.length < 500) {
      return Response.json({
        mensaje:
          "PDF procesado, pero no se ha encontrado texto suficiente. Prueba con un PDF donde el texto se pueda seleccionar.",
        paginas: resultado.total ?? 0,
        caracteres: textoLimpio.length,
        caracteresUsados: textoLimpio.length,
        texto: textoLimpio,
        textoRecortado: false,
      });
    }

    const textoRecortado = textoLimpio.slice(0, MAX_TEXT_LENGTH);
    const seHaRecortado = textoLimpio.length > MAX_TEXT_LENGTH;

    return Response.json({
      mensaje: seHaRecortado
        ? `PDF procesado correctamente. El documento es largo, así que se usarán los primeros ${MAX_TEXT_LENGTH.toLocaleString(
            "es-ES"
          )} caracteres para generar preguntas repartidas por bloques.`
        : "PDF procesado correctamente.",
      paginas: resultado.total ?? 0,
      caracteres: textoLimpio.length,
      caracteresUsados: textoRecortado.length,
      texto: textoRecortado,
      textoRecortado: seHaRecortado,
    });
  } catch (error) {
    console.error("ERROR REAL PROCESANDO PDF:", error);

    return Response.json(
      {
        error:
          error instanceof Error
            ? error.message
            : "Error desconocido procesando PDF.",
      },
      { status: 500 }
    );
  } finally {
    if (parser) {
      await parser.destroy();
    }
  }
}