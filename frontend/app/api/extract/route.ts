export async function POST() {
  return Response.json(
    {
      error:
        "La extracción de PDF ahora se realiza en el navegador. Esta ruta ya no se usa.",
    },
    { status: 410 }
  );
}