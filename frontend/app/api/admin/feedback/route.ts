import { Redis } from "@upstash/redis";

export const runtime = "nodejs";

const redis = new Redis({
  url: process.env.UPSTASH_REDIS_REST_URL!,
  token: process.env.UPSTASH_REDIS_REST_TOKEN!,
});

const FEEDBACK_LIST_KEY = "feedback:studyflow";

type Feedback = {
  id: string;
  opinion: string;
  pagina?: string;
  fecha: string;
};

export async function GET(request: Request) {
  try {
    const codigoCorrecto = process.env.DEVELOPER_ACCESS_CODE;

    if (!codigoCorrecto) {
      return Response.json(
        { error: "Falta DEVELOPER_ACCESS_CODE." },
        { status: 500 }
      );
    }

    const url = new URL(request.url);
    const codigoRecibido = url.searchParams.get("code");

    if (codigoRecibido !== codigoCorrecto) {
      return Response.json({ error: "No autorizado." }, { status: 401 });
    }

    const feedback = await redis.lrange<Feedback>(FEEDBACK_LIST_KEY, 0, 100);

    return Response.json({
      ok: true,
      total: feedback.length,
      feedback,
    });
  } catch (error) {
    console.error("Error leyendo feedback:", error);

    return Response.json(
      { error: "No se pudo leer el feedback." },
      { status: 500 }
    );
  }
}