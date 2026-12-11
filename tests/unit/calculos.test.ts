import { describe, expect, it } from "vitest";
import {
  brecha,
  consolidarPersonal,
  consolidarServicios,
  consolidarStock,
  disponibilidad,
  disponibilidadDe,
  diferimiento,
  estadoStock,
  estancia,
  filasPersonal,
  filasStock,
  inasistencia,
  ocupacion,
  redondear,
  resumirCamas,
  sumarResumenes,
  type Medicamento,
  type RegistroCama,
} from "@/lib/calculos";

describe("fórmulas (mismas que calcular_indicadores en SQL)", () => {
  it("casos conocidos", () => {
    expect(diferimiento(4830, 420)).toBeCloseTo(11.5);
    expect(inasistencia(54, 450)).toBeCloseTo(12);
    expect(ocupacion(27, 30)).toBeCloseTo(90);
    expect(estancia(31, 4)).toBeCloseTo(7.75);
    expect(disponibilidad(9, 10)).toBeCloseTo(90);
    expect(brecha(60, 54)).toBeCloseTo(10);
  });
  it("sin denominador → null (el indicador queda sin dato)", () => {
    expect(diferimiento(0, 0)).toBeNull();
    expect(ocupacion(0, 0)).toBeNull();
    expect(brecha(0, 0)).toBeNull();
  });
  it("redondeo como la base de datos", () => {
    expect(redondear(8.333333, 2)).toBe(8.33);
    expect(redondear(1.005, 2)).toBe(1.01);
    expect(redondear(null, 1)).toBeNull();
  });
  it("el valor de la Red es la suma de componentes, no el promedio de porcentajes", () => {
    // h2: 10 días / 1 cita; h1: 50 días / 10 citas → Red = 60/11, no (10+5)/2
    expect(diferimiento(10 + 50, 1 + 10)).toBeCloseTo(5.4545);
  });
});

const cama = (est: string, servicio: string, fecha: string, tot: number, ocu: number, egr: number, dias: number): RegistroCama => ({
  establecimiento_id: est, servicio, fecha, camas_totales: tot, camas_ocupadas: ocu, ingresos: egr, egresos: egr, dias_estancia: dias,
});

describe("camas", () => {
  const regs = [
    cama("h2", "Medicina", "2026-11-01", 30, 24, 3, 21),
    cama("h2", "Medicina", "2026-11-02", 30, 30, 1, 9),
    cama("h1", "Medicina", "2026-11-02", 10, 5, 2, 8),
  ];
  it("resumen del mes por servicio", () => {
    const [h1, h2] = resumirCamas(regs);
    expect(h2).toMatchObject({ camas: 30, disponibles: 0, ocupadasProm: 27, egresos: 4, diasEstancia: 30, ultimaFecha: "2026-11-02" });
    expect(h2.pct).toBeCloseTo(90);
    expect(h2.estancia).toBeCloseTo(7.5);
    expect(h1.pct).toBeCloseTo(50);
  });
  it("consolidado de la Red por servicio", () => {
    const [red] = consolidarServicios(resumirCamas(regs));
    expect(red).toMatchObject({ establecimientoId: "red", camas: 40, egresos: 6, diasEstancia: 38 });
    expect(red.pct).toBeCloseTo((54 + 5) / (60 + 10) * 100);
    expect(sumarResumenes(resumirCamas(regs), "x", "Total").estancia).toBeCloseTo(38 / 6);
  });
});

describe("farmacia", () => {
  const meds: Medicamento[] = [
    { id: 1, codigo: "MED001", nombre: "A", presentacion: "tab", esencial: true },
    { id: 2, codigo: "MED002", nombre: "B", presentacion: "tab", esencial: true },
    { id: 3, codigo: "MED003", nombre: "C", presentacion: "tab", esencial: false },
  ];
  const s = (est: string, med: number, fecha: string, stock: number) => ({
    establecimiento_id: est, medicamento_id: med, fecha, stock_actual: stock, stock_minimo: 10, consumo_mensual: 5,
  });
  it("estado del stock", () => {
    expect(estadoStock(0, 10)).toBe("Quiebre");
    expect(estadoStock(9, 10)).toBe("Alerta");
    expect(estadoStock(10, 10)).toBe("Normal");
  });
  it("usa el último corte y calcula disponibilidad solo con esenciales", () => {
    const filas = filasStock(
      [s("h2", 1, "2026-11-01", 0), s("h2", 1, "2026-11-30", 20), s("h2", 2, "2026-11-30", 0), s("h2", 3, "2026-11-30", 0)],
      meds,
    );
    expect(filas).toHaveLength(3);
    expect(filas.find((f) => f.medicamento.id === 1)).toMatchObject({ stock: 20, cobertura: 4, estado: "Normal" });
    expect(disponibilidadDe(filas)).toBe(50);
  });
  it("Red: pares establecimiento × ítem y tabla consolidada", () => {
    const filas = filasStock([s("h2", 1, "2026-11-30", 0), s("h1", 1, "2026-11-30", 30)], meds);
    expect(disponibilidadDe(filas)).toBe(50);
    expect(consolidarStock(filas)[0]).toMatchObject({ establecimientoId: "red", stock: 30, minimo: 20, estado: "Normal" });
  });
});

describe("personal", () => {
  it("brecha por servicio y consolidado", () => {
    const filas = filasPersonal([
      { establecimiento_id: "h2", servicio: "Enfermería", periodo: "2026-11-01", requerido: 50, actual: 45 },
      { establecimiento_id: "h1", servicio: "Enfermería", periodo: "2026-11-01", requerido: 30, actual: 24 },
    ]);
    expect(filas[0]).toMatchObject({ faltante: 5, brecha: 10 });
    expect(consolidarPersonal(filas)[0]).toMatchObject({ requerido: 80, actual: 69, faltante: 11 });
    expect(consolidarPersonal(filas)[0].brecha).toBeCloseTo(13.75);
  });
});
