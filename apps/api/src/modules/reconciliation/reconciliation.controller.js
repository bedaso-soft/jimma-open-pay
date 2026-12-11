export const createReconciliationController = ({ reconciliationService }) => ({
  async createRun(req, res) {
    const run = await reconciliationService.createRun({
      userId: req.user.id,
      ...req.validated.body,
    });

    res.status(201).json({
      success: true,
      data: { run },
      requestId: req.id ?? null,
    });
  },

  async listRuns(req, res) {
    const runs = await reconciliationService.listRuns({
      userId: req.user.id,
      ...req.validated.query,
    });

    res.status(200).json({
      success: true,
      data: { runs },
      requestId: req.id ?? null,
    });
  },

  async getRun(req, res) {
    const run = await reconciliationService.getRun({
      runId: req.params.runId,
      userId: req.user.id,
    });

    res.status(200).json({
      success: true,
      data: { run },
      requestId: req.id ?? null,
    });
  },

  async resolveItem(req, res) {
    const run = await reconciliationService.resolveItem({
      runId: req.params.runId,
      itemId: req.params.itemId,
      userId: req.user.id,
      ...req.validated.body,
    });

    res.status(200).json({
      success: true,
      data: { run },
      requestId: req.id ?? null,
    });
  },
});
