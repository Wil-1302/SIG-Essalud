import { Suspense } from "react";
import { redirect } from "next/navigation";
import Tablero from "@/components/Tablero";
import { ErrorDatos, EsqueletoTablero } from "@/components/ui/Estados";
import { obtenerDatosIndicadores } from "@/lib/datos";
import { obtenerSesion } from "@/lib/sesion";

export default function Page() {
  return (
    <Suspense fallback={<EsqueletoTablero />}>
      <ContenidoTablero />
    </Suspense>
  );
}

async function ContenidoTablero() {
  const sesion = await obtenerSesion();
  if (!sesion) redirect("/login");
  const r = await obtenerDatosIndicadores(sesion);
  if (!r.ok) return <ErrorDatos mensaje={r.mensaje} />;
  const { perfil } = sesion;
  return (
    <Tablero
      datos={r.datos}
      restringidoA={perfil.rol === "operativo" ? perfil.establecimientoNombre : undefined}
    />
  );
}
