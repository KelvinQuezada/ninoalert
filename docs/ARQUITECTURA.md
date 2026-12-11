# Arquitectura de NiñoAlert

Este documento describe la arquitectura técnica, los flujos de datos y las decisiones de diseño de NiñoAlert. La plataforma es una **demostración académica** con datos simulados.

---

## 1. Visión general

NiñoAlert es una aplicación monolítica de tres capas con un frontend SPA, una API REST/WebSocket y una base de datos relacional. Adicionalmente expone una API específica para dispositivos IoT y un agente de IA desacoplado del proveedor del modelo.

```mermaid
flowchart LR
    subgraph Cliente
        U[Usuario web<br/>Admin / Operador / Ciudadano]
        E[Dispositivo ESP32<br/>o simulador]
    end

    subgraph Frontend["Frontend React + Vite"]
        UI[Interfaz MUI]
        RT[Socket.IO Client]
        AX[Axios]
    end

    subgraph Backend["Backend Node + Express"]
        API[API REST /api]
        WS[Socket.IO]
        AUTH[Auth JWT + Roles]
        RISK[Motor de riesgos]
        ALERT[Ciclo de alertas]
        AGENT[Agente NiñoAlert AI]
        SIM[Simulador IoT]
        AUD[Auditoría]
    end

    subgraph Datos
        PG[(PostgreSQL<br/>ninoalert_db)]
        FS[(uploads/<br/>fotos)]
    end

    subgraph IA["Proveedor IA opcional"]
        LLM[API compatible OpenAI]
    end

    U --> UI
    UI --> AX --> API
    UI <--> RT
    E -->|HTTP x-device-id/token| API
    API --> AUTH
    API --> RISK
    API --> ALERT
    API --> AGENT
    API --> AUD
    API --> PG
    API --> FS
    RISK --> PG
    ALERT --> PG
    AGENT -->|si hay API Key| LLM
    AGENT -->|modo demo| RISK
    SIM --> PG
    RISK --> WS
    ALERT --> WS
    WS --> RT
```

### Capas

| Capa | Responsabilidad |
| --- | --- |
| Presentación | React, MUI, Recharts, Leaflet, Socket.IO Client. |
| Aplicación | Controladores Express, validación Zod, autorización por roles. |
| Dominio | Servicios de riesgo, alertas, mediciones, auditoría y agente IA. |
| Infraestructura | PostgreSQL, almacenamiento local de imágenes, proveedor LLM. |
| Dispositivos | API HTTP autenticada por dispositivo; simulador para demo. |

---

## 2. Estructura del backend

```
backend/src/
├── app.ts                 Express, CORS, Helmet, rate limit, rutas
├── index.ts               HTTP server, Socket.IO, simulador automático, shutdown
├── config/env.ts          Validación de entorno con Zod
├── database/
│   ├── pool.ts            Pool pg + parser de NUMERIC
│   ├── migrate.ts         Runner de migraciones SQL
│   └── seed.ts            Datos de demostración idempotentes
├── middleware/
│   ├── auth.ts            requireAuth / requireRole
│   └── error.ts           asyncHandler + manejador central
├── realtime.ts            Emisión de eventos Socket.IO
├── routes/                Routers REST
├── controllers/           Entrada/salida HTTP
├── services/
│   ├── risk.service.ts    Cálculo y explicación del riesgo
│   ├── prediction.service.ts  Proyección estadística de corto plazo
│   ├── umbrales.ts        Umbrales por defecto y normalización
│   ├── alert.service.ts   Creación, deduplicación y resolución de alertas
│   ├── measurement.service.ts  Alta y consulta de mediciones
│   └── audit.service.ts   Registro de auditoría
├── agents/
│   └── ninoalert.agent.ts Reglas demo + llamada LLM
├── ai/
│   ├── context.ts         Contexto de BD para el agente
│   └── provider.ts        Cliente compatible OpenAI
└── iot/
    ├── simulator.service.ts Generación de lecturas
    └── simulator.ts         CLI del simulador
```

### Decisiones técnicas

- **CommonJS + `tsx`** en desarrollo para evitar extensiones `.js` en imports y simplificar la ejecución con TypeScript.
- **Compilación con `tsc`** a `dist/` para producción (`npm start`).
- **SQL puro** con migraciones versionadas, sin ORM, para mantener transparencia y control del esquema.
- **UUID** (`gen_random_uuid()`) en entidades principales.
- **Triggers** `actualizado_en` para auditoría temporal básica.
- **Parser de NUMERIC** de `pg` convertido a `number` para que Recharts reciba valores numéricos.
- **Subida de fotos** por JSON base64 validado con *magic bytes*, evitando una dependencia adicional de multipart.

---

## 3. Modelo de datos

```mermaid
erDiagram
    ROLES ||--o{ USUARIOS : asigna
    USUARIOS ||--o{ RECUPERACIONES : solicita
    USUARIOS ||--o{ REPORTES : crea
    USUARIOS ||--o{ CONVERSACIONES : inicia
    CONVERSACIONES ||--o{ MENSAJES : contiene
    ZONAS ||--o{ SENSORES : agrupa
    ZONAS ||--o{ ALERTAS : genera
    ZONAS ||--o{ REFUGIOS : ubica
    ZONAS ||--o{ MEDICIONES : recibe
    SENSORES ||--o{ MEDICIONES : produce
    SENSORES ||--o| DISPOSITIVOS_IOT : identifica
    MEDICIONES ||--o{ ALERTAS : respalda
    USUARIOS ||--o{ AUDITORIA : registra
```

### Tablas principales

| Tabla | Propósito |
| --- | --- |
| `roles` | Catálogo de roles (`ADMINISTRADOR`, `OPERADOR`, `CIUDADANO`). |
| `usuarios` | Cuentas con hash bcrypt, rol, estado y último acceso. |
| `recuperacion_password` | Tokens SHA-256 con expiración. |
| `zonas` | Zonas monitoreadas con coordenadas, radio y umbrales JSONB. |
| `sensores` | Sensores por zona, tipo, estado y bandera de simulación. |
| `dispositivos_iot` | Identidad y token hash por sensor. |
| `mediciones` | Lluvia, nivel, humedad, temperatura y fuente. |
| `alertas` | Nivel, puntaje, factores JSONB, estado y origen. |
| `reportes_ciudadanos` | Eventos comunitarios con estado de revisión y foto. |
| `refugios` | Puntos de atención con verificación y bandera demostrativa. |
| `conversaciones` / `mensajes` | Historial del agente IA. |
| `configuraciones` | Parámetros internos y marca del seed. |
| `auditoria` | Trazabilidad de acciones. |
| `migraciones` | Control de versiones del esquema. |

### Índices relevantes

- Mediciones por `zona_id`, `sensor_id` y `registrado_en`.
- Alertas por `zona_id`, `nivel`, `estado` y `creado_en`.
- Reportes por `estado`, `tipo` y `creado_en`.
- Conversaciones por `usuario_id` y `actualizado_en`.

---

## 4. Flujo de una medición

```mermaid
sequenceDiagram
    participant D as Dispositivo / Simulador
    participant API as Express
    participant MS as measurement.service
    participant DB as PostgreSQL
    participant RS as risk.service
    participant AS as alert.service
    participant WS as Socket.IO

    D->>API: POST /api/iot/measurements (headers de dispositivo)
    API->>DB: Validar dispositivo y token bcrypt
    API->>MS: registrarMedicion(datos, {evaluar:true})
    MS->>DB: INSERT mediciones
    MS->>RS: evaluarZona(zona_id)
    RS->>DB: Consultar lluvia, nivel, humedad y tendencia
    RS-->>MS: Evaluación (nivel, puntaje, factores)
    MS->>AS: evaluarZonaYAlertar(zona_id)
    alt NARANJA o ROJO
        AS->>DB: Crear o actualizar alerta activa
        AS->>WS: emitir alerta:nueva
    else VERDE o AMARILLO
        AS->>DB: Resolver alertas activas previas
        AS->>WS: emitir alerta:actualizada
    end
    MS->>WS: emitir medicion:nueva
    MS-->>API: Resultado
    API-->>D: 201 Created
```

### Reglas del motor

1. Se calculan cinco factores: lluvia 1 h, lluvia 24 h, nivel actual, humedad y tendencia.
2. Cada factor recibe 0–3 puntos según los umbrales configurados para la zona.
3. El puntaje es `Σ (puntos/3 × peso × 100)`, redondeado a un decimal.
4. El nivel por puntaje se calcula con cortes en 20, 45 y 70.
5. Los factores independientes (lluvia y nivel) pueden elevar el nivel final.
6. Humedad y tendencia no elevan por sí solas a ROJO.
7. Sin datos suficientes, se reporta VERDE por defecto con una advertencia explícita.
8. **Anticipación (opcional):** si la proyección estima un cruce del umbral naranja o rojo en menos de 2 h, se agrega un sexto factor con peso `0.08` y hasta 3 puntos. Se suma al puntaje existente; no reemplaza ni modifica los pesos base.
9. El **nivel actual** y la **humedad** se toman de la última lectura de la zona en las últimas 3 h. La lluvia de 1 h y 24 h son acumulados. Así, una medición manual reciente se refleja de inmediato en el color del mapa.

### Predicción de corto plazo (Fase 1)

`prediction.service.ts` toma las mediciones de las últimas **6 horas** de cada zona y ajusta una regresión lineal ponderada, donde las lecturas más recientes tienen mayor peso. La pendiente se expresa en cm/h y se usa para:

- Proyectar el nivel del río a 1, 2 y 3 h (`proyeccion[]`).
- Estimar en cuántas horas se cruzaría el umbral naranja o rojo, con un horizonte máximo de 12 h.
- Estimar la tendencia de la lluvia con el mismo método.
- Calcular una `confianza` (`ALTA`, `MEDIA`, `BAJA`) a partir del número de lecturas, horas cubiertas, R² y dispersión relativa.
- Redactar una `explicacion` en español y una serie mixta (`real` / `proyectado`) lista para Recharts.

La proyección es puramente estadística, se calcula sobre datos ficticios y **no es un pronóstico oficial**. El frontend la muestra en las tarjetas `ProyeccionCard` del dashboard y del mapa, con líneas de umbral y proyección punteada.

### Deduplicación de alertas

`alert.service.ts` busca una alerta `ACTIVA` o `RECONOCIDA` de la misma zona y nivel. Si existe, actualiza su medición, puntaje y factores en lugar de crear duplicados. Si el riesgo baja a VERDE o AMARILLO, las alertas activas se resuelven.

---

## 5. Tiempo real

Socket.IO autentica el handshake con el mismo JWT de la API:

```ts
io.use((socket, next) => {
  const payload = jwt.verify(socket.handshake.auth.token, JWT_SECRET);
  // valida usuario activo en BD
});
```

Eventos emitidos:

| Evento | Origen | Uso en el frontend |
| --- | --- | --- |
| `medicion:nueva` | Alta de medición | Actualizar dashboard y monitoreo. |
| `alerta:nueva` | Alerta NARANJA/ROJO | Campana, toast y refresco. |
| `alerta:actualizada` | Resolución/cambio | Refresco de tablas. |
| `reporte:nuevo` | Reporte ciudadano | Aviso a operadores. |
| `reporte:actualizado` | Revisión | Refresco de reportes. |
| `simulador:ciclo` | Simulador | Refresco y feedback. |
| `conectado` | Conexión | Indicador “En vivo”. |

El frontend usa un `SocketProvider` que reconecta automáticamente y evita mostrar notificaciones duplicadas.

---

## 6. Agente NiñoAlert AI

### Principios

- **Solo datos de la base de datos.** El contexto se construye en `ai/context.ts` con zonas, evaluaciones, alertas y mediciones.
- **Distinción explícita** entre datos confirmados, simulados y desconocidos.
- **Sin invención:** si falta un dato, el agente debe decir que no está disponible.
- **Sin órdenes de evacuación:** solo recomendaciones preventivas y remisión a autoridades.
- **Modo demo:** si `LLM_API_KEY` está vacía, se usa un motor de reglas local que responde con los mismos datos.

### Flujo

```mermaid
sequenceDiagram
    participant U as Usuario
    participant API as POST /api/chat
    participant CTX as ai/context
    participant AG as ninoalert.agent
    participant LLM as Proveedor LLM

    U->>API: mensaje + conversacionId
    API->>API: Guarda mensaje del usuario
    API->>CTX: Construye contexto desde PostgreSQL
    API->>AG: responderAgente(mensaje, historial, usuario)
    alt LLM_API_KEY configurada
        AG->>LLM: /chat/completions con contexto y reglas
        LLM-->>AG: Respuesta
    else Modo demo
        AG->>AG: Reglas locales + datos
    end
    AG-->>API: Respuesta + fuentes + aviso
    API->>API: Guarda respuesta
    API-->>U: mensaje, modo, fuentes, aviso
```

### Configuración

```env
LLM_API_KEY=
LLM_BASE_URL=https://api.openai.com/v1
LLM_MODEL=gpt-4o-mini
```

Cualquier proveedor compatible con el endpoint `/chat/completions` de OpenAI puede usarse cambiando `LLM_BASE_URL` y `LLM_MODEL`. **No se realizan llamadas externas si no hay API Key.**

---

## 7. Frontend

### Organización

- `layouts/AppLayout.tsx`: sidebar, barra superior, notificaciones, menú de usuario y pie.
- `layouts/AuthShell.tsx`: diseño de autenticación con panel informativo.
- `context/AuthContext.tsx`: token en `localStorage`, perfil y roles.
- `context/SocketContext.tsx`: conexión, eventos y toasts.
- `components/`: tarjetas, chips de riesgo, estados vacíos, carga, diálogos.
- `pages/`: dashboard, monitoreo, mapa, alertas, reportes, chat y administración.
- `services/api.ts`: cliente Axios con interceptor 401 y módulos por dominio.
- `utils/riesgo.ts`: colores, etiquetas y formatos en español.

### Rutas

| Ruta | Acceso |
| --- | --- |
| `/login`, `/registro`, `/recuperar`, `/restablecer` | Público |
| `/dashboard` | Autenticado |
| `/monitoreo`, `/mapa`, `/alertas`, `/reportes`, `/chat` | Autenticado |
| `/admin` | Solo `ADMINISTRADOR` |

### Diseño

- Paleta: azul marino `#0B2A4A`, azul tecnológico `#0EA5E9`, blanco y colores de riesgo.
- Riesgo: verde `#16A34A`, amarillo `#EAB308`, naranja `#F97316`, rojo `#DC2626`.
- Tipografía Inter / Segoe UI, tarjetas con bordes suaves y sombras discretas.
- Responsive: sidebar permanente en escritorio y drawer en móvil.
- Etiquetas y mensajes en español; avisos de demostración visibles.

---

## 8. Seguridad

```mermaid
flowchart TD
    A[Solicitud] --> B{Rate limit}
    B -->|excedido| X[429]
    B --> C{Helmet + CORS}
    C -->|origen no permitido| X
    C --> D{Ruta protegida}
    D -->|no| E[Controlador público]
    D -->|sí| F{JWT válido y usuario activo}
    F -->|no| Y[401]
    F --> G{¿Rol autorizado?}
    G -->|no| Z[403]
    G --> H[Validación Zod]
    H --> I[Servicio de dominio]
    I --> J[(PostgreSQL)]
```

Controles implementados:

- bcrypt para contraseñas y tokens de dispositivo.
- JWT firmado con secreto de al menos 32 caracteres.
- Verificación de usuario activo en cada solicitud autenticada.
- Roles y permisos por endpoint.
- Validación de entrada con Zod en controladores.
- Consultas parametrizadas.
- Helmet, CORS restringido, rate limiting global y específico.
- Límite de tamaño JSON (8 MB) y de fotos (4 MB, tipos permitidos).
- Auditoría de acciones sensibles.
- Secretos fuera del repositorio.

### Recomendaciones para producción

1. Cambiar credenciales demo y `JWT_SECRET`.
2. Configurar `DEMO_EXPOSE_RESET_TOKEN=false` e integrar correo real.
3. Servir todo por HTTPS y restringir `CORS_ORIGIN` al dominio exacto.
4. Usar un usuario de PostgreSQL con permisos mínimos.
5. Migrar imágenes a almacenamiento externo.
6. Configurar backups automáticos y monitoreo.
7. Revisar logs y auditoría periódicamente.

---

## 9. Escalabilidad y límites

- El cálculo de riesgo se realiza por zona y por medición; para volúmenes altos conviene cachear evaluaciones y usar colas.
- Socket.IO requiere un adaptador (Redis) si se despliega en varias instancias.
- Las mediciones históricas del seed son 5 376 filas (32 sensores × 168 horas).
- El simulador es una herramienta de demostración, no un modelo hidrológico.
- El agente IA no reemplaza sistemas oficiales de alerta temprana.

---

## 10. Decisiones y supuestos

| Decisión | Motivo |
| --- | --- |
| PostgreSQL local en desarrollo | Disponible en el equipo; se evita Docker con daemon apagado. |
| CommonJS + tsx | Simplicidad de imports y ejecución directa. |
| SQL puro + migraciones propias | Control total y transparencia académica. |
| Alertas solo NARANJA/ROJO | Evitar fatiga de alertas y ruido en la demo. |
| Refugios marcados como demostrativos | Evitar que se confundan con puntos oficiales. |
| Fotos base64 con validación por magic bytes | Menos dependencias y superficie de ataque controlada. |
| Seed idempotente | Repetir pruebas sin duplicar datos. |
| Modo demo del agente | La aplicación funciona sin servicios de pago ni API keys. |
