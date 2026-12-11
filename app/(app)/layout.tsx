import { Suspense } from "react";
import AvisoDemo from "@/components/AvisoDemo";
import BarraSesion from "@/components/BarraSesion";

/** Layout de las páginas protegidas: encabezado, usuario, menú por rol y aviso. */
export default function LayoutApp({ children }: LayoutProps<"/">) {
  return (
    <>
      <header className="bg-[#045a8f] text-white print:hidden">
        <Suspense fallback={<EncabezadoCargando />}>
          <BarraSesion />
        </Suspense>
      </header>
      <AvisoDemo />
      <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-6 print:max-w-none print:p-0">
        {children}
      </main>
    </>
  );
}

function EncabezadoCargando() {
  return (
    <>
      <div className="mx-auto max-w-7xl px-4 py-4">
        <p className="text-xs uppercase tracking-widest text-white/70">
          Sistema de Información Gerencial
        </p>
        <p className="text-xl font-bold sm:text-2xl">SIG EsSalud – Red Asistencial Pasco</p>
      </div>
      <div className="h-[42px] bg-[#0093d0]" />
    </>
  );
}
