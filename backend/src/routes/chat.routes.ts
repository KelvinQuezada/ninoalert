import { Router } from 'express';
import {
  eliminarConversacion,
  enviarMensaje,
  estado,
  listarConversaciones,
  obtenerConversacion,
} from '../controllers/chat.controller';
import { requireAuth } from '../middleware/auth';

export const chatRouter = Router();
chatRouter.use(requireAuth);
chatRouter.get('/estado', estado);
chatRouter.post('/', enviarMensaje);
chatRouter.get('/conversaciones', listarConversaciones);
chatRouter.get('/conversaciones/:id', obtenerConversacion);
chatRouter.delete('/conversaciones/:id', eliminarConversacion);
