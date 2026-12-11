import { Suspense } from "react";
import AvisoDemo from "@/components/AvisoDemo";
import CuentasDemo from "@/components/CuentasDemo";
import LoginForm from "@/components/LoginForm";
import Logo from "@/components/ui/Logo";

export const metadata = { title: "Iniciar sesión · SIG EsSalud – Red Asistencial Pasco" };

export default function LoginPage() {
  return (
    <main id="contenido" className="grid min-h-screen lg:grid-cols-[1.1fr_1fr]">
      {/* Panel de marca */}
      <section className="relative flex flex-col justify-between overflow-hidden px-6 py-8 sm:px-12 lg:py-12">
        <div className="anillos" aria-hidden="true">
          <span />
          <span />
          <span />
        </div>

        <div className="entrada-lcp relative">
          <Logo ancho={260} priority />
        </div>

        <div className="relative my-10 max-w-xl lg:my-0">
          <p className="entrada text-xs font-semibold uppercase tracking-[0.2em] text-marca-celeste" style={{ "--i": 1 } as React.CSSProperties}>
            Sistema de Información Gerencial
          </p>
          <h1 className="entrada-lcp mt-3 text-4xl font-bold leading-tight sm:text-5xl" style={{ "--i": 2 } as React.CSSProperties}>
            Red Asistencial{" "}
            <span className="bg-gradient-to-r from-marca-celeste to-marca-claro bg-clip-text text-transparent">
              Pasco
            </span>
          </h1>
          <p className="entrada-lcp mt-4 max-w-md text-base text-suave sm:text-lg" style={{ "--i": 3 } as React.CSSProperties}>
            Indicadores de gestión en un solo lugar: datos confiables para decidir mejor en los
            niveles estratégico, táctico y operativo.
          </p>
        </div>

        <p className="relative hidden text-xs text-tenue lg:block">
          UNDAC · Curso Sistema de Información Gerencial · Prototipo académico. No es un sistema
          oficial de EsSalud.
        </p>
      </section>

      {/* Panel del formulario */}
      <section className="flex flex-col items-center justify-center gap-5 px-4 pb-10 sm:px-8 lg:py-12">
        <div className="vidrio entrada w-full max-w-md p-7 sm:p-9" style={{ "--i": 2 } as React.CSSProperties}>
          <h2 className="text-2xl font-semibold">Iniciar sesión</h2>
          <p className="mt-1 text-sm text-suave">Ingrese con la cuenta que le asignó el administrador.</p>
          <div className="mt-6">
            <Suspense fallback={<div className="esqueleto h-64" aria-hidden="true" />}>
              <LoginForm />
            </Suspense>
          </div>
        </div>
        <CuentasDemo className="w-full max-w-md" />
        <AvisoDemo className="w-full max-w-md" />
        <p className="text-center text-xs text-tenue lg:hidden">
          UNDAC · Prototipo académico. No es un sistema oficial de EsSalud.
        </p>
      </section>
    </main>
  );
}
