import { obtenerContextoDispositivo } from "@/lib/device-id";

export const runtime = "nodejs";

export async function GET() {
  try {
    const contexto = await obtenerContextoDispositivo();

    return Response.json({
      plan: contexto.plan,
      esDesarrollador: contexto.esDesarrollador,
    });
  } catch (error) {
    console.error("ERROR OBTENIENDO PLAN:", error);

    return Response.json({
      plan: "free",
      esDesarrollador: false,
    });
  }
}