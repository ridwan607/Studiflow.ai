import { cookies } from "next/headers";
import {
  COOKIE_DEVELOPER_ACCESS,
  MAX_AGE_DEVICE_COOKIE,
  obtenerHashDeveloperDesdeCodigo,
} from "@/lib/device-id";

export const runtime = "nodejs";

export async function GET(request: Request) {
  const codigoCorrecto = process.env.DEVELOPER_ACCESS_CODE;

  if (!codigoCorrecto) {
    return Response.json(
      {
        error:
          "No existe DEVELOPER_ACCESS_CODE en las variables de entorno del servidor.",
      },
      { status: 500 }
    );
  }

  const url = new URL(request.url);
  const codigoRecibido = url.searchParams.get("code");

  if (!codigoRecibido || codigoRecibido !== codigoCorrecto) {
    return Response.json(
      {
        error: "Código de desarrollador incorrecto.",
      },
      { status: 401 }
    );
  }

  const almacenCookies = await cookies();

  almacenCookies.set(
    COOKIE_DEVELOPER_ACCESS,
    obtenerHashDeveloperDesdeCodigo(codigoCorrecto),
    {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "lax",
      maxAge: MAX_AGE_DEVICE_COOKIE,
      path: "/",
    }
  );

  return Response.json({
    ok: true,
    mensaje: "Modo desarrollador activado. Este navegador no tendrá límites.",
  });
}