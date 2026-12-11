import { describe, expect, it } from "vitest";
import {
  fechaArchivo,
  filtrarPorTexto,
  generarCsv,
  ordenarFilas,
  type ColumnaReporte,
} from "@/lib/reportes";
import { formatearNumero } from "@/lib/indicadores";

interface Fila {
  nombre: string;
  valor: number | null;
}

const COLUMNAS: ColumnaReporte<Fila>[] = [
  { id: "nombre", titulo: "Establecimiento", valor: (f) => f.nombre, texto: (f) => f.nombre },
  {
    id: "valor",
    titulo: "Valor",
    numerica: true,
    valor: (f) => f.valor,
    texto: (f) => formatearNumero(f.valor, 1),
  },
];

const FILAS: Fila[] = [
  { nombre: "Hospital II Pasco", valor: 1234.5 },
  { nombre: "Hospital I Oxapampa", valor: 9.6 },
  { nombre: "Posta Médica Huariaca", valor: null },
  { nombre: "Árbol, \"especial\"", valor: 50 },
];

describe("búsqueda sin tildes", () => {
  it("ignora tildes y mayúsculas en ambos sentidos", () => {
    expect(filtrarPorTexto(FILAS, COLUMNAS, "medica").map((f) => f.nombre)).toEqual([
      "Posta Médica Huariaca",
    ]);
    expect(filtrarPorTexto(FILAS, COLUMNAS, "MÉDICA")).toHaveLength(1);
    expect(filtrarPorTexto(FILAS, COLUMNAS, "arbol")).toHaveLength(1);
  });

  it("busca también en el texto formateado de columnas numéricas", () => {
    expect(filtrarPorTexto(FILAS, COLUMNAS, "1,234.5")).toHaveLength(1);
  });

  it("búsqueda vacía o con espacios devuelve todo", () => {
    expect(filtrarPorTexto(FILAS, COLUMNAS, "   ")).toBe(FILAS);
  });

  it("sin coincidencias devuelve lista vacía", () => {
    expect(filtrarPorTexto(FILAS, COLUMNAS, "zzz")).toEqual([]);
  });
});

describe("ordenamiento", () => {
  it("numérico ascendente y descendente, con vacíos siempre al final", () => {
    const asc = ordenarFilas(FILAS, COLUMNAS, { col: "valor", asc: true }).map((f) => f.valor);
    expect(asc).toEqual([9.6, 50, 1234.5, null]);
    const desc = ordenarFilas(FILAS, COLUMNAS, { col: "valor", asc: false }).map((f) => f.valor);
    expect(desc).toEqual([1234.5, 50, 9.6, null]);
  });

  it("texto con orden alfabético español (tildes)", () => {
    const nombres = ordenarFilas(FILAS, COLUMNAS, { col: "nombre", asc: true }).map((f) => f.nombre);
    expect(nombres[0]).toBe('Árbol, "especial"');
    expect(nombres[1]).toBe("Hospital I Oxapampa");
  });

  it("no modifica el arreglo original y tolera columnas inexistentes", () => {
    const copia = [...FILAS];
    ordenarFilas(FILAS, COLUMNAS, { col: "valor", asc: true });
    expect(FILAS).toEqual(copia);
    expect(ordenarFilas(FILAS, COLUMNAS, { col: "x", asc: true })).toBe(FILAS);
  });
});

describe("CSV", () => {
  const csv = generarCsv(FILAS, COLUMNAS);
  const lineas = csv.split("\r\n");

  it("cabecera y una línea por fila, separadas por CRLF", () => {
    expect(lineas).toHaveLength(FILAS.length + 1);
    expect(lineas[0]).toBe("Establecimiento,Valor");
  });

  it("números crudos (sin separador de miles); sin dato se exporta como en pantalla (N/A)", () => {
    expect(lineas[1]).toBe("Hospital II Pasco,1234.5");
    expect(lineas[3]).toBe("Posta Médica Huariaca,N/A");
  });

  it("escapa comas y comillas", () => {
    expect(lineas[4]).toBe('"Árbol, ""especial""",50');
  });

  it("sin filas solo devuelve la cabecera", () => {
    expect(generarCsv([], COLUMNAS)).toBe("Establecimiento,Valor");
  });

  it("nombre de archivo con fecha AAAA-MM-DD", () => {
    expect(fechaArchivo(new Date(2026, 0, 5))).toBe("2026-01-05");
  });
});
