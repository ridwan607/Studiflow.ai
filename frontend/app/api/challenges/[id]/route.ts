import { Redis } from "@upstash/redis";

export const runtime = "nodejs";

const redis = new Redis({
  url: process.env.UPSTASH_REDIS_REST_URL!,
  token: process.env.UPSTASH_REDIS_REST_TOKEN!,
});

export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;

    if (!id) {
      return Response.json(
        { error: "Falta el ID del reto." },
        { status: 400 }
      );
    }

    const reto = await redis.get(`reto:${id}`);

    if (!reto) {
      return Response.json(
        {
          error:
            "Este reto no existe o ha caducado. Los retos duran 7 días.",
        },
        { status: 404 }
      );
    }

    return Response.json({
      ok: true,
      reto,
    });
  } catch (error) {
    console.error("Error leyendo reto:", error);

    return Response.json(
      { error: "No se pudo cargar el reto." },
      { status: 500 }
    );
  }
}