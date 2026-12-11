import { Suspense } from "react";
import { redirect } from "next/navigation";
import Reportes from "@/components/Reportes";
import { Cargando, ErrorDatos } from "@/components/ui/Estados";
import { filasPersonal, filasStock, resumirCamas } from "@/lib/calculos";
import { ROLES_DATOS } from "@/lib/carga/plantillas";
import { obtenerDatosIndicadores } from "@/lib/datos";
import {
  obtenerCamas,
  obtenerEstablecimientos,
  obtenerMedicamentos,
  obtenerPersonal,
  obtenerStock,
} from "@/lib/datos-origen";
import { obtenerSesion } from "@/lib/sesion";
import { establecimientosVisibles } from "@/lib/vista";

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
  const [ind, est, camas, med, stock, personal] = await Promise.all([
    obtenerDatosIndicadores(sesion),
    obtenerEstablecimientos(sesion),
    obtenerCamas(sesion),
    obtenerMedicamentos(sesion),
    obtenerStock(sesion),
    obtenerPersonal(sesion),
  ]);
  for (const r of [ind, est, camas, med, stock, personal]) if (!r.ok) return <ErrorDatos mensaje={r.mensaje} />;
  if (!ind.ok || !est.ok || !camas.ok || !med.ok || !stock.ok || !personal.ok) return null;

  return (
    <Reportes
      datos={ind.datos}
      establecimientos={establecimientosVisibles(est.datos, sesion.perfil)}
      servicios={resumirCamas(camas.datos.registros)}
      periodoCamas={camas.datos.periodo}
      stock={filasStock(stock.datos.registros, med.datos)}
      periodoStock={stock.datos.periodo}
      personal={filasPersonal(personal.datos.registros)}
      periodoPersonal={personal.datos.periodo}
      puedeCargar={ROLES_DATOS.includes(sesion.perfil.rol)}
    />
  );
}
