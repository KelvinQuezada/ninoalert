import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import { recibirMedicion, simular } from '../controllers/iot.controller';
import { requireAuth, requireRole } from '../middleware/auth';

const limiteDispositivo = rateLimit({
  windowMs: 60 * 1000,
  limit: 120,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Demasiadas lecturas por minuto para este dispositivo.' },
});

export const iotRouter = Router();

iotRouter.post('/measurements', limiteDispositivo, recibirMedicion);
iotRouter.post('/simular', requireAuth, requireRole('ADMINISTRADOR', 'OPERADOR'), simular);
