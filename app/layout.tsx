import type { Metadata } from "next";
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
        {children}

        <footer className="mt-auto border-t border-slate-200 bg-white print:hidden">
          <p className="mx-auto max-w-7xl px-4 py-3 text-xs text-[#5f7079]">
            UNDAC · Curso Sistema de Información Gerencial · Prototipo con fines académicos.
          </p>
        </footer>
      </body>
    </html>
  );
}
