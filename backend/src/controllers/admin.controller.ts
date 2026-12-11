import { Request, Response } from 'express';
import { z } from 'zod';
import { query } from '../database/pool';
import { asyncHandler } from '../middleware/error';
import { registrarAuditoria } from '../services/audit.service';
import { NoEncontrado, SolicitudInvalida } from '../utils/errors';

const usuarioSchema = z.object({
  nombre: z.string().min(3).max(120).optional(),
  telefono: z.string().max(30).nullish(),
  rol: z.enum(['ADMINISTRADOR', 'OPERADOR', 'CIUDADANO']).optional(),
  activo: z.boolean().optional(),
});

export const listarUsuarios = asyncHandler(async (req: Request, res: Response) => {
  const condiciones: string[] = [];
  const params: unknown[] = [];
  let i = 1;
  if (req.query.rol) {
    condiciones.push(`r.nombre = $${i++}`);
    params.push(req.query.rol);
  }
  if (req.query.buscar) {
    condiciones.push(`(u.nombre ILIKE $${i} OR u.correo ILIKE $${i})`);
    params.push(`%${req.query.buscar}%`);
    i++;
  }
  const where = condiciones.length ? `WHERE ${condiciones.join(' AND ')}` : '';
  const { rows } = await query(
    `SELECT u.id, u.nombre, u.correo, u.telefono, u.activo, u.ultimo_acceso, u.creado_en,
            r.nombre AS rol
     FROM usuarios u JOIN roles r ON r.id = u.rol_id
     ${where}
     ORDER BY u.creado_en DESC`,
    params
  );
  res.json({ usuarios: rows });
});

export const actualizarUsuario = asyncHandler(async (req: Request, res: Response) => {
  const d = usuarioSchema.parse(req.body);
  if (req.params.id === req.usuario!.id && d.activo === false) {
    throw new SolicitudInvalida('No puedes desactivar tu propia cuenta.');
  }
  if (req.params.id === req.usuario!.id && d.rol && d.rol !== req.usuario!.rol) {
    throw new SolicitudInvalida('No puedes cambiar tu propio rol.');
  }
  const actual = await query('SELECT * FROM usuarios WHERE id = $1', [req.params.id]);
  if (!actual.rows[0]) throw new NoEncontrado('Usuario no encontrado');
  const u = actual.rows[0];
  const { rows } = await query(
    `UPDATE usuarios SET nombre=$2, telefono=$3, activo=$4,
       rol_id = COALESCE((SELECT id FROM roles WHERE nombre = $5), rol_id)
     WHERE id=$1
     RETURNING id, nombre, correo, telefono, activo, creado_en`,
    [req.params.id, d.nombre ?? u.nombre, d.telefono ?? u.telefono, d.activo ?? u.activo, d.rol ?? null]
  );
  await registrarAuditoria({
    usuarioId: req.usuario!.id,
    accion: 'ACTUALIZAR_USUARIO',
    entidad: 'usuarios',
    entidadId: req.params.id,
    detalle: { ...d },
  });
  res.json({ usuario: rows[0] });
});

export const auditoria = asyncHandler(async (req: Request, res: Response) => {
  const limite = Math.min(Number(req.query.limite ?? 100), 500);
  const offset = Math.max(Number(req.query.offset ?? 0), 0);
  const { rows } = await query(
    `SELECT a.*, u.nombre AS usuario_nombre
     FROM auditoria a LEFT JOIN usuarios u ON u.id = a.usuario_id
     ORDER BY a.creado_en DESC LIMIT $1 OFFSET $2`,
    [limite, offset]
  );
  const total = await query<{ total: number }>('SELECT count(*)::int AS total FROM auditoria');
  res.json({ registros: rows, total: total.rows[0]?.total ?? 0 });
});

export const estadisticas = asyncHandler(async (_req: Request, res: Response) => {
  const [usuarios, reportes, mediciones, alertas, zonas, sensores] = await Promise.all([
    query<{ total: number; activos: number }>(
      `SELECT count(*)::int AS total, count(*) FILTER (WHERE activo)::int AS activos FROM usuarios`
    ),
    query<{ total: number; pendientes: number; validados: number }>(
      `SELECT count(*)::int AS total,
              count(*) FILTER (WHERE estado='PENDIENTE')::int AS pendientes,
              count(*) FILTER (WHERE estado='VALIDADO')::int AS validados FROM reportes_ciudadanos`
    ),
    query<{ total: number; hoy: number }>(
      `SELECT count(*)::int AS total,
              count(*) FILTER (WHERE registrado_en >= now() - interval '24 hours')::int AS hoy
       FROM mediciones`
    ),
    query<{ total: number; activas: number }>(
      `SELECT count(*)::int AS total,
              count(*) FILTER (WHERE estado IN ('ACTIVA','RECONOCIDA'))::int AS activas FROM alertas`
    ),
    query<{ total: number }>('SELECT count(*)::int AS total FROM zonas WHERE activa'),
    query<{ total: number; activos: number }>(
      `SELECT count(*)::int AS total, count(*) FILTER (WHERE estado='ACTIVO')::int AS activos FROM sensores`
    ),
  ]);
  const topZonas = await query(
    `SELECT z.nombre, count(a.id)::int AS alertas
     FROM zonas z LEFT JOIN alertas a ON a.zona_id = z.id
     GROUP BY z.id, z.nombre ORDER BY alertas DESC LIMIT 5`
  );
  res.json({
    usuarios: usuarios.rows[0],
    reportes: reportes.rows[0],
    mediciones: mediciones.rows[0],
    alertas: alertas.rows[0],
    zonas: zonas.rows[0],
    sensores: sensores.rows[0],
    topZonas: topZonas.rows,
  });
});

export const obtenerConfiguracion = asyncHandler(async (_req: Request, res: Response) => {
  const { rows } = await query('SELECT clave, valor, descripcion, actualizado_en FROM configuraciones ORDER BY clave');
  res.json({ configuraciones: rows });
});

const configSchema = z.object({
  valor: z.unknown(),
  descripcion: z.string().max(300).optional(),
});

export const actualizarConfiguracion = asyncHandler(async (req: Request, res: Response) => {
  const { valor, descripcion } = configSchema.parse(req.body);
  const { rows } = await query(
    `INSERT INTO configuraciones (clave, valor, descripcion)
     VALUES ($1,$2,$3)
     ON CONFLICT (clave) DO UPDATE SET valor = EXCLUDED.valor,
       descripcion = COALESCE(EXCLUDED.descripcion, configuraciones.descripcion),
       actualizado_en = now()
     RETURNING *`,
    [req.params.clave, JSON.stringify(valor), descripcion ?? null]
  );
  await registrarAuditoria({
    usuarioId: req.usuario!.id,
    accion: 'ACTUALIZAR_CONFIGURACION',
    entidad: 'configuraciones',
    entidadId: req.params.clave,
    detalle: { valor },
  });
  res.json({ configuracion: rows[0] });
});
