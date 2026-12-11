// Genera los datos semilla de supabase/schema.sql a partir de data/kpis.ts.
// Uso: node scripts/generar-semilla.mjs
// Reemplaza el bloque entre los marcadores "-- <semilla>" y "-- </semilla>".
//
// Node 22.6+ ejecuta los .ts importados quitando los tipos (type stripping).

import { readFileSync, writeFileSync } from "node:fs";
import { KPIS, ESTABLECIMIENTOS, MESES } from "../data/kpis.ts";
import { serieEn } from "../lib/indicadores.ts";

const RUTA = new URL("../supabase/schema.sql", import.meta.url);

const q = (t) => `'${String(t).replace(/'/g, "''")}'`;

const TIPO = { red: "red", "h2-pasco": "hospital", "h1-oxapampa": "hospital", "cap-postas": "primer_nivel" };

// MESES va de "Dic 25" a "Nov 26": el primer periodo es 2025-12-01.
const periodos = MESES.map((_, i) => {
  const d = new Date(Date.UTC(2025, 11 + i, 1));
  return d.toISOString().slice(0, 10);
});

const establecimientos = ESTABLECIMIENTOS.map(
  (e, i) => `  (${q(e.id)}, ${q(e.nombre)}, ${q(e.corto)}, ${q(TIPO[e.id])}, ${i + 1})`,
).join(",\n");

const indicadores = KPIS.map(
  (k) =>
    `  (${[k.codigo, k.nombre, k.formula, k.unidad].map(q).join(", ")}, ${k.decimales}, ${k.meta}, ${k.umbralAlerta}, ${q(k.sentido)}, ${q(k.frecuencia)}, ${q(k.nivel)})`,
).join(",\n");

const filas = [];
for (const k of KPIS) {
  for (const e of ESTABLECIMIENTOS) {
    const serie = serieEn(k, e.id);
    if (!serie) continue; // no aplica (p. ej. camas en CAP/postas)
    serie.forEach((valor, i) => {
      // Solo el último valor de la Red de los indicadores 1–3 viene del trabajo.
      const origen =
        k.origen === "trabajo" && e.id === "red" && i === serie.length - 1 ? "trabajo" : "simulado";
      filas.push(`  (${q(k.codigo)}, ${q(e.id)}, ${q(periodos[i])}, ${valor}, ${q(origen)})`);
    });
  }
}

const bloque = `-- <semilla>
-- Bloque generado por scripts/generar-semilla.mjs a partir de data/kpis.ts.
-- No editar a mano: volver a ejecutar el script.
-- ON CONFLICT DO NOTHING: re-ejecutar el esquema no pisa cambios hechos
-- desde la aplicación (metas, umbrales, mediciones cargadas).

insert into public.establecimientos (id, nombre, abreviatura, tipo, orden) values
${establecimientos}
on conflict (id) do nothing;

insert into public.indicadores
  (codigo, nombre, formula, unidad, decimales, meta, umbral_alerta, sentido, frecuencia, nivel)
values
${indicadores}
on conflict (codigo) do nothing;

-- ${filas.length} mediciones: ${KPIS.length} indicadores × establecimientos × ${periodos.length} meses
-- (${periodos[0]} a ${periodos.at(-1)}). Datos demostrativos.
insert into public.mediciones (indicador_id, establecimiento_id, periodo, valor, origen, created_by)
select i.id, v.establecimiento_id, v.periodo::date, v.valor, v.origen, null
from (values
${filas.join(",\n")}
) as v (codigo, establecimiento_id, periodo, valor, origen)
join public.indicadores i on i.codigo = v.codigo
on conflict (indicador_id, establecimiento_id, periodo) do nothing;
-- </semilla>`;

const sql = readFileSync(RUTA, "utf8");
const inicio = sql.indexOf("-- <semilla>");
const fin = sql.indexOf("-- </semilla>");
if (inicio < 0 || fin < 0) throw new Error("No se encontraron los marcadores de semilla en schema.sql");
writeFileSync(RUTA, sql.slice(0, inicio) + bloque + sql.slice(fin + "-- </semilla>".length));
console.log(`Semilla actualizada: ${ESTABLECIMIENTOS.length} establecimientos, ${KPIS.length} indicadores, ${filas.length} mediciones.`);
