-- ============================================================
-- NiñoAlert · Esquema inicial de base de datos
-- PostgreSQL 14+  (probado en PostgreSQL 19)
-- NO elimina objetos existentes. Es idempotente.
-- ============================================================

CREATE EXTENSION IF NOT EXISTS pgcrypto;

CREATE OR REPLACE FUNCTION set_actualizado_en()
RETURNS TRIGGER AS $$
BEGIN
  NEW.actualizado_en = now();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- ------------------------- Roles ----------------------------
CREATE TABLE IF NOT EXISTS roles (
  id          SERIAL PRIMARY KEY,
  nombre      VARCHAR(30) NOT NULL UNIQUE
              CHECK (nombre IN ('ADMINISTRADOR', 'OPERADOR', 'CIUDADANO')),
  descripcion TEXT,
  creado_en   TIMESTAMPTZ NOT NULL DEFAULT now()
);

INSERT INTO roles (nombre, descripcion) VALUES
  ('ADMINISTRADOR', 'Acceso completo al sistema y su configuración.'),
  ('OPERADOR',      'Monitorea sensores, valida reportes y gestiona alertas.'),
  ('CIUDADANO',     'Consulta información pública y envía reportes.')
ON CONFLICT (nombre) DO NOTHING;

-- ----------------------- Usuarios ---------------------------
CREATE TABLE IF NOT EXISTS usuarios (
  id               UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  nombre           VARCHAR(120) NOT NULL,
  correo           VARCHAR(160) NOT NULL UNIQUE,
  contrasena_hash  TEXT NOT NULL,
  rol_id           INTEGER NOT NULL REFERENCES roles(id) ON UPDATE CASCADE,
  telefono         VARCHAR(30),
  activo           BOOLEAN NOT NULL DEFAULT TRUE,
  intentos_fallidos INTEGER NOT NULL DEFAULT 0 CHECK (intentos_fallidos >= 0),
  bloqueado_hasta  TIMESTAMPTZ,
  ultimo_acceso    TIMESTAMPTZ,
  creado_en        TIMESTAMPTZ NOT NULL DEFAULT now(),
  actualizado_en   TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT correo_valido CHECK (correo ~* '^[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}$')
);

CREATE INDEX IF NOT EXISTS idx_usuarios_rol ON usuarios(rol_id);
CREATE INDEX IF NOT EXISTS idx_usuarios_activo ON usuarios(activo);

DROP TRIGGER IF EXISTS trg_usuarios_actualizado ON usuarios;
CREATE TRIGGER trg_usuarios_actualizado BEFORE UPDATE ON usuarios
FOR EACH ROW EXECUTE FUNCTION set_actualizado_en();

-- ------------------- Recuperación de contraseña ------------
CREATE TABLE IF NOT EXISTS recuperacion_contrasena (
  id         BIGSERIAL PRIMARY KEY,
  usuario_id UUID NOT NULL REFERENCES usuarios(id) ON DELETE CASCADE,
  token_hash TEXT NOT NULL,
  expira_en  TIMESTAMPTZ NOT NULL,
  usado      BOOLEAN NOT NULL DEFAULT FALSE,
  creado_en  TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_recuperacion_usuario ON recuperacion_contrasena(usuario_id);
CREATE INDEX IF NOT EXISTS idx_recuperacion_token ON recuperacion_contrasena(token_hash);

-- ------------------------- Zonas ----------------------------
CREATE TABLE IF NOT EXISTS zonas (
  id           UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  nombre       VARCHAR(120) NOT NULL UNIQUE,
  descripcion  TEXT,
  provincia    VARCHAR(80) NOT NULL,
  canton       VARCHAR(80),
  latitud      NUMERIC(9,6) NOT NULL CHECK (latitud BETWEEN -5 AND 2),
  longitud     NUMERIC(9,6) NOT NULL CHECK (longitud BETWEEN -82 AND -75),
  radio_km     NUMERIC(6,2) NOT NULL DEFAULT 5 CHECK (radio_km > 0),
  umbrales     JSONB NOT NULL DEFAULT '{}'::jsonb,
  activa       BOOLEAN NOT NULL DEFAULT TRUE,
  creado_en    TIMESTAMPTZ NOT NULL DEFAULT now(),
  actualizado_en TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_zonas_activa ON zonas(activa);

DROP TRIGGER IF EXISTS trg_zonas_actualizado ON zonas;
CREATE TRIGGER trg_zonas_actualizado BEFORE UPDATE ON zonas
FOR EACH ROW EXECUTE FUNCTION set_actualizado_en();

-- ------------------------ Sensores --------------------------
CREATE TABLE IF NOT EXISTS sensores (
  id                UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  codigo            VARCHAR(40) NOT NULL UNIQUE,
  nombre            VARCHAR(120) NOT NULL,
  tipo              VARCHAR(30) NOT NULL
                    CHECK (tipo IN ('LLUVIA', 'NIVEL_AGUA', 'HUMEDAD_SUELO', 'TEMPERATURA', 'MULTISENSOR')),
  zona_id           UUID NOT NULL REFERENCES zonas(id) ON DELETE RESTRICT,
  latitud           NUMERIC(9,6) NOT NULL,
  longitud          NUMERIC(9,6) NOT NULL,
  estado            VARCHAR(20) NOT NULL DEFAULT 'ACTIVO'
                    CHECK (estado IN ('ACTIVO', 'INACTIVO', 'MANTENIMIENTO')),
  es_simulado       BOOLEAN NOT NULL DEFAULT TRUE,
  device_token_hash TEXT,
  ultima_lectura    TIMESTAMPTZ,
  creado_en         TIMESTAMPTZ NOT NULL DEFAULT now(),
  actualizado_en    TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_sensores_zona ON sensores(zona_id);
CREATE INDEX IF NOT EXISTS idx_sensores_estado ON sensores(estado);

DROP TRIGGER IF EXISTS trg_sensores_actualizado ON sensores;
CREATE TRIGGER trg_sensores_actualizado BEFORE UPDATE ON sensores
FOR EACH ROW EXECUTE FUNCTION set_actualizado_en();

-- ----------------------- Mediciones -------------------------
CREATE TABLE IF NOT EXISTS mediciones (
  id                 BIGSERIAL PRIMARY KEY,
  sensor_id          UUID NOT NULL REFERENCES sensores(id) ON DELETE CASCADE,
  zona_id            UUID NOT NULL REFERENCES zonas(id) ON DELETE RESTRICT,
  precipitacion_mm   NUMERIC(8,2) CHECK (precipitacion_mm >= 0 AND precipitacion_mm <= 500),
  nivel_agua_cm      NUMERIC(8,2) CHECK (nivel_agua_cm >= 0 AND nivel_agua_cm <= 2000),
  humedad_suelo_pct  NUMERIC(5,2) CHECK (humedad_suelo_pct >= 0 AND humedad_suelo_pct <= 100),
  temperatura_c      NUMERIC(5,2) CHECK (temperatura_c >= -20 AND temperatura_c <= 60),
  fuente             VARCHAR(20) NOT NULL DEFAULT 'SIMULADOR'
                     CHECK (fuente IN ('SENSOR', 'SIMULADOR', 'MANUAL')),
  registrado_en      TIMESTAMPTZ NOT NULL DEFAULT now(),
  creado_en          TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT al_menos_una_medicion CHECK (
    precipitacion_mm IS NOT NULL OR nivel_agua_cm IS NOT NULL OR
    humedad_suelo_pct IS NOT NULL OR temperatura_c IS NOT NULL
  )
);

CREATE INDEX IF NOT EXISTS idx_mediciones_zona_fecha ON mediciones(zona_id, registrado_en DESC);
CREATE INDEX IF NOT EXISTS idx_mediciones_sensor_fecha ON mediciones(sensor_id, registrado_en DESC);
CREATE INDEX IF NOT EXISTS idx_mediciones_fecha ON mediciones(registrado_en DESC);

-- ------------------------- Alertas --------------------------
CREATE TABLE IF NOT EXISTS alertas (
  id           UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  zona_id      UUID NOT NULL REFERENCES zonas(id) ON DELETE RESTRICT,
  nivel        VARCHAR(10) NOT NULL CHECK (nivel IN ('VERDE', 'AMARILLO', 'NARANJA', 'ROJO')),
  titulo       VARCHAR(180) NOT NULL,
  descripcion  TEXT NOT NULL,
  recomendacion TEXT NOT NULL,
  estado       VARCHAR(20) NOT NULL DEFAULT 'ACTIVA'
               CHECK (estado IN ('ACTIVA', 'RECONOCIDA', 'RESUELTA')),
  medicion_id  BIGINT REFERENCES mediciones(id) ON DELETE SET NULL,
  puntaje      NUMERIC(5,2) NOT NULL DEFAULT 0,
  factores     JSONB NOT NULL DEFAULT '[]'::jsonb,
  origen       VARCHAR(10) NOT NULL DEFAULT 'MOTOR' CHECK (origen IN ('MOTOR', 'MANUAL')),
  creada_por   UUID REFERENCES usuarios(id) ON DELETE SET NULL,
  creado_en    TIMESTAMPTZ NOT NULL DEFAULT now(),
  actualizado_en TIMESTAMPTZ NOT NULL DEFAULT now(),
  resuelta_en  TIMESTAMPTZ
);

CREATE INDEX IF NOT EXISTS idx_alertas_zona ON alertas(zona_id, creado_en DESC);
CREATE INDEX IF NOT EXISTS idx_alertas_estado ON alertas(estado);
CREATE INDEX IF NOT EXISTS idx_alertas_nivel ON alertas(nivel);
CREATE INDEX IF NOT EXISTS idx_alertas_fecha ON alertas(creado_en DESC);

DROP TRIGGER IF EXISTS trg_alertas_actualizado ON alertas;
CREATE TRIGGER trg_alertas_actualizado BEFORE UPDATE ON alertas
FOR EACH ROW EXECUTE FUNCTION set_actualizado_en();

-- ----------------- Reportes ciudadanos ---------------------
CREATE TABLE IF NOT EXISTS reportes_ciudadanos (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  usuario_id      UUID NOT NULL REFERENCES usuarios(id) ON DELETE CASCADE,
  zona_id         UUID REFERENCES zonas(id) ON DELETE SET NULL,
  tipo            VARCHAR(30) NOT NULL
                  CHECK (tipo IN ('INUNDACION', 'DESBORDAMIENTO', 'DESLIZAMIENTO', 'CALLE_BLOQUEADA', 'OTRO')),
  descripcion     TEXT NOT NULL CHECK (char_length(descripcion) BETWEEN 10 AND 2000),
  latitud         NUMERIC(9,6) NOT NULL,
  longitud        NUMERIC(9,6) NOT NULL,
  foto_url        TEXT,
  estado          VARCHAR(20) NOT NULL DEFAULT 'PENDIENTE'
                  CHECK (estado IN ('PENDIENTE', 'VALIDADO', 'RECHAZADO')),
  revisado_por    UUID REFERENCES usuarios(id) ON DELETE SET NULL,
  revisado_en     TIMESTAMPTZ,
  comentario_revision TEXT,
  creado_en       TIMESTAMPTZ NOT NULL DEFAULT now(),
  actualizado_en  TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_reportes_estado ON reportes_ciudadanos(estado, creado_en DESC);
CREATE INDEX IF NOT EXISTS idx_reportes_zona ON reportes_ciudadanos(zona_id);

DROP TRIGGER IF EXISTS trg_reportes_actualizado ON reportes_ciudadanos;
CREATE TRIGGER trg_reportes_actualizado BEFORE UPDATE ON reportes_ciudadanos
FOR EACH ROW EXECUTE FUNCTION set_actualizado_en();

-- ------------------------ Refugios --------------------------
CREATE TABLE IF NOT EXISTS refugios (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  nombre          VARCHAR(150) NOT NULL,
  direccion       TEXT NOT NULL,
  zona_id         UUID REFERENCES zonas(id) ON DELETE SET NULL,
  latitud         NUMERIC(9,6) NOT NULL,
  longitud        NUMERIC(9,6) NOT NULL,
  capacidad       INTEGER CHECK (capacidad > 0),
  telefono        VARCHAR(30),
  verificado      BOOLEAN NOT NULL DEFAULT FALSE,
  es_demostrativo BOOLEAN NOT NULL DEFAULT TRUE,
  activo          BOOLEAN NOT NULL DEFAULT TRUE,
  creado_en       TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_refugios_zona ON refugios(zona_id);

-- ------------------ Conversaciones / chat -------------------
CREATE TABLE IF NOT EXISTS conversaciones (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  usuario_id  UUID NOT NULL REFERENCES usuarios(id) ON DELETE CASCADE,
  titulo      VARCHAR(160) NOT NULL DEFAULT 'Nueva conversación',
  creado_en   TIMESTAMPTZ NOT NULL DEFAULT now(),
  actualizado_en TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_conversaciones_usuario ON conversaciones(usuario_id, actualizado_en DESC);

CREATE TABLE IF NOT EXISTS mensajes (
  id               BIGSERIAL PRIMARY KEY,
  conversacion_id  UUID NOT NULL REFERENCES conversaciones(id) ON DELETE CASCADE,
  rol              VARCHAR(12) NOT NULL CHECK (rol IN ('usuario', 'asistente', 'sistema')),
  contenido        TEXT NOT NULL,
  modo             VARCHAR(10) CHECK (modo IN ('DEMO', 'LLM')),
  metadatos        JSONB NOT NULL DEFAULT '{}'::jsonb,
  creado_en        TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_mensajes_conversacion ON mensajes(conversacion_id, creado_en);

-- --------------------- Configuración ------------------------
CREATE TABLE IF NOT EXISTS configuraciones (
  clave         VARCHAR(80) PRIMARY KEY,
  valor         JSONB NOT NULL,
  descripcion   TEXT,
  actualizado_en TIMESTAMPTZ NOT NULL DEFAULT now()
);

INSERT INTO configuraciones (clave, valor, descripcion) VALUES
  ('sistema_nombre', '"NiñoAlert"', 'Nombre visible del sistema'),
  ('modo_datos', '"DEMOSTRACIÓN"', 'Indica que los datos sembrados son ficticios'),
  ('alertas_habilitadas', 'true', 'Generación automática de alertas'),
  ('version_demo', '"1.0.0"', 'Versión de los datos de demostración')
ON CONFLICT (clave) DO NOTHING;

-- ------------------------ Auditoría -------------------------
CREATE TABLE IF NOT EXISTS auditoria (
  id          BIGSERIAL PRIMARY KEY,
  usuario_id  UUID REFERENCES usuarios(id) ON DELETE SET NULL,
  accion      VARCHAR(80) NOT NULL,
  entidad     VARCHAR(60),
  entidad_id  VARCHAR(80),
  detalle     JSONB NOT NULL DEFAULT '{}'::jsonb,
  ip          VARCHAR(60),
  creado_en   TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_auditoria_fecha ON auditoria(creado_en DESC);
CREATE INDEX IF NOT EXISTS idx_auditoria_usuario ON auditoria(usuario_id);

-- --------------------- Seguridad de IoT ---------------------
CREATE TABLE IF NOT EXISTS dispositivos_iot (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  sensor_id       UUID NOT NULL UNIQUE REFERENCES sensores(id) ON DELETE CASCADE,
  device_id       VARCHAR(60) NOT NULL UNIQUE,
  token_hash      TEXT NOT NULL,
  activo          BOOLEAN NOT NULL DEFAULT TRUE,
  ultimo_contacto TIMESTAMPTZ,
  creado_en       TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- ------------------- Tabla de migraciones ------------------
CREATE TABLE IF NOT EXISTS migraciones (
  nombre      VARCHAR(160) PRIMARY KEY,
  aplicada_en TIMESTAMPTZ NOT NULL DEFAULT now()
);
