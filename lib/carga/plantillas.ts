/**
 * Definición de las cargas de datos: columnas de cada plantilla CSV, fuente
 * de origen, clave natural (evita duplicados) y qué roles pueden cargarla.
 * Se usa en el servidor (validación) y en el navegador (vista y formularios).
 */
import type { Rol } from "../tipos";

export type Destino = "citas" | "camas" | "stock" | "personal";
export type Fuente = "ESSI" | "SES" | "SAP" | "GESTOR_CAMAS" | "PERSONAL" | "MANUAL";

export type TipoColumna =
  | "establecimiento"
  | "texto"
  | "entero"
  | "decimal"
  | "fecha"
  | "periodo"
  | "medicamento";

export interface ColumnaPlantilla {
  /** Nombre de la columna en el CSV (y en la base de datos, salvo establecimiento). */
  id: string;
  tipo: TipoColumna;
  descripcion: string;
}

export interface DefinicionCarga {
  id: Destino;
  /** Pestaña de la página /datos. */
  nombre: string;
  titulo: string;
  /** Fuentes de origen posibles para una carga CSV. */
  fuentes: Fuente[];
  columnas: ColumnaPlantilla[];
  /** Columnas que identifican una fila: cargar dos veces la misma clave la actualiza. */
  clave: string[];
  /** El rol operativo puede cargar (solo su establecimiento). */
  operativo: boolean;
  /** Admite registro manual con formulario. */
  manual: boolean;
  /** Filas de ejemplo de la plantilla. */
  ejemplo: string[][];
}

export const NOMBRE_FUENTE: Record<Fuente, string> = {
  ESSI: "ESSI",
  SES: "SES",
  SAP: "SAP",
  GESTOR_CAMAS: "Gestor de Camas",
  PERSONAL: "Personal",
  MANUAL: "Registro manual",
};

const EST: ColumnaPlantilla = {
  id: "establecimiento",
  tipo: "establecimiento",
  descripcion: "Código del establecimiento: h2-pasco, h1-oxapampa o cap-postas.",
};

export const CARGAS: Record<Destino, DefinicionCarga> = {
  citas: {
    id: "citas",
    nombre: "Citas (SES/ESSI)",
    titulo: "Citas de consulta externa",
    fuentes: ["SES", "ESSI"],
    columnas: [
      EST,
      { id: "especialidad", tipo: "texto", descripcion: "Especialidad (p. ej. Medicina interna)." },
      { id: "periodo", tipo: "periodo", descripcion: "Mes: AAAA-MM (p. ej. 2026-11)." },
      { id: "citas_otorgadas", tipo: "entero", descripcion: "Citas otorgadas en el mes." },
      { id: "suma_dias_espera", tipo: "decimal", descripcion: "Suma de días entre la solicitud y la cita." },
      { id: "citas_programadas", tipo: "entero", descripcion: "Citas programadas para el mes." },
      { id: "inasistencias", tipo: "entero", descripcion: "Citas no atendidas por inasistencia." },
    ],
    clave: ["establecimiento", "especialidad", "periodo"],
    operativo: false,
    manual: false,
    ejemplo: [
      ["h2-pasco", "Medicina interna", "2026-11", "420", "4830", "450", "54"],
      ["h1-oxapampa", "Pediatría", "2026-11", "180", "1620", "190", "21"],
    ],
  },
  camas: {
    id: "camas",
    nombre: "Camas (Gestor de Camas)",
    titulo: "Censo de camas",
    fuentes: ["GESTOR_CAMAS"],
    columnas: [
      EST,
      { id: "servicio", tipo: "texto", descripcion: "Servicio de hospitalización (p. ej. Medicina)." },
      { id: "fecha", tipo: "fecha", descripcion: "Fecha del censo: AAAA-MM-DD, no futura." },
      { id: "camas_totales", tipo: "entero", descripcion: "Camas operativas del servicio." },
      { id: "camas_ocupadas", tipo: "entero", descripcion: "Camas ocupadas (≤ camas totales)." },
      { id: "ingresos", tipo: "entero", descripcion: "Ingresos del día." },
      { id: "egresos", tipo: "entero", descripcion: "Egresos (altas) del día." },
      { id: "dias_estancia", tipo: "entero", descripcion: "Días de estancia sumados de los egresos del día." },
    ],
    clave: ["establecimiento", "servicio", "fecha"],
    operativo: true,
    manual: true,
    ejemplo: [
      ["h2-pasco", "Medicina", "2026-11-30", "30", "27", "4", "4", "31"],
      ["h1-oxapampa", "Cirugía", "2026-11-30", "10", "7", "2", "1", "5"],
    ],
  },
  stock: {
    id: "stock",
    nombre: "Farmacia (SAP)",
    titulo: "Stock de medicamentos",
    fuentes: ["SAP"],
    columnas: [
      EST,
      { id: "codigo_medicamento", tipo: "medicamento", descripcion: "Código del catálogo (p. ej. MED001)." },
      { id: "fecha", tipo: "fecha", descripcion: "Fecha del corte de stock: AAAA-MM-DD, no futura." },
      { id: "stock_actual", tipo: "entero", descripcion: "Unidades disponibles." },
      { id: "stock_minimo", tipo: "entero", descripcion: "Stock mínimo (unidades)." },
      { id: "consumo_mensual", tipo: "entero", descripcion: "Consumo mensual promedio (unidades)." },
    ],
    clave: ["establecimiento", "codigo_medicamento", "fecha"],
    operativo: true,
    manual: true,
    ejemplo: [
      ["h2-pasco", "MED001", "2026-11-30", "39000", "36000", "18000"],
      ["cap-postas", "MED007", "2026-11-30", "90", "240", "120"],
    ],
  },
  personal: {
    id: "personal",
    nombre: "Personal",
    titulo: "Dotación de personal",
    fuentes: ["PERSONAL"],
    columnas: [
      EST,
      { id: "servicio", tipo: "texto", descripcion: "Servicio o área (p. ej. Enfermería)." },
      { id: "periodo", tipo: "periodo", descripcion: "Mes: AAAA-MM (p. ej. 2026-11)." },
      { id: "requerido", tipo: "entero", descripcion: "Personal asistencial requerido." },
      { id: "actual", tipo: "entero", descripcion: "Personal asistencial disponible." },
    ],
    clave: ["establecimiento", "servicio", "periodo"],
    operativo: false,
    manual: false,
    ejemplo: [
      ["h2-pasco", "Medicina", "2026-11", "60", "54"],
      ["cap-postas", "Enfermería", "2026-11", "16", "13"],
    ],
  },
};

export const DESTINOS: Destino[] = ["citas", "camas", "stock", "personal"];

/** Roles que ven la página /datos. */
export const ROLES_DATOS: Rol[] = ["responsable_datos", "administrador", "operativo"];

/** ¿Este rol puede cargar datos en este destino? (el operativo, solo en su establecimiento) */
export function puedeCargar(rol: Rol, destino: Destino): boolean {
  if (rol === "responsable_datos" || rol === "administrador") return true;
  return rol === "operativo" && CARGAS[destino].operativo;
}

export const destinosPermitidos = (rol: Rol) => DESTINOS.filter((d) => puedeCargar(rol, d));

/** Ruta pública de la plantilla CSV. */
export const rutaPlantilla = (d: Destino) => `/plantillas/plantilla-${d}.csv`;

/** Contenido de la plantilla CSV (UTF-8 con BOM para que Excel muestre las tildes). */
export function plantillaCsv(d: Destino): string {
  const def = CARGAS[d];
  return "﻿" + [def.columnas.map((c) => c.id), ...def.ejemplo].map((f) => f.join(",")).join("\r\n") + "\r\n";
}
