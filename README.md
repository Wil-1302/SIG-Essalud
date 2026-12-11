# SIG EsSalud – Red Asistencial Pasco

> ⚠️ **Prototipo académico con datos demostrativos.** Todos los datos de esta aplicación son simulados o ilustrativos. **No contiene datos reales de pacientes** ni se conecta a ningún sistema de EsSalud.

## Objetivo

Prototipo académico de un **Sistema de Información Gerencial (SIG)** para la **Red Asistencial Pasco de EsSalud**, desarrollado para el curso **Sistema de Información Gerencial** de la **Universidad Nacional Daniel Alcides Carrión (UNDAC)**.

El sistema muestra, en un tablero de indicadores, información para la toma de decisiones en los niveles estratégico, táctico y operativo de la Red (Hospital II Pasco, Hospital I Oxapampa y CAP/postas médicas).

## Páginas incluidas

| Página | Ruta | Contenido |
|---|---|---|
| **Tablero** | `/` | 8 indicadores de gestión con semáforo (cumple / cerca / lejos de la meta), filtros por nivel gerencial y establecimiento, evolución mensual y comparación entre establecimientos. |
| **Hospitalización** | `/hospitalizacion` | Ocupación de camas, estancia promedio, camas disponibles, ingresos/egresos y tabla por servicio (Medicina, Cirugía, Pediatría, Gineco-obstetricia, UCI). |
| **Farmacia** | `/farmacia` | Disponibilidad de medicamentos vitales, quiebres de stock, productos bajo el mínimo, compras de emergencia y tabla de 10 medicamentos esenciales con estado (Normal / Alerta / Quiebre). |
| **Reportes** | `/reportes` | Reportes de indicadores, hospitalización y stock con filtros, búsqueda, tabla ordenable, exportación a CSV (compatible con Excel) e impresión / PDF. |

## Tecnologías

- [Next.js](https://nextjs.org) 16 (App Router) + React 19
- TypeScript
- Tailwind CSS 4
- [Recharts](https://recharts.org) para los gráficos
- Sin backend, sin base de datos y sin variables de entorno: los datos están en archivos locales en `/data`.

## Ejecutar en local

Requisitos: [Node.js](https://nodejs.org) 20.9 o superior.

```bash
npm install
npm run dev
```

Luego abre <http://localhost:3000>.

Otros comandos:

```bash
npm run build   # compila la versión de producción
npm start       # sirve la versión compilada
npm run lint    # revisa el código
```

## Estructura

```
app/          Páginas (Tablero, Hospitalización, Farmacia, Reportes) y layout
components/   Componentes reutilizables (KpiCard, Filtros, GraficoLinea, GraficoBarras, TablaReporte…)
data/         Datos demostrativos (kpis.ts, hospitalizacion.ts, farmacia.ts)
lib/          Lógica de semáforo, cálculos y exportación a CSV
```

## Sobre los datos

- Los valores actuales y metas de **diferimiento de consulta externa** (11.97 días; meta 9.6), **diferimiento de procedimientos** (5.02 días) y **avance del desembalse quirúrgico** (68.1 %; meta 100 %) provienen del trabajo académico. En `data/kpis.ts` están marcados con `// [TRABAJO]`.
- Todo lo demás está marcado con `// [SIMULADO]`: los otros indicadores, las series mensuales, los valores por establecimiento y los datos de hospitalización y farmacia.

**Todos los datos son demostrativos. Esta aplicación no usa ni almacena datos reales de pacientes.**
