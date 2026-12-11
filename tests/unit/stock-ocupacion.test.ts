import { describe, expect, it } from "vitest";
import { MEDICAMENTOS, MESES_STOCK_MINIMO, type Medicamento } from "@/data/farmacia";
import { SEMAFORO_STOCK, filaStock } from "@/lib/farmacia";
import { serviciosDe, serviciosRed } from "@/lib/hospitalizacion";

const med = (stock: number, consumo: number): Medicamento => ({
  id: "prueba",
  nombre: "Prueba",
  presentacion: "Tableta",
  consumo: { "h2-pasco": consumo, "h1-oxapampa": 10, "cap-postas": 10 },
  stock: { "h2-pasco": stock, "h1-oxapampa": 100, "cap-postas": 100 },
});

describe("estado de stock de farmacia", () => {
  it("mínimo = meses de stock mínimo × consumo", () => {
    expect(filaStock(med(500, 100), "h2-pasco").minimo).toBe(100 * MESES_STOCK_MINIMO);
  });

  it("Quiebre si stock = 0, Alerta si stock < mínimo, Normal si alcanza", () => {
    expect(filaStock(med(0, 100), "h2-pasco").estado).toBe("Quiebre");
    expect(filaStock(med(199, 100), "h2-pasco").estado).toBe("Alerta");
    expect(filaStock(med(200, 100), "h2-pasco").estado).toBe("Normal");
  });

  it("cobertura en meses = stock / consumo", () => {
    expect(filaStock(med(250, 100), "h2-pasco").cobertura).toBeCloseTo(2.5);
  });

  it("en la Red se suman las tres sedes", () => {
    const f = filaStock(med(0, 100), "red");
    expect(f.stock).toBe(200);
    expect(f.consumo).toBe(120);
    expect(f.estado).toBe("Alerta"); // 200 < 240
  });

  it("cada estado tiene su color de semáforo", () => {
    expect(SEMAFORO_STOCK).toEqual({ Normal: "verde", Alerta: "ambar", Quiebre: "rojo" });
  });

  it("los datos demostrativos producen estados válidos", () => {
    for (const m of MEDICAMENTOS) {
      for (const est of ["red", "h2-pasco", "h1-oxapampa", "cap-postas"] as const) {
        expect(["Normal", "Alerta", "Quiebre"]).toContain(filaStock(m, est).estado);
      }
    }
  });
});

describe("ocupación de camas por servicio", () => {
  it("% = ocupadas / totales × 100 con semáforo de ocupación", () => {
    for (const s of serviciosDe("h2-pasco")) {
      if (s.camasTotales === 0) {
        expect(s.pct).toBeNull();
        expect(s.estado).toBe("na");
      } else {
        expect(s.pct).toBeCloseTo((s.camasOcupadas / s.camasTotales) * 100);
        const esperado = s.pct! <= 85 ? "verde" : s.pct! <= 90 ? "ambar" : "rojo";
        expect(s.estado).toBe(esperado);
      }
    }
  });

  it("servicio sin camas → no aplica (sin división entre cero)", () => {
    const todos = [...serviciosDe("h2-pasco"), ...serviciosDe("h1-oxapampa")];
    for (const s of todos.filter((x) => x.camasTotales === 0)) {
      expect(s.pct).toBeNull();
      expect(s.estado).toBe("na");
    }
  });

  it("la Red suma las camas de ambos hospitales", () => {
    const red = serviciosRed();
    const h2 = serviciosDe("h2-pasco");
    const h1 = serviciosDe("h1-oxapampa");
    red.forEach((s, i) => {
      expect(s.camasTotales).toBe(h2[i].camasTotales + (h1.find((x) => x.nombre === s.nombre)?.camasTotales ?? 0));
    });
  });
});
