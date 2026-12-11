import Link from "next/link";

export default function Proximamente({ titulo }: { titulo: string }) {
  return (
    <div className="rounded-lg border border-dashed border-[#0093d0]/50 bg-white p-10 text-center">
      <h1 className="text-2xl font-semibold text-[#045a8f]">{titulo}</h1>
      <p className="mt-2 text-[#5f7079]">Próximamente. Este módulo se implementará en una siguiente etapa.</p>
      <Link
        href="/"
        className="mt-6 inline-block rounded-md bg-[#045a8f] px-4 py-2 text-sm font-medium text-white hover:bg-[#0093d0]"
      >
        Volver al Tablero
      </Link>
    </div>
  );
}
