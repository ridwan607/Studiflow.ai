import { Redis } from "@upstash/redis";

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

function construirClave(identificador: string): string {
  return `examenes:${identificador}`;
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

export async function consumirIntentoExamen(
  identificador: string,
  plan: PlanUsuario = "free"
): Promise<ResultadoRateLimit> {
  if (plan === "developer") return resultadoDeveloper();

  const redis = obtenerRedis();
  const clave = construirClave(identificador);

  const usadosActuales = (await redis.get<number>(clave)) ?? 0;

  if (usadosActuales >= LIMITE_EXAMENES_FREE) {
    const ttl = await redis.ttl(clave);

    return {
      permitido: false,
      usados: usadosActuales,
      limite: LIMITE_EXAMENES_FREE,
      restantes: 0,
      segundosHastaReset: ttl > 0 ? ttl : VENTANA_EN_SEGUNDOS_FREE,
      codigo: "PLAN_PLUS_EXAMENES",
      mensaje:
        "Has alcanzado el límite gratuito de 3 exámenes cada 3 días. Adquiere StudyFlow Plus para aumentar el número de exámenes.",
    };
  }

  const nuevoValor = await redis.incr(clave);

  if (nuevoValor === 1) {
    await redis.expire(clave, VENTANA_EN_SEGUNDOS_FREE);
  }

  const ttl = await redis.ttl(clave);

  return {
    permitido: true,
    usados: nuevoValor,
    limite: LIMITE_EXAMENES_FREE,
    restantes: Math.max(0, LIMITE_EXAMENES_FREE - nuevoValor),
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