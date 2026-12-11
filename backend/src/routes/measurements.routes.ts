import { Router } from 'express';
import { crear, evaluar, listar } from '../controllers/measurements.controller';
import { requireAuth, requireRole } from '../middleware/auth';

export const measurementsRouter = Router();

measurementsRouter.use(requireAuth);
measurementsRouter.get('/', listar);
measurementsRouter.post('/', requireRole('ADMINISTRADOR', 'OPERADOR'), crear);
measurementsRouter.post('/evaluar', requireRole('ADMINISTRADOR', 'OPERADOR'), evaluar);
