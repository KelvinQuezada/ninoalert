import path from 'path';
import dotenv from 'dotenv';
import { z } from 'zod';

dotenv.config({ path: path.resolve(__dirname, '../../.env') });

const schema = z.object({
  PORT: z.coerce.number().default(4000),
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  CORS_ORIGIN: z.string().default('http://localhost:5173'),
  PUBLIC_BASE_URL: z.string().default('http://localhost:4000'),
  FRONTEND_URL: z.string().default('http://localhost:5173'),
  DATABASE_URL: z.string().min(10, 'DATABASE_URL es obligatoria'),
  PGSSL: z.string().optional(),
  JWT_SECRET: z.string().min(32, 'JWT_SECRET debe tener al menos 32 caracteres'),
  JWT_EXPIRES_IN: z.string().default('8h'),
  LLM_API_KEY: z.string().optional().default(''),
  LLM_BASE_URL: z.string().default('https://api.openai.com/v1'),
  LLM_MODEL: z.string().default('gpt-4o-mini'),
  DEMO_EXPOSE_RESET_TOKEN: z.string().optional().default('false'),
  IOT_SIM_INTERVAL_MS: z.coerce.number().default(60000),
  IOT_SIM_AUTO: z.string().optional().default('false'),
});

const parsed = schema.safeParse(process.env);
if (!parsed.success) {
  // No imprimir valores sensibles, solo las claves con error.
  const detalle = parsed.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`).join('; ');
  throw new Error(`Configuración inválida del backend: ${detalle}`);
}

export const env = {
  ...parsed.data,
  pgssl: parsed.data.PGSSL === 'true',
  demoExposeResetToken: parsed.data.DEMO_EXPOSE_RESET_TOKEN === 'true',
  iotSimAuto: parsed.data.IOT_SIM_AUTO === 'true',
  isProd: parsed.data.NODE_ENV === 'production',
  llmEnabled: Boolean(parsed.data.LLM_API_KEY && parsed.data.LLM_API_KEY.trim().length > 10),
};
