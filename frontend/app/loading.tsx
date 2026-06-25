export default function Loading() {
  return (
    <div className="flex min-h-screen items-center justify-center bg-[#020617]">
      <div className="flex flex-col items-center gap-4">
        <div className="h-10 w-10 animate-spin rounded-full border-4 border-white/10 border-t-[#2F80FF]" />
        <p className="text-sm font-bold text-blue-100 animate-pulse">
          Cargando StudyFlow AI...
        </p>
      </div>
    </div>
  );
}