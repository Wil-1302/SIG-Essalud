import type { Metadata } from "next";
import Navbar from "@/components/Navbar";
import "./globals.css";

export const metadata: Metadata = {
  title: "SIG EsSalud – Red Asistencial Pasco",
  description:
    "Prototipo académico de Sistema de Información Gerencial (UNDAC). Datos demostrativos.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="es" className="h-full antialiased">
      <body className="flex min-h-full flex-col bg-slate-50 text-slate-800 print:bg-white">
        <header className="bg-[#045a8f] text-white print:hidden">
          <div className="mx-auto max-w-7xl px-4 py-4">
            <p className="text-xs uppercase tracking-widest text-white/70">
              Sistema de Información Gerencial
            </p>
            <h1 className="text-xl font-bold sm:text-2xl">SIG EsSalud – Red Asistencial Pasco</h1>
          </div>
          <Navbar />
        </header>

        <div role="note" className="border-b border-amber-200 bg-amber-50 print:hidden">
          <p className="mx-auto max-w-7xl px-4 py-2 text-sm font-medium text-amber-900">
            ⚠ Prototipo académico con datos demostrativos. No usa datos reales de pacientes.
          </p>
        </div>

        <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-6 print:max-w-none print:p-0">{children}</main>

        <footer className="border-t border-slate-200 bg-white print:hidden">
          <p className="mx-auto max-w-7xl px-4 py-3 text-xs text-[#5f7079]">
            UNDAC · Curso Sistema de Información Gerencial · Prototipo con fines académicos.
          </p>
        </footer>
      </body>
    </html>
  );
}
