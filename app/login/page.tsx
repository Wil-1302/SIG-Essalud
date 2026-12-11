import { Suspense } from "react";
import LoginForm from "@/components/LoginForm";

export const metadata = { title: "Iniciar sesión · SIG EsSalud – Red Asistencial Pasco" };

export default function LoginPage() {
  return (
    <div className="flex flex-1 items-center justify-center px-4 py-12">
      <div className="w-full max-w-sm overflow-hidden rounded-lg border border-slate-200 bg-white shadow-sm">
        <div className="bg-[#045a8f] px-6 py-5 text-white">
          <p className="text-xs uppercase tracking-widest text-white/70">
            Sistema de Información Gerencial
          </p>
          <h1 className="text-lg font-bold">SIG EsSalud – Red Asistencial Pasco</h1>
        </div>
        <div className="p-6">
          <h2 className="mb-4 text-base font-semibold text-[#045a8f]">Iniciar sesión</h2>
          <Suspense fallback={<p className="text-sm text-[#5f7079]">Cargando…</p>}>
            <LoginForm />
          </Suspense>
          <p className="mt-6 text-xs text-[#5f7079]">
            Las cuentas las crea el administrador del sistema. Si no tiene acceso, contáctelo.
          </p>
        </div>
      </div>
    </div>
  );
}
