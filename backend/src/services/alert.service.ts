import { emitEvento } from '../realtime';
import { NivelRiesgo } from '../types';
import { query } from '../database/pool';
import { EvaluacionRiesgo, evaluarZona } from './risk.service';

export interface Alerta {
  id: string;
  zona_id: string;
  zona_nombre?: string;
  nivel: NivelRiesgo;
  titulo: string;
  descripcion: string;
  recomendacion: string;
  estado: 'ACTIVA' | 'RECONOCIDA' | 'RESUELTA';
  medicion_id: number | null;
  puntaje: number;
  factores: unknown;
  origen: 'MOTOR' | 'MANUAL';
  creada_por: string | null;
  creado_en: string;
  actualizado_en: string;
  resuelta_en: string | null;
}

async function obtenerAlerta(id: string): Promise<Alerta | null> {
  const { rows } = await query<Alerta>(
    `SELECT a.*, z.nombre AS zona_nombre
     FROM alertas a JOIN zonas z ON z.id = a.zona_id
     WHERE a.id = $1`,
    [id]
  );
  return rows[0] ?? null;
}

async function ultimaMedicionDeZona(zonaId: string): Promise<number | null> {
  const { rows } = await query<{ id: string }>(
    'SELECT id FROM mediciones WHERE zona_id = $1 ORDER BY registrado_en DESC LIMIT 1',
    [zonaId]
  );
  return rows[0] ? Number(rows[0].id) : null;
}

export interface ResultadoEvaluacion {
  evaluacion: EvaluacionRiesgo;
  alerta: Alerta | null;
}

/**
 * Evalúa una zona con el motor de reglas y mantiene coherente el ciclo de vida
 * de las alertas. No se generan alertas para niveles VERDE/AMARILLO.
 */
export async function evaluarZonaYAlertar(
  zonaId: string,
  creadaPor: string | null = null
): Promise<ResultadoEvaluacion> {
  const evaluacion = await evaluarZona(zonaId);

  const activasRes = await query<Alerta>(
    `SELECT a.*, z.nombre AS zona_nombre
     FROM alertas a JOIN zonas z ON z.id = a.zona_id
     WHERE a.zona_id = $1 AND a.estado IN ('ACTIVA','RECONOCIDA')
     ORDER BY a.creado_en DESC`,
    [zonaId]
  );
  const activa = activasRes.rows[0];

  if (!evaluacion.datos_suficientes) {
    return { evaluacion, alerta: null };
  }

  if (evaluacion.nivel === 'NARANJA' || evaluacion.nivel === 'ROJO') {
    const medicionId = await ultimaMedicionDeZona(zonaId);

    if (activa && activa.nivel === evaluacion.nivel) {
      const { rows } = await query<Alerta>(
        `UPDATE alertas SET descripcion = $2, recomendacion = $3, puntaje = $4,
          factores = $5, medicion_id = COALESCE($6, medicion_id)
         WHERE id = $1
         RETURNING *, (SELECT nombre FROM zonas WHERE id = alertas.zona_id) AS zona_nombre`,
        [
          activa.id,
          evaluacion.resumen,
          evaluacion.recomendacion,
          evaluacion.puntaje,
          JSON.stringify(evaluacion.factores),
          medicionId,
        ]
      );
      emitEvento('alerta:actualizada', rows[0]);
      return { evaluacion, alerta: rows[0] };
    }

    if (activa) {
      const { rows } = await query<Alerta>(
        `UPDATE alertas SET estado = 'RESUELTA', resuelta_en = now()
         WHERE id = $1 RETURNING *, (SELECT nombre FROM zonas WHERE id = alertas.zona_id) AS zona_nombre`,
        [activa.id]
      );
      emitEvento('alerta:actualizada', rows[0]);
    }

    const titulo = `Alerta ${evaluacion.nivel} · ${evaluacion.zona_nombre}`;
    const { rows } = await query<Alerta>(
      `INSERT INTO alertas
        (zona_id, nivel, titulo, descripcion, recomendacion, medicion_id, puntaje, factores, origen, creada_por)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)
       RETURNING *`,
      [
        zonaId,
        evaluacion.nivel,
        titulo,
        evaluacion.resumen,
        evaluacion.recomendacion,
        medicionId,
        evaluacion.puntaje,
        JSON.stringify(evaluacion.factores),
        creadaPor ? 'MANUAL' : 'MOTOR',
        creadaPor,
      ]
    );
    const alerta = await obtenerAlerta(rows[0].id);
    if (alerta) emitEvento('alerta:nueva', alerta);
    return { evaluacion, alerta };
  }

  if (activa) {
    const { rows } = await query<Alerta>(
      `UPDATE alertas SET estado = 'RESUELTA', resuelta_en = now()
       WHERE zona_id = $1 AND estado IN ('ACTIVA','RECONOCIDA')
       RETURNING *, (SELECT nombre FROM zonas WHERE id = alertas.zona_id) AS zona_nombre`,
      [zonaId]
    );
    rows.forEach((a) => emitEvento('alerta:actualizada', a));
  }

  return { evaluacion, alerta: null };
}

export async function cambiarEstadoAlerta(
  id: string,
  estado: 'ACTIVA' | 'RECONOCIDA' | 'RESUELTA',
  usuarioId: string
): Promise<Alerta> {
  const { rows } = await query<Alerta>(
    `UPDATE alertas
     SET estado = $2::varchar,
         resuelta_en = CASE WHEN $2::varchar = 'RESUELTA' THEN now() ELSE NULL END
     WHERE id = $1
     RETURNING *, (SELECT nombre FROM zonas WHERE id = alertas.zona_id) AS zona_nombre`,
    [id, estado]
  );
  if (!rows[0]) {
    const { NoEncontrado } = await import('../utils/errors');
    throw new NoEncontrado('Alerta no encontrada');
  }
  emitEvento('alerta:actualizada', rows[0]);
  return rows[0];
}

export async function listarAlertas(filtros: {
  nivel?: string;
  estado?: string;
  zonaId?: string;
  desde?: string;
  hasta?: string;
  limite?: number;
}): Promise<Alerta[]> {
  const condiciones: string[] = [];
  const params: unknown[] = [];
  let i = 1;
  if (filtros.nivel) {
    condiciones.push(`a.nivel = $${i++}`);
    params.push(filtros.nivel);
  }
  if (filtros.estado) {
    condiciones.push(`a.estado = $${i++}`);
    params.push(filtros.estado);
  }
  if (filtros.zonaId) {
    condiciones.push(`a.zona_id = $${i++}`);
    params.push(filtros.zonaId);
  }
  if (filtros.desde) {
    condiciones.push(`a.creado_en >= $${i++}`);
    params.push(filtros.desde);
  }
  if (filtros.hasta) {
    condiciones.push(`a.creado_en <= $${i++}`);
    params.push(filtros.hasta);
  }
  const limite = Math.min(Math.max(filtros.limite ?? 100, 1), 500);
  const where = condiciones.length ? `WHERE ${condiciones.join(' AND ')}` : '';
  const { rows } = await query<Alerta>(
    `SELECT a.*, z.nombre AS zona_nombre
     FROM alertas a JOIN zonas z ON z.id = a.zona_id
     ${where}
     ORDER BY a.creado_en DESC
     LIMIT ${limite}`,
    params
  );
  return rows;
}
