import { Request, Response } from 'express';
import { z } from 'zod';
import { env } from '../config/env';
import { query } from '../database/pool';
import { asyncHandler } from '../middleware/error';
import { responderAgente } from '../agents/ninoalert.agent';
import { NoEncontrado, Prohibido } from '../utils/errors';

const chatSchema = z.object({
  mensaje: z.string().min(1).max(2000),
  conversacionId: z.string().uuid().optional(),
});

export const estado = asyncHandler(async (_req: Request, res: Response) => {
  res.json({
    modo: env.llmEnabled ? 'LLM' : 'DEMO',
    modelo: env.llmEnabled ? env.LLM_MODEL : 'reglas-locales',
    proveedorConfigurado: env.llmEnabled,
    descripcion: env.llmEnabled
      ? 'Agente conectado a un proveedor LLM compatible con OpenAI.'
      : 'Modo demostración: respuestas basadas en reglas y datos reales de la base de datos. Configura LLM_API_KEY para habilitar el modelo.',
  });
});

async function validarConversacion(id: string, usuarioId: string): Promise<void> {
  const { rows } = await query('SELECT usuario_id FROM conversaciones WHERE id = $1', [id]);
  if (!rows[0]) throw new NoEncontrado('Conversación no encontrada');
  if (rows[0].usuario_id !== usuarioId) throw new Prohibido('Esta conversación pertenece a otro usuario');
}

export const enviarMensaje = asyncHandler(async (req: Request, res: Response) => {
  const { mensaje, conversacionId } = chatSchema.parse(req.body);
  const usuario = req.usuario!;

  let convId = conversacionId;
  if (convId) {
    await validarConversacion(convId, usuario.id);
  } else {
    const titulo = mensaje.slice(0, 80);
    const { rows } = await query<{ id: string }>(
      'INSERT INTO conversaciones (usuario_id, titulo) VALUES ($1,$2) RETURNING id',
      [usuario.id, titulo]
    );
    convId = rows[0].id;
  }

  const historialRes = await query<{ rol: 'usuario' | 'asistente' | 'sistema'; contenido: string }>(
    `SELECT rol, contenido FROM mensajes WHERE conversacion_id = $1
     ORDER BY creado_en DESC LIMIT 10`,
    [convId]
  );
  const historial = historialRes.rows.reverse();

  await query(
    `INSERT INTO mensajes (conversacion_id, rol, contenido) VALUES ($1,'usuario',$2)`,
    [convId, mensaje.trim()]
  );

  const resultado = await responderAgente(mensaje.trim(), historial, usuario);

  const { rows } = await query(
    `INSERT INTO mensajes (conversacion_id, rol, contenido, modo, metadatos)
     VALUES ($1,'asistente',$2,$3,$4) RETURNING *`,
    [convId, resultado.respuesta, resultado.modo, JSON.stringify({ fuentes: resultado.fuentes, aviso: resultado.aviso })]
  );
  await query('UPDATE conversaciones SET actualizado_en = now() WHERE id = $1', [convId]);

  res.json({
    conversacionId: convId,
    mensaje: rows[0],
    modo: resultado.modo,
    fuentes: resultado.fuentes,
    aviso: resultado.aviso,
  });
});

export const listarConversaciones = asyncHandler(async (req: Request, res: Response) => {
  const { rows } = await query(
    `SELECT c.id, c.titulo, c.creado_en, c.actualizado_en,
            (SELECT contenido FROM mensajes m WHERE m.conversacion_id = c.id ORDER BY m.creado_en DESC LIMIT 1) AS ultimo_mensaje
     FROM conversaciones c WHERE c.usuario_id = $1
     ORDER BY c.actualizado_en DESC`,
    [req.usuario!.id]
  );
  res.json({ conversaciones: rows });
});

export const obtenerConversacion = asyncHandler(async (req: Request, res: Response) => {
  await validarConversacion(req.params.id, req.usuario!.id);
  const { rows } = await query(
    `SELECT id, rol, contenido, modo, metadatos, creado_en FROM mensajes
     WHERE conversacion_id = $1 ORDER BY creado_en ASC, id ASC`,
    [req.params.id]
  );
  res.json({ mensajes: rows });
});

export const eliminarConversacion = asyncHandler(async (req: Request, res: Response) => {
  await validarConversacion(req.params.id, req.usuario!.id);
  await query('DELETE FROM conversaciones WHERE id = $1', [req.params.id]);
  res.json({ mensaje: 'Conversación eliminada.' });
});
