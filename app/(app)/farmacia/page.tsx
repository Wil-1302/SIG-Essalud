import { Suspense } from "react";
import { redirect } from "next/navigation";
import Farmacia from "@/components/Farmacia";
import { ErrorDatos, EsqueletoTablero, Vacio } from "@/components/ui/Estados";
import { filasStock } from "@/lib/calculos";
import { ROLES_DATOS } from "@/lib/carga/plantillas";
import { obtenerDatosIndicadores } from "@/lib/datos";
import { obtenerEstablecimientos, obtenerMedicamentos, obtenerStock } from "@/lib/datos-origen";
import { obtenerSesion } from "@/lib/sesion";
import { establecimientosVisibles } from "@/lib/vista";

export const metadata = { title: "Farmacia · SIG EsSalud – Red Asistencial Pasco" };

export default function Page() {
  return (
    <Suspense fallback={<EsqueletoTablero />}>
      <Contenido />
    </Suspense>
  );
}

async function Contenido() {
  const sesion = await obtenerSesion();
  if (!sesion) redirect("/login");
  const [ind, est, med, stock] = await Promise.all([
    obtenerDatosIndicadores(sesion),
    obtenerEstablecimientos(sesion),
    obtenerMedicamentos(sesion),
    obtenerStock(sesion),
  ]);
  if (!ind.ok) return <ErrorDatos mensaje={ind.mensaje} />;
  if (!est.ok) return <ErrorDatos mensaje={est.mensaje} />;
  if (!med.ok) return <ErrorDatos mensaje={med.mensaje} />;
  if (!stock.ok) return <ErrorDatos mensaje={stock.mensaje} />;

  const disponibilidad = ind.datos.indicadores.find((i) => i.codigo === "medicamentos");
  if (!disponibilidad)
    return <Vacio titulo="Falta el indicador de disponibilidad">Ejecute supabase/schema.sql.</Vacio>;

  return (
    <Farmacia
      establecimientos={establecimientosVisibles(est.datos, sesion.perfil)}
      filas={filasStock(stock.datos.registros, med.datos)}
      periodo={stock.datos.periodo}
      disponibilidad={disponibilidad}
      indicadores={ind.datos}
      puedeCargar={ROLES_DATOS.includes(sesion.perfil.rol)}
    />
  );
}
