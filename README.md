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
| **Administración** | `/administracion` | Solo rol Administrador: usuarios (rol, establecimiento, activo), metas y umbrales de los indicadores, y auditoría. |

## Tecnologías

- [Next.js](https://nextjs.org) 16 (App Router) + React 19
- TypeScript
- Tailwind CSS 4
- [Recharts](https://recharts.org) para los gráficos (cargados de forma diferida)
- Pruebas: [Vitest](https://vitest.dev) (unitarias) y [Playwright](https://playwright.dev) + axe-core (extremo a extremo y accesibilidad)
- [Supabase](https://supabase.com): autenticación (correo y contraseña) y base de datos PostgreSQL con Row Level Security.
- Tablero y Reportes de indicadores leen de Supabase. Hospitalización y Farmacia usan todavía datos locales de `/data` (se conectarán en el siguiente paso).

## Acceso por roles (RNF-03) y auditoría (RNF-08)

Todas las páginas exigen iniciar sesión. Roles:

| Rol | Qué ve |
|---|---|
| Estratégico, Táctico, Responsable de datos | Tablero, Hospitalización, Farmacia y Reportes, con datos de todos los establecimientos. |
| Operativo | Las mismas páginas, pero los indicadores solo de **su** establecimiento. |
| Administrador | Todo lo anterior y **Administración**. |

Las reglas se aplican en la base de datos (RLS) y en el servidor, no solo en el menú. Se registran en `auditoria` los inicios y cierres de sesión, los intentos de acceso con cuentas desactivadas, los cambios de rol/perfil y los cambios de metas.

## Configurar Supabase

1. Cree un proyecto en [supabase.com](https://supabase.com).
2. En **SQL Editor**, pegue y ejecute `supabase/schema.sql` (tablas, seguridad y datos semilla).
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
npm run semilla # regenera los datos semilla de supabase/schema.sql desde data/kpis.ts
```

## Estructura

```
app/login/    Inicio de sesión
app/(app)/    Páginas protegidas (Tablero, Hospitalización, Farmacia, Reportes, Administración)
components/   Componentes reutilizables (KpiCard, Filtros, GraficoLinea, GraficoBarras, TablaReporte, admin/…)
data/         Datos demostrativos y fuente de la semilla (kpis.ts, hospitalizacion.ts, farmacia.ts)
lib/          Semáforo, sesión, lectura de datos, clientes de Supabase y exportación a CSV
proxy.ts      Exige sesión en todas las rutas (en Next.js 16 el "middleware" se llama proxy)
supabase/     schema.sql para el SQL Editor de Supabase
scripts/      Generador de datos semilla
tests/        Pruebas unitarias (tests/unit) y E2E (tests/e2e)
```

## Sobre los datos

- Los valores actuales y metas de **diferimiento de consulta externa** (11.97 días; meta 9.6), **diferimiento de procedimientos** (5.02 días) y **avance del desembalse quirúrgico** (68.1 %; meta 100 %) provienen del trabajo académico. En `data/kpis.ts` están marcados con `// [TRABAJO]`.
- Todo lo demás está marcado con `// [SIMULADO]`: los otros indicadores, las series mensuales, los valores por establecimiento y los datos de hospitalización y farmacia.

**Todos los datos son demostrativos. Esta aplicación no usa ni almacena datos reales de pacientes.**
