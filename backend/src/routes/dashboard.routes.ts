import { Router } from 'express';
import { resumen } from '../controllers/dashboard.controller';
import { requireAuth } from '../middleware/auth';

export const dashboardRouter = Router();
dashboardRouter.use(requireAuth);
dashboardRouter.get('/resumen', resumen);
