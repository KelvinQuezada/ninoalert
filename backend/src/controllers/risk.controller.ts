import { Request, Response } from 'express';
import { z } from 'zod';
import { asyncHandler } from '../middleware/error';
import { evaluarTodasLasZonas, evaluarZona } from '../services/risk.service';
import { evaluarZonaYAlertar } from '../services/alert.service';
import { predecirTodasLasZonas, predecirZona } from '../services/prediction.service';

const zonaIdSchema = z.string().uuid('El identificador de zona no es válido.');

export const evaluarTodas = asyncHandler(async (_req: Request, res: Response) => {
  const evaluaciones = await evaluarTodasLasZonas();
  res.json({ evaluaciones, actualizadoEn: new Date().toISOString() });
});

export const evaluarUna = asyncHandler(async (req: Request, res: Response) => {
  const zonaId = zonaIdSchema.parse(req.params.zonaId);
  const evaluacion = await evaluarZona(zonaId);
  res.json({ evaluacion });
});

export const evaluarYAlertar = asyncHandler(async (_req: Request, res: Response) => {
  const zonas = await evaluarTodasLasZonas();
  const alertas = [];
  for (const z of zonas) {
    const r = await evaluarZonaYAlertar(z.zona_id);
    if (r.alerta) alertas.push(r.alerta);
  }
  res.json({ evaluaciones: zonas, alertas, actualizadoEn: new Date().toISOString() });
});

export const prediccionUna = asyncHandler(async (req: Request, res: Response) => {
  const zonaId = zonaIdSchema.parse(req.params.zonaId);
  const prediccion = await predecirZona(zonaId);
  res.json({ prediccion });
});

export const prediccionesTodas = asyncHandler(async (_req: Request, res: Response) => {
  const predicciones = await predecirTodasLasZonas();
  res.json({ predicciones, actualizadoEn: new Date().toISOString() });
});
