const getRequestMeta = (req) => ({
  userAgent: req.get('user-agent') ?? null,
  ipAddress: req.ip ?? null,
});

export const createAuthController = ({ authService, accountService }) => ({
  async register(req, res) {
    const result = await authService.register({
      ...req.validated.body,
      meta: getRequestMeta(req),
    });

    res.status(201).json({
      success: true,
      data: result,
      requestId: req.id ?? null,
    });
  },

  async login(req, res) {
    const result = await authService.login({
      ...req.validated.body,
      meta: getRequestMeta(req),
    });

    res.status(200).json({
      success: true,
      data: result,
      requestId: req.id ?? null,
    });
  },

  async refresh(req, res) {
    const result = await authService.refresh({
      ...req.validated.body,
      meta: getRequestMeta(req),
    });

    res.status(200).json({
      success: true,
      data: result,
      requestId: req.id ?? null,
    });
  },

  async logout(req, res) {
    const result = await authService.logout({
      refreshToken: req.validated.body.refreshToken,
      actorUserId: req.user?.id ?? null,
    });

    res.status(200).json({
      success: true,
      data: result,
      requestId: req.id ?? null,
    });
  },

  async logoutAll(req, res) {
    const result = await authService.logoutAll({ userId: req.user.id });

    res.status(200).json({
      success: true,
      data: result,
      requestId: req.id ?? null,
    });
  },

  async changePassword(req, res) {
    const result = await authService.changePassword({
      userId: req.user.id,
      ...req.validated.body,
    });

    res.status(200).json({
      success: true,
      data: result,
      requestId: req.id ?? null,
    });
  },

  async me(req, res) {
    const personalAccount = await accountService.ensurePersonalAccount({
      _id: req.user.id,
      fullName: req.user.fullName,
    });

    res.status(200).json({
      success: true,
      data: {
        user: req.user,
        personalAccount,
      },
      requestId: req.id ?? null,
    });
  },
});
