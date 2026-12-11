export const createAuditController = ({ auditService }) => ({
  async list(req, res) {
    const events = await auditService.listEvents({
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
