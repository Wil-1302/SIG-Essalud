import { Suspense } from "react";
import { redirect } from "next/navigation";
import Reportes from "@/components/Reportes";
import { Cargando, ErrorDatos } from "@/components/ui/Estados";
import { obtenerDatosIndicadores } from "@/lib/datos";
import { obtenerSesion } from "@/lib/sesion";

export const metadata = { title: "Reportes · SIG EsSalud – Red Asistencial Pasco" };

export default function Page() {
  return (
    <Suspense fallback={<Cargando texto="Cargando reportes…" />}>
      <ContenidoReportes />
    </Suspense>
  );
}

async function ContenidoReportes() {
  const sesion = await obtenerSesion();
  if (!sesion) redirect("/login");
  const r = await obtenerDatosIndicadores(sesion);
  if (!r.ok) return <ErrorDatos mensaje={r.mensaje} />;
  return <Reportes datos={r.datos} />;
}
