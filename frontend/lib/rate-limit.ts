import { Redis } from "@upstash/redis";
import { createHash } from "crypto";

export type PlanUsuario = "free" | "developer";
export type TipoPregunta = "test" | "verdadero_falso" | "mixto" | "desarrollo";

type ResultadoRateLimit = {
  permitido: boolean;
  usados: number;
  limite: number;
  restantes: number;
  segundosHastaReset: number;
  mensaje?: string;
  codigo?: string;
};

type ValidacionCantidad = {
  permitido: boolean;
  limite: number;
  mensaje?: string;
  codigo?: string;
};

let redisCliente: Redis | null = null;

function obtenerRedis() {
  if (redisCliente) return redisCliente;

  const url = process.env.UPSTASH_REDIS_REST_URL;
  const token = process.env.UPSTASH_REDIS_REST_TOKEN;

  if (!url || !token) {
    throw new Error(
      "Faltan UPSTASH_REDIS_REST_URL o UPSTASH_REDIS_REST_TOKEN en las variables de entorno."
    );
  }

  redisCliente = new Redis({
    url,
    token,
  });

  return redisCliente;
}

export const LIMITE_EXAMENES_FREE = 3;
export const VENTANA_DIAS_FREE = 3;
export const VENTANA_EN_SEGUNDOS_FREE = 60 * 60 * 24 * VENTANA_DIAS_FREE;

export const LIMITE_PREGUNTAS_OBJETIVAS_FREE = 20;
export const LIMITE_PREGUNTAS_DESARROLLO_FREE = 5;

// Límite por IP, más alto que el de dispositivo porque una red (universidad, casa)
// puede tener varios usuarios. Evita saltarse el límite borrando la cookie.
export const LIMITE_EXAMENES_FREE_POR_IP = 15;

function construirClave(identificador: string): string {
  return `examenes:${identificador}`;
}

function construirClaveIp(ip: string): string {
  // La IP se guarda con hash para no almacenar datos personales en claro.
  const hash = createHash("sha256").update(ip).digest("hex");
  return `examenes-ip:${hash}`;
}

// En Vercel, x-forwarded-for lo pone la plataforma y el primer valor es la IP del cliente.
export function obtenerIpCliente(request: Request): string {
  const reenviada = request.headers.get("x-forwarded-for");
  const primera = reenviada?.split(",")[0]?.trim();

  return primera || request.headers.get("x-real-ip")?.trim() || "desconocida";
}

async function incrementarConCaducidad(redis: Redis, clave: string) {
  const valor = await redis.incr(clave);

  if (valor === 1) {
    await redis.expire(clave, VENTANA_EN_SEGUNDOS_FREE);
  }

  return valor;
}

/**
 * Reserva un intento ANTES de generar el examen. El incremento es atómico en Redis,
 * así que varias peticiones simultáneas no pueden pasar todas el límite.
 * Si la generación falla, hay que llamar a devolverIntentoExamen.
 */
export async function reservarIntentoExamen(
  deviceId: string,
  ip: string,
  plan: PlanUsuario = "free"
): Promise<ResultadoRateLimit> {
  if (plan === "developer") return resultadoDeveloper();

  const redis = obtenerRedis();
  const claveDispositivo = construirClave(deviceId);
  const claveIp = construirClaveIp(ip);

  const [usadosDispositivo, usadosIp] = await Promise.all([
    incrementarConCaducidad(redis, claveDispositivo),
    incrementarConCaducidad(redis, claveIp),
  ]);

  const superaDispositivo = usadosDispositivo > LIMITE_EXAMENES_FREE;
  const superaIp = usadosIp > LIMITE_EXAMENES_FREE_POR_IP;

  if (superaDispositivo || superaIp) {
    await Promise.all([redis.decr(claveDispositivo), redis.decr(claveIp)]);

    const ttl = await redis.ttl(superaDispositivo ? claveDispositivo : claveIp);

    return {
      permitido: false,
      usados: Math.min(usadosDispositivo - 1, LIMITE_EXAMENES_FREE),
      limite: LIMITE_EXAMENES_FREE,
      restantes: 0,
      segundosHastaReset: ttl > 0 ? ttl : VENTANA_EN_SEGUNDOS_FREE,
      codigo: "PLAN_PLUS_EXAMENES",
      mensaje: superaDispositivo
        ? "Has alcanzado el límite gratuito de 3 exámenes cada 3 días. Adquiere StudyFlow Plus para aumentar el número de exámenes."
        : "Se ha alcanzado el límite gratuito de exámenes desde esta red. Inténtalo más tarde o adquiere StudyFlow Plus.",
    };
  }

  const ttl = await redis.ttl(claveDispositivo);

  return {
    permitido: true,
    usados: usadosDispositivo,
    limite: LIMITE_EXAMENES_FREE,
    restantes: Math.max(0, LIMITE_EXAMENES_FREE - usadosDispositivo),
    segundosHastaReset: ttl > 0 ? ttl : VENTANA_EN_SEGUNDOS_FREE,
  };
}

export async function devolverIntentoExamen(
  deviceId: string,
  ip: string,
  plan: PlanUsuario = "free"
): Promise<void> {
  if (plan === "developer") return;

  const redis = obtenerRedis();

  await Promise.all([
    redis.decr(construirClave(deviceId)),
    redis.decr(construirClaveIp(ip)),
  ]);
}

function resultadoDeveloper(): ResultadoRateLimit {
  return {
    permitido: true,
    usados: 0,
    limite: Number.MAX_SAFE_INTEGER,
    restantes: Number.MAX_SAFE_INTEGER,
    segundosHastaReset: 0,
  };
}

export function validarCantidadPreguntas(
  cantidadPreguntas: number,
  tipoPregunta: TipoPregunta,
  plan: PlanUsuario = "free"
): ValidacionCantidad {
  if (plan === "developer") {
    return {
      permitido: true,
      limite: Number.MAX_SAFE_INTEGER,
    };
  }

  const limite =
    tipoPregunta === "desarrollo"
      ? LIMITE_PREGUNTAS_DESARROLLO_FREE
      : LIMITE_PREGUNTAS_OBJETIVAS_FREE;

  if (cantidadPreguntas <= limite) {
    return {
      permitido: true,
      limite,
    };
  }

  return {
    permitido: false,
    limite,
    codigo: "PLAN_PLUS_REQUERIDO",
    mensaje:
      tipoPregunta === "desarrollo"
        ? `El plan gratuito permite hasta ${limite} preguntas redactadas. Adquiere StudyFlow Plus para generar exámenes de desarrollo más largos.`
        : `El plan gratuito permite hasta ${limite} preguntas. Adquiere StudyFlow Plus para generar exámenes de 25, 30 o 50 preguntas.`,
  };
}

export async function consultarUsoActual(
  identificador: string,
  plan: PlanUsuario = "free"
): Promise<ResultadoRateLimit> {
  if (plan === "developer") return resultadoDeveloper();

  const redis = obtenerRedis();
  const clave = construirClave(identificador);

  const [usadosRaw, ttl] = await Promise.all([
    redis.get<number>(clave),
    redis.ttl(clave),
  ]);

  const usados = usadosRaw ?? 0;

  return {
    permitido: usados < LIMITE_EXAMENES_FREE,
    usados,
    limite: LIMITE_EXAMENES_FREE,
    restantes: Math.max(0, LIMITE_EXAMENES_FREE - usados),
    segundosHastaReset: ttl > 0 ? ttl : VENTANA_EN_SEGUNDOS_FREE,
  };
}

export async function tieneExamenEnVentanaActual(
  identificador: string,
  plan: PlanUsuario = "free"
): Promise<boolean> {
  if (plan === "developer") return true;

  const redis = obtenerRedis();
  const clave = construirClave(identificador);
  const usados = (await redis.get<number>(clave)) ?? 0;

  return usados > 0;
}