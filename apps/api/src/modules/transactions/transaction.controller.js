export const createTransactionController = ({ transactionService }) => ({
  async list(req, res) {
    const transactions = await transactionService.listTransactions({
      userId: req.user.id,
      ...req.validated.query,
    });

    res.status(200).json({
      success: true,
      data: { transactions },
      requestId: req.id ?? null,
    });
  },

  async getById(req, res) {
    const transaction = await transactionService.getTransaction({
      transactionId: req.params.transactionId,
      userId: req.user.id,
    });

    res.status(200).json({
      success: true,
      data: { transaction },
      requestId: req.id ?? null,
    });
  },

  async refund(req, res) {
    const result = await transactionService.refundTransaction({
      transactionId: req.params.transactionId,
      userId: req.user.id,
      ...req.validated.body,
    });

    res.status(200).json({
      success: true,
      data: result,
      requestId: req.id ?? null,
    });
  },
});
