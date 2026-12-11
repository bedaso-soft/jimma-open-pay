export const createMembershipController = ({ membershipService }) => ({
  async list(req, res) {
    const members = await membershipService.listMembers({
      workspaceId: req.workspace.id,
    });

    res.status(200).json({
      success: true,
      data: { members },
      requestId: req.id ?? null,
    });
  },

  async add(req, res) {
    const member = await membershipService.addMember({
      workspaceId: req.workspace.id,
      actorMembership: req.membership,
      ...req.validated.body,
    });

    res.status(201).json({
      success: true,
      data: { member },
      requestId: req.id ?? null,
    });
  },

  async updateRole(req, res) {
    const member = await membershipService.updateMemberRole({
      workspaceId: req.workspace.id,
      membershipId: req.params.membershipId,
      actorMembership: req.membership,
      role: req.validated.body.role,
    });

    res.status(200).json({
      success: true,
      data: { member },
      requestId: req.id ?? null,
    });
  },

  async remove(req, res) {
    const result = await membershipService.removeMember({
      workspaceId: req.workspace.id,
      membershipId: req.params.membershipId,
      actorMembership: req.membership,
    });

    res.status(200).json({
      success: true,
      data: result,
      requestId: req.id ?? null,
    });
  },
});
