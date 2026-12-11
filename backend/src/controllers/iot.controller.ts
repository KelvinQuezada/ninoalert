import bcrypt from 'bcryptjs';
import { Request, Response } from 'express';
import { z } from 'zod';
import { query } from '../database/pool';
import { asyncHandler } from '../middleware/error';
import { simularCiclo } from '../iot/simulator.service';
import { registrarAuditoria } from '../services/audit.service';
import { registrarMedicion } from '../services/measurement.service';
import { NoAutorizado, SolicitudInvalida } from '../utils/errors';

const lecturaSchema = z.object({
  precipitacionMm: z.number().min(0).max(500).optional(),
  nivelAguaCm: z.number().min(0).max(2000).optional(),
  humedadSueloPct: z.number().min(0).max(100).optional(),
  temperaturaC: z.number().min(-20).max(60).optional(),
  registradoEn: z.string().datetime().optional(),
});

export const recibirMedicion = asyncHandler(async (req: Request, res: Response) => {
  const deviceId = req.header('x-device-id');
  const token = req.header('x-device-token');
  if (!deviceId || !token) {
    throw new NoAutorizado('Faltan los headers x-device-id y x-device-token.');
  }

  const { rows } = await query<{
    sensor_id: string;
    token_hash: string;
    activo: boolean;
    estado: string;
    nombre: string;
  }>(
    `SELECT d.sensor_id, d.token_hash, d.activo, s.estado, s.nombre
     FROM dispositivos_iot d JOIN sensores s ON s.id = d.sensor_id
     WHERE d.device_id = $1`,
    [deviceId]
  );
  const dispositivo = rows[0];
  if (!dispositivo || !dispositivo.activo) {
    throw new NoAutorizado('Dispositivo no reconocido o inactivo.');
  }
  const valido = await bcrypt.compare(token, dispositivo.token_hash);
  if (!valido) throw new NoAutorizado('Token de dispositivo inválido.');
  if (dispositivo.estado !== 'ACTIVO') {
    throw new SolicitudInvalida('El sensor asociado está inactivo o en mantenimiento.');
  }

  const datos = lecturaSchema.parse(req.body);
  if (Object.keys(datos).filter((k) => k !== 'registradoEn').length === 0) {
    throw new SolicitudInvalida('Debes enviar al menos una medición.');
  }

  await query('UPDATE dispositivos_iot SET ultimo_contacto = now() WHERE device_id = $1', [deviceId]);

  const resultado = await registrarMedicion({
    sensorId: dispositivo.sensor_id,
    ...datos,
    fuente: 'SENSOR',
  });

  res.status(201).json({
    ok: true,
    mensaje: 'Medición registrada.',
    medicion: resultado.medicion,
    riesgo: resultado.evaluacion?.evaluacion.nivel ?? null,
    alerta: resultado.evaluacion?.alerta ?? null,
  });
});

export const simular = asyncHandler(async (req: Request, res: Response) => {
  const resultado = await simularCiclo();
  await registrarAuditoria({
    usuarioId: req.usuario!.id,
    accion: 'EJECUTAR_SIMULADOR',
    entidad: 'simulador',
    detalle: resultado,
  });
  res.json({ mensaje: 'Ciclo de simulación ejecutado.', ...resultado });
});
