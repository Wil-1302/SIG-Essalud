"use client";

import { useId, useState, useTransition } from "react";
import { registrarManual, type ResultadoGuardado } from "@/app/(app)/datos/actions";
import type { Medicamento } from "@/lib/calculos";
import { CARGAS, type Destino } from "@/lib/carga/plantillas";
import { validarRegistro, type ContextoValidacion } from "@/lib/carga/validar";
import type { Establecimiento } from "@/lib/tipos";
import { IconoAlerta, IconoCheck } from "../ui/Iconos";

/** Servicios habituales (se puede escribir otro). */
const SERVICIOS = ["Medicina", "Cirugía", "Pediatría", "Gineco-obstetricia", "UCI", "Emergencia"];

const ETIQUETAS: Record<string, string> = {
  establecimiento: "Establecimiento",
  servicio: "Servicio",
  fecha: "Fecha",
  camas_totales: "Camas totales",
  camas_ocupadas: "Camas ocupadas",
  ingresos: "Ingresos",
  egresos: "Egresos",
  dias_estancia: "Días de estancia",
  codigo_medicamento: "Medicamento",
  stock_actual: "Stock actual",
  stock_minimo: "Stock mínimo",
  consumo_mensual: "Consumo mensual",
};

interface Props {
  destino: Destino;
  ctx: ContextoValidacion;
  /** Establecimientos que el usuario puede registrar. */
  establecimientos: Establecimiento[];
  medicamentos: Medicamento[];
}

export default function FormularioManual({ destino, ctx, establecimientos, medicamentos }: Props) {
  const def = CARGAS[destino];
  const id = useId();
  const inicial = () =>
    Object.fromEntries(
      def.columnas.map((c) => [
        c.id,
        c.tipo === "establecimiento"
          ? (establecimientos.length === 1 ? establecimientos[0].id : "")
          : c.tipo === "fecha"
            ? ctx.hoy
            : "",
      ]),
    );
  const [valores, setValores] = useState<Record<string, string>>(inicial);
  const [tocados, setTocados] = useState<Set<string>>(new Set());
  const [enviado, setEnviado] = useState(false);
  const [resultado, setResultado] = useState<ResultadoGuardado | null>(null);
  const [pendiente, iniciar] = useTransition();

  // Validación en vivo con las mismas reglas del servidor.
  const { errores } = validarRegistro(destino, valores, ctx);
  const errorDe = (c: string) =>
    enviado || tocados.has(c) ? errores.find((e) => e.columna === c)?.motivo : undefined;

  const cambiar = (c: string, v: string) => {
    setValores((x) => ({ ...x, [c]: v }));
    setResultado(null);
  };
  const tocar = (c: string) => setTocados((t) => new Set(t).add(c));

  const enviar = (e: React.FormEvent) => {
    e.preventDefault();
    setEnviado(true);
    if (errores.length) return;
    iniciar(async () => {
      try {
        const r = await registrarManual(destino, valores);
        setResultado(r);
        if (r.ok) {
          // Conserva establecimiento, servicio/medicamento y fecha para registrar otro.
          setValores((x) =>
            Object.fromEntries(
              def.columnas.map((c) => [c.id, ["entero", "decimal"].includes(c.tipo) ? "" : x[c.id]]),
            ),
          );
          setTocados(new Set());
          setEnviado(false);
        }
      } catch {
        setResultado({ ok: false, mensaje: "No se pudo guardar. Revise su conexión e intente de nuevo." });
      }
    });
  };

  return (
    <section className="vidrio entrada p-5" aria-labelledby={`${id}-titulo`} style={{ "--i": 1 } as React.CSSProperties}>
      <h2 id={`${id}-titulo`} className="text-base font-semibold text-white">
        Registro manual · {def.titulo}
      </h2>
      <p className="text-sm text-suave">Un registro por vez; si ya existe, se actualiza.</p>

      <form onSubmit={enviar} noValidate className="mt-4 grid gap-4 sm:grid-cols-2">
        {def.columnas.map((c) => {
          const campo = `${id}-${c.id}`;
          const error = errorDe(c.id);
          const comunes = {
            id: campo,
            name: c.id,
            value: valores[c.id],
            onBlur: () => tocar(c.id),
            "aria-invalid": !!error || undefined,
            "aria-describedby": error ? `${campo}-error` : undefined,
            disabled: pendiente,
            className: "campo h-10",
          };
          const ancho = c.tipo === "medicamento" || c.tipo === "establecimiento" ? "sm:col-span-2" : "";
          return (
            <div key={c.id} className={ancho}>
              <label htmlFor={campo} className="etiqueta">
                {ETIQUETAS[c.id] ?? c.id}
              </label>
              {c.tipo === "establecimiento" ? (
                <select {...comunes} onChange={(e) => cambiar(c.id, e.target.value)}>
                  {establecimientos.length > 1 && <option value="">— Seleccione —</option>}
                  {establecimientos.map((e) => (
                    <option key={e.id} value={e.id}>
                      {e.nombre}
                    </option>
                  ))}
                </select>
              ) : c.tipo === "medicamento" ? (
                <select {...comunes} onChange={(e) => cambiar(c.id, e.target.value)}>
                  <option value="">— Seleccione —</option>
                  {medicamentos.map((m) => (
                    <option key={m.codigo} value={m.codigo}>
                      {m.codigo} · {m.nombre}
                    </option>
                  ))}
                </select>
              ) : c.tipo === "fecha" ? (
                <input {...comunes} type="date" max={ctx.hoy} onChange={(e) => cambiar(c.id, e.target.value)} />
              ) : c.tipo === "texto" ? (
                <>
                  <input
                    {...comunes}
                    type="text"
                    list={`${id}-servicios`}
                    maxLength={80}
                    autoComplete="off"
                    onChange={(e) => cambiar(c.id, e.target.value)}
                  />
                  <datalist id={`${id}-servicios`}>
                    {SERVICIOS.map((s) => (
                      <option key={s} value={s} />
                    ))}
                  </datalist>
                </>
              ) : (
                <input
                  {...comunes}
                  type="number"
                  min={0}
                  step={c.tipo === "entero" ? 1 : "any"}
                  inputMode={c.tipo === "entero" ? "numeric" : "decimal"}
                  onChange={(e) => cambiar(c.id, e.target.value)}
                />
              )}
              {error && (
                <p id={`${campo}-error`} className="mt-1 text-xs font-medium text-peligro">
                  {error}
                </p>
              )}
            </div>
          );
        })}

        <div className="flex flex-wrap items-center gap-3 sm:col-span-2">
          <button type="submit" disabled={pendiente} className="boton boton-primario">
            {pendiente ? "Guardando…" : "Guardar registro"}
          </button>
          {enviado && errores.length > 0 && (
            <span className="text-xs text-peligro">Corrija los campos marcados.</span>
          )}
        </div>

        <div aria-live="polite" className="sm:col-span-2">
          {resultado && (
            <p
              role={resultado.ok ? "status" : "alert"}
              className={`flex items-start gap-2 rounded-xl border px-3 py-2.5 text-sm font-medium ${
                resultado.ok ? "border-ok/40 bg-ok/10 text-ok" : "border-peligro/40 bg-peligro/10 text-peligro"
              }`}
            >
              {resultado.ok ? (
                <IconoCheck className="mt-0.5 h-4 w-4 shrink-0" />
              ) : (
                <IconoAlerta className="mt-0.5 h-4 w-4 shrink-0" />
              )}
              <span>
                {resultado.mensaje}
                {!resultado.ok && resultado.errores?.map((e) => ` ${ETIQUETAS[e.columna ?? ""] ?? e.columna}: ${e.motivo}`)}
              </span>
            </p>
          )}
        </div>
      </form>
    </section>
  );
}
