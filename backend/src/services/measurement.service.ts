import { query } from '../database/pool';
import { emitEvento } from '../realtime';
import { NoEncontrado, SolicitudInvalida } from '../utils/errors';
import { evaluarZonaYAlertar, ResultadoEvaluacion } from './alert.service';

export interface MedicionInput {
  sensorId: string;
  precipitacionMm?: number | null;
  nivelAguaCm?: number | null;
  humedadSueloPct?: number | null;
  temperaturaC?: number | null;
  fuente?: 'SENSOR' | 'SIMULADOR' | 'MANUAL';
  registradoEn?: string;
}

export interface Medicion {
  id: number;
  sensor_id: string;
  zona_id: string;
  precipitacion_mm: number | null;
  nivel_agua_cm: number | null;
  humedad_suelo_pct: number | null;
  temperatura_c: number | null;
  fuente: string;
  registrado_en: string;
}

export async function registrarMedicion(
  input: MedicionInput,
  opciones: { evaluar?: boolean } = {}
): Promise<{
  medicion: Medicion;
  evaluacion: ResultadoEvaluacion | null;
}> {
  const sensorRes = await query<{
    id: string;
    codigo: string;
    nombre: string;
    tipo: string;
    zona_id: string;
    zona_nombre: string;
    estado: string;
    es_simulado: boolean;
  }>(
    `SELECT s.id, s.codigo, s.nombre, s.tipo, s.zona_id, z.nombre AS zona_nombre, s.estado, s.es_simulado
     FROM sensores s JOIN zonas z ON z.id = s.zona_id WHERE s.id = $1`,
    [input.sensorId]
  );
  const sensor = sensorRes.rows[0];
  if (!sensor) throw new NoEncontrado('Sensor no encontrado');
  if (sensor.estado !== 'ACTIVO') {
    throw new SolicitudInvalida('El sensor no está activo; no se aceptan mediciones.');
  }

  const valores = [
    input.precipitacionMm ?? null,
    input.nivelAguaCm ?? null,
    input.humedadSueloPct ?? null,
    input.temperaturaC ?? null,
  ];
  if (valores.every((v) => v === null || v === undefined)) {
    throw new SolicitudInvalida('La medición debe incluir al menos un valor.');
  }

  if (input.precipitacionMm != null && (input.precipitacionMm < 0 || input.precipitacionMm > 500)) {
    throw new SolicitudInvalida('Precipitación fuera de rango (0-500 mm).');
  }
  if (input.nivelAguaCm != null && (input.nivelAguaCm < 0 || input.nivelAguaCm > 2000)) {
    throw new SolicitudInvalida('Nivel de agua fuera de rango (0-2000 cm).');
  }
  if (input.humedadSueloPct != null && (input.humedadSueloPct < 0 || input.humedadSueloPct > 100)) {
    throw new SolicitudInvalida('Humedad del suelo fuera de rango (0-100 %).');
  }
  if (input.temperaturaC != null && (input.temperaturaC < -20 || input.temperaturaC > 60)) {
    throw new SolicitudInvalida('Temperatura fuera de rango (-20 a 60 °C).');
  }

  const { rows } = await query<Medicion>(
    `INSERT INTO mediciones
      (sensor_id, zona_id, precipitacion_mm, nivel_agua_cm, humedad_suelo_pct, temperatura_c, fuente, registrado_en)
     VALUES ($1,$2,$3,$4,$5,$6,$7,COALESCE($8, now()))
     RETURNING *`,
    [
      sensor.id,
      sensor.zona_id,
      input.precipitacionMm ?? null,
      input.nivelAguaCm ?? null,
      input.humedadSueloPct ?? null,
      input.temperaturaC ?? null,
      input.fuente ?? 'SENSOR',
      input.registradoEn ?? null,
    ]
  );

  await query('UPDATE sensores SET ultima_lectura = $2 WHERE id = $1', [
    sensor.id,
    rows[0].registrado_en,
  ]);

  emitEvento('medicion:nueva', {
    ...rows[0],
    sensor_nombre: sensor.nombre,
    sensor_codigo: sensor.codigo,
    zona_nombre: sensor.zona_nombre,
    tipo: sensor.tipo,
    es_simulado: sensor.es_simulado,
  });

  const evaluacion =
    opciones.evaluar === false ? null : await evaluarZonaYAlertar(sensor.zona_id);
  return { medicion: rows[0], evaluacion };
}

export async function listarMediciones(filtros: {
  zonaId?: string;
  sensorId?: string;
  desde?: string;
  hasta?: string;
  limite?: number;
}): Promise<Medicion[]> {
  const condiciones: string[] = [];
  const params: unknown[] = [];
  let i = 1;
  if (filtros.zonaId) {
    condiciones.push(`m.zona_id = $${i++}`);
    params.push(filtros.zonaId);
  }
  if (filtros.sensorId) {
    condiciones.push(`m.sensor_id = $${i++}`);
    params.push(filtros.sensorId);
  }
  if (filtros.desde) {
    condiciones.push(`m.registrado_en >= $${i++}`);
    params.push(filtros.desde);
  }
  if (filtros.hasta) {
    condiciones.push(`m.registrado_en <= $${i++}`);
    params.push(filtros.hasta);
  }
  const limite = Math.min(Math.max(filtros.limite ?? 200, 1), 2000);
  const where = condiciones.length ? `WHERE ${condiciones.join(' AND ')}` : '';
  const { rows } = await query<Medicion & { sensor_nombre: string; sensor_codigo: string; sensor_tipo: string; zona_nombre: string }>(
    `SELECT m.*, s.nombre AS sensor_nombre, s.codigo AS sensor_codigo, s.tipo AS sensor_tipo, z.nombre AS zona_nombre
     FROM mediciones m
     JOIN sensores s ON s.id = m.sensor_id
     JOIN zonas z ON z.id = m.zona_id
     ${where}
     ORDER BY m.registrado_en DESC
     LIMIT ${limite}`,
    params
  );
  return rows;
}
