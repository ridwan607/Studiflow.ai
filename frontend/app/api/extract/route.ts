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

    console.log("Archivo recibido:", {
      name: archivo.name,
      size: archivo.size,
      type: archivo.type,
    });

    const buffer = Buffer.from(await archivo.arrayBuffer());

    parser = new PDFParse({
      data: buffer,
    });

    const resultado = await parser.getText();

    console.log("Texto extraído correctamente");

    return Response.json({
      mensaje: "PDF procesado correctamente",
      paginas: resultado.total ?? 0,
      caracteres: resultado.text.length,
      texto: resultado.text.slice(0, 1000),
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