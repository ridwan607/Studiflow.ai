import { cookies } from "next/headers";
import { createHash, randomUUID } from "crypto";

const COOKIE_DEVICE_ID = "sf_device_id";
const COOKIE_DEVELOPER = "sf_developer_access";
const DOS_ANIOS_EN_SEGUNDOS = 60 * 60 * 24 * 365 * 2;

function hashValor(valor: string) {
  return createHash("sha256").update(valor).digest("hex");
}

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

export async function esDesarrolladorActual() {
  const codigoDesarrollador = process.env.DEVELOPER_ACCESS_CODE;

  if (!codigoDesarrollador) return false;

  const almacenCookies = await cookies();
  const cookieDeveloper = almacenCookies.get(COOKIE_DEVELOPER);

  if (!cookieDeveloper?.value) return false;

  return cookieDeveloper.value === hashValor(codigoDesarrollador);
}

export async function obtenerContextoDispositivo() {
  const { deviceId, esNuevo } = await obtenerOCrearDeviceId();
  const esDesarrollador = await esDesarrolladorActual();

  return {
    deviceId,
    esNuevo,
    esDesarrollador,
    plan: esDesarrollador ? "developer" : "free",
  } as const;
}

export function obtenerHashDeveloperDesdeCodigo(codigo: string) {
  return hashValor(codigo);
}

export const COOKIE_DEVELOPER_ACCESS = COOKIE_DEVELOPER;
export const COOKIE_DEVICE_ID_NAME = COOKIE_DEVICE_ID;
export const MAX_AGE_DEVICE_COOKIE = DOS_ANIOS_EN_SEGUNDOS;