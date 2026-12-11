import { NextFunction, Request, Response } from 'express';
import jwt from 'jsonwebtoken';
import { env } from '../config/env';
import { query } from '../database/pool';
import { RolNombre, UsuarioAutenticado } from '../types';
import { NoAutorizado, Prohibido } from '../utils/errors';

interface PayloadJwt {
  sub: string;
  rol: RolNombre;
  nombre: string;
  correo: string;
}

export async function requireAuth(
  req: Request,
  _res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const header = req.headers.authorization ?? '';
    if (!header.startsWith('Bearer ')) {
      throw new NoAutorizado('Debes iniciar sesión para realizar esta acción.');
    }
    const token = header.slice(7).trim();
    let payload: PayloadJwt;
    try {
      payload = jwt.verify(token, env.JWT_SECRET) as PayloadJwt;
    } catch {
      throw new NoAutorizado('La sesión expiró o el token no es válido.');
    }

    const { rows } = await query<{ id: string; nombre: string; correo: string; rol: RolNombre }>(
      `SELECT u.id, u.nombre, u.correo, r.nombre AS rol
       FROM usuarios u JOIN roles r ON r.id = u.rol_id
       WHERE u.id = $1 AND u.activo = TRUE`,
      [payload.sub]
    );
    const usuario = rows[0];
    if (!usuario) {
      throw new NoAutorizado('El usuario no existe o está desactivado.');
    }
    req.usuario = {
      id: usuario.id,
      nombre: usuario.nombre,
      correo: usuario.correo,
      rol: usuario.rol,
    } satisfies UsuarioAutenticado;
    next();
  } catch (error) {
    next(error);
  }
}

export function requireRole(...roles: RolNombre[]) {
  return (req: Request, _res: Response, next: NextFunction): void => {
    if (!req.usuario) {
      next(new NoAutorizado());
      return;
    }
    if (!roles.includes(req.usuario.rol)) {
      next(new Prohibido());
      return;
    }
    next();
  };
}

export function requireAnyRole(...roles: RolNombre[]) {
  return requireRole(...roles);
}
