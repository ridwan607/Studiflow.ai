export const runtime = "nodejs";

type Plan = {
  id: "free" | "plus";
  nombre: string;
  descripcion: string;
  precio: string;
  disponible: boolean;
  destacado?: boolean;
  limites: {
    examenes: string;
    preguntasObjetivas: string;
    preguntasDesarrollo: string;
    historial: string;
  };
  ventajas: string[];
  botonTexto: string;
};

const planes: Plan[] = [
  {
    id: "free",
    nombre: "Free",
    descripcion: "Para probar StudyFlow AI y estudiar de forma básica.",
    precio: "0 €",
    disponible: true,
    limites: {
      examenes: "3 simulacros cada 3 días",
      preguntasObjetivas: "Hasta 20 preguntas por simulacro",
      preguntasDesarrollo: "Hasta 5 preguntas redactadas",
      historial: "Historial local en este navegador",
    },
    ventajas: [
      "Generar simulacros desde PDF",
      "Generar exámenes desde tema libre",
      "Preguntas tipo test, verdadero/falso, mixtas y redactadas",
      "Corrección automática de respuestas redactadas",
      "Repetir preguntas falladas",
    ],
    botonTexto: "Plan actual",
  },
  {
    id: "plus",
    nombre: "Plus",
    descripcion:
      "Para estudiantes que quieren practicar más y con simulacros largos.",
    precio: "Próximamente",
    disponible: false,
    destacado: true,
    limites: {
      examenes: "Más simulacros",
      preguntasObjetivas: "Preguntas de 25, 30 y 50",
      preguntasDesarrollo: "Más preguntas redactadas",
      historial: "Historial avanzado próximamente",
    },
    ventajas: [
      "Más simulacros por periodo",
      "Simulacros largos de 25, 30 y 50 preguntas",
      "Más correcciones de desarrollo",
      "Funciones avanzadas de repaso",
      "Prioridad para nuevas funciones",
    ],
    botonTexto: "Próximamente",
  },
];

export async function GET() {
  return Response.json({
    planes,
  });
}