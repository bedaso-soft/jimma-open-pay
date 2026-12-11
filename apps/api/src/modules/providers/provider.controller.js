export const createProviderController = ({ providerService }) => ({
  async listCatalog(req, res) {
    const data = providerService.listCatalog();

    res.status(200).json({
      success: true,
      data,
      requestId: req.id ?? null,
    });
  },

  async listConnections(req, res) {
    const connections = await providerService.listConnections({
      userId: req.user.id,
      ...req.validated.query,
    });

    res.status(200).json({
      success: true,
      data: { connections },
      requestId: req.id ?? null,
    });
  },

  async createConnection(req, res) {
    const connection = await providerService.createConnection({
      userId: req.user.id,
      ...req.validated.body,
    });

    res.status(201).json({
      success: true,
      data: { connection },
      requestId: req.id ?? null,
    });
  },

  async getConnection(req, res) {
    const data = await providerService.getConnection({
      connectionId: req.params.connectionId,
      userId: req.user.id,
    });

    res.status(200).json({
      success: true,
      data,
      requestId: req.id ?? null,
    });
  },

  async updateConnection(req, res) {
    const connection = await providerService.updateConnection({
      connectionId: req.params.connectionId,
      userId: req.user.id,
      updates: req.validated.body,
    });

    res.status(200).json({
      success: true,
      data: { connection },
      requestId: req.id ?? null,
    });
  },

  async archiveConnection(req, res) {
    const data = await providerService.archiveConnection({
      connectionId: req.params.connectionId,
      userId: req.user.id,
    });

    res.status(200).json({
      success: true,
      data,
      requestId: req.id ?? null,
    });
  },

  async testConnection(req, res) {
    const data = await providerService.testConnection({
      connectionId: req.params.connectionId,
      userId: req.user.id,
    });

    res.status(200).json({
      success: true,
      data,
      requestId: req.id ?? null,
    });
  },

  async simulateMockLifecycle(req, res) {
    const { action, ...payload } = req.validated.body;
    const data = await providerService.simulateMockLifecycle({
      connectionId: req.params.connectionId,
      userId: req.user.id,
      action,
      payload,
    });

    res.status(200).json({
      success: true,
      data,
      requestId: req.id ?? null,
    });
  },

  async discoverOpenPaymentsWallet(req, res) {
    const data = await providerService.discoverOpenPaymentsWallet({
      walletAddress: req.validated.body.walletAddress,
    });

    res.status(200).json({
      success: true,
      data,
      requestId: req.id ?? null,
    });
  },
});
