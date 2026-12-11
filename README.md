# NiñoAlert

**Sistema inteligente de prevención y gestión de riesgos naturales asociados al Fenómeno de El Niño en Ecuador.**

NiñoAlert es una aplicación web full-stack de **demostración académica** que integra monitoreo ambiental con sensores IoT simulados, un motor de riesgos con umbrales configurables, alertas en tiempo real, reportes ciudadanos, un mapa interactivo y un agente de inteligencia artificial que responde **solo con datos de la base de datos**.

> ⚠️ **Aviso importante:** todos los datos incluidos son ficticios y de demostración. NiñoAlert no emite alertas oficiales, pronósticos meteorológicos ni órdenes de evacuación. Ante una emergencia real, sigue las indicaciones del SGR, ECU 911, INHAMI y las autoridades locales.

---

## Capturas

Las capturas se generan automáticamente con Playwright en [`docs/screenshots`](docs/screenshots):

| Módulo | Archivo |
| --- | --- |
| Inicio de sesión | `01-login.png` |
| Dashboard | `02-dashboard.png` |
| Simulador IoT | `03-simulador.png` |
| Monitoreo | `04-monitoreo.png` |
| Mapa interactivo | `05-mapa.png` |
| Detalle de alerta | `06-alerta-detalle.png` |
| Centro de alertas | `07-alertas.png` |
| Reportes ciudadanos | `08-reportes.png` |
| Agente NiñoAlert AI | `09-chat.png` |
| Administración | `10-admin.png` |
| Usuarios | `11-admin-usuarios.png` |
| Auditoría | `12-admin-auditoria.png` |
| Vista móvil | `13-login-movil.png`, `14-dashboard-movil.png`, `15-reportes-movil.png` |

---

## Stack tecnológico

| Capa | Tecnologías |
| --- | --- |
| Frontend | React 18, Vite 6, TypeScript, Material UI 6, React Router 6, Axios, Recharts, Leaflet + OpenStreetMap, Socket.IO Client |
| Backend | Node.js, Express 4, TypeScript, JWT, Zod, bcryptjs, Helmet, CORS, express-rate-limit, Socket.IO |
| Base de datos | PostgreSQL 19 (`ninoalert_db`), SQL puro con migraciones propias |
| IA | Proveedor compatible con OpenAI (`/chat/completions`) o **modo demostración por reglas** si no hay API Key |
| IoT | API HTTP autenticada por dispositivo (`x-device-id`, `x-device-token`), simulador incluido y guía ESP32 |
| Pruebas | Playwright E2E (escritorio y móvil) con capturas |
| Despliegue | Vercel (frontend), Render (API + PostgreSQL), Docker Compose opcional |

---

## Estructura del proyecto

```
ninoalert/
├── backend/                 API REST, motor de riesgos, agente IA e IoT
│   ├── src/
│   │   ├── config/          Validación de variables de entorno
│   │   ├── controllers/     Controladores HTTP
│   │   ├── database/        Pool, migrador y seed de demostración
│   │   ├── iot/             Simulador de sensores
│   │   ├── middleware/      Autenticación, roles y errores
│   │   ├── routes/          Rutas REST
│   │   ├── services/        Riesgo, alertas, mediciones y auditoría
│   │   ├── agents/          Agente NiñoAlert AI
│   │   └── app.ts           Aplicación Express
│   ├── uploads/             Evidencias fotográficas de reportes
│   └── .env.example
├── frontend/                Aplicación React + Vite + MUI
│   └── src/
│       ├── components/      Componentes reutilizables
│       ├── context/         Sesión y tiempo real
│       ├── layouts/         Layout autenticado y de autenticación
│       ├── pages/           Dashboard, monitoreo, mapa, alertas, reportes, chat, admin
│       ├── services/        Cliente Axios
│       └── utils/           Colores, formatos y etiquetas
├── database/
│   ├── migrations/          Esquema canónico
│   ├── seeds/               Reservado para seeds SQL adicionales
│   └── schema.sql           Copia del esquema
├── docs/                    Arquitectura, API, ESP32, despliegue y capturas
├── tests/e2e/               Pruebas Playwright
├── docker-compose.yml       PostgreSQL + API + frontend (opcional)
├── render.yaml              Blueprint de Render
└── frontend/vercel.json / render.yaml / docker-compose.yml
```

---

## Requisitos

- Node.js 20 o superior (probado con Node 26).
- npm 10 o superior.
- PostgreSQL 16 o superior (probado con PostgreSQL 19).
- Opcional: pgAdmin 4, Docker Desktop.

---

## Instalación local

### 1. Clonar e instalar dependencias

```bash
git clone <url-del-repositorio> ninoalert
cd ninoalert
npm install                 # Playwright (raíz)
npm run install:all         # backend + frontend
```

Si npm bloquea los scripts de `esbuild`, apruébalos:

```bash
npm --prefix frontend install-scripts approve esbuild
```

### 2. Crear la base de datos

Con `psql` (en Windows suele estar en `C:\Program Files\PostgreSQL\19\bin\psql.exe`):

```bash
psql -h 127.0.0.1 -U postgres -c "CREATE DATABASE ninoalert_db ENCODING 'UTF8' TEMPLATE template0;"
```

También puedes crearla desde pgAdmin. **No elimines bases existentes.**

### 3. Configurar variables de entorno

```bash
cd backend
cp .env.example .env
```

Edita `backend/.env` con tus credenciales locales. Ejemplo de valores:

```env
PORT=4000
NODE_ENV=development
CORS_ORIGIN=http://localhost:5173
PUBLIC_BASE_URL=http://localhost:4000
FRONTEND_URL=http://localhost:5173

DATABASE_URL=postgresql://postgres:TU_CONTRASENA@127.0.0.1:5432/ninoalert_db
PGSSL=false

JWT_SECRET=<cadena-aleatoria-de-64-caracteres>
JWT_EXPIRES_IN=8h

LLM_API_KEY=
LLM_BASE_URL=https://api.openai.com/v1
LLM_MODEL=gpt-4o-mini

DEMO_EXPOSE_RESET_TOKEN=true
IOT_SIM_INTERVAL_MS=60000
IOT_SIM_AUTO=false
```

> `JWT_SECRET` debe tener al menos 32 caracteres. Puedes generarlo con `node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"`.
>
> El archivo `.env` está ignorado por Git. Nunca subas credenciales reales.

### 4. Migrar y sembrar datos de demostración

```bash
npm run migrate    # aplica database/migrations/001_init.sql
npm run seed       # usuarios, 26 zonas de todo el Ecuador, 104 sensores, mediciones, alertas, reportes y refugios
```

El seed es idempotente: si detecta la marca `demo_seed_aplicado`, no duplica los datos.

### 5. Ejecutar en desarrollo

En dos terminales:

```bash
npm run dev:backend     # http://localhost:4000
npm run dev:frontend    # http://localhost:5173
```

- API: <http://localhost:4000/api>
- Salud: <http://localhost:4000/api/salud>
- Aplicación: <http://localhost:5173>

También puedes iniciar el simulador IoT de forma independiente:

```bash
cd backend
npm run iot:sim            # ciclo continuo
npx tsx src/iot/simulator.ts --once   # un solo ciclo
```

---

## Usuarios de demostración

| Rol | Correo | Contraseña |
| --- | --- | --- |
| ADMINISTRADOR | `admin@ninoalert.ec` | `Admin123!` |
| OPERADOR | `operador@ninoalert.ec` | `Operador123!` |
| CIUDADANO | `ciudadano@ninoalert.ec` | `Ciudadano123!` |

Estas credenciales son **solo para la demostración local**. En un despliegue real deben cambiarse y no documentarse públicamente.

---

## Módulos funcionales

### Autenticación y roles
- Registro ciudadano, inicio y cierre de sesión con JWT.
- Recuperación de contraseña con token SHA-256 y expiración de 30 minutos.
- En desarrollo, si `DEMO_EXPOSE_RESET_TOKEN=true`, el token se muestra en pantalla; en producción debe enviarse por correo y mantenerse en `false`.
- Roles: `ADMINISTRADOR`, `OPERADOR`, `CIUDADANO`, con protección de rutas en frontend y backend.

### Dashboard
- KPIs: nivel general, alertas activas/críticas, lluvia máxima en 24 h, nivel de río, humedad y sensores.
- Gráficos de lluvia, nivel de río, alertas por nivel e historial de 7 días.
- Estado de todas las zonas y últimas alertas.
- Actualización automática por Socket.IO y botón de simulación.

### Monitoreo
- Filtros por zona y tipo de sensor.
- Gráfico histórico del sensor seleccionado.
- Tabla de mediciones con fuente (`SENSOR`, `SIMULADOR`, `MANUAL`).
- Registro manual de mediciones para administradores y operadores.
- Ejecución del simulador IoT desde la interfaz.

### Motor de riesgos
- Umbrales configurables por zona para lluvia 1 h, lluvia 24 h, nivel de río, humedad y tendencia.
- Puntaje ponderado de 0 a 100 y niveles `VERDE`, `AMARILLO`, `NARANJA`, `ROJO`.
- Reglas de seguridad: humedad y tendencia no elevan por sí solas a ROJO; un factor independiente puede elevar el nivel.
- Si no hay datos suficientes, la zona se reporta como VERDE **por defecto**, indicando explícitamente que no hay confirmación de ausencia de riesgo.
- Alertas automáticas solo para `NARANJA` y `ROJO`; al bajar el riesgo se resuelven.
- **Predicción de corto plazo:** regresión lineal ponderada sobre las últimas 6 h de nivel del río, proyección a 1/2/3 h, estimación de cruce de umbrales naranja/rojo (hasta 12 h), confianza alta/media/baja y explicación en lenguaje natural. Si el cruce se proyecta en menos de 2 h, el motor agrega un factor de **anticipación** (peso 8 %) sin reemplazar los factores existentes.

### Alertas en tiempo real
- Ciclo de vida: `ACTIVA` → `RECONOCIDA` → `RESUELTA`.
- Notificaciones por Socket.IO, campana en la barra superior y actualización de tablas.
- Detalle con factores, puntaje, umbrales y recomendaciones preventivas.

### Mapa interactivo
- OpenStreetMap con capas de zonas (círculos por radio y color de riesgo), sensores, reportes validados y refugios demostrativos.
- Leyenda, conteo por nivel y panel lateral de zonas.
- Los refugios están marcados como **no verificados / demostrativos**.

### Reportes ciudadanos
- Creación con tipo, descripción, zona, coordenadas y foto opcional (JPG/PNG/WEBP, máximo 4 MB).
- Validación de imágenes por *magic bytes* en el backend.
- Revisión por operadores: `PENDIENTE` → `VALIDADO` / `RECHAZADO`.
- Los ciudadanos solo ven sus propios reportes y los validados.

### NiñoAlert AI
- Responde en español usando exclusivamente el contexto de la base de datos.
- Distingue datos confirmados, simulados y desconocidos.
- No inventa cifras ni emite órdenes de evacuación.
- **Modo demo:** si no hay `LLM_API_KEY`, responde con reglas locales y datos reales.
- **Modo LLM:** compatible con cualquier API tipo OpenAI mediante `LLM_BASE_URL` y `LLM_MODEL`.

### Administración
- Estadísticas generales, usuarios, roles y estado activo.
- Auditoría de acciones sensibles.
- Configuración visible (sin secretos).
- Protección para no desactivar la propia cuenta ni cambiar el propio rol.

---

## Motor de riesgo: resumen del cálculo

| Factor | Peso | Umbrales por defecto (amarillo / naranja / rojo) |
| --- | --- | --- |
| Lluvia acumulada 24 h | 25 % | 30 / 70 / 120 mm |
| Nivel del río | 30 % | 80 / 160 / 240 cm |
| Lluvia última hora | 20 % | 5 / 15 / 30 mm |
| Humedad del suelo | 15 % | 55 / 70 / 85 % |
| Tendencia del río | 10 % | 5 / 15 / 30 cm/h |

Cada factor recibe 0–3 puntos según el umbral. El puntaje final es la suma ponderada normalizada a 100. La escala por puntaje es:

- `VERDE`: < 20
- `AMARILLO`: 20–44.9
- `NARANJA`: 45–69.9
- `ROJO`: ≥ 70

Además, los factores independientes (lluvia 24 h, nivel y lluvia 1 h) pueden elevar el nivel final aunque el promedio ponderado sea menor.

De forma **adicional y opcional**, el motor agrega el factor de anticipación (8 %) cuando la proyección estima un cruce de umbral naranja o rojo en menos de 2 h. No modifica los pesos ni los umbrales de la tabla y se ignora cuando no hay tendencia suficiente.

Documentación detallada: [`docs/ARQUITECTURA.md`](docs/ARQUITECTURA.md).

---

## API

La documentación de endpoints, ejemplos y códigos de error está en [`docs/API.md`](docs/API.md).

Endpoints principales:

- `POST /api/auth/login`, `POST /api/auth/registro`, `POST /api/auth/recuperar`, `POST /api/auth/restablecer`
- `GET /api/dashboard/resumen`
- `GET /api/zonas`, `GET /api/sensores`, `GET /api/mediciones`
- `GET /api/alertas`, `PATCH /api/alertas/:id/estado`
- `GET /api/riesgo/zonas`, `POST /api/riesgo/evaluar`
- `GET /api/riesgo/predicciones`, `GET /api/riesgo/prediccion/:zonaId`
- `GET /api/reportes`, `POST /api/reportes`, `PATCH /api/reportes/:id/revision`
- `GET /api/refugios`
- `GET /api/chat/estado`, `POST /api/chat`
- `POST /api/iot/measurements` (dispositivo), `POST /api/iot/simular` (operador/admin)
- `GET /api/admin/estadisticas`, `GET /api/admin/usuarios`, `GET /api/admin/auditoria`

---

## Pruebas end-to-end

Con el backend y el frontend en ejecución:

```bash
npm run test:e2e
```

La configuración usa el **Google Chrome instalado** (`channel: 'chrome'`) para evitar descargas grandes. Si Chrome no está disponible, ejecuta `npx playwright install chromium` y elimina `channel: 'chrome'` de `playwright.config.ts`. También funciona el canal `msedge` si tienes Microsoft Edge.

Las pruebas cubren:

1. Salud de la API y carga del login.
2. Login y dashboard con datos, incluida la tarjeta de **Proyección** y el endpoint de predicciones.
3. Simulador IoT.
4. Monitoreo y registro manual.
5. Mapa y capas, incluida la proyección de la zona activa.
6. Alertas y detalle de factores.
7. Creación y validación de un reporte ciudadano.
8. Chat del agente IA en modo demo.
9. Panel de administración (usuarios, auditoría, configuración).
10. Vista móvil y acceso ciudadano.

Las capturas se guardan en `docs/screenshots/`. El reporte HTML en `docs/playwright-report/`.

> Las pruebas crean un reporte ciudadano de demostración adicional en cada ejecución. Si deseas reiniciar los datos, elimina la base `ninoalert_db` y vuelve a ejecutar migraciones y seed **solo en un entorno de desarrollo**.

---

## Seguridad

- Contraseñas con `bcrypt` (12 rondas en usuarios, 10 en tokens de dispositivo).
- JWT con expiración configurable y verificación de usuario activo en cada solicitud.
- Autorización por roles en rutas sensibles.
- Validación de entrada con Zod.
- Helmet, CORS restringido y rate limiting global, de login y de IoT.
- Consultas parametrizadas con `pg` (sin concatenación de valores).
- Secretos en variables de entorno, `.env` fuera de Git.
- Fotos de reportes validadas por tipo real de archivo y tamaño.
- Auditoría de acciones administrativas y operativas.
- Mensajes de error que no exponen detalles internos en producción.

Checklist de producción en [`docs/DESPLIEGUE.md`](docs/DESPLIEGUE.md).

---

## Despliegue

- **Frontend:** Vercel (`frontend/vercel.json`).
- **Backend:** Render (`render.yaml`) o cualquier servicio Node con PostgreSQL.
- **Base de datos:** Render PostgreSQL o un PostgreSQL administrado.
- **Docker:** `docker-compose.yml` opcional para levantar PostgreSQL + API + frontend.

Guía paso a paso: [`docs/DESPLIEGUE.md`](docs/DESPLIEGUE.md).

---

## IoT / ESP32

La guía de hardware, cableado, firmware de ejemplo y contrato HTTP está en [`docs/ESP32.md`](docs/ESP32.md).

Resumen del envío de una lectura:

```http
POST /api/iot/measurements
x-device-id: GUAY-LLU-01
x-device-token: <token-del-dispositivo>
Content-Type: application/json

{
  "precipitacionMm": 12.4,
  "nivelAguaCm": 98.2,
  "humedadSueloPct": 74.1,
  "temperaturaC": 27.3
}
```

Cada sensor puede tener un dispositivo asociado con token propio. El token se muestra **una sola vez** al generarlo o regenerarlo desde el panel de administración.

---

## Limitaciones de la demostración

- Los datos, zonas, refugios, reportes y credenciales son ficticios.
- Los sensores son simulados; no hay hardware real conectado.
- No se integra con fuentes oficiales (INHAMI, SGR, ECU 911) ni con servicios de pago.
- El envío real de correos de recuperación no está implementado; en demo el token se muestra en pantalla.
- Las imágenes se guardan en disco local; en producción se recomienda almacenamiento externo (S3 u equivalente).
- El agente IA puede fallar o responder de forma incompleta; siempre debe validarse con fuentes oficiales.

---

## Documentación adicional

- [Arquitectura](docs/ARQUITECTURA.md)
- [API](docs/API.md)
- [Guía ESP32 / IoT](docs/ESP32.md)
- [Despliegue](docs/DESPLIEGUE.md)

---

## Licencia

Proyecto académico de demostración. Uso educativo. Las marcas y nombres de instituciones mencionados pertenecen a sus respectivos titulares.
