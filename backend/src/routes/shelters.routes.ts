import { Router } from 'express';
import { actualizar, crear, desactivar, listar } from '../controllers/shelters.controller';
import { requireAuth, requireRole } from '../middleware/auth';

export const sheltersRouter = Router();
sheltersRouter.use(requireAuth);
sheltersRouter.get('/', listar);
sheltersRouter.post('/', requireRole('ADMINISTRADOR'), crear);
sheltersRouter.put('/:id', requireRole('ADMINISTRADOR'), actualizar);
sheltersRouter.delete('/:id', requireRole('ADMINISTRADOR'), desactivar);
