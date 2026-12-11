# API de NiñoAlert

API REST construida con Express + TypeScript. Todas las rutas usan el prefijo `/api`.

- **Base local:** `http://localhost:4000/api`
- **Formato:** JSON (`Content-Type: application/json`)
- **Autenticación:** `Authorization: Bearer <JWT>` salvo rutas públicas.
- **Healthcheck:** `GET /api/salud`

> Todos los datos son ficticios y de demostración.

---

## Códigos de estado

| Código | Significado |
| --- | --- |
| 200 | OK |
| 201 | Recurso creado |
| 400 | Solicitud inválida (validación Zod o regla de negocio) |
| 401 | No autenticado o token inválido/expirado |
| 403 | Autenticado sin permisos suficientes |
| 404 | Recurso no encontrado |
| 429 | Demasiadas solicitudes |
| 500 | Error interno |
| 503 | Base de datos no disponible |

Formato de error:

```json
{ "error": "Mensaje legible en español", "codigo": "CODIGO_INTERNO" }
```

---

## Autenticación (`/api/auth`)

### `POST /registro` (público)
Crea una cuenta con rol `CIUDADANO`.

```json
{
  "nombre": "María Pérez",
  "correo": "maria@example.com",
  "contrasena": "ClaveSegura123!",
  "telefono": "+593900000000"
}
```

Respuesta `201`:

```json
{ "mensaje": "Cuenta creada correctamente.", "usuario": { "id": "uuid", "nombre": "María Pérez", "rol": "CIUDADANO" } }
```

### `POST /login` (público, rate limit)
```json
{ "correo": "admin@ninoalert.ec", "contrasena": "Admin123!" }
```

Respuesta `200`:

```json
{
  "token": "<jwt>",
  "usuario": { "id": "uuid", "nombre": "Administrador Demo", "correo": "admin@ninoalert.ec", "rol": "ADMINISTRADOR" }
}
```

### `GET /me` (auth)
Devuelve `{ "usuario": { ... } }` del token actual.

### `POST /logout` (auth)
Registra la acción en auditoría. El cliente debe descartar el token.

### `POST /recuperar` (público, rate limit)
```json
{ "correo": "usuario@example.com" }
```

Con `DEMO_EXPOSE_RESET_TOKEN=true` devuelve además:

```json
{ "modoDemo": true, "token": "<token>", "nota": "Token expuesto solo en entorno de demostración." }
```

En producción la respuesta es genérica para no revelar si el correo existe.

### `POST /restablecer` (público, rate limit)
```json
{ "token": "<token>", "contrasena": "NuevaClave123!" }
```

---

## Dashboard (`/api/dashboard`, auth)

### `GET /resumen`
Devuelve el resumen completo del panel:

```json
{
  "kpis": {
    "sensoresTotal": 32, "sensoresActivos": 32, "sensoresSimulados": 32,
    "alertasTotal": 8, "alertasActivas": 4, "alertasCriticas": 0,
    "zonasTotal": 8, "nivelGeneral": "NARANJA",
    "precipitacion24h": 84.3, "nivelRioMax": 188.2, "humedadPromedio": 71.5
  },
  "alertasPorNivel": { "VERDE": 0, "AMARILLO": 3, "NARANJA": 5, "ROJO": 0 },
  "evaluaciones": [ { "zona_id": "uuid", "nivel": "NARANJA", "puntaje": 38.3, "factores": [] } ],
  "series": {
    "lluvia": [{ "hora": "2026-01-01T00:00:00Z", "valor": 3.2 }],
    "nivel": [{ "hora": "2026-01-01T00:00:00Z", "valor": 120.1 }],
    "humedad": [{ "hora": "2026-01-01T00:00:00Z", "valor": 70.4 }]
  },
  "historialAlertas": [{ "dia": "2026-01-01", "AMARILLO": 2, "NARANJA": 1, "ROJO": 0 }],
  "ultimasAlertas": [],
  "actualizadoEn": "2026-01-01T12:00:00.000Z"
}
```

---

## Zonas (`/api/zonas`, auth)

| Método | Ruta | Rol | Descripción |
| --- | --- | --- | --- |
| GET | `/` | Todos | Lista zonas activas con umbrales y última evaluación. |
| GET | `/:id` | Todos | Detalle de una zona. |
| POST | `/` | ADMINISTRADOR | Crea una zona. |
| PUT | `/:id` | ADMINISTRADOR | Actualiza datos de la zona. |
| DELETE | `/:id` | ADMINISTRADOR | Desactiva la zona (borrado lógico). |
| PUT | `/:id/umbrales` | ADMINISTRADOR, OPERADOR | Actualiza umbrales del motor. |

Ejemplo de creación:

```json
{
  "nombre": "Guayaquil · Zona Norte",
  "provincia": "Guayas",
  "canton": "Guayaquil",
  "latitud": -2.16,
  "longitud": -79.92,
  "radioKm": 8,
  "poblacion": 350000,
  "descripcion": "Zona urbana de demostración."
}
```

### Umbrales
`PUT /:id/umbrales`

```json
{
  "lluvia_1h": [5, 15, 30],
  "lluvia_24h": [30, 70, 120],
  "nivel_rio": [80, 160, 240],
  "humedad": [55, 70, 85],
  "tendencia_nivel": [5, 15, 30]
}
```

Cada arreglo representa los cortes de **amarillo / naranja / rojo**.

---

## Sensores (`/api/sensores`, auth)

| Método | Ruta | Rol | Descripción |
| --- | --- | --- | --- |
| GET | `/` | Todos | Lista sensores con zona y dispositivo. |
| POST | `/` | ADMINISTRADOR | Crea sensor y genera token de dispositivo. |
| PUT | `/:id` | ADMINISTRADOR | Actualiza sensor. |
| POST | `/:id/token` | ADMINISTRADOR | Regenera token (se muestra una sola vez). |
| DELETE | `/:id` | ADMINISTRADOR | Desactiva sensor. |

El `POST /` y `POST /:id/token` devuelven `{ "dispositivo": { "deviceId": "...", "token": "..." } }`; el token no se vuelve a mostrar.

---

## Mediciones (`/api/mediciones`, auth)

| Método | Ruta | Rol | Descripción |
| --- | --- | --- | --- |
| GET | `/` | Todos | Lista mediciones con filtros `zonaId`, `sensorId`, `desde`, `hasta`, `limite`. |
| POST | `/` | ADMINISTRADOR, OPERADOR | Registra una medición manual y evalúa el riesgo. |
| POST | `/evaluar` | ADMINISTRADOR, OPERADOR | Fuerza la evaluación y generación de alertas de una zona. |

```json
{
  "sensorId": "uuid",
  "precipitacionMm": 12.4,
  "nivelAguaCm": 98.2,
  "humedadSueloPct": 74.1,
  "temperaturaC": 27.3,
  "registradoEn": "2026-01-01T12:00:00.000Z"
}
```

---

## Alertas (`/api/alertas`, auth)

| Método | Ruta | Rol | Descripción |
| --- | --- | --- | --- |
| GET | `/` | Todos | Lista con filtros `estado`, `nivel`, `zonaId`, `limite`. |
| PATCH | `/:id/estado` | ADMINISTRADOR, OPERADOR | Cambia estado (`RECONOCIDA`, `RESUELTA`). |

```json
{ "estado": "RECONOCIDA", "comentario": "Revisado por el operador de turno." }
```

---

## Riesgo (`/api/riesgo`, auth)

| Método | Ruta | Descripción |
| --- | --- | --- |
| GET | `/zonas` | Evalúa todas las zonas y devuelve factores y puntajes. |
| GET | `/zona/:zonaId` | Evalúa una zona. |
| GET | `/predicciones` | Proyección de corto plazo para todas las zonas activas. |
| GET | `/prediccion/:zonaId` | Proyección de corto plazo de una zona. |
| POST | `/evaluar` (ADMINISTRADOR, OPERADOR) | Evalúa y genera/actualiza alertas. |

Cada evaluación incluye `nivel`, `puntaje`, `factores[]`, `resumen`, `recomendacion`, `datos_suficientes` y `es_demostracion`. Cuando se proyecta un cruce de umbral en menos de 2 h se agrega el factor opcional `anticipacion` (peso `0.08`).

### Predicción de corto plazo

Disponible para cualquier usuario autenticado. Usa las lecturas de las últimas **6 horas** y una regresión lineal ponderada (las lecturas recientes pesan más). No requiere ninguna variable de entorno y funciona en modo demostración.

```json
{
  "prediccion": {
    "zona_id": "uuid",
    "zona_nombre": "Guayaquil · Zona Norte",
    "generado_en": "2026-12-10T15:00:00.000Z",
    "nivel_actual": 142.3,
    "nivel_actual_en": "2026-12-10T14:45:00.000Z",
    "tendencia_cm_h": 6.4,
    "tendencia_lluvia_mm_h": 1.2,
    "confianza": "ALTA",
    "calidad_datos": "8 lecturas en 5.5 h con tendencia estable (R² 0.71).",
    "proyeccion": [
      { "horas": 1, "nivel": 148.7, "lluvia_mm_h": 2.4 },
      { "horas": 2, "nivel": 155.1, "lluvia_mm_h": 3.6 },
      { "horas": 3, "nivel": 161.5, "lluvia_mm_h": 4.8 }
    ],
    "alcanza_naranja_en_h": 2.8,
    "alcanza_rojo_en_h": null,
    "umbrales": { "naranja": 160, "rojo": 240 },
    "explicacion": "Nivel actual 142.3 cm y tendencia subiendo 6.4 cm/h...",
    "serie": [{ "hora": "2026-12-10T...", "real": 142.3, "proyectado": 142.3 }],
    "anticipacion": { "aplica": false, "horas": 2.8, "nivel": "NARANJA", "puntos": 0, "peso": 0.08 },
    "es_demostracion": true
  }
}
```

`confianza` puede ser `ALTA`, `MEDIA` o `BAJA`. `alcanza_naranja_en_h` y `alcanza_rojo_en_h` son `null` cuando no se proyecta cruce en las próximas 12 h, y `0` cuando el nivel ya está en o sobre el umbral. La serie devuelve puntos reales y proyectados (`null` en el campo que no corresponda) para graficar con línea punteada.

`GET /predicciones` devuelve `{ "predicciones": [...], "actualizadoEn": "..." }`.

---

## Reportes ciudadanos (`/api/reportes`, auth)

| Método | Ruta | Rol | Descripción |
| --- | --- | --- | --- |
| GET | `/` | Todos | Ciudadanos ven los propios y los validados. Filtros `estado`, `tipo`, `zonaId`, `desde`. |
| POST | `/` | Todos | Crea un reporte. |
| PATCH | `/:id/revision` | ADMINISTRADOR, OPERADOR | Valida o rechaza. |

```json
{
  "tipo": "INUNDACION",
  "descripcion": "Acumulación de agua en la avenida de demostración.",
  "latitud": -2.16,
  "longitud": -79.92,
  "zonaId": "uuid",
  "fotoBase64": "data:image/jpeg;base64,..."
}
```

Tipos: `INUNDACION`, `DESBORDAMIENTO`, `DESLIZAMIENTO`, `CALLE_BLOQUEADA`, `OTRO`.
La foto es opcional (JPG/PNG/WEBP, máx. 4 MB) y se valida por *magic bytes*.

---

## Refugios (`/api/refugios`, auth)

| Método | Ruta | Rol | Descripción |
| --- | --- | --- | --- |
| GET | `/` | Todos | Lista puntos de atención (demostrativos). |
| POST | `/` | ADMINISTRADOR | Crea refugio. |
| PUT | `/:id` | ADMINISTRADOR | Actualiza refugio. |
| DELETE | `/:id` | ADMINISTRADOR | Desactiva refugio. |

Todos los refugios del seed están marcados como **no verificados / demostrativos**.

---

## Chat / Agente IA (`/api/chat`, auth)

| Método | Ruta | Descripción |
| --- | --- | --- |
| GET | `/estado` | Indica `modo` (`LLM` o `DEMO`), modelo y descripción. |
| POST | `/` | Envía un mensaje y devuelve la respuesta. |
| GET | `/conversaciones` | Lista conversaciones del usuario. |
| GET | `/conversaciones/:id` | Mensajes de una conversación. |
| DELETE | `/conversaciones/:id` | Elimina una conversación. |

```json
{ "mensaje": "¿Cuál es la zona con mayor riesgo ahora?", "conversacionId": "uuid-opcional" }
```

Respuesta:

```json
{
  "conversacionId": "uuid",
  "modo": "DEMO",
  "mensaje": { "id": 12, "rol": "asistente", "contenido": "**Resumen de riesgo por zona:** ..." },
  "fuentes": ["zonas", "mediciones", "alertas"],
  "aviso": "Respuesta generada con datos de demostración. No sustituye alertas oficiales."
}
```

---

## IoT (`/api/iot`)

### `POST /measurements` (dispositivo)
No usa JWT. Autentica por headers:

```http
POST /api/iot/measurements
x-device-id: GUAY-LLU-01
x-device-token: <token-del-dispositivo>
Content-Type: application/json
```

```json
{
  "precipitacionMm": 12.4,
  "nivelAguaCm": 98.2,
  "humedadSueloPct": 74.1,
  "temperaturaC": 27.3
}
```

Respuesta `201`:

```json
{
  "ok": true,
  "mensaje": "Medición registrada.",
  "medicion": { },
  "riesgo": "AMARILLO",
  "alerta": null
}
```

Límite: 120 lecturas por minuto por IP.

### `POST /simular` (ADMINISTRADOR, OPERADOR)
Ejecuta un ciclo del simulador IoT y lo registra en auditoría.

---

## Administración (`/api/admin`, solo ADMINISTRADOR)

| Método | Ruta | Descripción |
| --- | --- | --- |
| GET | `/estadisticas` | Totales de usuarios, sensores, mediciones, alertas, reportes y top de zonas. |
| GET | `/usuarios` | Lista usuarios con rol y estado. |
| PATCH | `/usuarios/:id` | Cambia `rol` y/o `activo`. |
| GET | `/auditoria?limite=150&offset=0` | Registros de auditoría paginados. |
| GET | `/configuracion` | Parámetros internos (sin secretos). |
| PUT | `/configuracion/:clave` | Actualiza un parámetro. |

```json
{ "rol": "OPERADOR", "activo": false }
```

El backend impide desactivar la propia cuenta o cambiar el propio rol.

---

## Tiempo real (Socket.IO)

Conexión: `io('http://localhost:4000', { auth: { token: '<jwt>' } })`

| Evento | Payload |
| --- | --- |
| `conectado` | `{ usuarioId }` |
| `medicion:nueva` | Medición registrada + evaluación. |
| `alerta:nueva` | Alerta creada. |
| `alerta:actualizada` | Alerta modificada/resuelta. |
| `reporte:nuevo` | Nuevo reporte ciudadano. |
| `reporte:actualizado` | Reporte revisado. |
| `simulador:ciclo` | Resultado del ciclo del simulador. |
