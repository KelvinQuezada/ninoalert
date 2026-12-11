import { Request, Response } from 'express';
import { z } from 'zod';
import {
  iniciarSesion,
  obtenerPerfil,
  registrarUsuario,
  restablecerContrasena,
  solicitarRecuperacion,
} from '../services/auth.service';
import { registrarAuditoria } from '../services/audit.service';
import { asyncHandler } from '../middleware/error';

export const registroSchema = z.object({
  nombre: z.string().min(3).max(120),
  correo: z.string().email().max(160),
  contrasena: z.string().min(8).max(128),
  telefono: z.string().max(30).optional(),
});

export const loginSchema = z.object({
  correo: z.string().email(),
  contrasena: z.string().min(1).max(128),
});

export const recuperacionSchema = z.object({ correo: z.string().email() });

export const resetSchema = z.object({
  token: z.string().min(20).max(200),
  contrasena: z.string().min(8).max(128),
});

export const registro = asyncHandler(async (req: Request, res: Response) => {
  const datos = registroSchema.parse(req.body);
  const usuario = await registrarUsuario(datos);
  res.status(201).json({ mensaje: 'Cuenta creada correctamente.', usuario });
});

export const login = asyncHandler(async (req: Request, res: Response) => {
  const datos = loginSchema.parse(req.body);
  const resultado = await iniciarSesion(datos.correo, datos.contrasena, req.ip);
  res.json(resultado);
});

export const logout = asyncHandler(async (req: Request, res: Response) => {
  if (req.usuario) {
    await registrarAuditoria({
      usuarioId: req.usuario.id,
      accion: 'LOGOUT',
      entidad: 'usuarios',
      entidadId: req.usuario.id,
      ip: req.ip,
    });
  }
  res.json({ mensaje: 'Sesión cerrada correctamente.' });
});

export const me = asyncHandler(async (req: Request, res: Response) => {
  const usuario = await obtenerPerfil(req.usuario!.id);
  res.json({ usuario });
});

export const solicitarReset = asyncHandler(async (req: Request, res: Response) => {
  const { correo } = recuperacionSchema.parse(req.body);
  const { tokenDemo } = await solicitarRecuperacion(correo);
  res.json({
    mensaje: 'Si el correo está registrado, recibirás instrucciones para restablecer tu contraseña.',
    ...(tokenDemo
      ? {
          modoDemo: true,
          token: tokenDemo,
          nota: 'Token expuesto solo en entorno de demostración. En producción se envía por correo.',
        }
      : {}),
  });
});

export const reset = asyncHandler(async (req: Request, res: Response) => {
  const { token, contrasena } = resetSchema.parse(req.body);
  await restablecerContrasena(token, contrasena);
  res.json({ mensaje: 'Contraseña actualizada correctamente. Ya puedes iniciar sesión.' });
});
