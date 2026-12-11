import { Router } from 'express';
import {
  actualizarConfiguracion,
  actualizarUsuario,
  auditoria,
  estadisticas,
  listarUsuarios,
  obtenerConfiguracion,
} from '../controllers/admin.controller';
import { requireAuth, requireRole } from '../middleware/auth';

export const adminRouter = Router();
adminRouter.use(requireAuth, requireRole('ADMINISTRADOR'));
adminRouter.get('/usuarios', listarUsuarios);
adminRouter.patch('/usuarios/:id', actualizarUsuario);
adminRouter.get('/auditoria', auditoria);
adminRouter.get('/estadisticas', estadisticas);
adminRouter.get('/configuracion', obtenerConfiguracion);
adminRouter.put('/configuracion/:clave', actualizarConfiguracion);
