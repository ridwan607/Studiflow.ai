import { GoogleGenAI } from "@google/genai";

export const runtime = "nodejs";

const ai = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
});

export async function GET() {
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

    const response = await ai.models.generateContent({
      model: "gemini-2.5-flash",
      contents:
        "Responde solo con esta frase exacta: Gemini funciona correctamente.",
    });

    return Response.json({
      mensaje: response.text,
    });
  } catch (error) {
    console.error("ERROR GEMINI:", error);

    return Response.json(
      {
        error:
          error instanceof Error
            ? error.message
            : "Error desconocido con Gemini.",
      },
      { status: 500 }
    );
  }
}