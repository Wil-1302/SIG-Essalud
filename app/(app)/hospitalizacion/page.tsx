import { Suspense } from "react";
import { redirect } from "next/navigation";
import Hospitalizacion from "@/components/Hospitalizacion";
import { ErrorDatos, EsqueletoTablero, Vacio } from "@/components/ui/Estados";
import { resumirCamas } from "@/lib/calculos";
import { ROLES_DATOS } from "@/lib/carga/plantillas";
import { obtenerDatosIndicadores } from "@/lib/datos";
import { obtenerCamas, obtenerEstablecimientos } from "@/lib/datos-origen";
import { obtenerSesion } from "@/lib/sesion";
import { establecimientosVisibles } from "@/lib/vista";

export const metadata = { title: "Hospitalización · SIG EsSalud – Red Asistencial Pasco" };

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
  const [ind, est, camas] = await Promise.all([
    obtenerDatosIndicadores(sesion),
    obtenerEstablecimientos(sesion),
    obtenerCamas(sesion),
  ]);
  if (!ind.ok) return <ErrorDatos mensaje={ind.mensaje} />;
  if (!est.ok) return <ErrorDatos mensaje={est.mensaje} />;
  if (!camas.ok) return <ErrorDatos mensaje={camas.mensaje} />;

  const ocupacion = ind.datos.indicadores.find((i) => i.codigo === "ocupacion");
  const estancia = ind.datos.indicadores.find((i) => i.codigo === "estancia");
  if (!ocupacion || !estancia)
    return <Vacio titulo="Faltan los indicadores de hospitalización">Ejecute supabase/schema.sql.</Vacio>;

  return (
    <Hospitalizacion
      establecimientos={establecimientosVisibles(est.datos, sesion.perfil)}
      servicios={resumirCamas(camas.datos.registros)}
      periodo={camas.datos.periodo}
      ocupacion={ocupacion}
      estancia={estancia}
      indicadores={ind.datos}
      puedeCargar={ROLES_DATOS.includes(sesion.perfil.rol)}
    />
  );
}
