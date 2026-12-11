import { Request, Response } from 'express';
import { asyncHandler } from '../middleware/error';
import { query } from '../database/pool';
import { evaluarTodasLasZonas, nivelMasAlto } from '../services/risk.service';
import { listarAlertas } from '../services/alert.service';

export const resumen = asyncHandler(async (_req: Request, res: Response) => {
  const [
    sensores,
    alertas,
    zonas,
    lluvia,
    nivel,
    humedad,
    porNivel,
    serie,
    historial,
    evaluaciones,
    ultimas,
  ] = await Promise.all([
    query<{ total: number; activos: number; simulados: number }>(
      `SELECT count(*)::int AS total,
              count(*) FILTER (WHERE estado = 'ACTIVO')::int AS activos,
              count(*) FILTER (WHERE es_simulado)::int AS simulados
       FROM sensores`
    ),
    query<{ total: number; activas: number; criticas: number }>(
      `SELECT count(*)::int AS total,
              count(*) FILTER (WHERE estado IN ('ACTIVA','RECONOCIDA'))::int AS activas,
              count(*) FILTER (WHERE nivel = 'ROJO' AND estado IN ('ACTIVA','RECONOCIDA'))::int AS criticas
       FROM alertas`
    ),
    query<{ total: number }>('SELECT count(*)::int AS total FROM zonas WHERE activa = TRUE'),
    query<{ total: number }>(
      `SELECT COALESCE(MAX(t),0)::float AS total FROM (
         SELECT zona_id, SUM(precipitacion_mm) AS t FROM mediciones
         WHERE registrado_en >= now() - interval '24 hours' AND precipitacion_mm IS NOT NULL
         GROUP BY zona_id) x`
    ),
    query<{ maximo: number | null }>(
      `SELECT MAX(nivel_agua_cm)::float AS maximo FROM mediciones
       WHERE registrado_en >= now() - interval '3 hours'`
    ),
    query<{ promedio: number | null }>(
      `SELECT AVG(humedad_suelo_pct)::float AS promedio FROM mediciones
       WHERE registrado_en >= now() - interval '3 hours'`
    ),
    query<{ nivel: string; total: number }>(
      `SELECT nivel, count(*)::int AS total FROM alertas
       WHERE creado_en >= now() - interval '30 days' GROUP BY nivel`
    ),
    query<{ hora: string; lluvia: number; nivel: number; humedad: number }>(
      `SELECT to_char(date_trunc('hour', registrado_en), 'YYYY-MM-DD"T"HH24:00:00Z') AS hora,
              COALESCE(SUM(precipitacion_mm),0)::float AS lluvia,
              COALESCE(MAX(nivel_agua_cm),0)::float AS nivel,
              COALESCE(AVG(humedad_suelo_pct),0)::float AS humedad
       FROM mediciones
       WHERE registrado_en >= now() - interval '24 hours'
       GROUP BY date_trunc('hour', registrado_en)
       ORDER BY date_trunc('hour', registrado_en)`
    ),
    query<{ dia: string; amarillo: number; naranja: number; rojo: number }>(
      `SELECT to_char(date_trunc('day', creado_en), 'YYYY-MM-DD') AS dia,
              count(*) FILTER (WHERE nivel = 'AMARILLO')::int AS amarillo,
              count(*) FILTER (WHERE nivel = 'NARANJA')::int AS naranja,
              count(*) FILTER (WHERE nivel = 'ROJO')::int AS rojo
       FROM alertas WHERE creado_en >= now() - interval '7 days'
       GROUP BY date_trunc('day', creado_en) ORDER BY date_trunc('day', creado_en)`
    ),
    evaluarTodasLasZonas(),
    listarAlertas({ estado: 'ACTIVA', limite: 6 }),
  ]);

  const nivelesPorZona = evaluaciones.map((e) => e.nivel);
  const nivelGeneral = nivelMasAlto(nivelesPorZona);

  const alertasPorNivel = { VERDE: 0, AMARILLO: 0, NARANJA: 0, ROJO: 0 } as Record<string, number>;
  porNivel.rows.forEach((r) => {
    alertasPorNivel[r.nivel] = r.total;
  });

  res.json({
    kpis: {
      sensoresTotal: sensores.rows[0]?.total ?? 0,
      sensoresActivos: sensores.rows[0]?.activos ?? 0,
      sensoresSimulados: sensores.rows[0]?.simulados ?? 0,
      alertasTotal: alertas.rows[0]?.total ?? 0,
      alertasActivas: alertas.rows[0]?.activas ?? 0,
      alertasCriticas: alertas.rows[0]?.criticas ?? 0,
      zonasTotal: zonas.rows[0]?.total ?? 0,
      nivelGeneral,
      precipitacion24h: Number(lluvia.rows[0]?.total ?? 0),
      nivelRioMax: nivel.rows[0]?.maximo ?? null,
      humedadPromedio: humedad.rows[0]?.promedio ?? null,
    },
    alertasPorNivel,
    evaluaciones,
    series: {
      lluvia: serie.rows.map((r) => ({ hora: r.hora, valor: Number(r.lluvia) })),
      nivel: serie.rows.map((r) => ({ hora: r.hora, valor: Number(r.nivel) })),
      humedad: serie.rows.map((r) => ({ hora: r.hora, valor: Number(r.humedad) })),
    },
    historialAlertas: historial.rows.map((r) => ({
      dia: r.dia,
      AMARILLO: r.amarillo,
      NARANJA: r.naranja,
      ROJO: r.rojo,
    })),
    ultimasAlertas: ultimas,
    actualizadoEn: new Date().toISOString(),
  });
});
