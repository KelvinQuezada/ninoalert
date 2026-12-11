import { Request, Response } from 'express';
import { z } from 'zod';
import { env } from '../config/env';
import { query } from '../database/pool';
import { asyncHandler } from '../middleware/error';
import { emitEvento } from '../realtime';
import { registrarAuditoria } from '../services/audit.service';
import { NoEncontrado } from '../utils/errors';
import { guardarImagenBase64 } from '../utils/uploads';

const reporteSchema = z.object({
  tipo: z.enum(['INUNDACION', 'DESBORDAMIENTO', 'DESLIZAMIENTO', 'CALLE_BLOQUEADA', 'OTRO']),
  descripcion: z.string().min(10).max(2000),
  latitud: z.number().min(-5).max(2),
  longitud: z.number().min(-82).max(-75),
  zonaId: z.string().uuid().optional(),
  fotoBase64: z.string().max(6_000_000).optional(),
});

const revisionSchema = z.object({
  estado: z.enum(['VALIDADO', 'RECHAZADO']),
  comentario: z.string().max(1000).optional(),
});

export const crear = asyncHandler(async (req: Request, res: Response) => {
  const datos = reporteSchema.parse(req.body);
  let fotoUrl: string | null = null;
  if (datos.fotoBase64) {
    const ruta = await guardarImagenBase64(datos.fotoBase64);
    fotoUrl = `${env.PUBLIC_BASE_URL}${ruta}`;
  }
  const { rows } = await query(
    `INSERT INTO reportes_ciudadanos
      (usuario_id, zona_id, tipo, descripcion, latitud, longitud, foto_url)
     VALUES ($1,$2,$3,$4,$5,$6,$7) RETURNING *`,
    [
      req.usuario!.id,
      datos.zonaId ?? null,
      datos.tipo,
      datos.descripcion.trim(),
      datos.latitud,
      datos.longitud,
      fotoUrl,
    ]
  );
  await registrarAuditoria({
    usuarioId: req.usuario!.id,
    accion: 'CREAR_REPORTE_CIUDADANO',
    entidad: 'reportes_ciudadanos',
    entidadId: rows[0].id,
    detalle: { tipo: datos.tipo },
  });
  emitEvento('reporte:nuevo', rows[0]);
  res.status(201).json({
    reporte: rows[0],
    mensaje: 'Reporte enviado. Será revisado por un operador antes de mostrarse como evento confirmado.',
  });
});

export const listar = asyncHandler(async (req: Request, res: Response) => {
  const esCiudadano = req.usuario!.rol === 'CIUDADANO';
  const condiciones: string[] = [];
  const params: unknown[] = [];
  let i = 1;

  if (esCiudadano) {
    condiciones.push(`(r.estado = 'VALIDADO' OR r.usuario_id = $${i++})`);
    params.push(req.usuario!.id);
  }
  if (req.query.estado) {
    condiciones.push(`r.estado = $${i++}`);
    params.push(req.query.estado);
  }
  if (req.query.tipo) {
    condiciones.push(`r.tipo = $${i++}`);
    params.push(req.query.tipo);
  }
  if (req.query.zonaId) {
    condiciones.push(`r.zona_id = $${i++}`);
    params.push(req.query.zonaId);
  }
  if (req.query.desde) {
    condiciones.push(`r.creado_en >= $${i++}`);
    params.push(req.query.desde);
  }

  const where = condiciones.length ? `WHERE ${condiciones.join(' AND ')}` : '';
  const { rows } = await query(
    `SELECT r.*, z.nombre AS zona_nombre, u.nombre AS usuario_nombre,
            ru.nombre AS revisor_nombre
     FROM reportes_ciudadanos r
     LEFT JOIN zonas z ON z.id = r.zona_id
     JOIN usuarios u ON u.id = r.usuario_id
     LEFT JOIN usuarios ru ON ru.id = r.revisado_por
     ${where}
     ORDER BY r.creado_en DESC
     LIMIT 300`,
    params
  );
  res.json({ reportes: rows });
});

export const revisar = asyncHandler(async (req: Request, res: Response) => {
  const { estado, comentario } = revisionSchema.parse(req.body);
  const { rows } = await query(
    `UPDATE reportes_ciudadanos
     SET estado = $2, revisado_por = $3, revisado_en = now(), comentario_revision = $4
     WHERE id = $1
     RETURNING *, (SELECT nombre FROM zonas WHERE id = reportes_ciudadanos.zona_id) AS zona_nombre`,
    [req.params.id, estado, req.usuario!.id, comentario ?? null]
  );
  if (!rows[0]) throw new NoEncontrado('Reporte no encontrado');
  await registrarAuditoria({
    usuarioId: req.usuario!.id,
    accion: 'REVISAR_REPORTE',
    entidad: 'reportes_ciudadanos',
    entidadId: req.params.id,
    detalle: { estado },
  });
  emitEvento('reporte:actualizado', rows[0]);
  res.json({ reporte: rows[0] });
});
