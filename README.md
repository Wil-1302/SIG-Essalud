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
| **Datos** | `/datos` | Carga de datos de origen (citas SES/ESSI, camas del Gestor de Camas, stock SAP y personal) por archivo CSV o formulario manual, con validación fila por fila, plantillas descargables e historial de cargas. Al guardar, los indicadores se recalculan automáticamente. |
| **Reportes** | `/reportes` | Reportes de indicadores, hospitalización y stock con filtros, búsqueda, tabla ordenable, exportación a CSV (compatible con Excel) e impresión / PDF. |
| **Administración** | `/administracion` | Solo rol Administrador: usuarios (rol, establecimiento, activo), metas y umbrales de los indicadores, y auditoría. |

## Tecnologías

- [Next.js](https://nextjs.org) 16 (App Router) + React 19
- TypeScript
- Tailwind CSS 4
- [Recharts](https://recharts.org) para los gráficos (cargados de forma diferida)
- Pruebas: [Vitest](https://vitest.dev) (unitarias) y [Playwright](https://playwright.dev) + axe-core (extremo a extremo y accesibilidad)
- [Supabase](https://supabase.com): autenticación (correo y contraseña) y base de datos PostgreSQL con Row Level Security.
- Todas las páginas (Tablero, Hospitalización, Farmacia, Reportes y Datos) leen de Supabase; ya no hay datos locales en `/data`.

## Acceso por roles (RNF-03) y auditoría (RNF-08)

Todas las páginas exigen iniciar sesión. Roles:

| Rol | Qué ve |
|---|---|
| Estratégico, Táctico, Responsable de datos | Tablero, Hospitalización, Farmacia y Reportes, con datos de todos los establecimientos. |
| Operativo | Las mismas páginas, pero los indicadores solo de **su** establecimiento. |
| Responsable de datos | Además, **Datos**: carga de citas, camas, stock y personal de todos los establecimientos. |
| Operativo (en Datos) | Carga de camas y stock solo de **su** establecimiento. |
| Administrador | Todo lo anterior y **Administración**. |

Las reglas se aplican en la base de datos (RLS) y en el servidor, no solo en el menú. Se registran en `auditoria` los inicios y cierres de sesión, los intentos de acceso con cuentas desactivadas, los cambios de rol/perfil, los cambios de metas y cada carga de datos.

## Modo demostración (sin Supabase)

Si no están definidas `NEXT_PUBLIC_SUPABASE_URL` y `NEXT_PUBLIC_SUPABASE_ANON_KEY` (o con `NEXT_PUBLIC_MODO_DEMO=1`), la aplicación funciona con una base en memoria (`lib/demo/`) creada con la misma semilla. El login muestra un botón por rol (contraseña común `demo2026`). Las cargas, cambios de metas y de usuarios funcionan, pero se pierden al reiniciar el servidor.

## Configurar Supabase

1. Cree un proyecto en [supabase.com](https://supabase.com).
2. En **SQL Editor**, pegue y ejecute `supabase/schema.sql` (tablas, seguridad y datos semilla). Se puede volver a ejecutar sobre un proyecto existente: crea lo que falte (por ejemplo, las tablas del módulo de Datos) sin borrar datos.
3. Copie `.env.example` como `.env.local` y complete `NEXT_PUBLIC_SUPABASE_URL` y `NEXT_PUBLIC_SUPABASE_ANON_KEY` (Project Settings → API). **Nunca** use la clave `service_role`.
4. Cree usuarios en **Authentication → Users → Add user** y conviértase en administrador con el `UPDATE` documentado al inicio de `schema.sql`.

Para Vercel, agregue las mismas dos variables en *Project Settings → Environment Variables* y vuelva a desplegar.

## Diseño

- Identidad visual tomada del logo de EsSalud (`public/logo-essalud.avif`, copia sin modificar): azul institucional `#1284bf` y celeste `#3eb9e6`, definidos como variables en `app/globals.css` (`@theme`).
- El logo tiene fondo blanco sólido, por eso se muestra sobre una pastilla blanca; el margen se recorta solo con CSS. El favicon (`app/icon.png`) es un recorte del pictograma.
- Tema oscuro con vidrio translúcido (con respaldo sólido si el navegador no soporta `backdrop-filter`), aurora animada y barra lateral contraíble.
- Rendimiento: solo se animan `transform` y `opacity`; se respeta `prefers-reduced-motion`; fuente del sistema (sin descargas); gráficos con carga diferida.

## Ejecutar en local

Requisitos: [Node.js](https://nodejs.org) 22 o superior (lo exige Vitest 5).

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
npm test        # pruebas unitarias (Vitest)
npm run test:e2e  # pruebas de extremo a extremo (Playwright, usa Google Chrome instalado)
npm run check   # lint + tipos + pruebas unitarias + compilación
npm run semilla # regenera los datos semilla de supabase/schema.sql desde scripts/semilla/
npm run plantillas # regenera las plantillas CSV de public/plantillas/
npm run test:e2e:bd # pruebas contra una base Supabase LOCAL (ver abajo)
```

## Estructura

```
app/login/    Inicio de sesión
app/(app)/    Páginas protegidas (Tablero, Hospitalización, Farmacia, Reportes, Datos, Administración)
components/   Componentes reutilizables (KpiCard, Filtros, GraficoLinea, GraficoBarras, TablaReporte, admin/…, datos/…)
lib/          Semáforo, sesión, lectura de datos, cálculo de indicadores, carga y validación de CSV (lib/carga), clientes de Supabase
public/plantillas/  Plantillas CSV para el módulo de Datos
proxy.ts      Exige sesión en todas las rutas (en Next.js 16 el "middleware" se llama proxy)
supabase/     schema.sql para el SQL Editor de Supabase
scripts/      Generadores de la semilla (scripts/semilla/kpis.ts, operativos.ts) y de las plantillas
tests/        Pruebas unitarias (tests/unit), E2E (tests/e2e) y E2E con base local (tests/e2e-bd)
```

## Sobre los datos

- Los valores actuales y metas de **diferimiento de consulta externa** (11.97 días; meta 9.6), **diferimiento de procedimientos** (5.02 días) y **avance del desembalse quirúrgico** (68.1 %; meta 100 %) provienen del trabajo académico. En `scripts/semilla/kpis.ts` están marcados con `// [TRABAJO]`.
- Todo lo demás está marcado con `// [SIMULADO]`: los otros indicadores, las series mensuales y los valores por establecimiento. Los registros de camas, stock y personal de noviembre 2026 (`scripts/semilla/operativos.ts`) se cargan con origen `simulado`; al cargar datos reales, los indicadores se recalculan con origen `calculado`.

**Todos los datos son demostrativos. Esta aplicación no usa ni almacena datos reales de pacientes.**

## Pruebas con base local

`npm run test:e2e:bd` prueba los roles en `/datos` y una carga completa contra una base Supabase **local** (nunca la de producción), por ejemplo con `supabase start`. Se omiten si faltan estas variables:

```bash
E2E_SUPABASE_URL=http://127.0.0.1:54321
E2E_SUPABASE_ANON_KEY=<clave anon local>
E2E_DATABASE_URL=postgresql://postgres:postgres@127.0.0.1:54322/postgres
E2E_CLAVE=<contraseña común de los usuarios de prueba>   # por defecto Prueba2026!
```

Antes, ejecute `supabase/schema.sql` en esa base y cree los usuarios `datos@sig.test` (responsable_datos), `admin@sig.test` (administrador), `tactico@sig.test` (tactico) y `operativo@sig.test` (operativo, con un establecimiento asignado).

