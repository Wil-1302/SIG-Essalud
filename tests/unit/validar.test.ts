import { describe, expect, it } from "vitest";
import { plantillaCsv } from "@/lib/carga/plantillas";
import {
  LIMITE_FILAS,
  claveNatural,
  hoyLima,
  leerFecha,
  leerNumero,
  leerPeriodo,
  validarArchivo,
  validarRegistro,
  type ContextoValidacion,
} from "@/lib/carga/validar";

const ctx: ContextoValidacion = {
  hoy: "2026-12-10",
  rol: "responsable_datos",
  establecimientoUsuario: null,
  establecimientos: [
    { id: "h2-pasco", nombre: "Hospital II Pasco" },
    { id: "h1-oxapampa", nombre: "Hospital I Oxapampa" },
    { id: "cap-postas", nombre: "CAP y postas" },
  ],
  medicamentos: ["MED001", "MED002"],
};
const operativo: ContextoValidacion = { ...ctx, rol: "operativo", establecimientoUsuario: "h1-oxapampa" };

const archivo = (s: string) => new TextEncoder().encode(s);
const CAB_CAMAS = "establecimiento,servicio,fecha,camas_totales,camas_ocupadas,ingresos,egresos,dias_estancia";
const cama = (over: Partial<Record<string, string>> = {}) => ({
  establecimiento: "h2-pasco",
  servicio: "Medicina",
  fecha: "2026-11-30",
  camas_totales: "30",
  camas_ocupadas: "27",
  ingresos: "4",
  egresos: "4",
  dias_estancia: "31",
  ...over,
});
const motivos = (r: { errores: { columna: string | null; motivo: string }[] }) =>
  r.errores.map((e) => `${e.columna}: ${e.motivo}`);

describe("valores", () => {
  it("fecha ISO y dd/mm/aaaa", () => {
    expect(leerFecha("2026-11-30", ctx.hoy)).toEqual({ valor: "2026-11-30" });
    expect(leerFecha("5/11/2026", ctx.hoy)).toEqual({ valor: "2026-11-05" });
  });
  it("fecha inexistente, futura o mal escrita", () => {
    expect(leerFecha("2026-02-30", ctx.hoy)).toHaveProperty("error");
    expect(leerFecha("2026-12-11", ctx.hoy)).toHaveProperty("error");
    expect(leerFecha("30-11-2026", ctx.hoy)).toHaveProperty("error");
    expect(leerFecha("1999-12-31", ctx.hoy)).toHaveProperty("error");
  });
  it("hoy se acepta", () => expect(leerFecha("2026-12-10", ctx.hoy)).toEqual({ valor: "2026-12-10" }));
  it("periodo AAAA-MM; el mes actual sí, el siguiente no", () => {
    expect(leerPeriodo("2026-11", ctx.hoy)).toEqual({ valor: "2026-11-01" });
    expect(leerPeriodo("2026-12", ctx.hoy)).toEqual({ valor: "2026-12-01" });
    expect(leerPeriodo("2027-01", ctx.hoy)).toHaveProperty("error");
    expect(leerPeriodo("2026-13", ctx.hoy)).toHaveProperty("error");
    expect(leerPeriodo("2026-11-15", ctx.hoy)).toHaveProperty("error");
  });
  it("números: no negativos, enteros, coma decimal solo con ;", () => {
    expect(leerNumero("12", true, false)).toEqual({ valor: 12 });
    expect(leerNumero("-1", true, false)).toEqual({ error: "No puede ser negativo." });
    expect(leerNumero("1.5", true, false)).toHaveProperty("error");
    expect(leerNumero("1.5", false, false)).toEqual({ valor: 1.5 });
    expect(leerNumero("1,5", false, true)).toEqual({ valor: 1.5 });
    expect(leerNumero("1,5", false, false)).toHaveProperty("error");
    expect(leerNumero("abc", false, false)).toHaveProperty("error");
    expect(leerNumero("1.000.000", true, false)).toHaveProperty("error");
  });
  it("hoyLima usa la zona de Lima (UTC−5)", () => {
    expect(hoyLima(new Date("2026-12-11T03:00:00Z"))).toBe("2026-12-10");
  });
});

describe("validarRegistro", () => {
  it("fila válida normalizada", () => {
    const r = validarRegistro("camas", cama({ establecimiento: "H2-PASCO" }), ctx);
    expect(r.errores).toEqual([]);
    expect(r.fila).toEqual({
      establecimiento_id: "h2-pasco",
      servicio: "Medicina",
      fecha: "2026-11-30",
      camas_totales: 30,
      camas_ocupadas: 27,
      ingresos: 4,
      egresos: 4,
      dias_estancia: 31,
    });
  });
  it("dato obligatorio vacío", () => {
    expect(motivos(validarRegistro("camas", cama({ servicio: " " }), ctx))).toEqual([
      "servicio: Dato obligatorio vacío.",
    ]);
  });
  it("camas ocupadas > totales", () => {
    expect(motivos(validarRegistro("camas", cama({ camas_ocupadas: "31" }), ctx))[0]).toMatch(/^camas_ocupadas: .*superar/);
  });
  it("días de estancia sin egresos", () => {
    expect(motivos(validarRegistro("camas", cama({ egresos: "0" }), ctx))[0]).toMatch(/^dias_estancia/);
  });
  it("establecimiento inexistente o la Red", () => {
    expect(motivos(validarRegistro("camas", cama({ establecimiento: "h9" }), ctx))[0]).toMatch(/inexistente/);
    expect(motivos(validarRegistro("camas", cama({ establecimiento: "red" }), ctx))[0]).toMatch(/consolidado/);
  });
  it("operativo: solo su establecimiento", () => {
    expect(motivos(validarRegistro("camas", cama(), operativo))[0]).toMatch(/propio establecimiento/);
    expect(validarRegistro("camas", cama({ establecimiento: "h1-oxapampa" }), operativo).fila).not.toBeNull();
  });
  it("número negativo y no entero", () => {
    expect(motivos(validarRegistro("camas", cama({ ingresos: "-2" }), ctx))).toEqual(["ingresos: No puede ser negativo."]);
    expect(motivos(validarRegistro("camas", cama({ ingresos: "2.5" }), ctx))).toEqual(["ingresos: Debe ser un número entero."]);
  });
  it("texto que parece DNI", () => {
    expect(motivos(validarRegistro("camas", cama({ servicio: "43218765" }), ctx))[0]).toMatch(/DNI/);
  });
  it("medicamento fuera del catálogo", () => {
    const r = validarRegistro(
      "stock",
      { establecimiento: "h2-pasco", codigo_medicamento: "med999", fecha: "2026-11-30", stock_actual: "1", stock_minimo: "1", consumo_mensual: "1" },
      ctx,
    );
    expect(motivos(r)[0]).toMatch(/^codigo_medicamento: .*catálogo/);
  });
  it("citas: inasistencias > programadas y días de espera sin citas", () => {
    const base = { establecimiento: "h2-pasco", especialidad: "Pediatría", periodo: "2026-11", citas_otorgadas: "10", suma_dias_espera: "50", citas_programadas: "10", inasistencias: "11" };
    expect(motivos(validarRegistro("citas", base, ctx))[0]).toMatch(/^inasistencias/);
    expect(motivos(validarRegistro("citas", { ...base, inasistencias: "1", citas_otorgadas: "0" }, ctx))[0]).toMatch(/^suma_dias_espera/);
  });
  it("clave natural sin distinguir mayúsculas", () => {
    const a = validarRegistro("camas", cama(), ctx).fila!;
    const b = validarRegistro("camas", cama({ servicio: "MEDICINA" }), ctx).fila!;
    expect(claveNatural("camas", a)).toBe(claveNatural("camas", b));
  });
});

describe("validarArchivo", () => {
  it("la plantilla descargable es válida", () => {
    const r = validarArchivo("camas", archivo(plantillaCsv("camas")), ctx);
    expect(r).toMatchObject({ ok: true, total: 2, invalidas: 0 });
    expect(r.validas).toHaveLength(2);
  });

  it("filas válidas e inválidas con número de línea (CP-08)", () => {
    const csv = [CAB_CAMAS, "h2-pasco,Medicina,2026-11-30,30,27,4,4,31", "h2-pasco,Cirugía,2027-01-01,24,21,3,3,20", "h2-pasco,UCI,2026-11-31,6,6,1,1,10"].join("\n");
    const r = validarArchivo("camas", archivo(csv), ctx);
    expect(r).toMatchObject({ ok: true, total: 3, invalidas: 2 });
    expect(r.errores.map((e) => [e.fila, e.columna])).toEqual([[3, "fecha"], [4, "fecha"]]);
    expect(r.muestra.map((m) => m.valida)).toEqual([true, false, false]);
  });

  it("punto y coma con coma decimal y encabezados con tildes/mayúsculas", () => {
    const csv = "﻿Establecimiento;Especialidad;Periodo;Citas otorgadas;Suma días espera;Citas programadas;Inasistencias\nh2-pasco;Pediatría;2026-11;10;55,5;12;1";
    const r = validarArchivo("citas", archivo(csv), ctx);
    expect(r.ok && r.separador).toBe(";");
    expect(r.validas[0]).toMatchObject({ suma_dias_espera: 55.5, periodo: "2026-11-01" });
  });

  it("rechaza columnas de datos personales (Ley 29733)", () => {
    for (const col of ["nombre", "DNI", "Paciente", "historia_clinica", "Nombre del paciente"]) {
      const r = validarArchivo("camas", archivo(`${CAB_CAMAS},${col}\nh2-pasco,Medicina,2026-11-30,30,27,4,4,31,x`), ctx);
      expect(r.ok, col).toBe(false);
      expect(r.errorGeneral).toMatch(/29733/);
    }
  });

  it("columnas faltantes, desconocidas o repetidas", () => {
    expect(validarArchivo("camas", archivo("establecimiento,servicio\nh2-pasco,x"), ctx).errorGeneral).toMatch(/Faltan columnas/);
    expect(validarArchivo("camas", archivo(`${CAB_CAMAS},extra\n`), ctx).errorGeneral).toMatch(/no reconocidas: extra/);
    expect(validarArchivo("camas", archivo(`${CAB_CAMAS},servicio\n`), ctx).errorGeneral).toMatch(/repetidas/);
  });

  it("fila con distinto número de columnas", () => {
    const r = validarArchivo("camas", archivo(`${CAB_CAMAS}\nh2-pasco,Medicina,2026-11-30,30`), ctx);
    expect(r.errores[0]).toMatchObject({ fila: 2, columna: null });
  });

  it("duplicados dentro del archivo", () => {
    const fila = "h2-pasco,Medicina,2026-11-30,30,27,4,4,31";
    const r = validarArchivo("camas", archivo(`${CAB_CAMAS}\n${fila}\n${fila.replace("Medicina", "medicina")}`), ctx);
    expect(r.validas).toHaveLength(1);
    expect(r.errores[0]).toMatchObject({ fila: 3 });
    expect(r.errores[0].motivo).toMatch(/fila 2/);
  });

  it("límites: 2 MB y 5000 filas", () => {
    expect(validarArchivo("camas", new Uint8Array(2 * 1024 * 1024 + 1), ctx).errorGeneral).toMatch(/2 MB/);
    const muchas = [CAB_CAMAS, ...Array.from({ length: LIMITE_FILAS + 1 }, (_, i) => `h2-pasco,S${i},2026-11-30,1,1,0,0,0`)];
    expect(validarArchivo("camas", archivo(muchas.join("\n")), ctx).errorGeneral).toMatch(/límite es 5,000/);
  });

  it("archivo no UTF-8 o vacío", () => {
    expect(validarArchivo("camas", new Uint8Array([0xff, 0xfe, 0x00]), ctx).errorGeneral).toMatch(/UTF-8/);
    expect(validarArchivo("camas", archivo(""), ctx).errorGeneral).toMatch(/vacío/);
    expect(validarArchivo("camas", archivo(CAB_CAMAS), ctx).errorGeneral).toMatch(/no tiene filas/);
  });

  it("rol sin permiso para el destino", () => {
    expect(validarArchivo("citas", archivo(plantillaCsv("citas")), operativo).errorGeneral).toMatch(/no puede cargar/);
    expect(validarArchivo("camas", archivo(plantillaCsv("camas")), { ...ctx, rol: "estrategico" }).ok).toBe(false);
  });

  it("idempotente: validar dos veces el mismo archivo da el mismo resultado", () => {
    const b = archivo(plantillaCsv("stock").replace("MED007", "MED002"));
    expect(validarArchivo("stock", b, ctx)).toEqual(validarArchivo("stock", b, ctx));
  });
});
