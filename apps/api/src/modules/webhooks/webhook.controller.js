export const createWebhookController = ({ webhookService }) => ({
  async ingest(req, res) {
    const result = await webhookService.ingestWebhook({
      providerCode: req.params.providerCode,
      headers: req.headers,
      payload: req.body,
      rawBody: req.rawBody,
    });

    res.status(200).json({
      success: true,
      data: result,
      requestId: req.id ?? null,
    });
  },

  async listEvents(req, res) {
    const events = await webhookService.listWebhookEvents({
      userId: req.user.id,
      ...req.validated.query,
    });

    res.status(200).json({
      success: true,
      data: { events },
      requestId: req.id ?? null,
    });
  },
});
