import { env } from '../config/env';
import { pool } from '../database/pool';
import { simularCiclo } from './simulator.service';

const unaVez = process.argv.includes('--once');

async function ejecutar(): Promise<void> {
  const r = await simularCiclo();
  console.log(
    `[simulador] ${new Date().toLocaleTimeString('es-EC')} · lecturas=${r.lecturas} · zonas=${r.evaluaciones} · alertas=${r.alertas} · intensidad=${r.intensidad}`
  );
}

async function principal(): Promise<void> {
  console.log('[simulador] NiñoAlert · simulador IoT de sensores (datos de demostración)');
  await ejecutar();
  if (unaVez) {
    await pool.end();
    return;
  }
  setInterval(() => {
    ejecutar().catch((error) => console.error('[simulador] Error:', (error as Error).message));
  }, Math.max(env.IOT_SIM_INTERVAL_MS, 5000));

  process.on('SIGINT', async () => {
    console.log('\n[simulador] Detenido.');
    await pool.end();
    process.exit(0);
  });
}

principal().catch(async (error) => {
  console.error('[simulador] Falló:', (error as Error).message);
  await pool.end();
  process.exit(1);
});
