import { Router } from 'express';
import {
  evaluarTodas,
  evaluarUna,
  evaluarYAlertar,
  prediccionUna,
  prediccionesTodas,
} from '../controllers/risk.controller';
import { requireAuth, requireRole } from '../middleware/auth';

export const riskRouter = Router();

riskRouter.use(requireAuth);
riskRouter.get('/zonas', evaluarTodas);
riskRouter.get('/zona/:zonaId', evaluarUna);
riskRouter.get('/predicciones', prediccionesTodas);
riskRouter.get('/prediccion/:zonaId', prediccionUna);
riskRouter.post('/evaluar', requireRole('ADMINISTRADOR', 'OPERADOR'), evaluarYAlertar);
