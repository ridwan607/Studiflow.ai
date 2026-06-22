import { PDFParse } from "pdf-parse";

export const runtime = "nodejs";

export async function POST(request: Request) {
  let parser: PDFParse | null = null;

  try {
    const formData = await request.formData();

    const archivo = formData.get("pdf");

    if (!(archivo instanceof File)) {
      return Response.json(
        { error: "No se ha recibido ningún PDF válido" },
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
        texto: textoLimpio,
      });
    }

    return Response.json({
      mensaje: "PDF procesado correctamente",
      paginas: resultado.total ?? 0,
      caracteres: textoLimpio.length,
      texto: textoLimpio.slice(0, 90000),
    });
  } catch (error) {
    console.error("ERROR REAL PROCESANDO PDF:", error);

    return Response.json(
      {
        error:
          error instanceof Error
            ? error.message
            : "Error desconocido procesando PDF",
      },
      { status: 500 }
    );
  } finally {
    if (parser) {
      await parser.destroy();
    }
  }
}