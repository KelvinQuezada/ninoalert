import { query } from '../database/pool';
import { emitEvento } from '../realtime';
import { evaluarZonaYAlertar } from '../services/alert.service';
import { registrarMedicion } from '../services/measurement.service';

interface SensorSimulado {
  id: string;
  tipo: string;
  zona_id: string;
  zona_nombre: string;
  ultimo_nivel: number | null;
  ultima_humedad: number | null;
  ultima_temperatura: number | null;
}

let intensidadTormenta = 0.4;

function numero(valor: unknown): number | null {
  if (valor === null || valor === undefined) return null;
  const n = Number(valor);
  return Number.isFinite(n) ? n : null;
}

function redondear(n: number, d = 2): number {
  const f = 10 ** d;
  return Math.round(n * f) / f;
}

/**
 * Simula un ciclo de lectura para todos los sensores marcados como simulados.
 * No pretende ser un modelo meteorológico: es un generador de datos de demostración.
 */
export async function simularCiclo(): Promise<{
  lecturas: number;
  evaluaciones: number;
  alertas: number;
  intensidad: number;
}> {
  intensidadTormenta = Math.max(
    0,
    Math.min(1, intensidadTormenta + (Math.random() - 0.48) * 0.28)
  );
  if (Math.random() < 0.12) intensidadTormenta = Math.min(1, intensidadTormenta + 0.3);

  const { rows: sensores } = await query<SensorSimulado>(
    `SELECT s.id, s.tipo, s.zona_id, z.nombre AS zona_nombre,
       (SELECT m.nivel_agua_cm FROM mediciones m
         WHERE m.sensor_id = s.id AND m.nivel_agua_cm IS NOT NULL
         ORDER BY m.registrado_en DESC LIMIT 1) AS ultimo_nivel,
       (SELECT m.humedad_suelo_pct FROM mediciones m
         WHERE m.sensor_id = s.id AND m.humedad_suelo_pct IS NOT NULL
         ORDER BY m.registrado_en DESC LIMIT 1) AS ultima_humedad,
       (SELECT m.temperatura_c FROM mediciones m
         WHERE m.sensor_id = s.id AND m.temperatura_c IS NOT NULL
         ORDER BY m.registrado_en DESC LIMIT 1) AS ultima_temperatura
     FROM sensores s JOIN zonas z ON z.id = s.zona_id
     WHERE s.estado = 'ACTIVO' AND s.es_simulado = TRUE`
  );

  const zonasAfectadas = new Set<string>();
  let lecturas = 0;

  for (const sensor of sensores) {
    const lluvia =
      intensidadTormenta > 0.45
        ? redondear((intensidadTormenta - 0.4) * 42 + Math.random() * 4)
        : 0;
    const nivelPrevio = numero(sensor.ultimo_nivel) ?? 60;
    const nivel = Math.min(
      380,
      Math.max(15, nivelPrevio + intensidadTormenta * 9 - 1.6 + (Math.random() - 0.5) * 2.5)
    );
    const humedadPrevia = numero(sensor.ultima_humedad) ?? 58;
    const humedad = Math.max(
      20,
      Math.min(100, humedadPrevia + (lluvia > 0 ? 2.6 : -1.1) + (Math.random() - 0.5) * 2)
    );
    const tempPrevia = numero(sensor.ultima_temperatura) ?? 27;
    const temperatura = Math.max(
      16,
      Math.min(38, tempPrevia + (Math.random() - 0.5) * 1.2 - intensidadTormenta * 0.4)
    );

    const valores: {
      precipitacionMm?: number;
      nivelAguaCm?: number;
      humedadSueloPct?: number;
      temperaturaC?: number;
    } = {};

    if (sensor.tipo === 'LLUVIA' || sensor.tipo === 'MULTISENSOR') {
      valores.precipitacionMm = lluvia;
    }
    if (sensor.tipo === 'NIVEL_AGUA' || sensor.tipo === 'MULTISENSOR') {
      valores.nivelAguaCm = redondear(nivel);
    }
    if (sensor.tipo === 'HUMEDAD_SUELO' || sensor.tipo === 'MULTISENSOR') {
      valores.humedadSueloPct = redondear(humedad);
    }
    if (sensor.tipo === 'TEMPERATURA' || sensor.tipo === 'MULTISENSOR') {
      valores.temperaturaC = redondear(temperatura);
    }
    if (Object.keys(valores).length === 0) continue;

    await registrarMedicion(
      {
        sensorId: sensor.id,
        ...valores,
        fuente: 'SIMULADOR',
        registradoEn: new Date().toISOString(),
      },
      { evaluar: false }
    );
    zonasAfectadas.add(sensor.zona_id);
    lecturas += 1;
  }

  let alertas = 0;
  for (const zonaId of zonasAfectadas) {
    const r = await evaluarZonaYAlertar(zonaId);
    if (r.alerta) alertas += 1;
  }

  emitEvento('simulador:ciclo', {
    lecturas,
    zonas: zonasAfectadas.size,
    alertas,
    intensidad: redondear(intensidadTormenta),
    fecha: new Date().toISOString(),
  });

  return { lecturas, evaluaciones: zonasAfectadas.size, alertas, intensidad: redondear(intensidadTormenta) };
}
