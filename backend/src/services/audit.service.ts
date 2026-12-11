import { query } from '../database/pool';

interface AuditoriaInput {
  usuarioId?: string | null;
  accion: string;
  entidad?: string;
  entidadId?: string | number;
  detalle?: Record<string, unknown>;
  ip?: string;
}

export async function registrarAuditoria(input: AuditoriaInput): Promise<void> {
  try {
    await query(
      `INSERT INTO auditoria (usuario_id, accion, entidad, entidad_id, detalle, ip)
       VALUES ($1,$2,$3,$4,$5,$6)`,
      [
        input.usuarioId ?? null,
        input.accion,
        input.entidad ?? null,
        input.entidadId !== undefined ? String(input.entidadId) : null,
        JSON.stringify(input.detalle ?? {}),
        input.ip ?? null,
      ]
    );
  } catch (error) {
    console.error('[auditoria] No se pudo registrar la actividad:', (error as Error).message);
  }
}
