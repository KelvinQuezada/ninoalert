# Guía de despliegue de NiñoAlert

Esta guía describe cómo publicar la demostración en servicios gratuitos o de bajo costo, y cómo ejecutarla con Docker. **No incluye credenciales reales.** Ajusta dominios y variables antes de publicar.

> NiñoAlert es una demostración académica. No la presentes como sistema oficial de alerta temprana.

---

## 1. Resumen de componentes

| Componente | Servicio sugerido | Notas |
| --- | --- | --- |
| Frontend (SPA) | Vercel / Render Static | Requiere `VITE_API_URL`. |
| Backend (API + Socket.IO) | Render Web Service | Node 20+, puerto `PORT`. |
| Base de datos | Render PostgreSQL / Neon / Supabase | Requiere `DATABASE_URL` y SSL. |
| Almacenamiento de fotos | Disco local (demo) / S3 (producción) | En Render el disco es efímero. |

---

## 2. Variables de entorno del backend

| Variable | Obligatoria | Ejemplo |
| --- | --- | --- |
| `PORT` | No | `4000` |
| `NODE_ENV` | Sí | `production` |
| `CORS_ORIGIN` | Sí | `https://ninoalert.vercel.app` (admite lista separada por comas) |
| `PUBLIC_BASE_URL` | Sí | `https://ninoalert-api.onrender.com` |
| `FRONTEND_URL` | Sí | `https://ninoalert.vercel.app` |
| `DATABASE_URL` | Sí | `postgresql://user:pass@host:5432/db?sslmode=require` |
| `PGSSL` | Sí | `true` en producción |
| `JWT_SECRET` | Sí | Cadena aleatoria de ≥ 32 caracteres |
| `JWT_EXPIRES_IN` | No | `8h` |
| `LLM_API_KEY` | No | Vacío = modo demo |
| `LLM_BASE_URL` | No | `https://api.openai.com/v1` |
| `LLM_MODEL` | No | `gpt-4o-mini` |
| `DEMO_EXPOSE_RESET_TOKEN` | Sí | `false` en producción |
| `IOT_SIM_INTERVAL_MS` | No | `60000` |
| `IOT_SIM_AUTO` | No | `false` |

Generar un JWT seguro:

```bash
node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"
```

---

## 3. Base de datos

### Opción A · PostgreSQL administrado (recomendado)

1. Crea una instancia PostgreSQL 16+.
2. Copia la cadena de conexión en `DATABASE_URL`.
3. Define `PGSSL=true` si el proveedor lo requiere.
4. Aplica el esquema y el seed desde tu máquina apuntando a la nube:

```bash
cd backend
set DATABASE_URL=postgresql://...   # PowerShell: $env:DATABASE_URL="..."
npm run migrate
npm run seed
```

> El seed crea usuarios demo, zonas, sensores y mediciones. **No lo ejecutes en una base con datos reales.** Es idempotente, pero está pensado para demostración.

### Opción B · Render PostgreSQL

El `render.yaml` incluido crea una base `ninoalert-db`. Render expone la cadena como `DATABASE_URL`; conéctate desde tu equipo con esa cadena y ejecuta migraciones y seed.

---

## 4. Backend en Render

### Con Blueprint (`render.yaml`)

1. Sube el repositorio a GitHub/GitLab.
2. En Render: **New → Blueprint**, selecciona el repo.
3. Render leerá `render.yaml` y creará:
   - Base de datos PostgreSQL.
   - Web Service `ninoalert-api`.
4. Configura manualmente los secretos marcados como `sync: false`:
   - `CORS_ORIGIN`
   - `PUBLIC_BASE_URL`
   - `FRONTEND_URL`
5. `JWT_SECRET` se genera automáticamente en el blueprint.
6. Ejecuta migraciones y seed la primera vez.

Comandos del servicio:

```bash
Build:  npm ci && npm run build
Start:  npm start
```

`npm start` ejecuta `node dist/index.js` e inicia también Socket.IO.

### Manualmente

1. **New → Web Service**.
2. Root directory: `backend`.
3. Runtime: Node.
4. Build: `npm ci && npm run build`.
5. Start: `npm start`.
6. Añade las variables de entorno de la tabla anterior.
7. Health check: `/api/salud`.

### Notas de Render

- El sistema de archivos es efímero: las fotos subidas se pierden al reiniciar. Para una demo es aceptable; en producción usa S3.
- Socket.IO funciona en una sola instancia. Para escalar, añade un adaptador Redis.
- Configura HTTPS (Render lo provee) y CORS restringido.

---

## 5. Frontend en Vercel

1. **New Project → Import Git Repository**.
2. Root directory: `frontend`.
3. Framework preset: **Vite**.
4. Build command: `npm run build`.
5. Output directory: `dist`.
6. Variables de entorno (Production y Preview):

```env
VITE_API_URL=https://ninoalert-api.onrender.com/api
VITE_SOCKET_URL=https://ninoalert-api.onrender.com
```

7. Deploy.

`frontend/vercel.json` incluye el *rewrite* de SPA para que las rutas de React Router funcionen al recargar.

> Si el frontend se sirve desde Vercel, actualiza `CORS_ORIGIN` del backend con el dominio exacto de Vercel (incluye `https://` y sin barra final).

### Frontend en Render Static

Alternativa: **New → Static Site**, root `frontend`, build `npm ci && npm run build`, publish `dist`, y las mismas variables `VITE_*`.

---

## 6. Docker Compose (local o servidor propio)

Requisitos: Docker Desktop o Docker Engine con Compose v2.

```bash
# Desde la raíz del proyecto
# 1. Crea backend/.env a partir de .env.example (solo para uso local)
# 2. Levanta todo
docker compose up --build
```

Servicios:

| Servicio | Puerto | Descripción |
| --- | --- | --- |
| `db` | 5432 | PostgreSQL 16 con volumen persistente. |
| `backend` | 4000 | API + Socket.IO. |
| `frontend` | 8080 | Nginx sirviendo la SPA y proxy a `/api`. |

Accesos:

- App: <http://localhost:8080>
- API: <http://localhost:4000/api/salud>

Para aplicar migraciones dentro del contenedor:

```bash
docker compose exec backend npm run migrate
docker compose exec backend npm run seed
```

El `docker-compose.yml` lee `backend/.env` y sustituye `DATABASE_URL` por el host `db`. Si ejecutas el backend fuera de Docker, usa `127.0.0.1`.

Detener y borrar volúmenes (⚠️ elimina la base de datos del contenedor):

```bash
docker compose down -v
```

---

## 7. Checklist de producción

- [ ] Cambiar todas las contraseñas demo.
- [ ] `JWT_SECRET` aleatorio de ≥ 32 caracteres, distinto por entorno.
- [ ] `DEMO_EXPOSE_RESET_TOKEN=false` e integración real de correo.
- [ ] `CORS_ORIGIN` restringido a los dominios reales.
- [ ] `DATABASE_URL` con `sslmode=require` y `PGSSL=true`.
- [ ] HTTPS obligatorio en frontend y backend.
- [ ] Backups automáticos de la base de datos.
- [ ] Almacenamiento externo para fotos (S3/R2/GCS).
- [ ] Rate limiting revisado y logs centralizados.
- [ ] Auditoría y monitoreo activos.
- [ ] Revisar que los datos mostrados estén marcados como demostración.
- [ ] No publicar credenciales en README, capturas ni issues.

---

## 8. Solución de problemas

| Síntoma | Causa probable | Solución |
| --- | --- | --- |
| `Configuración inválida del backend` | Falta `DATABASE_URL` o `JWT_SECRET` corto. | Revisa variables de entorno. |
| `CORS` bloquea solicitudes | `CORS_ORIGIN` no coincide con el dominio. | Ajusta el valor exacto, sin `/` final. |
| Frontend muestra 404 al recargar | Falta rewrite SPA. | Usa `frontend/vercel.json` o configura Nginx con `try_files`. |
| Socket.IO no conecta | URL o CORS incorrectos. | Revisa `VITE_SOCKET_URL` y `CORS_ORIGIN`. |
| Fotos desaparecen al reiniciar | Disco efímero. | Usa almacenamiento externo. |
| `/api/salud` devuelve 503 | Base de datos no accesible. | Verifica `DATABASE_URL`, SSL y firewall. |
| Error `relation ... does not exist` | Migraciones no aplicadas. | Ejecuta `npm run migrate`. |
