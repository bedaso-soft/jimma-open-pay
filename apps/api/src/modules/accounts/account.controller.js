export const createAccountController = ({ accountService }) => ({
  async listMine(req, res) {
    const result = await accountService.listAccessibleAccounts({
      userId: req.user.id,
    });

    res.status(200).json({
      success: true,
      data: result,
      requestId: req.id ?? null,
    });
  },

  async getById(req, res) {
    const account = await accountService.getAccessibleAccount({
      accountId: req.params.accountId,
      userId: req.user.id,
    });

    res.status(200).json({
      success: true,
      data: { account },
      requestId: req.id ?? null,
    });
  },

  async updateById(req, res) {
    const account = await accountService.updateAccessibleAccount({
      accountId: req.params.accountId,
      userId: req.user.id,
      updates: req.validated.body,
    });

    res.status(200).json({
      success: true,
      data: { account },
      requestId: req.id ?? null,
    });
  },

  async listByWorkspace(req, res) {
    const accounts = await accountService.listWorkspaceAccounts({
      workspaceId: req.workspace.id,
    });

    res.status(200).json({
      success: true,
      data: { accounts },
      requestId: req.id ?? null,
    });
  },

  async createInWorkspace(req, res) {
    const account = await accountService.createWorkspaceAccount({
      workspaceId: req.workspace.id,
      ...req.validated.body,
    });

    res.status(201).json({
      success: true,
      data: { account },
      requestId: req.id ?? null,
    });
  },
});
