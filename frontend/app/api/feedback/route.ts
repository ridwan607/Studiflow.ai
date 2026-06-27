import { Redis } from "@upstash/redis";

export const runtime = "nodejs";

const redis = new Redis({
  url: process.env.UPSTASH_REDIS_REST_URL!,
  token: process.env.UPSTASH_REDIS_REST_TOKEN!,
});

const FEEDBACK_LIST_KEY = "feedback:studyflow";
const MAX_FEEDBACK_GUARDADOS = 200;

function limpiarTexto(valor: unknown, maxLength: number) {
  if (typeof valor !== "string") return "";

  return valor.trim().slice(0, maxLength);
}

export async function POST(request: Request) {
  try {
    const body = await request.json();

    const opinion = limpiarTexto(body.opinion, 3000);
    const pagina = limpiarTexto(body.pagina, 500);

    if (opinion.length < 3) {
      return Response.json(
        { error: "Escribe una opinión un poco más completa." },
        { status: 400 }
      );
    }

    const feedback = {
      id: crypto.randomUUID(),
      opinion,
      pagina,
      fecha: new Date().toISOString(),
    };

    await redis.lpush(FEEDBACK_LIST_KEY, feedback);
    await redis.ltrim(FEEDBACK_LIST_KEY, 0, MAX_FEEDBACK_GUARDADOS - 1);

    return Response.json({
      ok: true,
      mensaje: "Opinión enviada correctamente.",
    });
  } catch (error) {
    console.error("Error guardando feedback:", error);

    return Response.json(
      { error: "No se pudo enviar la opinión." },
      { status: 500 }
    );
  }
}