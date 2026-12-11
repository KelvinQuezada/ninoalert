import fs from 'fs';
import path from 'path';
import { pool } from './pool';

const MIGRATIONS_DIR = path.resolve(__dirname, '../../../database/migrations');

export async function runMigrations(): Promise<void> {
  await pool.query(`
    CREATE TABLE IF NOT EXISTS migraciones (
      nombre VARCHAR(160) PRIMARY KEY,
      aplicada_en TIMESTAMPTZ NOT NULL DEFAULT now()
    );
  `);

  const archivos = fs
    .readdirSync(MIGRATIONS_DIR)
    .filter((f) => f.endsWith('.sql'))
    .sort();

  for (const archivo of archivos) {
    const { rows } = await pool.query('SELECT 1 FROM migraciones WHERE nombre = $1', [archivo]);
    if (rows.length > 0) {
      console.log(`[migrate] Omitida (ya aplicada): ${archivo}`);
      continue;
    }
    const sql = fs.readFileSync(path.join(MIGRATIONS_DIR, archivo), 'utf8');
    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      await client.query(sql);
      await client.query('INSERT INTO migraciones (nombre) VALUES ($1)', [archivo]);
      await client.query('COMMIT');
      console.log(`[migrate] Aplicada: ${archivo}`);
    } catch (error) {
      await client.query('ROLLBACK');
      console.error(`[migrate] Error en ${archivo}:`, (error as Error).message);
      throw error;
    } finally {
      client.release();
    }
  }
}

if (require.main === module) {
  runMigrations()
    .then(async () => {
      console.log('[migrate] Proceso finalizado correctamente.');
      await pool.end();
    })
    .catch(async (error) => {
      console.error('[migrate] Falló:', error.message);
      await pool.end();
      process.exit(1);
    });
}
