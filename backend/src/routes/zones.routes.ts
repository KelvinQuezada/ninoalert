import { Router } from 'express';
import {
  actualizar,
  actualizarUmbrales,
  crear,
  desactivar,
  listar,
  obtener,
} from '../controllers/zones.controller';
import { requireAuth, requireRole } from '../middleware/auth';

export const zonesRouter = Router();
zonesRouter.use(requireAuth);
zonesRouter.get('/', listar);
zonesRouter.get('/:id', obtener);
zonesRouter.post('/', requireRole('ADMINISTRADOR'), crear);
zonesRouter.put('/:id', requireRole('ADMINISTRADOR'), actualizar);
zonesRouter.delete('/:id', requireRole('ADMINISTRADOR'), desactivar);
zonesRouter.put('/:id/umbrales', requireRole('ADMINISTRADOR', 'OPERADOR'), actualizarUmbrales);
