import { Redis } from "@upstash/redis";

export const runtime = "nodejs";

const RETO_TTL_SEGUNDOS = 60 * 60 * 24 * 7;

const redis = new Redis({
  url: process.env.UPSTASH_REDIS_REST_URL!,
  token: process.env.UPSTASH_REDIS_REST_TOKEN!,
});

function crearIdReto() {
  return crypto.randomUUID().replace(/-/g, "").slice(0, 10);
}

export async function POST(request: Request) {
  try {
    const body = await request.json();

    const resultado = body.resultado;
    const tipo = body.tipo;
    const modo = body.modo;
    const titulo = typeof body.titulo === "string" ? body.titulo : "Reto StudyFlow";

    if (!resultado || !Array.isArray(resultado.preguntas)) {
      return Response.json(
        { error: "No se ha recibido un examen válido." },
        { status: 400 }
      );
    }

    if (resultado.preguntas.length === 0) {
      return Response.json(
        { error: "El examen no tiene preguntas." },
        { status: 400 }
      );
    }

    const id = crearIdReto();

    const reto = {
      id,
      titulo,
      tipo,
      modo,
      resultado,
      creadoEn: new Date().toISOString(),
    };

    await redis.set(`reto:${id}`, reto, {
      ex: RETO_TTL_SEGUNDOS,
    });

    const url = new URL(request.url);
    const baseUrl = `${url.protocol}//${url.host}`;

    return Response.json({
      ok: true,
      id,
      url: `${baseUrl}/reto/${id}`,
      caducaEnDias: 7,
    });
  } catch (error) {
    console.error("Error creando reto:", error);

    return Response.json(
      { error: "No se pudo crear el reto." },
      { status: 500 }
    );
  }
}