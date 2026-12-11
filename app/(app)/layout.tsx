import { Suspense } from "react";
import AvisoDemo from "@/components/AvisoDemo";
import BarraSesion from "@/components/BarraSesion";

/** Páginas protegidas: barra lateral (según rol), aviso y contenido. */
export default function LayoutApp({ children }: LayoutProps<"/">) {
  return (
    <div className="con-sidebar flex min-h-screen flex-col">
      <Suspense fallback={<BarraLateralCargando />}>
        <BarraSesion />
      </Suspense>
      <div className="mx-auto w-full max-w-[90rem] flex-1 px-4 py-5 sm:px-6 print:max-w-none print:p-0">
        <AvisoDemo className="mb-5" />
        <main id="contenido" tabIndex={-1} className="outline-none">
          {children}
        </main>
      </div>
      <footer className="no-imprimir px-6 py-4 text-center text-xs text-tenue">
        UNDAC · Curso Sistema de Información Gerencial · Prototipo académico. No es un sistema
        oficial de EsSalud.
      </footer>
    </div>
  );
}

/** Mismo tamaño que la barra real: sin saltos de diseño mientras carga. */
function BarraLateralCargando() {
  return (
    <>
      <div className="vidrio fixed inset-x-0 top-0 z-40 h-14 rounded-none md:hidden" aria-hidden="true" />
      <div
        aria-hidden="true"
        className="vidrio fixed inset-y-0 left-0 z-50 hidden w-[var(--ancho-sidebar)] rounded-none rounded-r-2xl md:block"
      >
        <div className="space-y-3 p-4">
          <div className="esqueleto h-16" />
          {Array.from({ length: 4 }, (_, i) => (
            <div key={i} className="esqueleto h-10" />
          ))}
        </div>
      </div>
    </>
  );
}
