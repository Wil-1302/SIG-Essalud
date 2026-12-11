import type { Metadata, Viewport } from "next";
import "./globals.css";

const urlBase = process.env.VERCEL_PROJECT_PRODUCTION_URL
  ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`
  : "http://localhost:3000";

export const metadata: Metadata = {
  metadataBase: new URL(urlBase),
  title: "SIG EsSalud – Red Asistencial Pasco",
  description:
    "Prototipo académico de Sistema de Información Gerencial (UNDAC) para la Red Asistencial Pasco. Datos demostrativos.",
  applicationName: "SIG EsSalud – Red Asistencial Pasco",
  openGraph: {
    title: "SIG EsSalud – Red Asistencial Pasco",
    description: "Prototipo académico (UNDAC) con datos demostrativos.",
    locale: "es_PE",
    type: "website",
    images: [{ url: "/logo-essalud.png", width: 980, height: 603, alt: "Logo de EsSalud" }],
  },
};

export const viewport: Viewport = {
  themeColor: "#040b1a",
  colorScheme: "dark",
};

/** Aplica el estado de la barra lateral antes de pintar (evita saltos de diseño). */
const scriptBarraLateral = `try{if(localStorage.getItem("sig-sidebar")==="colapsada")document.documentElement.dataset.sidebar="colapsada"}catch(e){}`;

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="es" className="h-full antialiased" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: scriptBarraLateral }} />
      </head>
      <body className="flex min-h-full flex-col">
        <a
          href="#contenido"
          className="sr-only z-[100] rounded-lg bg-marca px-4 py-2 font-semibold text-white focus:not-sr-only focus:fixed focus:left-4 focus:top-4"
        >
          Saltar al contenido
        </a>
        <div className="aurora" aria-hidden="true">
          <div className="blob blob-1" />
          <div className="blob blob-2" />
          <div className="blob blob-3" />
        </div>
        {children}
      </body>
    </html>
  );
}
