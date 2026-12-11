import crypto from 'crypto';
import bcrypt from 'bcryptjs';
import jwt, { SignOptions } from 'jsonwebtoken';
import { env } from '../config/env';
import { query } from '../database/pool';
import { RolNombre } from '../types';
import { NoAutorizado, SolicitudInvalida } from '../utils/errors';
import { registrarAuditoria } from './audit.service';

const RONDAS_BCRYPT = 12;
const MAX_INTENTOS = 5;
const BLOQUEO_MINUTOS = 15;

interface UsuarioDb {
  id: string;
  nombre: string;
  correo: string;
  contrasena_hash: string;
  telefono: string | null;
  activo: boolean;
  intentos_fallidos: number;
  bloqueado_hasta: Date | null;
  rol: RolNombre;
}

export interface UsuarioPublico {
  id: string;
  nombre: string;
  correo: string;
  telefono: string | null;
  rol: RolNombre;
}

function aPublico(u: UsuarioDb): UsuarioPublico {
  return { id: u.id, nombre: u.nombre, correo: u.correo, telefono: u.telefono, rol: u.rol };
}

export function validarFortalezaContrasena(contrasena: string): void {
  if (contrasena.length < 8) throw new SolicitudInvalida('La contraseña debe tener al menos 8 caracteres.');
  if (!/[A-Z]/.test(contrasena)) throw new SolicitudInvalida('La contraseña debe incluir al menos una mayúscula.');
  if (!/[a-z]/.test(contrasena)) throw new SolicitudInvalida('La contraseña debe incluir al menos una minúscula.');
  if (!/[0-9]/.test(contrasena)) throw new SolicitudInvalida('La contraseña debe incluir al menos un número.');
}

export async function registrarUsuario(input: {
  nombre: string;
  correo: string;
  contrasena: string;
  telefono?: string;
}): Promise<UsuarioPublico> {
  validarFortalezaContrasena(input.contrasena);
  const correo = input.correo.trim().toLowerCase();
  const existente = await query('SELECT 1 FROM usuarios WHERE correo = $1', [correo]);
  if (existente.rowCount) {
    throw new SolicitudInvalida('Ya existe una cuenta con ese correo electrónico.');
  }
  const hash = await bcrypt.hash(input.contrasena, RONDAS_BCRYPT);
  const { rows } = await query<UsuarioDb>(
    `INSERT INTO usuarios (nombre, correo, contrasena_hash, telefono, rol_id)
     VALUES ($1,$2,$3,$4,(SELECT id FROM roles WHERE nombre = 'CIUDADANO'))
     RETURNING *, 'CIUDADANO'::text AS rol`,
    [input.nombre.trim(), correo, hash, input.telefono ?? null]
  );
  await registrarAuditoria({
    usuarioId: rows[0].id,
    accion: 'REGISTRO_USUARIO',
    entidad: 'usuarios',
    entidadId: rows[0].id,
    detalle: { correo },
  });
  return aPublico(rows[0]);
}

export async function iniciarSesion(
  correo: string,
  contrasena: string,
  ip?: string
): Promise<{ token: string; usuario: UsuarioPublico }> {
  const { rows } = await query<UsuarioDb>(
    `SELECT u.*, r.nombre AS rol
     FROM usuarios u JOIN roles r ON r.id = u.rol_id
     WHERE u.correo = $1`,
    [correo.trim().toLowerCase()]
  );
  const usuario = rows[0];
  if (!usuario) {
    await registrarAuditoria({ accion: 'LOGIN_FALLIDO', entidad: 'usuarios', detalle: { correo }, ip });
    throw new NoAutorizado('Correo o contraseña incorrectos.');
  }
  if (!usuario.activo) throw new NoAutorizado('La cuenta está desactivada.');
  if (usuario.bloqueado_hasta && new Date(usuario.bloqueado_hasta) > new Date()) {
    throw new NoAutorizado('Cuenta bloqueada temporalmente por intentos fallidos. Intenta más tarde.');
  }

  const coincide = await bcrypt.compare(contrasena, usuario.contrasena_hash);
  if (!coincide) {
    const intentos = usuario.intentos_fallidos + 1;
    const bloqueo = intentos >= MAX_INTENTOS ? new Date(Date.now() + BLOQUEO_MINUTOS * 60_000) : null;
    await query(
      `UPDATE usuarios SET intentos_fallidos = $2, bloqueado_hasta = $3 WHERE id = $1`,
      [usuario.id, intentos >= MAX_INTENTOS ? 0 : intentos, bloqueo]
    );
    await registrarAuditoria({
      usuarioId: usuario.id,
      accion: 'LOGIN_FALLIDO',
      entidad: 'usuarios',
      entidadId: usuario.id,
      detalle: { intentos },
      ip,
    });
    throw new NoAutorizado('Correo o contraseña incorrectos.');
  }

  await query(
    `UPDATE usuarios SET intentos_fallidos = 0, bloqueado_hasta = NULL, ultimo_acceso = now() WHERE id = $1`,
    [usuario.id]
  );
  const opciones: SignOptions = { expiresIn: env.JWT_EXPIRES_IN as SignOptions['expiresIn'] };
  const token = jwt.sign(
    { sub: usuario.id, rol: usuario.rol, nombre: usuario.nombre, correo: usuario.correo },
    env.JWT_SECRET,
    opciones
  );
  await registrarAuditoria({
    usuarioId: usuario.id,
    accion: 'LOGIN',
    entidad: 'usuarios',
    entidadId: usuario.id,
    ip,
  });
  return { token, usuario: aPublico(usuario) };
}

export async function obtenerPerfil(id: string): Promise<UsuarioPublico> {
  const { rows } = await query<UsuarioDb>(
    `SELECT u.*, r.nombre AS rol FROM usuarios u JOIN roles r ON r.id = u.rol_id WHERE u.id = $1`,
    [id]
  );
  if (!rows[0]) throw new NoAutorizado('Usuario no encontrado.');
  return aPublico(rows[0]);
}

export async function solicitarRecuperacion(
  correo: string
): Promise<{ tokenDemo: string | null }> {
  const { rows } = await query<UsuarioDb>('SELECT * FROM usuarios WHERE correo = $1 AND activo = TRUE', [
    correo.trim().toLowerCase(),
  ]);
  if (!rows[0]) {
    // Respuesta genérica para no revelar si el correo existe.
    return { tokenDemo: null };
  }
  const usuario = rows[0];
  const token = crypto.randomBytes(32).toString('hex');
  const hash = crypto.createHash('sha256').update(token).digest('hex');
  await query('DELETE FROM recuperacion_contrasena WHERE usuario_id = $1 AND usado = FALSE', [usuario.id]);
  await query(
    `INSERT INTO recuperacion_contrasena (usuario_id, token_hash, expira_en)
     VALUES ($1,$2, now() + interval '30 minutes')`,
    [usuario.id, hash]
  );
  await registrarAuditoria({
    usuarioId: usuario.id,
    accion: 'SOLICITUD_RECUPERACION',
    entidad: 'usuarios',
    entidadId: usuario.id,
  });
  if (env.demoExposeResetToken) {
    console.log(`[auth] Enlace de recuperación (modo demo) generado para ${correo}.`);
    return { tokenDemo: token };
  }
  return { tokenDemo: null };
}

export async function restablecerContrasena(token: string, nuevaContrasena: string): Promise<void> {
  validarFortalezaContrasena(nuevaContrasena);
  const hashToken = crypto.createHash('sha256').update(token).digest('hex');
  const { rows } = await query<{ id: string; usuario_id: string }>(
    `SELECT id, usuario_id FROM recuperacion_contrasena
     WHERE token_hash = $1 AND usado = FALSE AND expira_en > now()
     ORDER BY creado_en DESC LIMIT 1`,
    [hashToken]
  );
  if (!rows[0]) throw new SolicitudInvalida('El enlace de recuperación es inválido o expiró.');
  const hash = await bcrypt.hash(nuevaContrasena, RONDAS_BCRYPT);
  await query('UPDATE usuarios SET contrasena_hash = $2, intentos_fallidos = 0, bloqueado_hasta = NULL WHERE id = $1', [
    rows[0].usuario_id,
    hash,
  ]);
  await query('UPDATE recuperacion_contrasena SET usado = TRUE WHERE usuario_id = $1', [rows[0].usuario_id]);
  await registrarAuditoria({
    usuarioId: rows[0].usuario_id,
    accion: 'RESTABLECER_CONTRASENA',
    entidad: 'usuarios',
    entidadId: rows[0].usuario_id,
  });
}
