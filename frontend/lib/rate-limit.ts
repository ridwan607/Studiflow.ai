import { Redis } from "@upstash/redis";

/**
 * Cliente de Upstash Redis.
 * Lee las credenciales automáticamente de las variables de entorno:
 *   UPSTASH_REDIS_REST_URL
 *   UPSTASH_REDIS_REST_TOKEN
 *
 * Estas variables las obtienes al crear una base de datos en
 * https://upstash.com (o desde el marketplace de Vercel).
 */
const redis = new Redis({
  url: process.env.UPSTASH_REDIS_REST_URL!,
  token: process.env.UPSTASH_REDIS_REST_TOKEN!,
});

// Límite de exámenes por dispositivo dentro de la ventana de tiempo
// definida más abajo (actualmente 3 exámenes cada 3 días). Cuando existan
// planes de pago, este número pasará a depender del plan del usuario en
// vez de ser fijo para todos.
export const LIMITE_EXAMENES_VENTANA = 3;

// Duración de la ventana del límite, en días. Cambia este único número
// si en el futuro quieres pasar a otra cadencia (p. ej. 5 cada 7 días).
const VENTANA_DIAS = 3;
const VENTANA_EN_SEGUNDOS = 60 * 60 * 24 * VENTANA_DIAS;

// Límites de cantidad de preguntas para plan gratuito (todos los
// usuarios, por ahora, ya que no existen planes de pago todavía). Cuando
// se añadan planes, estos números pasarán a ser el límite específico del
// plan "free"; los usuarios de pago tendrán los suyos gestionados aparte.
export const LIMITE_PREGUNTAS_OBJETIVAS_FREE = 20; // test / verdadero_falso / mixto
export const LIMITE_PREGUNTAS_DESARROLLO_FREE = 5;

type ResultadoRateLimit = {
  permitido: boolean;
  usados: number;
  limite: number;
  restantes: number;
  // Segundos que faltan hasta que pueda volver a generar (para mostrar
  // al usuario "vuelve a intentarlo en X horas/días").
  segundosHastaReset: number;
};

/**
 * Clave de Redis para el contador de un identificador concreto.
 *
 * El prefijo "examenes:" es importante: el día que añadas autenticación,
 * solo tienes que pasar como `identificador` el `user.id` en lugar del
 * `device_id` de la cookie, y todo lo demás (esta función, el contador,
 * la expiración) sigue funcionando exactamente igual.
 *
 * A diferencia de un límite "por día de calendario", aquí usamos una
 * ÚNICA clave por dispositivo (sin fecha en el nombre) y dejamos que el
 * TTL de Redis controle la ventana de 3 días de forma deslizante: el
 * contador expira automáticamente 3 días después de la PRIMERA vez que
 * se usó, sin necesidad de lógica de fechas a mano.
 */
function construirClave(identificador: string): string {
  return `examenes:${identificador}`;
}

/**
 * Comprueba cuántos exámenes lleva generados un identificador dentro de
 * su ventana actual de 3 días, SIN incrementar el contador. Útil para
 * mostrar "te quedan X exámenes" antes de que el usuario decida generar
 * uno.
 */
export async function consultarUsoActual(
  identificador: string
): Promise<ResultadoRateLimit> {
  const clave = construirClave(identificador);

  const [usadosRaw, ttl] = await Promise.all([
    redis.get<number>(clave),
    redis.ttl(clave),
  ]);

  const usados = usadosRaw ?? 0;

  return {
    permitido: usados < LIMITE_EXAMENES_VENTANA,
    usados,
    limite: LIMITE_EXAMENES_VENTANA,
    restantes: Math.max(0, LIMITE_EXAMENES_VENTANA - usados),
    segundosHastaReset: ttl > 0 ? ttl : VENTANA_EN_SEGUNDOS,
  };
}

/**
 * Intenta consumir una "unidad" del límite (es decir, registrar que el
 * usuario va a generar un examen). Incrementa el contador de forma
 * atómica en Redis, por lo que es seguro aunque lleguen varias peticiones
 * a la vez desde el mismo dispositivo.
 *
 * Devuelve `permitido: false` si ya ha alcanzado el límite dentro de la
 * ventana de 3 días, SIN haber incrementado el contador (no penalizamos
 * al usuario por intentarlo cuando ya está bloqueado).
 */
export async function consumirIntentoExamen(
  identificador: string
): Promise<ResultadoRateLimit> {
  const clave = construirClave(identificador);

  // Comprobamos primero el valor actual sin tocarlo.
  const usadosActuales = (await redis.get<number>(clave)) ?? 0;

  if (usadosActuales >= LIMITE_EXAMENES_VENTANA) {
    const ttl = await redis.ttl(clave);

    return {
      permitido: false,
      usados: usadosActuales,
      limite: LIMITE_EXAMENES_VENTANA,
      restantes: 0,
      segundosHastaReset: ttl > 0 ? ttl : VENTANA_EN_SEGUNDOS,
    };
  }

  // INCR es atómico: aunque lleguen dos peticiones simultáneas del mismo
  // dispositivo, Redis las serializa y nunca se "pisan" el contador.
  const nuevoValor = await redis.incr(clave);

  // Si es la primera vez que se usa esta clave (primer examen de una
  // ventana nueva), fijamos el TTL de 3 días desde AHORA. Esto es lo que
  // hace que la ventana sea deslizante: el contador se resetea 3 días
  // después del primer examen de la ventana, no en una fecha fija de
  // calendario.
  if (nuevoValor === 1) {
    await redis.expire(clave, VENTANA_EN_SEGUNDOS);
  }

  const ttl = await redis.ttl(clave);

  return {
    permitido: true,
    usados: nuevoValor,
    limite: LIMITE_EXAMENES_VENTANA,
    restantes: Math.max(0, LIMITE_EXAMENES_VENTANA - nuevoValor),
    segundosHastaReset: ttl > 0 ? ttl : VENTANA_EN_SEGUNDOS,
  };
}

/**
 * Comprueba que el dispositivo tiene al menos un examen consumido dentro
 * de su ventana actual, sin tocar el contador.
 *
 * Se usa para proteger endpoints que no deberían contar contra el límite
 * por sí mismos (como corregir preguntas de desarrollo, que ya pertenece
 * a un examen que se generó y "pagó" su cupo al crearse), pero que
 * tampoco deberían poder llamarse libremente sin haber generado nunca un
 * examen en la ventana actual.
 */
export async function tieneExamenEnVentanaActual(
  identificador: string
): Promise<boolean> {
  const clave = construirClave(identificador);
  const usados = (await redis.get<number>(clave)) ?? 0;
  return usados > 0;
}

/**
 * Valida que la cantidad de preguntas solicitada no supere el límite del
 * plan gratuito para el tipo de pregunta indicado.
 *
 * `tipoPregunta` acepta los mismos valores que ya usa la app:
 * "test" | "verdadero_falso" | "mixto" | "desarrollo".
 *
 * Por ahora SIEMPRE se valida contra el límite "free", porque no existen
 * planes de pago todavía. Cuando se añadan, esta función deberá recibir
 * también el plan del usuario y devolver `permitido: true` sin límite (o
 * con el límite del plan correspondiente) cuando no sea "free".
 */
export function validarCantidadPreguntas(
  cantidadPreguntas: number,
  tipoPregunta: "test" | "verdadero_falso" | "mixto" | "desarrollo"
): { permitido: boolean; limite: number } {
  const limite =
    tipoPregunta === "desarrollo"
      ? LIMITE_PREGUNTAS_DESARROLLO_FREE
      : LIMITE_PREGUNTAS_OBJETIVAS_FREE;

  return {
    permitido: cantidadPreguntas <= limite,
    limite,
  };
}