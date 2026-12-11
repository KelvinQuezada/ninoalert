import crypto from 'crypto';
import fs from 'fs/promises';
import path from 'path';
import { SolicitudInvalida } from './errors';

const DIRECTORIO = path.resolve(__dirname, '../../uploads');

function detectarTipo(buffer: Buffer): { ext: string; mime: string } | null {
  if (buffer.length > 4 && buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) {
    return { ext: 'jpg', mime: 'image/jpeg' };
  }
  if (
    buffer.length > 8 &&
    buffer[0] === 0x89 && buffer[1] === 0x50 && buffer[2] === 0x4e && buffer[3] === 0x47
  ) {
    return { ext: 'png', mime: 'image/png' };
  }
  if (
    buffer.length > 12 &&
    buffer.subarray(0, 4).toString() === 'RIFF' &&
    buffer.subarray(8, 12).toString() === 'WEBP'
  ) {
    return { ext: 'webp', mime: 'image/webp' };
  }
  return null;
}

export async function guardarImagenBase64(dataUri: string): Promise<string> {
  const match = /^data:image\/(png|jpeg|jpg|webp);base64,([A-Za-z0-9+/=\s]+)$/.exec(dataUri);
  if (!match) {
    throw new SolicitudInvalida('La fotografía debe ser una imagen PNG, JPG o WEBP válida.');
  }
  const buffer = Buffer.from(match[2], 'base64');
  if (buffer.length > 4 * 1024 * 1024) {
    throw new SolicitudInvalida('La fotografía supera el límite de 4 MB.');
  }
  const tipo = detectarTipo(buffer);
  if (!tipo) {
    throw new SolicitudInvalida('El contenido del archivo no corresponde a una imagen permitida.');
  }
  await fs.mkdir(DIRECTORIO, { recursive: true });
  const nombre = `${Date.now()}-${crypto.randomBytes(8).toString('hex')}.${tipo.ext}`;
  await fs.writeFile(path.join(DIRECTORIO, nombre), buffer);
  return `/uploads/${nombre}`;
}

export const UPLOADS_DIR = DIRECTORIO;
