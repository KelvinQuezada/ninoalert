import { Router } from 'express';
import {
  actualizar,
  crear,
  desactivar,
  listar,
  regenerarToken,
} from '../controllers/sensors.controller';
import { requireAuth, requireRole } from '../middleware/auth';

export const sensorsRouter = Router();
sensorsRouter.use(requireAuth);
sensorsRouter.get('/', listar);
sensorsRouter.post('/', requireRole('ADMINISTRADOR'), crear);
sensorsRouter.put('/:id', requireRole('ADMINISTRADOR'), actualizar);
sensorsRouter.post('/:id/token', requireRole('ADMINISTRADOR'), regenerarToken);
sensorsRouter.delete('/:id', requireRole('ADMINISTRADOR'), desactivar);
