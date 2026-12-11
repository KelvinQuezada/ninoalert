import path from 'path';
import cors from 'cors';
import express from 'express';
import rateLimit from 'express-rate-limit';
import helmet from 'helmet';
import { env } from './config/env';
import { query } from './database/pool';
import { errorHandler } from './middleware/error';
import { adminRouter } from './routes/admin.routes';
import { alertsRouter } from './routes/alerts.routes';
import { authRouter } from './routes/auth.routes';
import { chatRouter } from './routes/chat.routes';
import { dashboardRouter } from './routes/dashboard.routes';
import { iotRouter } from './routes/iot.routes';
import { measurementsRouter } from './routes/measurements.routes';
import { reportsRouter } from './routes/reports.routes';
import { riskRouter } from './routes/risk.routes';
import { sensorsRouter } from './routes/sensors.routes';
import { sheltersRouter } from './routes/shelters.routes';
import { zonesRouter } from './routes/zones.routes';

export const app = express();

app.disable('x-powered-by');
app.set('trust proxy', 1);

const origenesPermitidos = env.CORS_ORIGIN.split(',').map((o) => o.trim()).filter(Boolean);

app.use(
  helmet({
    crossOriginResourcePolicy: { policy: 'cross-origin' },
  })
);
app.use(
  cors({
    origin(origin, callback) {
      if (!origin || origenesPermitidos.includes(origin)) return callback(null, true);
      // En desarrollo, permitir localhost/127.0.0.1 en cualquier puerto (Vite puede cambiar de puerto u host).
      if (!env.isProd) {
        try {
          const { hostname } = new URL(origin);
          if (hostname === 'localhost' || hostname === '127.0.0.1') return callback(null, true);
        } catch {
          // origen inválido
        }
      }
      return callback(null, false);
    },
    credentials: true,
  })
);
app.use(express.json({ limit: '8mb' }));
app.use(express.urlencoded({ extended: false, limit: '1mb' }));

app.use(
  rateLimit({
    windowMs: 60 * 1000,
    limit: 600,
    standardHeaders: true,
    legacyHeaders: false,
    message: { error: 'Demasiadas solicitudes. Intenta nuevamente en un minuto.' },
  })
);

app.use('/uploads', express.static(path.resolve(__dirname, '../uploads'), { maxAge: '1d' }));

app.get('/api/salud', async (_req, res) => {
  try {
    const r = await query<{ now: string }>('SELECT now()::text AS now');
    res.json({ estado: 'ok', baseDatos: 'conectada', hora: r.rows[0]?.now, version: '1.0.0' });
  } catch {
    res.status(503).json({ estado: 'degradado', baseDatos: 'sin conexión' });
  }
});

app.get('/api', (_req, res) => {
  res.json({
    nombre: 'NiñoAlert API',
    version: '1.0.0',
    documentacion: '/docs',
    endpoints: ['/api/auth', '/api/dashboard', '/api/zonas', '/api/sensores', '/api/mediciones', '/api/alertas', '/api/riesgo', '/api/reportes', '/api/refugios', '/api/chat', '/api/iot', '/api/admin'],
  });
});

app.use('/api/auth', authRouter);
app.use('/api/dashboard', dashboardRouter);
app.use('/api/zonas', zonesRouter);
app.use('/api/sensores', sensorsRouter);
app.use('/api/mediciones', measurementsRouter);
app.use('/api/alertas', alertsRouter);
app.use('/api/riesgo', riskRouter);
app.use('/api/reportes', reportsRouter);
app.use('/api/refugios', sheltersRouter);
app.use('/api/chat', chatRouter);
app.use('/api/iot', iotRouter);
app.use('/api/admin', adminRouter);

app.use((_req, res) => {
  res.status(404).json({ error: 'Ruta no encontrada', codigo: 'NO_ENCONTRADO' });
});

app.use(errorHandler);
