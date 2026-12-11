/**
 * Datos de origen demostrativos para la semilla (origen 'simulado').
 * Antes estaban en data/hospitalizacion.ts y data/farmacia.ts; ahora se
 * guardan en la base de datos y los indicadores se calculan de ellos.
 *
 * TODO es [SIMULADO], calibrado para ser coherente con los indicadores de
 * noviembre 2026 de scripts/semilla/kpis.ts:
 *  - Ocupación ≈ H. II Pasco 86 %, H. I Oxapampa 69 %.
 *  - Estancia (Σ días de estancia / Σ egresos) ≈ H. II Pasco 5.8 días,
 *    H. I Oxapampa 4.6 días.
 *  - Disponibilidad de medicamentos: H. II 90 %, H. I 90 %, CAP 80 %, Red 87 %.
 *  - Brecha de personal: H. II 10 %, H. I 14 %, CAP 18 %, Red 12 %.
 * Las CAP/postas no tienen camas de hospitalización.
 */

type Sede = "h2-pasco" | "h1-oxapampa" | "cap-postas";

export const MES_SEMILLA = { anio: 2026, mes: 11, dias: 30 };

// ---------------------------------------------------------------------------
// Camas (Gestor de Camas): censo diario por servicio
// ---------------------------------------------------------------------------

interface ServicioBase {
  servicio: string;
  camas: number;
  /** Promedio diario de camas ocupadas en el mes. */
  ocupadasProm: number;
  /** Días de estancia promedio de los egresos. */
  estancia: number;
}

export const SERVICIOS: Record<"h2-pasco" | "h1-oxapampa", ServicioBase[]> = {
  "h2-pasco": [
    { servicio: "Medicina", camas: 30, ocupadasProm: 27, estancia: 7.8 },
    { servicio: "Cirugía", camas: 24, ocupadasProm: 21, estancia: 6.6 },
    { servicio: "Pediatría", camas: 14, ocupadasProm: 10, estancia: 4.7 },
    { servicio: "Gineco-obstetricia", camas: 18, ocupadasProm: 15, estancia: 3.5 },
    { servicio: "UCI", camas: 6, ocupadasProm: 6, estancia: 10.6 },
  ],
  "h1-oxapampa": [
    { servicio: "Medicina", camas: 14, ocupadasProm: 11, estancia: 6.4 },
    { servicio: "Cirugía", camas: 10, ocupadasProm: 7, estancia: 5.2 },
    { servicio: "Pediatría", camas: 8, ocupadasProm: 4, estancia: 3.9 },
    { servicio: "Gineco-obstetricia", camas: 10, ocupadasProm: 7, estancia: 3.1 },
    // Un hospital de nivel I no cuenta con UCI: no tiene registros.
  ],
};

export interface FilaCama {
  establecimiento: string;
  servicio: string;
  fecha: string;
  camas_totales: number;
  camas_ocupadas: number;
  ingresos: number;
  egresos: number;
  dias_estancia: number;
}

/** Reparte `total` en `n` partes enteras lo más parejas posible (determinista). */
const repartir = (total: number, n: number, d: number) =>
  Math.floor((total * d) / n) - Math.floor((total * (d - 1)) / n);

export function censoCamas(): FilaCama[] {
  const { anio, mes, dias } = MES_SEMILLA;
  const filas: FilaCama[] = [];
  for (const [est, servicios] of Object.entries(SERVICIOS)) {
    servicios.forEach((s, k) => {
      const amplitud = Math.max(1, Math.round(s.camas * 0.08));
      const egresosMes = Math.round((s.ocupadasProm * dias) / s.estancia);
      const ingresosMes = egresosMes + ((k % 3) - 1); // ± 1: casi en equilibrio
      let egresosAcum = 0;
      let diasAcum = 0;
      for (let d = 1; d <= dias; d++) {
        const onda = Math.round(amplitud * Math.sin((2 * Math.PI * (d + k)) / 7));
        const ocupadas = Math.min(s.camas, Math.max(0, s.ocupadasProm + onda));
        const egresos = repartir(egresosMes, dias, d);
        egresosAcum += egresos;
        const diasHasta = Math.round(egresosAcum * s.estancia);
        filas.push({
          establecimiento: est,
          servicio: s.servicio,
          fecha: `${anio}-${String(mes).padStart(2, "0")}-${String(d).padStart(2, "0")}`,
          camas_totales: s.camas,
          camas_ocupadas: ocupadas,
          ingresos: repartir(ingresosMes, dias, d),
          egresos,
          dias_estancia: diasHasta - diasAcum,
        });
        diasAcum = diasHasta;
      }
    });
  }
  return filas;
}

// ---------------------------------------------------------------------------
// Farmacia (SAP): catálogo y stock al cierre del mes
// ---------------------------------------------------------------------------

export interface MedicamentoSemilla {
  codigo: string;
  nombre: string;
  presentacion: string;
  esencial: boolean;
  /** Consumo mensual promedio (unidades) por sede. */
  consumo: Record<Sede, number>;
  /** Stock al 30/11/2026 (unidades) por sede. */
  stock: Record<Sede, number>;
}

/** Stock mínimo = 2 meses de consumo. */
export const MESES_STOCK_MINIMO = 2;

export const MEDICAMENTOS: MedicamentoSemilla[] = [
  {
    codigo: "MED001",
    nombre: "Paracetamol 500 mg",
    presentacion: "Tableta",
    esencial: true,
    consumo: { "h2-pasco": 18000, "h1-oxapampa": 7000, "cap-postas": 9000 },
    stock: { "h2-pasco": 41000, "h1-oxapampa": 12000, "cap-postas": 0 },
  },
  {
    codigo: "MED002",
    nombre: "Amoxicilina 500 mg",
    presentacion: "Cápsula",
    esencial: true,
    consumo: { "h2-pasco": 9000, "h1-oxapampa": 3500, "cap-postas": 6000 },
    stock: { "h2-pasco": 22000, "h1-oxapampa": 9000, "cap-postas": 13000 },
  },
  {
    codigo: "MED003",
    nombre: "Metformina 850 mg",
    presentacion: "Tableta",
    esencial: true,
    consumo: { "h2-pasco": 12000, "h1-oxapampa": 4000, "cap-postas": 5000 },
    stock: { "h2-pasco": 15000, "h1-oxapampa": 9500, "cap-postas": 11000 },
  },
  {
    codigo: "MED004",
    nombre: "Enalapril 10 mg",
    presentacion: "Tableta",
    esencial: true,
    consumo: { "h2-pasco": 8000, "h1-oxapampa": 2500, "cap-postas": 3000 },
    stock: { "h2-pasco": 19000, "h1-oxapampa": 0, "cap-postas": 7000 },
  },
  {
    codigo: "MED005",
    nombre: "Omeprazol 20 mg",
    presentacion: "Cápsula",
    esencial: true,
    consumo: { "h2-pasco": 10000, "h1-oxapampa": 3000, "cap-postas": 2500 },
    stock: { "h2-pasco": 26000, "h1-oxapampa": 7000, "cap-postas": 3000 },
  },
  {
    codigo: "MED006",
    nombre: "Ceftriaxona 1 g",
    presentacion: "Ampolla",
    esencial: true,
    consumo: { "h2-pasco": 1500, "h1-oxapampa": 500, "cap-postas": 80 },
    stock: { "h2-pasco": 4200, "h1-oxapampa": 800, "cap-postas": 200 },
  },
  {
    codigo: "MED007",
    nombre: "Insulina NPH 100 UI/mL",
    presentacion: "Frasco 10 mL",
    esencial: true,
    consumo: { "h2-pasco": 600, "h1-oxapampa": 150, "cap-postas": 120 },
    stock: { "h2-pasco": 1500, "h1-oxapampa": 400, "cap-postas": 0 },
  },
  {
    codigo: "MED008",
    nombre: "Oxitocina 10 UI",
    presentacion: "Ampolla",
    esencial: true,
    consumo: { "h2-pasco": 400, "h1-oxapampa": 150, "cap-postas": 60 },
    stock: { "h2-pasco": 0, "h1-oxapampa": 380, "cap-postas": 150 },
  },
  {
    codigo: "MED009",
    nombre: "Cloruro de sodio 0.9 %",
    presentacion: "Frasco 1 L",
    esencial: true,
    consumo: { "h2-pasco": 5000, "h1-oxapampa": 1800, "cap-postas": 400 },
    stock: { "h2-pasco": 9200, "h1-oxapampa": 4000, "cap-postas": 1000 },
  },
  {
    codigo: "MED010",
    nombre: "Salbutamol 100 mcg",
    presentacion: "Inhalador",
    esencial: true,
    consumo: { "h2-pasco": 300, "h1-oxapampa": 120, "cap-postas": 200 },
    stock: { "h2-pasco": 700, "h1-oxapampa": 260, "cap-postas": 310 },
  },
];

export const FECHA_STOCK = "2026-11-30";

// ---------------------------------------------------------------------------
// Personal: dotación requerida y actual por servicio (noviembre 2026)
// ---------------------------------------------------------------------------

export const PERSONAL: Record<Sede, { servicio: string; requerido: number; actual: number }[]> = {
  // 200 requeridos, 180 actuales → brecha 10 %
  "h2-pasco": [
    { servicio: "Medicina", requerido: 60, actual: 54 },
    { servicio: "Cirugía", requerido: 50, actual: 45 },
    { servicio: "Pediatría", requerido: 30, actual: 27 },
    { servicio: "Gineco-obstetricia", requerido: 36, actual: 33 },
    { servicio: "UCI", requerido: 24, actual: 21 },
  ],
  // 100 requeridos, 86 actuales → brecha 14 %
  "h1-oxapampa": [
    { servicio: "Medicina", requerido: 34, actual: 29 },
    { servicio: "Cirugía", requerido: 26, actual: 22 },
    { servicio: "Pediatría", requerido: 18, actual: 16 },
    { servicio: "Gineco-obstetricia", requerido: 22, actual: 19 },
  ],
  // 50 requeridos, 41 actuales → brecha 18 %
  "cap-postas": [
    { servicio: "Medicina general", requerido: 24, actual: 20 },
    { servicio: "Obstetricia", requerido: 10, actual: 8 },
    { servicio: "Enfermería", requerido: 16, actual: 13 },
  ],
};

export const PERIODO_PERSONAL = "2026-11-01";
