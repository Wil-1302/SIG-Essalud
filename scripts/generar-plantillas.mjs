// Genera las plantillas CSV públicas (public/plantillas/) desde lib/carga/plantillas.ts.
// Uso: npm run plantillas   (una prueba unitaria verifica que estén al día)
import { mkdirSync, writeFileSync } from "node:fs";
import { DESTINOS, plantillaCsv, rutaPlantilla } from "../lib/carga/plantillas.ts";

const dir = new URL("../public/", import.meta.url);
mkdirSync(new URL("plantillas/", dir), { recursive: true });
for (const d of DESTINOS) {
  writeFileSync(new URL(rutaPlantilla(d).slice(1), dir), plantillaCsv(d));
  console.log(`public${rutaPlantilla(d)}`);
}
