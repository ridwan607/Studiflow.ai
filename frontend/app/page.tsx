"use client";

import { useState } from "react";

type Pregunta = {
  pregunta: string;
  opciones: string[];
  respuesta: string;
};

export default function Home() {
  const [nombrePDF, setNombrePDF] = useState("");
  const [mensaje, setMensaje] = useState("");
  const [paginas, setPaginas] = useState(0);
  const [caracteres, setCaracteres] = useState(0);
  const [texto, setTexto] = useState("");

  const [resumen, setResumen] = useState("");
  const [preguntas, setPreguntas] = useState<Pregunta[]>([]);
  const [generando, setGenerando] = useState(false);

  const seleccionarPDF = async (
    event: React.ChangeEvent<HTMLInputElement>
  ) => {
    const archivo = event.target.files?.[0];

    if (!archivo) return;

    setNombrePDF(archivo.name);
    setMensaje("");
    setPaginas(0);
    setCaracteres(0);
    setTexto("");
    setResumen("");
    setPreguntas([]);

    const formData = new FormData();

    formData.append("pdf", archivo);

    try {
      const respuesta = await fetch("/api/extract", {
        method: "POST",
        body: formData,
      });

      const datos = await respuesta.json();

      if (!respuesta.ok) {
        setMensaje(datos.error || "Error procesando PDF");
        return;
      }

      setMensaje(datos.mensaje);
      setPaginas(datos.paginas);
      setCaracteres(datos.caracteres);
      setTexto(datos.texto);
    } catch (error) {
      console.error(error);

      setMensaje("Ha ocurrido un error.");
    }
  };

  const generarContenido = async () => {
    if (!texto) return;

    setGenerando(true);
    setResumen("");
    setPreguntas([]);

    try {
      const respuesta = await fetch("/api/generate", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          texto,
        }),
      });

      const datos = await respuesta.json();

      if (!respuesta.ok) {
        setMensaje(datos.error || "Error generando contenido");
        return;
      }

      setResumen(datos.resumen);
      setPreguntas(datos.preguntas);
    } catch (error) {
      console.error(error);

      setMensaje("Ha ocurrido un error generando el contenido.");
    } finally {
      setGenerando(false);
    }
  };

  return (
    <main className="min-h-screen flex flex-col items-center p-8">
      <h1 className="text-5xl font-bold mt-16 mb-4">
        StudyFlow AI
      </h1>

      <p className="text-xl text-gray-600 mb-10 text-center">
        Sube tus apuntes y conviértelos en un resumen y preguntas tipo test.
      </p>

      <label className="bg-blue-600 text-white px-6 py-3 rounded-lg cursor-pointer hover:bg-blue-700 transition">
        📄 Seleccionar PDF

        <input
          type="file"
          accept=".pdf"
          className="hidden"
          onChange={seleccionarPDF}
        />
      </label>

      {nombrePDF && (
        <div className="mt-8 p-4 border rounded-lg">
          📄 Archivo seleccionado:

          <div className="font-semibold mt-2">
            {nombrePDF}
          </div>
        </div>
      )}

      {mensaje && (
        <div className="mt-4 font-semibold">
          ✅ {mensaje}
        </div>
      )}

      {paginas > 0 && (
        <div className="mt-6 border p-4 rounded-lg max-w-3xl w-full">
          <p>
            📄 Páginas: <b>{paginas}</b>
          </p>

          <p>
            🔤 Caracteres: <b>{caracteres}</b>
          </p>

          <div className="mt-4">
            <h3 className="font-bold">
              Primeros caracteres del PDF:
            </h3>

            <p className="mt-2 whitespace-pre-wrap text-sm text-gray-700">
              {texto}
            </p>
          </div>

          {caracteres > 500 && (
            <button
              onClick={generarContenido}
              disabled={generando}
              className="mt-6 bg-green-600 text-white px-5 py-3 rounded-lg hover:bg-green-700 disabled:bg-gray-400"
            >
              {generando ? "Generando..." : "Generar resumen y preguntas"}
            </button>
          )}
        </div>
      )}

      {resumen && (
        <div className="mt-8 border p-6 rounded-lg max-w-3xl w-full">
          <h2 className="text-2xl font-bold mb-4">
            📝 Resumen
          </h2>

          <p className="whitespace-pre-wrap">
            {resumen}
          </p>
        </div>
      )}

      {preguntas.length > 0 && (
        <div className="mt-8 border p-6 rounded-lg max-w-3xl w-full mb-16">
          <h2 className="text-2xl font-bold mb-4">
            ❓ Preguntas tipo test
          </h2>

          <div className="space-y-6">
            {preguntas.map((pregunta, index) => (
              <div key={index} className="border p-4 rounded-lg">
                <h3 className="font-bold mb-3">
                  {index + 1}. {pregunta.pregunta}
                </h3>

                <ul className="list-disc ml-6 space-y-1">
                  {pregunta.opciones.map((opcion, i) => (
                    <li key={i}>
                      {opcion}
                    </li>
                  ))}
                </ul>

                <p className="mt-3 text-green-700 font-semibold">
                  Respuesta correcta: {pregunta.respuesta}
                </p>
              </div>
            ))}
          </div>
        </div>
      )}
    </main>
  );
}