import crypto from 'crypto';
import bcrypt from 'bcryptjs';
import { Request, Response } from 'express';
import { z } from 'zod';
import { asyncHandler } from '../middleware/error';
import { query } from '../database/pool';
import { registrarAuditoria } from '../services/audit.service';
import { NoEncontrado } from '../utils/errors';

const sensorSchema = z.object({
  codigo: z.string().min(3).max(40).regex(/^[A-Za-z0-9_-]+$/),
  nombre: z.string().min(3).max(120),
  tipo: z.enum(['LLUVIA', 'NIVEL_AGUA', 'HUMEDAD_SUELO', 'TEMPERATURA', 'MULTISENSOR']),
  zonaId: z.string().uuid(),
  latitud: z.number().min(-5).max(2),
  longitud: z.number().min(-82).max(-75),
  esSimulado: z.boolean().default(true),
  estado: z.enum(['ACTIVO', 'INACTIVO', 'MANTENIMIENTO']).default('ACTIVO'),
});

async function generarTokenDispositivo(sensorId: string, deviceId: string): Promise<string> {
  const token = crypto.randomBytes(24).toString('hex');
  const hash = await bcrypt.hash(token, 10);
  await query(
    `INSERT INTO dispositivos_iot (sensor_id, device_id, token_hash)
     VALUES ($1,$2,$3)
     ON CONFLICT (sensor_id) DO UPDATE SET device_id = EXCLUDED.device_id,
       token_hash = EXCLUDED.token_hash, activo = TRUE`,
    [sensorId, deviceId, hash]
  );
  await query('UPDATE sensores SET device_token_hash = $2 WHERE id = $1', [sensorId, hash]);
  return token;
}

export const listar = asyncHandler(async (_req: Request, res: Response) => {
  const { rows } = await query(
    `SELECT s.id, s.codigo, s.nombre, s.tipo, s.zona_id, z.nombre AS zona_nombre,
            s.latitud, s.longitud, s.estado, s.es_simulado, s.ultima_lectura,
            s.creado_en, d.device_id, d.ultimo_contacto, d.activo AS dispositivo_activo
     FROM sensores s
     JOIN zonas z ON z.id = s.zona_id
     LEFT JOIN dispositivos_iot d ON d.sensor_id = s.id
     ORDER BY z.nombre, s.nombre`
  );
  res.json({ sensores: rows });
});

export const crear = asyncHandler(async (req: Request, res: Response) => {
  const datos = sensorSchema.parse(req.body);
  const { rows } = await query(
    `INSERT INTO sensores (codigo, nombre, tipo, zona_id, latitud, longitud, es_simulado, estado)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8) RETURNING *`,
    [
      datos.codigo.toUpperCase(),
      datos.nombre,
      datos.tipo,
      datos.zonaId,
      datos.latitud,
      datos.longitud,
      datos.esSimulado,
      datos.estado,
    ]
  );
  const token = await generarTokenDispositivo(rows[0].id, datos.codigo.toUpperCase());
  await registrarAuditoria({
    usuarioId: req.usuario!.id,
    accion: 'CREAR_SENSOR',
    entidad: 'sensores',
    entidadId: rows[0].id,
    detalle: { codigo: datos.codigo, tipo: datos.tipo },
  });
  res.status(201).json({
    sensor: rows[0],
    deviceId: datos.codigo.toUpperCase(),
    deviceToken: token,
    nota: 'Guarda el deviceToken: no se volverá a mostrar. Se usa en el header x-device-token.',
  });
});

export const actualizar = asyncHandler(async (req: Request, res: Response) => {
  const datos = sensorSchema.partial().parse(req.body);
  const actual = await query('SELECT * FROM sensores WHERE id = $1', [req.params.id]);
  if (!actual.rows[0]) throw new NoEncontrado('Sensor no encontrado');
  const s = actual.rows[0];
  const { rows } = await query(
    `UPDATE sensores SET nombre=$2, tipo=$3, zona_id=$4, latitud=$5, longitud=$6,
       es_simulado=$7, estado=$8 WHERE id=$1 RETURNING *`,
    [
      req.params.id,
      datos.nombre ?? s.nombre,
      datos.tipo ?? s.tipo,
      datos.zonaId ?? s.zona_id,
      datos.latitud ?? s.latitud,
      datos.longitud ?? s.longitud,
      datos.esSimulado ?? s.es_simulado,
      datos.estado ?? s.estado,
    ]
  );
  await registrarAuditoria({
    usuarioId: req.usuario!.id,
    accion: 'ACTUALIZAR_SENSOR',
    entidad: 'sensores',
    entidadId: req.params.id,
  });
  res.json({ sensor: rows[0] });
});

export const regenerarToken = asyncHandler(async (req: Request, res: Response) => {
  const { rows } = await query('SELECT * FROM sensores WHERE id = $1', [req.params.id]);
  if (!rows[0]) throw new NoEncontrado('Sensor no encontrado');
  const deviceId = rows[0].codigo;
  const token = await generarTokenDispositivo(rows[0].id, deviceId);
  await registrarAuditoria({
    usuarioId: req.usuario!.id,
    accion: 'REGENERAR_TOKEN_IOT',
    entidad: 'sensores',
    entidadId: req.params.id,
  });
  res.json({ deviceId, deviceToken: token });
});

export const desactivar = asyncHandler(async (req: Request, res: Response) => {
  const { rows } = await query(
    `UPDATE sensores SET estado = 'INACTIVO' WHERE id = $1 RETURNING id, nombre, estado`,
    [req.params.id]
  );
  if (!rows[0]) throw new NoEncontrado('Sensor no encontrado');
  await registrarAuditoria({
    usuarioId: req.usuario!.id,
    accion: 'DESACTIVAR_SENSOR',
    entidad: 'sensores',
    entidadId: req.params.id,
  });
  res.json({ mensaje: 'Sensor desactivado (los históricos se conservan).', sensor: rows[0] });
});
