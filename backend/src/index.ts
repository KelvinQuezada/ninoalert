import http from 'http';
import jwt from 'jsonwebtoken';
import { Server } from 'socket.io';
import { app } from './app';
import { env } from './config/env';
import { query, pool } from './database/pool';
import { simularCiclo } from './iot/simulator.service';
import { setIO } from './realtime';
import { RolNombre } from './types';

const server = http.createServer(app);

const origenes = env.CORS_ORIGIN.split(',').map((o) => o.trim()).filter(Boolean);
const io = new Server(server, {
  cors: { origin: origenes, credentials: true },
});
setIO(io);

io.use(async (socket, next) => {
  try {
    const token = socket.handshake.auth?.token as string | undefined;
    if (!token) return next(new Error('Token requerido'));
    const payload = jwt.verify(token, env.JWT_SECRET) as { sub: string; rol: RolNombre };
    const { rows } = await query<{ nombre: string; rol: RolNombre }>(
      `SELECT u.nombre, r.nombre AS rol FROM usuarios u JOIN roles r ON r.id = u.rol_id
       WHERE u.id = $1 AND u.activo = TRUE`,
      [payload.sub]
    );
    if (!rows[0]) return next(new Error('Usuario no autorizado'));
    socket.data.usuario = { id: payload.sub, nombre: rows[0].nombre, rol: rows[0].rol };
    return next();
  } catch {
    return next(new Error('Token inválido'));
  }
});

io.on('connection', (socket) => {
  const usuario = socket.data.usuario as { id: string; rol: RolNombre };
  socket.join(`rol:${usuario.rol}`);
  socket.emit('conectado', {
    mensaje: 'Canal en tiempo real conectado',
    rol: usuario.rol,
    fecha: new Date().toISOString(),
  });
  socket.on('ping', () => socket.emit('pong', { fecha: new Date().toISOString() }));
});

const puerto = env.PORT;
server.listen(puerto, () => {
  console.log(`[NiñoAlert] API disponible en http://localhost:${puerto}/api`);
  console.log(`[NiñoAlert] Salud: http://localhost:${puerto}/api/salud`);
  console.log(`[NiñoAlert] Modo IA: ${env.llmEnabled ? `LLM (${env.LLM_MODEL})` : 'DEMOSTRACIÓN (sin API key)'}`);
  console.log('[NiñoAlert] Datos sembrados: DEMOSTRATIVOS, no oficiales.');
});

let temporizador: NodeJS.Timeout | null = null;
if (env.iotSimAuto) {
  temporizador = setInterval(() => {
    simularCiclo().catch((error) => console.error('[simulador] Error:', (error as Error).message));
  }, Math.max(env.IOT_SIM_INTERVAL_MS, 10_000));
  temporizador.unref();
  console.log(`[NiñoAlert] Simulador automático cada ${Math.max(env.IOT_SIM_INTERVAL_MS, 10_000)} ms.`);
}

async function apagar(senal: string): Promise<void> {
  console.log(`\n[NiñoAlert] Cerrando por ${senal}...`);
  if (temporizador) clearInterval(temporizador);
  io.close();
  server.close(async () => {
    await pool.end();
    process.exit(0);
  });
}

process.on('SIGINT', () => void apagar('SIGINT'));
process.on('SIGTERM', () => void apagar('SIGTERM'));

export { server, io };
