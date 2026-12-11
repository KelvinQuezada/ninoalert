import { NextFunction, Request, Response } from 'express';
import { ZodError } from 'zod';
import { HttpError } from '../utils/errors';

export function asyncHandler(
  fn: (req: Request, res: Response, next: NextFunction) => Promise<unknown>
) {
  return (req: Request, res: Response, next: NextFunction) => {
    Promise.resolve(fn(req, res, next)).catch(next);
  };
}

export function errorHandler(
  err: unknown,
  req: Request,
  res: Response,
  _next: NextFunction
): void {
  if (err instanceof ZodError) {
    res.status(400).json({
      error: 'Datos inválidos',
      codigo: 'VALIDACION',
      detalles: err.issues.map((i) => ({ campo: i.path.join('.'), mensaje: i.message })),
    });
    return;
  }

  if (err instanceof HttpError) {
    res.status(err.status).json({
      error: err.message,
      codigo: err.codigo,
      detalles: err.detalles,
    });
    return;
  }

  const error = err as { code?: string; message?: string };
  if (error.code === '23505') {
    res.status(409).json({ error: 'El registro ya existe (valor duplicado).', codigo: 'DUPLICADO' });
    return;
  }
  if (error.code === '23503') {
    res.status(409).json({ error: 'El registro está relacionado con otros datos.', codigo: 'RELACION' });
    return;
  }
  if (error.code === '23514') {
    res.status(400).json({ error: 'Los datos no cumplen una restricción de la base de datos.', codigo: 'RESTRICCION' });
    return;
  }

  console.error(`[error] ${req.method} ${req.originalUrl}:`, error.message);
  res.status(500).json({ error: 'Error interno del servidor', codigo: 'INTERNO' });
}
