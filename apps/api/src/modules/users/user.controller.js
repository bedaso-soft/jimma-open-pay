export const createUserController = ({ userService }) => ({
  async getMe(req, res) {
    const user = await userService.getProfile(req.user.id);
    res.status(200).json({
      success: true,
      data: { user },
      requestId: req.id ?? null,
    });
  },

  async updateMe(req, res) {
    const user = await userService.updateProfile(req.user.id, req.validated.body);
    res.status(200).json({
      success: true,
      data: { user },
      requestId: req.id ?? null,
    });
  },
});
