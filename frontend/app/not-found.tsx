import Link from "next/link";

export default function NotFound() {
  return (
    <div className="flex min-h-screen flex-col items-center justify-center gap-6 bg-[#020617] text-white">
      <div className="flex h-16 w-16 items-center justify-center rounded-2xl bg-[#2F80FF] text-3xl shadow-lg shadow-blue-500/30">
        🧪
      </div>
      <h1 className="text-4xl font-black">Página no encontrada</h1>
      <p className="text-blue-100/75">Esta página no existe o ha sido eliminada.</p>
      <Link
        href="/"
        className="rounded-2xl bg-[#2F80FF] px-6 py-3 font-black text-white shadow-lg shadow-blue-500/30 hover:bg-[#1D6FFF] transition"
      >
        Volver al inicio
      </Link>
    </div>
  );
}