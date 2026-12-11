import { Router } from 'express';
import { cambiarEstado, listar } from '../controllers/alerts.controller';
import { requireAuth, requireRole } from '../middleware/auth';

export const alertsRouter = Router();

alertsRouter.use(requireAuth);
alertsRouter.get('/', listar);
alertsRouter.patch('/:id/estado', requireRole('ADMINISTRADOR', 'OPERADOR'), cambiarEstado);
