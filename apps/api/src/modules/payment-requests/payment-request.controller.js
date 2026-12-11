export const createPaymentRequestController = ({
  paymentRequestService,
  paymentAttemptService,
}) => ({
  async create(req, res) {
    const paymentRequest = await paymentRequestService.createPaymentRequest({
      userId: req.user.id,
      userFullName: req.user.fullName,
      ...req.validated.body,
    });

    res.status(201).json({
      success: true,
      data: { paymentRequest },
      requestId: req.id ?? null,
    });
  },

  async list(req, res) {
    const paymentRequests = await paymentRequestService.listPaymentRequests({
      userId: req.user.id,
      ...req.validated.query,
    });

    res.status(200).json({
      success: true,
      data: { paymentRequests },
      requestId: req.id ?? null,
    });
  },

  async getById(req, res) {
    const paymentRequest = await paymentRequestService.getPaymentRequest({
      requestId: req.params.requestId,
      userId: req.user.id,
    });

    res.status(200).json({
      success: true,
      data: { paymentRequest },
      requestId: req.id ?? null,
    });
  },

  async updateById(req, res) {
    const paymentRequest = await paymentRequestService.updatePaymentRequest({
      requestId: req.params.requestId,
      userId: req.user.id,
      updates: req.validated.body,
    });

    res.status(200).json({
      success: true,
      data: { paymentRequest },
      requestId: req.id ?? null,
    });
  },

  async listAttempts(req, res) {
    const attempts = await paymentAttemptService.listAttemptsForRequest({
      requestId: req.params.requestId,
      userId: req.user.id,
    });

    res.status(200).json({
      success: true,
      data: { attempts },
      requestId: req.id ?? null,
    });
  },
});
