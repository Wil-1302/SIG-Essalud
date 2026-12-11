import { Suspense } from "react";
import { redirect } from "next/navigation";
import PanelAdministracion, {
  type EventoAuditoria,
  type IndicadorAdmin,
  type UsuarioAdmin,
} from "@/components/admin/PanelAdministracion";
import { AccesoDenegado, Cargando, ErrorDatos } from "@/components/ui/Estados";
import { aIndicador } from "@/lib/datos";
import { obtenerSesion } from "@/lib/sesion";
import type { Nivel, Rol, Sentido } from "@/lib/tipos";

export const metadata = { title: "Administración · SIG EsSalud – Red Asistencial Pasco" };

export default function Page() {
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold text-white sm:text-3xl">Administración</h1>
        <p className="text-sm text-suave">
          Usuarios y perfiles de acceso, metas de los indicadores y registro de auditoría.
        </p>
      </div>
      <Suspense fallback={<Cargando />}>
        <ContenidoAdministracion />
      </Suspense>
    </div>
  );
}

async function ContenidoAdministracion() {
  const sesion = await obtenerSesion();
  if (!sesion) redirect("/login");
  // Protección en el servidor (además del menú y de RLS en la base de datos).
  if (sesion.perfil.rol !== "administrador") return <AccesoDenegado />;

  const { supabase } = sesion;
  const [perfiles, establecimientos, indicadores, auditoria] = await Promise.all([
    supabase
      .from("perfiles")
      .select("id, nombre, correo, rol, establecimiento_id, activo")
      .order("nombre")
      .returns<
        { id: string; nombre: string; correo: string | null; rol: Rol; establecimiento_id: string | null; activo: boolean }[]
      >(),
    supabase
      .from("establecimientos")
      .select("id, nombre, abreviatura")
      .order("orden")
      .returns<{ id: string; nombre: string; abreviatura: string }[]>(),
    supabase
      .from("indicadores")
      .select("id, codigo, nombre, formula, unidad, decimales, meta, umbral_alerta, sentido, frecuencia, nivel")
      .order("id")
      .returns<
        {
          id: number; codigo: string; nombre: string; formula: string; unidad: string; decimales: number;
          meta: number; umbral_alerta: number; sentido: Sentido; frecuencia: string; nivel: Nivel;
        }[]
      >(),
    supabase
      .from("auditoria")
      .select("id, fecha, accion, tabla, detalle, perfiles(nombre, correo)")
      .order("fecha", { ascending: false })
      .limit(100)
      .returns<
        {
          id: number; fecha: string; accion: string; tabla: string | null;
          detalle: Record<string, unknown>; perfiles: { nombre: string; correo: string | null } | null;
        }[]
      >(),
  ]);

  const error = perfiles.error ?? establecimientos.error ?? indicadores.error ?? auditoria.error;
  if (error) return <ErrorDatos mensaje={error.message} />;

  const usuarios: UsuarioAdmin[] = (perfiles.data ?? []).map((p) => ({
    id: p.id,
    nombre: p.nombre,
    correo: p.correo,
    rol: p.rol,
    establecimientoId: p.establecimiento_id,
    activo: p.activo,
  }));
  const inds: IndicadorAdmin[] = (indicadores.data ?? []).map((f) => ({ id: f.id, ...aIndicador(f) }));
  const eventos: EventoAuditoria[] = (auditoria.data ?? []).map((a) => ({
    id: a.id,
    fecha: a.fecha,
    accion: a.accion,
    tabla: a.tabla,
    detalle: a.detalle ?? {},
    usuario: a.perfiles,
  }));

  return (
    <PanelAdministracion
      yo={sesion.perfil.id}
      usuarios={usuarios}
      establecimientos={(establecimientos.data ?? []).map((e) => ({
        id: e.id,
        nombre: e.nombre,
        corto: e.abreviatura,
      }))}
      indicadores={inds}
      auditoria={eventos}
    />
  );
}
