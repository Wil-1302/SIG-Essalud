import { describe, expect, it } from "vitest";
import { decodificarUtf8, detectarSeparador, normalizarEncabezado, parsearCsv } from "@/lib/carga/csv";

const bytes = (s: string) => new TextEncoder().encode(s);

describe("decodificarUtf8", () => {
  it("quita el BOM", () => {
    expect(decodificarUtf8(bytes("﻿a,b"))).toBe("a,b");
  });
  it("acepta UTF-8 sin BOM con tildes", () => {
    expect(decodificarUtf8(bytes("Cirugía"))).toBe("Cirugía");
  });
  it("rechaza bytes que no son UTF-8 (p. ej. Latin-1)", () => {
    expect(decodificarUtf8(new Uint8Array([0x43, 0x69, 0x72, 0xed, 0x61]))).toBeNull();
  });
});

describe("detectarSeparador", () => {
  it("coma por defecto", () => expect(detectarSeparador("a,b,c\n1;2")).toBe(","));
  it("punto y coma si predomina en el encabezado", () => expect(detectarSeparador("a;b;c\n1,2")).toBe(";"));
  it("ignora separadores entre comillas", () => expect(detectarSeparador('"a,b,c";d;e')).toBe(";"));
});

describe("parsearCsv", () => {
  it("lee coma con CRLF y numera líneas desde el encabezado", () => {
    const r = parsearCsv("a,b\r\n1,2\r\n3,4\r\n");
    expect(r).toMatchObject({ ok: true, separador: ",", encabezados: ["a", "b"] });
    if (r.ok) expect(r.filas).toEqual([
      { linea: 2, celdas: ["1", "2"] },
      { linea: 3, celdas: ["3", "4"] },
    ]);
  });

  it("lee punto y coma con BOM", () => {
    const r = parsearCsv("﻿a;b\n1;2,5");
    expect(r.ok && r.separador).toBe(";");
    expect(r.ok && r.encabezados).toEqual(["a", "b"]);
    expect(r.ok && r.filas[0].celdas).toEqual(["1", "2,5"]);
  });

  it("respeta comillas con separadores, comillas escapadas y saltos de línea", () => {
    const r = parsearCsv('a,b\n"x, y","dijo ""hola"""\n"multi\nlínea",2\n3,4');
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.filas[0].celdas).toEqual(["x, y", 'dijo "hola"']);
    expect(r.filas[1]).toEqual({ linea: 3, celdas: ["multi\nlínea", "2"] });
    // La línea física 5 (tras el salto dentro de comillas)
    expect(r.filas[2].linea).toBe(5);
  });

  it("ignora filas vacías", () => {
    const r = parsearCsv("a,b\n\n1,2\n,\n");
    expect(r.ok && r.filas.map((f) => f.linea)).toEqual([3]);
  });

  it("reporta comillas sin cerrar", () => {
    const r = parsearCsv('a,b\n"1,2\n');
    expect(r.ok).toBe(false);
  });

  it("reporta archivo vacío", () => {
    expect(parsearCsv("").ok).toBe(false);
  });
});

describe("normalizarEncabezado", () => {
  it("minúsculas, sin tildes, espacios a guion bajo", () => {
    expect(normalizarEncabezado(" Días Estancia ")).toBe("dias_estancia");
    expect(normalizarEncabezado("Camas-Ocupadas")).toBe("camas_ocupadas");
  });
});
