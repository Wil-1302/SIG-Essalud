import { Suspense } from "react";
import { redirect } from "next/navigation";
import ModuloDatos from "@/components/datos/ModuloDatos";
import { AccesoDenegado, ErrorDatos, EsqueletoTabla, Vacio } from "@/components/ui/Estados";
import { destinosPermitidos, ROLES_DATOS } from "@/lib/carga/plantillas";
import { hoyLima } from "@/lib/carga/validar";
import { obtenerCargas, obtenerEstablecimientos, obtenerMedicamentos } from "@/lib/datos-origen";
import { obtenerSesion } from "@/lib/sesion";

export const metadata = { title: "Datos · SIG EsSalud – Red Asistencial Pasco" };

export default function Page() {
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold text-white sm:text-3xl">Datos</h1>
        <p className="text-sm text-suave">
          Carga de datos de ESSI, SES, SAP, el Gestor de Camas y Personal. Los indicadores se
          calculan automáticamente al guardar.
        </p>
      </div>
      <Suspense fallback={<EsqueletoTabla texto="Cargando el módulo de datos…" />}>
        <ContenidoDatos />
      </Suspense>
    </div>
  );
}

async function ContenidoDatos() {
  const sesion = await obtenerSesion();
  if (!sesion) redirect("/login");
  const { perfil } = sesion;
  // Protección en el servidor (además del menú y de RLS en la base de datos).
  if (!ROLES_DATOS.includes(perfil.rol))
    return (
      <AccesoDenegado mensaje="Esta sección es para el responsable de datos, el administrador y el personal operativo." />
    );
  if (perfil.rol === "operativo" && !perfil.establecimientoId)
    return (
      <Vacio titulo="Su usuario no tiene un establecimiento asignado">
        Para registrar datos, pida al administrador que le asigne su establecimiento.
      </Vacio>
    );

  const [est, med, cargas] = await Promise.all([
    obtenerEstablecimientos(sesion),
    obtenerMedicamentos(sesion),
    obtenerCargas(sesion),
  ]);
  if (!est.ok) return <ErrorDatos mensaje={est.mensaje} />;
  if (!med.ok) return <ErrorDatos mensaje={med.mensaje} />;
  if (!cargas.ok) return <ErrorDatos mensaje={cargas.mensaje} />;

  return (
    <ModuloDatos
      rol={perfil.rol}
      destinos={destinosPermitidos(perfil.rol)}
      establecimientoUsuario={perfil.establecimientoId}
      establecimientos={est.datos.filter((e) => e.id !== "red")}
      medicamentos={med.datos}
      cargas={cargas.datos}
      hoy={hoyLima()}
      verUsuarios={perfil.rol === "administrador"}
    />
  );
}
