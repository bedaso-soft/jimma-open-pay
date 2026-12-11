import { Router } from 'express';

export const createHealthRoutes = (healthController) => {
  const router = Router();

  router.get('/health', healthController.getHealth);
  router.get('/ready', healthController.getReady);

  return router;
};

export default createHealthRoutes;
