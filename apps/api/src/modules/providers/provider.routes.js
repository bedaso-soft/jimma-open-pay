import { Router } from 'express';
import validate from '../../middleware/validate.js';
import {
  createConnectionSchema,
  discoverOpenPaymentsWalletSchema,
  listConnectionsSchema,
  simulateMockLifecycleSchema,
  updateConnectionSchema,
} from './provider.validation.js';

export const createProviderRoutes = ({ providerController, authenticate }) => {
  const router = Router();

  router.use(authenticate);

  router.get('/catalog', providerController.listCatalog);
  router.post(
    '/open-payments/discover',
    validate(discoverOpenPaymentsWalletSchema),
    providerController.discoverOpenPaymentsWallet
  );
  router.get(
    '/connections',
    validate(listConnectionsSchema),
    providerController.listConnections
  );
  router.post(
    '/connections',
    validate(createConnectionSchema),
    providerController.createConnection
  );
  router.get('/connections/:connectionId', providerController.getConnection);
  router.patch(
    '/connections/:connectionId',
    validate(updateConnectionSchema),
    providerController.updateConnection
  );
  router.delete('/connections/:connectionId', providerController.archiveConnection);
  router.post('/connections/:connectionId/test', providerController.testConnection);
  router.post(
    '/connections/:connectionId/simulate',
    validate(simulateMockLifecycleSchema),
    providerController.simulateMockLifecycle
  );

  return router;
};

export default createProviderRoutes;
