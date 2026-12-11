# Guía IoT / ESP32

NiñoAlert expone una API HTTP para que dispositivos de bajo consumo (ESP32, ESP8266, Raspberry Pi, etc.) envíen lecturas ambientales. La plataforma valida la identidad del dispositivo con dos headers y registra la medición aplicando el motor de riesgo.

> Los datos de esta demostración son simulados. Para despliegues reales se recomienda usar HTTPS, hardware calibrado y fuentes oficiales de validación.

---

## 1. Cómo funciona

```mermaid
sequenceDiagram
    participant ESP as ESP32
    participant API as /api/iot/measurements
    participant DB as PostgreSQL
    participant RISK as Motor de riesgo
    participant WS as Socket.IO

    ESP->>API: POST lectura (x-device-id, x-device-token)
    API->>DB: Verificar dispositivo + token (bcrypt)
    API->>DB: INSERT mediciones (fuente = SENSOR)
    API->>RISK: Evaluar zona
    RISK-->>API: Nivel + puntaje
    API->>WS: medicion:nueva / alerta:nueva
    API-->>ESP: 201 { ok, riesgo, alerta }
```

Estructura de la base de datos implicada:

- `dispositivos_iot` (`device_id`, `token_hash`, `activo`, `ultimo_contacto`).
- `sensores` (`codigo`, `zona_id`, `tipo`, `estado`, `es_simulado`).

Cada sensor tiene como máximo un dispositivo asociado. El token se genera desde el panel de administración y **solo se muestra una vez**.

---

## 2. Contrato HTTP

```
POST /api/iot/measurements
Content-Type: application/json
x-device-id: GUAY-LLU-01
x-device-token: <token>
```

Campos opcionales, pero se debe enviar al menos uno:

| Campo | Tipo | Rango |
| --- | --- | --- |
| `precipitacionMm` | número | 0 – 500 |
| `nivelAguaCm` | número | 0 – 2000 |
| `humedadSueloPct` | número | 0 – 100 |
| `temperaturaC` | número | -20 – 60 |
| `registradoEn` | ISO 8601 | opcional |

Respuesta correcta (`201`):

```json
{
  "ok": true,
  "mensaje": "Medición registrada.",
  "medicion": { "id": "uuid", "registrado_en": "2026-01-01T12:00:00.000Z" },
  "riesgo": "AMARILLO",
  "alerta": null
}
```

Errores frecuentes:

| Código | Causa |
| --- | --- |
| 401 | Falta header, dispositivo inactivo o token incorrecto. |
| 400 | Sensor inactivo, payload inválido o sin mediciones. |
| 429 | Más de 120 lecturas por minuto. |

---

## 3. Preparar un dispositivo en NiñoAlert

1. Ingresa como `ADMINISTRADOR`.
2. Crea o selecciona una zona.
3. Crea un sensor (tipo `MULTISENSOR` o el adecuado).
4. Genera el token del dispositivo y **guárdalo en un lugar seguro**.
5. Usa el `codigo` del sensor como `x-device-id`.

Alternativa por API:

```bash
# Crear sensor (devuelve deviceId y token)
curl -X POST http://localhost:4000/api/sensores \
  -H "Authorization: Bearer <JWT_ADMIN>" \
  -H "Content-Type: application/json" \
  -d '{
    "codigo": "GUAY-LLU-01",
    "nombre": "Sensor de demostración Guayaquil",
    "tipo": "MULTISENSOR",
    "zonaId": "<uuid-zona>",
    "latitud": -2.16,
    "longitud": -79.92,
    "esSimulado": false
  }'
```

---

## 4. Firmware de ejemplo (Arduino / ESP32)

El siguiente sketch lee un sensor de nivel por ADC, un DHT22 para temperatura/humedad y simula la lluvia a partir de un pluviómetro de pulsos. **Ajusta pines, calibración y URL.**

```cpp
// esp32_ninoalert.ino
// Requiere: WiFi, HTTPClient, ArduinoJson, DHT sensor library

#include <WiFi.h>
#include <HTTPClient.h>
#include <ArduinoJson.h>
#include <DHT.h>

// -------- Configuración --------
const char* WIFI_SSID   = "TU_WIFI";
const char* WIFI_PASS   = "TU_CLAVE";
const char* API_URL     = "https://tu-api.example.com/api/iot/measurements";
const char* DEVICE_ID   = "GUAY-LLU-01";
const char* DEVICE_TOKEN = "TOKEN_GENERADO_EN_NINOALERT";

const int PIN_NIVEL = 34;   // ADC
const int PIN_DHT   = 4;
#define DHTTYPE DHT22
DHT dht(PIN_DHT, DHTTYPE);

// Calibración del sensor de nivel (cm)
const float NIVEL_MIN_CM = 0.0;
const float NIVEL_MAX_CM = 300.0;
const int   ADC_MIN = 0;
const int   ADC_MAX = 4095;

// Envío cada 60 segundos
const unsigned long INTERVALO_MS = 60000;
unsigned long ultimoEnvio = 0;

void conectarWiFi() {
  Serial.print("Conectando a WiFi");
  WiFi.mode(WIFI_STA);
  WiFi.begin(WIFI_SSID, WIFI_PASS);
  while (WiFi.status() != WL_CONNECTED) {
    delay(500);
    Serial.print(".");
  }
  Serial.println("\nWiFi conectado: " + WiFi.localIP().toString());
}

float leerNivelCm() {
  int crudo = analogRead(PIN_NIVEL);
  float pct = (float)(crudo - ADC_MIN) / (float)(ADC_MAX - ADC_MIN);
  if (pct < 0) pct = 0;
  if (pct > 1) pct = 1;
  return NIVEL_MIN_CM + pct * (NIVEL_MAX_CM - NIVEL_MIN_CM);
}

bool enviarLectura(float nivelCm, float humedad, float temperatura) {
  if (WiFi.status() != WL_CONNECTED) conectarWiFi();

  HTTPClient http;
  http.begin(API_URL);
  http.addHeader("Content-Type", "application/json");
  http.addHeader("x-device-id", DEVICE_ID);
  http.addHeader("x-device-token", DEVICE_TOKEN);

  StaticJsonDocument<256> doc;
  // La lluvia puede venir de un pluviómetro; aquí va como ejemplo.
  doc["precipitacionMm"] = 0.0;
  doc["nivelAguaCm"]     = nivelCm;
  doc["humedadSueloPct"] = humedad;   // si se dispone de sensor de suelo
  doc["temperaturaC"]    = temperatura;

  String cuerpo;
  serializeJson(doc, cuerpo);

  int codigo = http.POST(cuerpo);
  Serial.printf("HTTP %d: %s\n", codigo, http.getString().c_str());
  http.end();
  return codigo >= 200 && codigo < 300;
}

void setup() {
  Serial.begin(115200);
  dht.begin();
  conectarWiFi();
}

void loop() {
  if (millis() - ultimoEnvio >= INTERVALO_MS) {
    ultimoEnvio = millis();
    float nivel = leerNivelCm();
    float humedad = dht.readHumidity();
    float temperatura = dht.readTemperature();
    if (isnan(humedad) || isnan(temperatura)) {
      Serial.println("Lectura DHT inválida; se envía solo el nivel.");
      enviarLectura(nivel, 0, 0);
    } else {
      enviarLectura(nivel, humedad, temperatura);
    }
  }
  delay(1000);
}
```

### Recomendaciones de firmware

- Enviar por **HTTPS** en producción (`WiFiClientSecure` + `setCACert`).
- No incrustar el token en repositorios públicos; usar almacenamiento seguro o compilación con secretos.
- Reintentar con *backoff* si hay error de red.
- Mantener el reloj sincronizado (NTP) si se envía `registradoEn`.
- Enviar lecturas con marca de tiempo del dispositivo solo si está calibrado.

---

## 5. Probarlo sin hardware

### Simulador incluido

```bash
cd backend
npm run iot:sim                       # ciclo continuo
npx tsx src/iot/simulator.ts --once   # una sola vez
```

También desde el backend en ejecución:

```bash
curl -X POST http://localhost:4000/api/iot/simular \
  -H "Authorization: Bearer <JWT_ADMIN>"
```

### Simular un ESP32 con curl

```bash
curl -X POST http://localhost:4000/api/iot/measurements \
  -H "Content-Type: application/json" \
  -H "x-device-id: GUAY-LLU-01" \
  -H "x-device-token: <token>" \
  -d '{"precipitacionMm": 15.2, "nivelAguaCm": 140.0, "humedadSueloPct": 78.0, "temperaturaC": 26.5}'
```

Puedes generar un token demo desde el panel de administración o con la API `POST /api/sensores/:id/token`.

---

## 6. Seguridad

- Token de 48 caracteres (24 bytes aleatorios), almacenado como hash bcrypt.
- `x-device-id` debe existir y estar activo.
- Rate limit de 120 lecturas/minuto por IP.
- Validación de rangos en el backend (Zod).
- El token se muestra solo al generarlo/regenerarlo.
- La API IoT no expone datos a otros dispositivos.
- Las lecturas quedan asociadas a un sensor y una zona concretos.

---

## 7. Esquema de conexión sugerido

```mermaid
flowchart LR
    S1[Sensor de nivel<br/>boya / ultrasónico] --> ESP[ESP32]
    S2[Pluviómetro de pulsos] --> ESP
    S3[DHT22 temp/humedad] --> ESP
    ESP -->|WiFi HTTPS| API[NiñoAlert API]
    API --> DB[(PostgreSQL)]
```

- Alimentación estable (5 V regulados) y protección contra humedad.
- Caja IP65 para exteriores.
- Fusible y protección de sobretensión en la línea del sensor de nivel.
- Ubicación del sensor de nivel en un punto representativo del cauce.

> Este firmware es un ejemplo académico. No debe usarse como sistema de alerta temprana real sin validación hidrológica, calibración y redundancia.
