"use client";

import { useState, useTransition } from "react";
import { actualizarUsuario, type ResultadoAccion } from "@/app/(app)/administracion/actions";
import { ROLES, type Establecimiento, type Rol } from "@/lib/tipos";
import { MensajeAccion, type UsuarioAdmin } from "./PanelAdministracion";

const campo =
  "campo h-9 py-1.5";

interface Props {
  yo: string;
  usuarios: UsuarioAdmin[];
  establecimientos: Establecimiento[];
}

export default function UsuariosAdmin({ yo, usuarios, establecimientos }: Props) {
  return (
    <section className="space-y-3">
      <div className="vidrio border-marca-celeste/25 p-4 text-sm text-suave">
        <p className="font-semibold text-white">¿Cómo dar de alta a un usuario?</p>
        <p className="mt-1">
          Las altas se hacen en el panel de Supabase: <strong>Authentication → Users → Add user →
          Create new user</strong> (marque <em>Auto Confirm User</em>). Al crearlo aparece aquí con
          rol <strong>Operativo</strong> y sin establecimiento: asígnele rol y establecimiento y
          presione Guardar.
        </p>
      </div>

      <div className="vidrio tabla-contenedor entrada">
        <table className="tabla min-w-[860px]">
          <thead>
            <tr>
              <th scope="col">Nombre</th>
              <th scope="col">Correo</th>
              <th scope="col">Rol</th>
              <th scope="col">Establecimiento</th>
              <th scope="col">Estado</th>
              <th scope="col"><span className="sr-only">Acciones</span></th>
            </tr>
          </thead>
          <tbody>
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
                <td colSpan={6} className="py-10 text-center text-suave">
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
    <tr className={activo ? "" : "opacity-60"}>
      <td className="font-medium">
        {usuario.nombre}
        {esYo && <span className="ml-1 text-xs font-normal text-suave">(usted)</span>}
      </td>
      <td >{usuario.correo ?? "—"}</td>
      <td >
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
      <td >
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
      <td >
        <label
          className="inline-flex items-center gap-2"
          title={esYo ? "No puede desactivar su propia cuenta" : undefined}
        >
          <input
            type="checkbox"
            checked={activo}
            onChange={(e) => setActivo(e.target.checked)}
            disabled={esYo || guardando}
            className="h-4 w-4 accent-ok"
          />
          <span className={activo ? "text-ok" : "text-peligro"}>
            {activo ? "Activo" : "Inactivo"}
          </span>
        </label>
      </td>
      <td >
        <button
          type="button"
          onClick={guardar}
          disabled={!cambiado || guardando}
          className="boton boton-primario px-3 py-1.5 text-xs"
        >
          {guardando ? "Guardando…" : "Guardar"}
        </button>
        <MensajeAccion r={resultado} />
      </td>
    </tr>
  );
}
