import { Pool, QueryResult, QueryResultRow, types } from 'pg';
import { env } from '../config/env';

// PostgreSQL devuelve NUMERIC como string; el frontend necesita números.
types.setTypeParser(1700, (valor) => (valor === null ? null : parseFloat(valor)));

export const pool = new Pool({
  connectionString: env.DATABASE_URL,
  ssl: env.pgssl ? { rejectUnauthorized: false } : undefined,
  max: 12,
  idleTimeoutMillis: 30_000,
  connectionTimeoutMillis: 10_000,
});

pool.on('error', (err) => {
  console.error('[db] Error inesperado en el pool de PostgreSQL:', err.message);
});

export async function query<T extends QueryResultRow = QueryResultRow>(
  text: string,
  params: unknown[] = []
): Promise<QueryResult<T>> {
  return pool.query<T>(text, params);
}

export async function cerrarPool(): Promise<void> {
  await pool.end();
}
