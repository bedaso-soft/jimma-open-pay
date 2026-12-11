export const createReceiptController = ({ receiptService }) => ({
  async list(req, res) {
    const receipts = await receiptService.listReceipts({
      userId: req.user.id,
      ...req.validated.query,
    });

    res.status(200).json({
      success: true,
      data: { receipts },
      requestId: req.id ?? null,
    });
  },

  async getById(req, res) {
    const receipt = await receiptService.getReceipt({
      receiptId: req.params.receiptId,
      userId: req.user.id,
    });

    res.status(200).json({
      success: true,
      data: { receipt },
      requestId: req.id ?? null,
    });
  },
});
