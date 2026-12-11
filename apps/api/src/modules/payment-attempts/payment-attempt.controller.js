export const createCheckoutController = ({ paymentAttemptService }) => ({
  async getCheckout(req, res) {
    const checkout = await paymentAttemptService.getPublicCheckout({
      publicCode: req.params.publicCode,
    });

    res.status(200).json({
      success: true,
      data: { checkout },
      requestId: req.id ?? null,
    });
  },

  async initiateAttempt(req, res) {
    const headerIdempotencyKey = req.get('idempotency-key');
    const body = req.validated.body;

    const result = await paymentAttemptService.initiateAttempt({
      publicCode: req.params.publicCode,
      connectionId: body.connectionId,
      destinationConnectionId: body.destinationConnectionId,
      senderProviderCode: body.senderProviderCode,
      senderWalletAddress: body.senderWalletAddress,
      routeKey: body.routeKey,
      amountMinor: body.amountMinor,
      payerLabel: body.payerLabel,
      idempotencyKey: headerIdempotencyKey || body.idempotencyKey,
      requestedOutcome: body.requestedOutcome,
    });

    res.status(result.idempotentReplay ? 200 : 201).json({
      success: true,
      data: result,
      requestId: req.id ?? null,
    });
  },

  async getAttempt(req, res) {
    const result = await paymentAttemptService.getAttemptStatus({
      publicCode: req.params.publicCode,
      attemptId: req.params.attemptId,
      attemptToken: req.get('x-attempt-token'),
      userId: req.user?.id ?? null,
    });

    res.status(200).json({
      success: true,
      data: result,
      requestId: req.id ?? null,
    });
  },

  async verifyAttempt(req, res) {
    const result = await paymentAttemptService.verifyAttempt({
      publicCode: req.params.publicCode,
      attemptId: req.params.attemptId,
      attemptToken: req.get('x-attempt-token'),
      userId: req.user?.id ?? null,
      mockOutcome: req.validated.body?.mockOutcome,
    });

    res.status(200).json({
      success: true,
      data: result,
      requestId: req.id ?? null,
    });
  },

  async getAttemptReceipt(req, res) {
    const result = await paymentAttemptService.getAttemptReceipt({
      publicCode: req.params.publicCode,
      attemptId: req.params.attemptId,
      attemptToken: req.get('x-attempt-token'),
      userId: req.user?.id ?? null,
    });

    res.status(200).json({
      success: true,
      data: result,
      requestId: req.id ?? null,
    });
  },
});
