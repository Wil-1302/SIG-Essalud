"use client";

import { useState, useTransition } from "react";
import { actualizarUsuario, type ResultadoAccion } from "@/app/(app)/administracion/actions";
import { ROLES, type Establecimiento, type Rol } from "@/lib/tipos";
import { MensajeAccion, type UsuarioAdmin } from "./PanelAdministracion";

const campo =
  "w-full rounded-md border border-slate-300 bg-white px-2 py-1.5 text-sm focus:border-[#0093d0] focus:outline-none focus:ring-2 focus:ring-[#0093d0]/30 disabled:bg-slate-100 disabled:text-slate-500";

interface Props {
  yo: string;
  usuarios: UsuarioAdmin[];
  establecimientos: Establecimiento[];
}

export default function UsuariosAdmin({ yo, usuarios, establecimientos }: Props) {
  return (
    <section className="space-y-3">
      <div className="rounded-lg border border-[#0093d0]/30 bg-[#e7f5fc] p-4 text-sm text-slate-700">
        <p className="font-semibold text-[#045a8f]">¿Cómo dar de alta a un usuario?</p>
        <p className="mt-1">
          Las altas se hacen en el panel de Supabase: <strong>Authentication → Users → Add user →
          Create new user</strong> (marque <em>Auto Confirm User</em>). Al crearlo aparece aquí con
          rol <strong>Operativo</strong> y sin establecimiento: asígnele rol y establecimiento y
          presione Guardar.
        </p>
      </div>

      <div className="overflow-x-auto rounded-lg border border-slate-200 bg-white shadow-sm">
        <table className="w-full min-w-[860px] text-sm">
          <thead className="bg-[#e7f5fc] text-left text-xs uppercase tracking-wide text-[#045a8f]">
            <tr>
              <th className="px-3 py-2 font-semibold">Nombre</th>
              <th className="px-3 py-2 font-semibold">Correo</th>
              <th className="px-3 py-2 font-semibold">Rol</th>
              <th className="px-3 py-2 font-semibold">Establecimiento</th>
              <th className="px-3 py-2 font-semibold">Estado</th>
              <th className="px-3 py-2 font-semibold" />
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {usuarios.map((u) => (
              <FilaUsuario
                // Clave estable: tras guardar, la fila conserva el mensaje de resultado.
                key={u.id}
                usuario={u}
                esYo={u.id === yo}
                establecimientos={establecimientos}
              />
            ))}
            {usuarios.length === 0 && (
              <tr>
                <td colSpan={6} className="px-4 py-6 text-center text-[#5f7079]">
                  No hay usuarios registrados.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </section>
  );
}

function FilaUsuario({
  usuario,
  esYo,
  establecimientos,
}: {
  usuario: UsuarioAdmin;
  esYo: boolean;
  establecimientos: Establecimiento[];
}) {
  const [rol, setRol] = useState<Rol>(usuario.rol);
  const [est, setEst] = useState(usuario.establecimientoId ?? "");
  const [activo, setActivo] = useState(usuario.activo);
  const [resultado, setResultado] = useState<ResultadoAccion | null>(null);
  const [guardando, iniciar] = useTransition();

  const cambiado =
    rol !== usuario.rol || est !== (usuario.establecimientoId ?? "") || activo !== usuario.activo;

  const guardar = () =>
    iniciar(async () => {
      setResultado(null);
      try {
        setResultado(
          await actualizarUsuario({ id: usuario.id, rol, establecimientoId: est || null, activo }),
        );
      } catch {
        setResultado({ ok: false, mensaje: "No se pudo conectar con el servidor. Inténtelo de nuevo." });
      }
    });

  return (
    <tr className={activo ? "" : "bg-slate-50 text-slate-500"}>
      <td className="px-3 py-2 font-medium">
        {usuario.nombre}
        {esYo && <span className="ml-1 text-xs font-normal text-[#5f7079]">(usted)</span>}
      </td>
      <td className="px-3 py-2">{usuario.correo ?? "—"}</td>
      <td className="px-3 py-2">
        <select
          aria-label={`Rol de ${usuario.nombre}`}
          value={rol}
          onChange={(e) => setRol(e.target.value as Rol)}
          disabled={esYo || guardando}
          title={esYo ? "No puede quitarse a sí mismo el rol de administrador" : undefined}
          className={campo}
        >
          {ROLES.map((r) => (
            <option key={r.id} value={r.id}>
              {r.nombre}
            </option>
          ))}
        </select>
      </td>
      <td className="px-3 py-2">
        <select
          aria-label={`Establecimiento de ${usuario.nombre}`}
          value={est}
          onChange={(e) => setEst(e.target.value)}
          disabled={guardando}
          className={campo}
        >
          <option value="">— Sin asignar —</option>
          {establecimientos.map((e) => (
            <option key={e.id} value={e.id}>
              {e.nombre}
            </option>
          ))}
        </select>
      </td>
      <td className="px-3 py-2">
        <label
          className="inline-flex items-center gap-2"
          title={esYo ? "No puede desactivar su propia cuenta" : undefined}
        >
          <input
            type="checkbox"
            checked={activo}
            onChange={(e) => setActivo(e.target.checked)}
            disabled={esYo || guardando}
            className="h-4 w-4 accent-[#2a7a58]"
          />
          <span className={activo ? "text-[#2a7a58]" : "text-[#c1443a]"}>
            {activo ? "Activo" : "Inactivo"}
          </span>
        </label>
      </td>
      <td className="px-3 py-2">
        <button
          type="button"
          onClick={guardar}
          disabled={!cambiado || guardando}
          className="rounded-md bg-[#045a8f] px-3 py-1.5 text-xs font-medium text-white hover:bg-[#0093d0] disabled:cursor-not-allowed disabled:opacity-40"
        >
          {guardando ? "Guardando…" : "Guardar"}
        </button>
        <MensajeAccion r={resultado} />
      </td>
    </tr>
  );
}
