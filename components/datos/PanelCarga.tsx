"use client";

import { useId, useRef, useState, useTransition } from "react";
import {
  confirmarCarga,
  previsualizarCarga,
  type ResultadoGuardado,
  type VistaPrevia,
} from "@/app/(app)/datos/actions";
import { formatearNumero } from "@/lib/indicadores";
import { CARGAS, NOMBRE_FUENTE, rutaPlantilla, type Destino, type Fuente } from "@/lib/carga/plantillas";
import { LIMITE_BYTES } from "@/lib/carga/validar";
import { IconoAlerta, IconoCheck, IconoDescarga, IconoSubir } from "../ui/Iconos";
import { descargarErrores } from "./errores-csv";

const MAX_ERRORES_VISIBLES = 200;

/** "1 fila" / "2 filas" */
const plural = (n: number, uno: string, varios: string) => `${formatearNumero(n)} ${n === 1 ? uno : varios}`;

export default function PanelCarga({ destino }: { destino: Destino }) {
  const def = CARGAS[destino];
  const id = useId();
  const entrada = useRef<HTMLInputElement>(null);
  const [fuente, setFuente] = useState<Fuente>(def.fuentes[0]);
  const [archivo, setArchivo] = useState<File | null>(null);
  const [vista, setVista] = useState<VistaPrevia | null>(null);
  const [resultado, setResultado] = useState<ResultadoGuardado | null>(null);
  const [errorLocal, setErrorLocal] = useState<string | null>(null);
  const [arrastrando, setArrastrando] = useState(false);
  const [pendiente, iniciar] = useTransition();
  const [accion, setAccion] = useState<"validar" | "guardar" | null>(null);

  const formulario = (f: File) => {
    const fd = new FormData();
    fd.set("destino", destino);
    fd.set("fuente", fuente);
    fd.set("archivo", f);
    return fd;
  };

  const elegir = (f: File | undefined) => {
    setResultado(null);
    setVista(null);
    setErrorLocal(null);
    if (!f) return;
    if (!/\.csv$/i.test(f.name)) return setErrorLocal("Solo se aceptan archivos .csv.");
    if (f.size > LIMITE_BYTES) return setErrorLocal("El archivo supera el límite de 2 MB.");
    setArchivo(f);
    setAccion("validar");
    iniciar(async () => {
      try {
        setVista(await previsualizarCarga(formulario(f)));
      } catch {
        setErrorLocal("No se pudo validar el archivo. Revise su conexión e intente de nuevo.");
      }
    });
  };

  const confirmar = () => {
    if (!archivo) return;
    setAccion("guardar");
    iniciar(async () => {
      try {
        const r = await confirmarCarga(formulario(archivo));
        setResultado(r);
        if (r.ok) {
          setVista(null);
          setArchivo(null);
          if (entrada.current) entrada.current.value = "";
        }
      } catch {
        setResultado({ ok: false, mensaje: "No se pudo guardar la carga. Revise su conexión e intente de nuevo." });
      }
    });
  };

  const cancelar = () => {
    setVista(null);
    setArchivo(null);
    setErrorLocal(null);
    if (entrada.current) entrada.current.value = "";
  };

  return (
    <section className="vidrio entrada space-y-5 p-5" aria-labelledby={`${id}-titulo`}>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 id={`${id}-titulo`} className="text-base font-semibold text-white">
            Cargar archivo CSV · {def.titulo}
          </h2>
          <p className="text-sm text-suave">
            UTF-8, separado por comas o punto y coma, hasta 2 MB y 5,000 filas.
          </p>
        </div>
        <a href={rutaPlantilla(destino)} download className="boton boton-secundario">
          <IconoDescarga className="h-4 w-4" />
          Descargar plantilla CSV
        </a>
      </div>

      <details className="rounded-xl border border-white/10 bg-white/[0.03] px-4 py-3 text-sm">
        <summary className="cursor-pointer font-medium text-marca-claro">
          Columnas de la plantilla ({def.columnas.length}, todas obligatorias)
        </summary>
        <dl className="mt-3 grid gap-x-4 gap-y-1.5 sm:grid-cols-[auto_1fr]">
          {def.columnas.map((c) => (
            <div key={c.id} className="contents">
              <dt className="font-mono text-xs text-white">{c.id}</dt>
              <dd className="text-suave">{c.descripcion}</dd>
            </div>
          ))}
        </dl>
      </details>

      {def.fuentes.length > 1 && (
        <fieldset>
          <legend className="etiqueta">Sistema de origen</legend>
          <div className="flex gap-1 rounded-xl border border-white/10 bg-white/5 p-1 sm:inline-flex">
            {def.fuentes.map((f) => (
              <button
                key={f}
                type="button"
                aria-pressed={fuente === f}
                onClick={() => setFuente(f)}
                disabled={pendiente}
                className={`boton px-4 py-1.5 ${fuente === f ? "boton-primario" : "text-suave hover:text-white"}`}
              >
                {NOMBRE_FUENTE[f]}
              </button>
            ))}
          </div>
        </fieldset>
      )}

      {/* Área de arrastrar y soltar (también se puede elegir con teclado) */}
      <label
        htmlFor={`${id}-archivo`}
        onDragOver={(e) => {
          e.preventDefault();
          setArrastrando(true);
        }}
        onDragLeave={() => setArrastrando(false)}
        onDrop={(e) => {
          e.preventDefault();
          setArrastrando(false);
          elegir(e.dataTransfer.files[0]);
        }}
        className={`flex cursor-pointer flex-col items-center justify-center gap-2 rounded-2xl border-2 border-dashed px-6 py-8 text-center transition-colors focus-within:outline focus-within:outline-2 focus-within:outline-marca-celeste ${
          arrastrando ? "border-marca-celeste bg-marca-celeste/10" : "border-white/20 hover:border-marca-celeste/60"
        }`}
      >
        <IconoSubir className={`h-8 w-8 text-marca-celeste ${pendiente && accion === "validar" ? "animate-pulse" : ""}`} />
        <span className="font-medium text-white">
          {archivo ? archivo.name : "Arrastre aquí su archivo CSV"}
        </span>
        <span className="text-sm text-suave">o haga clic para elegirlo</span>
        <input
          ref={entrada}
          id={`${id}-archivo`}
          type="file"
          accept=".csv,text/csv"
          className="sr-only"
          disabled={pendiente}
          onChange={(e) => elegir(e.target.files?.[0])}
        />
      </label>

      <div aria-live="polite" className="space-y-4">
        {pendiente && (
          <p className="text-sm text-suave" role="status">
            {accion === "validar" ? "Validando el archivo en el servidor…" : "Guardando la carga…"}
          </p>
        )}
        {errorLocal && <Aviso error>{errorLocal}</Aviso>}
        {vista && !pendiente && (
          <VistaPreviaCarga
            vista={vista}
            destino={destino}
            onConfirmar={confirmar}
            onCancelar={cancelar}
            pendiente={pendiente}
          />
        )}
        {resultado && !pendiente && <ResultadoCarga r={resultado} destino={destino} />}
      </div>
    </section>
  );
}

function Aviso({ error = false, children }: { error?: boolean; children: React.ReactNode }) {
  return (
    <p
      role={error ? "alert" : "status"}
      className={`flex items-start gap-2 rounded-xl border px-3 py-2.5 text-sm font-medium ${
        error ? "border-peligro/40 bg-peligro/10 text-peligro" : "border-ok/40 bg-ok/10 text-ok"
      }`}
    >
      {error ? <IconoAlerta className="mt-0.5 h-4 w-4 shrink-0" /> : <IconoCheck className="mt-0.5 h-4 w-4 shrink-0" />}
      <span>{children}</span>
    </p>
  );
}

function VistaPreviaCarga({
  vista,
  destino,
  onConfirmar,
  onCancelar,
  pendiente,
}: {
  vista: VistaPrevia;
  destino: Destino;
  onConfirmar: () => void;
  onCancelar: () => void;
  pendiente: boolean;
}) {
  if (!vista.ok)
    return (
      <div className="space-y-3">
        <Aviso error>
          Archivo rechazado: {vista.mensaje ?? "no se pudo leer el archivo."}
        </Aviso>
        <button type="button" onClick={onCancelar} className="boton boton-secundario">
          Elegir otro archivo
        </button>
      </div>
    );

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2 text-sm">
        <span className="font-semibold text-white">Vista previa: {vista.archivo}</span>
        <span className="pastilla pastilla-na">{plural(vista.total, "fila", "filas")}</span>
        <span className="pastilla pastilla-verde">{plural(vista.validas, "válida", "válidas")}</span>
        <span className={`pastilla ${vista.invalidas ? "pastilla-rojo" : "pastilla-na"}`}>
          {plural(vista.invalidas, "con errores", "con errores")}
        </span>
        {vista.separador && (
          <span className="text-xs text-tenue">
            Separador: {vista.separador === ";" ? "punto y coma" : "coma"}
          </span>
        )}
      </div>

      <div className="vidrio tabla-contenedor max-h-72">
        <table className="tabla min-w-[640px] text-xs">
          <caption className="sr-only">Primeras filas del archivo</caption>
          <thead>
            <tr>
              <th scope="col">Fila</th>
              {vista.encabezados.map((h, i) => (
                <th key={i} scope="col">{h}</th>
              ))}
              <th scope="col">Estado</th>
            </tr>
          </thead>
          <tbody>
            {vista.muestra.map((m) => (
              <tr key={m.fila}>
                <td className="tabular-nums text-suave">{m.fila}</td>
                {vista.encabezados.map((_, i) => (
                  <td key={i}>{m.valores[i] ?? ""}</td>
                ))}
                <td>
                  <span className={`pastilla ${m.valida ? "pastilla-verde" : "pastilla-rojo"}`}>
                    {m.valida ? "Válida" : "Con errores"}
                  </span>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {vista.errores.length > 0 && (
        <div className="space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-sm font-semibold text-peligro">
              Errores por fila
              {vista.errores.length > MAX_ERRORES_VISIBLES &&
                ` (se muestran ${MAX_ERRORES_VISIBLES} de ${formatearNumero(vista.errores.length)})`}
            </h3>
            <button
              type="button"
              onClick={() => descargarErrores(vista.errores, destino)}
              className="boton boton-secundario px-3 py-1.5 text-xs"
            >
              <IconoDescarga className="h-4 w-4" />
              Descargar errores (CSV)
            </button>
          </div>
          <div className="vidrio tabla-contenedor max-h-64">
            <table className="tabla min-w-[560px] text-xs">
              <caption className="sr-only">Errores encontrados por fila</caption>
              <thead>
                <tr>
                  <th scope="col">Fila</th>
                  <th scope="col">Columna</th>
                  <th scope="col">Valor</th>
                  <th scope="col">Motivo</th>
                </tr>
              </thead>
              <tbody>
                {vista.errores.slice(0, MAX_ERRORES_VISIBLES).map((e, i) => (
                  <tr key={i}>
                    <td className="tabular-nums">{e.fila ?? "—"}</td>
                    <td className="font-mono">{e.columna ?? "—"}</td>
                    <td className="max-w-40 truncate">{e.valor || "—"}</td>
                    <td className="text-peligro">{e.motivo}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      <div className="flex flex-wrap items-center gap-3">
        <button type="button" onClick={onConfirmar} disabled={pendiente} className="boton boton-primario">
          <IconoCheck className="h-4 w-4" />
          Confirmar carga
        </button>
        <button type="button" onClick={onCancelar} disabled={pendiente} className="boton boton-secundario">
          Cancelar
        </button>
        <p className="text-xs text-tenue">
          {vista.validas === 0
            ? "Ninguna fila es válida: la carga quedará registrada como rechazada."
            : vista.invalidas
              ? `Se guardarán ${plural(vista.validas, "fila válida", "filas válidas")}; ${plural(vista.invalidas, "fila con errores se rechaza", "filas con errores se rechazan")}.`
              : "Nada se guarda hasta que confirme."}
        </p>
      </div>
    </div>
  );
}

function ResultadoCarga({ r, destino }: { r: ResultadoGuardado; destino: Destino }) {
  if (!r.ok) return <Aviso error>{r.mensaje}</Aviso>;
  return (
    <div className="space-y-3">
      <Aviso error={r.filasOk === 0}>{r.mensaje}</Aviso>
      <div className="flex flex-wrap items-center gap-2 text-sm">
        <span className="pastilla pastilla-verde">{plural(r.filasOk ?? 0, "guardada", "guardadas")}</span>
        <span className={`pastilla ${r.filasRechazadas ? "pastilla-rojo" : "pastilla-na"}`}>
          {plural(r.filasRechazadas ?? 0, "rechazada", "rechazadas")}
        </span>
        {!!r.errores?.length && (
          <button
            type="button"
            onClick={() => descargarErrores(r.errores!, destino)}
            className="boton boton-secundario px-3 py-1.5 text-xs"
          >
            <IconoDescarga className="h-4 w-4" />
            Descargar CSV de errores
          </button>
        )}
      </div>
    </div>
  );
}
