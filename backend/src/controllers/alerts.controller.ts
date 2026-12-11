import { Request, Response } from 'express';
import { z } from 'zod';
import { asyncHandler } from '../middleware/error';
import { cambiarEstadoAlerta, listarAlertas } from '../services/alert.service';
import { registrarAuditoria } from '../services/audit.service';

const estadoSchema = z.object({
  estado: z.enum(['ACTIVA', 'RECONOCIDA', 'RESUELTA']),
});

export const listar = asyncHandler(async (req: Request, res: Response) => {
  const alertas = await listarAlertas({
    nivel: req.query.nivel as string | undefined,
    estado: req.query.estado as string | undefined,
    zonaId: req.query.zonaId as string | undefined,
    desde: req.query.desde as string | undefined,
    hasta: req.query.hasta as string | undefined,
    limite: req.query.limite ? Number(req.query.limite) : undefined,
  });
  res.json({ alertas });
});

export const cambiarEstado = asyncHandler(async (req: Request, res: Response) => {
  const { estado } = estadoSchema.parse(req.body);
  const alerta = await cambiarEstadoAlerta(req.params.id, estado, req.usuario!.id);
  await registrarAuditoria({
    usuarioId: req.usuario!.id,
    accion: 'CAMBIAR_ESTADO_ALERTA',
    entidad: 'alertas',
    entidadId: req.params.id,
    detalle: { estado },
  });
  res.json({ alerta });
});
