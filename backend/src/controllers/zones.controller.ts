import { Request, Response } from 'express';
import { z } from 'zod';
import { asyncHandler } from '../middleware/error';
import { query } from '../database/pool';
import { evaluarTodasLasZonas, evaluarZona, normalizarUmbrales } from '../services/risk.service';
import { registrarAuditoria } from '../services/audit.service';
import { NoEncontrado } from '../utils/errors';

const zonaSchema = z.object({
  nombre: z.string().min(3).max(120),
  descripcion: z.string().max(1000).optional(),
  provincia: z.string().min(2).max(80),
  canton: z.string().max(80).optional(),
  latitud: z.number().min(-5).max(2),
  longitud: z.number().min(-82).max(-75),
  radioKm: z.number().positive().max(100).default(5),
  umbrales: z.record(z.array(z.number()).length(3)).optional(),
  activa: z.boolean().optional(),
});

export const listar = asyncHandler(async (req: Request, res: Response) => {
  const incluirRiesgo = req.query.riesgo !== 'false';
  const { rows } = await query(
    `SELECT z.*,
            (SELECT count(*)::int FROM sensores s WHERE s.zona_id = z.id) AS sensores_count,
            (SELECT count(*)::int FROM sensores s WHERE s.zona_id = z.id AND s.estado='ACTIVO') AS sensores_activos,
            (SELECT row_to_json(a) FROM (
               SELECT id, nivel, estado, titulo, creado_en FROM alertas
               WHERE zona_id = z.id ORDER BY creado_en DESC LIMIT 1) a) AS ultima_alerta
     FROM zonas z
     ORDER BY z.nombre`
  );
  const riesgo = incluirRiesgo ? await evaluarTodasLasZonas() : [];
  const mapaRiesgo = new Map(riesgo.map((r) => [r.zona_id, r]));
  res.json({
    zonas: rows.map((z) => ({ ...z, riesgo: mapaRiesgo.get(z.id) ?? null })),
  });
});

export const obtener = asyncHandler(async (req: Request, res: Response) => {
  const { rows } = await query(
    `SELECT z.*,
            (SELECT count(*)::int FROM sensores s WHERE s.zona_id = z.id) AS sensores_count
     FROM zonas z WHERE z.id = $1`,
    [req.params.id]
  );
  if (!rows[0]) throw new NoEncontrado('Zona no encontrada');
  const sensores = await query(
    `SELECT id, codigo, nombre, tipo, estado, es_simulado, latitud, longitud, ultima_lectura
     FROM sensores WHERE zona_id = $1 ORDER BY nombre`,
    [req.params.id]
  );
  const riesgo = await evaluarZona(req.params.id).catch(() => null);
  res.json({ zona: rows[0], sensores: sensores.rows, riesgo });
});

export const crear = asyncHandler(async (req: Request, res: Response) => {
  const datos = zonaSchema.parse(req.body);
  const umbrales = normalizarUmbrales(datos.umbrales);
  const { rows } = await query(
    `INSERT INTO zonas (nombre, descripcion, provincia, canton, latitud, longitud, radio_km, umbrales)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8) RETURNING *`,
    [
      datos.nombre,
      datos.descripcion ?? null,
      datos.provincia,
      datos.canton ?? null,
      datos.latitud,
      datos.longitud,
      datos.radioKm,
      JSON.stringify(umbrales),
    ]
  );
  await registrarAuditoria({
    usuarioId: req.usuario!.id,
    accion: 'CREAR_ZONA',
    entidad: 'zonas',
    entidadId: rows[0].id,
    detalle: { nombre: datos.nombre },
  });
  res.status(201).json({ zona: rows[0] });
});

export const actualizar = asyncHandler(async (req: Request, res: Response) => {
  const datos = zonaSchema.partial().parse(req.body);
  const actual = await query('SELECT * FROM zonas WHERE id = $1', [req.params.id]);
  if (!actual.rows[0]) throw new NoEncontrado('Zona no encontrada');
  const z = actual.rows[0];
  const umbrales = datos.umbrales ? normalizarUmbrales(datos.umbrales) : z.umbrales;
  const { rows } = await query(
    `UPDATE zonas SET nombre=$2, descripcion=$3, provincia=$4, canton=$5,
       latitud=$6, longitud=$7, radio_km=$8, umbrales=$9, activa=$10
     WHERE id=$1 RETURNING *`,
    [
      req.params.id,
      datos.nombre ?? z.nombre,
      datos.descripcion ?? z.descripcion,
      datos.provincia ?? z.provincia,
      datos.canton ?? z.canton,
      datos.latitud ?? z.latitud,
      datos.longitud ?? z.longitud,
      datos.radioKm ?? z.radio_km,
      JSON.stringify(umbrales),
      datos.activa ?? z.activa,
    ]
  );
  await registrarAuditoria({
    usuarioId: req.usuario!.id,
    accion: 'ACTUALIZAR_ZONA',
    entidad: 'zonas',
    entidadId: req.params.id,
  });
  res.json({ zona: rows[0] });
});

export const desactivar = asyncHandler(async (req: Request, res: Response) => {
  const { rows } = await query(
    'UPDATE zonas SET activa = FALSE WHERE id = $1 RETURNING id, nombre, activa',
    [req.params.id]
  );
  if (!rows[0]) throw new NoEncontrado('Zona no encontrada');
  await registrarAuditoria({
    usuarioId: req.usuario!.id,
    accion: 'DESACTIVAR_ZONA',
    entidad: 'zonas',
    entidadId: req.params.id,
  });
  res.json({ mensaje: 'Zona desactivada. No se eliminaron sus datos históricos.', zona: rows[0] });
});

export const actualizarUmbrales = asyncHandler(async (req: Request, res: Response) => {
  const umbrales = normalizarUmbrales(req.body);
  const { rows } = await query(
    'UPDATE zonas SET umbrales = $2 WHERE id = $1 RETURNING id, nombre, umbrales',
    [req.params.id, JSON.stringify(umbrales)]
  );
  if (!rows[0]) throw new NoEncontrado('Zona no encontrada');
  await registrarAuditoria({
    usuarioId: req.usuario!.id,
    accion: 'ACTUALIZAR_UMBRALES',
    entidad: 'zonas',
    entidadId: req.params.id,
    detalle: { umbrales },
  });
  res.json({ zona: rows[0] });
});
