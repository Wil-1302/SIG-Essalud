// Genera los datos semilla de supabase/schema.sql a partir de
// scripts/semilla/kpis.ts (mediciones históricas) y scripts/semilla/operativos.ts
// (datos de origen: camas, medicamentos y stock, personal).
// Uso: node scripts/generar-semilla.mjs
// Reemplaza el bloque entre los marcadores "-- <semilla>" y "-- </semilla>".
//
// Node 22.6+ ejecuta los .ts importados quitando los tipos (type stripping).

import { readFileSync, writeFileSync } from "node:fs";
import { KPIS, ESTABLECIMIENTOS, MESES, serieEn } from "./semilla/kpis.ts";
import {
  FECHA_STOCK,
  MEDICAMENTOS,
  MESES_STOCK_MINIMO,
  PERIODO_PERSONAL,
  PERSONAL,
  censoCamas,
} from "./semilla/operativos.ts";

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

const medicamentos = MEDICAMENTOS.map(
  (m) => `  (${q(m.codigo)}, ${q(m.nombre)}, ${q(m.presentacion)}, ${m.esencial})`,
).join(",\n");

const camas = censoCamas().map(
  (c) =>
    `  (${q(c.establecimiento)}, ${q(c.servicio)}, ${q(c.fecha)}, ${c.camas_totales}, ${c.camas_ocupadas}, ${c.ingresos}, ${c.egresos}, ${c.dias_estancia})`,
);

const stock = MEDICAMENTOS.flatMap((m) =>
  Object.keys(m.stock).map(
    (est) =>
      `  (${q(est)}, ${q(m.codigo)}, ${q(FECHA_STOCK)}, ${m.stock[est]}, ${m.consumo[est] * MESES_STOCK_MINIMO}, ${m.consumo[est]})`,
  ),
);

const personal = Object.entries(PERSONAL).flatMap(([est, filas]) =>
  filas.map((f) => `  (${q(est)}, ${q(f.servicio)}, ${q(PERIODO_PERSONAL)}, ${f.requerido}, ${f.actual})`),
);

const bloque = `-- <semilla>
-- Bloque generado por scripts/generar-semilla.mjs (fuentes en scripts/semilla/).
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

-- Datos de origen demostrativos (origen 'simulado'). Al insertarlos, los
-- triggers recalculan los indicadores de noviembre 2026 que dependen de
-- ellos (origen 'calculado'). Re-ejecutar el esquema no los duplica ni
-- pisa datos cargados después (ON CONFLICT DO NOTHING).

insert into public.medicamentos (codigo, nombre, presentacion, esencial) values
${medicamentos}
on conflict (codigo) do nothing;

-- ${camas.length} registros de camas: censo diario por servicio de noviembre 2026.
insert into public.camas_registro
  (establecimiento_id, servicio, fecha, camas_totales, camas_ocupadas, ingresos, egresos, dias_estancia, origen)
select v.e, v.s, v.f::date, v.t, v.o, v.i, v.eg, v.d, 'simulado'
from (values
${camas.join(",\n")}
) as v (e, s, f, t, o, i, eg, d)
on conflict on constraint camas_clave do nothing;

-- ${stock.length} registros de stock al ${FECHA_STOCK} (mínimo = ${MESES_STOCK_MINIMO} meses de consumo).
insert into public.stock_medicamentos
  (establecimiento_id, medicamento_id, fecha, stock_actual, stock_minimo, consumo_mensual, origen)
select v.e, m.id, v.f::date, v.st, v.mi, v.co, 'simulado'
from (values
${stock.join(",\n")}
) as v (e, codigo, f, st, mi, co)
join public.medicamentos m on m.codigo = v.codigo
on conflict on constraint stock_clave do nothing;

-- ${personal.length} registros de dotación de personal (${PERIODO_PERSONAL}).
insert into public.personal_dotacion (establecimiento_id, servicio, periodo, requerido, actual, origen)
select v.e, v.s, v.p::date, v.r, v.a, 'simulado'
from (values
${personal.join(",\n")}
) as v (e, s, p, r, a)
on conflict on constraint personal_clave do nothing;
-- </semilla>`;

const sql = readFileSync(RUTA, "utf8");
const inicio = sql.indexOf("-- <semilla>");
const fin = sql.indexOf("-- </semilla>");
if (inicio < 0 || fin < 0) throw new Error("No se encontraron los marcadores de semilla en schema.sql");
writeFileSync(RUTA, sql.slice(0, inicio) + bloque + sql.slice(fin + "-- </semilla>".length));
console.log(
  `Semilla actualizada: ${ESTABLECIMIENTOS.length} establecimientos, ${KPIS.length} indicadores, ${filas.length} mediciones, ` +
    `${MEDICAMENTOS.length} medicamentos, ${camas.length} registros de camas, ${stock.length} de stock, ${personal.length} de personal.`,
);
