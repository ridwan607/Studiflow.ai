import OpenAI from "openai";

export const runtime = "nodejs";

const client = new OpenAI({
  apiKey: process.env.OPENAI_API_KEY,
});

export async function GET() {
  try {
    const response = await client.responses.create({
      model: "gpt-4.1-mini",
      input: "Responde solo con esta frase: OpenAI funciona correctamente.",
    });

    return Response.json({
      mensaje: response.output_text,
    });
  } catch (error) {
    console.error("ERROR OPENAI:", error);

    return Response.json(
      {
        error:
          error instanceof Error
            ? error.message
            : "Error desconocido con OpenAI",
      },
      { status: 500 }
    );
  }
}