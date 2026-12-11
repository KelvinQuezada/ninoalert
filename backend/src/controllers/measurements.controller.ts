import { Request, Response } from 'express';
import { z } from 'zod';
import { asyncHandler } from '../middleware/error';
import { listarMediciones, registrarMedicion } from '../services/measurement.service';
import { evaluarTodasLasZonas } from '../services/risk.service';
import { registrarAuditoria } from '../services/audit.service';

const medicionSchema = z.object({
  sensorId: z.string().uuid(),
  precipitacionMm: z.number().min(0).max(500).nullish(),
  nivelAguaCm: z.number().min(0).max(2000).nullish(),
  humedadSueloPct: z.number().min(0).max(100).nullish(),
  temperaturaC: z.number().min(-20).max(60).nullish(),
  registradoEn: z.string().datetime().optional(),
});

export const listar = asyncHandler(async (req: Request, res: Response) => {
  const mediciones = await listarMediciones({
    zonaId: req.query.zonaId as string | undefined,
    sensorId: req.query.sensorId as string | undefined,
    desde: req.query.desde as string | undefined,
    hasta: req.query.hasta as string | undefined,
    limite: req.query.limite ? Number(req.query.limite) : undefined,
  });
  res.json({ mediciones });
});

export const crear = asyncHandler(async (req: Request, res: Response) => {
  const datos = medicionSchema.parse(req.body);
  const resultado = await registrarMedicion({ ...datos, fuente: 'MANUAL' });
  await registrarAuditoria({
    usuarioId: req.usuario!.id,
    accion: 'REGISTRAR_MEDICION_MANUAL',
    entidad: 'mediciones',
    entidadId: resultado.medicion.id,
    detalle: { sensorId: datos.sensorId },
  });
  res.status(201).json(resultado);
});

export const evaluar = asyncHandler(async (_req: Request, res: Response) => {
  const { evaluarZonaYAlertar } = await import('../services/alert.service');
  const zonas = await evaluarTodasLasZonas();
  const alertas = [];
  for (const z of zonas) {
    const r = await evaluarZonaYAlertar(z.zona_id);
    if (r.alerta) alertas.push(r.alerta);
  }
  res.json({ evaluaciones: zonas, alertas });
});
