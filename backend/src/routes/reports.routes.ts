import { Router } from 'express';
import { crear, listar, revisar } from '../controllers/reports.controller';
import { requireAuth, requireRole } from '../middleware/auth';

export const reportsRouter = Router();
reportsRouter.use(requireAuth);
reportsRouter.get('/', listar);
reportsRouter.post('/', crear);
reportsRouter.patch('/:id/revision', requireRole('ADMINISTRADOR', 'OPERADOR'), revisar);
