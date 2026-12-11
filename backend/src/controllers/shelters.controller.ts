import { Request, Response } from 'express';
import { z } from 'zod';
import { query } from '../database/pool';
import { asyncHandler } from '../middleware/error';
import { registrarAuditoria } from '../services/audit.service';
import { NoEncontrado } from '../utils/errors';

const refugioSchema = z.object({
  nombre: z.string().min(3).max(150),
  direccion: z.string().min(5).max(500),
  zonaId: z.string().uuid().optional(),
  latitud: z.number().min(-5).max(2),
  longitud: z.number().min(-82).max(-75),
  capacidad: z.number().int().positive().optional(),
  telefono: z.string().max(30).optional(),
  verificado: z.boolean().default(false),
  esDemostrativo: z.boolean().default(true),
});

export const listar = asyncHandler(async (_req: Request, res: Response) => {
  const { rows } = await query(
    `SELECT r.*, z.nombre AS zona_nombre FROM refugios r
     LEFT JOIN zonas z ON z.id = r.zona_id
     WHERE r.activo = TRUE ORDER BY r.nombre`
  );
  res.json({ refugios: rows });
});

export const crear = asyncHandler(async (req: Request, res: Response) => {
  const d = refugioSchema.parse(req.body);
  const { rows } = await query(
    `INSERT INTO refugios (nombre, direccion, zona_id, latitud, longitud, capacidad, telefono, verificado, es_demostrativo)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9) RETURNING *`,
    [d.nombre, d.direccion, d.zonaId ?? null, d.latitud, d.longitud, d.capacidad ?? null, d.telefono ?? null, d.verificado, d.esDemostrativo]
  );
  await registrarAuditoria({
    usuarioId: req.usuario!.id,
    accion: 'CREAR_REFUGIO',
    entidad: 'refugios',
    entidadId: rows[0].id,
  });
  res.status(201).json({ refugio: rows[0] });
});

export const actualizar = asyncHandler(async (req: Request, res: Response) => {
  const d = refugioSchema.partial().parse(req.body);
  const actual = await query('SELECT * FROM refugios WHERE id = $1', [req.params.id]);
  if (!actual.rows[0]) throw new NoEncontrado('Refugio no encontrado');
  const r = actual.rows[0];
  const { rows } = await query(
    `UPDATE refugios SET nombre=$2, direccion=$3, zona_id=$4, latitud=$5, longitud=$6,
       capacidad=$7, telefono=$8, verificado=$9, es_demostrativo=$10, activo=$11
     WHERE id=$1 RETURNING *`,
    [
      req.params.id,
      d.nombre ?? r.nombre,
      d.direccion ?? r.direccion,
      d.zonaId ?? r.zona_id,
      d.latitud ?? r.latitud,
      d.longitud ?? r.longitud,
      d.capacidad ?? r.capacidad,
      d.telefono ?? r.telefono,
      d.verificado ?? r.verificado,
      d.esDemostrativo ?? r.es_demostrativo,
      r.activo,
    ]
  );
  await registrarAuditoria({
    usuarioId: req.usuario!.id,
    accion: 'ACTUALIZAR_REFUGIO',
    entidad: 'refugios',
    entidadId: req.params.id,
  });
  res.json({ refugio: rows[0] });
});

export const desactivar = asyncHandler(async (req: Request, res: Response) => {
  const { rows } = await query('UPDATE refugios SET activo = FALSE WHERE id = $1 RETURNING id', [
    req.params.id,
  ]);
  if (!rows[0]) throw new NoEncontrado('Refugio no encontrado');
  await registrarAuditoria({
    usuarioId: req.usuario!.id,
    accion: 'DESACTIVAR_REFUGIO',
    entidad: 'refugios',
    entidadId: req.params.id,
  });
  res.json({ mensaje: 'Refugio desactivado.' });
});
