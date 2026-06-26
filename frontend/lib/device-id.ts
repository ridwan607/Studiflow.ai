import { cookies } from "next/headers";
import { randomUUID } from "crypto";

/**
 * Nombre de la cookie que identifica el dispositivo/navegador del usuario
 * de forma anónima, sin necesidad de login.
 *
 * Por qué httpOnly + no legible desde JS:
 * - Evita que se pueda leer/falsificar fácilmente desde la consola del
 *   navegador para "resetear" el contador de exámenes.
 * - No es un identificador "de seguimiento" en el sentido de tracking
 *   publicitario: solo se usa para contar exámenes por dispositivo, no se
 *   comparte con terceros ni se usa para anuncios.
 *
 * Transición futura a cuentas:
 * Cuando el usuario se registre, lees esta misma cookie UNA VEZ, copias
 * el contador de Redis de "examenes:<deviceId>" a "examenes:<userId>" si
 * quieres conservar el límite de la ventana actual, y a partir de ahí
 * simplemente usas el userId como identificador en lugar del deviceId.
 * No hace falta tocar lib/rate-limit.ts para nada.
 */
const COOKIE_DEVICE_ID = "sf_device_id";
const DOS_ANIOS_EN_SEGUNDOS = 60 * 60 * 24 * 365 * 2;

/**
 * Obtiene el device_id de la cookie de la petición actual, o crea uno
 * nuevo si no existe todavía (primera visita del usuario).
 *
 * Debe llamarse desde un Route Handler o Server Action (necesita acceso
 * a `cookies()` de next/headers en un contexto donde se puedan escribir
 * cookies de respuesta).
 */
export async function obtenerOCrearDeviceId(): Promise<{
  deviceId: string;
  esNuevo: boolean;
}> {
  const almacenCookies = await cookies();
  const cookieExistente = almacenCookies.get(COOKIE_DEVICE_ID);

  if (cookieExistente?.value) {
    return { deviceId: cookieExistente.value, esNuevo: false };
  }

  const nuevoDeviceId = randomUUID();

  almacenCookies.set(COOKIE_DEVICE_ID, nuevoDeviceId, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    maxAge: DOS_ANIOS_EN_SEGUNDOS,
    path: "/",
  });

  return { deviceId: nuevoDeviceId, esNuevo: true };
}