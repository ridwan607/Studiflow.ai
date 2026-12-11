# Apruébalo AI

**Convierte tus apuntes en PDF, o cualquier tema, en un simulacro de examen generado y corregido con IA.**

🔗 **Demo en vivo:** [apruebalo-ai.vercel.app](https://apruebalo-ai.vercel.app)

![Next.js](https://img.shields.io/badge/Next.js_16-000000?logo=nextdotjs&logoColor=white)
![React](https://img.shields.io/badge/React_19-20232A?logo=react&logoColor=61DAFB)
![TypeScript](https://img.shields.io/badge/TypeScript-3178C6?logo=typescript&logoColor=white)
![Tailwind CSS](https://img.shields.io/badge/Tailwind_CSS_4-06B6D4?logo=tailwindcss&logoColor=white)
![Gemini](https://img.shields.io/badge/Google_Gemini-8E75B2?logo=googlegemini&logoColor=white)
![Upstash Redis](https://img.shields.io/badge/Upstash_Redis-DC382D?logo=redis&logoColor=white)
![Vercel](https://img.shields.io/badge/Vercel-000000?logo=vercel&logoColor=white)

---

## ¿Qué hace?

Apruébalo AI es una aplicación web para estudiantes: subes tus apuntes (o escribes un tema) y en
segundos tienes un examen de práctica con resumen, palabras clave y preguntas, y una corrección
automática de tus respuestas.

| Funcionalidad | Descripción |
|---|---|
| 📄 **Examen desde PDF** | El texto se extrae **en el navegador** con pdf.js (hasta 50 MB), se divide en fragmentos solapados y la IA genera preguntas que cubren todo el documento |
| 💡 **Examen desde un tema** | Escribe cualquier tema, elige nivel (básico, medio, avanzado) y añade instrucciones |
| ❓ **Varios tipos de pregunta** | Tipo test, verdadero/falso, mixto y preguntas redactadas (de desarrollo) |
| ✍️ **Corrección con IA** | Las respuestas redactadas se corrigen comparándolas con una respuesta ideal, puntos clave y criterios de corrección |
| 🔁 **Repaso de fallos** | Repite solo las preguntas que has fallado |
| 🏆 **Reta a un amigo** | Comparte tu examen con un enlace (válido 7 días) para que otra persona lo haga |
| 🕓 **Historial** | Tus últimos 10 simulacros se guardan en el navegador, sin necesidad de cuenta |
| 💬 **Opiniones** | Formulario de feedback integrado |

## Arquitectura

```
Navegador (Next.js / React)
  │  extrae el texto del PDF en local con pdf.js (el archivo no se sube)
  ▼
API Routes de Next.js (Vercel, runtime Node.js)
  ├── /api/generate-gemini     ──► Google Gemini 2.5 (Flash-Lite / Flash)
  ├── /api/correct-desarrollo  ──► Google Gemini 2.5
  ├── /api/challenges          ──► Upstash Redis (retos compartidos, caducan a los 7 días)
  └── límites de uso           ──► Upstash Redis (por dispositivo y por IP)
```

### Decisiones técnicas destacables

- **El PDF no sale del navegador:** solo se envía el texto extraído, lo que reduce tráfico y protege los apuntes del usuario.
- **Documentos largos por fragmentos:** el texto se divide en bloques de ~12 000 caracteres con solapamiento para que las preguntas cubran todo el temario y no solo el principio.
- **Control de costes de la IA:**
  - Plan gratuito con límite de 3 simulacros cada 3 días, contado por dispositivo **y** por IP (con hash) para que no se pueda saltar borrando cookies.
  - El intento se reserva de forma **atómica** en Redis antes de llamar a Gemini (las peticiones simultáneas no pasan el límite) y se devuelve si la generación falla.
  - Límite de preguntas por examen y comprobación del origen de las peticiones.
- **Sin secretos en el código:** todas las claves llegan por variables de entorno.
- **SEO:** metadatos Open Graph, `sitemap.xml` y `robots.txt` generados por Next.js.

## Stack

- **Frontend:** Next.js 16 (App Router), React 19, TypeScript, Tailwind CSS 4
- **IA:** Google Gemini 2.5 Flash-Lite y Flash (`@google/genai`)
- **Datos:** Upstash Redis (límites de uso, retos compartidos y feedback)
- **PDF:** pdf.js (`pdfjs-dist`), en el cliente
- **Despliegue:** Vercel, con Vercel Analytics y Speed Insights

## Ejecutar en local

Requisitos: Node.js 20+, una clave de la API de Gemini y una base de datos de Upstash Redis
(ambas tienen plan gratuito).

```bash
git clone https://github.com/ridwan607/Studiflow.ai.git
cd Studiflow.ai/frontend
npm install
```

Crea `frontend/.env.local`:

```bash
GEMINI_API_KEY=tu_clave_de_gemini
UPSTASH_REDIS_REST_URL=https://tu-base.upstash.io
UPSTASH_REDIS_REST_TOKEN=tu_token
DEVELOPER_ACCESS_CODE=un_codigo_largo_y_aleatorio   # opcional: quita los límites en tu navegador
```

```bash
npm run dev     # http://localhost:3000
npm run build   # build de producción
npm run lint
```

## Estructura

```
frontend/
├── app/
│   ├── page.tsx                 # aplicación principal (subida, examen, corrección, historial)
│   ├── planes/                  # página de planes
│   ├── reto/[id]/               # examen compartido por enlace
│   ├── api/
│   │   ├── generate-gemini/     # generación de resumen y preguntas
│   │   ├── correct-desarrollo/  # corrección de respuestas redactadas
│   │   ├── challenges/          # crear y leer retos compartidos
│   │   ├── feedback/            # opiniones de usuarios
│   │   ├── plans/, plan-status/ # planes y plan actual
│   │   └── dev-unlock/, dev-lock/
│   ├── sitemap.ts, robots.ts
│   └── layout.tsx               # metadatos y SEO
└── lib/
    ├── rate-limit.ts            # límites de uso con Redis
    └── device-id.ts             # identificador de dispositivo y modo desarrollador
```

## Hoja de ruta

- [ ] Plan **Plus** con más simulacros y exámenes de 25, 30 y 50 preguntas
- [ ] Historial avanzado
- [ ] Más funciones de repaso

## Autor

Desarrollado por **[ridwan607](https://github.com/ridwan607)**.
