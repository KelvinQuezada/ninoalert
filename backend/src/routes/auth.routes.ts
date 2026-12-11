import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import { login, logout, me, registro, reset, solicitarReset } from '../controllers/auth.controller';
import { requireAuth } from '../middleware/auth';

const limiteLogin = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 20,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Demasiados intentos. Espera unos minutos antes de volver a intentar.' },
});

const limiteRecuperacion = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 8,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Demasiadas solicitudes de recuperación. Intenta más tarde.' },
});

export const authRouter = Router();

authRouter.post('/registro', registro);
authRouter.post('/login', limiteLogin, login);
authRouter.post('/logout', requireAuth, logout);
authRouter.get('/me', requireAuth, me);
authRouter.post('/recuperar', limiteRecuperacion, solicitarReset);
authRouter.post('/restablecer', limiteRecuperacion, reset);
