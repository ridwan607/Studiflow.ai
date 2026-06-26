import { cookies } from "next/headers";
import { COOKIE_DEVELOPER_ACCESS } from "@/lib/device-id";

export const runtime = "nodejs";

export async function GET() {
  const almacenCookies = await cookies();

  almacenCookies.delete(COOKIE_DEVELOPER_ACCESS);

  return Response.json({
    ok: true,
    mensaje: "Modo desarrollador desactivado.",
  });
}